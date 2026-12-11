"""Every switch, breaker, knob, needle and light in NASSP's cabin: which part of the mesh it is, where it's hinged, which
way it turns and what it's called. Read out of the simulator's own source.
    uv run --with numpy python controls.py NASSP WORK          -> WORK/controls.json
One row each: {name, kind, groups, at, axis, label, stops?, spring?, start?}. `kind`: toggle2, toggle3, guard, rotary
(stops: degrees), knob (turns freely), wheel, breaker, push, needle, light, handle."""
import json
import math
import os
import re
import sys
import numpy as np

nassp, work = sys.argv[1:3]
src = f'{nassp}/Orbitersdk/samples/ProjectApollo'
vc = open(f'{src}/src_lm/lemvc.cpp', errors='replace').read()
vc = re.sub(r'/\*.*?\*/', '', vc, flags=re.S)
vc = re.sub(r'//[^\n]*', '', vc)
head = re.sub(r'//[^\n]*', '', open(f'{src}/src_lm/LEM.h', errors='replace').read())
pan = re.sub(r'//[^\n]*', '', open(f'{src}/src_lm/lempanel.cpp', errors='replace').read())
res = open(f'{src}/src_lm/LM_VC_Resource.h', errors='replace').read()
grp = {m[0]: int(m[1]) for m in re.findall(r'#define VC_GRP_(\w+)\s+(\d+)', res)}
by = {v: k for k, v in grp.items()}
meta = json.load(open(f'{work}/mesh.json'))['groups']
mesh = np.load(f'{work}/mesh.npz')
index = {g['name']: i for i, g in enumerate(meta)}

# ---- the constants
V = lambda *a: np.array([float(x) for x in a])
env = dict(V=V, sin=math.sin, cos=math.cos, RAD=math.pi / 180, PI=math.pi)
for m in re.finditer(r'(?:static\s+)?const\s+(VECTOR3|double|int)\s+(\w+)\s*(\[[^\]]*\])?\s*=\s*(.*?);', vc, flags=re.S):
    kind, name, arr, body = m.groups()
    body = body.strip()
    py = re.sub(r'\b_V\(', 'V(', body)
    if kind == 'VECTOR3':
        if arr:
            inner = body[body.index('{') + 1:body.rindex('}')]
            py = '[' + re.sub(r'\{([^{}]*)\}', r'V(\1)', inner) + ']'
        else:
            py = re.sub(r'\{([^{}]*)\}', r'V(\1)', py)
    try:
        env.setdefault(name, eval(py, {}, env))
    except Exception as e:
        print('skipped', name, e)
ev = lambda s: eval(re.sub(r'\b_V\(', 'V(', s.strip().replace('&', '')), {}, env)

types = dict((n, t) for t, n in re.findall(r'^\s*(\w+)\s+(\w+);', head, flags=re.M))


def split(s):
    out, depth, cur = [], 0, ''
    for c in s:
        depth += c in '([{'
        depth -= c in ')]}'
        if c == ',' and not depth:
            out.append(cur)
            cur = ''
        else:
            cur += c
    return out + [cur]


# ---- the arrays of switches done in loops, written out
lists = {m[0]: re.findall(r'&(\w+)', m[1]) for m in re.findall(r'\*\s*(\w+)\s*\[\w+\]\s*=\s*\{(.*?)\};', vc, flags=re.S)}
lines = []
needle = None
for st in re.findall(r'NEEDLE_POS\s*=\s*\{[^}]*\};|[\w\[\]]+(?:\.|->)(?:SetReference|SetDirection|DefineMeshGroup|SetRotationRange|SetInitialAnimState)\(.*?\);', vc, flags=re.S):
    if st.startswith('NEEDLE_POS'):
        needle = 'V(' + st[st.index('{') + 1:st.index('}')] + ')'
        continue
    m = re.match(r'([\w\[\]]+)(?:\.|->)(\w+)\((.*)\);', st, flags=re.S)
    who, what, args = m.groups()
    args = re.sub(r'\bNEEDLE_POS\b', needle or '', args)
    a = re.match(r'(\w+)\[i\]', who)
    if a:
        for i, n in enumerate(lists.get(a[1], [])):
            lines.append((n, what, args.replace('[i]', f'[{i}]').replace('+ i', f'+ {i}')))
    else:
        lines.append((who, what, args))
rows = {}
for who, what, args in lines:
    r = rows.setdefault(who, dict(name=who))
    a = split(args)
    try:
        if what == 'SetReference':
            r['at'] = ev(a[0])
            if len(a) == 2:
                r['axis'] = ev(a[1])
            elif len(a) == 4:
                r['cover'], r['axis'], r['coverAxis'] = ev(a[1]), ev(a[2]), ev(a[3])
        elif what == 'SetDirection':
            r['axis'] = ev(a[0])
            r['moves'] = True
        elif what == 'DefineMeshGroup':
            names = []
            for x in a:
                k = re.match(r'\s*VC_GRP_(\w+)\s*(?:\+\s*(\d+))?', x)
                names.append(by[grp[k[1]] + int(k[2] or 0)])
            r['groups'] = names
        elif what == 'SetRotationRange':
            r['range'] = ev(a[0])
    except Exception as e:
        print('?', who, what, args, e)

stops, spring, start = {}, {}, {}
for n, i, a in re.findall(r'(\w+)\.AddPosition\(\s*(\d+)\s*,\s*(\d+)\)', pan):
    stops.setdefault(n, []).append(int(a))
for n, body in re.findall(r'(\w+)\.Register\((.*?)\);', pan):
    s = re.search(r'SPRINGLOADEDSWITCH_(\w+)', body)
    if s:
        spring[n] = s[1].lower()
    t = re.search(r'(?:TOGGLESWITCH|THREEPOSSWITCH)_(\w+)', body)
    start[n] = {'UP': 1, 'CENTER': 0.5, 'DOWN': 0}.get(t[1]) if t else (1 if re.search(r',\s*true', body) else 0)
    k = re.match(r'\s*PSH\s*,\s*"[^"]*"\s*,\s*(\d+)\s*$', body)
    if k and n in stops:
        start[n] = int(k[1])

WORDS = {'Sw': 'switch', 'Mon': 'monitor', 'Cont': 'control', 'Sel': 'select', 'Vol': 'volume', 'Aud': 'audio', 'LTG': 'lights', 'Ltg': 'lights', 'Reg': 'regulator',
         'Asc': 'ascent', 'ASC': 'ascent', 'DES': 'descent', 'Des': 'descent', 'DSC': 'descent', 'Qty': 'quantity', 'QTY': 'quantity', 'Press': 'pressure', 'Temp': 'temperature',
         'ATT': 'attitude', 'ENG': 'engine', 'Eng': 'engine', 'HTR': 'heater', 'CB': '', 'Switch': '', 'Swtich': '', 'Rotary': '', 'Knob': '', 'DSKY': 'DSKY', 'Dsky': 'DSKY', 'Deda': 'DEDA',
         'Valve': 'valve', 'RDZ': 'rendezvous', 'RDR': 'radar', 'RR': 'rendezvous radar', 'LR': 'landing radar', 'XPTR': 'X-pointer', 'WND': 'window', 'Bat': 'battery', 'H2': 'H2', 'ED': 'explosive devices',
         'DC': 'DC', 'CDR': "commander's", 'LMP': "pilot's", 'SE': "pilot's", 'COMM': 'radio', 'INST': 'instruments', 'PROP': 'propulsion', 'ORide': 'override', 'Anun': 'annunciator', 'Num': 'numerics',
         'EPS': 'power', 'EDS': 'explosive devices', 'ANUN': 'annunciator', 'SUIT': 'suit', 'THR': 'thrust', 'MAN': 'manual', 'Throt': 'throttle', 'BAL': 'balance', 'CPL': 'couple', 'He': 'helium', 'HE': 'helium'}


NAMES = {'BALCPLSwitch': 'Ascent balance couple', 'CDRCOASSwitch': 'Sight lamp', 'EDLGDeploy': 'Landing gear deploy', 'EDStage': 'Stage fire', 'EDStageCover': 'Stage fire cover',
         'AbortStageSwitch': 'Abort stage', 'ShiftTruSwitch': 'Range: shift or true', 'GuidContSwitch': 'Guidance control', 'AltRngMonSwitch': 'Altitude and range monitor',
         'AttitudeMonSwitch': 'Attitude ball: which computer', 'LeftXPointerSwitch': 'Cross-pointer scale', 'ManualEngineStart': 'Engine start', 'CDRManualEngineStop': 'Engine stop',
         'LMPManualEngineStop': 'Engine stop', 'FloodSwitch': 'Floodlights', 'FloodRotary': 'Floodlight dimmer', 'LtgFloodOhdFwdKnob': 'Floodlight dimmer', 'LtgIntegralKnob': 'Panel lettering lights',
         'LtgAnunNumKnob': 'Number lights', 'SidePanelsSwitch': 'Side panel floodlights', 'LtgSidePanelsSwitch': 'Side panel floodlights', 'LampToneTestRotary': 'Lamp and tone test',
         'DESO2Valve': 'Descent oxygen valve', 'ASCO2Valve1': 'Ascent oxygen valve 1', 'ASCO2Valve2': 'Ascent oxygen valve 2', 'DESH2OValve': 'Descent water valve', 'ASCH2OValve': 'Ascent water valve',
         'CabinRepressValveSwitch': 'Cabin repress valve', 'PLSSFillValve': 'Backpack oxygen fill valve', 'SuitTempValve': 'Suit temperature valve', 'LiquidGarmentCoolingValve': 'Cooling garment valve',
         'EvaAntennaHandle': 'Moonwalk antenna handle', 'RadarSlewSwitch': 'Radar slew', 'SuitFanRotary': 'Suit fan select', 'GlycolRotary': 'Coolant pump select', 'EngineArmSwitch': 'Engine arm',
         'ModeSelSwitch': 'Mode select', 'ORDEALAltSetRotary': 'Orbit ball: altitude', 'ORDEALModeSwitch': 'Orbit ball: mode', 'ORDEALFDAI1Switch': 'Orbit ball: left', 'ORDEALFDAI2Switch': 'Orbit ball: right',
         'DskySwitchProceed': 'PRO', 'DskySwitchKeyRel': 'KEY REL', 'DskySwitchReset': 'RSET', 'DskySwitchClear': 'CLR', 'DskySwitchEnter': 'ENTR', 'DskySwitchVerb': 'VERB', 'DskySwitchNoun': 'NOUN',
         'CDRSuitIsolValve': "Commander's suit valve", 'LMPSuitIsolValve': "Pilot's suit valve", 'CDRActuatorOvrd': "Commander's suit valve trip", 'LMPActuatorOvrd': "Pilot's suit valve trip"}
WORDS.update({'Guid': 'guidance', 'Rng': 'range', 'Isol': 'isolation', 'Ovrd': 'override', 'ISOL': 'isolation', 'VLV': 'valve', 'DISP': 'display', 'ANT': 'antenna', 'Ant': 'antenna', 'Sec': 'secondary', 'Prim': 'primary',
              'Evap': 'evaporator', 'Oxid': 'oxidizer', 'Ctl': 'control', 'Rcvr': 'receiver', 'SBD': 'S-band', 'GMBL': 'gimbal', 'QTY': 'quantity', 'VOLT': 'voltmeter', 'INTGL': 'lettering', 'NUM': 'number',
              'Sens': 'sensitivity', 'RCDR': 'recorder', 'Vent': 'vent', 'Sep': 'separator', 'Transl': 'translation', 'VHFA': 'VHF A', 'VHFB': 'VHF B', 'RCS': 'thrusters', 'Temp': 'temperature', 'SOV': 'shutoff',
              'TCA': 'jets', 'INV': 'inverter', 'PRESS': 'pressure', 'VLVS': 'valves', 'ECS': 'life support', 'PNL': 'panel', 'Mon': 'monitor', 'REPRESS': 'repress', 'CABIN': 'cabin', 'FAN': 'fan', 'FLOOD': 'flood', 'GLYCOL': 'coolant', 'PUMP': 'pump', 'MISSION': 'mission', 'TIMER': 'timer', 'BREAKER': 'breaker'})


def label(n):
    if n in NAMES:
        return NAMES[n]
    if re.match('D(sky|eda)Switch', n):
        w = n[10:]
        d = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']
        return str(d.index(w)) if w in d else {'Plus': '+', 'Minus': '\u2212'}.get(w, w.upper())
    n = re.sub(r'^Panel12', '', n).replace('_', ' ')
    w = re.findall(r'[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+\d*|\d+', n)
    out = ' '.join(x for x in (WORDS.get(k, k if k.isupper() else k.lower()) for k in w) if x)
    return out[:1].upper() + out[1:]


# ---- Challenger, where lm12.py has changed it
CBS = 'CB_P11R3_01', 'CB_P11R5_12'
# (A button that's pushed, read the wrong way round.)
_b = rows['AbortStageSwitch']
rows['AbortStageSwitch'] = {k: v for k, v in (_b | dict(at=_b['axis'], axis=_b['at'], kind='push')).items() if k != 'start'}
rows['HTR_URINE_LINE_CB'] = dict(rows['PROP_DES_HE_REG_VENT_CB'], name='HTR_URINE_LINE_CB', groups=['CB_P11R3_01'])
P_ = lambda g: (mesh[f'{index[g]}P'].min(0) + mesh[f'{index[g]}P'].max(0)) / 2
moved = lambda n, like, g, frm: rows.__setitem__(n, dict(rows[like], name=n, groups=[g], at=rows[like]['at'] + P_(g) - P_(frm)))
moved('PROP_DES_HE_REG_VENT_CB', 'CDRDCBusVoltCB', 'CB_P11R5_12', 'CB_P11R5_11')
moved('HTR_MESA_CB', 'RCS_QUAD_1_LMP_HTR_CB', 'CB_P16R4_00', 'CB_P16R4_01')
moved('LunarBatLMPSwitch', 'DSCCDRBat4LVSwitch', 'Sw_P14_20', 'Sw_P14_10')
rows['LunarBatCDRSwitch'] = dict(rows['DSCBattFeedSwitch'], name='LunarBatCDRSwitch')
rows['DSCBattFeedSwitch'] = dict(rows['DSCCDRBat3LVSwitch'], name='DSCBattFeedSwitch')
types['LunarBatCDRSwitch'] = types['LunarBatLMPSwitch'] = types['DSCBattFeedSwitch']
moved('MesaHeaterSwitch', 'EDDesOxidVent', 'Sw_P8_20', 'Sw_P8_02')
moved('UrineLineHeaterSwitch', 'EDDesOxidVent', 'Sw_P8_21', 'Sw_P8_02')
types['UrineLineHeaterSwitch'] = 'ThreePosSwitch'
for n in ('MesaHeaterSwitch', 'UrineLineHeaterSwitch'):
    rows[n].pop('moves', None)
for n in ('RCS_A_ISOL_VLV_CB', 'RCS_B_ISOL_VLV_CB', 'DSCSEBat2LVSwitch', 'DSCCDRBat3LVSwitch'):
    rows.pop(n)
for n in ('LunarBatCDRSwitch', 'LunarBatLMPSwitch'):
    spring[n] = 'center'
types['CDRCOASSwitch'] = 'ThreePosSwitch'
stops['QtyMonRotary'] = [343, 15, 45, 75, 105]
stops['EPSMonitorSelectRotary'] = [210, 240, 270, 300, 330, 0, 30, 60, 90, 120, 150]
NAMES.update(HTR_URINE_LINE_CB='Urine line heater', PROP_DES_HE_REG_VENT_CB='Descent helium regulator and vent', HTR_MESA_CB='Equipment bay heater', LunarBatCDRSwitch="Lunar battery to commander's bus",
             LunarBatLMPSwitch="Lunar battery to pilot's bus", DSCBattFeedSwitch='Descent batteries: connect or cut off', DSCSEBat1HVSwitch='Battery 1, high', DSCSEBat2HVSwitch='Battery 2, high', DSCCDRBat3HVSwitch='Battery 3, high',
             DSCCDRBat4HVSwitch='Battery 4, high', DSCSEBat1LVSwitch='Battery 1, low', DSCCDRBat4LVSwitch='Battery 4, low', MesaHeaterSwitch='Equipment bay heater: high or low', UrineLineHeaterSwitch='Urine line heater',
             EPSMonitorSelectRotary='Power and temperature monitor', QtyMonRotary='Oxygen and water monitor', EPSInverterSwitch='Inverter: 2, 1 or off', CabinRepressValveSwitch='Cabin repress valve', PressRegAValve='Oxygen regulator A',
             PressRegBValve='Oxygen regulator B', SuitCircuitReliefValveSwitch='Suit circuit relief valve', CabinGasReturnValveSwitch='Cabin gas return valve', SuitGasDiverterSwitch='Suit gas diverter', UpDataSquelchSwitch='Uplink squelch')

# How they left it when they went out: the Apollo 17 LM Lunar Surface Checklist's landing power-down (1-4 to 1-8), the first
# night's and the walk's preparation (2-1 to 2-10).
OPEN = '''SE_WND_HTR_AC HE_PQGS_PROP_DISP_AC ORDEAL_AC AGS_AC AOT_LAMP_ACB LMP_FDAI_AC CDR_WND_HTR_AC AOT_LAMP_ACA RDZ_RDR_AC DECA_GMBL_AC INTGL_LTG_AC
RCS_A_MAIN_SOV RCS_A_QUAD4_TCA RCS_A_QUAD3_TCA RCS_A_QUAD2_TCA RCS_A_QUAD1_TCA RCS_A_ASC_FEED_2 RCS_A_ASC_FEED_1 THRUST_DISP CDR_XPTR RNG_RT_ALT_RT_DC GASTA_DC CDR_FDAI_DC COAS_DC ORDEAL_DC RNG_RT_ALT_RT_AC GASTA_AC CDR_FDAI_AC
HTR_URINE_LINE HTR_RR_OPR HTR_LR HTR_DOCK_WINDOW HTR_AOT CDR_SCS_AEA CDR_SCS_ABORT_STAGE CDR_SCS_ATCA CDR_SCS_AELD SCS_ENG_CONT SCS_ATT_DIR_CONT SCS_ENG_START_OVRD SCS_DECA_PWR
ECS_CABIN_FAN_1 PGNS_SIG_STR_DISP PGNS_LDG_RDR PGNS_RNDZ_RDR IMU_OPR PROP_DES_HE_REG_VENT
LMP_EVT_TMR_FDAI_DC SE_XPTR_DC RCS_B_ASC_FEED_1 RCS_B_ASC_FEED_2 RCS_B_QUAD1_TCA RCS_B_QUAD2_TCA RCS_B_QUAD3_TCA RCS_B_QUAD4_TCA RCS_B_CRSFD RCS_B_TEMP_PRESS_DISP_FLAGS RCS_B_MAIN_SOV PROP_DISP_ENG_OVRD_LOGIC PROP_PQGS PROP_ASC_HE_REG
LTG_TRACK SCS_ENG_ARM SCS_AELD SCS_ATCA SCS_ABORT_STAGE SCS_ATCA_AGS SCS_DES_ENG_OVRD COMM_TV ECS_GLYCOL_PUMP_SEC ECS_LGC_PUMP ECS_CABIN_REPRESS ECS_SUIT_FAN_2 ECS_SUIT_FAN_DP HTR_DISP'''.split()
LEFT = {f'{n}_CB': 0 for n in OPEN} | {n: 0 for n in ('EDS_CB_LG_FLAG', 'EDS_CB_LOGIC_A', 'EDS_CB_LOGIC_B', 'CDRAscECAContCB', 'CDRInverter1CB', 'LMPAscECAContCB', 'LMPCrossTieBusCB')} | dict(
    RateErrorMonSwitch=0, AttitudeMonSwitch=1, LeftXPointerSwitch=1, GuidContSwitch=1, ModeSelSwitch=.5, AltRngMonSwitch=1, ShiftTruSwitch=1, RateScaleSwitch=1, ACAPropSwitch=1, THRContSwitch=1, MANThrotSwitch=1, EngineArmSwitch=.5,
    ATTTranslSwitch=1, BALCPLSwitch=1, QTYMonSwitch=0, TempPressMonSwitch=1, HeliumMonRotary=5, TempPressMonRotary=3, RightACAPropSwitch=1, GlycolRotary=1, SuitFanRotary=2, QtyMonRotary=2, RightRateErrorMonSwitch=1, RightAttitudeMonSwitch=0,
    EngGimbalEnableSwitch=1, EngineDescentCommandOverrideSwitch=0, LandingAntSwitch=1, RadarTestSwitch=.5, SlewRateSwitch=0, TestMonitorRotary=2, RendezvousRadarRotary=1, DeadBandSwitch=0, RollSwitch=1, PitchSwitch=1, YawSwitch=1,
    ModeControlPGNSSwitch=.5, ModeControlAGSSwitch=.5, TempMonitorRotary=0, RCSSysQuad1Switch=1, RCSSysQuad2Switch=1, RCSSysQuad3Switch=1, RCSSysQuad4Switch=1, RightXPointerSwitch=1, ExteriorLTGSwitch=.5, FloodSwitch=.5, SidePanelsSwitch=0,
    IMUCageSwitch=0, LeftACA4JetSwitch=1, LeftTTCATranslSwitch=1, RightACA4JetSwitch=1, RightTTCATranslSwitch=1, TTCA_CDR_Sel=0, TTCA_LMP_Sel=0, LtgORideAnunSwitch=0, LtgORideNumSwitch=0, LtgORideIntegralSwitch=0, LtgSidePanelsSwitch=0,
    ORDEALFDAI1Switch=0, ORDEALFDAI2Switch=0, ORDEALEarthSwitch=.5, ORDEALLightingSwitch=.5, ORDEALModeSwitch=0, MesaHeaterSwitch=1, UrineLineHeaterSwitch=.5, EDMasterArm=0, EDASCHeSel=.5,
    CDRAudSBandSwitch=1, CDRAudICSSwitch=1, CDRAudRelaySwitch=0, CDRAudVOXSwitch=1, CDRAudVOXSens=1, CDRAudVHFASwitch=.5, CDRAudVHFBSwitch=.5, CDRAudioControlSwitch=1, CDRCOASSwitch=.5,
    LMPAudSBandSwitch=1, LMPAudICSSwitch=1, LMPAudRelaySwitch=1, LMPAudVOXSwitch=1, LMPAudVOXSens=1, LMPAudVHFASwitch=1, LMPAudVHFBSwitch=0, Panel12AudioCtlSwitch=1, SBandModulateSwitch=1, SBandXCvrSelSwitch=0, SBandPASelSwitch=.5,
    SBandVoiceSwitch=1, SBandPCMSwitch=1, SBandRangeSwitch=1, VHFAVoiceSwitch=0, VHFARcvrSwtich=1, VHFBVoiceSwitch=.5, VHFBRcvrSwtich=1, TLMBiomedSwtich=.5, TLMBitrateSwitch=0, TapeRecorderSwitch=1, Panel12VHFAntSelKnob=2,
    Panel12AntTrackModeSwitch=0, Panel12SBandAntSelKnob=2, VHFBSquelch=0, UpDataSquelchSwitch=1, Panel12UpdataLinkSwitch=.5, EPSMonitorSelectRotary=8, EPSInverterSwitch=1, AGSOperateSwitch=.5, EvaAntennaHandle=1,
    PressRegAValve=0, PressRegBValve=0, CabinRepressValveSwitch=2, PLSSFillValve=1, DESO2Valve=0, ASCO2Valve1=1, ASCO2Valve2=1, CDRSuitIsolValve=1, LMPSuitIsolValve=1, SuitCircuitReliefValveSwitch=1, CabinGasReturnValveSwitch=2,
    SuitGasDiverterSwitch=0, CO2CanisterSelectSwitch=1, CO2CanisterPrimValve=1, CO2CanisterSecValve=1, ASCH2OValve=1, SecEvapFlowValve=1, PrimEvap2FlowValve=1, DESH2OValve=1, PrimEvap1FlowValve=0, WaterTankSelectValve=0, RRGyroSelSwitch=1,
    LtgIntegralKnob=.6, FloodRotary=.8)

out, used = [], set()


def add(**r):
    r['groups'] = [g for g in r['groups'] if g in index]
    if not r['groups']:
        print('no mesh for', r['name'])
        return
    for g in r['groups']:
        if g in used:
            print('twice', g)
        used.add(g)
    for k in ('at', 'axis', 'cover', 'coverAxis'):
        if k in r and r[k] is not None:
            r[k] = [round(float(x), 5) for x in r[k]]
    out.append(r)


centre = lambda g: mesh[f'{index[g]}P'].mean(0)
for n, r in rows.items():
    if 'groups' not in r:
        continue
    t = types.get(n, '')
    g = r['groups']
    base = dict(name=n, label=label(n), groups=g[:1] + (['Dot_' + g[0][3:]] if g[0].startswith('CB_') else []), at=r.get('at', centre(g[0]) if g[0] in index else [0, 0, 0]), axis=r.get('axis'))
    if t == 'CircuitBrakerSwitch' or t == 'LEMVoltCB' or g[0].startswith('CB_'):
        base.update(kind='breaker', start=1)
        base['label'] = (NAMES.get(n) or label(re.sub(r'_?CB\d?_?$', '', n))) + ' breaker'
    elif g[0].startswith(('Needle', 'Xpointer')) or 'Ind' in t or 'Meter' in n:
        base.update(kind='needle', range=r.get('range', 0.67), axis=r.get('axis') if r.get('axis') is not None else [1, 0, 0])
    elif n in stops:
        base.update(kind='rotary', stops=stops[n], start=min(start.get(n, 0), len(stops[n]) - 1))
    elif 'Continuous' in t or g[0].startswith('Rot_') or g[0] == 'ORDEAL_Rot':
        base.update(kind='knob', start=0.5)
    elif g[0].startswith('TW_'):
        base.update(kind='wheel', start=0.5)
    elif g[0].startswith('PB_') or r.get('moves') or 'Button' in n or 'Vent' in n or 'Push' in t:
        base.update(kind='push')
        if base['axis'] is None:
            base['axis'] = [0, 0, 0.003]
    elif re.search('ThreePos|Inverter|FivePos|TimerSlew|EventTimer|TimerUpdate|MissionTimer|Guarded.*Three|IMUCage.*Three|Source|ThrusterPair', t) or re.search('ThreePos', t):
        base.update(kind='toggle3', start=start.get(n, 0.5))
    else:
        base.update(kind='toggle2', start=start.get(n, 0))
    if n in spring:
        base['spring'] = {'center': 0.5, 'up': 1, 'down': 0}.get(spring[n], 0.5)
    if base['kind'].startswith('toggle') and base['start'] not in (0, 0.5, 1):
        base['start'] = 0
    if len(g) > 1 and g[1] in index and not g[0].startswith('Xpointer'):
        add(name=n + 'Cover', label='Cover: ' + label(n), kind='guard', groups=[g[1]], at=r.get('cover', centre(g[1])), axis=r.get('coverAxis', [1, 0, 0]), start=0)
    add(**base)

# ---- what isn't in those lists
P1 = env['P1_TILT']
roll, yaw_ = [0, math.sin(P1), -math.cos(P1)], [0, math.sin(P1 + math.pi / 2), -math.cos(P1 + math.pi / 2)]
for side, at in (('cdr', [-0.297851, 0.525802, 1.75639]), ('lmp', [0.297069, 0.525802, 1.75565])):
    for part, g in (('ball', f'FDAIBall_{side}'), ('roll', f'FDAIBall1_{side}'), ('yaw', f'FDAIBall2_{side}')):
        add(name=f'fdai-{part}-{side}', kind='fdai', groups=[g], at=at, axis=roll)
    for k in 'rpy':
        n = {'r': 'roll', 'p': 'pitch', 'y': 'yaw'}[k]
        add(name=f'fdai-{n}-error-{side}', kind='needle', groups=[f'FDAI_{n}error_{side}'], at=at, axis=roll, slide=1)
        add(name=f'fdai-{n}-rate-{side}', kind='needle', groups=[f'FDAI_rate{k.upper()}_{side}'], at=at, axis=roll, slide=1)
    add(name=f'fdai-flag-{side}', kind='needle', groups=[f'FDAIflag_{side}'], at=at, axis=roll, slide=1)
    for a in 'XY':
        g = f'Xpointer{a}_{side}'
        if g not in used:
            add(name=f'xpointer-{a}-{side}', kind='needle', groups=[g], at=centre(g), axis=roll, slide=1)
for s, w in (('CMR', "Commander's"), ('LMP', "Pilot's")):
    g = f'ACA_{s}'
    P = mesh[f'{index[g]}P']
    lo = P[P[:, 1] < P[:, 1].min() + 0.02].mean(0)
    add(name=g, label=f'{w} attitude controller', kind='stick', groups=[g], at=lo, axis=[1, 0, 0])
for s, w in (('CDR', "Commander's"), ('LMP', "Pilot's")):
    g = f'TTCA_{s}_Handle'
    P = mesh[f'{index[g]}P']
    add(name=f'TTCA_{s}', label=f'{w} thrust and translation controller', kind='lever', groups=[g], at=mesh[f'{index[f"TTCA_{s}_Body"]}P'].mean(0), axis=[1, 0, 0])
    add(name=f'TTCA_{s}_Sel', label=f'{w} jets / throttle lever', kind='toggle2', groups=[f'TTCA_{s}_SelectionLever'], at=centre(f'TTCA_{s}_SelectionLever'), axis=[1, 0, 0], start=1)
hinge = [0.39366, -0.57839, 1.63386]
# The forward hatch, hinged on the pilot's side, with its handle and valve on it.
axis = env.get('FwdHatchReliefValveAxis', [0, 0, 1])
add(name='hatch', label='Forward hatch', kind='hatch', groups=['FwdHatch', 'FwdHatchInner', 'FwdHatchHandleBase', 'FwdHatchReliefValveBase'], at=hinge, axis=[0, 1, 0])
add(name='hatch-handle', label='Hatch handle', kind='hatchhandle', groups=['FwdHatchHandle'], at=env['FwdHatchHandleLocation'], axis=[0, 0, 1])
add(name='dump', label='Cabin relief and dump valve', kind='dump', groups=['FwdHatchReliefValve'], at=env['FwdHatchReliefValveLocation'], axis=axis)
add(name='upperhatch', label='Docking hatch', kind='upperhatch', groups=['UpperHatch', 'UpperHatchHandleBase', 'UpperHatchValveBase'], at=[0, 1.02873, -0.40544], axis=[-1, 0, 0])
add(name='upper-handle', label='Docking hatch handle', kind='upperpart', groups=['UpperHatchHandle'], at=env['UpperHatchHandleLocation'], axis=[0, 1, 0])
add(name='upper-dump', label='Docking hatch dump valve', kind='upperpart', groups=['UpperHatchReliefValve'], at=env['UpperHatchReliefValveLocation'], axis=[0, 0, 1])
add(name='AOTshaft', label='Telescope: which way it looks', kind='knob', groups=[g for g in index if g.startswith('AOThandle')], at=centre([g for g in index if g.startswith('AOThandle')][0]), axis=[0, 1, 0], start=0)
for g in index:
    if g in used:
        continue
    if g.startswith('MasterAlarm'):
        add(name=g, label='Master alarm', kind='push', groups=[g], at=centre(g), axis=[0, 0.1, 0.99])
        continue
    if re.match(r'L\d\d_|Panel_0\d_CW|DSKY_LIGHTS|DEDA_Light|MasterAlarm|Panel\d_Bulb|RCS_HE_PRESS|Panel12_16_DC|Panel1_Tapemeter_', g):
        add(name=g, label=g, kind='light', groups=[g], at=centre(g), axis=[0, 0, 1])
for r in out:
    if r['name'] == 'AbortStageSwitch':
        r['kind'] = 'push'
        r.pop('start', None)
    if r['name'] in LEFT:
        r['start'] = LEFT.pop(r['name'])
print('not aboard:', sorted(LEFT))
json.dump(out, open(f'{work}/controls.json', 'w'), indent=0)
from collections import Counter
print(len(out), Counter(r['kind'] for r in out))
print('left still:', [g for g in index if g not in used and re.match('Sw|Rot|CB|PB|TW|Needle', g) and 'Holder' not in g and 'Guard' not in g])

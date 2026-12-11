// Going aboard Challenger: up the ladder, in by the hatch, and standing at the crew's windows with the cabin working
// round you. `on`: null (outside), 'ladder' (climbing it by hand), 'ride' (carried up), 'porch' or 'in'.
import { DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, ShaderMaterial, Effect, Vector3, VertexData } from '@babylonjs/core';
import { act } from '@vrtor/stage';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { FLOOR, MIDDLE, loadCabin } from './cabin.js';
import { createAgc } from './agc.js';

const DEG = Math.PI / 180, EYE = 1.62, BASE_RATE = 6;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => t * t * (3 - 2 * t);
/** Mission clock (hours since launch), when you are here: evening walk of 11 December 1972, Houston time. */
const CLOCK = 118.53;
const PORCH = 3.2;
/**
 * In and out as the crew did it (the Apollo 17 Lunar Surface Journal, 117:06, 124:07 and 170:42): a spring up to the bottom
 * rung, a stamp to shake the dust off, two-footed hops up the rest with the hands on the rails; kneel on the porch and push
 * the hatch in; crawl in head first, belly on the floor so the backpack clears the computer, till your helmet meets the step
 * at the back; arch your back, kneel, stand, and only then turn round. Out again feet first, and down facing the ladder.
 * Seconds, where your eyes are and what they look at (Challenger's own frame), and what's heard or done there.
 */
const rungEye = (k) => [0, 0.8 + (k * 2.15) / 8 + 1.6, 4.7 - (k * 1.56) / 8], rungLook = (k) => { const [x, y, z] = rungEye(k); return [x, y - 0.25, z - 1.4]; };
const UP = [
  [0, [0, 1.66, 5.3], [0, 2.6, 2.7]],
  [1.0, [0, 1.3, 5.15], [0, 2.4, 3.4]],
  [1.9, rungEye(0), rungLook(0), 'grab'],
  [2.3, [0, 2.36, 4.7], [0, 1.2, 4.0]],
  [2.6, rungEye(0), [0, 1.2, 4.0], 'stamp'],
  [2.9, [0, 2.36, 4.7], [0, 1.2, 4.0]],
  [3.2, rungEye(0), [0, 1.3, 4.0], 'stamp'],
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => [3.2 + k * 0.5, rungEye(k), rungLook(k), 'grab']),
  [8.2, [0, 4.7, 2.95], [0, 3.8, 2.0]],
  [9.4, [0, 4.3, 2.85], [0, 3.7, 2.0], 'knees'],
  [10.4, [0, 4.0, 2.62], [0, 3.7, 1.9], 'push'],
  [12.0, [0, 3.95, 2.58], [0, 3.68, 1.6]],
  [13.4, [0, 3.70, 2.2], [0, 3.6, 1.2], 'in'],
  [16.4, [0, 3.66, 1.46], [0, 3.82, 0.5]],
  [17.0, [0, 3.67, 1.38], [0, 3.95, 0.5], 'stamp'],
  [18.2, [0, 3.95, 1.36], [0, 4.4, 0.4]],
  [19.4, [0, 4.45, 1.45], [0, 4.5, 0.2], 'knees'],
  [20.8, [0, 4.96, 1.42], [0, 4.8, 0.2]],
  [22.0, [-0.2, 4.97, 1.36], [-1.3, 4.8, 1.1]],
  [23.4, [-0.40, 4.97, 1.28], [-0.42, 4.86, 2.4]],
];
const DOWN = [
  [0, [-0.40, 4.97, 1.28], [-0.42, 4.86, 2.4]],
  [1.3, [-0.25, 4.97, 1.36], [-1.4, 4.7, 1.2]],
  [2.6, [-0.08, 4.45, 1.5], [-1.0, 4.0, 0.7], 'knees'],
  [4.0, [0, 4.05, 1.42], [0, 3.65, 0.5]],
  [5.2, [0, 3.68, 1.55], [0, 3.8, 0.5]],
  [8.0, [0, 3.70, 2.3], [0, 3.5, 1.3], 'out'],
  [9.4, [0, 4.0, 2.65], [0, 3.6, 1.8], 'knees'],
  [10.6, [0, 4.4, 2.95], [0, 3.7, 2.0]],
  ...[8, 7, 6, 5, 4, 3, 2, 1, 0].map((k) => [11.6 + (8 - k) * 0.5, rungEye(k), rungLook(k), 'grab']),
  [16.2, [0, 2.3, 4.75], [0, 1.6, 3.9]],
  [17.3, [0, 1.62, 5.2], [0, 1.9, 3.4], 'land'],
  [18.0, [0, 1.66, 5.5], [0, 2.4, 2.0]],
];
/** How high your eyes may be in a headset, on your way through the hatch: [how far out, how high] in Challenger's frame. */
const UNDER = [[1.30, 5.2], [1.56, 3.74], [2.28, 3.72], [2.64, 5.2]];
const under = (z) => {
  if (z <= UNDER[0][0] || z >= UNDER[3][0]) return 9;
  const i = UNDER.findIndex(([at]) => at > z), [a, p] = UNDER[i - 1], [b, q] = UNDER[i];
  return p + (q - p) * ease((z - a) / (b - a));
};
/** The floor under you there: the porch, then the cabin's. */
const sill = (z) => PORCH + (MIDDLE.y + FLOOR - PORCH) * ease(clamp((2.2 - z) / 0.2, 0, 1));

/** `at()`: what's here now; the rest are main.js's own. */
export function createAboard({ scene, engine, camera, me, view, want, sound, inXr, at, stage, rig, gloves, bare, keys, outside, buzz }) {
  let cabin = null, agc = null, loading = null, lm = null, shell = null, on = null, ride = null, said = null, sayUntil = 0, busy = false;
  const t0 = performance.now();
  const hours = () => CLOCK + (performance.now() - t0) / 3.6e6;
  const ship = new Matrix(), back = new Matrix();
  const inShip = (p, o = new Vector3()) => Vector3.TransformCoordinatesToRef(p, ship, o);
  const toShip = (p, o = new Vector3()) => Vector3.TransformCoordinatesToRef(p, back, o);

  // ---------------------------------------------------------------- getting ready
  function load() {
    loading ??= (async () => {
      cabin = await loadCabin(scene, TEXTURE_SPREAD);
      cabin.enabled = false;
      agc = await createAgc(hours).catch((err) => { console.warn('[taurus] no computer', err); return null; });
      fit();
      begin();
    })();
    loading.catch((err) => { console.warn('[taurus] no cabin', err); loading = null; });
    return loading;
  }
  /** Challenger, as it stands here; and as it's seen from within, without the walls the cabin has its own of. */
  function fit() {
    const mesh = at().things.meshes.find((m) => m.name === 'lm-lm');
    if (!mesh || lm === mesh) return;
    shell?.forEach((m) => m.dispose());
    lm = mesh;
    ship.copyFrom(lm.computeWorldMatrix(true));
    ship.invertToRef(back);
    cabin.root.position.copyFrom(inShip(MIDDLE));
    ship.decompose(undefined, cabin.root.rotationQuaternion, undefined);
    const P = lm.getVerticesData('position'), I = lm.getIndices(), open = [], bare_ = [];
    for (let i = 0; i < I.length; i += 3) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 3; k++) { x += P[I[i + k] * 3] / 3; y += P[I[i + k] * 3 + 1] / 3; z += P[I[i + k] * 3 + 2] / 3; }
      if (Math.abs(x) < 0.475 && y > 3.26 && y < 4.22 && z > 1.85 && z < 2.3) continue;
      // (What's drawn inside it, and can't be seen but by the hatch.)
      if (!(Math.hypot(x, y - 4.33) < 1.06 && y > 3.28 && z > -0.4 && z < 1.8)) open.push(I[i], I[i + 1], I[i + 2]);
      if (!(Math.abs(x) < 1.05 && y > 3.25 && y < 5.62 && z > -0.4 && z < 2.02)) bare_.push(I[i], I[i + 1], I[i + 2]);
    }
    shell = [open, bare_].map((keep, k) => {
      const m = lm.clone(`lm-open-${k}`, null, true);
      m.makeGeometryUnique();
      m.setIndices(keep);
      m.setEnabled(false);
      m.isPickable = false;
      m.renderingGroupId = 1;
      return m;
    });
  }
  /** What's seen of Challenger: from outside (false); with its hatch open ('porch'); or from within ('in'). */
  function look(how) {
    cabin.enabled = !!how;
    shell[0].setEnabled(how === 'porch');
    shell[1].setEnabled(how === 'in');
    lm.isVisible = !how;
  }

  // ---------------------------------------------------------------- the ship's systems
  const S = { state: new Map(), hatch: 1, hatchTo: 1, p: 0, repress: false, dump: false, alarm: false, flow: 0, test: 0, event: 0, running: false, flood: 0.7, letters: 0.35, spring: [], lit: new Map(), wasLow: true };
  const num = (n) => cabin.index(n);
  const val = (n) => S.state.get(num(n)) ?? 0;
  const breaker = (n) => { const i = num(n); return i < 0 || S.state.get(i) !== 0; };
  const TINT = (n) => (n.startsWith('Panel_01') ? [1.1, 0.16, 0.04] : n.startsWith('Panel_02') ? [1.0, 0.62, 0.05] : n.startsWith('MasterAlarm') ? [1.5, 0.10, 0.03] : n.startsWith('DSKY_LIGHTS') ? [0.75, 0.68, 0.45]
    : /^L(10|11)_/.test(n) ? [0.1, 0.3, 1.2] : /^L1[2-8]_/.test(n) ? [1.0, 0.6, 0.05] : /^L(19|20)_/.test(n) ? [0.6, 0.6, 0.55] : [1.0, 0.1, 0.03]);
  function begin() {
    cabin.controls.forEach((c, i) => {
      S.state.set(i, c.start ?? 0);
      if (['light', 'push'].includes(c.kind)) cabin.glow(i, 0, TINT(c.name));
      set(i, c.start ?? 0);
    });
    put('LtgIntegralKnob', 0.6);
    put('FloodRotary', 0.8);
    put('FloodSwitch', 1);
    // What the gauges read on the Moon: full enough tanks, cool coolant, no thrust.
    for (const [n, f] of Object.entries({ LMSuitTempMeter: 0.4, LMCabinTempMeter: 0.45, LMGlycolTempMeter: 0.4, LMGlycolPressMeter: 0.45, LMOxygenQtyMeter: 0.72, LMWaterQtyMeter: 0.62, LMCO2Meter: 0.08, LMRCSATempInd: 0.45, LMRCSBTempInd: 0.45, LMRCSAPressInd: 0.47, LMRCSBPressInd: 0.47, LMRCSAQtyInd: 0.8, LMRCSBQtyInd: 0.8, EPSDCVoltMeter: 0.5, EPSDCAmMeter: 0.25, ThrustWeightInd: 0.17, TempMonitorInd: 0.5 })) needle(n, f);
    // (Program 00, idling, and the clock: what they left it doing.)
    agc?.type(['VERB', '3', '7', 'ENTR', '0', '0', 'ENTR', 'VERB', '1', '6', 'NOUN', '6', '5', 'ENTR']);
    hatchPose();
    // The ball shows how Challenger came to rest.
    const up = Vector3.TransformNormal(Vector3.Up(), back);
    for (const s of ['cdr', 'lmp']) {
      const pitch = Math.atan2(up.z, up.y), roll = Math.atan2(up.x, up.y), b = num(`fdai-ball-${s}`);
      if (b < 0) continue;
      const c = cabin.controls[b], r = Quaternion.RotationAxis(new Vector3(...c.axis).normalize(), -roll);
      cabin.poseQ(b, c.at, r.multiply(Quaternion.RotationAxis(new Vector3(-1, 0, 0), pitch)));
      for (const k of ['roll', 'yaw']) cabin.poseQ(num(`fdai-${k}-${s}`), c.at, r);
    }
    for (const c of cabin.controls) if (c.kind === 'needle' && c.slide) cabin.pose(num(c.name), [0, 0, 1], 0);
    drawNumbers(true);
  }
  const put = (n, v) => { const i = num(n); if (i >= 0) set(i, v); };
  function needle(n, f) { const i = num(n); if (i >= 0) cabin.pose(i, cabin.controls[i].axis, clamp(f, 0, 1) * (cabin.controls[i].range || 0.67)); }
  /** Puts a control where `v` says. */
  function set(i, v) {
    const c = cabin.controls[i];
    S.state.set(i, v);
    if (c.kind === 'toggle2' || c.kind === 'toggle3') cabin.pose(i, c.axis, (v - 0.5) * Math.PI / 4);
    else if (c.kind === 'rotary') cabin.pose(i, c.axis, (c.stops[v] ?? 0) * DEG);
    else if (c.kind === 'knob') cabin.pose(i, c.axis, (v - 0.5) * 300 * DEG);
    else if (c.kind === 'wheel') cabin.pose(i, c.axis, (v - 0.5) * 324 * DEG);
    else if (c.kind === 'guard') cabin.pose(i, c.axis, v * 90 * DEG);
    else if (c.kind === 'breaker') {
      const a = new Vector3(...(c.axis ?? [0, 0, -1])).normalize().scale(v ? 0 : 0.005);
      // Out of its panel, whichever way the panel faces.
      if (Vector3.Dot(a, new Vector3(-c.mid[0], 0.2 - c.mid[1], 0.9 - c.mid[2])) < 0) a.scaleInPlace(-1);
      cabin.pose(i, null, 0, [a.x, a.y, a.z]);
    } else if (c.kind === 'push') {
      const a = new Vector3(...(c.axis ?? [0, 0, 1])).normalize().scale(v ? 0.0015 : 0);
      cabin.pose(i, null, 0, [a.x, a.y, a.z]);
    } else if (c.kind === 'stick' || c.kind === 'lever') cabin.pose(i, [1, 0, 0], v * (c.kind === 'stick' ? 13 : 20) * DEG);
    else if (c.kind === 'dump') hatchPose();
  }
  /** The hatch on its hinge, with its handle and its valve. */
  function hatchPose() {
    const i = num('hatch'), h = num('hatch-handle'), d = num('dump');
    if (i < 0) return;
    const c = cabin.controls[i], a = -85 * DEG * ease(S.hatch), q = Quaternion.RotationAxis(Vector3.Up(), a), pivot = new Vector3(...c.at);
    cabin.poseQ(i, c.at, q);
    const turned = S.hatch > 0 || S.hatchTo > 0 ? -90 * DEG : 0;
    for (const [k, axis, t] of [[h, [0, 0, 1], turned], [d, cabin.controls[d].axis, S.dump ? 30 * DEG : S.p > 0 || S.repress ? 0 : -30 * DEG]]) {
      const own = cabin.controls[k].at, p = new Vector3(...own).subtract(pivot).applyRotationQuaternion(q).add(pivot);
      cabin.poseQ(k, own, q.multiply(Quaternion.RotationAxis(new Vector3(...axis).normalize(), t)));
      cabin.pose(k, null, 0, [p.x - own[0], p.y - own[1], p.z - own[2]]);
    }
  }
  const say = (t) => { said = t; sayUntil = performance.now() + 9000; stage().render(); };

  /** Works a control. */
  function use(i) {
    const c = cabin.controls[i], v = S.state.get(i) ?? 0, n = c.name;
    if (c.kind === 'hatch' || c.kind === 'hatchhandle') return hatch();
    if (c.kind === 'dump') return air();
    if (c.kind === 'upperpart') { sound.work('click'); return; }
    if (c.kind === 'toggle2') set(i, v > 0.5 ? 0 : 1);
    else if (c.kind === 'toggle3') {
      // Up, middle, down, middle, up; one that springs back goes up one time and down the next.
      const was = c.way ?? (v > 0.5 ? -1 : 1);
      if (c.spring !== undefined) { c.way = -was; set(i, was > 0 ? 1 : 0); }
      else { let to = v + was * 0.5; if (to > 1 || to < 0) { c.way = -was; to = v - was * 0.5; } else c.way = was; set(i, to); }
    } else if (c.kind === 'rotary') { const was = c.way ?? 1; let to = v + was; if (to >= c.stops.length || to < 0) { c.way = -was; to = v - was; } set(i, Math.max(0, to)); }
    else if (c.kind === 'knob' || c.kind === 'wheel') set(i, v >= 0.99 ? 0 : Math.min(1, v + 0.2));
    else if (c.kind === 'breaker' || c.kind === 'guard') set(i, v ? 0 : 1);
    else if (c.kind === 'push' || c.kind === 'stick' || c.kind === 'lever') { set(i, 1); S.spring.push([performance.now() + 180, i, 0]); }
    if (c.spring !== undefined) S.spring.push([performance.now() + 450, i, c.spring]);
    sound.work({ breaker: 'circuit_breaker', rotary: 'rotary', knob: 'thumbwheel', wheel: 'thumbwheel', push: 'button', guard: 'guard' }[c.kind] ?? 'click');
    // ---- what it does
    if (n.startsWith('DskySwitch')) { if (n === 'DskySwitchProceed') { agc?.pro(true); setTimeout(() => agc?.pro(false), 250); } else agc?.key(c.label); }
    if (n.startsWith('MasterAlarm')) S.alarm = false;
    if (n === 'LampToneTestRotary') S.test = S.state.get(i);
    if (n === 'EventTimerStartSwitch') S.running = S.state.get(i) === 1;
    if (n === 'EventTimerCtlSwitch' && S.state.get(i) === 1) { S.event = 0; }
    if (n === 'EventTimerMinuteSwitch') S.event = Math.max(0, S.event + (S.state.get(i) === 1 ? 60 : -60));
    if (n === 'EventTimerSecondSwitch') S.event = Math.max(0, S.event + (S.state.get(i) === 1 ? 1 : -1));
    if (n === 'CabinRepressValveSwitch') S.repress = S.state.get(i) === 0 && shut();
    if (n === 'LGC_DSKY_CB' && agc) agc.power = breaker('LGC_DSKY_CB');
    if (/^(ManualEngineStart|AbortSwitch|AbortStageSwitch|EDStage)$/.test(n)) say('That would have mattered in flight. Here it moves, and nothing fires.');
    drawNumbers();
    return true;
  }
  const shut = () => S.hatch === 0 && S.hatchTo === 0;
  function hatch() {
    if (S.hatchTo === 0 && S.p > 0.02) { say('It will not move. The hatch opens inward, so the air in here holds it shut, with about two tonnes of push. Let the air out first.'); sound.work('click'); return false; }
    S.hatchTo = S.hatchTo ? 0 : 1;
    S.repress = S.dump = false;
    sound.work(S.hatchTo ? 'hatch_open' : 'hatch_close');
    stage().render();
    return true;
  }
  /** Lets the air in, or out. */
  function air() {
    if (S.p > 0.02 && !S.dump) { S.dump = true; S.repress = false; say('Letting the air out, as they did before every walk. It took them three minutes; here it is half a minute. Listen to the cabin go quiet.'); }
    else if (!S.repress) {
      S.dump = false;
      S.repress = true;
      if (!shut()) S.hatchTo = 0, sound.work('hatch_close');
      say('Filling the cabin with oxygen, to a third of the air pressure on Earth. It took them two minutes; here it is twenty seconds. You hear the cabin only as it fills.');
    } else S.repress = false;
    hatchPose();
    sound.work('rotary');
    stage().render();
    return true;
  }
  function systems(dt) {
    const now = performance.now();
    S.spring = S.spring.filter(([t, i, v]) => { if (now < t) return true; set(i, v); if (cabin.controls[i].kind !== 'push') sound.work('click'); return false; });
    if (S.hatch !== S.hatchTo) {
      const d = dt / 2.2;
      S.hatch = S.hatchTo > S.hatch ? Math.min(S.hatchTo, S.hatch + d) : Math.max(S.hatchTo, S.hatch - d);
      hatchPose();
      if (shut()) stage().render();
    }
    // The cabin's air: it fills in two minutes and empties in three (5.0 to 0.08 psi), as the handbook has it.
    const p0 = S.p;
    if (S.hatch > 0) S.p = 0;
    else if (S.dump) { S.p *= Math.exp((-dt * BASE_RATE) / 43.5); if (S.p < 0.016) { S.p = 0; S.dump = false; hatchPose(); stage().render(); } }
    else if (S.repress) { S.p = Math.min(1, S.p + (dt * BASE_RATE) / 120); if (S.p >= 1) { S.repress = false; stage().render(); } }
    S.flow += ((S.p !== p0 ? (S.dump ? Math.min(1, 0.25 + S.p) : 1) : 0) - S.flow) * (1 - Math.exp(-dt * 5));
    needle('LMCabinPressMeter', S.p * 0.48);
    needle('LMSuitPressMeter', 0.385 + Math.max(0, S.p - 0.8) * 0.5);
    const low = S.p * 4.8 < (S.wasLow ? 4.6 : 4.0);
    if (low && !S.wasLow && on === 'in' && breaker('LTG_MASTER_ALARM_CB')) S.alarm = true;
    S.wasLow = low;
    const fan = breaker(val('SuitFanRotary') === 2 ? 'ECS_SUIT_FAN_2_CB' : 'ECS_SUIT_FAN_1_CB') && val('SuitFanRotary') !== 0;
    const pump = val('GlycolRotary') !== 0 && breaker(val('GlycolRotary') === 1 ? 'ECS_GLYCOL_PUMP_1_CB' : 'ECS_GLYCOL_PUMP_2_CB');
    const tone = S.alarm || S.test === 1;
    sound.cabin(on === 'in' ? { p: S.p, fan, pump, flow: S.flow, tone } : null);
    if (S.running) S.event += dt;
    // ---- lights
    const flash = now % 1000 < 600, dsky = agc?.read();
    cabin.controls.forEach((c, i) => {
      if (c.kind !== 'light' && !c.name.startsWith('MasterAlarm')) return;
      const n = c.name;
      let k = 0;
      if (n.startsWith('MasterAlarm')) k = S.alarm || S.test === 1;
      else if (n === 'Panel_01_CW_Lights_CABIN') k = (low && on === 'in') || S.test === 2;
      else if (n.startsWith('Panel_01')) k = S.test === 2;
      else if (n.startsWith('Panel_02')) k = S.test === 3;
      else if (/^L(0|21)/.test(n)) k = S.test === 4;
      else if (/^L1[2-8]/.test(n)) k = S.test === 5;
      else if (/^L1[01]/.test(n)) k = S.test === 6;
      else if (/^L(19|20)/.test(n)) k = S.test === 7;
      else if (n.startsWith('DSKY_LIGHTS_')) { const key = n.slice(12); k = !!dsky?.lamp[key] && (flash || !['KEY_REL', 'OPR_ERR'].includes(key)); }
      if (S.lit.get(i) !== k) { S.lit.set(i, k); cabin.glow(i, k ? 1 : 0); }
    });
    agc?.step(dt);
    const floods = breaker('LTG_FLOOD_CB') && val('FloodSwitch') !== 0.5 ? 1 : 0;
    const flood = floods * Math.max(val('FloodRotary'), val('LtgFloodOhdFwdKnob'));
    S.flood += (flood - S.flood) * (1 - Math.exp(-dt * 6));
    const letters = breaker('INTGL_LTG_AC_CB') ? val('LtgIntegralKnob') : 0;
    S.letters += (letters - S.letters) * (1 - Math.exp(-dt * 6));
    // Your eyes open wider the less light there is.
    const open = 1.0 + 1.1 * (1 - S.flood);
    cabin.lamps(4.6 * open, 2.4 * open * ease(S.hatch), 2.3 * S.flood * open, S.letters);
    drawNumbers();
    cabin.step();
    if (said && now > sayUntil) { said = null; stage().render(); }
  }

  // ---- the numbers
  let drawn = '', drewAt = 0;
  const GREEN = '#63f58b', SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '+': 'gi', '-': 'g' };
  function digit(g, ch, x, y, w, h, color) {
    const s = SEG[ch];
    if (!s) return;
    g.strokeStyle = color;
    g.lineWidth = w * 0.17;
    g.lineCap = 'butt';
    const sl = w * 0.12, L = x + sl * 0.5, R = x + w - sl * 0.5, m = y + h / 2, i = g.lineWidth * 0.6;
    const line = (a, b, c, d) => { const k = (yy) => sl * (0.5 - (yy - y) / h); g.beginPath(); g.moveTo(a + k(b), b); g.lineTo(c + k(d), d); g.stroke(); };
    if (s.includes('a')) line(L, y, R, y);
    if (s.includes('b')) line(R, y + i, R, m - i * 0.4);
    if (s.includes('c')) line(R, m + i * 0.4, R, y + h - i);
    if (s.includes('d')) line(L, y + h, R, y + h);
    if (s.includes('e')) line(L, m + i * 0.4, L, y + h - i);
    if (s.includes('f')) line(L, y + i, L, m - i * 0.4);
    if (s.includes('g')) line(L, m, R, m);
    if (s.includes('i')) line((L + R) / 2, y + h * 0.26, (L + R) / 2, y + h * 0.74);
  }
  function drawNumbers(force = false) {
    const now = performance.now();
    if (!force && now - drewAt < 80) return;
    const t = agc?.read(), h = hours(), clock = breaker('MISSION_TIMER_CB'), k = breaker('NUM_LTG_AC_CB');
    const s = Math.floor(h * 3600), mt = `${String(Math.floor(s / 3600) % 1000).padStart(3, '0')}${String(Math.floor(s / 60) % 60).padStart(2, '0')}${String(s % 60).padStart(2, '0')}`;
    const e = Math.floor(S.event), et = `${String(Math.floor(e / 60) % 60).padStart(2, '0')}${String(e % 60).padStart(2, '0')}`;
    const hide = t?.flash && now % 1000 > 700;
    const key = JSON.stringify([t, mt, et, hide, clock, k]);
    if (!force && key === drawn) return;
    drawn = key;
    drewAt = now;
    const g = cabin.numbers.getContext();
    g.fillStyle = '#040605';
    g.fillRect(0, 0, 1024, 512);
    if (!k) { cabin.numbers.update(true); return; }
    const put2 = (d, x, y, w, hh, gap) => d.forEach((c, i) => digit(g, c, x + i * gap, y, w, hh, GREEN));
    if (t) {
      const tag = (txt, x, y, w, hh, lit = true) => { if (!lit) return; g.fillStyle = GREEN; g.fillRect(x, y, w, hh); g.fillStyle = '#04140a'; g.font = '700 22px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = txt.split('|'); L.forEach((q, i) => g.fillText(q, x + w / 2, y + hh / 2 + (i - (L.length - 1) / 2) * 26)); };
      tag('COMP|ACTY', 18, 14, 112, 108, t.acty);
      const on_ = agc.power;
      tag('PROG', 182, 14, 104, 30, on_);
      put2(t.prog, 190, 60, 34, 60, 52);
      tag('VERB', 18, 138, 104, 30, on_);
      tag('NOUN', 182, 138, 104, 30, on_);
      if (!hide) { put2(t.verb, 24, 184, 34, 60, 52); put2(t.noun, 190, 184, 34, 60, 52); }
      t.r.forEach((r, i) => {
        const y = 262 + i * 80;
        if (on_) { g.fillStyle = GREEN; g.fillRect(20, y, 264, 4); }
        digit(g, r.sign, 16, y + 15, 26, 50, GREEN);
        put2(r.d, 58, y + 12, 32, 56, 47);
      });
    }
    const amber = '#dfe7d4';
    if (clock) {
      [...mt].forEach((c, i) => digit(g, c, 338 + i * 72 + (i > 2 ? 18 : 0) + (i > 4 ? 18 : 0), 14, 40, 54, amber));
      [...et].forEach((c, i) => digit(g, c, 338 + i * 66 + (i > 1 ? 14 : 0), 114, 38, 54, amber));
    }
    cabin.numbers.update(true);
  }

  // ---------------------------------------------------------------- which control you're at, and its name
  Effect.ShadersStore.cabinTagVertexShader = 'attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; varying vec2 vUv; void main() { vUv = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }';
  Effect.ShadersStore.cabinTagFragmentShader = 'precision highp float; uniform sampler2D sheet; varying vec2 vUv; void main() { vec4 t = texture2D(sheet, vUv); if (t.a < 0.02) discard; gl_FragColor = t; }';
  let tag = null, tagged = -1;
  function name(i, eye) {
    if (!tag) {
      const tex = new DynamicTexture('cabin-tag', { width: 768, height: 112 }, scene, true), m = new ShaderMaterial('cabin-tag', scene, { vertex: 'cabinTag', fragment: 'cabinTag' }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection'], samplers: ['sheet'], needAlphaBlending: true });
      m.setTexture('sheet', tex);
      m.backFaceCulling = false;
      const mesh = MeshBuilder.CreatePlane('cabin-tag', { width: 1, height: 112 / 768 }, scene);
      mesh.material = m;
      mesh.isPickable = false;
      mesh.renderingGroupId = 2;
      tex.hasAlpha = true;
      tag = { tex, mesh };
    }
    if (i < 0 || !on) { tag.mesh.setEnabled(false); tagged = -1; return; }
    const c = cabin.controls[i], mid = cabin.world(new Vector3(...c.mid)), d = eye.subtract(mid), far = d.length(), text = state(i);
    tag.mesh.setEnabled(true);
    tag.mesh.position.copyFrom(mid).addInPlace(d.scale(Math.min(0.35, 0.06 / far))).addInPlaceFromFloats(0, 0.012 + far * 0.028 + Math.min(0.03, c.r * 0.6), 0);
    tag.mesh.scaling.setAll(0.10 + far * 0.24);
    tag.mesh.lookAt(tag.mesh.position.scale(2).subtract(eye));
    if (tagged === text) return;
    tagged = text;
    const g = tag.tex.getContext();
    g.clearRect(0, 0, 768, 112);
    g.font = '600 46px system-ui, sans-serif';
    const w = Math.min(760, g.measureText(text).width + 56);
    g.fillStyle = 'rgba(10,12,14,0.86)';
    g.beginPath();
    g.roundRect(384 - w / 2, 12, w, 88, 20);
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 384, 58, 740);
    tag.tex.update(true);
  }
  const state = (i) => {
    const c = cabin.controls[i], v = S.state.get(i);
    if (c.kind === 'breaker') return `${c.label}: ${v ? 'in' : 'out'}`;
    if (c.kind === 'hatch' || c.kind === 'hatchhandle') return S.hatchTo ? 'Close the hatch' : 'Open the hatch';
    return c.label ?? '';
  };

  // ---------------------------------------------------------------- moving
  const eyeWorld = new Vector3(), tmp = new Vector3(), tmp2 = new Vector3();
  function aim(from, to) { const d = to.subtract(from); view.yaw = Math.atan2(d.x, d.z); view.pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z)); }
  /** Keeps you off the walls: the floor at the windows, and a step back towards the middle. */
  function within(l) {
    l.x = clamp(l.x, -0.72, 0.72);
    l.z = clamp(l.z, 0.46, 1.36);
    return l;
  }
  const floorAt = (l) => cabin.world(tmp2.set(l.x, FLOOR, l.z)).y;

  async function climb() {
    if (on || busy) return;
    busy = true;
    stage().close?.();
    try {
      await load();
      fit();
      sound.hush();
      outside.home();
      if (inXr()) {
        const f = inShip(new Vector3(0, PORCH, 2.75)), l = inShip(new Vector3(0, PORCH + 1.6, -8));
        await rig().moveTo(f, l, () => { on = 'porch'; crawl = 0; leaving = false; look('porch'); ajar(); floors(); });
        settle();
      } else {
        on = 'ride';
        ride = { t: 0, keys: UP };
        look('porch');
        ajar();
      }
    } finally { busy = false; }
    stage().show();
  }
  /** The hatch as they left it when they went out: pulled nearly shut. */
  function ajar() { S.p = 0; S.repress = S.dump = false; S.hatch = S.hatchTo = 0.12; hatchPose(); }
  function push() { if (S.hatchTo >= 1) return; S.hatchTo = 1; sound.work('hatch_open'); }
  /** In the headset, on your way through the hatch: you pull yourself along, or (`crawl`, -1 in or 1 out) are carried. */
  let crawl = 0, leaving = false, tall = 0;
  /** The headset's just been put on, aboard: you stand where you were. */
  async function arrive() {
    busy = true;
    try {
      if (on === 'ride') { ride = null; on = 'in'; S.hatch = S.hatchTo = 1; hatchPose(); }
      await rig().moveTo(cabin.world(new Vector3(-0.1, FLOOR, 1.0)), cabin.world(new Vector3(-0.1, 0.6, 9)), () => { look('in'); floors(); });
      settle();
    } finally { busy = false; }
    stage().show();
  }
  /** From the porch, backwards on to the ladder. */
  async function down() {
    if (busy) return;
    busy = true;
    try {
      const f = inShip(new Vector3(0, PORCH - 0.7, 3.2));
      await rig().moveTo(f, inShip(new Vector3(0, PORCH + 0.6, -8)), () => { on = 'ladder'; leaving = true; hold.left = hold.right = null; });
      Object.assign(me, { x: f.x, z: f.z, floor: f.y, v: 0, vx: 0, vz: 0, up: false });
    } finally { busy = false; }
    stage().show();
  }
  function enter() { if (inXr()) { push(); crawl = -1; leaving = false; stage().render(); } }
  /** Down the ladder again (`quick`: you're off somewhere else). */
  async function leave(quick = false) {
    if (!on || (busy && !quick)) return;
    if (!quick && on === 'in' && S.hatch < 1) {
      if (S.p > 0.02) { say('The cabin is full of air. Let it out first, then open the hatch.'); return; }
      if (S.hatchTo === 0) { hatch(); say('The hatch is opening.'); return; }
      return;
    }
    const off = () => { on = null; ride = null; crawl = 0; leaving = false; hold.left = hold.right = null; look(false); name(-1); sound.cabin(null); floors(); };
    if (quick) { off(); return; }
    if (!inXr()) {
      if (ride) return;
      on = 'ride';
      name(-1);
      ride = { t: 0, keys: DOWN };
      stage().close?.();
      stage().show();
      return;
    }
    busy = true;
    try {
      if (on === 'in') {
        // Turned round to the back, to go out feet first.
        await rig().moveTo(inShip(new Vector3(0, MIDDLE.y + FLOOR, 1.28)), inShip(new Vector3(0, 4.6, -8)), () => { on = 'porch'; leaving = true; crawl = 0; tall = 0; name(-1); });
      } else {
        const f = inShip(new Vector3(0, 0, 5.5)), l = inShip(new Vector3(0, 2.4, 0));
        await rig().moveTo(new Vector3(f.x, at().ground.height(f.x, f.z), f.z), new Vector3(l.x, rig().camera.position.y, l.z), off);
        outside.settle();
      }
    } finally { busy = false; }
    stage().show();
  }
  /** Which floor can be jumped to: none, aboard. */
  function floors() {
    const t = rig()?.xr?.teleportation;
    if (!t) return;
    if (on) t.removeFloorMesh(outside.floor); else t.addFloorMesh(outside.floor);
  }
  function settle() {
    const p = rig().camera.position;
    Object.assign(me, { x: p.x, z: p.z, v: 0, vx: 0, vz: 0, up: false });
    tall = 0;
    me.floor = on === 'in' ? floorAt(cabin.local(p)) : inShip(tmp.set(0, sill(toShip(p).z), 2.6)).y;
  }

  /** Each frame, on a screen. Says whether it has put the camera somewhere. */
  function flat(dt) {
    if (!on) return false;
    if (ride) {
      const from = ride.t, k = ride.keys, was = ride.part;
      ride.t += dt;
      for (const [t, , , what] of k) if (what && t > from && t <= ride.t) happen(what);
      const n = k.findIndex(([t]) => t > ride.t);
      if (n < 0) {
        if (k === DOWN) {
          const p = camera.position;
          on = null; ride = null;
          look(false); sound.cabin(null); floors();
          Object.assign(me, { x: p.x, z: p.z, floor: at().ground.height(p.x, p.z), v: 0, vx: 0, vz: 0, up: false });
          stage().show();
          return true;
        }
        ride = null;
        on = 'in';
        stage().show();
      } else {
        const [a, pa, la] = k[n - 1], [b, pb, lb] = k[n], t = ease((ride.t - a) / (b - a));
        const p = inShip(Vector3.Lerp(new Vector3(...pa), new Vector3(...pb), t)), l = inShip(Vector3.Lerp(new Vector3(...la), new Vector3(...lb), t));
        camera.position.copyFrom(p);
        aim(p, l);
        camera.rotation.y = view.yaw;
        camera.rotation.x = view.pitch;
        me.x = p.x; me.z = p.z; me.floor = p.y - EYE;
        const z = toShip(p, tmp).z;
        ride.part = z > 3.05 ? 'ladder' : z > 2.3 ? 'porch' : z > 1.5 ? 'hatch' : 'step';
        if (ride.part !== was) stage().render();
        return true;
      }
    }
    const l = cabin.local(camera.position);
    cabin.local(tmp.copyFrom(camera.position).addInPlaceFromFloats(want.x * 0.5 * dt, 0, want.z * 0.5 * dt), l);
    within(l);
    l.y = FLOOR + EYE;
    cabin.world(l, camera.position);
    me.x = camera.position.x; me.z = camera.position.z; me.floor = camera.position.y - EYE;
    return true;
  }
  /** What's heard, or done, along the way. */
  function happen(what) {
    if (what === 'grab') sound.grab();
    else if (what === 'stamp' || what === 'knees') sound.touch('metal', what === 'stamp' ? 0.9 : 0.5);
    else if (what === 'push') push();
    else if (what === 'in') look('in');
    else if (what === 'out') look('porch');
    else if (what === 'land') sound.land(1);
  }
  let hover = -1;
  const RAY = { o: new Vector3(), d: new Vector3() };
  function screenRay(x, y) {
    const r = scene.createPickingRay(x, y, Matrix.IdentityReadOnly, camera);
    RAY.o.copyFrom(r.origin);
    RAY.d.copyFrom(r.direction);
    return RAY;
  }
  function pointer(x, y) { if (on !== 'in' || inXr()) return; const r = screenRay(x, y); hover = cabin.aimed(r.o, r.d); name(hover, r.o); document.body.style.cursor = hover >= 0 ? 'pointer' : ''; }
  function click(x, y) {
    if (on !== 'in' || inXr()) return false;
    const r = screenRay(x, y), i = cabin.aimed(r.o, r.d, 0.016);
    if (i < 0) return false;
    use(i);
    hover = i;
    name(i, r.o);
    return true;
  }

  // ---- in the headset
  const hold = { left: null, right: null }, tight = { left: false, right: false }, poked = { left: -1, right: -1 };
  /** Where the ladder and the porch's rails can be gripped (Challenger's frame). */
  function rung(l) {
    const k = clamp((l.y - 0.8) / 2.15, 0, 1), z = 4.28 + (2.72 - 4.28) * k;
    if (l.y > 0.55 && l.y < 3.3 && Math.abs(l.x) < 0.36 && Math.abs(l.z - z) < 0.2) return true;
    return l.y > 2.9 && l.y < 4.5 && l.z > 1.95 && l.z < 3.3 && Math.abs(l.x) > 0.28 && Math.abs(l.x) < 0.6;
  }
  function handsNow(r, dt, f) {
    const tracked = r.xr.baseExperience.featuresManager.getEnabledFeature('xr-hand-tracking'), worn = { left: null, right: null };
    for (const source of r.xr.input.controllers) {
      const side = source.inputSource.handedness;
      if (side !== 'left' && side !== 'right') continue;
      const hand = source.inputSource.hand ? bare.read(side, tracked?.getHandByControllerId(source.uniqueId) ?? null, dt) : null;
      if (source.inputSource.hand && !hand) continue;
      const node = source.grip ?? source.pointer, mc = source.motionController, spot = hand ? hand.at : node.getAbsolutePosition();
      const squeeze = hand ? hand.closed : (mc?.getComponent('xr-standard-squeeze')?.value ?? 0), trigger = hand ? (hand.pinched ? 1 : 0) : (mc?.getComponent('xr-standard-trigger')?.value ?? 0);
      if (!hand && mc?.rootMesh) mc.rootMesh.setEnabled(false);
      worn[side] = { grip: hand ? null : node, pointer: source.pointer, at: hand?.wrist, q: hand?.q };
      const closed = Math.max(squeeze, trigger * 0.8);
      const dir = source.pointer.getDirection(Vector3.Forward());
      f({ side, source, spot, squeeze, trigger, tip: hand ? hand.pinch : source.pointer.getAbsolutePosition().add(dir.scale(0.07)), ray: hand ? null : { o: source.pointer.getAbsolutePosition(), d: dir } });
      worn[side].closed = closed;
    }
    for (const side of ['left', 'right']) gloves()?.wear(side, worn[side], worn[side]?.closed ?? 0, dt);
  }
  /** Each frame, in the headset. Says whether it has you. */
  function xr(r, dt, lead) {
    if (busy) return true;
    const here = at();
    if (here?.name !== 'lm') return false;
    const cam = r.camera, p = cam.position;
    if (!on || on === 'ladder') {
      // Up the ladder by hand: take hold, pull down.
      if (!lm && loading) return false;
      const grips = [];
      for (const source of r.xr.input.controllers) {
        const side = source.inputSource.handedness, mc = source.motionController;
        if (side !== 'left' && side !== 'right') continue;
        const squeeze = source.inputSource.hand ? (bare.read(side, r.xr.baseExperience.featuresManager.getEnabledFeature('xr-hand-tracking')?.getHandByControllerId(source.uniqueId) ?? null, 0)?.closed ?? 0) : (mc?.getComponent('xr-standard-squeeze')?.value ?? 0);
        const spot = (source.grip ?? source.pointer).getAbsolutePosition();
        if (squeeze > 0.6 && !hold[side] && cabin && rung(toShip(spot))) { hold[side] = spot.clone(); buzz(source, 0.4, 30); sound.grab(); }
        else if (squeeze < 0.35) hold[side] = null;
        if (hold[side]) grips.push([hold[side], spot]);
      }
      if (!cabin) { if (Math.hypot(...['x', 'z'].map((k) => toShip(p)[k] - (k === 'z' ? 4 : 0))) < 3) load(); return false; }
      if (!on && !grips.length) return false;
      if (!on) { fit(); look('porch'); ajar(); on = 'ladder'; leaving = false; me.up = false; floors(); }
      if (grips.length) {
        const d = new Vector3();
        for (const [g, s] of grips) d.addInPlace(g.subtract(s).scaleInPlace(1 / grips.length));
        p.x += d.x; p.z += d.z;
        me.floor += d.y;
      }
      const ground = here.ground.height(p.x, p.z), l = toShip(p);
      me.x = p.x; me.z = p.z;
      if (me.floor < ground + 0.02) { me.floor = ground; if (!grips.length) { on = null; look(false); floors(); hold.left = hold.right = null; return false; } }
      const top = inShip(tmp.set(0, PORCH, 2.62)).y;
      // Feet nearly up to the porch: step onto it.
      if (me.floor > top - 0.45) { hold.left = hold.right = null; busy = true; r.moveTo(inShip(new Vector3(0, PORCH, 2.75)), inShip(new Vector3(0, PORCH + 1.6, -8)), () => { on = 'porch'; crawl = 0; leaving = false; }).then(() => { busy = false; settle(); stage().show(); }); return true; }
      // Let go, away from the rungs: you fall, slowly.
      if (!grips.length && (Math.abs(l.x) > 0.8 || l.z > 5.4)) { on = null; look(false); floors(); me.up = true; me.v = 0; return false; }
      p.y = me.floor + cam.realWorldHeight;
      handsNow(r, dt, () => {});
      return true;
    }
    if (on === 'porch') {
      const l = toShip(p), z0 = l.z;
      // Hands on the hatch's edge, or the floor, pull you through.
      let pull = 0, n = 0;
      handsNow(r, dt, (h) => {
        const q = toShip(h.spot, tmp2), reach = q.z - z0, shutHand = h.squeeze > 0.6;
        if (shutHand && !hold[h.side] && q.y < 4.6 && q.z < 2.75 && Math.abs(q.x) < 0.75) { hold[h.side] = { reach }; push(); buzz(h.source, 0.4, 30); sound.grab(); if (crawl) { crawl = 0; } }
        else if (!shutHand && h.squeeze < 0.35) hold[h.side] = null;
        if (hold[h.side]) { pull += reach - hold[h.side].reach; hold[h.side].reach = reach; n++; }
      });
      if (n) l.z -= pull / n;
      l.z += crawl * 0.3 * dt;
      // (The stick walks you slower here than outside.)
      p.x -= (lead?.x ?? 0) * 0.6 * dt; p.z -= (lead?.z ?? 0) * 0.6 * dt;
      const stuck = S.hatch < 0.85 && !leaving ? 2.5 : 1.2;
      l.z = clamp(l.z, stuck, 2.85);
      const wide = l.z > 1.7 && l.z < 2.4 ? 0.2 : 0.36;
      l.x = clamp(l.x, -wide, wide);
      inShip(l, tmp);
      p.x = tmp.x; p.z = tmp.z; me.x = p.x; me.z = p.z;
      // Down on your belly under the computer, and up again beyond; kneel in your own room and you're there already.
      const h = cam.realWorldHeight;
      tall = tall ? tall + (h - tall) * (1 - Math.exp(-dt * 1.5)) : h;
      const ground = inShip(tmp.set(l.x, sill(l.z), l.z)).y, roof = inShip(tmp.set(l.x, under(l.z), l.z)).y;
      me.floor = Math.min(ground, roof - tall);
      p.y = me.floor + h;
      if (l.z < 1.9 !== shell[1].isEnabled()) look(l.z < 1.9 ? 'in' : 'porch');
      if (leaving && l.z > 2.55) { leaving = false; crawl = 0; hold.left = hold.right = null; stage().show(); }
      else if (!leaving && l.z < 1.31) { on = 'in'; crawl = 0; hold.left = hold.right = null; look('in'); tall = 0; stage().show(); }
      return true;
    }
    // ---- inside
    const stick = -0.45; // (what the stick has walked you, held back: there's no room)
    p.x += (lead?.x ?? 0) * stick * dt;
    p.z += (lead?.z ?? 0) * stick * dt;
    const l = within(cabin.local(p));
    cabin.world(l, tmp);
    p.x = tmp.x; p.z = tmp.z;
    me.x = p.x; me.z = p.z;
    me.floor = floorAt(l);
    p.y = me.floor + cam.realWorldHeight;
    let shown = -1;
    handsNow(r, dt, (h) => {
      const near = cabin.near(h.tip);
      const ui = r.xr.pointerSelection?.getMeshUnderPointer?.(h.source.uniqueId);
      const i = near >= 0 ? near : h.ray && !ui ? cabin.aimed(h.ray.o, h.ray.d, 0.02) : -1;
      if (i >= 0 && (shown < 0 || h.side === 'right')) shown = i;
      const t = Math.max(h.squeeze, h.trigger) > 0.6, was = tight[h.side];
      tight[h.side] = was ? Math.max(h.squeeze, h.trigger) > 0.3 : t;
      if (t && !was && i >= 0 && !ui) { use(i); buzz(h.source, 0.5, 20); }
      // A button is pushed with a fingertip, nothing to squeeze.
      const c = near >= 0 ? cabin.controls[near] : null, press = c?.kind === 'push' && Vector3.Distance(cabin.world(tmp.set(...c.mid), tmp), h.tip) < 0.013;
      if (press && poked[h.side] !== near) { poked[h.side] = near; use(near); buzz(h.source, 0.5, 20); }
      else if (!press && near !== poked[h.side]) poked[h.side] = -1;
    });
    name(shown, eyeWorld.copyFrom(cam.globalPosition));
    return true;
  }

  // ---------------------------------------------------------------- words
  let page = 0;
  const key = (...k) => { for (const x of k) agc?.key(x); sound.work('button'); };
  function card() {
    const where = { kicker: 'Apollo 17 · Challenger' };
    const out = ride?.keys === DOWN || leaving;
    if (on === 'ladder' || (on === 'ride' && (ride.part ?? 'ladder') === 'ladder')) return { ...where, title: out ? 'Down the ladder' : 'Up the ladder', body: 'Nine rungs, and the lowest is about 80 cm above the pad, so they sprang up to it and stamped to shake off the dust. Gene Cernan said the rest was easy: a push with the legs, a pull with the arms.', actions: on === 'ladder' ? [act('Let go', () => leave())] : [act('Skip', skip)] };
    if (on === 'ride' || (on === 'porch' && leaving)) {
      const body = out ? 'They came out backwards, on their knees and then their bellies, feet first. The one inside held the hatch open and told the other which way to wriggle.'
        : ride.part === 'porch' ? 'The hatch was pulled nearly shut while they were out. It opens inward, so you kneel and push it in.'
          : ride.part === 'hatch' ? 'Head first, with your belly on the floor: the backpack only just passes under the computer. You stop when your helmet meets the step at the back.'
            : 'Now arch your back, get your knees under you, stand, and only then turn round. In a backpack that was the hard part.';
      return { ...where, title: out ? 'Out, feet first' : ride.part === 'step' ? 'On your feet' : 'In by the hatch', body, fact: on === 'porch' ? 'Grip the floor or the edge of the hatch, and push yourself out. Or let yourself be carried.' : null, actions: on === 'porch' ? [act('Back inside', () => { leaving = false; crawl = -1; stage().render(); }), act('Crawl out', () => { crawl = 1; stage().render(); }, { primary: true })] : [act('Skip', skip)] };
    }
    if (on === 'porch') return { ...where, title: 'The front porch', body: 'The way in is the square hatch at your feet, 81 cm wide, pulled nearly shut while they were out. They knelt, pushed it in, and crawled in head first on their bellies, so the backpack passed under the computer. Harrison Schmitt went in first; Gene Cernan was last off the Moon.', fact: 'Reach down, grip the edge of the hatch, and pull yourself in, hand over hand. Then keep going till you can stand.', actions: [act('Down the ladder', down), act('Crawl in', enter, { primary: true })] };
    const how = inXr() ? 'Reach for any switch, or point at it, and pull the trigger.' : 'Point at any switch and click it. Drag to look round.';
    const fact = said ?? how;
    if (page === 1) return { ...where, title: 'The computer', fact,
      body: 'Between the two men, below the windows. It is running the real Apollo program, Luminary 210, as it flew. You tell it a verb and a noun: verb 16, noun 65 shows the mission clock. Verb 35 lights every lamp.',
      actions: [act('Back', () => { page = 0; stage().render(); }), act('Lamp test', () => key('VERB', '3', '5', 'ENTR')), act('Clock', () => key('KEY REL', 'VERB', '1', '6', 'NOUN', '6', '5', 'ENTR')), act('Clear', () => key('RSET', 'KEY REL'))] };
    const full = S.p >= 1 || S.repress;
    return { ...where, title: 'Inside Challenger', fact,
      body: 'Two men lived three days in here, in about the space of a small van. Gene Cernan stood on the left, Harrison Schmitt on the right: there were no seats, to save weight. They slept in hammocks strung across where you are.',
      actions: [act('Climb down', () => leave()), act('The computer', () => { page = 1; stage().render(); }), act(full || S.p > 0.02 ? 'Let the air out' : 'Shut the hatch, let the air in', air, { primary: true, disabled: S.dump })] };
  }
  const skip = () => { if (ride) ride.t = ride.keys[ride.keys.length - 2][0]; if (ride?.keys === UP) look('in'), S.hatch = S.hatchTo = 1, hatchPose(); };
  const buttons = () => (on === 'ride' ? [act('Skip', skip)] : on === 'in' ? [act('Climb down', () => leave()), act(S.hatchTo ? 'Close the hatch' : 'Open the hatch', hatch)] : on === 'porch' ? [leaving ? act('Crawl out', () => { crawl = 1; }) : act('Crawl in', enter, { primary: true }), act('Down the ladder', down)] : on === 'ladder' ? [act('Let go', () => leave())] : []);
  return {
    load, climb, enter, arrive, down, leave, flat, xr, pointer, click, card, buttons, settle, floors, use,
    get on() { return on; },
    get inside() { return on === 'in'; },
    get cabin() { return cabin; }, get agc() { return agc; }, S,
    /** Each frame, whatever you're looking through. */
    step(dt) { if (on && cabin) systems(dt); },
    /** Straight in, with no climb. */
    async jump() { await load(); fit(); on = 'in'; ride = null; look('in'); const p = cabin.world(new Vector3(-0.42, FLOOR + EYE, 1.05)); camera.position.copyFrom(p); aim(p, cabin.world(new Vector3(-0.4, 0.45, 2.4))); camera.rotation.y = view.yaw; camera.rotation.x = view.pitch; stage().render(); },
  };
}

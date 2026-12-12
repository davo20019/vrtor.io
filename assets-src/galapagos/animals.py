"""The animals of /gal, built from published measurements. Every number here is a fraction of total length (TL)
unless it says otherwise; where each comes from is in animals.md next to this file.

  uv run --no-project --with numpy --with scipy --with scikit-image --with matplotlib --with fast-simplification \\
    python assets-src/galapagos/animals.py [names]

Writes apps/gal/public/models/animals.bin and animals.json.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from swimmers import turtle, surgeonfish
import reef as ruled  # noqa: E402
from kits import fish, flippered, ray, seahorse  # noqa: E402
from sdf import Pack, mesh, normals, smin  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'apps/gal/public/models/animals.bin'


# ------------------------------------------------------------------ requiem sharks

def carcharhinid(TL, m):
  """A requiem shark from Garrick (1982)-style measurements (fractions of TL, from the snout tip). The fins are thin
  plates that thin again toward their outlines, so trailing edges read as edges, not as rounded rims."""
  d1, d2, an, pec, pel = m['d1'], m['d2'], m['anal'], m['pec'], m['pel']
  d1_end = d1['origin'] + d1['base']
  d2_end = d2['origin'] + d2['base']
  an_end = an['origin'] + an['base']
  # First dorsal: falcate (hammerhead, Galápagos) or with a rounded apex and a long free tip (silky): `round` from 0 to 1.
  r = d1.get('round', 0.0)
  vertical = [
    # A broad triangle, the apex over the back half of its base, the rear margin concave, a free rear tip.
    {'ref': 'top', 'thick': 0.0085, 'edge': 0.04, 'pts': [
      (d1['origin'] - 0.004, -0.012), (d1['origin'] + 0.012, 0.030), (d1['origin'] + 0.030, 0.065 * (1 - 0.25 * r)),
      (d1['origin'] + 0.046 - 0.01 * r, d1['height'] * (0.93 - 0.03 * r)), (d1['origin'] + d1['apex'], d1['height']),
      (d1['origin'] + d1['apex'] + 0.010 + 0.006 * r, d1['height'] * (0.93 - 0.08 * r)),
      (d1['origin'] + d1['apex'] + 0.015 + 0.004 * r, d1['height'] * (0.72 - 0.05 * r)),
      (d1['origin'] + d1['apex'] + 0.024, d1['height'] * 0.45), (d1_end - 0.004, d1['height'] * 0.18),
      (d1_end + d1['free'], 0.004), (d1_end, -0.012)]},
    {'ref': 'top', 'thick': 0.0045, 'edge': 0.014, 'pts': [
      (d2['origin'] - 0.002, -0.008), (d2['origin'] + 0.010, d2['height'] * 0.7), (d2['origin'] + d2['base'] * 0.5, d2['height']),
      (d2['origin'] + d2['base'] * 0.75, d2['height'] * 0.65), (d2_end, d2['height'] * 0.25), (d2_end + d2['free'], 0.002), (d2_end, -0.008)]},
    {'ref': 'bottom', 'thick': 0.0045, 'edge': 0.014, 'pts': [
      (an['origin'] - 0.002, -0.008), (an['origin'] + 0.010, an['height'] * 0.7), (an['origin'] + an['base'] * 0.5, an['height']),
      (an['origin'] + an['base'] * 0.8, an['height'] * 0.6), (an_end, an['height'] * 0.25), (an_end + an['free'], 0.002), (an_end, -0.008)]},
    # The tail: the upper lobe long and raised, a notch near its tip, the lower lobe shorter and pointed down.
    {'thick': 0.0075, 'edge': 0.035, 'pts': m['caudal']},
  ]
  # Pectorals: long and falcate, set low, swept back and down. Outline as (span, chord) from the leading root.
  paired = [
    {'outline': pec['outline'], 'root': (pec['x'], pec['y'], pec['origin']), 'along': (1, -pec['droop'], -0.05), 'ahead': (0, 0.05, 1),
     'thick': 0.0085, 'edge': 0.035, 'curl': -0.012},
    {'outline': [(-0.005, 0.003), (0.55 * pel['span'], -0.02), (pel['span'], -0.045), (0.9 * pel['span'], -pel['base'] - 0.02), (0.3 * pel['span'], -pel['base'] - 0.012), (-0.005, -pel['base'])],
     'root': (pel['x'], pel['y'], pel['origin']), 'along': (0.7, -1, -0.1), 'ahead': (0, 0, 1), 'thick': 0.005, 'edge': 0.016},
  ]
  return {'TL': TL, 'profile': m['profile'], 'vertical': vertical, 'paired': paired, 'section': 2.15, 'marks': m.get('marks', {}),
          'box_x': 0.24, 'box_up': 0.2, 'box_down': 0.17, 'resolution': 210, 'blend': 0.010, **m.get('extra', {})}


def shark(m):
  """fish() for the sharks, plus what their skin shader needs: each vertex's byte is how far out on a fin it is (0 on
  the body, 100 at the fin's outline), and `marks` places the eye, the gill slits and the mouth on the body."""
  from kits import _z, body_profile, paired as paired_field, vertical_fin
  from sdf import chaikin, frame, loft, polygon_sdf
  g, f, _, meta = fish(m)
  L = m['TL']
  prof = body_profile(L, m['profile'])
  zs = [_z(L, r[0]) for r in m['profile']]

  def body(x, y, z):
    b = loft(x, y, z, prof, min(zs), max(zs), m.get('section', 2.1))
    return np.minimum(b, m['head'](x, y, z, L)) if 'head' in m else b

  def outline_v(v, fd):
    pts = []
    for s, h in fd['pts']:
      zz = float(_z(L, s))
      yy = float(prof(zz)[0]) + h * L if fd.get('ref') == 'top' else float(prof(zz)[1]) - h * L if fd.get('ref') == 'bottom' else h * L
      pts.append((zz, yy))
    return polygon_sdf(v[:, 2], v[:, 1], chaikin(pts, 2))

  def outline_p(v, pd):
    pts = chaikin([(a * L, b * L) for a, b in pd['outline']], 2)
    side = np.where(v[:, 0] >= 0, 1, -1)
    out = np.full(len(v), 1e3)
    for sg in (1, -1):
      o = np.array((sg * pd['root'][0] * L, pd['root'][1] * L, _z(L, pd['root'][2])))
      o, a, c, _ = frame(o, (sg * pd['along'][0], pd['along'][1], pd['along'][2]), (sg * pd['ahead'][0], pd['ahead'][1], pd['ahead'][2]))
      p = v - o
      d = polygon_sdf(p @ a, p @ c, pts)
      out = np.where(side == sg, d, out)
    return out

  def parts(v):
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    fb = body(x, y, z)
    best = np.full(len(v), np.inf)
    edge = np.zeros(len(v))
    for fd in m.get('vertical', []):
      ff = np.abs(vertical_fin(x, y, z, L, fd['pts'], fd['thick'], fd['edge'], prof=prof, ref=fd.get('ref')))
      take = ff < best
      best = np.where(take, ff, best)
      edge = np.where(take, outline_v(v, fd), edge)
    for pd in m.get('paired', []):
      ff = np.abs(paired_field(x, y, z, L, pd['outline'], pd['root'], pd['along'], pd['ahead'], pd['thick'], pd['edge'], pd.get('curl', 0)))
      take = ff < best
      best = np.where(take, ff, best)
      edge = np.where(take, outline_p(v, pd), edge)
    out = np.maximum(fb, 0) / (np.maximum(fb, 0) + np.maximum(-edge, 0) + 1e-4)
    out = np.where(fb < 0.004 * L, 0.0, np.clip(out, 0, 1))
    return np.round(out * 100).astype(int)

  meta['marks'] = marks(L, prof, m.get('marks', {}))
  return g, f, parts, meta


def marks(L, prof, mk):
  """Eye, gill slits and mouth as points on the body for the shader: eye (x, y, z, radius) on the right side; gills
  (z of the first slit, z of the fifth, y of their middle, half their length); mouth (z of the symphysis, z of the
  corners, half its width, y of the jaw)."""
  out = {}
  def at(s, ang):
    zz = float(L * (0.5 - s))
    top, bot, w, mid = (float(c) for c in prof(zz))
    h, cy = (top - bot) / 2, (top + bot) / 2
    a = np.radians(ang)
    n = 2.15
    return [w * abs(np.cos(a)) ** (2 / n), cy + np.sign(a) * h * abs(np.sin(a)) ** (2 / n), zz]
  if 'eye' in mk:
    e = mk['eye']
    # 'at': (x, y, s) as fractions of TL, for an eye that is not on the trunk (the hammerhead's, at the blade's end).
    p = [e['at'][0] * L, e['at'][1] * L, L * (0.5 - e['at'][2])] if 'at' in e else at(e['s'], e['angle'])
    out['eye'] = [round(float(c), 4) for c in (*p, e['d'] * L / 2)]
  if 'gills' in mk:
    gl = mk['gills']
    zz = float(L * (0.5 - gl['s'][0]))
    top, bot = float(prof(zz)[0]), float(prof(zz)[1])
    out['gills'] = [round(float(c), 4) for c in (L * (0.5 - gl['s'][0]), L * (0.5 - gl['s'][1]), bot + gl.get('y', 0.45) * (top - bot), gl['len'] * L / 2)]
  if 'mouth' in mk:
    mo = mk['mouth']
    zz = float(L * (0.5 - mo['s']))
    out['mouth'] = [round(float(c), 4) for c in (zz, L * (0.5 - mo['s'] - mo['len']), mo['width'] * L / 2, float(prof(zz)[1]))]
  return out


# Galápagos shark, Carcharhinus galapagensis: Garrick 1982, Table 63, the three largest specimens (1.57 to 2.48 m).
# Pre-D1 30.3, D1 base 9.7, height 10.4; pre-D2 63.2, D2 base 3.8, height 2.6; anal at 63.2, base 4.2, height 3.5;
# pectoral origin 22.6, anterior margin 22.2, base 6.4, distal margin 18.5; pelvic at 49.1; precaudal 74.1;
# upper caudal lobe 27.3, lower 14.5; trunk at the pectorals 12.3 wide, 12.2 high.
GALAPAGOS = carcharhinid(2.5, {
  'profile': [
    # s, top, bottom, half width
    # The snout bluntly rounded from above (a parabola through the mouth's width, 8.6 at 6.3) and depressed: the head
    # is wider than deep to the gills (Garrick 1982 Fig. 57; refs gs_revilla, gs_scotts).
    (0.000, 0.003, -0.003, 0.004),
    (0.008, 0.008, -0.006, 0.018),
    (0.025, 0.016, -0.011, 0.032),
    (0.050, 0.025, -0.018, 0.045),
    (0.080, 0.035, -0.026, 0.052),
    (0.120, 0.045, -0.035, 0.056),
    (0.186, 0.056, -0.047, 0.060),
    (0.226, 0.062, -0.058, 0.0615),
    (0.300, 0.067, -0.066, 0.064),
    (0.400, 0.064, -0.064, 0.061),
    (0.491, 0.055, -0.054, 0.051),
    (0.580, 0.042, -0.040, 0.038),
    (0.632, 0.033, -0.032, 0.028),
    (0.700, 0.024, -0.022, 0.019),
    (0.741, 0.020, -0.018, 0.015),
    (0.790, 0.016, -0.012, 0.010),
    (0.840, 0.012, -0.004, 0.006),
  ],
  'd1': {'origin': 0.303, 'base': 0.097, 'height': 0.104, 'apex': 0.052, 'free': 0.035},
  'd2': {'origin': 0.632, 'base': 0.038, 'height': 0.026, 'free': 0.036},
  'anal': {'origin': 0.632, 'base': 0.042, 'height': 0.035, 'free': 0.034},
  # Anterior margin 0.222 to the tip, base 0.064, distal margin about 0.18, free rear tip near the body.
  'pec': {'origin': 0.226, 'droop': 0.42, 'x': 0.035, 'y': -0.040, 'outline': [
    (-0.005, 0.004), (0.04, -0.012), (0.09, -0.045), (0.14, -0.095), (0.165, -0.128), (0.172, -0.142), (0.162, -0.140),
    (0.13, -0.122), (0.09, -0.108), (0.05, -0.098), (0.018, -0.090), (0.006, -0.078), (-0.005, -0.064)]},
  'pel': {'origin': 0.491, 'base': 0.060, 'span': 0.055, 'x': 0.02, 'y': -0.045},
  'caudal': [
    (0.733, -0.020), (0.770, -0.062), (0.800, -0.100), (0.823, -0.132), (0.836, -0.120), (0.846, -0.085), (0.860, -0.050),
    (0.876, -0.020), (0.896, 0.004), (0.922, 0.024), (0.944, 0.036), (0.952, 0.033), (0.972, 0.052), (1.000, 0.086),
    (0.975, 0.084), (0.920, 0.064), (0.850, 0.044), (0.780, 0.028), (0.741, 0.022)],
  # Eye: front at 6.0, 1.4 across (the orbit; the open eye in photos, gs_revilla, sk_cuba, is about 1.0); gill slits 18.6 to 23.3, about 3 long; mouth at 6.3, 4.7 long, 8.6 wide (Table 63).
  'marks': {'eye': {'s': 0.067, 'angle': 22, 'd': 0.010}, 'gills': {'s': (0.186, 0.233), 'len': 0.030, 'y': 0.42},
            'mouth': {'s': 0.063, 'len': 0.047, 'width': 0.086}},
})


# Whitetip reef shark, Triaenodon obesus: Taniuchi 1975, Table 1, the adult male of 1.26 m. Head short and depressed,
# snout blunt and broad, trunk slender; D2 large (base three quarters of D1's); pectorals smaller than a Carcharhinus'.
WHITETIP = carcharhinid(1.4, {
  'profile': [
    (0.000, 0.002, -0.002, 0.004),
    (0.008, 0.009, -0.006, 0.022),
    (0.025, 0.016, -0.011, 0.035),
    (0.050, 0.025, -0.017, 0.045),
    (0.100, 0.036, -0.029, 0.052),
    (0.150, 0.044, -0.039, 0.055),
    (0.188, 0.049, -0.047, 0.056),
    (0.250, 0.053, -0.052, 0.054),
    (0.353, 0.054, -0.052, 0.049),
    (0.476, 0.046, -0.044, 0.040),
    (0.560, 0.037, -0.035, 0.031),
    (0.621, 0.030, -0.028, 0.024),
    (0.700, 0.022, -0.019, 0.017),
    (0.765, 0.018, -0.015, 0.012),
    (0.800, 0.014, -0.010, 0.009),
    (0.840, 0.010, -0.004, 0.005),
  ],
  'd1': {'origin': 0.353, 'base': 0.080, 'height': 0.087, 'apex': 0.046, 'free': 0.032},
  'd2': {'origin': 0.624, 'base': 0.061, 'height': 0.056, 'free': 0.030},
  'anal': {'origin': 0.621, 'base': 0.058, 'height': 0.046, 'free': 0.027},
  # Anterior margin 0.145, base 0.055, inner margin 0.044: broad, not falcate.
  'pec': {'origin': 0.179, 'droop': 0.38, 'x': 0.034, 'y': -0.036, 'outline': [
    (-0.005, 0.004), (0.03, -0.008), (0.07, -0.035), (0.10, -0.068), (0.115, -0.088), (0.108, -0.093), (0.085, -0.091),
    (0.055, -0.086), (0.025, -0.079), (0.008, -0.068), (-0.005, -0.055)]},
  'pel': {'origin': 0.476, 'base': 0.054, 'span': 0.060, 'x': 0.02, 'y': -0.042},
  # Upper lobe 0.235, lower 0.131, notch 0.027.
  'caudal': [
    (0.755, -0.016), (0.785, -0.052), (0.810, -0.082), (0.828, -0.100), (0.842, -0.091), (0.850, -0.066), (0.862, -0.038),
    (0.880, -0.014), (0.900, 0.004), (0.925, 0.019), (0.948, 0.029), (0.957, 0.026), (0.975, 0.045), (1.000, 0.068),
    (0.975, 0.069), (0.920, 0.054), (0.850, 0.038), (0.790, 0.025), (0.765, 0.019)],
  # Eye: front at 3.9, 1.5 across (the orbit; the open eye in wt_110, wt_moc is about 0.8 to 0.9), high on the flat head; gill slits 14.3 to 18.8, 3.4 long; mouth at 2.8, 4.9 long,
  # 9.2 wide (Table 1).
  'marks': {'eye': {'s': 0.047, 'angle': 28, 'd': 0.009}, 'gills': {'s': (0.143, 0.188), 'len': 0.034, 'y': 0.45},
            'mouth': {'s': 0.028, 'len': 0.049, 'width': 0.092}},
})


# Silky shark, Carcharhinus falciformis, a 2.2 m adult: Garrick 1982, Table 75, the three largest (1.66 to 2.07 m,
# two of them eastern Pacific). Pre-D1 32.9, D1 base 8.9, height 8.0, its apex rounded and its rear tip long; pre-D2
# 64.6, D2 base 2.8, height 1.9, free tip 2.5 times its height; anal at 64.2; pectoral origin 21.8, anterior margin
# 20.1, distal 15.8, greatest width 9.3: long, narrow, falcate; pelvic at 49.4; upper caudal 26.9, lower 12.9;
# precaudal 74.1; trunk 11.5 wide and 10.4 high at the pectorals. Snout moderately long and bluntly pointed.
SILKY = carcharhinid(2.2, {
  'profile': [
    (0.000, 0.003, -0.003, 0.003),
    (0.008, 0.006, -0.005, 0.014),
    (0.025, 0.012, -0.009, 0.025),
    (0.050, 0.019, -0.014, 0.035),
    (0.072, 0.025, -0.019, 0.042),
    (0.120, 0.036, -0.029, 0.050),
    (0.218, 0.052, -0.052, 0.0575),
    (0.300, 0.057, -0.056, 0.058),
    (0.400, 0.055, -0.054, 0.055),
    (0.494, 0.047, -0.046, 0.046),
    (0.580, 0.036, -0.034, 0.034),
    (0.640, 0.029, -0.027, 0.027),
    (0.700, 0.022, -0.019, 0.018),
    (0.741, 0.018, -0.015, 0.014),
    (0.790, 0.014, -0.010, 0.009),
    (0.840, 0.010, -0.004, 0.005),
  ],
  'd1': {'origin': 0.329, 'base': 0.089, 'height': 0.080, 'apex': 0.044, 'free': 0.040, 'round': 0.8},
  'd2': {'origin': 0.646, 'base': 0.028, 'height': 0.019, 'free': 0.047},
  'anal': {'origin': 0.642, 'base': 0.035, 'height': 0.026, 'free': 0.045},
  'pec': {'origin': 0.218, 'droop': 0.40, 'x': 0.034, 'y': -0.038, 'outline': [
    (-0.005, 0.004), (0.04, -0.010), (0.09, -0.040), (0.135, -0.085), (0.158, -0.116), (0.166, -0.131), (0.157, -0.130),
    (0.13, -0.115), (0.09, -0.099), (0.05, -0.087), (0.02, -0.077), (0.006, -0.066), (-0.005, -0.056)]},
  'pel': {'origin': 0.494, 'base': 0.047, 'span': 0.049, 'x': 0.019, 'y': -0.042},
  'caudal': [
    (0.733, -0.018), (0.770, -0.058), (0.798, -0.092), (0.818, -0.118), (0.831, -0.108), (0.842, -0.078), (0.858, -0.046),
    (0.876, -0.018), (0.896, 0.004), (0.922, 0.024), (0.944, 0.035), (0.952, 0.032), (0.972, 0.051), (1.000, 0.084),
    (0.975, 0.083), (0.920, 0.063), (0.850, 0.043), (0.780, 0.027), (0.741, 0.021)],
  # Eye: front at 7.4, 1.3 across; gill slits 19.0 to 23.8, about 3 long; mouth at 7.2, 4.8 long, 7.6 wide.
  'marks': {'eye': {'s': 0.081, 'angle': 20, 'd': 0.010}, 'gills': {'s': (0.190, 0.238), 'len': 0.030, 'y': 0.42},
            'mouth': {'s': 0.072, 'len': 0.048, 'width': 0.076}},
})


def hammer(x, y, z, L):
  """The scalloped hammerhead's cephalofoil, its outline traced from Gilbert 1967 Pl. 10B (a 445 mm wide adult head
  from below) scaled to 25.5 % TL across, and checked on Kato et al. 1967 Fig. 42 and refs hh_underside, hh_cabo02:
  the front margin broadly arched with a notch in the middle and a scallop each side, a deeper notch at each nostril,
  the blade's end a square lobe with the eye on its outer face, the rear margin almost straight across at 7 to 8 % TL
  behind the snout and meeting the trunk 4.5 % TL out. A thin blade, thicker in the middle and at the eye lobes."""
  from kits import _z
  from sdf import chaikin, plate, polygon_sdf
  half = [(0.000, 0.004), (0.006, 0.0006), (0.016, 0.000), (0.035, 0.0006), (0.046, 0.0028), (0.054, 0.0018),
          (0.066, 0.003), (0.078, 0.006), (0.090, 0.0105), (0.097, 0.015), (0.101, 0.0215), (0.1055, 0.0245),
          (0.110, 0.0215), (0.116, 0.0205), (0.1225, 0.026), (0.1265, 0.036), (0.1275, 0.047), (0.1271, 0.059),
          (0.1250, 0.072), (0.1185, 0.0815), (0.108, 0.077), (0.093, 0.0728), (0.070, 0.0718), (0.054, 0.073),
          (0.045, 0.077), (0.040, 0.092), (0.034, 0.115)]
  pts = [(a * L, _z(L, s)) for a, s in half]
  full = np.array(pts + [(-a, b) for a, b in pts[::-1]])
  d = polygon_sdf(x, z, chaikin(full, 2))
  ax = np.abs(x) / L
  th = L * (0.0065 + 0.0055 * np.exp(-(ax / 0.045) ** 2) + 0.0020 * np.exp(-((ax - 0.122) / 0.008) ** 2))
  # The blade's leading half is the thick part (an aerofoil), and its middle is a little above the trunk's axis.
  return plate(d, y - 0.002 * L, th, 0.022 * L, tmin=0.0025)


# Scalloped hammerhead, Sphyrna lewini, a 2.0 m female (the Darwin and Wolf schools are mostly females of 1.5 to
# 2.2 m: Hearn et al. 2010). Gilbert 1967 Table 5, FAO 1984 and Royer et al. 2020 (adult fins): head 25.5 % of TL
# across with a notch in the middle and a scallop each side; D1 tall (15) and falcate over the pectoral insertion;
# D2 low with a long free tip almost to the tail; upper caudal 28.5, lower 10.5; precaudal 69.5.
HAMMERHEAD = carcharhinid(2.0, {
  'profile': [
    # Behind the head the trunk is a little deeper than wide (S. lewini's anterior trunk is laterally compressed:
    # Hoffmann et al. 2017); where the blades meet it, it is 9 % TL wide (Gilbert 1967 Pl. 10B).
    (0.000, 0.004, -0.004, 0.012),
    (0.030, 0.010, -0.009, 0.030),
    (0.070, 0.020, -0.017, 0.042),
    (0.120, 0.036, -0.030, 0.047),
    (0.190, 0.054, -0.050, 0.052),
    (0.260, 0.066, -0.061, 0.053),
    (0.330, 0.068, -0.063, 0.051),
    (0.420, 0.058, -0.055, 0.046),
    (0.500, 0.046, -0.043, 0.036),
    (0.570, 0.036, -0.032, 0.027),
    (0.640, 0.027, -0.022, 0.019),
    (0.695, 0.021, -0.016, 0.014),
    (0.740, 0.017, -0.011, 0.010),
    (0.780, 0.013, -0.006, 0.006),
  ],
  'd1': {'origin': 0.260, 'base': 0.095, 'height': 0.150, 'apex': 0.072, 'free': 0.030},
  'd2': {'origin': 0.570, 'base': 0.035, 'height': 0.023, 'free': 0.048},
  'anal': {'origin': 0.555, 'base': 0.052, 'height': 0.029, 'free': 0.040},
  # Span 12.5, anterior margin about 13.5, tips black in adults.
  'pec': {'origin': 0.190, 'droop': 0.40, 'x': 0.034, 'y': -0.040, 'outline': [
    (-0.005, 0.004), (0.03, -0.010), (0.065, -0.040), (0.092, -0.074), (0.104, -0.090), (0.098, -0.094), (0.078, -0.088),
    (0.052, -0.078), (0.024, -0.068), (0.008, -0.058), (-0.005, -0.048)]},
  'pel': {'origin': 0.420, 'base': 0.050, 'span': 0.050, 'x': 0.02, 'y': -0.040},
  'caudal': [
    (0.690, -0.014), (0.715, -0.050), (0.740, -0.085), (0.752, -0.098), (0.764, -0.088), (0.775, -0.060), (0.790, -0.030),
    (0.810, -0.008), (0.840, 0.012), (0.880, 0.030), (0.920, 0.046), (0.935, 0.048), (0.945, 0.044), (0.965, 0.065),
    (1.000, 0.108), (0.975, 0.106), (0.920, 0.082), (0.850, 0.056), (0.760, 0.032), (0.700, 0.022)],
  # Eye at the end of each blade; gill slits 16.3 to 20 (Gilbert 1967 Table 5); the mouth broadly arched, its apex at
  # 4.8 and corners at 9.3, 6.5 wide (Gilbert 1967 Pl. 10B, measured).
  'marks': {'eye': {'at': (0.1262, 0.001, 0.036), 'd': 0.014}, 'gills': {'s': (0.163, 0.200), 'len': 0.032, 'y': 0.36},
            'mouth': {'s': 0.048, 'len': 0.045, 'width': 0.065}},
  'extra': {'head': lambda x, y, z, L: hammer(x, y, z, L),
    'box_x': 0.15, 'box_up': 0.24, 'box_down': 0.12},
})


# Whale shark, Rhincodon typus, an 11.4 m adult female, the size of those that pass Darwin (Acuña-Marrero et al. 2014:
# mean 11.35 m, 74 of 75 with distended bellies). Bigelow & Schroeder 1948 (a 5.3 m female) with the adult changes
# from Garrick 1964: head broad and flat with the mouth at its front edge (16 % of TL wide), trunk 18.5 wide and 14.2
# high at the pectorals, D1 nearly an equilateral triangle at 40, D2 a third of it, tail lunate with the lower lobe
# 45 % of the upper; three ridges each side, the lowest a keel on the peduncle.
def whale_ridges(f, x, y, z, L):
  s = 0.5 - z / L
  ang = np.arctan2(y, np.abs(x) + 1e-6)
  r = np.sqrt(x ** 2 + y ** 2)
  along = np.clip((s - 0.10) / 0.06, 0, 1) * np.clip((0.78 - s) / 0.08, 0, 1)
  bump = 0.0
  for a0, h in ((1.15, 0.0035), (0.62, 0.0040), (0.12, 0.0045)):
    bump = bump + h * L * np.exp(-((ang - a0) / 0.06) ** 2)
  # The middle ridge from the head to D1.
  bump = bump + 0.003 * L * np.exp(-((np.abs(x)) / (0.006 * L)) ** 2) * (y > 0) * np.clip((0.40 - s) / 0.05, 0, 1)
  return f - bump * along * (r > 0.01 * L)


WHALESHARK = carcharhinid(11.4, {
  'profile': [
    (0.000, 0.010, -0.012, 0.048),
    (0.006, 0.018, -0.022, 0.068),
    (0.030, 0.030, -0.033, 0.081),
    (0.080, 0.040, -0.046, 0.088),
    (0.140, 0.055, -0.062, 0.092),
    (0.180, 0.065, -0.071, 0.0925),
    (0.250, 0.074, -0.080, 0.088),
    (0.330, 0.077, -0.082, 0.080),
    (0.400, 0.074, -0.076, 0.070),
    (0.460, 0.067, -0.066, 0.060),
    (0.550, 0.054, -0.048, 0.047),
    (0.620, 0.043, -0.035, 0.037),
    (0.680, 0.034, -0.025, 0.032),
    (0.736, 0.027, -0.019, 0.030),
    (0.770, 0.021, -0.012, 0.022),
    (0.795, 0.015, -0.006, 0.011),
  ],
  'd1': {'origin': 0.400, 'base': 0.085, 'height': 0.075, 'apex': 0.040, 'free': 0.028},
  'd2': {'origin': 0.620, 'base': 0.032, 'height': 0.028, 'free': 0.034},
  'anal': {'origin': 0.630, 'base': 0.027, 'height': 0.027, 'free': 0.028},
  'pec': {'origin': 0.180, 'droop': 0.30, 'x': 0.060, 'y': -0.050, 'outline': [
    (-0.005, 0.004), (0.04, -0.010), (0.085, -0.045), (0.118, -0.085), (0.130, -0.102), (0.122, -0.108), (0.095, -0.100),
    (0.060, -0.090), (0.028, -0.080), (0.008, -0.068), (-0.005, -0.050)]},
  'pel': {'origin': 0.460, 'base': 0.040, 'span': 0.045, 'x': 0.03, 'y': -0.055},
  # Lunate: upper margin about 0.24 at 40 degrees, lower lobe 0.11.
  'caudal': [
    (0.725, -0.018), (0.750, -0.055), (0.772, -0.088), (0.783, -0.102), (0.795, -0.093), (0.804, -0.066), (0.815, -0.036),
    (0.830, -0.006), (0.850, 0.030), (0.876, 0.075), (0.900, 0.120), (0.920, 0.160), (0.932, 0.185), (0.922, 0.183),
    (0.895, 0.150), (0.860, 0.105), (0.820, 0.066), (0.780, 0.038), (0.740, 0.026)],
  # Eye minute (0.5), just behind the mouth's corner, low on the side of the head; five huge gill slits, 6.6 to 9.3 long,
  # the 3rd and 4th over the pectoral origin; the mouth across the front of the head, 16 wide (B&S 1948).
  'marks': {'eye': {'s': 0.042, 'angle': 4, 'd': 0.006}, 'gills': {'s': (0.128, 0.200), 'len': 0.085, 'y': 0.50},
            'mouth': {'s': 0.004, 'len': 0.022, 'width': 0.160}},
  'extra': {'carve': whale_ridges, 'box_x': 0.17, 'box_up': 0.2, 'box_down': 0.15, 'resolution': 230},
})


# ------------------------------------------------------------------ rays

def eagle_head(x, y, z, L, W):
  """The eagle ray's head: deep, short and broad, projecting well ahead of the pectoral origins, ending in a fleshy
  duck-bill rostral lobe (White et al. 2010)."""
  cz = L * 0.5 - 0.13 * L
  head = np.sqrt((x / (0.072 * W)) ** 2 + ((y - 0.02 * L) / (0.055 * W)) ** 2 + ((z - cz) / (0.15 * L)) ** 2) - 1
  bill = np.sqrt((x / (0.045 * W)) ** 2 + ((y + 0.005 * L) / (0.022 * W)) ** 2 + ((z - (L * 0.5 - 0.04 * L)) / (0.07 * L)) ** 2) - 1
  return smin(head * 0.06 * W, bill * 0.03 * W, 0.02 * W)


def cownose_head(x, y, z, L, W):
  """The cownose's head: narrow and high, the front a pair of low rounded lobes over the subrostral lobes."""
  cz = L * 0.5 - 0.12 * L
  head = np.sqrt((x / (0.06 * W)) ** 2 + ((y - 0.03 * L) / (0.05 * W)) ** 2 + ((z - cz) / (0.13 * L)) ** 2) - 1
  return head * 0.05 * W


# Pacific eagle ray, Aetobatus laticeps, 1.4 m across (Galápagos adults 1.3 to 1.5 m). Proportions of A. narinari
# (White et al. 2010 Table 2): disc length 59.7 % of the width, the wing tips 39.2 % back from the snout, pectoral
# origin at 16.2, insertion 51.7, disc thickness 11.3, the whip tail 2.1 to 2.5 times the width.
EAGLERAY = {
  'DW': 1.40, 'DL': 0.836, 'TL': 3.6,
  # (across as a fraction of DW, along as a fraction of DL from the snout)
  # Wing tips narrowly rounded, the rear margin concave near the tip and almost straight further in (White et al. 2010).
  'outline': [(0.0, 0.02), (0.030, 0.035), (0.050, 0.09), (0.062, 0.16), (0.075, 0.27), (0.20, 0.37), (0.33, 0.47),
              (0.44, 0.575), (0.488, 0.632), (0.501, 0.656), (0.494, 0.672), (0.465, 0.683), (0.39, 0.715),
              (0.27, 0.79), (0.16, 0.885), (0.10, 0.97), (0.075, 1.0), (0.050, 0.95), (0.036, 0.87), (0.030, 0.98), (0.0, 1.02)],
  'thick': 0.090, 'body_w': 0.30, 'wing_thick': 0.030, 'droop': 0.03, 'tail_r': 0.022,
  'head': eagle_head, 'resolution': 190,
}

# Golden cownose ray, Rhinoptera steindachneri, 0.8 m across. Disc width 1.6 to 1.8 times its length (FAO); a
# notched, two-lobed snout; angular, falcate wing tips; a short whip tail about the disc's width.
COWNOSE = {
  'DW': 0.80, 'DL': 0.47, 'TL': 1.30,
  # The wing tips pointed and swept back, the rear margin concave (refs cn_galapagos, cownose_drawing_evermann_jenkins1891).
  'outline': [(0.0, 0.03), (0.020, 0.0), (0.050, 0.01), (0.066, 0.06), (0.070, 0.12), (0.085, 0.15), (0.22, 0.28),
              (0.36, 0.42), (0.45, 0.54), (0.49, 0.61), (0.502, 0.648), (0.495, 0.662), (0.465, 0.668), (0.40, 0.685),
              (0.30, 0.725), (0.20, 0.790), (0.13, 0.880), (0.095, 0.97), (0.08, 1.0), (0.05, 0.96), (0.035, 0.90),
              (0.030, 0.99), (0.0, 1.02)],
  'thick': 0.10, 'body_w': 0.26, 'wing_thick': 0.030, 'droop': 0.02, 'tail_r': 0.020,
  'head': cownose_head, 'resolution': 180,
}


# ------------------------------------------------------------------ turtle, sea lion, penguin

# Galápagos sea lion, an adult female of standard length 1.5 m (Blakeway et al. 2021: 1.45 to 1.60 m, 57 to 77 kg).
# Fineness 5.5, thickest 40 % back (Feldkamp 1987); fore-flippers 0.26 SL with chord 0.3 of their length; hind
# flippers 0.20 SL fanning to 0.10 SL. Strokes about 1 Hz, clapping the fore-flippers in under the chest, then gliding.
SEALION = {
  'TL': 1.5,
  # A dog-like head (refs sealion_underwater_keats, sealion_delso_dd27): the muzzle sits low and steps up to the
  # forehead at the eyes (0.07 SL); the crown to the ears at 0.13 SL (head 0.13 SL, Blakeway 2021 refs); the neck is
  # long and as thick as the head, then the body swells to its girth 0.40 back (Feldkamp 1987).
  'profile': [
    (0.000, 0.002, -0.012, 0.006),
    (0.015, 0.012, -0.020, 0.014),
    (0.035, 0.020, -0.026, 0.020),
    (0.055, 0.030, -0.030, 0.026),
    (0.075, 0.040, -0.034, 0.033),
    (0.100, 0.045, -0.040, 0.040),
    (0.130, 0.047, -0.046, 0.044),
    (0.170, 0.053, -0.056, 0.052),
    (0.250, 0.074, -0.080, 0.074),
    (0.400, 0.090, -0.090, 0.090),
    (0.550, 0.081, -0.076, 0.079),
    (0.700, 0.056, -0.050, 0.053),
    (0.820, 0.032, -0.030, 0.036),
    (0.880, 0.019, -0.018, 0.034),
    (0.920, 0.010, -0.010, 0.022),
    (0.950, 0.004, -0.004, 0.008),
  ],
  # The ear pinnae: small rolled flaps, about 4 cm, lying back along the head behind the eyes (otariids, "eared seals").
  'shell': lambda x, y, z, L: sealion_ears(x, y, z, L),
  'shell_blend': 0.004,
  'whiskers': True,
  'box_x': 0.34, 'box_up': 0.14, 'box_down': 0.2, 'resolution': 280, 'blend': 0.012,
  'flippers': [
    {'outline': [(0.0, 0.020), (0.08, 0.016), (0.18, -0.008), (0.26, -0.048), (0.245, -0.072), (0.15, -0.080),
                 (0.06, -0.075), (0.0, -0.058)],
     'root': (0.075, -0.045, 0.21), 'along': (1, -0.35, -0.25), 'ahead': (0, 0.1, 1), 'thick': 0.008, 'edge': 0.02,
     'axis': (0, 0.2, 1), 'amp': 0.9, 'reach': 0.05},
    # Hind flippers: five long toes fanning out, their webbed trailing edge scalloped between the toe tips.
    {'outline': [(0.0, 0.030), (0.10, 0.040), (0.20, 0.052), (0.212, 0.032), (0.198, 0.014), (0.213, -0.004),
                 (0.198, -0.022), (0.212, -0.038), (0.205, -0.048), (0.10, -0.030), (0.0, -0.030)],
     'root': (0.030, -0.012, 0.86), 'along': (0.18, 0, -1), 'ahead': (0, 1, 0), 'thick': 0.005, 'edge': 0.012,
     'axis': (1, 0, 0), 'amp': 0.18, 'offset': 0.8, 'reach': 0.04},
  ],
}

# Galápagos penguin, a male of 0.53 m bill to tail (Boersma et al. 2013 Table 16.1). Girth 352 mm, so 0.21 BL across;
# head 0.23 BL, bill 0.11; flipper 0.30 BL from the body outline, chord 0.27 of it; the feet trail beside the tail.
# Flies under water with both flippers together, about 2 Hz in the shallows.
PENGUIN = {
  'TL': 0.53,
  'profile': [
    # Beak to 0.075 TL, then a round head on a thick neck (Skujins underwater, Sharp at the surface): the head is
    # 0.09 to 0.1 TL deep at the eye, the neck barely narrower.
    (0.000, 0.003, -0.003, 0.003),
    (0.040, 0.009, -0.006, 0.006),
    (0.075, 0.016, -0.010, 0.010),
    (0.095, 0.038, -0.022, 0.030),
    (0.130, 0.050, -0.040, 0.042),
    (0.180, 0.054, -0.048, 0.047),
    (0.250, 0.068, -0.066, 0.064),
    (0.330, 0.088, -0.088, 0.086),
    (0.450, 0.104, -0.106, 0.100),
    (0.600, 0.108, -0.118, 0.100),
    (0.750, 0.084, -0.090, 0.075),
    (0.870, 0.046, -0.046, 0.042),
    (0.950, 0.020, -0.016, 0.022),
    (1.000, 0.008, -0.005, 0.014),
  ],
  'box_x': 0.42, 'box_up': 0.16, 'box_down': 0.2, 'resolution': 150, 'blend': 0.012,
  'flippers': [
    {'outline': [(0.0, 0.010), (0.10, 0.005), (0.22, -0.020), (0.30, -0.060), (0.27, -0.082), (0.15, -0.086),
                 (0.05, -0.080), (0.0, -0.060)],
     'root': (0.090, 0.020, 0.36), 'along': (1, -0.1, -0.35), 'ahead': (0, 0, 1), 'thick': 0.010, 'edge': 0.02,
     'axis': (0, 0, 1), 'amp': 0.95, 'reach': 0.05},
    {'outline': [(0.0, 0.020), (0.12, 0.030), (0.18, 0.010), (0.17, -0.025), (0.08, -0.020), (0.0, -0.020)],
     'root': (0.035, -0.045, 0.83), 'along': (0.1, -0.05, -1), 'ahead': (1, 0, 0), 'thick': 0.008, 'edge': 0.01,
     'axis': (1, 0, 0), 'amp': 0.12, 'offset': 1.0, 'reach': 0.03},
  ],
}


# ------------------------------------------------------------------ reef fish

def reef(TL, rows, fins, pec, extra=None):
  """A compressed reef fish from its side silhouette (rows: s, top, bottom, half width, fractions of TL measured from
  the snout's level) and its fins as outlines (s, height) in the same frame."""
  m = {'TL': TL, 'profile': rows, 'vertical': [{'thick': t, 'edge': e, 'pts': pts} for pts, t, e in fins],
       'paired': [pec], 'section': 2.2, 'box_x': 0.2, 'box_up': 0.55, 'box_down': 0.35, 'resolution': 120, 'blend': 0.010}
  m.update(extra or {})
  return m


# Barberfish, Johnrandallia nigrirostris, 0.16 m: Gilbert & Starks 1904 Pl. XXIV silhouette and FishBase's photo
# morphometrics. Disc-shaped, deepest 0.45 to 0.6 TL, the soft dorsal and anal lobes ending over the peduncle at
# 0.84 TL, caudal truncate, pectoral 0.24 TL.
BARBERFISH = reef(0.16, [
  (0.000, 0.000, -0.010, 0.005),
  (0.050, 0.070, -0.050, 0.025),
  (0.100, 0.150, -0.085, 0.040),
  (0.200, 0.290, -0.110, 0.052),
  (0.300, 0.350, -0.150, 0.057),
  (0.400, 0.360, -0.180, 0.057),
  (0.500, 0.350, -0.190, 0.055),
  (0.600, 0.320, -0.190, 0.048),
  (0.700, 0.260, -0.165, 0.038),
  (0.780, 0.180, -0.090, 0.024),
  (0.840, 0.125, 0.005, 0.014),
], [
  ([(0.22, 0.27), (0.25, 0.38), (0.33, 0.46), (0.45, 0.48), (0.52, 0.42), (0.62, 0.41), (0.72, 0.37), (0.82, 0.33),
    (0.86, 0.22), (0.80, 0.16), (0.60, 0.28), (0.40, 0.33)], 0.010, 0.03),
  ([(0.50, -0.17), (0.60, -0.22), (0.72, -0.22), (0.82, -0.17), (0.86, -0.05), (0.80, -0.06), (0.62, -0.17)], 0.010, 0.03),
  ([(0.81, 0.10), (0.88, 0.16), (1.00, 0.19), (1.00, -0.06), (0.88, -0.03), (0.81, 0.02)], 0.006, 0.03),
], {'outline': [(0.0, 0.02), (0.10, 0.02), (0.20, -0.02), (0.24, -0.06), (0.20, -0.09), (0.08, -0.07), (0.0, -0.04)],
    'root': (0.050, 0.03, 0.31), 'along': (0.25, -0.1, -1), 'ahead': (0, 1, 0.2), 'thick': 0.006, 'edge': 0.02})

# King angelfish, Holacanthus passer, 0.25 m: head 0.197 TL, depth 0.55 TL (Snodgrass & Heller 1905, Galápagos), soft
# dorsal and anal drawn out into points past the caudal base, caudal truncate, a narrow white bar behind the pectoral.
ANGELFISH = reef(0.25, [
  (0.000, 0.000, -0.010, 0.006),
  (0.050, 0.060, -0.050, 0.030),
  (0.100, 0.140, -0.090, 0.050),
  (0.200, 0.250, -0.170, 0.066),
  (0.300, 0.290, -0.215, 0.070),
  (0.400, 0.300, -0.235, 0.068),
  (0.500, 0.280, -0.225, 0.062),
  (0.600, 0.240, -0.195, 0.052),
  (0.700, 0.170, -0.130, 0.035),
  (0.780, 0.090, -0.055, 0.020),
], [
  ([(0.17, 0.23), (0.25, 0.32), (0.45, 0.36), (0.65, 0.36), (0.80, 0.30), (0.96, 0.25), (0.86, 0.12), (0.70, 0.17),
    (0.50, 0.27)], 0.010, 0.03),
  ([(0.45, -0.21), (0.60, -0.28), (0.75, -0.28), (0.93, -0.22), (0.83, -0.09), (0.70, -0.12), (0.55, -0.21)], 0.010, 0.03),
  ([(0.76, 0.07), (0.86, 0.13), (1.00, 0.155), (0.985, 0.01), (1.00, -0.135), (0.86, -0.11), (0.76, -0.05)], 0.006, 0.03),
  # Pelvic fins: long and pointed, the first ray a filament.
  ([(0.19, -0.18), (0.30, -0.30), (0.42, -0.42), (0.36, -0.30), (0.26, -0.20)], 0.006, 0.02),
], {'outline': [(0.0, 0.02), (0.09, 0.01), (0.17, -0.03), (0.20, -0.07), (0.15, -0.10), (0.06, -0.08), (0.0, -0.05)],
    'root': (0.060, 0.02, 0.21), 'along': (0.3, -0.1, -1), 'ahead': (0, 1, 0.2), 'thick': 0.006, 'edge': 0.02})

# Bigeye trevally, Caranx sexfasciatus, 0.65 m TL (58 cm FL; common 60 cm FL, FAO WCP). Measured on Smith-Vaniz 1999's
# FAO drawing (animals.md Part B.3), as fractions of TL (TL = 1.12 FL): deepest 0.24 TL at 0.28 to 0.34; head 0.22;
# a low spiny first dorsal at 0.28; the sickle second dorsal from 0.42, its lobe 0.14 TL; the anal from 0.46; the
# peduncle 0.028 deep at 0.79, with the scutes; a deeply forked tail 0.20 tip to tip, the fork 0.10 deep; a long
# falcate pectoral, 0.27 TL, from 0.23. Width 0.144 TL (Caranx hippos, Khalid et al. 2020).
TREVALLY = reef(0.65, [
  (0.000, 0.000, -0.012, 0.006),
  (0.040, 0.040, -0.030, 0.030),
  (0.080, 0.075, -0.048, 0.048),
  (0.140, 0.110, -0.068, 0.062),
  (0.220, 0.135, -0.090, 0.070),
  (0.300, 0.142, -0.096, 0.072),
  (0.400, 0.132, -0.090, 0.068),
  (0.500, 0.110, -0.075, 0.058),
  (0.600, 0.080, -0.052, 0.045),
  (0.700, 0.050, -0.030, 0.032),
  (0.785, 0.025, -0.004, 0.022),
  (0.840, 0.028, -0.005, 0.012),
], [
  ([(0.277, 0.130), (0.29, 0.172), (0.33, 0.180), (0.39, 0.150), (0.40, 0.128)], 0.005, 0.012),
  ([(0.42, 0.122), (0.44, 0.200), (0.47, 0.245), (0.50, 0.238), (0.52, 0.170), (0.60, 0.110), (0.70, 0.070),
    (0.75, 0.045), (0.74, 0.030), (0.60, 0.072), (0.45, 0.110)], 0.005, 0.012),
  ([(0.46, -0.078), (0.48, -0.150), (0.51, -0.185), (0.54, -0.178), (0.56, -0.120), (0.64, -0.065), (0.72, -0.025),
    (0.745, -0.010), (0.73, 0.000), (0.60, -0.048), (0.48, -0.072)], 0.005, 0.012),
  ([(0.83, 0.022), (0.88, 0.060), (0.95, 0.100), (1.00, 0.115), (0.97, 0.070), (0.905, 0.012), (0.97, -0.050),
    (0.995, -0.085), (0.94, -0.070), (0.87, -0.030), (0.83, 0.000)], 0.005, 0.012),
], {'outline': [(0.0, 0.022), (0.08, 0.012), (0.18, -0.004), (0.27, -0.020), (0.20, -0.026), (0.10, -0.036),
                (0.03, -0.040), (0.0, -0.026)],
    'root': (0.066, -0.020, 0.232), 'along': (0.22, -0.05, -1), 'ahead': (0, 1, 0.1), 'thick': 0.004, 'edge': 0.012},
  {'section': 2.3, 'box_up': 0.3, 'box_down': 0.25, 'resolution': 200})


# Panamic sergeant major, Abudefduf troschelii, 0.16 m TL (max 20 to 23 cm, FishBase / SFTEP; common 10 cm). From
# FishBase's morphometrics on the FAO drawing: body depth 0.46 TL, head 0.22, eye 0.31 of the head; SL 0.79 TL and
# FL 0.87, so the fork is 0.13 TL deep; dorsal from 0.24 TL, one continuous fin (XIII spines and 12 to 13 rays) over
# most of the back; anal from 0.50; long paddle-shaped pectorals from 0.23 (plants.md, part 2).
SERGEANT = reef(0.16, [
  (0.000, 0.010, -0.012, 0.006),
  (0.050, 0.075, -0.050, 0.030),
  (0.120, 0.165, -0.110, 0.050),
  (0.220, 0.250, -0.170, 0.062),
  (0.330, 0.275, -0.190, 0.066),
  (0.450, 0.265, -0.185, 0.063),
  (0.560, 0.225, -0.155, 0.055),
  (0.660, 0.160, -0.100, 0.042),
  (0.740, 0.095, -0.045, 0.028),
  (0.790, 0.070, -0.022, 0.018),
], [
  ([(0.24, 0.245), (0.27, 0.320), (0.40, 0.360), (0.55, 0.350), (0.66, 0.330), (0.76, 0.270), (0.79, 0.170),
    (0.72, 0.150), (0.45, 0.265)], 0.008, 0.02),
  ([(0.50, -0.180), (0.54, -0.250), (0.64, -0.270), (0.74, -0.220), (0.78, -0.110), (0.70, -0.085), (0.58, -0.150)],
   0.008, 0.02),
  ([(0.77, 0.070), (0.85, 0.140), (0.98, 0.215), (1.00, 0.185), (0.87, 0.024), (1.00, -0.115), (0.98, -0.150),
    (0.85, -0.075), (0.77, -0.010)], 0.006, 0.02),
], {'outline': [(0.0, 0.02), (0.10, 0.018), (0.20, -0.01), (0.23, -0.05), (0.18, -0.08), (0.07, -0.075), (0.0, -0.045)],
    'root': (0.055, -0.01, 0.235), 'along': (0.3, -0.1, -1), 'ahead': (0, 1, 0.2), 'thick': 0.006, 'edge': 0.02})

# Pacific creolefish, Paranthias colonus, 0.30 m TL (commonly 30 to 32 cm, max 36: SFTEP, FishBase). FishBase's
# morphometrics on a 25 cm fish: depth 0.28 TL, head 0.22, eye 0.042; SL 0.75 TL and FL 0.84, the fork 0.16 TL deep
# and its middle rays under half the lobes; dorsal from 0.25 (IX spines and 19 to 20 rays, continuous, the soft part
# rounded), anal from 0.49 (straight margin), pectoral from 0.225 about as long as the head. Fusiform, back and belly
# about equally curved, width half the depth; the mouth small and turned up (Heemstra 1991, FAO 1993).
CREOLEFISH = reef(0.30, [
  (0.000, 0.012, -0.006, 0.006),
  (0.040, 0.048, -0.034, 0.026),
  (0.100, 0.092, -0.074, 0.046),
  (0.200, 0.132, -0.118, 0.062),
  (0.300, 0.142, -0.134, 0.068),
  (0.420, 0.132, -0.124, 0.064),
  (0.540, 0.104, -0.096, 0.052),
  (0.640, 0.068, -0.060, 0.038),
  (0.720, 0.042, -0.034, 0.024),
  (0.760, 0.036, -0.028, 0.016),
], [
  ([(0.25, 0.138), (0.27, 0.200), (0.33, 0.210), (0.44, 0.190), (0.52, 0.200), (0.62, 0.180), (0.70, 0.120),
    (0.72, 0.050), (0.64, 0.066), (0.44, 0.130)], 0.006, 0.02),
  ([(0.49, -0.110), (0.52, -0.175), (0.60, -0.185), (0.70, -0.130), (0.72, -0.040), (0.64, -0.060)], 0.006, 0.02),
  ([(0.74, 0.036), (0.82, 0.080), (0.96, 0.150), (1.00, 0.165), (0.93, 0.090), (0.837, 0.004), (0.93, -0.085),
    (1.00, -0.160), (0.96, -0.145), (0.82, -0.075), (0.74, -0.028)], 0.005, 0.02),
], {'outline': [(0.0, 0.025), (0.10, 0.022), (0.18, -0.005), (0.21, -0.045), (0.16, -0.075), (0.06, -0.07), (0.0, -0.045)],
    'root': (0.058, -0.02, 0.225), 'along': (0.3, -0.1, -1), 'ahead': (0, 1, 0.2), 'thick': 0.005, 'edge': 0.02})

# Pacific seahorse, Hippocampus ingens, 0.18 m tall uncurled (adults 0.15 to 0.23 m; Lourie 2004, Jordan & Evermann).
# Head at right angles to the body, the snout HL/2.3, a five-pointed coronet, trunk 11 rings and tail 39, the tail
# longer than head and body together and curled round a mangrove root. H here is the height as it holds on: 0.11 m.
SEAHORSE = {
  'height': 0.11,
  'spine': [(0.05, 0.38), (0.0, 0.30), (-0.025, 0.20), (-0.03, 0.06), (-0.06, -0.08), (-0.10, -0.20), (-0.12, -0.33),
            (-0.10, -0.45), (-0.04, -0.52), (0.03, -0.51), (0.07, -0.44), (0.05, -0.38), (0.0, -0.39)],
  'radius': [0.065, 0.052, 0.090, 0.092, 0.075, 0.052, 0.038, 0.028, 0.022, 0.018, 0.015, 0.012, 0.010],
  'ring': 0.032,
  'snout': (0.10, 0.37, 0.25, 0.33), 'snout_r': 0.022,
  'crown': (0.03, 0.47),
  'dorsal': [(-0.10, 0.04), (-0.155, 0.02), (-0.16, -0.07), (-0.11, -0.10)],
}


def sealion_ears(x, y, z, L):
  """Both ear pinnae: capsules 0.026 L long and 0.0045 L thick, from just behind the crown's side, pointing back and a
  little down."""
  out = np.full(x.shape, 1e3)
  for side in (1, -1):
    a = np.array((side * 0.036 * L, 0.026 * L, L * (0.5 - 0.118)))
    b = a + np.array((side * 0.004 * L, -0.006 * L, -0.026 * L))
    ab = b - a
    t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / ab.dot(ab), 0, 1)
    d = np.sqrt((x - a[0] - t * ab[0]) ** 2 + (y - a[1] - t * ab[1]) ** 2 + (z - a[2] - t * ab[2]) ** 2)
    out = np.minimum(out, d - 0.0045 * L * (1 - 0.5 * t))
  return out


def whiskers(L, seed=4):
  """The sea lion's vibrissae as thin tapered cones (part 5): rows on each muzzle pad, the longest at the back and
  bottom of the pad, curving back and a little down (refs sealion_underwater_keats). The longest California sea lion
  whiskers measure 90.7 +- 11.3 mm and 0.84 mm across (Ginter et al. 2012, PLoS One 7: e34481, table 2): here the
  longest reach 0.055 L (8 cm on this 1.5 m female); they are drawn 2 mm thick so a headset can still show them."""
  rng = np.random.default_rng(seed)
  verts, faces = [], []
  sides = 4
  for side in (1, -1):
    for row in range(4):
      for k in range(5):
        s = 0.018 + 0.008 * k + 0.003 * row
        yy = (-0.004 - 0.005 * row) * L
        # On the pad's surface: the muzzle's half width at s, a little inside.
        hw = (0.014 + (0.020 - 0.014) * (s - 0.015) / 0.02) * L * 0.92
        root = np.array((side * hw, yy, L * (0.5 - s)))
        length = L * (0.016 + 0.005 * k + 0.004 * row) * (0.85 + 0.3 * rng.random())
        d = np.array((side * 0.75, -0.25 - 0.08 * row, -0.6)) + 0.12 * (rng.random(3) - 0.5)
        d /= np.linalg.norm(d)
        bendv = np.array((0, -0.25, -0.35))
        r0 = 0.0006 * L * (0.8 + 0.4 * rng.random())
        segs = 4
        base = len(verts)
        for i in range(segs + 1):
          t = i / segs
          c = root + length * (d * t + bendv * t * t * 0.5)
          tan = d + bendv * t
          tan /= np.linalg.norm(tan)
          u = np.cross(tan, (0, 1, 0)); u /= np.linalg.norm(u)
          w = np.cross(tan, u)
          r = r0 * (1 - 0.85 * t)
          for j in range(sides):
            a = 2 * np.pi * j / sides
            verts.append(c + r * (np.cos(a) * u + np.sin(a) * w))
        for i in range(segs):
          for j in range(sides):
            a0 = base + i * sides + j
            a1 = base + i * sides + (j + 1) % sides
            b0, b1 = a0 + sides, a1 + sides
            faces += [(a0, a1, b1), (a0, b1, b0)]
  v = np.array(verts)
  f = np.array(faces)
  return v, f


SPECIES = {
  'galapagos': lambda: shark(GALAPAGOS),
  'whitetip': lambda: shark(WHITETIP),
  'hammerhead': lambda: shark(HAMMERHEAD),
  'whaleshark': lambda: shark(WHALESHARK),
  'silky': lambda: shark(SILKY),
  'eagleray': lambda: ray(EAGLERAY),
  'cownose': lambda: ray(COWNOSE),
  'turtle': turtle,
  'sealion': lambda: flippered(SEALION),
  'penguin': lambda: flippered(PENGUIN),
  'barberfish': ruled.barberfish,
  'angelfish': ruled.angelfish,
  'surgeonfish': surgeonfish,
  'seahorse': lambda: seahorse(SEAHORSE),
  'trevally': ruled.trevally,
  'sergeant': ruled.sergeant,
  'creolefish': ruled.creolefish,
  'hogfish': ruled.hogfish,
  'moray': ruled.moray,
}


# Triangles for each, by how big it is on screen and how many are drawn at once (the Quest draws about 300 to 500
# thousand a frame at its frame rate): a school of hammerheads or of reef fish costs its count times this.
TRIANGLES = {
  'whaleshark': 9000, 'hammerhead': 2600, 'galapagos': 3500, 'whitetip': 3500, 'silky': 3000, 'eagleray': 3000,
  'cownose': 1600,
  'sealion': 6500, 'penguin': 2000, 'barberfish': 900, 'angelfish': 1000,
  'seahorse': 1500, 'trevally': 700, 'creolefish': 350, 'sergeant': 600,
}


# Species drawn in schools of dozens to hundreds: these also get a far body.
SCHOOLED = {'hammerhead', 'trevally', 'creolefish', 'barberfish', 'angelfish', 'sergeant', 'cownose', 'hogfish'}


def build(names):
  pack = Pack()
  for name in names:
    print(name)
    built = SPECIES[name]()
    if len(built) == 5:
      # Ruled surfaces (swimmers.py, reef.py): already triangles, normals and parts.
      v, faces, n, extra, meta = built
      pack.add(name, v, faces, n, extra=extra, meta=meta)
      continue
    g, f, parts, meta = built
    print(f'  grid {g.shape}, step {g.step * 1000:.1f} mm')
    tris = meta.pop('triangles', TRIANGLES.get(name, 9000))
    v, faces, n = mesh(g, f, tris)
    extra = parts(v)
    if meta.pop('whiskers', False):
      wv, wf = whiskers(meta['length'])
      wn = normals(wv, wf)
      faces = np.r_[faces, wf + len(v)]
      v, n = np.r_[v, wv], np.r_[n, wn]
      extra = np.r_[extra, np.full(len(wv), 5)]
    pack.add(name, v, faces, n, extra=extra, meta=meta)
    if name in SCHOOLED:
      # The far body for schools: a quarter of the triangles, drawn for the members more than a few dozen body lengths
      # off, where each is only a few dozen pixels (apps/gal/src/animals.js school()).
      lv, lf, ln = mesh(g, f, max(80, tris // 4))
      pack.add(name + '.lo', lv, lf, ln, extra=parts(lv), meta=dict(meta))
  OUT.parent.mkdir(parents=True, exist_ok=True)
  pack.save(OUT)


if __name__ == '__main__':
  build([a for a in sys.argv[1:]] or list(SPECIES))

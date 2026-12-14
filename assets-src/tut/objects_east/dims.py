"""Sizes of painted chest 21 and its texture atlas, shared by textures.py and build.py (no imaging needed)."""
import math

PPC = 16                    # pixels per cm on the chest atlas (about 14 px per cm reads sharp at 1 m in a Quest 3)
# chest 21 sizes (cm): card L 61, W 43, H 44 overall; the split of the height is a guess (spec.md)
L, W, H = 61.0, 43.0, 44.0
FOOT = 3.5                  # posts run below the box as feet
BODY_TOP = 29.5             # top of the box walls
LIP = 1.5                   # vertical edge of the lid
RISE = H - BODY_TOP - LIP   # 13.0: the vault's rise
R_ARC = ((W / 2) ** 2 + RISE ** 2) / (2 * RISE)
TH_ARC = math.asin((W / 2) / R_ARC)
ARC = 2 * R_ARC * TH_ARC    # 52.8 cm round the vault
LID_V = ARC + 2 * LIP       # the lid strip, unrolled

# atlas layout in cm (x right, y down from the top-left of the atlas); 2048 px = 128 cm at 16 px/cm
ATLAS_CM = 2048 / PPC
REG = {
    'lid': (0.0, 0.0, L, LID_V),
    'side_a': (0.0, LID_V + 0.5, L, 26.0),
    'side_b': (0.0, LID_V + 27.0, L, 26.0),
    'end_a': (62.0, 0.0, W, 26.0),
    'end_b': (62.0, 26.5, W, 26.0),
    'gable_a': (62.0, 53.0, W, LIP + RISE),
    'gable_b': (62.0, 68.0, W, LIP + RISE),
    'plain': (62.0, 83.0, 4.0, 4.0),      # deep blue-green: legs, interior, knobs
}



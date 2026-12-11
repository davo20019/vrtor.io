"""Where things are on the wreck's bow plating, for both its texture (bow.py) and its model (wreck.py).

u: metres aft of the stem's line (z = Z0 - u); d: metres below the line between the black paint and the white.
"""
import numpy as np

Z0, W, H, TOP = 134.8, 36.0, 12.0, -3.3       # one texture: 36 m long, 12 m deep, its top edge at d = -3.3
HAWSE = (11.5, 1.7)                           # the side anchor's
LAPS = (-2.35, -.75, 1.05, 2.85, 4.65, 6.45)  # the plates' long seams


def ports():
    """(u, d, glass left in it) of every porthole in the 36 m."""
    r = np.random.default_rng(12)
    out = []
    for d, u0, u1, steps in ((-1.75, 5.4, 35.5, (2.3,)), (1.95, 4.6, 35.5, (1.2, 1.9, 2.4, 2.4, 3.1)), (4.0, 8.5, 35.5, (1.9, 2.4, 2.4, 3.1))):
        u = u0
        while u < u1:
            if np.hypot(u - HAWSE[0], d - HAWSE[1]) > 1.7 and abs(d - LAPS[0]) > .2:
                out.append((u, d, r.random() < .35))
            u += r.choice(steps)
    return out

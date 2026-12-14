"""Chariot body geometry shared by the pose fit (cams) and the Blender build.

Local frame (metres): origin at the middle of the floor's straight rear edge (over the axle), +x across the
body (right side), +y forward (the D's apex at y = D), +z up from the floor.
"""
import numpy as np

BODIES = {
    # W: floor width (card max W), D: floor depth (card), H: rail height above the floor (card "max H from floor")
    '120': dict(W=1.05, D=0.46, H=0.78, kind='state'),
    '122': dict(W=1.02, D=0.44, H=0.75, kind='state'),
    '121': dict(W=1.00, D=0.44, H=0.75, kind='open'),     # D and H not on the card: taken as 122's (guess)
    '161': dict(W=1.00, D=0.44, H=0.72, kind='frame'),    # body sizes not transcribed (guess)
}


def d_curve(W, D, t):
    """Point on the D's curved part, t in [0, pi]: t=0 right rear corner, pi/2 apex, pi left rear corner."""
    return np.stack([W / 2 * np.cos(t), D * np.sin(t)], -1)


def rail_height(H, t, grip=0.32):
    """Rail height along the D: full height over the front, sweeping down to the floor at the rear corners."""
    s = np.minimum(t, np.pi - t) / grip          # 0 at a rear corner, 1 where the full height starts
    s = np.clip(s, 0, 1)
    return H * np.sin(s * np.pi / 2) ** 0.7


def sample_points(b, n=40):
    W, D, H = b['W'], b['D'], b['H']
    pts = []
    for t in np.linspace(0, np.pi, n):
        x, y = d_curve(W, D, t)
        h = rail_height(H, t)
        for z in np.linspace(0, h, 6):
            pts.append((x, y, z))
        for f in np.linspace(0, 1, 5):              # floor
            pts.append((x * f, y * f, 0.0))
    for x in np.linspace(-W / 2, W / 2, 10):
        pts.append((x, 0, 0))
    return np.array(pts)

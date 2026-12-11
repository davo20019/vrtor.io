"""The place's frame: the dataset's micrometres, set straight.

H01's x is squeezed: cutting the sections pressed the tissue 28% in the cutting direction, so the paper corrects a pixel from 4 x 4 to
5.55 x 4 nm. Cell bodies measured in the release are 0.84 as wide in x as in y, so the squeezed axis is x. We stretch it back.
Then the picture is turned so the way to the brain's surface (the pyramidal cells' tall dendrites) is up.
Out: x across, y up to the surface, z through the slab, micrometres from the middle of the place people visit. Left-handed, as Babylon.
"""
import numpy as np
STRETCH = 5.55 / 4
CENTRE = np.array([2500 * STRETCH, 1480.0, 87.0])   # um, dataset frame with x stretched
UP = np.array([0.8, 0.6])                             # (right, up in the picture)
def to_place(p):
    p = np.asarray(p, 'f8'); r = p[..., 0] * STRETCH - CENTRE[0]; u = -(p[..., 1] - CENTRE[1])
    return np.stack([UP[1] * r - UP[0] * u, UP[0] * r + UP[1] * u, p[..., 2] - CENTRE[2]], -1)
def to_data(q):
    q = np.asarray(q, 'f8'); r = UP[1] * q[..., 0] + UP[0] * q[..., 1]; u = -UP[0] * q[..., 0] + UP[1] * q[..., 1]
    return np.stack([(r + CENTRE[0]) / STRETCH, CENTRE[1] - u, q[..., 2] + CENTRE[2]], -1)

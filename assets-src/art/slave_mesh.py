"""The Bearded Slave (a cast's scan, Statens Museum for Kunst, public domain), reduced and set at the marble's height."""
import os, sys
import numpy as np, trimesh, fast_simplification
H = os.path.dirname(os.path.abspath(__file__))
m = trimesh.load(os.path.join(H, 'raw', 'slave.stl'))
m.merge_vertices()
lo, hi = m.bounds
k = 2.63 / (hi[2] - lo[2])                  # the marble's height (Galleria dell'Accademia)
v = (m.vertices - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * k
v, f = fast_simplification.simplify(v.astype(np.float32), m.faces.astype(np.int32), target_count=60000)
trimesh.Trimesh(v, f).export(os.path.join(H, 'work', 'slave.ply'))

"""Dresses a figure on its standing body and saves it for posing: Blender, run by build.sh.
    blender -b --factory-startup -P dress.py -- <figure>
Writes work/<figure>-dressed.blend (body, armature, tunic and mantle as settled meshes on the standing pose)."""
import sys
import os
from pathlib import Path
import bpy
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import body as B
import garments as G
import pose as P
from cast import FIGURES, scale_k, cut
from poses import POSES

WORK = HERE / 'work'
WORK.mkdir(exist_ok=True)


def dress(fid):
    spec = FIGURES[fid]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm, body = B.build(fid)
    k = scale_k(spec)
    if spec['head']:
        import masks
        import numpy as np
        vm = masks.vertex_masks(arm, body)
        g = body.vertex_groups.new(name='beard')
        for i in np.nonzero(vm['beard'] > 0.01)[0]:
            g.add([int(i)], float(vm['beard'][i]), 'REPLACE')
        r = masks.raster(body, vm, 2048)
        np.savez_compressed(WORK / f'{fid}-masks.npz', **r)
    c = cut(spec)
    P.tpose(arm)
    t = G.tunic(arm, body, k, c['tunic'])
    t['bending'], t['mass'] = 5.0, 0.4
    hood = bool(spec.get('hood') or spec['sex'] == 'f')
    wrap = bool(spec.get('mantle') and c['mantle'] and not hood)
    base = 'dress' if wrap else 'stand'
    tun, = G.dress_pose(arm, body, [(t, G.tunic_pins(t))], P.tpose, POSES[base])
    bpy.data.objects.remove(t)
    tun.name = 'tunic'
    P.apply(arm, POSES[base])
    arm['dressed_pose'] = base
    if arm.animation_data:
        arm.animation_data_clear()
    out = [tun]
    if spec.get('mantle') and c['mantle']:
        tun.modifiers.new('Collision', 'COLLISION')
        tun.collision.thickness_outer = 0.012
        tun.collision.use_culling = False
        if hood:
            m = G.hood_drop(arm, body, [tun], k, dict(c['mantle'], forward=0.05 if spec.get('hood') else 0.0, female=spec['sex'] == 'f'))
        else:
            m = G.wrap_shape(arm, body, [tun], k, c['mantle'])
        tun.modifiers.remove(tun.modifiers['Collision'])
        m.name = 'mantle'
        out.append(m)
    for o in out:
        o['figure'] = fid
    arm['figure'] = fid
    arm['k'] = k
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK / f'{fid}-dressed.blend'))
    print('DRESSED', fid, [len(o.data.vertices) for o in out], flush=True)


if __name__ == '__main__':
    for fid in sys.argv[sys.argv.index('--') + 1:]:
        dress(fid)

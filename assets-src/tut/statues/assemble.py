"""Second half of build.py: clean and decimate each figure, put it on its base in the room, add the staff, join by
material into one node per statue, export the Draco GLB."""
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import build as B

BODY_TRIS = int(os.environ.get('STATUES_BODY_TRIS', '15000'))


def place_matrix(key, S, foot_pts):
    """Figure frame (front -Y) -> room. Turned out towards the room by TURN_OUT; back heel HEEL_BACK from the base's
    back end, the feet centred across the base."""
    b = 90 + B.TURN_OUT if S['faces'] > 0 else 270 - B.TURN_OUT
    th = math.radians(180 - b)
    R = Matrix.Rotation(th, 4, 'Z')
    p = np.array([list(R @ Vector(q)) for q in foot_pts])
    e0, e1 = S['base_e']
    if S['faces'] > 0:   # faces east: back end is the west end
        dx = (e0 + B.HEEL_BACK) - p[:, 0].min()
    else:
        dx = (e1 - B.HEEL_BACK) - p[:, 0].max()
    dy = S['base_n'] - 0.5 * (p[:, 1].min() + p[:, 1].max())
    return Matrix.Translation((dx, dy, S['base'][2])) @ R


def finish_body(body, info):
    hide, mats_face = info['hide'], info['mats_face']
    body.data.materials.clear()
    body.data.materials.append(B.material('resin_black', None))
    body.data.materials.append(B.material('gilt', None))
    mi = mats_face.astype(np.int32)
    body.data.polygons.foreach_set('material_index', mi)
    # protect the face and hands from the decimation
    v = B.verts_np(body)
    vg = body.vertex_groups.new(name='keep')
    H = info['H']
    face = np.where((v[:, 2] > H['jaw'] - 0.03) & (v[:, 1] < H['cy'] - 0.02) & (v[:, 2] < H['brow'] + 0.02))[0]
    vg.add(face.tolist(), 1.0, 'REPLACE')
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.where(hide)[0]], context='FACES')
    bmesh.ops.delete(bm, geom=[x for x in bm.verts if not x.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
    n = B.tri_count(body)
    m = body.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1.0, BODY_TRIS / n)
    m.vertex_group = 'keep'
    m.invert_vertex_group = True
    m.vertex_group_factor = 0.85
    m.use_symmetry = False
    B.apply_mods(body)
    return n


def main(build):
    finals, report = build()
    images = {k: bpy.data.images.get(f'statues_{k}.png') for k in ('collar', 'eye')}
    out_objs = []
    for key, S, info in finals:
        body = bpy.data.objects[key + '_flesh']
        foot = B.verts_np(body)
        foot = foot[foot[:, 2] < B.SANDAL + 0.01]
        report[key]['body_tris_before'] = finish_body(body, info)
        M = place_matrix(key, S, foot)
        objs = [body]
        for mat, lst in info['parts'].items():
            for o in lst:
                B.assign(o, mat, images)
                objs.append(o)
        # the figure's height to the card: the highest point of the headdress at S['H'] above the base
        zmax = max(max((o.matrix_world @ x.co).z for x in o.data.vertices) for o in objs if len(o.data.vertices))
        k = S['H'] / zmax
        M = M @ Matrix.Scale(k, 4)
        report[key]['height_scale'] = k
        for o in objs[1:]:
            if o.type == 'MESH' and len(o.data.vertices):
                pv = np.array([tuple(o.matrix_world @ x.co) for x in o.data.vertices])
                if np.ptp(pv, 0).max() > 0.7:
                    print('LARGE PART', o.name, np.ptp(pv, 0).round(3))
        for o in objs:
            o.matrix_world = M @ o.matrix_world
        # the staff: from the floor beyond the base's front end, through the left fist
        grip = M @ info['grips']['L'][0]
        e0, e1 = S['base_e']
        foot_e = e1 + B.STAFF_OUT if S['faces'] > 0 else e0 - B.STAFF_OUT
        bot = Vector((foot_e, grip.y, 0.0))
        d = (grip - bot).normalized()
        top = bot + d * S['staff']
        st = B.tube(key + '_staff', bot, top, B.STAFF_R, 10)
        B.assign(st, 'gilt', images)
        objs.append(st)
        if S['splice']:
            sp = B.tube(key + '_splice', bot + d * (S['splice'] - 0.012), bot + d * (S['splice'] + 0.012),
                        B.STAFF_R + 0.0015, 10)
            B.assign(sp, 'gilt_dark', images)
            objs.append(sp)
        report[key]['staff'] = dict(bottom=list(bot), grip=list(grip), top=list(top),
                                    lean_deg=math.degrees(math.acos(d.z)))
        # the base, square to the wall
        L, W, Hb = S['base']
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for x in bm.verts:
            x.co = Vector((x.co.x * L, x.co.y * W, x.co.z * Hb + Hb / 2))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.004, segments=2, affect='EDGES')
        base = B.obj_from_bm(key + '_base', bm)
        base.location = (0.5 * (e0 + e1), S['base_n'], 0)
        B.assign(base, 'resin_black', images)
        objs.append(base)
        for o in objs:
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            if not o.data.uv_layers:
                B.uv_project(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.join()
        body.name = key
        body.data.name = key
        bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
        # drop empty modifiers left by auto smooth into a plain mesh
        B.apply_mods(body)
        v = B.verts_np(body)
        report[key]['tris'] = B.tri_count(body)
        report[key]['bbox'] = [v.min(0).round(3).tolist(), v.max(0).round(3).tolist()]
        report[key]['height_figure'] = float(v[:, 2].max() - S['base'][2])
        out_objs.append(body)
    for o in list(bpy.context.scene.objects):
        if o not in out_objs:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in out_objs:
        o.select_set(True)
    if os.environ.get('STATUES_BLEND'):
        bpy.ops.wm.save_as_mainfile(filepath=os.environ['STATUES_BLEND'])
    bpy.ops.export_scene.gltf(filepath=B.OUT, export_format='GLB', use_selection=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_apply=True, export_yup=True, export_image_format='AUTO')
    report['glb_bytes'] = os.path.getsize(B.OUT)
    report['tris_total'] = sum(report[k]['tris'] for k in B.STATUES)
    print('REPORT', json.dumps(report, indent=1))

"""A figure's body in Blender: the Rocketbox head avatar's own head (face, hair, beard) on a bare body from a
Rocketbox avatar in swimwear (Sports_Male_01, Sports_Female_01) or a child in shorts (Male_Child_02), whose
skin shows where the old clothes would not: legs, feet, forearms. The modern clothes go with the head avatar's body.
"""
import bpy
import bmesh
import rb
from cast import FIGURES, BODY


def drop_faces(mesh, keep):
    """Deletes faces whose material part is not in keep; removes unused material slots."""
    me = mesh.data
    parts = [s.material['part'] for s in mesh.material_slots]
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if parts[f.material_index] not in keep], context='FACES')
    bm.to_mesh(me)
    bm.free()
    for i in reversed(range(len(parts))):
        if parts[i] not in keep:
            mesh.active_material_index = i
            bpy.context.view_layer.objects.active = mesh
            bpy.ops.object.material_slot_remove()


def armature_of(mesh):
    return next(m.object for m in mesh.modifiers if m.type == 'ARMATURE')


def retarget(mesh, src, dst):
    """Moves mesh (skinned to armature src) onto armature dst's rest shape: same bone names, different lengths."""
    names = {b.name.replace('Bip02', 'Bip01'): b.name for b in dst.data.bones}
    same = all(abs((src.data.bones[b.name].head_local - dst.data.bones[names[b.name.replace('Bip02', 'Bip01')]].head_local).length) < 1e-3
               for b in src.data.bones if b.name.replace('Bip02', 'Bip01') in names)
    if not same:
        def walk(b):
            yield b
            for c in b.children:
                yield from walk(c)
        for root in [b for b in src.data.bones if b.parent is None]:
            for b in walk(root):
                k = names.get(b.name.replace('Bip02', 'Bip01'))
                if k:
                    src.pose.bones[b.name].matrix = dst.data.bones[k].matrix_local.copy()
                    bpy.context.view_layer.update()
        bpy.context.view_layer.objects.active = mesh
        for m in mesh.modifiers:
            if m.type == 'ARMATURE':
                bpy.ops.object.modifier_apply(modifier=m.name)
        src.pose.bones.foreach_set if False else None
    else:
        for m in list(mesh.modifiers):
            if m.type == 'ARMATURE':
                mesh.modifiers.remove(m)
    for g in mesh.vertex_groups:
        k = names.get(g.name.replace('Bip02', 'Bip01'))
        if k:
            g.name = k
    mesh.parent = dst
    mesh.matrix_parent_inverse.identity()
    mesh.matrix_world = src.matrix_world @ (mesh.matrix_basis if False else mesh.matrix_local)
    mod = mesh.modifiers.new('Armature', 'ARMATURE')
    mod.object = dst
    return same


def build(fid):
    """Returns (armature, mesh) of figure fid in the Rocketbox rest pose, Rocketbox units (cm under a 0.01 armature)."""
    spec = FIGURES[fid]
    donor = BODY[spec['sex']]
    head = spec['head'] or donor
    arm, hmesh = rb.load(head)
    if head == donor:
        drop_faces(hmesh, {'head', 'body'})
        hmesh.name = fid
        return arm, hmesh
    darm, bmesh_ = rb.load(donor)
    drop_faces(hmesh, {'head'})
    drop_faces(bmesh_, {'body'})
    mw = bmesh_.matrix_world.copy()
    retarget(bmesh_, darm, arm)
    bmesh_.matrix_world = mw
    bpy.data.objects.remove(darm)
    bpy.ops.object.select_all(action='DESELECT')
    hmesh.select_set(True)
    bmesh_.select_set(True)
    bpy.context.view_layer.objects.active = hmesh
    bpy.ops.object.join()
    hmesh.name = fid
    if spec.get('haircap'):
        haircap(arm, hmesh, spec['sex'])
    return arm, hmesh


def haircap(arm, mesh, sex):
    """Close-cut hair over the skull, for heads whose hair was a separate covering (a keffiyeh, cards): seen at the
    temples and the brow under a mantle. Hair modelled standing off the skull (a bun, a ponytail) is pressed in
    under it, so nothing pokes through the mantle over the head."""
    from mathutils import Vector
    pre = 'Bip02 ' if 'Bip02 Head' in arm.data.bones else 'Bip01 '
    big = 1.04 if sex == 'm' else 1.0
    c = arm.matrix_world @ arm.data.bones[pre + 'Head'].head_local + Vector((0, 0.022, 0.10))
    rad = Vector((0.081, 0.097, 0.112)) * big
    mw, inv = mesh.matrix_world, mesh.matrix_world.inverted()
    for v in mesh.data.vertices:
        p = mw @ v.co
        q = p - c
        d = Vector((q.x / rad.x, q.y / rad.y, q.z / rad.z)).length
        if d > 0.985 and ((q.z > -0.02 and q.y > -0.04) or (q.y > 0.02 and q.z > -0.11)):
            v.co = inv @ (c + q * (0.975 / d))
    mesh.data.update()
    kerchief(arm, mesh, part='hair', big=big)


def kerchief(arm, mesh, part='hair', big=1.0):
    """An ellipsoid over the skull with its own material part, skinned to the head."""
    import math
    from mathutils import Vector
    pre = 'Bip02 ' if 'Bip02 Head' in arm.data.bones else 'Bip01 '
    h = arm.matrix_world @ arm.data.bones[pre + 'Head'].head_local
    c = h + Vector((0, 0.022, 0.10))
    R, S = 10, 16
    V, F = [], []
    for i in range(R + 1):
        th = math.pi * i / R
        for j in range(S):
            ph = 2 * math.pi * j / S
            V.append(c + Vector((0.081 * big * math.sin(th) * math.cos(ph), 0.097 * big * math.sin(th) * math.sin(ph), 0.112 * big * math.cos(th))))
    for i in range(R):
        for j in range(S):
            F.append((i * S + j, (i + 1) * S + j, (i + 1) * S + (j + 1) % S, i * S + (j + 1) % S))
    inv = mesh.matrix_world.inverted()
    me = bpy.data.meshes.new('kerchief')
    me.from_pydata([tuple(inv @ v) for v in V], [], F)
    uvl = me.uv_layers.new(name=mesh.data.uv_layers.active.name)
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            uvl.data[li].uv = ((vi % S) / S * 3 % 1, (vi // S) / R)
    ob = bpy.data.objects.new('kerchief', me)
    bpy.context.collection.objects.link(ob)
    ob.matrix_world = mesh.matrix_world
    g = ob.vertex_groups.new(name=pre + 'Head')
    g.add(list(range(len(V))), 1.0, 'REPLACE')
    m = bpy.data.materials.new(part)
    m['part'] = part
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.join()

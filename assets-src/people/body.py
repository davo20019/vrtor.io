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
    if spec['sex'] == 'f':
        kerchief(arm, hmesh)
    return arm, hmesh


def kerchief(arm, mesh):
    """A linen kerchief over the hair, under the mantle: closes the back of heads whose hair was cards."""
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
            V.append(c + Vector((0.081 * math.sin(th) * math.cos(ph), 0.097 * math.sin(th) * math.sin(ph), 0.112 * math.cos(th))))
    for i in range(R):
        for j in range(S):
            F.append((i * S + j, (i + 1) * S + j, (i + 1) * S + (j + 1) % S, i * S + (j + 1) % S))
    inv = mesh.matrix_world.inverted()
    me = bpy.data.meshes.new('kerchief')
    me.from_pydata([tuple(inv @ v) for v in V], [], F)
    me.uv_layers.new(name=mesh.data.uv_layers.active.name)
    ob = bpy.data.objects.new('kerchief', me)
    bpy.context.collection.objects.link(ob)
    ob.matrix_world = mesh.matrix_world
    g = ob.vertex_groups.new(name=pre + 'Head')
    g.add(list(range(len(V))), 1.0, 'REPLACE')
    m = bpy.data.materials.new('veil')
    m['part'] = 'veil'
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.join()

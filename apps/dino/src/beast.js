// One animal: its real bones, the body we put on them, the edge between the two, and the parts you can point at.
import { Color3, Mesh, MeshBuilder, PBRMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { model, tex } from './assets.js';
import { covered, Soft, Sweep } from './plugins.js';
import { headset, ORDER } from './headset.js';
import { createRig } from './rig.js';
import { createLife } from './alive.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function pbr(scene, name, { col, nor, rough = 0.8, tint = null, level = 1, two = false }) {
  const m = new PBRMaterial(name, scene);
  m.metallic = 0;
  m.roughness = rough;
  if (col) m.albedoTexture = col;
  if (tint) m.albedoColor = tint;
  if (nor) {
    m.bumpTexture = nor;
    nor.level = level;
    m.invertNormalMapX = true;
  }
  m.backFaceCulling = !two;
  m.maxSimultaneousLights = 2;
  m.specularIntensity = 0.5;
  return m;
}

/** `spec`: { kind, rig, parts, names: { bone, skin }, from, to, gait, legs, eyes, loose: [mesh names], fur } */
export async function createBeast(scene, spec, sway, { onStep } = {}) {
  const k = spec.kind;
  const top = new TransformNode(`${k}`, scene);
  const bones = await model(scene, `${k}_bones`);
  bones.root.parent = top;

  const edge = { z: spec.tail, base: 0, on: true };
  const part = { id: -1 };
  // Each of the two big materials comes twice: whole, and cut by the moving edge.
  const boneCol = tex(scene, `${k}_bone_col.ktx2`, { wrap: true }), boneNor = tex(scene, `${k}_bone_nor.ktx2`);
  const boneOf = (name, side) => {
    const m = pbr(scene, `${k}-${name}`, { col: boneCol, nor: boneNor, rough: 0.72, two: !!side, tint: spec.boneTint });
    m.twoSidedLighting = true;
    new Sweep(m, edge, side, part);
    return m;
  };
  const boneMat = boneOf('bone', 0), boneCut = boneOf('bone-cut', -1);
  const boneMeshes = [], picks = [], pieces = [];
  for (const [n, m] of Object.entries(bones.meshes)) {
    if (n.startsWith('pick_')) {
      m.isPickable = true;
      m.visibility = 0;
      m.metadata = { part: spec.parts[+n.slice(5)], beast: k };
      picks.push(m);
    } else if (n.endsWith('_lo')) {
      // a lighter copy, for a headset: it goes wherever the full one goes
      const full = bones.meshes[n.slice(0, -3)];
      m.parent = full;
      m.position.setAll(0);
      m.rotationQuaternion = null;
      m.rotation.setAll(0);
      m.scaling.setAll(1);
      m.material = boneMat;
      m.useVertexColors = false;
      m.isVisible = false;
      pieces.push({ full, lo: m, far: false });
    } else {
      m.material = boneMat;
      m.useVertexColors = false;
      m.alwaysSelectAsActiveMesh = false;
      boneMeshes.push(m);
    }
  }

  for (const m of boneMeshes) if (!pieces.some((p) => p.full === m)) pieces.push({ full: m, lo: null, far: false });
  const allBones = pieces.flatMap((p) => (p.lo ? [p.full, p.lo] : [p.full]));
  /** Nearest first; and in a headset a lighter copy of whatever is out of reach. */
  function sort(at) {
    for (const p of pieces) {
      const b = p.full.getBoundingInfo().boundingBox, lo = b.minimumWorld, hi = b.maximumWorld;
      const d = Math.hypot(Math.max(lo.x - at.x, 0, at.x - hi.x), Math.max(lo.y - at.y, 0, at.y - hi.y), Math.max(lo.z - at.z, 0, at.z - hi.z));
      p.full.alphaIndex = ORDER.bones + Math.min(1, d / 100);
      if (!p.lo) continue;
      p.lo.alphaIndex = p.full.alphaIndex;
      const far = headset.on && d > (p.far ? 2.8 : 3.2);
      if (far === p.far) continue;
      p.far = far;
      p.full.isVisible = !far;
      p.lo.isVisible = far;
    }
  }

  let skinMat = null, skinCut = null, live = null, rig = null, life = null, lidNodes = [], skinMeshes = [];
  /** The body: fetched after the bones. */
  async function dress() {
    const c = await model(scene, `${k}_live`);
    c.root.parent = top;
    live = c;
    const nodes = Object.fromEntries(c.nodes.map((n) => [n.name, n]));
    const parents = {};
    for (const n of Object.keys(spec.rig)) if (nodes[n].parent?.name in spec.rig) parents[n] = nodes[n].parent.name;
    rig = createRig({ rest: spec.rig, nodes, parents, legs: spec.legs });
    const col = tex(scene, `${k}_skin_col.ktx2`, { aniso: 8 }), nor = tex(scene, `${k}_skin_nor.ktx2`);
    const skinOf = (name, side) => {
      const m = pbr(scene, `${k}-${name}`, { col, nor, rough: spec.skinRough ?? 0.62, level: spec.skinLevel ?? 1, two: !!side });    // cut open, its inside shows
      m.specularIntensity = spec.skinShine ?? 0.6;
      new Sweep(m, edge, side);
      return m;
    };
    skinMat = skinOf('skin', 0);
    skinCut = skinOf('skin-cut', 1);
    c.meshes.skin.material = skinMat;
    skinMeshes = [c.meshes.skin];
    if (c.meshes.fur) {
      const fur = pbr(scene, `${k}-fur`, { col: tex(scene, 'hair.webp', { aniso: 4 }), rough: 0.7, two: true });
      fur.albedoTexture.hasAlpha = true;
      fur.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      fur.alphaCutOff = 0.08;
      fur.useAlphaFromAlbedoTexture = true;
      fur.twoSidedLighting = false;
      fur.specularIntensity = 0.35;
      new Sweep(fur, edge, 1);
      new Soft(fur, sway, 0.03);
      c.meshes.fur.material = fur;
      covered(c.meshes.fur);
      skinMeshes.push(c.meshes.fur);
    }
    if (c.meshes.tusks) {
      const tusk = pbr(scene, `${k}-tusk`, { col: boneMat.albedoTexture, nor: boneMat.bumpTexture, rough: 0.5, two: true });
      tusk.twoSidedLighting = true;
      new Sweep(tusk, edge, 1);
      c.meshes.tusks.material = tusk;
      skinMeshes.push(c.meshes.tusks);
    }
    // ---- eyes: ours, set where the sockets are
    const wet = new PBRMaterial(`${k}-eye`, scene);
    wet.albedoColor = new Color3(0.022, 0.012, 0.006);
    wet.metallic = 0;
    wet.roughness = 0.12;
    new Sweep(wet, edge, 1);
    const lidMat = pbr(scene, `${k}-lid`, { rough: 0.7, tint: spec.lid });
    new Sweep(lidMat, edge, 1);
    const H = spec.rig.head;
    for (const [x, y, z, r, out] of spec.eyes) {
      const n = new TransformNode('eye', scene);
      n.parent = nodes.head;
      n.position.set(x - H[0], y - H[1], z - H[2]);
      n.rotation.y = out;
      const ball = MeshBuilder.CreateSphere('eyeball', { diameter: r * 2, segments: 12 }, scene);
      ball.parent = n;
      ball.material = wet;
      const lid = MeshBuilder.CreateSphere('lid', { diameter: r * 2.16, segments: 12, slice: 0.5, sideOrientation: Mesh.DOUBLESIDE }, scene);
      lid.parent = n;
      lid.material = lidMat;
      lidNodes.push(lid);
      for (const m of [ball, lid]) {
        m.isPickable = false;
        skinMeshes.push(m);
      }
    }
    for (const m of skinMeshes) m.alphaIndex = ORDER.body;
    for (const m of [c.meshes.skin, c.meshes.fur, c.meshes.tusks]) if (m) m.alwaysSelectAsActiveMesh = true;
    life = createLife({ kind: k, rig, gait: spec.gait, onStep, lids: (s) => { for (const l of lidNodes) l.rotation.x = -0.75 + 1.35 * s; } });
    life.update(0, null, 0);
    show();
  }

  let skinTo = 0, skinNow = 0;      // 0 bones, 1 body
  let alive = 0;                     // it only moves with all its skin on, and is still again before it comes off
  const span = spec.head - spec.tail;
  /** Puts these meshes in a material once it is ready to be drawn, and not before: they would blink out. */
  function dressIn(meshes, mat) {
    if (meshes[0].wanted === mat) return;
    for (const m of meshes) m.wanted = mat;
    mat.forceCompilationAsync(meshes[0]).then(() => { for (const m of meshes) if (m.wanted === mat) m.material = mat; });
  }
  function show() {
    const going = skinNow > 0 && skinNow < 1;
    edge.on = going;
    dressIn(allBones, going ? boneCut : boneMat);
    if (live) dressIn([live.meshes.skin], going ? skinCut : skinMat);
    edge.z = spec.tail + span * skinNow;
    for (const m of boneMeshes) m.setEnabled(skinNow < 1);
    for (const m of skinMeshes) m.setEnabled(skinNow > 0);
    for (const p of picks) p.setEnabled(skinNow < 1);
  }
  show();
  const eye = new Vector3();
  const loose = Object.fromEntries((spec.loose ?? []).map((n) => [n, bones.meshes[n]]));

  return {
    kind: k, top, boneMeshes, picks, loose, part, edge,
    get life() { return life; },
    get rig() { return rig; },
    get dressed() { return !!live; },
    dress,
    get skin() { return skinTo; },
    get skinNow() { return skinNow; },
    /** 0 the bones, 1 the body, or between. */
    setSkin(v, at = false) {
      skinTo = v;
      if (at) {
        skinNow = v;
        alive = v >= 1 ? 1 : 0;
        life?.stopWalk();
        top.position.z = 0;
        life?.update(0, null, 0);
      }
      show();
    },
    setEnabled(on) { top.setEnabled(on); },
    update(dt, cameraAt) {
      sort(cameraAt);
      if (!live) return;
      const whole = skinTo >= 1 && skinNow >= 1;
      alive = clamp(alive + (whole ? dt / 1.6 : -dt / 0.7), 0, 1);
      if (skinNow !== skinTo && (alive <= 0 || skinNow < 1)) {
        const s = dt / 3.4;
        skinNow = skinNow < skinTo ? Math.min(skinTo, skinNow + s) : Math.max(skinTo, skinNow - s);
        show();
      }
      if (skinNow <= 0) return;
      eye.set(-(cameraAt.x - top.position.x), cameraAt.y - top.position.y, cameraAt.z - top.position.z);
      life.update(dt, eye, alive * alive * (3 - 2 * alive));
      if (life.walking || top.position.z !== 0) top.position.z = life.offset;
      edge.base = top.position.z;
    },
  };
}

// The thirteen in the boat: Jesus and the twelve (Mark 3:14; 4:10, 36). Where each is and what he is doing at each
// stop are below: a choice made from the text (rowing, bailing, the sail, waking him), not something it records.
// Figures come from the people workshop (public/people/manifest.json, assets-src/galilee/copy_people.py): y up,
// metres, facing +z, origin between the feet or, for seated poses, on the seat top (floor < 0). A pose not made yet
// is taken by the nearest one that is, then by a plain robed stand-in.
//
// Jesus is never shown with a face: asleep, his mantle is over his head; standing, he faces the wind over the stern,
// away from where you are. You are kept forward of the mast, so you cannot come round in front of him.
import { Color3, Mesh, MeshBuilder, SceneLoader, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';

const BASE = import.meta.env.BASE_URL;
const PI = Math.PI;

// Boat frame: x across (+ starboard), y up from the keel's bottom, z along (+ bow) from midlength. u = z + 4.415.
// CEIL: top of the ceiling boards; thwarts at 0.80 (mast thwart 0.86); decks' tops 1.00 and 1.06 (boat.py).
const CEIL = 0.235, THWART = 0.80, MAST_THWART = 0.86, DECK = 1.0, BOW_DECK = 1.06, MID = 4.415;
const at = (x, u, y) => ({ x, y, z: u - MID, seat: false });          // standing, kneeling or lying on a floor
const seat = (x, u, y) => ({ x, y, z: u - MID, seat: true });         // sitting on a thwart or a deck's edge

/** Who is where, per stop: [role, pose, place, facing (rad, 0 = toward the bow)]. */
const AFT = PI, OUT_S = PI / 2, OUT_P = -PI / 2;
export const LAYOUTS = {
  harbour: [
    ['jesus', 'stand', at(0.0, 1.15, DECK), AFT],                       // on the stern deck, looking out over the lake
    ['helm', 'helm', at(0.6, 0.6, DECK), 0],
    ['p1', 'sit', seat(0.5, 3.4, THWART), AFT], ['p2', 'sit', seat(-0.5, 3.4, THWART), AFT],
    ['p3', 'sit', seat(0.5, 5.62, THWART), AFT], ['p4', 'sit', seat(-0.5, 5.62, THWART), AFT],
    ['p5', 'stand', at(0.25, 4.15, CEIL), 0.3], ['p6', 'stand', at(-0.35, 4.95, CEIL), 2.6],
    ['p7', 'kneel', at(0.4, 2.5, CEIL), OUT_P], ['p8', 'stand', at(-0.4, 6.5, CEIL), AFT + 0.4],
    ['p9', 'sit', seat(0.25, 7.95, BOW_DECK), AFT - 0.4], ['p10', 'sit', seat(-0.5, 4.55, MAST_THWART), OUT_P],
    ['p11', 'grip', seat(0.5, 4.55, MAST_THWART), AFT],
  ],
  dusk: [
    ['jesus', 'asleep', at(0.2, 1.75, CEIL), -PI / 2],
    ['helm', 'helm', at(0.6, 0.6, DECK), 0],
    ['p1', 'sit', seat(0.5, 3.4, THWART), AFT], ['p2', 'sit', seat(-0.5, 3.4, THWART), AFT],
    ['p3', 'sit', seat(0.5, 5.62, THWART), AFT], ['p4', 'sit', seat(-0.5, 5.62, THWART), AFT],
    ['p5', 'stand', at(0.3, 4.2, CEIL), 0.2], ['p6', 'sit', seat(-0.5, 4.55, MAST_THWART), OUT_P],
    ['p7', 'kneel', at(0.5, 2.95, CEIL), OUT_S + 0.4], ['p8', 'kneel', at(-0.5, 6.3, CEIL), AFT + 0.5],
    ['p9', 'stand', at(0.45, 6.45, CEIL), AFT - 0.6], ['p10', 'grip', seat(0.5, 4.55, MAST_THWART), AFT],
    ['p11', 'sit', seat(0.3, 7.95, BOW_DECK), AFT - 0.5],
  ],
  storm: [
    ['jesus', 'asleep', at(0.2, 1.75, CEIL), -PI / 2],
    ['helm', 'helm', at(0.6, 0.6, DECK), 0],
    ['p1', 'row', seat(-0.5, 3.4, THWART), AFT], ['p2', 'bail', seat(0.5, 3.4, THWART), AFT],
    ['p3', 'row', seat(0.5, 5.62, THWART), AFT], ['p4', 'row', seat(-0.5, 5.62, THWART), AFT],
    ['p5', 'haul', at(0.3, 4.15, CEIL), 0.15], ['p6', 'bail', seat(-0.5, 4.55, MAST_THWART), AFT],
    ['p7', 'grip', seat(0.5, 4.55, MAST_THWART), PI / 2 + 0.6],
    ['p8', 'cower', at(-0.4, 6.25, CEIL), AFT + 0.3], ['p9', 'cower', at(0.45, 6.5, CEIL), AFT - 0.4],
    ['p10', 'wake', at(-0.52, 2.1, CEIL), AFT - 0.9], ['p11', 'cower', at(0.35, 7.55, CEIL + 0.05), AFT + 0.5],
  ],
  calm: [
    ['jesus', 'rebuke', at(0.0, 1.3, DECK), AFT],
    ['helm', 'helm', at(0.65, 0.5, DECK), 0],
    ['p1', 'sit', seat(-0.5, 3.4, THWART), AFT], ['p2', 'sit', seat(0.5, 3.4, THWART), AFT],
    ['p3', 'sit', seat(0.5, 5.62, THWART), AFT], ['p4', 'sit', seat(-0.5, 5.62, THWART), AFT],
    ['p5', 'stand', at(0.3, 4.15, CEIL), AFT], ['p6', 'grip', seat(-0.5, 4.55, MAST_THWART), AFT],
    ['p7', 'kneel', at(0.4, 2.6, CEIL), AFT + 0.3],
    ['p8', 'cower', at(-0.4, 6.25, CEIL), AFT + 0.3], ['p9', 'kneel', at(0.45, 6.5, CEIL), AFT - 0.4],
    ['p10', 'cower', at(-0.4, 2.75, CEIL), AFT - 0.3], ['p11', 'cower', at(0.35, 7.55, CEIL + 0.05), AFT],
  ],
};
// The workshop's poses each of ours can be shown by, best first.
const POSES = {
  sit: ['sit_thwart', 'grip_gunwale'], row: ['row', 'grip_gunwale', 'sit_thwart'], grip: ['grip_gunwale'], bail: ['bail'],
  haul: ['haul_sail', 'stand'], helm: ['helmsman'], cower: ['cower'], wake: ['kneel'], kneel: ['kneel'], stand: ['stand'],
  asleep: ['asleep_stern'], rebuke: ['calm_storm'],
};
const JESUS_POSES = { asleep: ['asleep_stern'], rebuke: ['calm_storm'], stand: ['calm_storm'] };
const SEATED = new Set(['sit', 'row', 'grip', 'bail']);

// Undyed wool and linen, as most working men wore (estimate; no colours are recorded for these men).
const CLOTH = ['#d8cdb6', '#a08a6a', '#c9bfa8', '#7f6d55', '#b9a888', '#8c7f6d', '#d2c3a2', '#6f5f4b', '#c4b391', '#988470', '#bfb39c', '#a39780', '#e0d6c0'];

/** A plain robed stand-in: tunic and mantle, hooded or bare-headed; its shape follows the pose. */
function standIn(scene, pose, cloth, hooded, mat) {
  const parts = [];
  const lathe = (profile, y0, sx = 1, sz = 1) => {
    const m = MeshBuilder.CreateLathe('p', { shape: profile.map(([r, y]) => new Vector3(r, y, 0)), tessellation: 10, cap: Mesh.CAP_ALL }, scene);
    m.scaling.set(sx, 1, sz); m.position.y = y0; return m;
  };
  const head = (y, z = 0) => { const h = MeshBuilder.CreateSphere('h', { diameter: 0.21, segments: 6 }, scene); h.position.set(0, y, z); return h; };
  const robe = (h) => [[0.0, 0], [0.24, 0], [0.22, h * 0.45], [0.2, h * 0.75], [0.17, h * 0.92], [0.07, h]];
  const color = Color3.FromHexString(cloth), skin = Color3.FromHexString('#8a6248'), dark = color.scale(0.8);
  const add = (m, c) => { parts.push([m, c]); return m; };
  if (pose === 'asleep') {
    const b = add(lathe(robe(1.5), 0, 0.75, 1), color); b.rotation.x = -PI / 2; b.position.set(0, 0.16, 0);
    add(head(0.16, -0.05), dark).scaling.set(1.2, 1.15, 1.25);                  // mantle over the head
    const k = add(MeshBuilder.CreateBox('k', { width: 0.34, height: 0.28, depth: 0.5 }, scene), color); k.position.set(0, 0.16, 1.15);
  } else if (['sit', 'row', 'helm'].includes(pose)) {
    add(lathe(robe(0.62), 0.43, 1, 0.85), color);
    const legs = add(MeshBuilder.CreateBox('l', { width: 0.36, height: 0.16, depth: 0.5 }, scene), color); legs.position.set(0, 0.42, pose === 'row' ? -0.25 : 0.22);
    const shin = add(MeshBuilder.CreateBox('s', { width: 0.3, height: 0.44, depth: 0.14 }, scene), dark); shin.position.set(0, 0.22, pose === 'row' ? -0.48 : 0.44);
    add(head(1.14, pose === 'row' ? -0.05 : 0.02), hooded ? dark : skin);
    if (pose === 'helm') { const a = add(MeshBuilder.CreateCylinder('a', { diameter: 0.09, height: 0.55 }, scene), color); a.position.set(0.25, 0.85, 0.1); a.rotation.z = -0.9; }
  } else if (['cower', 'wake', 'bail'].includes(pose)) {
    const lean = pose === 'bail' ? 0.75 : pose === 'wake' ? 0.6 : 0.35;
    const b = add(lathe(robe(0.85), 0, 1, 0.9), color); b.rotation.x = lean; b.position.z = -0.05;
    add(head(0.78 - lean * 0.2, Math.sin(lean) * 0.75), hooded ? dark : skin);
    if (pose === 'bail') { const bowl = add(MeshBuilder.CreateSphere('bw', { diameter: 0.24, segments: 6, slice: 0.5 }, scene), Color3.FromHexString('#5a4632')); bowl.position.set(0, 0.25, 0.55); bowl.rotation.x = PI; }
  } else {
    // standing: stand, grip, haul, rebuke
    add(lathe(robe(1.45), 0, 1, 0.82), color);
    add(head(1.56), hooded || pose === 'rebuke' ? dark : skin).scaling.set(hooded || pose === 'rebuke' ? 1.15 : 1, 1.08, hooded || pose === 'rebuke' ? 1.2 : 1);
    if (pose === 'rebuke' || pose === 'haul') {
      const a = add(MeshBuilder.CreateCylinder('a', { diameter: 0.1, height: 0.7 }, scene), color);
      a.position.set(0.22, 1.62, 0.1); a.rotation.x = -0.5; a.rotation.z = -0.25;
    }
    if (pose === 'grip') { const a = add(MeshBuilder.CreateCylinder('a', { diameter: 0.09, height: 0.6 }, scene), color); a.position.set(0.28, 1.05, 0); a.rotation.z = 1.0; }
  }
  // one mesh, vertex-coloured
  for (const [m, c] of parts) {
    const n = m.getTotalVertices(), cols = new Array(n * 4);
    for (let i = 0; i < n; i++) cols.splice(i * 4, 4, c.r, c.g, c.b, 1);
    m.setVerticesData('color', cols);
  }
  const merged = Mesh.MergeMeshes(parts.map(([m]) => m), true, true);
  merged.material = mat;
  merged.isPickable = false;
  return merged;
}

export async function createPeople(scene, boatBody) {
  const mat = new StandardMaterial('standin', scene);
  mat.diffuseColor = Color3.White(); mat.specularColor = Color3.Black();
  let manifest = [];
  try {
    const r = await fetch(`${BASE}people/manifest.json`);
    if (r.ok) { const j = await r.json(); manifest = Array.isArray(j) ? j : (j.figures ?? j.entries ?? []); }
  } catch { /* none yet */ }
  const roles = ['jesus', 'helm', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11'];
  const nodes = {}, cache = new Map(), materials = new Set();
  for (const [i, role] of roles.entries()) {
    const n = new TransformNode(`who-${role}`, scene);
    n.parent = boatBody;
    nodes[role] = { node: n, shown: null, key: null, index: i };
  }
  /** The workshop's entry for a role in a pose, or null. */
  function entryFor(role, pose, i) {
    const jesus = role === 'jesus';
    for (const want of (jesus ? JESUS_POSES[pose] : POSES[pose]) ?? [pose]) {
      const all = manifest.filter((m) => m.pose === want && (jesus ? m.figure === 'jesus' : m.figure !== 'jesus' && !/woman/.test(m.figure)));
      // each of the twelve keeps his own figure where it has the pose: role i is man<i>, round the figures made
      if (all.length) return all.find((m) => m.figure === `man${((i - 1) % 8) + 1}`) ?? all[0];
    }
    return null;
  }
  async function load(e) {
    if (!cache.has(e.file)) {
      cache.set(e.file, SceneLoader.ImportMeshAsync('', `${BASE}people/`, e.file, scene).then((res) => {
        const root = res.meshes[0];
        res.meshes.forEach((m) => { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; if (m.material) materials.add(m.material); });
        root.setEnabled(false);
        return root;
      }).catch((err) => { console.warn('[galilee] figure', e.file, err); return null; }));
    }
    return cache.get(e.file);
  }
  const standIns = new Map();
  function fallback(role, pose, i) {
    const key = `${role}/${pose}`;
    if (!standIns.has(key)) standIns.set(key, standIn(scene, pose, role === 'jesus' ? '#cfc4ad' : CLOTH[i % CLOTH.length], role === 'jesus' || i % 3 === 1, mat));
    return standIns.get(key);
  }
  /** Places everyone for stop `key`. */
  async function arrange(key) {
    const layout = LAYOUTS[key] ?? LAYOUTS.dusk;
    for (const [role, pose, p, facing] of layout) {
      const who = nodes[role];
      who.node.position.set(p.x, p.y, p.z);
      who.node.rotation.y = facing;
      const e = entryFor(role, pose, who.index);
      const k = e ? e.file : `standin/${pose}`;
      let y = 0;
      if (e) {
        // a seated figure's origin is on its seat: on a floor it sits on a sack or a coil of rope;
        // a standing figure put on a seat stands on the floor beside it
        const seated = (e.floor ?? 0) < -0.05;
        if (seated && !p.seat) y = -(e.floor);
        if (!seated && p.seat) y = CEIL - p.y;
      } else y = SEATED.has(pose) || pose === 'helm' ? (p.seat ? -0.43 : 0) : 0;
      if (who.key !== k) {
        if (who.shown) who.shown.dispose(false, false);
        who.shown = null; who.key = k;
        if (e) {
          const root = await load(e);
          if (root) {
            const copy = root.instantiateHierarchy(null, { doNotInstantiate: false });
            copy.setEnabled(true);
            copy.getChildMeshes().forEach((m) => { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; });
            who.shown = copy;
          }
        }
        if (!who.shown) {
          const m = fallback(role, pose, who.index).clone(`${role}-${pose}`);
          m.setEnabled(true);
          who.shown = m;
        }
        who.shown.parent = who.node;
      }
      who.shown.position.set(0, y, 0);
    }
    for (const role of roles) if (!layout.some((l) => l[0] === role) && nodes[role].shown) nodes[role].shown.setEnabled(false);
  }
  return { arrange, nodes, materials, real: () => manifest.length > 0 };
}

/** Other boats' crews: a few stand-ins each, far enough off that their shapes are all that read. */
export function crewFor(scene, body, n, seed) {
  const mat = new StandardMaterial('crew', scene);
  mat.diffuseColor = Color3.White(); mat.specularColor = Color3.Black();
  const spots = [[0.5, 0.85, DECK, 'helm'], [0.5, 3.4, THWART, 'sit'], [-0.5, 3.4, THWART, 'sit'], [0.5, 5.6, THWART, 'sit'], [-0.5, 5.6, THWART, 'sit'], [0, 6.8, CEIL, 'stand']];
  for (let i = 0; i < n; i++) {
    const [x, u, y, pose] = spots[i % spots.length];
    const m = standIn(scene, pose, CLOTH[(i + seed) % CLOTH.length], i % 2 === 0, mat);
    m.parent = body; m.position.set(x, y + (pose === 'stand' ? 0 : -0.43), u - MID); m.rotation.y = PI;
  }
}

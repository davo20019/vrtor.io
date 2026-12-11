// The two cells, at 150,000 times life size (geo.js UM):
//
//   Animal cell: a real one. A human macrophage imaged whole in an electron microscope and traced organelle by
//   organelle (scan.js): its membrane, nucleus, dense chromatin, nucleolus, ER, Golgi, mitochondria, lysosomes,
//   vesicles, fat droplets, pores, centrioles and ribosomes are where they are in that cell, and the shape they
//   are. It's cut across, and you look in through the cut. What no one has traced in it is drawn to fit round the
//   rest: the cytoskeleton's fibres, loose chromatin, peroxisomes, and the folds inside the mitochondria.
//
//   Plant cell: drawn, as no plant cell has been traced this way yet. A leaf cell 40 x 25 x 25 µm (6 x 3.75 x
//   3.75 m) in a cellulose wall with plasmodesmata through it, a central vacuole filling most of it (dented round
//   what's pressed against it), the nucleus at the back wall, chloroplasts flat against the walls, and the rest in
//   the thin layer of cytoplasm between. Cut away: its quadrant x > 0, z > 0 is missing, turned to face the viewer.
//
// "Whole" closes them. Mitochondria, chloroplasts and the plant's nucleus open when you look inside them.
import { Matrix, Mesh, MeshBuilder, Quaternion, TransformNode, Vector3 } from '@babylonjs/core';
import { PARTS } from './content.js';
import { scanMesh } from './scan.js';
import { mat } from './look.js';
import { TAU, UM, cap, cutCurve, fromCut, pillow, placeAt, random, randomDir, scatter, shell, smooth, superPoint, superScale, tubes, turnTo, wobble } from './geo.js';

/** Shared switches the meshes' `shown()` read: the cells cut open or whole. */
export const VIEW = { cut: true };

const HALF = Math.PI / 2;
/** Where the cut-away quadrant faces, in a cell's own frame. */
const OPENING = new Vector3(1, 0, 1).normalize();

function palette(scene) {
  const M = (key, o) => mat(scene, key, o);
  const fine = { tile: 0.07, amp: 0.00025, tone: 0.2, blotch: 0.12 };
  const soft = { tile: 0.2, amp: 0.0004, tone: 0.14, blotch: 0.2 };
  return {
    membrane: M('membrane', { color: '#c98b74', rough: 0.4, film: '#f3d3bf', filmK: 0.4, grain: { tile: 1.1, amp: 0.0022, tone: 0.12, blotch: 0.1 } }),
    cytoplasm: M('cytoplasm', { color: '#9fc6d4', rough: 0.3, alpha: 0.05, glow: 0.1, grain: false }),
    envelope: M('envelope', { color: '#7a62ab', rough: 0.38, film: '#c9b8ea', grain: soft }),
    nucleoplasm: M('nucleoplasm', { color: '#b9a3dc', rough: 0.3, alpha: 0.06, glow: 0.1, grain: false }),
    nucleolus: M('nucleolus', { color: '#4b1f47', rough: 0.7, filmK: 0.12, grain: { tile: 0.05, amp: 0.0016, tone: 0.5, blotch: 0.2 } }),
    chromatin: M('chromatin', { color: '#5a479e', rough: 0.55, filmK: 0.2, grain: { tile: 0.05, amp: 0.0009, tone: 0.35, blotch: 0.15 } }),
    strand: M('strand', { color: '#7c6cc0', rough: 0.5, glow: 0.06, grain: false }),
    pore: M('pore', { color: '#4b3a73', rough: 0.5, grain: false }),
    roughEr: M('rough-er', { color: '#5f88b4', rough: 0.45, film: '#c3d6e8', grain: fine }),
    ribosome: M('ribosome', { color: '#2b2f52', rough: 0.6, grain: false }),
    smoothEr: M('smooth-er', { color: '#5fb39f', rough: 0.4, film: '#c4ebdf', grain: fine }),
    golgi: M('golgi', { color: '#cf5f93', rough: 0.38, film: '#f6c6da', grain: fine }),
    vesicle: M('vesicle', { color: '#e3a3bf', rough: 0.35, grain: false }),
    secretory: M('secretory', { color: '#d9a94f', rough: 0.36, film: '#f7e2ae', grain: fine }),
    lipid: M('lipid', { color: '#f1df9c', rough: 0.14, glow: 0.12, film: '#fff6d8', filmK: 0.45, grain: { tile: 0.2, amp: 0, tone: 0.04, blotch: 0.06 } }),
    mitoOuter: M('mito-outer', { color: '#c9562f', rough: 0.36, film: '#f3b48d', filmK: 0.34, grain: fine }),
    mitoInner: M('mito-inner', { color: '#e59a5c', rough: 0.42, film: '#f9dcb4', grain: fine }),
    mitoMatrix: M('mito-matrix', { color: '#7d2614', rough: 0.5, grain: false }),
    lysosome: M('lysosome', { color: '#9db03a', rough: 0.4, film: '#e6efae', grain: { tile: 0.06, amp: 0.0005, tone: 0.35, blotch: 0.3 } }),
    peroxisome: M('peroxisome', { color: '#7fbf78', rough: 0.25, alpha: 0.55, glow: 0.12, grain: fine }),
    peroxCore: M('perox-core', { color: '#2b6534', rough: 0.4, grain: false }),
    centriole: M('centriole', { color: '#e8d68a', rough: 0.4, glow: 0.12, grain: false }),
    pcm: M('pcm', { color: '#f7efcf', rough: 0.4, alpha: 0.12, glow: 0.2, grain: false }),
    microtubule: M('microtubule', { color: '#8fb4c6', rough: 0.5, glow: 0.1, grain: false }),
    actin: M('actin', { color: '#e58a84', rough: 0.4, glow: 0.2, grain: false }),
    intermediate: M('intermediate', { color: '#cdb287', rough: 0.45, glow: 0.15, grain: false }),
    wall: M('wall', { color: '#969c72', rough: 0.85, film: '#dfe2bd', filmK: 0.25, grain: { tile: 0.9, amp: 0.003, tone: 0.16, blotch: 0.12 } }),
    fibril: M('fibril', { color: '#a3a87a', rough: 0.8, grain: false }),
    plasmalemma: M('plasmalemma', { color: '#8d9a6c', rough: 0.5, film: '#cfdab0', filmK: 0.2, grain: { tile: 1.3, amp: 0.002, tone: 0.1, blotch: 0.12 } }),
    strandCyto: M('strand-cyto', { color: '#c5d3b0', rough: 0.2, alpha: 0.5, film: '#f0f6e6', filmK: 0.6, grain: soft }),
    wallCut: M('wall-cut', { color: '#bcc29a', rough: 0.85, filmK: 0, grain: { tile: 0.2, amp: 0.001, tone: 0.3, blotch: 0.2 } }),
    plasmo: M('plasmo', { color: '#56682c', rough: 0.6, grain: false }),
    tonoplast: M('tonoplast', { color: '#9cc4d8', rough: 0.08, alpha: 0.13, glow: 0.02, film: '#cfe6f2', filmK: 0.3, grain: { tile: 1.2, amp: 0.0012, tone: 0.05, blotch: 0.1 } }),
    sap: M('sap', { color: '#a7d3f7', rough: 0.1, alpha: 0.03, glow: 0.1, grain: false }),
    chloroOuter: M('chloro-outer', { color: '#33822c', rough: 0.32, film: '#a9d67c', filmK: 0.4, grain: { tile: 1.3, amp: 0.004, tone: 0.5, blotch: 0.2 } }),
    stroma: M('stroma', { color: '#86b562', rough: 0.5, grain: fine }),
    grana: M('grana', { color: '#1f6e24', rough: 0.42, film: '#7fc06a', grain: fine }),
    starch: M('starch', { color: '#f1eedb', rough: 0.45, grain: fine }),
  };
}

// ---------------------------------------------------------------- shared templates (cloned per organelle)

function merge(name, list, material) {
  const m = Mesh.MergeMeshes(list.filter(Boolean), true, true);
  m.name = name;
  if (material) m.material = material;
  return m;
}

/** The matrix's own ribosomes and rings of DNA, scattered along a mitochondrion `len` long. */
function matrixBits(scene, M, len, n) {
  const rnd = random(77 + n);
  const bits = [];
  const rib = Math.round(len * 40);
  for (let i = 0; i < rib; i++) {
    const s = MeshBuilder.CreateIcoSphere(`mg-${i}`, { radius: 0.0026, subdivisions: 1 }, scene);
    s.position.set((rnd() - 0.5) * 0.03, -0.004 - rnd() * 0.02, (rnd() - 0.5) * len * 0.75);
    bits.push(s);
  }
  for (let i = 0; i < 2; i++) {
    const t = MeshBuilder.CreateTorus(`mdna-${i}`, { diameter: 0.02, thickness: 0.0022, tessellation: 14 }, scene);
    t.position.set(0, -0.002, (i - 0.5) * len * 0.35);
    bits.push(t);
  }
  return merge('mito-matrix', bits, M.mitoMatrix);
}

/** The scan's mitochondria, each with its closed shape, and its near half taken off to show the folds inside. */
function mitoTemplates(scene, scan, M) {
  return scan.parts.mito.map((m, i) => {
    const closed = scanMesh(scene, scan, `mito-${i}`, M.mitoOuter);
    const outer = scanMesh(scene, scan, `mito-${i}-open`, M.mitoOuter);
    const inner = scanMesh(scene, scan, `mito-${i}-in`, M.mitoInner);
    const e = closed.getBoundingInfo().boundingBox.extendSize;
    const r = e.clone();
    return { r, len: e.z * 2, closed, outer, inner, matrix: matrixBits(scene, M, e.z * 2, i), at: Vector3.FromArray(m.c), q: axes(m.R) };
  });
}
/** The rotation whose axes are the three given (as the scan's parts have them). */
const axes = (R) => Quaternion.RotationQuaternionFromAxis(...R.map((v) => Vector3.FromArray(v)));

/** A chloroplast 5 x 3 x 1.5 µm, long along x, flat in y: closed, and opened (the top half off). */
function chloroTemplate(scene, M) {
  const r = new Vector3(2.5, 0.75, 1.5).scale(UM);
  // A plump lens, a little lumpy over the grana inside and never quite even.
  const lump = wobble(0.07, 4);
  const lens = (p) => lump(new Vector3(p.x, p.y * (1 - 0.16 * (p.x / r.x) ** 2), p.z));
  const closed = shell('chloro-closed', scene, { r, seg: 30, rings: 16, deform: lens, material: M.chloroOuter });
  const outer = shell('chloro-open', scene, { r, p1: 0, seg: 30, rings: 16, thickness: 0.01, material: M.chloroOuter });
  const ri = r.subtract(new Vector3(0.014, 0.014, 0.014));
  const stroma = shell('chloro-stroma', scene, { r: ri, p1: 0, seg: 28, rings: 12, material: M.stroma });
  // Grana: thylakoid discs about 0.5 µm across, stacked like coins, as many to a stack as there's room for, all through
  // the chloroplast; flat sheets (stroma lamellae) run from stack to stack.
  const rnd = random(41);
  const floor = (x, z) => {
    const k = 1 - (x / ri.x) ** 2 - (z / ri.z) ** 2;
    return k > 0 ? -ri.y * Math.sqrt(k) : 0;
  };
  const spots = [];
  for (let i = 0; i < 4000 && spots.length < 34; i++) {
    const x = (rnd() * 2 - 1) * ri.x, z = (rnd() * 2 - 1) * ri.z, rad = 0.028 + rnd() * 0.014;
    const base = Math.max(...[[0, 1], [0, -1], [1, 0], [-1, 0]].map(([u, v]) => floor(x + u * rad, z + v * rad))) + 0.004;
    const discs = Math.floor((-0.012 - base) / 0.0075);
    if (discs < 3 || spots.some((s) => Math.hypot(s.x - x, s.z - z) < s.rad + rad + 0.006)) continue;
    spots.push({ x, z, rad, base, discs });
  }
  const grana = spots.map(({ x, z, rad, base, discs }, i) => {
    const profile = [new Vector3(0, 0, 0)];
    for (let d = 0; d < discs; d++) {
      const y0 = d * 0.0075, w = rad * (0.92 + 0.08 * Math.sin(d * 2.3 + i));
      profile.push(new Vector3(w * 0.88, y0 + 0.0008, 0), new Vector3(w, y0 + 0.0024, 0), new Vector3(w, y0 + 0.0052, 0), new Vector3(w * 0.88, y0 + 0.0068, 0));
    }
    profile.push(new Vector3(0, discs * 0.0075, 0));
    const g = MeshBuilder.CreateLathe(`granum-${i}`, { shape: profile, tessellation: 12, cap: Mesh.NO_CAP }, scene);
    g.position.set(x, base, z);
    return g;
  });
  const sheets = [];
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const p = spots[i], q = spots[j];
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d > 0.115) continue;
      const lo = Math.max(p.base, q.base), n = Math.min(p.discs, q.discs, Math.floor((-0.012 - lo) / 0.0075));
      for (let k = 1; k < n; k += 3) {
        const b = MeshBuilder.CreateBox(`lam-${i}-${j}-${k}`, { width: d, height: 0.0024, depth: 0.018 + rnd() * 0.014 }, scene);
        b.position.set((p.x + q.x) / 2, lo + k * 0.0075 + 0.004, (p.z + q.z) / 2);
        b.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x);
        sheets.push(b);
      }
    }
  }
  const thylakoids = merge('chloro-thylakoids', [...grana, ...sheets], M.grana);
  const starch = merge('chloro-starch', [
    Object.assign(MeshBuilder.CreateSphere('st-0', { diameterX: 0.08, diameterY: 0.035, diameterZ: 0.05, segments: 10 }, scene), { position: new Vector3(-0.12, -0.028, 0.1) }),
    Object.assign(MeshBuilder.CreateSphere('st-1', { diameterX: 0.065, diameterY: 0.03, diameterZ: 0.045, segments: 10 }, scene), { position: new Vector3(0.17, -0.028, -0.09) }),
  ], M.starch);
  return { r, closed, outer, stroma, thylakoids, starch };
}

/** A centriole: nine triplets of microtubules in a ring, 0.22 µm wide and 0.47 µm long, along y. */
function centrioleMesh(scene, name, M) {
  const list = [];
  const R = 0.0165;
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9;
    const ring = new Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
    const tangent = new Vector3(-Math.sin(a), 0, Math.cos(a));
    const inward = ring.normalizeToNew().scale(-1);
    const w = tangent.scale(Math.cos(0.75)).add(inward.scale(Math.sin(0.75)));
    for (let j = 0; j < 3; j++) {
      const c = MeshBuilder.CreateCylinder(`${name}-${i}-${j}`, { height: 0.07, diameter: 0.0044, tessellation: 6 }, scene);
      c.position = ring.add(w.scale((j - 1) * 0.0043));
      list.push(c);
    }
  }
  return merge(name, list, M.centriole);
}

// ---------------------------------------------------------------- building helpers

function builder(scene, parts, cell) {
  const nodes = parts.nodes;
  return {
    nodesRef: nodes,
    /** A part from content.js's text `key`, under `parent`. */
    node(key, parent, opts = {}) {
      return parts.add({ key, name: PARTS[key]?.name ?? key, parent, cell, ...opts });
    },
    /** Puts mesh in part `id` (moving with it); `shown()` decides when it's drawn. */
    put(mesh, id, shown = null, extra = {}) {
      if (!mesh) return null;
      mesh.parent = nodes[id].t;
      parts.claim(mesh, id);
      Object.assign(mesh.metadata, extra);
      if (shown) mesh.metadata.shown = shown;
      // A headset's pointers test every triangle of every pickable mesh, every frame: the big ones are left out, and
      // looked at only when you press (main.js, pickRay).
      const heavy = (mesh.getTotalIndices() / 3) * Math.max(1, mesh.thinInstanceCount) > 1500;
      mesh.isPickable = !heavy;
      mesh.metadata.heavy = heavy;
      return mesh;
    },
    at(id, position, rotation = null) {
      const t = nodes[id].t;
      t.position.copyFrom(position);
      if (rotation) t.rotationQuaternion.copyFrom(rotation);
      return t;
    },
  };
}

const cutOnly = () => VIEW.cut;
const wholeOnly = () => !VIEW.cut;

/** A surface's outward normal at p (numerically, from superScale). */
function normalAt(r, e1, e2, p) {
  const e = 1e-3;
  const f = (q) => superScale(r, e1, e2, q);
  return new Vector3(
    f(p.add(new Vector3(e, 0, 0))) - f(p.add(new Vector3(-e, 0, 0))),
    f(p.add(new Vector3(0, e, 0))) - f(p.add(new Vector3(0, -e, 0))),
    f(p.add(new Vector3(0, 0, e))) - f(p.add(new Vector3(0, 0, -e))),
  ).normalize();
}
/** Takes p straight out (or in) from the centre onto the superellipsoid. */
const onto = (r, e1, e2, p) => p.scale(1 / superScale(r, e1, e2, p));

/** A random point on a rounded box's faces (spread by area), on the surface of radii r. */
function boxPoint(rnd, r, e) {
  const areas = [r.y * r.z, r.y * r.z, r.x * r.z, r.x * r.z, r.x * r.y, r.x * r.y];
  let k = rnd() * areas.reduce((a, b) => a + b, 0), f = 0;
  while (k > areas[f]) k -= areas[f++];
  const s = () => (rnd() * 2 - 1) * 0.92;
  const p = [
    new Vector3(r.x, s() * r.y, s() * r.z), new Vector3(-r.x, s() * r.y, s() * r.z),
    new Vector3(s() * r.x, r.y, s() * r.z), new Vector3(s() * r.x, -r.y, s() * r.z),
    new Vector3(s() * r.x, s() * r.y, r.z), new Vector3(s() * r.x, s() * r.y, -r.z),
  ][f];
  return onto(r, e, e, p);
}

/** Is p inside the ellipsoid with centre c, rotation q and radii r (padded by pad)? */
function inEllipsoid(p, c, q, r, pad = 0) {
  const local = p.subtract(c).applyRotationQuaternion(Quaternion.Inverse(q));
  return (local.x / (r.x + pad)) ** 2 + (local.y / (r.y + pad)) ** 2 + (local.z / (r.z + pad)) ** 2 < 1;
}

// ---------------------------------------------------------------- the plant's nucleus

/** The plant's: whole, its top half off when you look inside. */
function buildNucleus(scene, b, M, parent, { r, centre, rnd, strands }) {
  const id = b.node('nucleus', parent, { grab: true, openable: true });
  b.at(id, centre);
  const n = () => b.nodesRef[id];
  const isOpen = () => n().opened;
  const R = new Vector3(r, r, r);
  const env = b.node('envelope', id);
  const envT = 0.022;
  const nucleolusR = 1 * UM * 0.95;
  const nucleolusC = new Vector3(0.09, -0.19, 0.05);
  const lumpy = wobble(0.09, 3);

  b.put(shell('envelope-whole', scene, { r: R, seg: 56, rings: 36, material: M.envelope }), env, () => !isOpen());
  b.put(shell('envelope-open', scene, { r: R, p1: 0, seg: 60, rings: 22, thickness: envT, material: M.envelope }), env, isOpen);

  // Nuclear pores: rings through the envelope.
  const pores = b.node('pores', env);
  const poreAt = (keep) => {
    const list = [];
    for (let i = 0; i < 900 && list.length < 380; i++) {
      const d = randomDir(rnd);
      const p = d.scale(r + 0.002);
      if (keep(p)) list.push(placeAt(p, d, 1, rnd() * TAU));
    }
    return list;
  };
  const torus = () => MeshBuilder.CreateTorus('pore', { diameter: 0.018, thickness: 0.0065, tessellation: 5 }, scene);
  b.put(scatter('pores-whole', torus(), poreAt(() => true), M.pore), pores, () => !isOpen());
  b.put(scatter('pores-open', torus(), poreAt((p) => p.y < -0.012), M.pore), pores, isOpen);

  // The nucleolus: lumpy, dense, no membrane.
  const nuc = b.node('nucleolus', id, { grab: true });
  b.at(nuc, nucleolusC);
  const NR = new Vector3(nucleolusR, nucleolusR, nucleolusR);
  b.put(shell('nucleolus', scene, { r: NR, seg: 32, rings: 22, deform: lumpy, material: M.nucleolus }), nuc, isOpen);

  // Chromatin: the DNA, as loose strands winding through the nucleus.
  const keep = (p) => p.y < -0.03;
  const ok = (p) => p.length() < r - envT - 0.03 && Vector3.Distance(p, nucleolusC) > nucleolusR + 0.03 && keep(p);
  const paths = [];
  for (let s = 0; s < strands; s++) {
    let p = null;
    for (let k = 0; k < 60 && !p; k++) {
      const q = randomDir(rnd).scale(rnd() * (r - 0.06));
      if (ok(q)) p = q;
    }
    if (!p) continue;
    const pts = [p];
    let dir = randomDir(rnd);
    for (let i = 0; i < 26; i++) {
      let next = null;
      for (let k = 0; k < 10 && !next; k++) {
        const d = dir.scale(0.7).add(randomDir(rnd).scale(0.7)).normalize();
        const q = p.add(d.scale(0.032));
        if (ok(q)) { next = q; dir = d; }
      }
      if (!next) break;
      pts.push((p = next));
    }
    if (pts.length > 3) paths.push(smooth(pts, 2));
  }
  const chrom = b.node('chromatin', id, { grab: true });
  // Dense chromatin: clumps, most of them against the envelope.
  const lumps = [];
  for (let i = 0; i < 900 && lumps.length < 150; i++) {
    const d = randomDir(rnd), wallSide = rnd() < 0.6;
    const size = 0.02 + rnd() * 0.035;
    const p = d.scale(wallSide ? r - envT - size * 0.4 : Math.cbrt(rnd()) * (r - 0.12));
    if (!keep(p) || Vector3.Distance(p, nucleolusC) < nucleolusR + size) continue;
    const l = shell(`lump-${i}`, scene, { r: new Vector3(size * 1.3, size * 0.75, size), seg: 9, rings: 6, deform: wobble(0.35, i) });
    l.position = p;
    l.rotationQuaternion = turnTo(d).multiply(Quaternion.RotationAxis(Vector3.Up(), rnd() * TAU));
    lumps.push(l);
  }
  b.put(merge('chromatin-dense', lumps, M.chromatin), chrom, isOpen);
  b.put(tubes('chromatin', scene, paths, { radius: 0.004, tessellation: 4, material: M.strand }), chrom, isOpen);

  return id;
}

/** Rough ER: stacks of curved sheets round the nucleus, studded with ribosomes on both faces. */
function buildRoughEr(scene, b, M, parent, { centre, stacks, rnd, ribTemplate }) {
  const id = b.node('rough-er', parent, { grab: true });
  const sheets = [];
  const ribs = [];
  const h = 0.011;
  stacks.forEach((s, si) => {
    for (let k = 0; k < s.n; k++) {
      const rr = s.r + k * 0.034;
      const seed = si * 3.1 + k;
      const f = (u, v) => {
        // Ragged at the edges, and rippled: no two sheets alike.
        const e = (t, a) => t + (t - 0.5) * (0.16 * Math.sin(9 * a + seed) + 0.1 * Math.sin(21 * a + seed * 2) + 0.06 * Math.sin(43 * a + seed * 5));
        const th = s.t0 + (s.t1 - s.t0) * e(u, v);
        const ph = s.p0 + (s.p1 - s.p0) * e(v, u + 0.3);
        const rad = rr * (1 + 0.018 * Math.sin(7 * u + 3 * v + s.t0 * 5) + 0.012 * Math.sin(13 * v + 5 * u + seed) + 0.006 * Math.sin(29 * u - 17 * v + seed));
        return centre.add(superPoint(new Vector3(rad, rad, rad), 1, 1, th, ph));
      };
      sheets.push(pillow(`rer-${si}-${k}`, scene, f, { h, nu: 24, nv: 18 }));
      for (let i = 0; i < s.ribs; i++) {
        const u = 0.06 + rnd() * 0.88, v = 0.06 + rnd() * 0.88;
        const p = f(u, v);
        const out = p.subtract(centre).normalize();
        const bulge = Math.sqrt(Math.sin(Math.PI * u) * Math.sin(Math.PI * v));
        const side = rnd() < 0.5 ? 1 : -1;
        ribs.push(placeAt(p.add(out.scale(side * (h * bulge + 0.006))), out, 1, rnd() * TAU));
      }
    }
  });
  b.put(merge('rough-er', sheets, M.roughEr), id);
  const rid = b.node('er-ribosomes', id);
  b.put(scatter('er-ribosomes', ribTemplate(), ribs, M.ribosome), rid);
  return id;
}

/** Golgi stack: `n` curved cisternae along local y, budding vesicles at the rims. */
function buildGolgi(scene, b, M, parent, { at, axis, n, rc, rnd, key = 'golgi' }) {
  const id = b.node(key, parent, { grab: true });
  b.at(id, at, turnTo(axis));
  const sacs = [];
  const gap = 0.024;
  const curve = 0.9;
  for (let k = 0; k < n; k++) {
    const yk = (k - (n - 1) / 2) * gap;
    const R = rc * (0.75 + 0.3 * Math.sin((Math.PI * (k + 0.5)) / n));
    sacs.push(pillow(`golgi-${k}`, scene, (u, v) => {
      const a = v * TAU;
      const rho = u * R * (1 + 0.07 * Math.sin(3 * a + k));
      return new Vector3(rho * Math.cos(a), yk - curve * rho * rho + 0.004 * Math.sin(5 * a + k), rho * Math.sin(a));
    }, { h: 0.0065, nu: 8, nv: 20, bulge: (u) => Math.sqrt(Math.max(0, 1 - u * u)) * (0.55 + 1.2 * u ** 6) }));
  }
  b.put(merge(key, sacs, M.golgi), id);
  const ves = [];
  const count = Math.round(4.5 * n);
  for (let i = 0; i < count; i++) {
    const k = Math.floor(rnd() * n);
    const yk = (k - (n - 1) / 2) * gap;
    const R = rc * (0.75 + 0.3 * Math.sin((Math.PI * (k + 0.5)) / n)) + 0.016;
    const a = rnd() * TAU;
    const s = MeshBuilder.CreateIcoSphere(`gv-${i}`, { radius: 0.0075 + rnd() * 0.004, subdivisions: key === 'golgi' && n < 6 ? 1 : 2 }, scene);
    s.position.set(R * Math.cos(a), yk - curve * R * R + (rnd() - 0.5) * 0.01, R * Math.sin(a));
    ves.push(s);
  }
  const vid = b.node('golgi-vesicles', id);
  b.put(merge('golgi-vesicles', ves, M.vesicle), vid);
  return id;
}

function addMito(scene, b, tpl, group, p, q, i) {
  const id = b.node('mitochondrion', group, { grab: true, openable: true, name: 'Mitochondrion' });
  b.at(id, p, q);
  const isOpen = () => b.nodesRef[id].opened;
  const outer = b.node('mito-outer', id);
  b.put(tpl.closed.clone(`mito-${i}-closed`), outer, () => !isOpen());
  b.put(tpl.outer.clone(`mito-${i}-open`), outer, isOpen);
  const inner = b.node('mito-inner', id);
  b.put(tpl.inner.clone(`mito-${i}-inner`), inner, isOpen);
  const matrix = b.node('mito-matrix', id);
  b.put(tpl.matrix.clone(`mito-${i}-matrix`), matrix, isOpen);
  return id;
}

function addPeroxisome(scene, b, M, group, p, rnd, i) {
  const id = b.node('peroxisome', group, { grab: true });
  b.at(id, p);
  const r = 0.042 + rnd() * 0.01;
  b.put(MeshBuilder.CreateSphere(`perox-${i}`, { diameter: r * 2, segments: 12 }, scene), id).material = M.peroxisome;
  const core = MeshBuilder.CreateBox(`perox-core-${i}`, { size: r * 0.7 }, scene);
  core.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
  b.put(core, id).material = M.peroxCore;
  return id;
}

const ribosomeTemplate = (scene) => () => MeshBuilder.CreateIcoSphere('ribosome', { radius: 0.0058, subdivisions: 1 }, scene);

// ---------------------------------------------------------------- the animal cell

/** Tiny balls, one draw: `list` [x, y, z, r?] each. */
function balls(scene, name, list, r, material) {
  const t = MeshBuilder.CreateIcoSphere(name, { radius: 1, subdivisions: 1 }, scene);
  return scatter(name, t, list.map((p) => Matrix.Compose(Vector3.One().scale(p[3] ?? r), Quaternion.Identity(), new Vector3(p[0], p[1], p[2]))), material);
}
const path = (pts) => pts.map((p) => Vector3.FromArray(p));

/** The point of a mesh nearest to p. */
function nearest(mesh, p) {
  const v = mesh.getVerticesData('position');
  let best = Infinity;
  const q = new Vector3();
  for (let i = 0; i < v.length; i += 3) {
    const d = (v[i] - p.x) ** 2 + (v[i + 1] - p.y) ** 2 + (v[i + 2] - p.z) ** 2;
    if (d < best) { best = d; q.set(v[i], v[i + 1], v[i + 2]); }
  }
  return q;
}

function buildAnimal(scene, parts, M, T, scan) {
  const cell = 'animal';
  const b = builder(scene, parts, cell);
  const A = scan.anchors;
  const anchor = (key) => ({ anchor: Vector3.FromArray(A[key]) });
  const load = (name, material) => scanMesh(scene, scan, name, material);
  const id = b.node('animal-cell', null);
  const root = parts.nodes[id].t;

  const mem = b.node('membrane', id, { boundary: true, ...anchor('membrane') });
  b.put(load('membrane', M.membrane), mem);
  b.put(load('membrane-lid', M.membrane), mem, wholeOnly);

  const cyto = b.node('cytoplasm', id, { anchor: new Vector3(-0.35, -0.95, 0) });
  b.put(load('cap-cytoplasm', M.cytoplasm), cyto, cutOnly, { cap: true });

  // The nucleus.
  const nucleus = b.node('nucleus', id, { grab: true, ...anchor('envelope') });
  const env = b.node('envelope', nucleus, anchor('envelope'));
  b.put(load('envelope', M.envelope), env);
  const gate = scan.points.pores.slice().sort((a, b) => Math.hypot(a[0] + 0.05, a[1] - 0.55, a[2] + 0.1) - Math.hypot(b[0] + 0.05, b[1] - 0.55, b[2] + 0.1))[0];
  const pores = b.node('pores', env, { anchor: new Vector3(gate[0], gate[1], gate[2]) });
  const ring = MeshBuilder.CreateTorus('pore', { diameter: 0.018, thickness: 0.0075, tessellation: 5 }, scene);
  b.put(scatter('pores', ring, scan.points.pores.map(([x, y, z, nx, ny, nz]) => placeAt(new Vector3(x, y, z), new Vector3(nx, ny, nz))), M.pore), pores);
  const nuc = b.node('nucleolus', nucleus, { grab: true, ...anchor('nucleolus') });
  b.put(load('nucleolus', M.nucleolus), nuc);
  const chrom = b.node('chromatin', nucleus, { grab: true, ...anchor('chromatin') });
  b.put(load('chromatin', M.chromatin), chrom);
  b.put(tubes('strands', scene, scan.strands.map(path), { radius: 0.0034, tessellation: 3, material: M.strand }), chrom);
  const np = b.node('nucleoplasm', nucleus);
  b.put(load('cap-nucleoplasm', M.nucleoplasm), np, cutOnly, { cap: true });

  // The endoplasmic reticulum: one net of sheets and tubes; "rough" where the scan finds ribosomes on it.
  const rer = b.node('rough-er', id, { grab: true, ...anchor('rough-er') });
  b.put(load('rough-er', M.roughEr), rer);
  const rid = b.node('er-ribosomes', rer);
  b.put(balls(scene, 'er-ribosomes', scan.points['er-ribosomes'], 0.0052, M.ribosome), rid);
  const ser = b.node('smooth-er', id, { grab: true, ...anchor('smooth-er') });
  b.put(load('smooth-er', M.smoothEr), ser);

  // The Golgi apparatus, round the centrosome, and the vesicles near it.
  const gol = b.node('golgi', id, { grab: true, ...anchor('golgi') });
  const stacks = load('golgi', M.golgi);
  b.put(stacks, gol);
  parts.nodes[gol].anchor = nearest(stacks, new Vector3(-0.12, -0.5, 0));
  const C = Vector3.FromArray(scan.cent[0][0]).add(Vector3.FromArray(scan.cent[3][0])).scale(0.5);
  const near = (p) => Math.hypot(p[0] - C.x, p[1] - C.y) < 0.55;
  const gv = b.node('golgi-vesicles', gol);
  b.put(balls(scene, 'golgi-vesicles', scan.points.vesicles.filter(near), 0.006, M.vesicle), gv);
  const vg = b.node('vesicles', id, { grab: true, anchor: Vector3.FromArray(scan.points.vesicles.filter((p) => !near(p) && p[2] > -0.06).sort((a, b) => Math.hypot(a[0] + 0.75, a[1] + 0.45) - Math.hypot(b[0] + 0.75, b[1] + 0.45))[0]) });
  b.put(balls(scene, 'vesicles-small', scan.points.vesicles.filter((p) => !near(p)), 0.006, M.vesicle), vg);
  b.put(load('endo-rest', M.secretory), vg);

  // The centrosome: two centrioles, where the scan has them and tilted as it has them.
  const cs = b.node('centrosome', id, { grab: true });
  b.at(cs, C);
  for (const k of [0, 3]) {
    const [at, dir] = scan.cent[k];
    const c = b.node('centriole', cs, { grab: true });
    b.at(c, Vector3.FromArray(at).subtract(C), turnTo(Vector3.FromArray(dir)));
    b.put(centrioleMesh(scene, `centriole-${k}`, M), c);
  }
  const pcm = b.node('pcm', cs);
  b.put(MeshBuilder.CreateSphere('pcm', { diameter: 0.26, segments: 16 }, scene), pcm, null, { quiet: true }).material = M.pcm;

  // Mitochondria: those near the cut come out one by one; the rest are one mesh.
  // First, the one the tours show: near the cut, lying along it.
  const clear = new Vector3(0.24, -0.17, 0);
  const mitos = T.mito.slice().sort((p, q) => Vector3.Distance(p.at, clear) - Vector3.Distance(q.at, clear));
  const mg = b.node('mitochondria', id, { anchor: mitos[0].at });
  mitos.forEach((t, i) => addMito(scene, b, t, mg, t.at, t.q, `a${i}`));
  b.put(load('mito-rest', M.mitoOuter), mg);

  const each = (group, one, code, material) => {
    const g = b.node(group, id, { anchor: Vector3.FromArray(scan.parts[code][0].c) });
    scan.parts[code].forEach((p, i) => {
      const n = b.node(one, g, { grab: true });
      b.at(n, Vector3.FromArray(p.c), axes(p.R));
      b.put(load(`${code}-${i}`, material), n);
    });
    b.put(load(`${code}-rest`, material), g);
  };
  each('lysosomes', 'lysosome', 'lyso', M.lysosome);
  each('lipid-droplets', 'lipid-droplet', 'ld', M.lipid);

  const rnd = random(11);
  const pg = b.node('peroxisomes', id, { anchor: Vector3.FromArray(scan.perox[0]) });
  scan.perox.forEach((p, i) => addPeroxisome(scene, b, M, pg, Vector3.FromArray(p), rnd, `a${i}`));

  // The cytoskeleton.
  const sk = b.node('cytoskeleton', id);
  const mtId = b.node('microtubules', sk, { anchor: Vector3.FromArray(scan.mt.map((t) => t[Math.floor(t.length * 0.8)]).sort((a, b) => Math.hypot(a[0] + 0.75, a[1] + 0.2) - Math.hypot(b[0] + 0.75, b[1] + 0.2))[0]) });
  b.put(tubes('microtubules', scene, scan.mt.map((p) => smooth(path(p), 2)), { radius: 0.0026, tessellation: 4, material: M.microtubule }), mtId);
  const acId = b.node('actin', sk, { anchor: Vector3.FromArray(scan.actin[0][0]) });
  b.put(tubes('actin', scene, scan.actin.map(path), { radius: 0.0022, tessellation: 3, material: M.actin }), acId);
  const ifId = b.node('intermediate', sk, { anchor: Vector3.FromArray(scan.if[0][Math.floor(scan.if[0].length * 0.6)]) });
  b.put(tubes('intermediate', scene, scan.if.map((p) => smooth(path(p), 2)), { radius: 0.0034, tessellation: 4, material: M.intermediate }), ifId);

  const rbId = b.node('ribosomes', id, { anchor: Vector3.FromArray(scan.points.ribosomes.find((p) => p[2] > -0.04 && p[0] > 1.5 && p[1] < 0.1)) });
  b.put(balls(scene, 'ribosomes', scan.points.ribosomes, 0.0052, M.ribosome), rbId);

  // The microscope's own picture of the cut face, laid over it when it's asked for.
  const picture = load('cap-cell');
  picture.parent = root;
  picture.position.z = 0.012;
  picture.isPickable = false;
  const pos = picture.getVerticesData('position'), uv = [];
  const [x0, x1] = scan.em.x, [y0, y1] = scan.em.y;
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] - x0) / (x1 - x0), 1 - (pos[i + 1] - y0) / (y1 - y0));
  picture.setVerticesData('uv', uv);

  const [bx0, by0, bx1, by1] = scan.bounds;
  return { id, root, opening: new Vector3(0, 0, 1), picture, width: bx1 - bx0, height: by1 - by0, depth: scan.depth };
}

// ---------------------------------------------------------------- the plant cell

export const PLANT = { r: new Vector3(20, 12.5, 12.5).scale(UM), e: 0.22, wall: 0.06 };

function buildPlant(scene, parts, M, T) {
  const cell = 'plant';
  const b = builder(scene, parts, cell);
  const rnd = random(29);
  const E = PLANT.e;
  const RW = PLANT.r;
  const off = (r, d) => r.subtract(new Vector3(d, d, d));
  const RM = off(RW, PLANT.wall + 0.003);
  const memT = 0.018;
  const RMI = off(RM, memT);
  const layer = 2.2 * UM;               // the cytoplasm between the membrane and the vacuole
  const EV = 0.35;
  const RV = off(RMI, layer);
  const id = b.node('plant-cell', null);
  const root = parts.nodes[id].t;
  /** A surface `depth` in from the membrane's inner face. */
  const depthR = (depth) => off(RMI, depth);
  const at = (depth, p) => onto(depthR(depth), E, E, p);
  const nId = (key) => parts.nodes.find((n) => n.cell === cell && n.key === key).id;

  // Cell wall, with plasmodesmata through it.
  const wall = b.node('cell-wall', id, { boundary: true, anchor: onto(RW, E, E, new Vector3(-1.4, 1.9, 1.9)) });
  // Its cut edge shows its layers: the middle lamella that glues it to its neighbours, then the wall itself.
  b.put(shell('wall-cut', scene, { r: RW, e1: E, e2: E, t0: HALF, seg: 120, rings: 60, thickness: 0.014, material: M.wall }), wall, cutOnly);
  b.put(shell('wall-inner', scene, { r: off(RW, 0.0145), e1: E, e2: E, t0: HALF, seg: 120, rings: 60, thickness: PLANT.wall - 0.0145, material: M.wallCut }), wall, cutOnly);
  // Cellulose: bundles of fibres wound round the cell in layers, mostly across its length.
  const fib = [];
  for (let i = 0; i < 560; i++) {
    let p = boxPoint(rnd, RW, E);
    const tilt = (rnd() < 0.85 ? 0.12 : HALF * 0.8) + (rnd() - 0.5) * 0.3;
    let run = [];
    const sense = rnd() < 0.5 ? 1 : -1;
    const steps = 10 + Math.floor(rnd() * 14);
    for (let k = 0; k < steps; k++) {
      if (fromCut(p) < 0.02) break;
      const n = normalAt(RW, E, E, p);
      run.push(p.add(n.scale(0.0012 * Math.sin(k + i))));
      const across = Vector3.Cross(n, Vector3.Right());
      const side = across.lengthSquared() > 0.05 ? across.normalize() : new Vector3(0, 1, 0);
      const along = Vector3.Cross(side, n);
      const d = side.scale(Math.cos(tilt) * sense).add(along.scale(Math.sin(tilt)));
      p = onto(RW, E, E, p.add(d.scale(0.09)));
    }
    if (run.length > 3) fib.push(run);
  }
  b.put(tubes('fibrils', scene, fib, { radius: 0.0034, tessellation: 3, material: M.fibril }), wall, cutOnly);
  b.put(shell('wall-whole', scene, { r: RW, e1: E, e2: E, seg: 100, rings: 52, material: M.wall }), wall, wholeOnly);
  const pd = [];
  for (let i = 0; i < 2000 && pd.length < 160; i++) {
    const p = boxPoint(rnd, off(RW, PLANT.wall / 2), E);
    if (fromCut(p) < 0.03) continue;
    pd.push(placeAt(p, normalAt(RW, E, E, p)));
  }
  const pdId = b.node('plasmodesmata', wall);
  b.put(scatter('plasmodesmata', MeshBuilder.CreateCylinder('pd', { height: PLANT.wall + 0.03, diameter: 0.012, tessellation: 6 }, scene), pd, M.plasmo), pdId);
  parts.nodes[pdId].anchor = pd[5].getTranslation();

  // Cell membrane, pressed against the wall.
  const mem = b.node('membrane', id, { boundary: true, anchor: onto(RM, E, E, new Vector3(-0.6, -1.9, 1.9)) });
  b.put(shell('pmembrane-cut', scene, { r: RM, e1: E, e2: E, t0: HALF, seg: 112, rings: 56, thickness: memT, material: M.plasmalemma }), mem, cutOnly);

  // What's in the cytoplasm, placed first, so the vacuole can make room for it.
  const pushers = [];      // ellipsoids the vacuole stays out of: { c, q, r }
  const solids = [];       // what else can't overlap: { c, q, r }
  const clashes = (c, q, r, gap = 0.02) => solids.some((s) => Vector3.Distance(c, s.c) < Math.max(r.x, r.y, r.z) + Math.max(s.r.x, s.r.y, s.r.z) * 0.85 + gap);
  const extremes = (c, q, r) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => c.add(new Vector3(x * r.x, y * r.y, z * r.z).applyRotationQuaternion(q)));
  const fits = (c, q, r) => extremes(c, q, r).every((p) => superScale(RMI, E, E, p) < 0.992 && fromCut(p) > 0.03);
  /** A frame lying flat on the wall at p: y into the cell (the side that opens, facing you inside), x along it. */
  const flat = (p, spin) => {
    const n = normalAt(RMI, E, E, p).scale(-1);
    return Quaternion.RotationAxis(n, spin).multiply(turnTo(n));
  };

  // The nucleus, pressed against the back wall, its rough ER on the side facing the vacuole.
  const nR = 3.5 * UM;
  const nC = new Vector3(-1.15, -0.3, -(RMI.z - nR - 0.05));
  const nucleus = buildNucleus(scene, b, M, id, { r: nR, centre: nC, rnd, strands: 60 });
  pushers.push({ c: nC, q: Quaternion.Identity(), r: new Vector3(nR + 0.17, nR + 0.17, nR + 0.17) });
  solids.push({ c: nC, q: Quaternion.Identity(), r: new Vector3(nR + 0.16, nR + 0.16, nR + 0.16) });
  buildRoughEr(scene, b, M, id, {
    centre: nC, rnd, ribTemplate: ribosomeTemplate(scene),
    stacks: [
      { t0: HALF - 0.95, t1: HALF - 0.1, p0: -0.75, p1: 0.0, r: 0.558, n: 4, ribs: 170 },
      { t0: HALF + 0.1, t1: HALF + 0.75, p0: -0.15, p1: 0.6, r: 0.56, n: 3, ribs: 150 },
      { t0: HALF + 0.85, t1: HALF + 1.9, p0: -0.5, p1: 0.35, r: 0.558, n: 4, ribs: 170 },
      { t0: HALF + 0.05, t1: HALF + 0.9, p0: -1.0, p1: -0.4, r: 0.562, n: 3, ribs: 110 },
      { t0: HALF - 1.5, t1: HALF - 0.7, p0: 0.1, p1: 0.75, r: 0.56, n: 3, ribs: 120 },
    ],
  });
  parts.nodes[nId('rough-er')].anchor = nC.add(superPoint(new Vector3(0.62, 0.62, 0.62), 1, 1, HALF - 0.2, 0.0));
  parts.nodes[nucleus].anchor = new Vector3(0.35, 0.3, 0.25);

  // Chloroplasts, lying flat against the walls.
  const cr = T.chloro.r;
  const cg = b.node('chloroplasts', id);
  const chloros = [];
  // A leaf cell's are packed along its walls: the first ones come out one by one, the rest are drawn together.
  const more = [];
  const ALONE = 28;
  for (let i = 0; i < 16000 && chloros.length + more.length < 96; i++) {
    const k = chloros.length;
    const size = 0.72 + rnd() * 0.3;
    const crk = cr.scale(size);
    const p = at(0.03 + crk.y, boxPoint(rnd, RMI, E));
    const q = flat(p, rnd() * TAU);
    if (!fits(p, q, crk) || clashes(p, q, crk, -0.03)) continue;
    solids.push({ c: p, q, r: crk });
    pushers.push({ c: p, q, r: crk.add(new Vector3(0.04, 0.04, 0.04)) });
    if (k >= ALONE) {
      more.push(Matrix.Compose(new Vector3(size, size, size), q, p));
      continue;
    }
    const cid = b.node('chloroplast', cg, { grab: true, openable: true });
    b.at(cid, p, q).scaling.setAll(size);
    const isOpen = () => parts.nodes[cid].opened;
    const env = b.node('chloro-envelope', cid);
    b.put(T.chloro.closed.clone(`chloro-${k}-closed`), env, () => !isOpen());
    b.put(T.chloro.outer.clone(`chloro-${k}-open`), env, isOpen);
    b.put(T.chloro.stroma.clone(`chloro-${k}-stroma`), b.node('stroma', cid), isOpen);
    b.put(T.chloro.thylakoids.clone(`chloro-${k}-thyl`), b.node('thylakoids', cid), isOpen);
    b.put(T.chloro.starch.clone(`chloro-${k}-starch`), b.node('starch', cid), isOpen);
    chloros.push(p);
  }
  const crowd = T.chloro.closed.clone('chloro-crowd');
  crowd.makeGeometryUnique();
  b.put(scatter('chloro-crowd', crowd, more), cg);
  parts.nodes[cg].anchor = chloros[0];

  // Mitochondria, peroxisomes and Golgi stacks in the same thin layer.
  const shapes = T.mito.filter((t) => t.len < 0.42 && t.r.x < 0.07 && t.r.y < 0.07).slice(0, 6);
  const mg = b.node('mitochondria', id);
  let first = null;
  for (let i = 0, placed = 0; i < 9000 && placed < 34; i++) {
    const shape = shapes[placed % shapes.length], mr = shape.r;
    const p = at(0.15, boxPoint(rnd, RMI, E));
    // Long axis (z) along the wall, the side that opens facing into the cell.
    const q = flat(p, rnd() * TAU);
    if (!fits(p, q, mr) || clashes(p, q, mr)) continue;
    addMito(scene, b, shape, mg, p, q, `p${placed}`);
    first ??= p;
    solids.push({ c: p, q, r: mr });
    pushers.push({ c: p, q, r: mr.add(new Vector3(0.04, 0.04, 0.04)) });
    placed++;
  }
  parts.nodes[mg].anchor = first;

  const gr = new Vector3(0.11, 0.08, 0.11);
  let golgiFirst = null;
  for (let i = 0, placed = 0; i < 6000 && placed < 9; i++) {
    const p = at(0.17, boxPoint(rnd, RMI, E));
    const n = normalAt(RMI, E, E, p);
    const q = turnTo(n);
    if (!fits(p, q, gr) || clashes(p, q, gr)) continue;
    const gid = buildGolgi(scene, b, M, id, { at: p, axis: n, n: 5, rc: 0.085, rnd });
    golgiFirst ??= gid;
    solids.push({ c: p, q, r: gr });
    pushers.push({ c: p, q, r: gr.add(new Vector3(0.03, 0.03, 0.03)) });
    placed++;
  }

  const pg = b.node('peroxisomes', id);
  first = null;
  const pr = new Vector3(0.055, 0.055, 0.055);
  for (let i = 0, placed = 0; i < 5000 && placed < 12; i++) {
    const p = at(0.12, boxPoint(rnd, RMI, E));
    if (!fits(p, Quaternion.Identity(), pr) || clashes(p, Quaternion.Identity(), pr)) continue;
    addPeroxisome(scene, b, M, pg, p, rnd, `p${placed}`);
    first ??= p;
    solids.push({ c: p, q: Quaternion.Identity(), r: pr });
    pushers.push({ c: p, q: Quaternion.Identity(), r: pr.add(new Vector3(0.03, 0.03, 0.03)) });
    placed++;
  }
  parts.nodes[pg].anchor = first;

  // The central vacuole: most of the cell, pushed in round everything in the cytoplasm.
  const dent = (p) => {
    let v = p;
    for (const s of pushers) {
      const inv = Quaternion.Inverse(s.q);
      const local = v.subtract(s.c).applyRotationQuaternion(inv);
      const k = Math.hypot(local.x / s.r.x, local.y / s.r.y, local.z / s.r.z);
      if (k >= 1 || k === 0) continue;
      v = s.c.add(local.scale(1 / k).applyRotationQuaternion(s.q));
    }
    return v;
  };
  const vac = b.node('vacuole', id, { boundary: true, anchor: superPoint(RV, EV, EV, Math.PI * 0.95, 0.45) });
  b.put(shell('vacuole', scene, { r: RV, e1: EV, e2: EV, t0: HALF, seg: 150, rings: 84, deform: dent, material: M.tonoplast }), vac);
  const sap = b.node('cell-sap', vac);
  for (const th of [0, HALF]) {
    b.put(cap(`sap-${th}`, scene, th, cutCurve(RV, EV, EV, th, { n: 64 }), null, { n: 64, material: M.sap }), sap, cutOnly, { cap: true });
  }
  // Strands of cytoplasm across the vacuole, slung from the nucleus to the walls: streaming runs along them.
  const slung = [];
  for (const [x, y, z] of [[-2.7, 0.9, -0.7], [-1.9, 1.5, -0.3], [-0.2, 1.5, -0.9], [0.3, -1.4, -1.2], [-2.6, -1.2, 0.5], [1.6, 0.5, -1.5]]) {
    const to = onto(depthR(-0.01), E, E, new Vector3(x, y, z));
    const d = to.subtract(nC).normalize();
    const from = nC.add(d.scale(nR + 0.1));
    const side = randomDir(rnd).scale(0.12);
    const pts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => Vector3.Lerp(from, to, t).add(side.scale(Math.sin(Math.PI * t))));
    if (pts.some((p) => fromCut(p) < 0.05)) continue;
    slung.push(MeshBuilder.CreateTube('slung', { path: smooth(pts, 5), radiusFunction: (i) => 0.016 + 0.05 * Math.abs(i / 25 - 0.45) ** 2.2 * 4, tessellation: 12 }, scene));
  }
  const cyto = b.node('cytoplasm', id, { anchor: new Vector3(2.75, -0.7, 0) });
  for (const th of [0, HALF]) {
    if (slung.length) b.put(merge('slung', slung.splice(0), M.strandCyto), cyto);
    b.put(cap(`pcytoplasm-${th}`, scene, th, cutCurve(RMI, E, E, th, { n: 80 }), cutCurve(RV, EV, EV, th, { n: 64 }), { n: 80, material: M.cytoplasm }), cyto, cutOnly, { cap: true });
  }

  // Cortical ER: a net of tubes between the organelles and the vacuole.
  const erD = layer - 0.045;
  const net = [];
  for (let i = 0; i < 70; i++) {
    let p = at(erD, boxPoint(rnd, RMI, E));
    if (net.length && rnd() < 0.5) {
      const from = net[Math.floor(rnd() * net.length)];
      p = from[Math.floor(rnd() * from.length)];
    }
    const pts = [p];
    let dir = Vector3.Cross(normalAt(RMI, E, E, p), randomDir(rnd)).normalize();
    for (let k = 0; k < 6; k++) {
      const n = normalAt(RMI, E, E, p);
      let d = dir.scale(0.6).add(randomDir(rnd).scale(0.6));
      d = d.subtract(n.scale(Vector3.Dot(d, n))).normalize();
      const q = at(erD, p.add(d.scale(0.14)));
      if (fromCut(q) < 0.03) break;
      pts.push((p = q));
      dir = d;
    }
    if (pts.length > 2) net.push(smooth(pts, 4));
  }
  const serId = b.node('smooth-er', id, { grab: true });
  b.put(tubes('smooth-er', scene, net, { radius: 0.0065, tessellation: 5, material: M.smoothEr }), serId);
  parts.nodes[serId].anchor = net[0][2];

  // The cytoskeleton: hoops of microtubules round the cell just under the membrane, and actin cables.
  const sk = b.node('cytoskeleton', id);
  const hoopR = depthR(0.024);
  const hoops = [];
  for (let x0 = -RMI.x * 0.9; x0 <= RMI.x * 0.9; x0 += 0.11) {
    const lean = rnd() * 6, gap = rnd();
    let run = [];
    for (let k = 0; k <= 72; k++) {
      const a = (k / 72) * TAU;
      const x = x0 + 0.06 * Math.sin(a * 2 + lean);
      if (Math.abs(k / 72 - gap) < 0.06) { if (run.length > 1) hoops.push(run); run = []; continue; }
      const d = new Vector3(0, Math.cos(a), Math.sin(a));
      let lo = 0, hi = 3;
      for (let it = 0; it < 30; it++) {
        const mid = (lo + hi) / 2;
        if (superScale(hoopR, E, E, new Vector3(x, d.y * mid, d.z * mid)) < 1) lo = mid; else hi = mid;
      }
      const p = new Vector3(x, d.y * lo, d.z * lo);
      if (fromCut(p) < 0.012) {
        if (run.length > 1) hoops.push(run);
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) hoops.push(run);
  }
  const mtId = b.node('microtubules', sk);
  b.put(tubes('pmicrotubules', scene, hoops, { radius: 0.0034, tessellation: 4, material: M.microtubule }), mtId);
  parts.nodes[mtId].anchor = hoops.slice(Math.floor(hoops.length / 2)).find((h) => h.length > 24)[20];
  const cables = [];
  for (let c = 0; c < 12; c++) {
    const a0 = rnd() * TAU;
    let run = [];
    for (let k = 0; k <= 30; k++) {
      const x = -RMI.x * 0.85 + (2 * RMI.x * 0.85 * k) / 30;
      const a = a0 + 0.25 * Math.sin(k * 0.5 + c);
      const p = at(layer - 0.07, new Vector3(x, Math.cos(a), Math.sin(a)));
      if (fromCut(p) < 0.02) {
        if (run.length > 1) cables.push(smooth(run, 3));
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) cables.push(smooth(run, 3));
  }
  const acId = b.node('actin', sk);
  b.put(tubes('pactin', scene, cables, { radius: 0.0042, tessellation: 4, material: M.actin }), acId);
  parts.nodes[acId].anchor = cables[0][Math.floor(cables[0].length / 2)];

  // Free ribosomes in the cytoplasm.
  const ribs = [];
  for (let i = 0; i < 5000 && ribs.length < 650; i++) {
    const p = at(0.03 + rnd() * (layer - 0.06), boxPoint(rnd, RMI, E));
    if (fromCut(p) < 0.015 || solids.some((s) => inEllipsoid(p, s.c, s.q, s.r, 0.01))) continue;
    ribs.push(placeAt(p, randomDir(rnd)));
  }
  const rbId = b.node('ribosomes', id);
  b.put(scatter('pribosomes', ribosomeTemplate(scene)(), ribs, M.ribosome), rbId);
  parts.nodes[rbId].anchor = ribs[3].getTranslation();
  parts.nodes[golgiFirst].anchor = Vector3.Zero();

  return { id, root, opening: OPENING };
}

// ---------------------------------------------------------------- both

export function buildCells(scene, parts, scan) {
  const M = palette(scene);
  const T = { mito: mitoTemplates(scene, scan, M), chloro: chloroTemplate(scene, M) };
  const animal = buildAnimal(scene, parts, M, T, scan);
  const plant = buildPlant(scene, parts, M, T);
  for (const t of [...T.mito.flatMap((m) => Object.values(m)), ...Object.values(T.chloro)]) {
    if (t instanceof Mesh) {
      t.setEnabled(false);
      t.isPickable = false;
    }
  }
  return { animal, plant, M };
}

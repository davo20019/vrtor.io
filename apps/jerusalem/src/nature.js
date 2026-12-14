// The living hillside close up: old olive trees, date palms, limestone breaking through, spring grass with its
// flowers, and the dry-stone terraces the slopes were farmed on. All of it is instanced: one mesh per kind.
// The look is taken from photographs of the Mount of Olives and of Gethsemane's grove in March and April: olives
// with thick, twisted, often split and hollow trunks and a dense grey-green crown, silver underneath; grass short and
// patchy on thin terra rossa; red anemones, yellow crown daisies and white chamomile in it.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, SceneLoader, StandardMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import { softLeaves } from './leaves.js';

const BASE = import.meta.env.BASE_URL;

/** A seeded random in [0, 1). */
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Thin instances of `mesh` at `list` = [[x, y, z, scale, yaw], ...], with a per-instance colour from `tint`. */
export function instance(mesh, list, { tint = () => [1, 1, 1], squash = 1 } = {}) {
  const M = new Float32Array(list.length * 16), C = new Float32Array(list.length * 4);
  list.forEach(([x, y, z, s, yaw, sy], i) => {
    Matrix.Compose(new Vector3(s, s * (sy ?? squash), s), Quaternion.RotationAxis(Vector3.Up(), yaw), new Vector3(x, y, z)).copyToArray(M, i * 16);
    C.set([...tint(i), 1], i * 4);
  });
  const m = mesh.clone(`${mesh.name}-${list.length}`); m.makeGeometryUnique();   // thin-instance buffers live on the geometry
  m.thinInstanceSetBuffer('matrix', M, 16, true);
  m.thinInstanceSetBuffer('color', C, 4, true);
  m.thinInstanceRefreshBoundingInfo(false);
  m.isPickable = false; m.freezeWorldMatrix(); m.setEnabled(true); m.receiveShadows = true;
  if (mesh.metadata?.soft) softLeaves(m);
  return m;
}

function fromArrays(name, scene, p, idx, uv, col) {
  const m = new Mesh(name, scene), vd = new VertexData(), n = [];
  VertexData.ComputeNormals(p, idx, n);
  Object.assign(vd, { positions: p, indices: idx, normals: n, uvs: uv, ...(col ? { colors: col } : {}) });
  vd.applyToMesh(m); m.isPickable = false; m.setEnabled(false);
  return m;
}

/** A tube along `path` ([[x, y, z, r], ...]), `seg` sides, its radius rippled so it reads as twisted wood. */
function tube(p, idx, uv, path, seg, rnd, ripple = 0.22) {
  const k0 = p.length / 3, ph = rnd() * 6;
  path.forEach(([x, y, z, r], j) => {
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, w = r * (1 + ripple * Math.sin(a * 3 + j * 1.3 + ph) + 0.1 * Math.sin(a * 7 - j));
      p.push(x + Math.sin(a) * w, y, z + Math.cos(a) * w); uv.push(k / seg, y / 1.2);
    }
  });
  for (let j = 0; j + 1 < path.length; j++) for (let k = 0; k < seg; k++) { const a = k0 + j * (seg + 1) + k, c = a + seg + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
}

/** A tube along `path` ([[x, y, z, r], ...]) in any direction (rings square to the path), twisted and fluted. */
function limb(p, idx, uv, path, seg, rnd, ripple = 0.22) {
  const k0 = p.length / 3, ph = rnd() * 6, V3 = (x, y, z) => new Vector3(x, y, z);
  let along = 0;
  path.forEach(([x, y, z, r], j) => {
    const a0 = path[Math.max(0, j - 1)], a1 = path[Math.min(path.length - 1, j + 1)];
    const d = V3(a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]).normalize();
    const u = Vector3.Cross(d, Math.abs(d.y) < 0.9 ? Vector3.Up() : V3(1, 0, 0)).normalize(), v = Vector3.Cross(d, u);
    if (j) along += Math.hypot(x - path[j - 1][0], y - path[j - 1][1], z - path[j - 1][2]);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2 + j * 0.35, w = r * (1 + ripple * Math.sin(a * 3 + j * 1.3 + ph) + 0.1 * ripple / 0.22 * Math.sin(a * 7 - j));
      p.push(x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * w, y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * w, z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * w);
      uv.push(k / seg * Math.max(1, Math.round(r * 8)), along / 0.8);
    }
  });
  for (let j = 0; j + 1 < path.length; j++) for (let k = 0; k < seg; k++) { const a = k0 + j * (seg + 1) + k, c = a + seg + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
}

/** A crooked path from `o` along `dir` (normalised [x, y, z]), `n` steps over `L` metres, radius r0 to r1. */
function crooked(rnd, o, dir, L, r0, r1, n, wander = 0.35, rise = 0) {
  const pts = [[...o, r0]]; let [dx, dy, dz] = dir, [x, y, z] = o;
  for (let j = 1; j <= n; j++) {
    dx += (rnd() - 0.5) * wander; dy += (rnd() - 0.5) * wander * 0.6 + rise; dz += (rnd() - 0.5) * wander;
    const m = Math.hypot(dx, dy, dz); dx /= m; dy /= m; dz /= m;
    x += dx * L / n; y += dy * L / n; z += dz * L / n;
    pts.push([x, y, z, r0 + (r1 - r0) * (j / n)]);
  }
  return pts;
}

/**
 * An old olive, about 6 m high and 7 across (photographs of the Gethsemane trees and the Mount of Olives groves): a
 * gnarled foot from which two or three fluted stems lean apart, split and twisting; limbs, branches and twigs out of
 * them into open clumps of sprays; the leaves on cards (olive_leaf.png), small, narrow, grey-green above and silver
 * beneath. `near`: with the twigs and every spray; otherwise the wood to the branches and half the cards, larger.
 */
export function makeOlive(scene, mats, seed = 3, near = true) {
  const rnd = rng(seed), p = [], idx = [], uv = [], tips = [];
  // The foot: a low burl wider than the stems, fluted deep.
  limb(p, idx, uv, [[0, -0.3, 0, 0.78], [0.02, 0.15, 0, 0.72], [0.04, 0.5, 0.02, 0.58]], 12, rnd, 0.38);
  const stems = [[0.55, 0.35, 0.34], [-0.5, 0.25, 0.3], [0.05, -0.55, 0.27]].slice(0, 2 + (rnd() < 0.6 ? 1 : 0));
  for (const [ax, az, r0] of stems) {
    // Each stem leans out from the foot (the old trunk split, its heart rotted away: the stems stand apart), twisting.
    const o = [ax * 0.32, 0.1, az * 0.32], path = crooked(rnd, o, [ax * 0.55, 1, az * 0.55], 2.4 + rnd() * 0.5, r0, r0 * 0.6, 6, 0.3);
    limb(p, idx, uv, path, near ? 8 : 6, rnd, 0.3);
    // Limbs from the top and from part way up, out and up into the crown.
    const from = [path[6], path[6], path[4]];
    for (let q = 0; q < 3; q++) {
      const [x, y, z, r] = from[q], az0 = Math.atan2(az, ax) + (q - 1) * 1.1 + (rnd() - 0.5) * 0.6;
      const lp = crooked(rnd, [x, y, z], [Math.cos(az0) * 0.9, 0.75, Math.sin(az0) * 0.9], 1.3 + rnd() * 0.6, r * 0.55, r * 0.3, 4, 0.5);
      limb(p, idx, uv, lp, near ? 5 : 4, rnd, 0.15);
      // Branches from the limb's end and middle.
      for (const at of [2, 4]) for (let b = 0; b < 2; b++) {
        const [bx, by, bz, br] = lp[at], ba = az0 + (rnd() - 0.5) * 2.2;
        const bpth = crooked(rnd, [bx, by, bz], [Math.cos(ba), 0.35 + rnd() * 0.6, Math.sin(ba)], 0.8 + rnd() * 0.5, br * 0.7, 0.02, 2, 0.6);
        if (near) limb(p, idx, uv, bpth, 4, rnd, 0.05);
        const end = bpth[2];
        // Twigs and their sprays, drooping a little at the ends as olive shoots do.
        for (let t = 0; t < (near ? 3 : 2); t++) {
          const ta = ba + (rnd() - 0.5) * 2.4, tp = crooked(rnd, end.slice(0, 3), [Math.cos(ta), 0.1 + rnd() * 0.5, Math.sin(ta)], 0.45 + rnd() * 0.3, 0.018, 0.006, 2, 0.6, -0.15);
          // (The twigs themselves are drawn on the cards: as tubes they are thinner than a pixel past a few metres.)
          tips.push([...tp[2].slice(0, 3), Math.cos(ta), 0.2, Math.sin(ta)]);
        }
        tips.push([...bpth[1].slice(0, 3), Math.cos(ba), 0.4, Math.sin(ba)]);
      }
    }
  }
  const trunk = fromArrays(near ? 'olive-trunk' : 'olive-wood', scene, p, idx, uv);
  const bark = mats.oliveBark ?? (mats.oliveBark = new StandardMaterial('olive-bark', scene));
  if (!bark.diffuseTexture) {
    bark.diffuseTexture = new Texture(`${BASE}tex/bark_albedo.jpg`, scene); bark.bumpTexture = new Texture(`${BASE}tex/bark_normal.jpg`, scene);
    bark.diffuseColor = new Color3(0.72, 0.7, 0.64); bark.specularColor = Color3.Black();   // olive bark: grey, fissured
  }
  trunk.material = bark;

  // The sprays: a card at each twig's end and along the branches, its foot at the twig, leaning out and up; normals
  // from the crown's middle, so the crown is lit as one soft mass (silvery on top, darker under and inside).
  const lp = [], li = [], lu = [], ln = [];
  let cx = 0, cy = 0, cz = 0; for (const t of tips) { cx += t[0]; cy += t[1]; cz += t[2]; } cx /= tips.length; cy /= tips.length; cz /= tips.length;
  for (const [x, y, z, dx, dy, dz] of tips) for (let c = 0; c < (near ? 2 : 1); c++) {
    const s = (near ? 0.55 : 0.85) + rnd() * 0.3, d = new Vector3(dx + (rnd() - 0.5) * 0.8, dy + 0.5 + rnd() * 0.4, dz + (rnd() - 0.5) * 0.8).normalize();
    const side = Vector3.Cross(d, new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize();
    const nrm = new Vector3(x - cx, (y - cy) * 1.4 + 0.6, z - cz).normalize(), n0 = lp.length / 3;
    for (const [a, b2] of [[-0.5, -0.1], [0.5, -0.1], [0.5, 0.9], [-0.5, 0.9]]) {
      lp.push(x + side.x * a * s + d.x * b2 * s, y + side.y * a * s + d.y * b2 * s, z + side.z * a * s + d.z * b2 * s);
      ln.push(nrm.x, nrm.y, nrm.z); lu.push(a + 0.5, 1 - (b2 + 0.1));
    }
    li.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  }
  const leaves = new Mesh(near ? 'olive-cards' : 'olive-sprays', scene), vd = new VertexData();
  Object.assign(vd, { positions: lp, indices: li, normals: ln, uvs: lu }); vd.applyToMesh(leaves);
  leaves.material = mats.oliveLeaf ?? (mats.oliveLeaf = leafMat(scene, 'olive-leaf', 'olive_leaf.png'));
  leaves.isPickable = false; leaves.setEnabled(false); leaves.metadata = { soft: true };
  return { trunk, leaves };
}

/** A card material whose cut-out is resolved per sample (leaves.js), two-sided, no highlight. */
function leafMat(scene, name, file) {
  const t = new Texture(`${BASE}tex/${file}`, scene); t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 4;
  const m = new StandardMaterial(name, scene);
  m.diffuseTexture = t; m.specularColor = Color3.Black(); m.backFaceCulling = false; m.alphaCutOff = 0.3;
  m.diffuseColor = new Color3(1.02, 1.04, 1.0);
  return m;
}

/**
 * An olive seen from afar: three crossed cards with the whole tree drawn on them (olive_far.png). Mipmapped, a far
 * grove becomes soft grey-green dots, not dark blobs. Normals up, so every side is lit the same.
 */
export function makeFarOlive(scene, mats) {
  const p = [], idx = [], uv = [], n = [], W = 7.2, H = 7.2;
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3, c = Math.cos(a) * W / 2, s = Math.sin(a) * W / 2, b = p.length / 3;
    p.push(-c, -0.15, -s, c, -0.15, s, c, H - 0.15, s, -c, H - 0.15, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let q = 0; q < 4; q++) n.push(0.15, 0.95, 0.15);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const tree = new Mesh('olive-far', scene), vd = new VertexData();
  Object.assign(vd, { positions: p, indices: idx, uvs: uv, normals: n }); vd.applyToMesh(tree);
  tree.material = mats.oliveFar ?? (mats.oliveFar = leafMat(scene, 'olive-far', 'olive_far.png'));
  tree.isPickable = false; tree.setEnabled(false); tree.metadata = { soft: true };
  return { tree };
}

/** A date palm, about 9 m: a trunk ringed with old leaf bases, a crown of eighteen arching fronds (no fruit: in spring the dates are not yet grown). */
export function makeDatePalm(scene, seed = 5) {
  const rnd = rng(seed), p = [], idx = [], uv = [];
  const H = 9, path = [];
  for (let j = 0; j <= 14; j++) { const t = j / 14; path.push([Math.sin(t * 2) * 0.35, t * H, 0, (j % 2 ? 0.2 : 0.24) * (1.15 - 0.2 * t)]); }
  tube(p, idx, uv, path, 8, rnd, 0.05);
  const trunk = fromArrays('palm-trunk', scene, p, idx, uv);
  const bm = new StandardMaterial('palm-trunk', scene); bm.diffuseTexture = new Texture(`${BASE}tex/bark_albedo.jpg`, scene); bm.diffuseColor = new Color3(0.9, 0.78, 0.6); bm.specularColor = Color3.Black();
  trunk.material = bm;
  // The fronds: a midrib curving out and down, the leaflets in pairs set in a V (they stand up from the rib). Drawn as
  // two cards a frond, one each side of the rib, the leaflets painted on them (a mipmapped picture, its cut-out per
  // sample): as single quads they were thinner than a pixel past a few metres and sparkled.
  const tex = new DynamicTexture('frond', { width: 512, height: 256 }, scene, true), g = tex.getContext(), r2 = rng(seed + 9);
  g.clearRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(84,104,62,1)'; g.fillRect(0, 0, 512, 6);                          // the rib's edge
  for (let k = 0; k < 64; k++) {
    const u = 30 + k * 7.2 + r2() * 3, L = 256 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, (u - 20) / 470)) ** 0.6), c = 0.85 + r2() * 0.3;
    g.strokeStyle = `rgba(${Math.round(88 * c)},${Math.round(112 * c)},${Math.round(64 * c)},1)`; g.lineWidth = 3.5 + r2() * 1.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(u, 3); g.quadraticCurveTo(u + 16, L * 0.5, u + 30 + r2() * 8, Math.min(250, L)); g.stroke();
  }
  tex.hasAlpha = true; tex.update(true); tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE; tex.anisotropicFilteringLevel = 4;
  const fp = [], fi = [], fu = [], fn = [];
  const top = [Math.sin(2) * 0.35, H, 0];
  for (let f = 0; f < 18; f++) {
    const az = f * 2.4 + rnd() * 0.3, rise = f < 6 ? 0.9 : f < 14 ? 0.35 : -0.25, L = 3.6 + rnd() * 0.8;
    const dir = [Math.cos(az), Math.sin(az)];
    const at = (t) => { const out = t * L; return [top[0] + dir[0] * out * 0.95, top[1] + Math.sin(rise) * out - 0.55 * t * t * L * 0.5, top[2] + dir[1] * out * 0.95]; };
    const side = [-dir[1], dir[0]], N = 6;
    for (const sd of [-1, 1]) {
      const k0 = fp.length / 3;
      for (let i = 0; i <= N; i++) {
        const t = 0.1 + (0.9 * i) / N, [x, y, z] = at(t), len = 0.8 * (1 - 0.55 * Math.abs(t - 0.45));
        // Rib, then the leaflets' tips: out to the side, a little forward, and up (the V).
        fp.push(x, y, z, x + side[0] * sd * len * 0.85 + dir[0] * len * 0.3, y + len * 0.35, z + side[1] * sd * len * 0.85 + dir[1] * len * 0.3);
        fu.push(i / N, 0, i / N, 1); fn.push(0, 1, 0, 0, 1, 0);
      }
      for (let i = 0; i < N; i++) { const q = k0 + i * 2; fi.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  }
  const crown = new Mesh('palm-crown', scene), vd = new VertexData();
  Object.assign(vd, { positions: fp, indices: fi, uvs: fu, normals: fn }); vd.applyToMesh(crown);
  const cm = new StandardMaterial('palm-crown', scene);
  cm.diffuseTexture = tex; cm.specularColor = Color3.Black(); cm.backFaceCulling = false; cm.alphaCutOff = 0.3;
  crown.material = cm; crown.isPickable = false; crown.setEnabled(false); crown.metadata = { soft: true };
  return { trunk, crown };
}

/**
 * Limestone breaking through the soil and loose stones: two photo-scanned rocks (Poly Haven boulder_01 and rock_09, CC0;
 * assets-src/jerusalem/rocks.py), each 1 m across with its foot at 0, in the hills' grey-white limestone. Resolves to
 * { A, B }: meshes ready to instance or clone (A a rounded outcrop 0.56 m high, B a flat slab 0.23 m high).
 */
let rocks;
export function loadRocks(scene) {
  return rocks ??= SceneLoader.ImportMeshAsync('', `${BASE}models/`, 'rocks.glb', scene).then((res) => {
    const out = {};
    for (const [key, name] of [['A', 'rockA'], ['B', 'rockB']]) {
      const m = res.meshes.find((q) => q.name === name);
      m.setParent(null); m.bakeCurrentTransformIntoVertices(); m.refreshBoundingInfo();
      const mat = new StandardMaterial(name, scene);
      mat.diffuseTexture = new Texture(`${BASE}tex/${name}_albedo.jpg`, scene, false, false);
      mat.bumpTexture = new Texture(`${BASE}tex/${name}_normal.jpg`, scene, false, false); mat.bumpTexture.level = 0.8;
      for (const t of [mat.diffuseTexture, mat.bumpTexture]) t.anisotropicFilteringLevel = 4;
      mat.specularColor = new Color3(0.04, 0.04, 0.04); mat.specularPower = 12;
      m.material = mat; m.isPickable = false; m.setEnabled(false);
      out[key] = m;
    }
    res.meshes.find((q) => q.name === '__root__')?.dispose();
    return out;
  });
}

/** Tufts of spring grass with flowers: two crossed cards on a texture drawn here (blades, anemones, daisies). */
export function makeTuft(scene) {
  const t = new DynamicTexture('tuft', { width: 256, height: 128 }, scene, true);
  const g = t.getContext(), r = rng(21);
  g.clearRect(0, 0, 256, 128);
  for (let k = 0; k < 120; k++) {
    const x = 10 + r() * 236, h = 40 + r() * 80, lean = (r() - 0.5) * 30, c = 70 + r() * 50;
    g.strokeStyle = `rgba(${c + 20},${c + 50},${c - 20},1)`; g.lineWidth = 2 + r() * 2;
    g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); g.stroke();
  }
  // Red anemones, yellow crown daisies, white chamomile: a few heads per tuft.
  for (const [colr, n, rad] of [['#c8202a', 4, 6], ['#e8c020', 5, 5], ['#f4f0e4', 6, 4], ['#8a4ab0', 2, 4]]) {
    for (let k = 0; k < n; k++) { const x = 20 + r() * 216, y = 20 + r() * 50; g.fillStyle = colr; g.beginPath(); g.arc(x, y, rad, 0, 6.3); g.fill(); g.fillStyle = '#3a2a10'; g.beginPath(); g.arc(x, y, rad * 0.3, 0, 6.3); g.fill(); }
  }
  t.hasAlpha = true; t.update(true); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const p = [], idx = [], uv = [], n = [];
  for (const a of [0, Math.PI / 2]) {
    const c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, k = p.length / 3;
    p.push(-c, 0, -s, c, 0, s, c, 0.45, s, -c, 0.45, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const m = new Mesh('tuft', scene), vd = new VertexData(); Object.assign(vd, { positions: p, indices: idx, uvs: uv, normals: n }); vd.applyToMesh(m);
  const mat = new StandardMaterial('tuft', scene); mat.diffuseTexture = t; mat.specularColor = Color3.Black(); mat.backFaceCulling = false; mat.alphaCutOff = 0.3;
  m.material = mat; m.isPickable = false; m.setEnabled(false); m.metadata = { soft: true };
  return m;
}

/**
 * Dry-stone terrace walls along the contours of the ground round `centre` (radius `R`), every `step` metres of
 * height, with gaps; `skip(x, z)` keeps them off roads and buildings. Drawn into the builder as rubble boxes.
 */
export function terraces(b, ground, centre, R, { step = 2.6, cell = 5, skip = () => false, seed = 31 } = {}) {
  const rnd = rng(seed), [cx, cz] = centre, n = Math.ceil((2 * R) / cell), H = [];
  for (let j = 0; j <= n; j++) { const row = []; for (let i = 0; i <= n; i++) row.push(ground(cx - R + i * cell, cz - R + j * cell)); H.push(row); }
  let walls = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x0 = cx - R + i * cell, z0 = cz - R + j * cell, h = [H[j][i], H[j][i + 1], H[j + 1][i + 1], H[j + 1][i]];
    const lo = Math.min(...h), hi = Math.max(...h);
    if (hi - lo < 0.4) continue;                                // flat: no terrace needed
    const lvl = Math.ceil(lo / step) * step;
    if (lvl > hi) continue;
    // Where the contour crosses the cell's edges.
    const E = [[0, 1, [x0, z0], [x0 + cell, z0]], [1, 2, [x0 + cell, z0], [x0 + cell, z0 + cell]], [2, 3, [x0 + cell, z0 + cell], [x0, z0 + cell]], [3, 0, [x0, z0 + cell], [x0, z0]]];
    const pts = [];
    for (const [a, c, pa, pc] of E) if ((h[a] - lvl) * (h[c] - lvl) < 0) { const t = (lvl - h[a]) / (h[c] - h[a]); pts.push([pa[0] + (pc[0] - pa[0]) * t, pa[1] + (pc[1] - pa[1]) * t]); }
    if (pts.length !== 2) continue;
    const [[ax, az], [bx, bz]] = pts, mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az);
    // Fewer toward the edge of the farmed ground, so it ends raggedly and not in a circle.
    const edge = Math.hypot(mx - cx, mz - cz) / R;
    if (L < 0.5 || edge > 1 || skip(mx, mz) || rnd() < 0.12 + Math.max(0, edge - 0.55) * 1.8) continue;
    const hgt = 0.6 + rnd() * 0.4;
    // Field stones gathered off the slope itself: grey with the red soil in their joints, darker than the fresh-cut
    // ashlar of the city, so from across the valley they are lines of shade on the hill, not white lines.
    const k = 0.74 + rnd() * 0.12;
    b.box('rubble', mx, lvl + hgt / 2 - 0.45, mz, L + 0.3, hgt, 0.6, Math.atan2(-(bz - az), bx - ax), { tile: 2, col: [k * 1.02, k * 0.95, k * 0.86, 1] });
    walls++;
  }
  return walls;
}

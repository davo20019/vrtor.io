// The living hillside close up: old olive trees, date palms, limestone breaking through, spring grass with its
// flowers, and the dry-stone terraces the slopes were farmed on. All of it is instanced: one mesh per kind.
// The look is taken from photographs of the Mount of Olives and of Gethsemane's grove in March and April: olives
// with thick, twisted, often split and hollow trunks and a dense grey-green crown, silver underneath; grass short and
// patchy on thin terra rossa; red anemones, yellow crown daisies and white chamomile in it.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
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

/** An old olive, about 6 m: two or three twisted stems from one split base, a dense crown in lumps, leaf cards over it. */
export function makeOlive(scene, mats, seed = 3) {
  const rnd = rng(seed);
  // The trunk: stems that lean apart and twist, thick at the foot (old trees reach 1.5 to 2 m across).
  const p = [], idx = [], uv = [];
  const stems = [[0.55, 0.25, 0.32], [-0.4, 0.35, 0.28], [0.05, -0.5, 0.26]];
  for (const [ax, az, r0] of stems) {
    const path = [];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5, bend = Math.sin(t * 2.4 + ax * 3) * 0.25;
      path.push([ax * (0.25 + t * 1.25) + bend, t * 2.6, az * (0.25 + t * 1.25) - bend * 0.6, r0 * (1.25 - 0.75 * t) + (j === 0 ? 0.18 : 0)]);
    }
    tube(p, idx, uv, path, 7, rnd);
    // Two limbs out of each stem into the crown.
    for (const s of [-1, 1]) {
      const [x, y, z] = path[4], d = [ax * 1.2 + s * az * 0.8, az * 1.2 - s * ax * 0.8];
      tube(p, idx, uv, [[x, y, z, 0.12], [x + d[0] * 0.6, y + 0.8, z + d[1] * 0.6, 0.08], [x + d[0], y + 1.5, z + d[1], 0.04]], 4, rnd, 0.1);
    }
  }
  const trunk = fromArrays('olive-trunk', scene, p, idx, uv);
  const bark = new StandardMaterial('olive-bark', scene);
  bark.diffuseTexture = new Texture(`${BASE}tex/bark_albedo.jpg`, scene); bark.diffuseColor = new Color3(0.78, 0.76, 0.7); bark.specularColor = Color3.Black();
  trunk.material = bark;

  // The crown: lumps of foliage, darker under, silvery on top where the light catches the leaves' undersides.
  const cp = [], ci = [], cu = [], cc = [];
  // Open and uneven, in clumps at the limbs' ends with gaps between, as old olives are when pruned (photographs of
  // the Gethsemane trees).
  const lumps = [[0.5, 4.0, 0.3, 1.5], [-1.5, 3.6, 1.0, 1.25], [1.7, 3.6, -1.0, 1.3], [-0.6, 4.6, -1.3, 1.1], [1.2, 3.3, 1.7, 1.0], [-1.8, 3.2, -0.7, 0.95], [0.1, 4.9, 0.9, 0.9]];
  for (const [x, y, z, r] of lumps) {
    const s = MeshBuilder.CreateIcoSphere('l', { radius: r * 0.9, subdivisions: 1, flat: false }, scene);
    const pos = s.getVerticesData('position'), ind = s.getIndices(), k0 = cp.length / 3;
    for (let i = 0; i < pos.length; i += 3) {
      const nx = pos[i] / r / 0.9, ny = pos[i + 1] / r / 0.9, nz = pos[i + 2] / r / 0.9, bump = 1 + 0.2 * Math.sin(nx * 5 + seed + x) * Math.sin(nz * 4.3 + ny * 3) + 0.14 * Math.sin(ny * 11 + nx * 9 + z) * Math.sin(nz * 8 - nx * 5);
      cp.push(x + pos[i] * bump, y + pos[i + 1] * bump * 0.72, z + pos[i + 2] * bump); cu.push(0, 0);
      const lit = 0.45 + 0.55 * Math.max(0, ny) * (0.8 + 0.2 * (bump - 0.8));
      cc.push(0.4 * lit + 0.08, 0.44 * lit + 0.09, 0.34 * lit + 0.07, 1);
    }
    for (const i of ind) ci.push(k0 + i);
    s.dispose();
  }
  const crown = fromArrays('olive-crown', scene, cp, ci, cu, cc);
  const cm = new StandardMaterial('olive-crown', scene);
  cm.diffuseColor = new Color3(1.0, 1.04, 0.98); cm.specularColor = Color3.Black();
  crown.material = cm;

  // Leaf cards over the crown's surface, so its edge is leaves against the sky and not a smooth hull.
  const lp = [], li = [], lu = [], ln = [];
  for (let k = 0; k < 85; k++) {
    const [x, y, z, r] = lumps[k % lumps.length], a = rnd() * 6.28, e = rnd() * 1.2 - 0.2;
    const cx = x + Math.cos(a) * Math.cos(e) * r * 1.0, cy = y + Math.sin(e) * r * 0.72, cz = z + Math.sin(a) * Math.cos(e) * r * 1.0, s = 0.55 + rnd() * 0.4;
    const b = rnd() * Math.PI, c = Math.cos(b), sn = Math.sin(b), n = lp.length / 3;
    for (const [qx, qy] of [[-1, -0.7], [1, -0.7], [1, 0.7], [-1, 0.7]]) { lp.push(cx + qx * c * s, cy + qy * s, cz + qx * sn * s); ln.push(Math.cos(a) * 0.5, 0.7, Math.sin(a) * 0.5); lu.push((qx + 1) / 2, (qy + 0.7) / 1.4); }
    li.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const leaves = new Mesh('olive-cards', scene), vd = new VertexData();
  Object.assign(vd, { positions: lp, indices: li, normals: ln, uvs: lu }); vd.applyToMesh(leaves);
  const t = new Texture(`${BASE}tex/leaf_albedo.png`, scene); t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const lm = new StandardMaterial('olive-cards', scene);
  lm.diffuseTexture = t; lm.diffuseColor = new Color3(0.78, 0.84, 0.76); lm.specularColor = Color3.Black(); lm.backFaceCulling = false; lm.alphaCutOff = 0.3;
  leaves.material = lm; leaves.isPickable = false; leaves.setEnabled(false);
  softLeaves(leaves);
  return { trunk, crown, leaves };
}

/** An olive seen from afar: a short stem and one lumpy crown with the same light and dark. */
export function makeFarOlive(scene, seed = 7) {
  const rnd = rng(seed), p = [], idx = [], uv = [];
  tube(p, idx, uv, [[0, 0, 0, 0.45], [0.1, 1.4, 0, 0.3], [0.15, 2.8, 0.1, 0.2]], 5, rnd);
  const stem = fromArrays('olive-stem', scene, p, idx, uv);
  const bark = new StandardMaterial('olive-stem', scene); bark.diffuseColor = Color3.FromHexString('#5a5246'); bark.specularColor = Color3.Black();
  stem.material = bark;
  const s = MeshBuilder.CreateIcoSphere('l', { radius: 2.6, subdivisions: 1, flat: false }, scene);
  const pos = s.getVerticesData('position'), ind = s.getIndices(), cp = [], cc = [], cu = [];
  for (let i = 0; i < pos.length; i += 3) {
    const nx = pos[i] / 2.6, ny = pos[i + 1] / 2.6, nz = pos[i + 2] / 2.6, bump = 1 + 0.16 * Math.sin(nx * 4 + seed) * Math.sin(nz * 3.7 + ny * 2);
    cp.push(pos[i] * bump * 1.1, 3.8 + pos[i + 1] * bump * 0.68, pos[i + 2] * bump); cu.push(0, 0);
    const lit = 0.5 + 0.5 * Math.max(0, ny); cc.push(0.42 * lit + 0.08, 0.47 * lit + 0.08, 0.35 * lit + 0.06, 1);
  }
  s.dispose();
  const crown = fromArrays('olive-lump', scene, cp, [...ind], cu, cc);
  const cm = new StandardMaterial('olive-lump', scene); cm.specularColor = Color3.Black();
  crown.material = cm;
  // Both in one mesh for the far groves (one draw a block): the stem's colour as vertex colour.
  const sc = []; for (let i = 0; i < p.length / 3; i++) sc.push(0.353, 0.322, 0.275, 1);
  const k0 = p.length / 3, tree = fromArrays('olive-far', scene, [...p, ...cp], [...idx, ...ind.map((i) => i + k0)], [...uv, ...cu], [...sc, ...cc]);
  tree.material = cm;
  return { stem, crown, tree };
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
  // The fronds: a midrib curving out and down, leaflets in pairs set in a V (they stand up from the rib), two-sided.
  const fp = [], fi = [], fu = [], fc = [];
  const top = [Math.sin(2) * 0.35, H, 0];
  for (let f = 0; f < 18; f++) {
    const az = f * 2.4 + rnd() * 0.3, rise = f < 6 ? 0.9 : f < 14 ? 0.35 : -0.25, L = 3.6 + rnd() * 0.8, dead = f > 18;
    const dir = [Math.cos(az), Math.sin(az)];
    const at = (t) => { const out = t * L; return [top[0] + dir[0] * out * 0.95, top[1] + Math.sin(rise) * out - 0.55 * t * t * L * 0.5, top[2] + dir[1] * out * 0.95]; };
    const side = [-dir[1], dir[0]];
    const colr = dead ? [0.62, 0.52, 0.36] : [0.36 + rnd() * 0.05, 0.46, 0.27];
    const quad = (a, b, c, d) => { const k = fp.length / 3; fp.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) { fc.push(...colr, 1); fu.push(0, 0); } fi.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2); };
    for (let i = 0; i < 6; i++) { const a = at(i / 6), c = at((i + 1) / 6), w = 0.03; quad([a[0] + side[0] * w, a[1], a[2] + side[1] * w], [a[0] - side[0] * w, a[1], a[2] - side[1] * w], [c[0] - side[0] * w, c[1], c[2] - side[1] * w], [c[0] + side[0] * w, c[1], c[2] + side[1] * w]); }
    for (let i = 0; i < 10; i++) {
      const t = 0.18 + (0.8 * i) / 10, [x, y, z] = at(t), len = 0.75 * (1 - 0.6 * Math.abs(t - 0.45)), w = 0.05;
      for (const s of [-1, 1]) {
        const ex = x + side[0] * s * len * 0.85 + dir[0] * len * 0.3, ey = y + len * 0.35, ez = z + side[1] * s * len * 0.85 + dir[1] * len * 0.3;
        quad([x, y - w, z], [x, y + w, z], [ex, ey + w * 0.4, ez], [ex, ey - w * 0.4, ez]);
      }
    }
  }
  const crown = fromArrays('palm-crown', scene, fp, fi, fu, fc);
  const cm = new StandardMaterial('palm-crown', scene); cm.specularColor = Color3.Black(); cm.backFaceCulling = false; cm.twoSidedLighting = true;
  crown.material = cm;
  return { trunk, crown };
}

/** Limestone breaking through the soil: flattened, rough lumps, grey-white and lichened. */
export function makeRock(scene, mats, seed = 11) {
  const rnd = rng(seed), s = MeshBuilder.CreateIcoSphere('r', { radius: 1, subdivisions: 1 }, scene);
  const pos = s.getVerticesData('position'), cp = [], cu = [];
  for (let i = 0; i < pos.length; i += 3) { const b = 0.75 + 0.45 * rnd(); cp.push(pos[i] * b * 1.3, Math.max(-0.2, pos[i + 1] * b * 0.5), pos[i + 2] * b); cu.push(pos[i] * 0.5 + 0.5, pos[i + 2] * 0.5 + 0.5); }
  const m = fromArrays('rock', scene, cp, [...s.getIndices()], cu); s.dispose();
  m.material = mats.rock;
  return m;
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
  m.material = mat; m.isPickable = false; m.setEnabled(false);
  softLeaves(m);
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
    if (L < 0.5 || Math.hypot(mx - cx, mz - cz) > R || skip(mx, mz) || rnd() < 0.12) continue;
    const hgt = 0.6 + rnd() * 0.4;
    b.box('rubble', mx, lvl + hgt / 2 - 0.45, mz, L + 0.3, hgt, 0.6, Math.atan2(-(bz - az), bx - ax), { tile: 2, col: [0.95 + rnd() * 0.1, 0.92 + rnd() * 0.1, 0.86, 1] });
    walls++;
  }
  return walls;
}

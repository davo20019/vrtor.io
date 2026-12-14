// The Mount of Olives: the road over it from Bethphage, its olive groves, and Gethsemane at its foot with an oil
// press (Corbo found late Second Temple oil-making in the Grotto of Gethsemane). Olive trees are drawn two ways: the
// grove at Gethsemane close up with leaves, the rest of the hillside as plain shapes seen from afar.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { OLIVES_ROAD, PLACES, PLATFORM } from './site.js';
import { prism, rect, inside, inset, ccw } from './shapes.js';
import { seeded } from './builder.js';
import { softLeaves } from './leaves.js';

const BASE = import.meta.env.BASE_URL;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const segDist = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2))); return len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t])); };
const lineDist = (p, pts) => { let d = Infinity; for (let k = 0; k + 1 < pts.length; k++) d = Math.min(d, segDist(p, pts[k], pts[k + 1])); return d; };

/** Gethsemane: the grove at the foot of the Mount of Olives, by the Church of All Nations today. */
export const GETHSEMANE = { grove: PLACES.allNations, press: PLACES.grotto };

export function buildOlives(b, scene, mats, grid, ground, { shadows, city, keepOut = [], clear = [], extra = [] }) {
  const cleared = (x, z) => clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);
  // ---------------------------------------------------------------- the road
  const road = OLIVES_ROAD;
  for (let k = 0; k + 1 < road.length; k++) {
    const [ax, az] = road[k], [bx, bz] = road[k + 1], L = len([bx - ax, bz - az]), n = Math.ceil(L / 4);
    for (let s = 0; s < n; s++) {
      const t0 = s / n, t1 = (s + 1) / n, p = [ax + (bx - ax) * t0, az + (bz - az) * t0], q = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      const nx = (-(bz - az) / L) * 2.2, nz = ((bx - ax) / L) * 2.2;
      const P = [[p[0] - nx, p[1] - nz], [q[0] - nx, q[1] - nz], [q[0] + nx, q[1] + nz], [p[0] + nx, p[1] + nz]];
      b.raw('soil', P.map(([x, z]) => [x, ground(x, z) + 0.06, z]), [0, 2, 1, 0, 3, 2], { uv: P.map(([x, z]) => [x / 3, z / 3]) });
    }
  }

  // ---------------------------------------------------------------- olive trees
  const rnd = seeded(12);
  const far = [], near = [];
  const [gx, gz] = GETHSEMANE.grove;
  const platform = inset(ccw([PLATFORM.sw, PLATFORM.se, PLATFORM.ne, PLATFORM.nw]), -30);
  for (let k = 0; k < 9000 && far.length < 1800; k++) {
    const x = -900 + rnd() * 2700, z = -1100 + rnd() * 1700;
    if (inside(x, z, city) || inside(x, z, platform)) continue;
    if (lineDist([x, z], road) < 5) continue;
    if (keepOut.some((f) => f(x, z))) continue;
    const g = ground(x, z);
    // Groves on the Mount of Olives and on the slopes round the city; fewer on the bare tops and the Kidron's bed.
    const olives = x > 250 ? 0.75 : 0.25;
    if (rnd() > olives) continue;
    if (Math.hypot(x - gx, z - gz) < 45) continue;
    far.push([x, g, z, 0.7 + rnd() * 0.6, rnd() * 6.28]);
  }
  // The grove itself: old trees on low terraces (the eight there now are about 900 years old, from one parent;
  // Bernabei 2015), est. 40 trees.
  for (let k = 0; near.length < 46 && k < 600; k++) {
    const a = rnd() * 6.28, r = 6 + Math.sqrt(rnd()) * 40, x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r;
    if (near.some(([px, , pz]) => Math.hypot(px - x, pz - z) < 7.5)) continue;
    if (keepOut.some((f) => f(x, z)) || cleared(x, z)) continue;
    near.push([x, ground(x, z), z, 0.9 + rnd() * 0.5, rnd() * 6.28]);
    grid.blockDisc(x, z, 0.6, 8);
  }
  for (const [x, z] of extra) { near.push([x, ground(x, z), z, 0.8 + rnd() * 0.3, rnd() * 6.28]); grid.blockDisc(x, z, 0.6, 8); }
  const trunks = makeTrunk(scene, mats), crowns = makeCrown(scene), leaves = makeLeafy(scene);
  const place = (mesh, list, crown = false) => {
    const M = new Float32Array(list.length * 16), C = new Float32Array(list.length * 4);
    list.forEach(([x, y, z, s, yaw], i) => {
      Matrix.Compose(new Vector3(s, s * (crown ? 0.9 : 1), s), Quaternion.RotationAxis(Vector3.Up(), yaw), new Vector3(x, y - 0.1, z)).copyToArray(M, i * 16);
      const t = 0.85 + ((i * 7919) % 100) / 400; C.set([t * 0.95, t, t * 0.9, 1], i * 4);
    });
    const m = mesh.clone(`${mesh.name}-${list.length}`); m.makeGeometryUnique();   // thin-instance buffers live on the geometry
    m.thinInstanceSetBuffer('matrix', M, 16, true);
    m.thinInstanceSetBuffer('color', C, 4, true);
    m.thinInstanceRefreshBoundingInfo(false);
    m.isPickable = false; m.freezeWorldMatrix(); m.setEnabled(true);
    shadows?.push(m);
    return m;
  };
  // The far groves in 1 km blocks, so the blocks behind the visitor are not drawn; a plain stem and one lump each.
  const stem = makeStem(scene, trunks.material), lump = makeLump(scene, crowns.material), blocks = new Map();
  for (const t of far) { const key = `${Math.floor(t[0] / 1000)},${Math.floor(t[2] / 1000)}`; (blocks.get(key) ?? blocks.set(key, []).get(key)).push(t); }
  for (const list of blocks.values()) { place(stem, list); place(lump, list, true); }
  stem.setEnabled(false); lump.setEnabled(false);
  place(trunks, near); place(leaves, near, true);
  for (const m of [trunks, crowns, leaves]) m.setEnabled(false);

  // ---------------------------------------------------------------- Gethsemane's terraces and the oil press
  // Low dry-stone terrace walls across the slope (est.), and by the cave a beam press of the period: a crushing
  // basin with its upright stone wheel, and a beam weighted with stones over the pressing bed (as at Qatzrin and
  // Maresha; the press itself was in the cave's east recess).
  for (let k = -2; k <= 2; k++) {
    const z0 = gz + k * 14, pts = [];
    for (let s = -45; s <= 45; s += 5) pts.push([gx + s * 0.25 + k * 3, z0 + s]);
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[s + 1], m = [(ax + bx) / 2, (az + bz) / 2], g = ground(...m);
      if (near.some(([x, , z]) => Math.hypot(x - m[0], z - m[1]) < 2)) continue;
      b.box('rubble', m[0], g + 0.25, m[1], 0.8, 0.9, 5.1, Math.atan2(-(bz - az), bx - ax) + Math.PI / 2, { tile: 2 });
    }
  }
  const [px, pz] = GETHSEMANE.press, pg = ground(px, pz);
  // The cave's mouth in the hillside.
  prism(b, 'rock', rect(px + 9, pz, 14, 22, 0), pg - 2, pg + 6, { tile: 4 });
  b.box('dark', px + 1.97, pg + 1.4, pz, 0.04, 2.8, 4.0, Math.PI / 2, { top: false });
  grid.block([rect(px + 9, pz, 14, 22, 0)]);
  b.cylinder('rock', px - 4, pg, pz - 3, 1.5, 1.5, 0.8, { seg: 20, top: true });          // the crushing basin
  b.cylinder('rock', px - 4, pg + 0.8, pz - 3, 0.5, 0.5, 0.25, { seg: 16, top: true });   // its central post
  b.box('rock', px - 4.6, pg + 1.35, pz - 3, 1.1, 1.1, 0.35, 0, { tile: 1 });              // the upright crushing stone
  b.box('rock', px - 4, pg + 0.25, pz + 3, 2.2, 0.5, 2.2, 0, { tile: 1 });                 // pressing bed
  b.box('wood', px - 4, pg + 1.4, pz + 1.0, 0.3, 0.3, 9, 0.05, { tile: 1 });                // the beam
  for (const s of [-1, 1]) b.box('rock', px - 4 + s * 0.25, pg + 0.5, pz - 3.4, 0.4, 1.0, 0.4, 0, { tile: 1 });
  for (const w of [0, 1, 2]) b.cylinder('rock', px - 4.2, pg + w * 0.35, pz - 3.8 - w * 0.02, 0.35, 0.35, 0.33, { seg: 12, top: true });
  for (const [x, z, r] of [[px - 4, pz - 3, 1.7], [px - 4, pz + 3, 1.4]]) grid.blockDisc(x, z, r);
  return { near, far };
}

/** A gnarled olive trunk: 1 unit is a tree of about 6 m (est., an old tree), bending as it rises. */
function makeTrunk(scene, mats) {
  const p = [], uv = [], idx = [], seg = 7, rings = [[0, 0.55, 0, 0], [0.9, 0.42, 0.15, 0.05], [1.8, 0.33, 0.1, -0.2], [2.5, 0.24, -0.15, -0.1]];
  rings.forEach(([y, r, ox, oz], j) => { for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, w = r * (1 + 0.18 * Math.sin(a * 3 + j)); p.push(ox + Math.sin(a) * w, y, oz + Math.cos(a) * w); uv.push(k / seg, y / 1.5); } });
  for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < seg; k++) { const a = j * (seg + 1) + k, c = a + seg + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  // Three limbs up into the crown.
  const limb = (dx, dz) => { const k0 = p.length / 3; for (const [y, r, f] of [[2.3, 0.16, 0], [3.6, 0.08, 1]]) for (let k = 0; k <= 4; k++) { const a = (k / 4) * Math.PI * 2; p.push(-0.1 + dx * f + Math.sin(a) * r, y, -0.1 + dz * f + Math.cos(a) * r); uv.push(k / 4, y); } for (let k = 0; k < 4; k++) idx.push(k0 + k, k0 + 5 + k, k0 + k + 1, k0 + k + 1, k0 + 5 + k, k0 + 6 + k); };
  limb(1.2, 0.3); limb(-0.9, 0.8); limb(0.1, -1.1);
  const m = new Mesh('olive-trunk', scene), vd = new VertexData(), n = [];
  VertexData.ComputeNormals(p, idx, n);
  Object.assign(vd, { positions: p, indices: idx, normals: n, uvs: uv }); vd.applyToMesh(m);
  const mat = new StandardMaterial('bark', scene);
  mat.diffuseTexture = new Texture(`${BASE}tex/bark_albedo.jpg`, scene); mat.specularColor = Color3.Black();
  m.material = mat; m.isPickable = false;
  return m;
}

/** A trunk seen from afar: five sides, no caps. */
function makeStem(scene, mat) {
  const m = MeshBuilder.CreateCylinder('olive-stem', { height: 2.6, diameterTop: 0.4, diameterBottom: 0.9, tessellation: 5, cap: Mesh.NO_CAP }, scene);
  m.position.y = 1.3; m.bakeCurrentTransformIntoVertices(); m.material = mat; m.isPickable = false;
  return m;
}

/** A crown seen from afar: one flattened lump. */
function makeLump(scene, mat) {
  const m = MeshBuilder.CreateIcoSphere('olive-lump', { radius: 2.7, subdivisions: 1 }, scene);
  m.scaling.set(1.1, 0.7, 1.0); m.position.set(0, 3.8, 0); m.bakeCurrentTransformIntoVertices(); m.material = mat; m.isPickable = false;
  return m;
}

/** A crown seen from afar: a few lumps, silvery green (olive leaves are grey-green above, silver below). */
function makeCrown(scene) {
  const parts = [];
  for (const [x, y, z, r] of [[0.2, 3.9, 0.1, 2.4], [-1.2, 3.5, 0.7, 1.8], [1.1, 3.7, -0.8, 1.8]]) {
    const s = MeshBuilder.CreateIcoSphere('c', { radius: r, subdivisions: 1, flat: false }, scene);
    s.scaling.y = 0.72; s.position.set(x, y, z); s.bakeCurrentTransformIntoVertices();
    parts.push(s);
  }
  const m = Mesh.MergeMeshes(parts, true, true);
  m.name = 'olive-crown';
  const mat = new StandardMaterial('olive-crown', scene);
  mat.diffuseColor = Color3.FromHexString('#68704e'); mat.specularColor = Color3.Black();
  m.material = mat; m.isPickable = false;
  return m;
}

/** A crown close up: crossed leaf cards round the same lumps, cut out softly (leaves.js). */
function makeLeafy(scene) {
  const vd = new VertexData(); Object.assign(vd, { positions: [], normals: [], uvs: [], indices: [] });
  let seed = 4; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 26; k++) {
    const cx = (r() - 0.5) * 4.2, cy = 3.0 + r() * 2.3, cz = (r() - 0.5) * 4.2, s = 0.9 + r() * 0.6;
    for (let q = 0; q < 2; q++) {
      const a = r() * Math.PI + q * Math.PI / 2, c = Math.cos(a), sn = Math.sin(a), n = vd.positions.length / 3;
      for (const [x, y] of [[-1, -0.7], [1, -0.7], [1, 0.7], [-1, 0.7]]) { vd.positions.push(cx + x * c * s, cy + y * s, cz + x * sn * s); vd.normals.push((cx) * 0.3, 0.8, (cz) * 0.3); vd.uvs.push((x + 1) / 2, (y + 0.7) / 1.4); }
      vd.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const m = new Mesh('olive-leaves', scene); vd.applyToMesh(m);
  const t = new Texture(`${BASE}tex/leaf_albedo.png`, scene); t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const mat = new StandardMaterial('olive-leaves', scene);
  mat.diffuseTexture = t; mat.diffuseColor = new Color3(0.82, 0.92, 0.8); mat.specularColor = Color3.Black(); mat.backFaceCulling = false; mat.alphaCutOff = 0.3;
  mat.useAlphaFromDiffuseTexture = false;
  m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
  softLeaves(m);
  return m;
}

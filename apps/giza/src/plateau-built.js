// The plateau about 2560 BC, when Khufu's pyramid was new: his queens' pyramids, the streets of mastabas, the temple
// and its causeway, and a harbour in the green valley. After Mark Lehner's reconstruction (AERA; refs/plateau.md):
// the temple, the causeway's line and the valley temple's place come from what has been dug; the harbour's outline, the
// canal's line and every height in the valley are conjecture.
import { Color3, DynamicTexture, MeshBuilder, PBRMaterial, Vector3 } from '@babylonjs/core';
import { Geo, hash, noise2 } from './geom.js';
import { groundMaterial, groundMesh, heightOf } from './plateau-ground.js';

export const PLAIN = -42; // the flood plain: today's ground, though the old one lay some 4 m under it
export const WATER = -43.4;
// The basin in front of the valley temple, the canal out of it, and the branch of the Nile that fed it (Sheisha and
// others, PNAS 2022, found it close under Giza).
const BASIN = { x0: 905, x1: 1270, z0: -40, z1: 360 };
const CANAL = { x0: 1270, x1: 1760, z0: 130, z1: 200 };
const RIVER = { x0: 1760, x1: 1990, z0: -2150, z1: 1950 };
const VALLEY_TEMPLE = [872, 185];
/** Where a ship can lie: alongside the quay before the valley temple, its bow to the north. */
export const MOORING = { position: new Vector3(BASIN.x0 + 8, WATER, 130), heading: 0 };

const isValley = (y) => y < -35;

/** The valley's fields and the bare sand, drawn from above: `size` pixels over `extent` m. */
function picture(scene, name, size, { cx, cz, extent }, height) {
  const t = new DynamicTexture(name, size, scene, true);
  const c = t.getContext();
  const img = c.createImageData(size, size);
  const sand = [204, 180, 142], greens = [[88, 96, 54], [104, 106, 60], [126, 116, 76], [98, 102, 54], [140, 124, 86]];
  for (let j = 0; j < size; j++) {
    const z = cz + (0.5 - (j + 0.5) / size) * extent;
    for (let i = 0; i < size; i++) {
      const x = cx + ((i + 0.5) / size - 0.5) * extent;
      const y = height(x, z) ?? -40;
      const n = 0.9 + 0.2 * noise2(x, z, 90, 3) + 0.08 * (hash(i, j, 4) - 0.5);
      // Fields in long strips, edge on to the canals.
      const f = greens[Math.floor(hash(Math.floor((x + 12 * noise2(x, z, 200, 5)) / 70), Math.floor(z / 190), 6) * greens.length)];
      const edge = (((x + 12 * noise2(x, z, 200, 5)) % 70) + 70) % 70 < 3.5 ? 0.8 : 1;
      const k = Math.max(0, Math.min(1, (-34 - y + 5 * (noise2(x, z, 40, 7) - 0.5)) / 4));
      const o = (j * size + i) * 4;
      for (let a = 0; a < 3; a++) img.data[o + a] = (sand[a] * (1 - k) + f[a] * edge * k) * n;
      img.data[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  t.update(false);
  t.anisotropicFilteringLevel = 8;
  t.wrapU = t.wrapV = 0;
  return t;
}

/** A closed prism on a four-cornered plan, battered, with a flat top. Corners counter-clockwise seen from above. */
function block(g, ring, y0, y1, lean, tone = 1, tile = 5) {
  const n = ring.length, cx = ring.reduce((s, p) => s + p[0], 0) / n, cz = ring.reduce((s, p) => s + p[1], 0) / n;
  const inner = ring.map(([x, z]) => {
    const l = Math.hypot(x - cx, z - cz) || 1;
    return [x - ((x - cx) / l) * lean, z - ((z - cz) / l) * lean];
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = ring[i], b = ring[j], c = inner[j], d = inner[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    g.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [[l / tile, 0], [0, 0], [0, (y1 - y0) / tile], [l / tile, (y1 - y0) / tile]], [tone * 0.8, tone * 0.8, tone, tone]);
  }
  for (let i = 1; i + 1 < n; i++) {
    const q = [inner[0], inner[i + 1], inner[i], inner[i]].map(([x, z]) => [x, y1, z]);
    g.quad(q[0], q[1], q[2], q[3], q.map((p) => [p[0] / tile, p[2] / tile]), tone);
  }
}
const oblong = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export function buildKhufu(scene, { site, textures, height, queens, white }) {
  // ---- the ground: today's relief, the valley laid flat under fields
  const sunk = (g) => {
    const p = Float32Array.from(g.positions);
    for (let i = 1; i < p.length; i += 3) if (isValley(p[i])) p[i] -= 9;
    return { positions: p, indices: g.indices };
  };
  const mat = groundMaterial(scene, 'built-ground', textures, { macro: { texture: picture(scene, 'built-near', 768, site.nearPic, height), ...site.nearPic } });
  const farAt = heightOf(site.far, 400);
  const farMat = groundMaterial(scene, 'built-far', textures, { macro: { texture: picture(scene, 'built-far', 512, site.farPic, farAt), ...site.farPic } });
  const near = groundMesh(scene, 'built-near', sunk(site.nearOpen), site.nearPic, mat), far = groundMesh(scene, 'built-far', site.far, site.farPic, farMat);

  const plain = new Geo();
  const holes = [BASIN, CANAL, RIVER].map((r) => ({ u0: r.x0, u1: r.x1, v0: r.z0, v1: r.z1 }));
  plain.rect([0, PLAIN, 0], [1, 0, 0], [0, 0, 1], -1848, 2248, -2148, 1948, [0, 1, 0], { holes, cell: 400, uv: () => [0, 0] });
  const fields = plain.mesh('built-plain', scene);
  fields.material = mat;

  const water = MeshBuilder.CreateGround('built-water', { width: 1140, height: 4100 }, scene);
  water.position.set(1440, WATER, -100);
  const wet = new PBRMaterial('built-water', scene);
  wet.albedoColor = Color3.FromHexString('#2c3a30').toLinearSpace();
  wet.metallic = 0;
  wet.roughness = 0.12;
  wet.environmentIntensity = 1.1;
  water.material = wet;

  // ---- stone: the fine white casing limestone, or what was cased with it
  const g = new Geo();
  for (const r of [BASIN, CANAL]) {
    for (const [a, b] of [[[r.x0, r.z0], [r.x1, r.z0]], [[r.x0, r.z1], [r.x1, r.z1]], [[r.x0, r.z0], [r.x0, r.z1]], [[r.x1, r.z0], [r.x1, r.z1]]]) {
      if (a[0] === 1270 && b[0] === 1270) continue; // the canal's mouth
      block(g, oblong(Math.min(a[0], b[0]) - 1.5, Math.max(a[0], b[0]) + 1.5, Math.min(a[1], b[1]) - 1.5, Math.max(a[1], b[1]) + 1.5), WATER - 2, PLAIN + 0.35, 0.1, 0.82);
    }
  }
  block(g, oblong(1268.5, 1271.5, BASIN.z0, CANAL.z0), WATER - 2, PLAIN + 0.35, 0.1, 0.82);
  block(g, oblong(1268.5, 1271.5, CANAL.z1, BASIN.z1), WATER - 2, PLAIN + 0.35, 0.1, 0.82);
  // The quay before the valley temple, and the temple: a block with a court let into it.
  const [vx, vz] = VALLEY_TEMPLE;
  block(g, oblong(vx - 30, BASIN.x0 + 1.5, vz - 110, vz + 60), WATER - 2, PLAIN + 0.5, 0.1, 0.8);
  const hall = (x0, x1, z0, z1, y, h, t) => {
    for (const r of [oblong(x0, x0 + t, z0, z1), oblong(x1 - t, x1, z0, z1), oblong(x0 + t, x1 - t, z0, z0 + t), oblong(x0 + t, x1 - t, z1 - t, z1)]) block(g, r, y - 1, y + h, 0.35);
  };
  hall(vx - 24, vx + 24, vz - 24, vz + 24, PLAIN + 0.5, 9, 13);
  // The temple against the east face: 52 m by 40 (Lauer's plan of its black basalt floor), round a pillared court.
  hall(127, 168, -26.2, 26.2, 0, 7.5, 8);
  // The wall round the pyramid, 10.2 m out, some 8 m high (the stumps found by Maragioglio and Rinaldi; its height guessed).
  const w0 = 125.4, w1 = 128.6, wh = 7.5;
  block(g, oblong(-w1, w1, w0, w1), -1, wh, 0.2);
  block(g, oblong(-w1, w1, -w1, -w0), -1, wh, 0.2);
  block(g, oblong(-w1, -w0, -w0, w0), -1, wh, 0.2);
  block(g, oblong(w0, w1, -w0, -5), -1, wh, 0.2);
  block(g, oblong(w0, w1, 5, w0), -1, wh, 0.2);
  // The causeway: 740 m, 14 degrees north of east (its upper end's line), its floor falling evenly to the valley.
  const L = 720, dir = [Math.cos(0.244), Math.sin(0.244)], from = [168, 2];
  const A = (s, o) => [from[0] + dir[0] * s - dir[1] * o, from[1] + dir[1] * s + dir[0] * o];
  const N = 30;
  for (let k = 0; k < N; k++) {
    const s0 = (L * k) / N, s1 = (L * (k + 1)) / N, deck = (s) => -0.2 + ((PLAIN + 0.8) * s) / L;
    const y0 = (s) => Math.max(isValley(height(...A(s, 0)) ?? -40) ? PLAIN : height(...A(s, 0)), PLAIN) - 2;
    const b0 = Math.min(y0(s0), deck(s0) - 1), b1 = Math.min(y0(s1), deck(s1) - 1);
    const t0 = Math.max(deck(s0), y0(s0) + 2.2), t1 = Math.max(deck(s1), y0(s1) + 2.2);
    const T = 4.2; // the covered way's walls and roof, above its floor
    for (const side of [1, -1]) {
      const W = (s, o, y) => { const [x, z] = A(s, o * side); return [x, y, z]; };
      const spread = (t, b) => 4.8 + Math.max(0, t - b) * 0.18;
      g.face([W(s0, spread(t0, b0), b0), W(s1, spread(t1, b1), b1), W(s1, 4.4, t1 + T), W(s0, 4.4, t0 + T)], [-dir[1] * side, 0, dir[0] * side], (p) => [(p[0] + p[2]) / 2, p[1] / 2], () => 0.9);
      g.face([W(s0, 4.4, t0 + T), W(s1, 4.4, t1 + T), W(s1, 0.2, t1 + T), W(s0, 0.2, t0 + T)], [0, 1, 0], (p) => [p[0] / 2, p[2] / 2], () => 1);
    }
  }
  // The queens' pyramids, cased and whole.
  const heights = [30.25, 30, 29.6], bases = [49.5, 49, 46.25];
  queens.forEach(({ centre: [x, z] }, i) => {
    const h = bases[i] / 2, f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * h, -0.8, z + b * h]), top = [x, heights[i] - 0.6, z];
    for (let k = 0; k < 4; k++) g.quad(f[(k + 1) % 4], f[k], top, top, [[h, 0], [0, 0], [h / 2, 18], [h / 2, 18]], 1);
    hall(x + h + 1, x + h + 13, z - 7, z + 7, -0.6, 4, 3);
  });
  // The mastabas of Khufu's officials (west) and family (east), in streets, new.
  for (const r of site.ruins) {
    if (r[0] !== 0) continue;
    const ring = [];
    for (let i = 2; i + 1 < r.length; i += 2) ring.push([r[i] / 10, r[i + 1] / 10]);
    const x = ring.reduce((s, p) => s + p[0], 0) / ring.length, z = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    if (!((x > -620 && x < -130 && Math.abs(z) < 200) || (x > 222 && x < 440 && z > -185 && z < 60))) continue;
    let area = 0;
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; });
    if (Math.abs(area) / 2 < 130) continue;
    const y = height(x, z) ?? 0, h = Math.abs(area) > 1400 ? 6 : 4.6;
    block(g, ring, y - 1.5, y + h, 0.9, 0.86 + 0.14 * hash(Math.round(x), Math.round(z)));
  }
  const stoneWork = g.mesh('built-stone', scene);
  stoneWork.material = white;

  // The court's white paving, between the pyramid and its wall.
  const p = new Geo();
  p.rect([0, 0, 0], [1, 0, 0], [0, 0, 1], -w0, w0, -w0, w0, [0, 1, 0], { holes: [{ u0: -114.8, u1: 114.8, v0: -114.8, v1: 114.8 }], cell: 30, uv: (v) => [v[0] / 2, v[2] / 2], col: () => 0.92 });
  p.rect([0, 0.03, 0], [1, 0, 0], [0, 0, 1], 135, 160, -18.2, 18.2, [0, 1, 0], { cell: 30, uv: (v) => [v[0] / 2, v[2] / 2], col: () => 0.06 });
  const paving = p.mesh('built-paving', scene);
  paving.material = white;
  return { ground: [near, far, fields], water, stone: stoneWork, paving, casters: [stoneWork] };
}

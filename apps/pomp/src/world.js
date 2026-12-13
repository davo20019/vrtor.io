// Pompeii on the morning of 23 October 79: the Forum, the streets north to the House of the Vettii, the rest of the
// town beyond them in plain blocks, the plain and the bay, and Vesuvius as it was before it blew: one broad mountain
// with a flat, barren top about 1,150 m high, as Strabo describes it (assets-src/pomp/prepare_terrain.py).
import {
  Color3, DirectionalLight, HemisphericLight, ImageProcessingConfiguration, Matrix, Mesh, MeshBuilder, Quaternion,
  RenderTargetTexture, Scene, ShadowGenerator, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData,
} from '@babylonjs/core';
import { Builder, seeded } from './geo.js';
import { createWalkGrid, streetLevel } from './ground.js';
import { buildStreets } from './streets.js';
import { buildBlocks } from './blocks.js';
import { buildForum, F, pav } from './forum.js';
import { buildVettii } from './vettii.js';
import { M } from './vettii-plan.js';
import { hangFrescoes } from './frescoes.js';
import { paintNotices } from './notices.js';
import { createMaterials } from './mats.js';
import { createSky } from './sky.js';
import { softLeaves } from './leaves.js';

const BASE = import.meta.env.BASE_URL;
export const V = (x, y, z) => new Vector3(x, y, z);

/**
 * The sun at 10 in the morning, local apparent time, on 23 October 79 at Pompeii (40.75 N): 31.3° up, 145° round
 * from north (NOAA's solar position equations for the Julian date).
 */
const SUN = { alt: (31.3 * Math.PI) / 180, az: (145 * Math.PI) / 180 };

export async function buildWorld(engine, onProgress) {
  const get = async (file, kind) => {
    const r = await fetch(`${BASE}site/${file}`);
    if (!r.ok) throw new Error(`${file} could not load.`);
    return r[kind]();
  };
  const optional = (file, kind) => get(file, kind).catch(() => null);
  const [site, farInfo, farBuf, nearInfo, nearBuf] = await Promise.all([
    get('site.json', 'json'), optional('far.json', 'json'), optional('far-height.bin', 'arrayBuffer'), optional('near.json', 'json'), optional('near-height.bin', 'arrayBuffer'),
  ]);
  onProgress?.(0.3);
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.000085;
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.1;
  const sky = createSky(scene);
  const toSun = V(Math.sin(SUN.az) * Math.cos(SUN.alt), Math.sin(SUN.alt), Math.cos(SUN.az) * Math.cos(SUN.alt));
  const sun = new DirectionalLight('sun', toSun.scale(-1), scene);
  sun.intensity = 2.3; sun.diffuse = Color3.FromHexString('#fff0d6'); sun.specular = Color3.FromHexString('#4d4a44');
  const hemi = new HemisphericLight('sky-light', V(0, 1, 0), scene);
  hemi.intensity = 0.95; hemi.diffuse = Color3.FromHexString('#d6e2f0'); hemi.groundColor = Color3.FromHexString('#8a7560'); hemi.specular = Color3.Black();
  sky.update(sun.direction, 0);

  const notices = paintNotices(scene);
  const mats = createMaterials(scene, { notices });
  const grid = createWalkGrid();
  const b = new Builder();
  // The order matters for the walking grid: streets, then the Forum, then the house (each paints over the last).
  const streets = buildStreets(b, site, grid);
  const forum = buildForum(b, grid);
  onProgress?.(0.45);
  const vettii = buildVettii(b, grid);
  const blocks = buildBlocks(b, site, { skip: vettii.outline, extra: vettii.fronts });
  arch(b, grid);
  onProgress?.(0.6);
  const casters = [];
  const meshes = b.build(scene, mats, { shadows: casters });

  // Terrain: the plain, the hills and the volcano (far), the ground round the town (near), the bay.
  const sampler = (heights, { resolution: n, extent }) => (x, z) => {
    const u = Math.max(0, Math.min(n - 1.001, (x / extent + 0.5) * (n - 1))), v = Math.max(0, Math.min(n - 1.001, (z / extent + 0.5) * (n - 1)));
    const a = Math.floor(u), c = Math.floor(v), tu = u - a, tv = v - c, h = (r, k) => heights[r * n + k];
    return (h(c, a) * (1 - tu) + h(c, a + 1) * tu) * (1 - tv) + (h(c + 1, a) * (1 - tu) + h(c + 1, a + 1) * tu) * tv;
  };
  const farAt = farBuf ? sampler(new Float32Array(farBuf), farInfo) : fallbackFar;
  const nearAt = nearBuf ? sampler(new Float32Array(nearBuf), nearInfo) : farAt;
  const half = (nearInfo?.extent ?? 3000) / 2;
  const inTown = (x, z) => x > -222 && x < 222 && z > -157 && z < 477;
  const ground = (x, z) => {
    const edge = Math.max(Math.abs(x), Math.abs(z)), k = Math.max(0, Math.min(1, (edge - (half - 120)) / 120));
    let h = nearAt(x, z) * (1 - k) + farAt(x, z) * k;
    // Under the modelled streets the ground stays just below them.
    if (inTown(x, z)) h = Math.min(h, streetLevel(x, z) - 0.6);
    return h;
  };
  const tex = (file, u = 1) => { const t = new Texture(`${BASE}${file}`, scene); t.uScale = t.vScale = u; return t; };
  const matte = (name, o) => { const m = new StandardMaterial(name, scene); m.specularColor = Color3.Black(); Object.assign(m, o); return m; };
  const land = (name, info, height, file, keep, subdiv) => {
    const extent = info?.extent ?? (name === 'far' ? 28000 : 3000);
    const m = MeshBuilder.CreateGround(name, { width: extent, height: extent, subdivisions: subdiv, updatable: true }, scene);
    const p = m.getVerticesData(VertexBuffer.PositionKind), n = [];
    for (let i = 0; i < p.length; i += 3) p[i + 1] = height(p[i], p[i + 2]);
    let idx = m.getIndices();
    if (keep) {
      const out = [];
      for (let i = 0; i < idx.length; i += 3) { const [q, r, s] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if (keep((p[q] + p[r] + p[s]) / 3, (p[q + 2] + p[r + 2] + p[s + 2]) / 3)) out.push(idx[i], idx[i + 1], idx[i + 2]); }
      idx = out; m.setIndices(idx);
    }
    VertexData.ComputeNormals(p, idx, n);
    m.updateVerticesData(VertexBuffer.PositionKind, p, true); m.updateVerticesData(VertexBuffer.NormalKind, n);
    const t = file ? tex(`site/${file}`) : null;
    if (t) t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    m.material = matte(`${name}-land`, t ? { diffuseTexture: t } : { diffuseColor: Color3.FromHexString('#7d7a52') });
    m.isPickable = false; m.freezeWorldMatrix(); m.receiveShadows = name === 'near';
    return m;
  };
  land('near', nearInfo, ground, nearBuf ? 'near.jpg' : null, (x, z) => !inTown(x, z) || ground(x, z) < streetLevel(x, z) - 0.55, Math.min(255, (nearInfo?.resolution ?? 256) - 1));
  land('far', farInfo, farAt, farBuf ? 'far.jpg' : null, (x, z) => Math.abs(x) > half - 40 || Math.abs(z) > half - 40, 255);
  // The bay, out to the horizon.
  const sea = MeshBuilder.CreateGround('sea', { width: 90000, height: 90000, subdivisions: 1 }, scene);
  sea.position.y = farInfo?.seaLevel ?? 0;
  sea.material = matte('sea', { diffuseColor: Color3.FromHexString('#3f6a80'), specularColor: Color3.FromHexString('#7d97a6'), specularPower: 64 });
  sea.isPickable = false; sea.freezeWorldMatrix();
  // The Sarno, on its course before 1858; upstream it runs above the sea's level, so it has its own water.
  if (farInfo?.sarno) {
    const P = farInfo.sarno, Y = farInfo.sarnoWater, w = (farInfo.sarnoWidth ?? 20) / 2 + 8, pos = [], ind = [];
    P.forEach(([x, z], k) => {
      const [ax, az] = P[Math.max(0, k - 1)], [bx, bz] = P[Math.min(P.length - 1, k + 1)], L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
      pos.push(x + nx * w, Y[k] + 0.15, z + nz * w, x - nx * w, Y[k] + 0.15, z - nz * w);
      if (k) { const i = 2 * k; ind.push(i - 2, i, i - 1, i - 1, i, i + 1); }
    });
    const river = new Mesh('sarno', scene), vd = new VertexData(), nor = [];
    VertexData.ComputeNormals(pos, ind, nor);
    if (nor[1] < 0) { for (let i = 0; i < ind.length; i += 3) [ind[i + 1], ind[i + 2]] = [ind[i + 2], ind[i + 1]]; nor.length = 0; VertexData.ComputeNormals(pos, ind, nor); }
    Object.assign(vd, { positions: pos, indices: ind, normals: nor }); vd.applyToMesh(river);
    river.material = matte('sarno-water', { diffuseColor: Color3.FromHexString('#41606a'), specularColor: Color3.FromHexString('#6d8590'), specularPower: 48 });
    river.isPickable = false; river.freezeWorldMatrix();
  }
  const cityHouses = restOfTown(scene, ground, inTown);
  onProgress?.(0.75);

  // Statues on the Forum's bases: the bronzes are lost; scanned Roman marbles stand in (main.js loads them).
  const statues = forum.statues;

  // The garden's plants and the town's few trees, as leaf cards.
  plants(scene, vettii);

  // The Vettii's paintings, where the photographs of them have been straightened (public/fresco).
  const frescoes = await hangFrescoes(scene);

  // One shadow map round the viewer, drawn again only as they move.
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.0008; shadows.normalBias = 0.03;
  sun.autoUpdateExtends = false; sun.autoCalcShadowZBounds = false;
  Object.assign(sun, { orthoLeft: -40, orthoRight: 40, orthoTop: 40, orthoBottom: -40, shadowMinZ: 1, shadowMaxZ: 300 });
  for (const m of meshes) m.receiveShadows = true;
  const map = shadows.getShadowMap(), centre = V(1e9, 0, 0);
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  map.renderList = casters;
  scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye || Vector3.Distance(eye, centre) < 8) return;
    centre.copyFrom(eye); sun.position = eye.subtract(sun.direction.scale(150)); map.resetRefreshCounter();
  });
  const addCaster = (m) => { map.renderList.push(m); map.resetRefreshCounter(); };

  // Walking: the grid says where the floor is; you step up or down at most 0.45 m, and never through walls.
  const at = (x, z) => grid.at(x, z);
  function walk(from, x, z) {
    const h = at(x, z);
    if (Number.isNaN(h) || Math.abs(h - from.y) > 0.46) {
      // Slide along whichever axis still works.
      const hx = at(x, from.z), hz = at(from.x, z);
      if (!Number.isNaN(hx) && Math.abs(hx - from.y) <= 0.46) return V(x, hx, from.z);
      if (!Number.isNaN(hz) && Math.abs(hz - from.y) <= 0.46) return V(from.x, hz, z);
      return from.clone();
    }
    return V(x, h, z);
  }
  const floors = grid.floors(scene);
  const spot = (stand, look, eye = 1.65) => { const y = at(...stand); return { stand: V(stand[0], y + 0.02, stand[1]), at: V(look[0], y + eye + (look[2] ?? 0), look[1]) }; };
  const [vx, vz] = vettii.entrance;
  const SPOTS = {
    forum: spot(F(-2.5, 33), [...F(0, 120), 4]),
    temple: spot(F(0.8, 118.4), [...F(0.8, 30), -4]),
    mercurio: spot([-44.6, 143.2], [-62, 178, 1.5]),
    notices: spot([-69.6, 194.6], [-77.4, 197.2, 0.7]),
    vettii: spot([vx + 2.6, vz + 1.3], [vx - 4, vz - 2, 0.6]),
    atrium: spot(vettii.atrium.map((v, i) => v + [2.2, 1.1][i]), [...vettii.garden, -0.2]),
    garden: spot(vettii.rooms.l.centre.map((v, i) => v + [6.2, 2.4][i]), [...vettii.garden, -0.4]),
    // From the peristyle, into Room n through its wide opening.
    rooms: spot(M(522, 868), [...M(683, 868), 0.3]),
  };
  onProgress?.(1);
  return {
    scene, sun, floors, walk, at, spots: SPOTS, start: SPOTS.forum, statues, addCaster, fountains: [...streets.fountains, ...vettii.fountains],
    vettii, forum, ready: [...meshes, ...cityHouses], heightAt: ground, notices: blocks.notices, captions: [...blocks.notices, ...frescoes.captions],
  };
}

/** The Arch of Caligula across Via di Mercurio, a fountain at its south face; and the street's start. */
function arch(b, grid) {
  const x = -50.6, z = 153.4, y = streetLevel(x, z), yaw = Math.atan2(-0.447, 0.894);
  const W = 7.0, D = 3.2, H = 8.6, ow = 3.4, oh = 5.8, c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (a, d) => [x + a * c + d * s, z - a * s + d * c];
  for (const k of [-1, 1]) {
    const [px, pz] = P(k * (ow / 2 + (W - ow) / 4), 0);
    b.box('opus', px, y + oh / 2, pz, (W - ow) / 2, oh + 0.4, D, yaw, { tile: 1.5 });
    grid.block([[P(k * ow / 2, -D / 2), P(k * W / 2, -D / 2), P(k * W / 2, D / 2), P(k * ow / 2, D / 2)]]);
  }
  b.box('opus', x, y + oh + (H - oh) / 2, z, W, H - oh, D, yaw, { tile: 1.5, bottom: true });
  b.box('marble', x, y + H + 0.12, z, W + 0.3, 0.24, D + 0.3, yaw, { tile: 1 });
}

/** The rest of the town: plain blocks of houses on their insulae, white walls under tiled roofs. */
function restOfTown(scene, ground, inTown) {
  const box = MeshBuilder.CreateBox('town-house', { size: 1 }, scene);
  const colours = [];
  // Walls pale, tops terracotta: a vertex colour per face (6 faces x 4 vertices; the top is face 4).
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) colours.push(...(f === 4 ? [0.62, 0.32, 0.2, 1] : [0.86, 0.82, 0.74, 1]));
  box.setVerticesData(VertexBuffer.ColorKind, colours);
  const m = new StandardMaterial('town', scene); m.specularColor = Color3.Black();
  box.material = m; box.isPickable = false;
  const rnd = seeded(31), M = [];
  // Pompeii's walls enclose about 66 hectares: an oval from Porta Marina to the amphitheatre.
  const inside = (x, z) => ((x - 340) / 680) ** 2 + ((z + 20) / 430) ** 2 < 1;
  const yaw = -0.18, c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = -40; i <= 40; i++) for (let j = -26; j <= 26; j++) {
    const u = i * 34, v = j * 22, x = 340 + u * c + v * s, z = -20 - u * s + v * c;
    if (!inside(x, z) || inTown(x, z) || rnd() < 0.08) continue;
    const w = 26 + rnd() * 5, d = 15 + rnd() * 3, h = 5.5 + rnd() * 3.5, y = ground(x, z) + 0.6;
    M.push(...Matrix.Compose(V(w, h, d), Quaternion.RotationAxis(V(0, 1, 0), yaw), V(x, y + h / 2 - 0.5, z)).asArray());
  }
  box.thinInstanceSetBuffer('matrix', new Float32Array(M), 16, true);
  box.freezeWorldMatrix();
  return [box];
}

/** Plants: box shrubs and roses in the Vettii's garden beds; a few trees in the town's gardens. */
function plants(scene, vettii) {
  const card = new VertexData();
  Object.assign(card, { positions: [], normals: [], uvs: [], indices: [] });
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3 + 0.2, c = Math.cos(a), q = Math.sin(a), n = card.positions.length / 3;
    for (const [x, y] of [[-1, 0], [1, 0], [1, 2], [-1, 2]]) { card.positions.push(x * c, y, x * q); card.normals.push(x * c * 0.4, 0.9, x * q * 0.4); card.uvs.push((x + 1) / 2, y / 2); }
    card.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const bush = new Mesh('shrubs', scene);
  card.applyToMesh(bush);
  const t = new Texture(`${BASE}tex/leaf_shrub_albedo.png`, scene);
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const m = new StandardMaterial('shrubs', scene); m.specularColor = Color3.Black(); m.diffuseTexture = t; m.backFaceCulling = false; m.alphaCutOff = 0.3;
  m.useAlphaFromDiffuseTexture = false;
  bush.material = m; softLeaves(bush);
  bush.isPickable = false; bush.alwaysSelectAsActiveMesh = true;
  const rnd = seeded(41), M = [], C = [];
  const [gx, gz] = vettii.garden;
  // The four beds (vettii.js), roughly: fill each with low shrubs and roses.
  for (let k = 0; k < 140; k++) {
    const u = (rnd() - 0.5) * 7.6, v = (rnd() - 0.5) * 17.2;
    if (Math.abs(u) < 0.9 || Math.abs(v) < 1.2) continue;
    const x = gx + u * 0.902 + v * 0.431, z = gz + u * 0.431 - v * 0.902, r = 0.25 + rnd() * 0.35;
    M.push(...Matrix.Compose(V(r, r * (0.8 + rnd() * 0.6), r), Quaternion.RotationAxis(V(0, 1, 0), rnd() * 6.3), V(x, 36.9, z)).asArray());
    const g = 0.75 + rnd() * 0.35; C.push(g * 0.85, g, g * 0.8, 1);
  }
  bush.thinInstanceSetBuffer('matrix', new Float32Array(M), 16, true);
  bush.thinInstanceSetBuffer('color', new Float32Array(C), 4, true);
}

/** Without the prepared terrain: a plain sloping to the sea in the west, and Vesuvius as one cone to the north-west. */
function fallbackFar(x, z) {
  const vx = -4933, vz = 8016, d = Math.hypot(x - vx, z - vz);
  const cone = Math.max(0, 1150 - Math.max(0, d - 260) * 0.27);
  const plain = Math.max(-5, 30 + x * 0.004 + z * 0.001);
  return Math.max(plain, cone);
}

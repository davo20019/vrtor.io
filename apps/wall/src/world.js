// Huanghuacheng, north of Beijing: the ridge, the hills out to 20 km, and the wall along them.
import {
  Color3, DirectionalLight, HemisphericLight, ImageProcessingConfiguration, Matrix, Mesh, MeshBuilder, Quaternion,
  RenderTargetTexture, Scene, ShadowGenerator, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData,
} from '@babylonjs/core';
import { buildSkyline, buildWall, createPath, SIZE } from './wall.js';
import { softLeaves } from './leaves.js';
import { createSky } from './sky.js';

const BASE = import.meta.env.BASE_URL;
export const V = (x, y, z) => new Vector3(x, y, z);
/** The OSM way the walk is on (the Shihuyu section), and how far it's built in full either side of the start. */
const WALK = 44054304, REACH = 330;

export async function buildWorld(engine, onProgress) {
  const get = async (file, kind) => {
    const r = await fetch(`${BASE}site/${file}`);
    if (!r.ok) throw new Error(`${file} could not load.`);
    return r[kind]();
  };
  const [site, nearBuf, farBuf] = await Promise.all([get('site.json', 'json'), get('near-height.bin', 'arrayBuffer'), get('far-height.bin', 'arrayBuffer')]);
  onProgress?.(0.4);
  const scene = new Scene(engine);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.00012;
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.15;
  scene.onNewTextureAddedObservable.add((t) => { t.anisotropicFilteringLevel = Math.min(8, engine.getCaps().maxAnisotropy || 4); });
  const sky = createSky(scene);
  // A June morning: the sun in the south-east, high.
  const sun = new DirectionalLight('sun', V(-0.62, -0.95, 0.5).normalize(), scene);
  sun.intensity = 2.1; sun.diffuse = Color3.FromHexString('#fff3dc'); sun.specular = Color3.Black();
  const hemi = new HemisphericLight('sky-light', V(0, 1, 0), scene);
  hemi.intensity = 1.05; hemi.diffuse = Color3.FromHexString('#dbe8f5'); hemi.groundColor = Color3.FromHexString('#7b7558'); hemi.specular = Color3.Black();
  sky.update(sun.direction, 0);

  const sampler = (heights, { resolution: n, extent }) => (x, z) => {
    const u = Math.max(0, Math.min(n - 1.001, (x / extent + 0.5) * (n - 1))), v = Math.max(0, Math.min(n - 1.001, (z / extent + 0.5) * (n - 1)));
    const a = Math.floor(u), b = Math.floor(v), tu = u - a, tv = v - b, h = (r, c) => heights[r * n + c];
    return (h(b, a) * (1 - tu) + h(b, a + 1) * tu) * (1 - tv) + (h(b + 1, a) * (1 - tu) + h(b + 1, a + 1) * tu) * tv;
  };
  const nearAt = sampler(new Float32Array(nearBuf), site.near), farAt = sampler(new Float32Array(farBuf), site.far);
  const half = site.near.extent / 2, rim = site.far.extent / (site.far.resolution - 1);
  const ground = (x, z) => {
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge >= half) return farAt(x, z);
    const k = Math.max(0, 1 - (half - edge) / rim);
    return nearAt(x, z) * (1 - k) + farAt(x, z) * k;
  };

  const tex = (file, u = 1, v = 1) => { const t = new Texture(`${BASE}${file}`, scene); t.uScale = u; t.vScale = v; return t; };
  // Sentinel's cloudless mosaic is 10 m a pixel (prepare_site.py sets its colour): grain it with tree crowns.
  const leafy = (file, extent) => {
    const m = matte(file, { diffuseTexture: cover(file), backFaceCulling: false });
    m.detailMap.texture = tex('tex/canopy.png', extent / 70, extent / 70); m.detailMap.isEnabled = true; m.detailMap.diffuseBlendLevel = 0.85; m.detailMap.bumpLevel = 0;
    return m;
  };
  const matte = (name, options) => { const m = new StandardMaterial(name, scene); m.specularColor = Color3.Black(); Object.assign(m, options); return m; };
  const brick = matte('brick', { diffuseTexture: tex('tex/brick_albedo.jpg'), bumpTexture: tex('tex/brick_normal.jpg'), backFaceCulling: false });
  // Half-depth mortar: at full depth its sunlit and shaded edges are a pixel wide a few metres off and sparkle as the
  // head moves (1.66% of the stair view; 0.75% at half, which still reads as relief).
  brick.bumpTexture.level = 0.5;
  const floor = matte('paving', { diffuseTexture: tex('tex/paving_albedo.jpg', 6.16 / 3.2, 3.52 / 3.2), bumpTexture: tex('tex/paving_normal.jpg', 6.16 / 3.2, 3.52 / 3.2), backFaceCulling: false });
  const skylineMat = matte('skyline', { diffuseColor: Color3.FromHexString('#5a4d3a'), backFaceCulling: false });

  // The wall.
  const way = site.walls.find((w) => w.id === WALK);
  const path = createPath(way.points, ground, { towers: site.towers });
  const origin = path.locate(0, 0).s, from = Math.max(0, origin - REACH), to = Math.min(path.length, origin + REACH);
  const { meshes: wall, floors } = buildWall(scene, path, from, to, { brick, floor });
  const a = path.at(from), z = path.at(to);
  const onWalk = (x, y) => { const q = path.locate(x, y); return q.s > from - 2 && q.s < to + 2 && Math.abs(q.off) < 14; };
  buildSkyline(scene, site.walls, site.towers, ground, onWalk, skylineMat);
  // You can't walk off either end of the built stretch.
  for (const [p, o] of [[a, 0.2], [z, -0.2]]) {
    const end = MeshBuilder.CreateBox('wall-end', { width: SIZE.walk, height: 1.2, depth: 0.5 }, scene);
    end.position.set(p.x + p.tx * o, p.y + 0.6, p.z + p.tz * o); end.rotation.y = Math.atan2(p.tx, p.tz); end.material = brick; end.isPickable = false;
  }
  onProgress?.(0.7);

  // Hills. Within 45 m of the walk the coarse grid gives way to a strip that meets the wall's foot.
  const cover = (file) => { const t = tex(`site/${file}`); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t; };
  // The 30 m elevation model rounds the crags off: roughen the slopes, and let rock show where they're steep.
  const rough = (x, y) => Math.sin(x * 0.021 + Math.sin(y * 0.017) * 2.1) * Math.sin(y * 0.024 + Math.sin(x * 0.013) * 1.8) + 0.5 * Math.sin(x * 0.061 + y * 0.047) * Math.sin(y * 0.058 - x * 0.039);
  const hills = (name, { extent, resolution }, height, file, keep) => {
    const m = MeshBuilder.CreateGround(name, { width: extent, height: extent, subdivisions: name === 'hills' ? 384 : resolution - 1, updatable: true }, scene);
    const p = m.getVerticesData(VertexBuffer.PositionKind), n = [];
    for (let i = 0; i < p.length; i += 3) p[i + 1] = height(p[i], p[i + 2]);
    let idx = m.getIndices();
    if (keep) { const out = []; for (let i = 0; i < idx.length; i += 3) { const [q, r, s] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if (keep((p[q] + p[r] + p[s]) / 3, (p[q + 2] + p[r + 2] + p[s + 2]) / 3)) out.push(idx[i], idx[i + 1], idx[i + 2]); } idx = out; m.setIndices(idx); }
    VertexData.ComputeNormals(p, idx, n);
    m.updateVerticesData(VertexBuffer.PositionKind, p, true); m.updateVerticesData(VertexBuffer.NormalKind, n);
    const tint = [];
    for (let i = 0; i < p.length; i += 3) {
      const k = Math.max(0, Math.min(1, (0.84 - n[i + 1] + rough(p[i] * 3, p[i + 2] * 3) * 0.06) * 5));
      tint.push(1 + 0.75 * k, 1 + 0.45 * k, 1 + 0.95 * k, 1);
    }
    m.setVerticesData(VertexBuffer.ColorKind, tint);
    m.material = leafy(file, extent);
    m.isPickable = false; m.freezeWorldMatrix();
    return m;
  };
  const inner = [];
  for (let s = from; s <= to; s += 10) { const p = path.at(s); inner.push([p.x, p.z]); }
  hills('hills', site.near, (x, y) => ground(x, y) + (Math.max(Math.abs(x), Math.abs(y)) < half - 200 ? rough(x, y) * 2.2 : 0) - (inner.some(([u, v]) => (u - x) ** 2 + (v - y) ** 2 < 45 * 45) ? 6 : 0), 'near.jpg');
  hills('ranges', site.far, farAt, 'far.jpg', (x, y) => Math.abs(x) > half || Math.abs(y) > half);
  const bank = (s, off) => {
    const p = path.at(s), x = p.x + p.tz * off, y = p.z - p.tx * off, d = Math.abs(off), k = Math.max(0, Math.min(1, (d - 4) / 36));
    return [x, p.foot + (ground(x, y) - p.foot) * k * k * (3 - 2 * k) - (d > 60 ? 1.5 : 0) + Math.sin(s * 0.7 + off) * 0.12, y];
  };
  const offs = [2.2, 5, 9, 14, 21, 30, 42, 56, 66];
  for (const o of [1, -1]) {
    const p = [], n = [], u = [], i = [], rows = Math.floor((to - from) / 4);
    for (let r = 0; r <= rows; r++) for (const d of offs) { const q = bank(from + r * 4, o * d); p.push(...q); u.push(q[0] / site.near.extent + 0.5, q[2] / site.near.extent + 0.5); }
    for (let r = 0; r < rows; r++) for (let c = 0; c + 1 < offs.length; c++) { const k = r * offs.length + c; i.push(k, k + offs.length, k + 1, k + 1, k + offs.length, k + offs.length + 1); }
    VertexData.ComputeNormals(p, i, n);
    for (let q = 1; q < n.length; q += 3) if (n[q] < 0) { n[q] *= -1; n[q - 1] *= -1; n[q + 1] *= -1; }
    const m = new Mesh('bank', scene), data = new VertexData(); Object.assign(data, { positions: p, normals: n, uvs: u, indices: i }); data.applyToMesh(m);
    m.material = leafy('near.jpg', site.near.extent); m.isPickable = false; m.freezeWorldMatrix(); m.receiveShadows = true;
  }

  // Shrubs on the slopes: one mesh, thin instances.
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bush = new Mesh('shrub', scene), card = new VertexData();
  Object.assign(card, { positions: [], normals: [], uvs: [], indices: [] });
  // Four leaf cards crossing, lit as the hillside is, from above.
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 4 + 0.2, c = Math.cos(a), q = Math.sin(a), n = card.positions.length / 3;
    for (const [x, y] of [[-1, 0], [1, 0], [1, 2], [-1, 2]]) { card.positions.push(x * c, y - 0.2, x * q); card.normals.push(x * c * 0.5, 0.85, x * q * 0.5); card.uvs.push((x + 1) / 2, y / 2); }
    card.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  card.applyToMesh(bush);
  const leaves = tex('tex/shrub.png'); leaves.hasAlpha = true; leaves.wrapU = leaves.wrapV = Texture.CLAMP_ADDRESSMODE;
  bush.material = matte('leaves', { diffuseTexture: leaves, backFaceCulling: false, alphaCutOff: 0.15 });
  softLeaves(bush);
  bush.isPickable = false; bush.alwaysSelectAsActiveMesh = true;
  const M = [], C = [];
  for (let k = 0; k < 5200; k++) {
    const s = from + rnd() * (to - from), off = (4.6 + 56 * rnd() ** 1.5) * (rnd() < 0.5 ? -1 : 1), [x, y, zz] = bank(s, off), r = 0.6 + rnd() * 1.5;
    // Low enough by the wall not to hide it.
    const h = r * (Math.abs(off) < 9 ? 0.55 : 0.75 + rnd() * 0.45);
    M.push(...Matrix.Compose(V(r, h, r), Quaternion.RotationAxis(V(0, 1, 0), rnd() * 6.3), V(x, y, zz)).asArray());
    const g = 0.8 + rnd() * 0.4; C.push(g * (0.62 + rnd() * 0.22), g * 0.7, g * 0.66, 1);
  }
  // And on the walkway itself, along the parapets.
  for (let s = from + 2; s < to - 2; s += 0.55 + rnd() * 1.1) {
    if (path.towers.some((t) => Math.abs(t.s - s) < 6)) continue;
    const p = path.at(s), off = (1.15 + rnd() * 0.5) * (rnd() < 0.5 ? -1 : 1), r = rnd() < 0.1 ? 0.45 + rnd() * 0.3 : 0.09 + rnd() * 0.16;
    M.push(...Matrix.Compose(V(r, r * (0.8 + rnd() * 0.5), r), Quaternion.RotationAxis(V(0, 1, 0), rnd() * 6.3), V(p.x + p.tz * off, p.y, p.z - p.tx * off)).asArray());
    const g = 0.85 + rnd() * 0.4; C.push(g * 0.9, g * 0.78, g * 0.6, 1);
  }
  bush.thinInstanceSetBuffer('matrix', new Float32Array(M), 16, true); bush.thinInstanceSetBuffer('color', new Float32Array(C), 4, true);

  // One shadow map round the viewer, drawn again only as they move.
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.0006; shadows.normalBias = 0.03;
  sun.autoUpdateExtends = false; sun.autoCalcShadowZBounds = false;
  Object.assign(sun, { orthoLeft: -32, orthoRight: 32, orthoTop: 32, orthoBottom: -32, shadowMinZ: 1, shadowMaxZ: 260 });
  for (const m of wall) { shadows.addShadowCaster(m, false); m.receiveShadows = true; }
  const map = shadows.getShadowMap(), centre = V(1e9, 0, 0);
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye || Vector3.Distance(eye, centre) < 8) return;
    centre.copyFrom(eye); sun.position = eye.subtract(sun.direction.scale(120)); map.resetRefreshCounter();
  });
  map.renderList = wall;

  const spot = (s, look) => { const p = path.at(s), q = path.at(s + look); return { stand: V(p.x, p.y + 0.02, p.z), at: V(q.x, p.y + 1.65, q.z) }; };
  // Start 60 m from tower 256, looking along the wall to it.
  const startS = Math.max(from + 20, origin - 60);
  /** The walkway's point nearest a wish to be at (x, z), kept between the parapets and off the ends. */
  function walk(x, zz, s) {
    const q = path.locate(x, zz, s), d = Math.max(from + 1, Math.min(to - 1, q.s)), half = SIZE.walk / 2 - 0.3;
    // Towers narrow it to their doors and middle aisle.
    const lim = path.towers.filter((t) => /敌台|楼/.test(t.name ?? '')).reduce((l, t) => { const far = Math.abs(d - t.s); return Math.min(l, far < 3.3 ? 0.62 : far < 4.8 ? 0.28 : 0.28 + (far - 4.8) * 0.9); }, half);
    const off = Math.max(-lim, Math.min(lim, q.off)), p = path.at(d);
    return { s: d, position: V(p.x + p.tz * off, p.y, p.z - p.tx * off) };
  }
  onProgress?.(1);
  return { scene, floors, path, walk, startS, spot: (s, look = 25) => spot(s, look), start: spot(startS, 25), ready: [...wall] };
}

// The Lauterbrunnen valley from swisstopo open data (scripts/prepare-soar-lauterbrunnen.py).
//
// The valley is a 12 x 12 km square of 1 km tiles. Every tile is always there, drawn from one coarse grid and one
// photo of the whole square while it is far off; as you come near, its own heights (3.9 m apart) and its own photo
// (49 cm a pixel) are fetched and drawn instead, finer the nearer it is, and let go again when you have flown on.
// Round the square two nested squares, 48 km and 256 km across, carry the land out to the horizon, each with a hole
// where the next finer one sits; the prep script bends each square's edge onto the one outside it.
//
// What a photo from straight above cannot show is put back as it is drawn. The valley's walls are near vertical: a
// photo from above smears 300 m of limestone into a few pixels, so wherever the ground is steep the rock is drawn from
// a texture of bedding planes, cracks and the dark streaks water leaves, in the colour the photo gives it, and lit by
// the sun. Close to, the grass and gravel get a grain finer than the photo's pixels.
import { DynamicTexture, Effect, Mesh, ShaderMaterial, Texture, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, SOFT, bindAir } from './air.js';
import { SHADE_EXTENT } from './clouds.js';

const BASE = import.meta.env.BASE_URL;

async function load(path, kind) {
  const r = await fetch(`${BASE}terrain/${path}`);
  if (!r.ok) throw new Error(`Terrain file ${path} could not load.`);
  return kind === 'json' ? r.json() : r.arrayBuffer();
}

/** Debug only: `?fragdepth` writes depth from the pixel shader as before, to compare. */
const DEBUG_FRAG_DEPTH = new URLSearchParams(location.search).has('fragdepth');

/** Tile detail by distance from the eye to the tile (m): vertices a side, and whether it needs its own files. */
const LODS = [
  { verts: 257, near: true, within: 50 },
  { verts: 129, near: true, within: 720 },
  { verts: 65, near: true, within: 1400 },
  { verts: 65, near: false, within: 3000 },
  { verts: 33, near: false, within: Infinity },
];
const REGION_LOD = LODS.findIndex((lod) => !lod.near);
/** A tile's own files are fetched within this (m) and let go beyond RELEASE. */
const FETCH = 1700;
const RELEASE = 2600;

export async function buildTerrain(scene, onProgress) {
  const meta = await load('valley.json', 'json');
  const ref = meta.reference;
  const core = meta.core;
  const E = core.extent, T = core.tile, N = core.tiles, TV = core.vertices, RV = core.region.size;
  const PER = (RV - 1) / N;          // region cells a tile
  const anisotropy = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 1);
  const grain = grainTexture(scene);
  const rock = rockTexture(scene);
  const clock = { time: 0 };
  const materials = [];
  let shade = null;

  const [regionRaw, ...outerRaw] = await Promise.all([load(core.region.heights), ...meta.outer.map((o) => load(o.heights))]);
  onProgress?.(0.5);
  const region = decimetres(regionRaw, RV * RV, ref);
  const outerHeights = outerRaw.map((b) => new Float32Array(b));

  function texture(path) {
    const t = new Texture(`${BASE}terrain/${path}`, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = anisotropy;
    return t;
  }
  function material(name, photo, uvMap, { close = false } = {}) {
    const mat = new ShaderMaterial(`terrain-${name}`, scene, { vertex: 'soarTerrain', fragment: 'soarTerrain' }, {
      attributes: ['position', 'normal'],
      uniforms: ['viewProjection', 'uvMap', 'time', ...AIR_UNIFORMS],
      samplers: ['photo', 'grain', 'rock', 'shade'],
      defines: [...(close ? ['#define CLOSE'] : []), ...(DEBUG_FRAG_DEPTH ? ['#define FRAG_DEPTH'] : [])],
    });
    // Only the side you can see: the grids wind the other way round from Babylon's front, so their backs are culled.
    mat.backFaceCulling = true;
    mat.cullBackFaces = false;
    mat.setTexture('photo', photo);
    mat.setTexture('grain', grain);
    mat.setTexture('rock', rock);
    if (shade) mat.setTexture('shade', shade);
    bindAir(mat, scene, (effect) => {
      effect.setFloat4('uvMap', uvMap[0], uvMap[1], uvMap[2], uvMap[3]);
      effect.setFloat('time', clock.time);
    });
    materials.push(mat);
    return mat;
  }

  // --- The outer squares ---
  const outerMeshes = meta.outer.flatMap((level, i) => {
    const mat = material(level.name, texture(level.texture), [-level.extent / 2, -level.extent / 2, 1 / level.extent, 1 / level.extent]);
    const h = outerHeights[i];
    const n = level.size;
    const step = level.extent / (n - 1);
    const at = (r, c) => h[Math.max(0, Math.min(n - 1, r)) * n + Math.max(0, Math.min(n - 1, c))];
    const PIECES = 4;
    const cells = (n - 1) / PIECES;
    const meshes = [];
    for (let pr = 0; pr < PIECES; pr++) {
      for (let pc = 0; pc < PIECES; pc++) {
        const data = gridData(cells + 1, (r, c) => at(pr * cells + r, pc * cells + c), -level.extent / 2 + pc * cells * step, -level.extent / 2 + pr * cells * step, step, 0,
          (x, z) => Math.abs(x) < level.hole / 2 && Math.abs(z) < level.hole / 2);
        if (!data) continue;
        const mesh = new Mesh(`terrain-${level.name}-${pr}${pc}`, scene);
        data.applyToMesh(mesh);
        mesh.material = mat;
        meshes.push(settle(mesh));
      }
    }
    return meshes;
  });

  // --- The valley's tiles ---
  const regionPhoto = texture(core.region.texture);
  const regionMat = material('region', regionPhoto, [-E / 2, -E / 2, 1 / E, 1 / E]);
  const tiles = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x0 = -E / 2 + i * T, z0 = -E / 2 + j * T;
      let lo = Infinity, hi = -Infinity;
      for (let r = 0; r <= PER; r++) for (let c = 0; c <= PER; c++) {
        const y = region[(j * PER + r) * RV + i * PER + c];
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      tiles.push({ i, j, x0, z0, lo, hi, name: `t${String(i).padStart(2, '0')}${String(j).padStart(2, '0')}`, meshes: {}, lod: -1, own: null, fetching: null, mat: null });
    }
  }
  /** Region heights for a tile at a stride (1: 65 a side, 2: 33). */
  const regionAt = (tile, stride) => (r, c) => region[(tile.j * PER + r * stride) * RV + tile.i * PER + c * stride];
  function meshFor(tile, lod) {
    if (tile.meshes[lod]) return tile.meshes[lod];
    const { verts, near } = LODS[lod];
    const step = T / (verts - 1);
    let get;
    if (near) {
      const s = (TV - 1) / (verts - 1), h = tile.own.heights;
      get = (r, c) => h[r * s * TV + c * s];
    } else get = regionAt(tile, PER / (verts - 1));
    const data = gridData(verts, get, tile.x0, tile.z0, step, Math.max(6, step * 2.5));
    const mesh = new Mesh(`terrain-${tile.name}-${verts}`, scene);
    data.applyToMesh(mesh);
    mesh.material = near ? tile.mat : regionMat;
    settle(mesh);
    mesh.setEnabled(false);
    tile.meshes[lod] = mesh;
    return mesh;
  }
  async function fetchOwn(tile) {
    try {
      const raw = await load(`tiles/${tile.name}.bin`);
      const photo = texture(`tiles/${tile.name}.ktx2`);
      await new Promise((resolve) => (photo.isReady() ? resolve() : photo.onLoadObservable.addOnce(resolve)));
      tile.own = { heights: decimetres(raw, TV * TV, ref), photo };
      tile.mat = material(tile.name, photo, [tile.x0, tile.z0, 1 / T, 1 / T], { close: true });
    } catch (e) {
      console.warn(e);
    } finally {
      tile.fetching = null;
    }
  }
  function release(tile) {
    for (let lod = 0; lod < REGION_LOD; lod++) {
      tile.meshes[lod]?.dispose();
      delete tile.meshes[lod];
    }
    if (tile.lod < REGION_LOD) tile.lod = -1;
    tile.mat?.dispose(false, false);
    materials.splice(materials.indexOf(tile.mat), 1);
    tile.own?.photo.dispose();
    tile.own = null;
    tile.mat = null;
  }
  /** Distance (m) from p to a tile's box. */
  const distance = (tile, p) => Math.hypot(
    Math.max(tile.x0 - p.x, 0, p.x - tile.x0 - T), Math.max(tile.lo - p.y, 0, p.y - tile.hi), Math.max(tile.z0 - p.z, 0, p.z - tile.z0 - T));

  let last = -1;
  function update(eye, time, force = false) {
    if (!force && time - last < 0.2 && time >= last) return;
    last = time;
    for (const tile of tiles) {
      const d = distance(tile, eye);
      if (!tile.own && !tile.fetching && d < FETCH) tile.fetching = fetchOwn(tile);
      if (tile.own && d > RELEASE) release(tile);
      // A little further than the threshold before coming down a level, so it doesn't flick back and forth.
      let lod = LODS.findIndex((l, k) => d < l.within * (k >= tile.lod && tile.lod >= 0 ? 1.12 : 1));
      if (LODS[lod].near && !tile.own) lod = REGION_LOD;
      if (lod === tile.lod) continue;
      const next = meshFor(tile, lod);
      next.setEnabled(true);
      tile.meshes[tile.lod]?.setEnabled(false);
      tile.lod = lod;
    }
  }

  /** The core tile at local east/north, with its own photo once fetched: { x0, z0, size, own }; null outside. */
  function tileAt(x, z) {
    if (Math.abs(x) >= E / 2 || Math.abs(z) >= E / 2) return null;
    const tile = tiles[Math.floor((z + E / 2) / T) * N + Math.floor((x + E / 2) / T)];
    return { x0: tile.x0, z0: tile.z0, size: T, own: tile.own };
  }

  /** Height above the reference (m) of the ground at local east/north, from the finest data there. */
  function groundAt(x, z) {
    if (Math.abs(x) < E / 2 && Math.abs(z) < E / 2) {
      const i = Math.min(N - 1, Math.floor((x + E / 2) / T)), j = Math.min(N - 1, Math.floor((z + E / 2) / T));
      const tile = tiles[j * N + i];
      if (tile.own) return bilinear(tile.own.heights, TV, ((x - tile.x0) / T) * (TV - 1), ((z - tile.z0) / T) * (TV - 1));
      return bilinear(region, RV, ((x + E / 2) / E) * (RV - 1), ((z + E / 2) / E) * (RV - 1));
    }
    for (let k = meta.outer.length - 1; k >= 0; k--) {
      const { extent, size } = meta.outer[k];
      if (Math.abs(x) > extent / 2 || Math.abs(z) > extent / 2) continue;
      return bilinear(outerHeights[k], size, (x / extent + 0.5) * (size - 1), (z / extent + 0.5) * (size - 1));
    }
    return 0;
  }
  return {
    tileAt,
    meta, groundAt, clock, update, outerMeshes, tiles,
    /** Inside the finely mapped valley? */
    inside: (x, z) => Math.abs(x) < E / 2 && Math.abs(z) < E / 2,
    /** The clouds' shadows (clouds.js). */
    setShade: (texture) => {
      shade = texture;
      materials.forEach((m) => m.setTexture('shade', texture));
    },
    /** Whether the tiles round a point have their own detail yet (for the first view). */
    readyAround(p) {
      return tiles.every((t) => distance(t, p) > FETCH * 0.6 || !!t.own);
    },
  };

  function settle(mesh) {
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}

function decimetres(buffer, count, ref) {
  const u = new Uint16Array(buffer);
  if (u.length !== count) throw new Error('A terrain file is incomplete.');
  const out = new Float32Array(count);
  for (let k = 0; k < count; k++) out[k] = u[k] / 10 - ref;
  return out;
}

function bilinear(h, n, u, v) {
  u = Math.max(0, Math.min(n - 1.0001, u));
  v = Math.max(0, Math.min(n - 1.0001, v));
  const a = Math.floor(u), b = Math.floor(v), tu = u - a, tv = v - b;
  const at = (r, c) => h[r * n + c];
  return (at(b, a) * (1 - tu) + at(b, a + 1) * tu) * (1 - tv) + (at(b + 1, a) * (1 - tu) + at(b + 1, a + 1) * tu) * tv;
}

/**
 * A grid of `n` x `n` vertices `step` apart from (x0, z0), heights from get(row south to north, column west to east), with
 * normals; `skirt` (m) hangs a wall down from its edges so a coarser neighbour never shows a crack. `skip(x, z)` leaves cells out.
 */
function gridData(n, get, x0, z0, step, skirt, skip) {
  const count = n * n + (skirt ? 4 * (n - 1) : 0);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const k = r * n + c;
      positions[k * 3] = x0 + c * step;
      positions[k * 3 + 1] = get(r, c);
      positions[k * 3 + 2] = z0 + r * step;
    }
  }
  const y = (r, c) => positions[(Math.max(0, Math.min(n - 1, r)) * n + Math.max(0, Math.min(n - 1, c))) * 3 + 1];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const k = r * n + c;
      const dx = (y(r, c + 1) - y(r, c - 1)) / (step * ((c > 0 && c < n - 1) ? 2 : 1));
      const dz = (y(r + 1, c) - y(r - 1, c)) / (step * ((r > 0 && r < n - 1) ? 2 : 1));
      const l = Math.hypot(dx, 1, dz);
      normals[k * 3] = -dx / l;
      normals[k * 3 + 1] = 1 / l;
      normals[k * 3 + 2] = -dz / l;
    }
  }
  const indices = [];
  // Both outer grids and their central cutouts are aligned to even cells. Span two
  // cells at a time there, keeping every sample along the seams with the next grid.
  const stride = skip ? 2 : 1;
  const hole = (r, c) => skip(x0 + (c + 1) * step, z0 + (r + 1) * step);
  for (let r = 0; r < n - 1; r += stride) {
    for (let c = 0; c < n - 1; c += stride) {
      if (skip && hole(r, c)) continue;
      const a = r * n + c, b = a + stride, d = a + n * stride, e = d + stride;
      if (skip) {
        const west = c === 0 || hole(r, c - 2), east = c === n - 3 || hole(r, c + 2);
        const south = r === 0 || hole(r - 2, c), north = r === n - 3 || hole(r + 2, c);
        if (west || east || south || north) {
          const center = a + n + 1;
          const edge = (u, v, split) => {
            if (split) indices.push(center, u, (u + v) / 2, center, (u + v) / 2, v);
            else indices.push(center, u, v);
          };
          edge(a, d, west);
          edge(d, e, north);
          edge(e, b, east);
          edge(b, a, south);
          continue;
        }
      }
      indices.push(a, d, b, b, d, e);
    }
  }
  if (!indices.length) return null;
  if (skirt) {
    // Round the edge, each edge vertex again, lower down.
    const ring = [];
    for (let c = 0; c < n - 1; c++) ring.push(c);
    for (let r = 0; r < n - 1; r++) ring.push(r * n + n - 1);
    for (let c = n - 1; c > 0; c--) ring.push((n - 1) * n + c);
    for (let r = n - 1; r > 0; r--) ring.push(r * n);
    ring.forEach((src, k) => {
      const dst = n * n + k;
      positions[dst * 3] = positions[src * 3];
      positions[dst * 3 + 1] = positions[src * 3 + 1] - skirt;
      positions[dst * 3 + 2] = positions[src * 3 + 2];
      normals.set(normals.subarray(src * 3, src * 3 + 3), dst * 3);
    });
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length], a2 = n * n + k, b2 = n * n + ((k + 1) % ring.length);
      indices.push(a, b, a2, b, b2, a2);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  return data;
}

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function valueNoise(x, y, period) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const p = (a) => ((a % period) + period) % period;
  return (hash(p(i), p(j)) * (1 - u) + hash(p(i + 1), p(j)) * u) * (1 - v) + (hash(p(i), p(j + 1)) * (1 - u) + hash(p(i + 1), p(j + 1)) * u) * v;
}

/** Blades and stalks from above, in grey (half is no change), repeating. */
function grainTexture(scene) {
  const n = 512;
  const tex = new DynamicTexture('grain', { width: n, height: n }, scene, true);
  const ctx = tex.getContext();
  // Independent, periodic detail channels. Fine grit in red, tufts in green and
  // broad patches of seed heads and dry turf in blue. Mipmaps average each back to grey.
  const field = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const at = 4 * (y*n + x);
    const noise = (k) => valueNoise(x*k/n, y*k/n, k) - 0.5;
    field.data[at] = 128 + 150*(hash(x, y) - 0.5) + 100*noise(128);
    field.data[at+1] = 128 + 148*noise(41) + 90*noise(97);
    field.data[at+2] = 128 + 130*noise(9) + 95*noise(22);
    field.data[at+3] = 255;
  }
  ctx.putImageData(field, 0, 0);
  ctx.lineCap = 'round';
  let seed = 51;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  for (let i = 0; i < 16000; i++) {
    const x = random() * n, y = random() * n, a = random() * 6.283, l = 4 + random() * 7;
    const v = Math.round(35 + 145 * (i / 16000) + random() * 40);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.58)`;
    ctx.lineWidth = 1 + random() * 1.6;
    for (const ox of x < 24 ? [0, n] : x > n - 24 ? [0, -n] : [0]) {
      for (const oy of y < 24 ? [0, n] : y > n - 24 ? [0, -n] : [0]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        ctx.stroke();
      }
    }
  }
  tex.update(true);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

/**
 * Limestone as the walls of the valley show it (Malm limestone, pale grey weathering to buff): beds a metre or two
 * thick, ledges, cracks along and across them, and the dark streaks where water runs down. Grey, half being no change;
 * red holds the rock, green how wet (dark streaks) it is. Repeats every 64 m across and 64 m up.
 */
function rockTexture(scene) {
  const n = 512;
  const data = new Uint8Array(n * n * 4);
  const fbm = (x, y, p) => { let s = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { s += a * valueNoise(x * f, y * f, p * f); f *= 2; a *= 0.5; } return s; };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n;
      // Beds: faint bands up the wall, wavy and of uneven thickness, no lines drawn between them.
      const bend = fbm(u * 3, v * 0.6, 3) * 0.12;
      const bed = (v + bend) * 7 + fbm(u * 6, v * 6, 6) * 0.6;
      const layer = bed - Math.floor(bed);
      const bedShade = 0.94 + 0.12 * hash(Math.floor(bed), 3) - 0.06 * Math.pow(Math.max(0, 1 - layer / 0.25), 2);
      // Cracks: wandering, broken lines, mostly up and down, as frost opens them; no grid.
      const c1 = Math.abs(fbm(u * 5 + fbm(u * 2, v * 7, 2) * 0.9, v * 1.3, 5) - 0.5);
      const crack = 1 - 0.3 * Math.pow(Math.max(0, 1 - c1 / 0.025), 2) * (fbm(u * 4, v * 4, 4) > 0.5 ? 1 : 0);
      // Lumpy, at several sizes.
      const lump = 0.66 + 0.68 * fbm(u * 6, v * 6, 6);
      // Water streaks: a few metres wide, starting at a ledge and fading out lower down, not curtains top to bottom.
      const sx = u * 10 + fbm(u * 2, v * 2, 2) * 1.2;
      const col = Math.floor(sx), within = sx - col;
      const runs = fbm(u * 3, v * 1.2 + col * 0.37, 3);
      const streak = hash(col, 7) > 0.6 ? Math.pow(Math.max(0, 1 - Math.abs(within - 0.5) / 0.5), 2) * Math.max(0, runs - 0.45) * 3.4 : 0;
      // Ledges: now and then a shelf where grass and bushes take hold, short and ragged.
      const ledge = fbm(u * 3, v * 0.8 + 7, 3);
      const shelfAt = Math.abs(((v + bend * 2) * 5 + ledge) % 1 - 0.5);
      const shelf = Math.max(0, 1 - shelfAt / 0.035) * Math.max(0, fbm(u * 7, v * 3 + 3, 7) - 0.52) * 6;
      const g = Math.max(0, Math.min(1, bedShade * crack * lump * 0.5));
      const i = (y * n + x) * 4;
      data[i] = Math.round(g * 255);
      data[i + 1] = Math.round(Math.min(1, streak) * 255);
      data[i + 2] = Math.round(Math.min(1, shelf) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new DynamicTexture('rock', { width: n, height: n }, scene, true);
  const ctx = tex.getContext();
  const img = ctx.createImageData(n, n);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
  tex.update(false);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

Effect.ShadersStore.soarTerrainVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 viewProjection;
uniform vec4 uvMap;
uniform float logDepth;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying float vFragmentDepth;
void main() {
  vPos = position;
  vNormal = normal;
  // The photos have north at the top, and KTX2 textures aren't flipped on upload.
  vUv = vec2((position.x - uvMap.x) * uvMap.z, 1.0 - (position.z - uvMap.y) * uvMap.w);
  gl_Position = viewProjection * vec4(position, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
#ifndef FRAG_DEPTH
  // Logarithmic depth, as everything else in the scene has it, but worked out here at the corners rather than for every
  // pixel: writing depth from a pixel shader turns off the GPU's early depth test, and then every mountain hidden behind a
  // ridge is shaded in full anyway. The ground's triangles are small for how far off they are, so the difference is tiny.
  gl_Position.z = (log2(max(1e-6, vFragmentDepth)) * logDepth - 1.0) * gl_Position.w;
#endif
}`;

Effect.ShadersStore.soarTerrainFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
uniform float time;
uniform sampler2D photo;
uniform sampler2D grain;
uniform sampler2D rock;
uniform sampler2D shade;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying float vFragmentDepth;
void main() {
  vec3 n = normalize(vNormal);
  vec3 color = texture2D(photo, vUv, ${SOFT}).rgb;
  vec3 toEye = eye - vPos;
  float d = length(toEye);
  // The woods in the photos are almost black from the air: opened up a little, as the eye does.
  color = mix(color, sqrt(max(color, 0.0)), 0.16);

  // Steep rock: the photo has only a smear here. The rock's colour is the photo's, averaged over the smear; its
  // texture is limestone's, projected from the side (two scales, so it doesn't repeat); its light is the sun's.
  float steep = 1.0 - smoothstep(0.42, 0.72, n.y);
  // Sunlit grass is warmer than the cool, shaded sides of the valley. Bring out
  // relief in the meadows while retaining the fields and roads in the photo.
  float green = smoothstep(0.012, 0.085, color.g - max(color.r, color.b)) * (1.0 - steep);
  float sunlit = max(dot(n, sunDir), 0.0);
  color *= mix(vec3(1.0), vec3(0.92, 1.01, 0.96) + vec3(0.25, 0.20, 0.04)*sunlit, green);
  if (steep > 0.0) {
    // Heavily blurred, so the smear's streaks are gone and only the wall's own colour is left.
    vec3 average = texture2D(photo, vUv, 8.0).rgb;
    average = mix(average, sqrt(max(average, 0.0)), 0.16);
    // Projected from the side it faces most, blended across the corner so no seam shows.
    vec2 w = abs(n.xz) + 0.001;
    w /= w.x + w.y;
    vec3 ra = texture2D(rock, vPos.zy / 64.0 + vec2(0.0, 0.013 * vPos.x), ${SOFT}).rgb;
    vec3 rb = texture2D(rock, vPos.xy / 64.0 + vec2(0.37, 0.013 * vPos.z), ${SOFT}).rgb;
    vec3 r1 = ra * w.x + rb * w.y;
    vec3 r2 = texture2D(rock, (abs(n.x) > abs(n.z) ? vPos.zy : vPos.xy) / 17.0 + 0.31, ${SOFT}).rgb;
    float detail = (r1.r * 2.0) * mix(1.0, r2.r * 2.0, 0.45 * (1.0 - smoothstep(200.0, 900.0, d)));
    float wet = max(r1.g, r2.g * 0.5);
    // Pale grey limestone, buff where it has weathered, dark where water runs.
    // Big patches of buff and orange where the rock has weathered or fallen away recently, as the walls show.
    float weathered = texture2D(rock, vec2(vPos.x + vPos.z, vPos.y) / 640.0 + 0.53, ${SOFT}).r * 2.0 - 1.0;
    vec3 limestone = mix(vec3(0.6, 0.6, 0.58), vec3(0.66, 0.58, 0.47), smoothstep(-0.1, 0.4, weathered));
    vec3 stone = mix(limestone, average * 1.3, 0.22) * detail;
    stone = mix(stone, stone * vec3(0.42, 0.42, 0.4), wet * 0.75);
    // Green on the ledges, as much as the wall has in the photo.
    float greenWall = smoothstep(0.0, 0.06, average.g - max(average.r, average.b) + 0.02);
    stone = mix(stone, vec3(0.16, 0.2, 0.1) * (0.8 + 0.4 * r2.r), r1.b * (0.35 + 0.65 * greenWall));
    float sun = max(dot(n, sunDir), 0.0);
    float sky = 0.5 + 0.25 * n.y;
    stone *= 0.5 * sky + 0.78 * sun;
    color = mix(color, stone, steep);
  }

  // The sunlight a cloud keeps off the ground; what's left is the sky's, bluer.
  vec2 cu = vec2(vPos.x / ${SHADE_EXTENT}.0 + 0.5, vPos.z / ${SHADE_EXTENT}.0 + 0.5);
  float clouded = min(texture2D(shade, cu).r, 1.0);
  color *= mix(vec3(1.0), vec3(0.56, 0.60, 0.68), clouded);

#ifdef CLOSE
  if (d < 580.0 && steep < 1.0) {
    // Ground-locked scales with different bearings, so proximity reveals texture
    // without repeating the same square across a field.
    vec2 uv = mat2(0.8, 0.6, -0.6, 0.8) * vPos.xz;
    vec3 pasture = texture2D(grain, uv / 34.0, ${SOFT}).rgb - 0.5;
    vec3 turf = texture2D(grain, vPos.xz / 5.3, ${SOFT}).rgb - 0.5;
    float closeUp = 1.0 - smoothstep(24.0, 150.0, d);
    float mid = 1.0 - smoothstep(160.0, 580.0, d);
    float scatter = dot(pasture.gb, vec2(0.65, 0.48)) + 0.65*turf.b;
    float textureLight = scatter*mid + dot(turf.rg, vec2(0.70, 0.75))*closeUp;
    if (d < 32.0) {
      vec3 grit = texture2D(grain, uv / 1.45, ${SOFT}).rgb - 0.5;
      textureLight += (grit.r + 0.42*grit.g)*(1.0 - smoothstep(5.0, 32.0, d));
    }
    color *= 1.0 + (1.0 - steep)*mix(0.38, 1.06, green)*textureLight;
    color += vec3(0.115, 0.056, -0.035)*green*mid*scatter;
  }
#endif
  gl_FragColor = vec4(throughAir(color, vPos), 1.0);
#ifdef FRAG_DEPTH
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
#endif
}`;


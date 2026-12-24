// The land: Jerusalem's hills as they were in AD 33 (assets-src/jerusalem/prepare_terrain.py), near and far.
// Near: 3.6 km square, a height every 4 m, cut into 450 m chunks drawn at 6 m, 18 m or 36 m by distance.
// Far: 60 km square at 200 m, with the near square cut out, out to the Judaean desert, the Dead Sea and Moab.
import { Color3, MaterialDefines, MaterialPluginBase, Mesh, MeshBuilder, StandardMaterial, Texture, VertexData } from '@babylonjs/core';

const BASE = import.meta.env.BASE_URL;

export async function loadGround() {
  const get = async (f, kind) => { const r = await fetch(`${BASE}site/${f}`); if (!r.ok) throw new Error(`${f} could not load.`); return r[kind](); };
  const [nearInfo, nearBuf, farInfo, farBuf] = await Promise.all([get('near.json', 'json'), get('near-height.bin', 'arrayBuffer'), get('far.json', 'json'), get('far-height.bin', 'arrayBuffer')]);
  const u16 = new Uint16Array(nearBuf), nh = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) nh[i] = 400 + u16[i] * 0.05;
  const grid = (heights, n, extent, [cx, cz]) => {
    const x0 = cx - extent / 2, z0 = cz - extent / 2, step = extent / (n - 1);
    return (x, z) => {
      const u = Math.max(0, Math.min(n - 1.001, (x - x0) / step)), v = Math.max(0, Math.min(n - 1.001, (z - z0) / step));
      const a = Math.floor(u), c = Math.floor(v), tu = u - a, tv = v - c, h = (r, k) => heights[r * n + k];
      return (h(c, a) * (1 - tu) + h(c, a + 1) * tu) * (1 - tv) + (h(c + 1, a) * (1 - tu) + h(c + 1, a + 1) * tu) * tv;
    };
  };
  const near = grid(nh, nearInfo.resolution, nearInfo.extent, nearInfo.centre);
  const far = grid(new Float32Array(farBuf), farInfo.resolution, farInfo.extent, farInfo.centre ?? [0, 0]);
  const [ncx, ncz] = nearInfo.centre, half = nearInfo.extent / 2;
  /** Height of the land at (x, z): the near grid, blending into the far one at its edge. */
  const at = (x, z) => {
    const e = Math.max(Math.abs(x - ncx), Math.abs(z - ncz));
    if (e >= half) return far(x, z);
    const k = Math.max(0, Math.min(1, (e - (half - 150)) / 150));
    return k > 0 ? near(x, z) * (1 - k) + far(x, z) * k : near(x, z);
  };
  return { at, near: nearInfo, far: farInfo };
}

/** Terrain meshes. `holes(x, z)` true where something else is drawn instead (the pools); `cap(x, z)` the highest the
 *  near land may come there (under the rock the tomb is cut into, so it does not show inside). */
class SplatDefines extends MaterialDefines { SPLAT = false; }

/**
 * The hills' surface from photo scans (Poly Haven CC0, assets-src/jerusalem/prepare_textures.py): short spring grass
 * (sparse_grass), red-brown terra rossa with its stones (dry_ground_rocks) and grey limestone (rock_boulder_dry), laid
 * by slope and by a broad patchwork, over the colour map of the land (which still tells field from rock from town).
 * Late March on the Mount of Olives: green-yellow grass, thinner as the slope steepens, the soil showing through in
 * patches, limestone breaking out where it is steep. Each scan is read with its footprint widened along the short side
 * (notes on flicker: far ground seen edge on), so it averages instead of crawling.
 */
class SplatPlugin extends MaterialPluginBase {
  constructor(material, maps) {
    super(material, 'Splat', 150, new SplatDefines());
    this.maps = maps; this._enable(true);
  }
  prepareDefines(defines) { defines.SPLAT = true; }
  getClassName() { return 'SplatPlugin'; }
  getSamplers(samplers) { samplers.push('splatGrass', 'splatSoil', 'splatRock'); }
  bindForSubMesh(ubo) { ubo.setTexture('splatGrass', this.maps.grass); ubo.setTexture('splatSoil', this.maps.soil); ubo.setTexture('splatRock', this.maps.rock); }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        uniform sampler2D splatGrass; uniform sampler2D splatSoil; uniform sampler2D splatRock;
        float splatHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float splatNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(splatHash(i), splatHash(i + vec2(1, 0)), f.x), mix(splatHash(i + vec2(0, 1)), splatHash(i + vec2(1, 1)), f.x), f.y);
        }
        vec3 splatRead(sampler2D t, vec2 uv, float far) {
          vec2 dx = dFdx(uv), dy = dFdy(uv); float lx = length(dx), ly = length(dy);
          // Widen the short side to at least a third of the long one.
          if (lx < ly) dx *= max(1.0, ly / 3.0 / max(lx, 1e-6)); else dy *= max(1.0, lx / 3.0 / max(ly, 1e-6));
          // Far off, where a tile of the scan is a pixel or two, the filtering still leaves a beat between the tiles and
          // the pixels (a faint grid in views over the hills): there the scan gives way to its own mean colour (its
          // last mip), and the patchwork and the colour map carry the ground.
          return mix(textureGrad(t, uv, dx, dy).rgb, textureLod(t, uv, 12.0).rgb, far);
        }`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        #ifdef SPLAT
        {
          vec2 w = vPositionW.xz;
          float far = smoothstep(220.0, 520.0, length(vPositionW - vEyePosition.xyz));
          vec3 g = splatRead(splatGrass, w / 3.1, far), so = splatRead(splatSoil, w / 4.3, far), ro = splatRead(splatRock, w / 5.7, far);
          so *= vec3(1.04, 0.92, 0.84);                                     // terra rossa
          ro *= vec3(0.78, 0.78, 0.8);                                     // weathered grey, not fresh-cut
          g *= vec3(0.76, 1.02, 1.1); g = mix(vec3(dot(g, vec3(0.3, 0.55, 0.15))), g, 0.62) * vec3(1.06, 1.0, 0.92);                                      // the scan is dry summer grass: March is greener
          // Patches: value noise at 40 m and 11 m (smooth, far coarser than a pixel, so it never sparkles).
          float n1 = splatNoise(w / 40.0), n2 = splatNoise(w / 11.0 + 7.3), n = n1 * 0.65 + n2 * 0.35;
          float slope = length(normalize(vNormalW).xz);                    // sine of the slope
          // Limestone where it steepens (over about 14 degrees) and in scattered outcrops; the soil showing in patches,
          // more on the slopes where the grass thins.
          float rockW = smoothstep(0.72, 1.08, n + slope * 0.9) * 0.75;
          float soilW = smoothstep(0.5, 0.85, n2 * 0.6 + n1 * 0.25 + slope * 0.7) * 0.8 * (1.0 - rockW);
          vec3 splat = mix(mix(g, so, soilW), ro, rockW);
          // The colour map keeps telling field from rock from town, its own green taken down.
          vec3 m = baseColor.rgb, grey = vec3(dot(m, vec3(0.3, 0.55, 0.15)));
          m = mix(grey, m, 0.45);
          baseColor.rgb = splat * mix(vec3(1.0), m / 0.44, 0.45);
        }
        #endif`,
    };
  }
}

export function buildTerrain(scene, ground, { holes = () => false, cap = () => Infinity, cuts = [] } = {}) {
  const { near: info } = ground, [cx, cz] = info.centre, E = info.extent, x0 = cx - E / 2, z0 = cz - E / 2;
  const tex = new Texture(`${BASE}site/near.jpg`, scene, false, true);
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE; tex.anisotropicFilteringLevel = 8;
  const detail = new Texture(`${BASE}tex/ground_detail.png`, scene);
  detail.uScale = detail.vScale = E / 6;
  const mat = new StandardMaterial('land-near', scene);
  mat.diffuseTexture = tex; mat.specularColor = Color3.Black();
  // Spring: green after the winter rains, but thin grass over pale limestone, not a lawn.
  mat.diffuseColor = new Color3(0.98, 0.9, 0.74);
  // Far chunks without the fine detail, which would shimmer there.
  const plain = mat.clone('land-near-far');
  const scan = (f) => { const t = new Texture(`${BASE}tex/${f}`, scene); t.anisotropicFilteringLevel = 8; return t; };
  const maps = { grass: scan('grass_albedo.jpg'), soil: scan('soil_albedo.jpg'), rock: scan('rock_albedo.jpg') };
  for (const m of [mat, plain]) new SplatPlugin(m, maps);
  mat.detailMap.texture = detail; mat.detailMap.isEnabled = true; mat.detailMap.diffuseBlendLevel = 0.4; mat.detailMap.bumpLevel = 0.5;
  const meshes = [], patches = [];
  const CH = 450, n = Math.round(E / CH);
  const chunk = (i, j, res) => {
    const ax = x0 + i * CH, az = z0 + j * CH, k = Math.round(CH / res), p = [], uv = [], idx = [];
    for (let b = 0; b <= k; b++) for (let a = 0; a <= k; a++) {
      const x = ax + (a * CH) / k, z = az + (b * CH) / k;
      p.push(x, res < 10 ? Math.min(ground.at(x, z), cap(x, z)) : ground.at(x, z), z); uv.push((x - x0) / E, (z - z0) / E);
    }
    for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
      const q = b * (k + 1) + a, mx = ax + ((a + 0.5) * CH) / k, mz = az + ((b + 0.5) * CH) / k;
      if (res < 10 && holes(mx, mz)) continue;
      // A cell a cut ([x0, x1, z0, z1]: ground something else is cut into, the tomb's forecourt) reaches into is drawn
      // again finer below, on the same planes, without the cut.
      if (res < 10 && cuts.some(([a0, a1, c0, c1]) => mx + CH / k / 2 > a0 && mx - CH / k / 2 < a1 && mz + CH / k / 2 > c0 && mz - CH / k / 2 < c1)) {
        const h = (a, b) => p[(b * (k + 1) + a) * 3 + 1];
        patches.push({ x: mx - CH / k / 2, z: mz - CH / k / 2, s: CH / k, h: [h(a, b), h(a + 1, b), h(a, b + 1), h(a + 1, b + 1)] });
        continue;
      }
      idx.push(q, q + 1, q + k + 1, q + 1, q + k + 2, q + k + 1);
    }
    // A skirt hanging from the chunk's four edges, so where it meets a chunk drawn coarser (or the far land) no crack
    // opens between them to let the sky through.
    const ring = [];
    for (let a = 0; a < k; a++) ring.push(a);
    for (let b = 0; b < k; b++) ring.push(b * (k + 1) + k);
    for (let a = k; a > 0; a--) ring.push(k * (k + 1) + a);
    for (let b = k; b > 0; b--) ring.push(b * (k + 1));
    const nor = [];
    VertexData.ComputeNormals(p, idx, nor);             // the land's own, before the skirt
    const drop = res * 0.6 + 3, s0 = p.length / 3;
    for (const q of ring) { p.push(p[q * 3], p[q * 3 + 1] - drop, p[q * 3 + 2]); uv.push(uv[q * 2], uv[q * 2 + 1]); nor.push(nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]); }
    for (let r = 0; r < ring.length; r++) {
      const a = ring[r], b = ring[(r + 1) % ring.length], c = s0 + r, d = s0 + ((r + 1) % ring.length);
      idx.push(a, b, d, a, d, c, a, d, b, a, c, d);
    }
    const m = new Mesh(`land-${i}-${j}-${res}`, scene), vd = new VertexData();
    Object.assign(vd, { positions: p, indices: idx, normals: nor, uvs: uv }); vd.applyToMesh(m);
    m.material = res < 10 ? mat : plain; m.isPickable = false; m.receiveShadows = res < 10; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
    return m;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // 8 m cells near (the model under them is 30 m), 24 m from 300 m off, 64 m from 800 m (to the chunk's centre).
    const m = chunk(i, j, 8), mid = chunk(i, j, 24), lo = chunk(i, j, 64);
    m.addLODLevel(300, mid); m.addLODLevel(800, lo);
    meshes.push(m);
  }

  // The cut cells, half a metre fine, on their own two triangles' planes (so they meet the cells round them exactly),
  // with what lies inside a cut left out.
  if (patches.length) {
    const p = [], uv = [], idx = [], F = 16;
    for (const c of patches) {
      const at = (u, v) => (u + v <= 1 ? c.h[0] + u * (c.h[1] - c.h[0]) + v * (c.h[2] - c.h[0]) : c.h[3] + (1 - u) * (c.h[2] - c.h[3]) + (1 - v) * (c.h[1] - c.h[3]));
      const base = p.length / 3;
      for (let b = 0; b <= F; b++) for (let a = 0; a <= F; a++) {
        const x = c.x + (a * c.s) / F, z = c.z + (b * c.s) / F;
        p.push(x, at(a / F, b / F), z); uv.push((x - x0) / E, (z - z0) / E);
      }
      for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) {
        const mx = c.x + ((a + 0.5) * c.s) / F, mz = c.z + ((b + 0.5) * c.s) / F;
        if (cuts.some(([a0, a1, c0, c1]) => mx > a0 && mx < a1 && mz > c0 && mz < c1)) continue;
        const q = base + b * (F + 1) + a;
        // The same diagonal as the cell's (from its +x,-z corner to its -x,+z corner), so the planes are its own.
        idx.push(q, q + 1, q + F + 1, q + 1, q + F + 2, q + F + 1);
      }
    }
    const m = new Mesh('land-cut', scene), vd = new VertexData(), nor = [];
    VertexData.ComputeNormals(p, idx, nor);
    Object.assign(vd, { positions: p, indices: idx, normals: nor, uvs: uv }); vd.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.receiveShadows = true; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
    m.addLODLevel(300, null);
    meshes.push(m);
  }

  // Far land, with the near square left out.
  const F = ground.far, FE = F.extent, FN = 121, fp = [], fuv = [], fi = [];
  for (let b = 0; b < FN; b++) for (let a = 0; a < FN; a++) {
    const x = -FE / 2 + (a * FE) / (FN - 1), z = -FE / 2 + (b * FE) / (FN - 1);
    // Sink the far ground a little under the near where they meet, so the near always wins.
    const inside = Math.abs(x - cx) < E / 2 + 300 && Math.abs(z - cz) < E / 2 + 300;
    fp.push(x, ground.at(x, z) - (inside ? 3 : 0), z); fuv.push(a / (FN - 1), b / (FN - 1));
  }
  for (let b = 0; b < FN - 1; b++) for (let a = 0; a < FN - 1; a++) {
    const x = -FE / 2 + ((a + 0.5) * FE) / (FN - 1), z = -FE / 2 + ((b + 0.5) * FE) / (FN - 1);
    if (Math.abs(x - cx) < E / 2 - 200 && Math.abs(z - cz) < E / 2 - 200) continue;
    const q = b * FN + a;
    fi.push(q, q + 1, q + FN, q + 1, q + FN + 1, q + FN);
  }
  const farMesh = new Mesh('land-far', scene), fvd = new VertexData(), fn = [];
  VertexData.ComputeNormals(fp, fi, fn);
  Object.assign(fvd, { positions: fp, indices: fi, normals: fn, uvs: fuv }); fvd.applyToMesh(farMesh);
  const ft = new Texture(`${BASE}site/far.jpg`, scene, false, true); ft.wrapU = ft.wrapV = Texture.CLAMP_ADDRESSMODE;
  const fm = new StandardMaterial('land-far', scene); fm.diffuseTexture = ft; fm.specularColor = Color3.Black(); fm.diffuseColor = new Color3(0.98, 0.9, 0.74);
  farMesh.material = fm; farMesh.isPickable = false; farMesh.freezeWorldMatrix();
  // The Dead Sea at its Roman level, -395 m (today about -435 m).
  const sea = MeshBuilder.CreateGround('dead-sea', { width: 12000, height: 30000, subdivisions: 1 }, scene);
  sea.position.set(24000, F.deadSea ?? -395, -17000);
  const sm = new StandardMaterial('dead-sea', scene);
  sm.diffuseColor = Color3.FromHexString('#4f7480'); sm.specularColor = Color3.FromHexString('#8aa0a8'); sm.specularPower = 64;
  sea.material = sm; sea.isPickable = false; sea.freezeWorldMatrix();
  return { meshes: [...meshes, farMesh, sea], material: mat };
}

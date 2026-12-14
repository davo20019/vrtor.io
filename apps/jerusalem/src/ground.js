// The land: Jerusalem's hills as they were in AD 33 (assets-src/jerusalem/prepare_terrain.py), near and far.
// Near: 3.6 km square, a height every 4 m, cut into 450 m chunks drawn at 6 m, 18 m or 36 m by distance.
// Far: 60 km square at 200 m, with the near square cut out, out to the Judaean desert, the Dead Sea and Moab.
import { Color3, Mesh, MeshBuilder, StandardMaterial, Texture, VertexData } from '@babylonjs/core';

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
export function buildTerrain(scene, ground, { holes = () => false, cap = () => Infinity } = {}) {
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
  mat.detailMap.texture = detail; mat.detailMap.isEnabled = true; mat.detailMap.diffuseBlendLevel = 0.4; mat.detailMap.bumpLevel = 0.5;
  const meshes = [];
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
      idx.push(q, q + 1, q + k + 1, q + 1, q + k + 2, q + k + 1);
    }
    const m = new Mesh(`land-${i}-${j}-${res}`, scene), vd = new VertexData(), nor = [];
    VertexData.ComputeNormals(p, idx, nor);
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

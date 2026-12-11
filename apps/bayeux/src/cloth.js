// The cloth: 32 lengths of photograph, bent along the case. The photograph's full detail comes in for the lengths you
// are near, and goes again when you have walked on, or the headset's memory would not hold it.
import { Color3, HemisphericLight, Mesh, PBRMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import { BOTTOM, L, TOP, at } from './path.js';

const N = 32;

export function createCloth(scene, base) {
  // The case's lamps are above the cloth, over its whole length: light from overhead, so the wool throws its shadow down.
  const light = new HemisphericLight('case', new Vector3(0, 1, 0), scene);
  light.diffuse = Color3.FromHexString('#fff0d8').toLinearSpace();
  light.groundColor = Color3.FromHexString('#4a3a26').toLinearSpace();
  light.specular = Color3.Black();
  const tiles = [];
  for (let k = 0; k < N; k++) {
    const s0 = (k * L) / N, s1 = ((k + 1) * L) / N;
    const bent = s1 > 33.9 && s0 < 40.2;
    const steps = bent ? 22 : 1;
    const pos = [], nor = [], uv = [], ind = [];
    for (let i = 0; i <= steps; i++) {
      const p = at(s0 + ((s1 - s0) * i) / steps);
      pos.push(p.x, BOTTOM, p.z, p.x, TOP, p.z);
      nor.push(p.nx, 0, p.nz, p.nx, 0, p.nz);
      uv.push(i / steps, 1, i / steps, 0);               // the photograph's top row first, as KTX2 stores it
      if (i) { const a = 2 * (i - 1); ind.push(a, a + 2, a + 3, a, a + 3, a + 1); }
    }
    const mesh = new Mesh(`paint_${k}`, scene);
    const vd = new VertexData();
    Object.assign(vd, { positions: pos, normals: nor, uvs: uv, indices: ind });
    vd.applyToMesh(mesh);
    mesh.freezeWorldMatrix();
    const mat = new PBRMaterial(`cloth_${k}`, scene);
    mat.metallic = 0;
    mat.roughness = 1;
    mat.metallicF0Factor = 0;
    mat.environmentIntensity = 0;
    mesh.material = mat;
    tiles.push({ key: String(k).padStart(2, '0'), mid: (s0 + s1) / 2, half: (s1 - s0) / 2, mesh, mat, lo: null, hi: null, normal: null, loading: false });
  }
  light.includedOnlyMeshes = tiles.map((t) => t.mesh);

  const texture = (file, linear) => new Promise((resolve, reject) => {
    const t = new Texture(`${base}scan/${file}?v=1`, scene, {
      noMipmap: false, invertY: false, gammaSpace: !linear, onLoad: () => resolve(t), onError: (_, e) => reject(e ?? new Error(file)),
    });
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
  });
  async function sharpen(t) {
    t.loading = true;
    try {
      [t.hi, t.normal] = await Promise.all([texture(`tile_${t.key}_hi.ktx2`), texture(`tile_${t.key}_normal.ktx2`, true)]);
      t.mat.albedoTexture = t.hi;
      t.mat.bumpTexture = t.normal;
      t.mat.invertNormalMapX = t.mat.invertNormalMapY = true;
    } finally { t.loading = false; }
  }
  function soften(t) {
    t.mat.albedoTexture = t.lo;
    t.mat.bumpTexture = null;
    t.hi.dispose();
    t.normal.dispose();
    t.hi = t.normal = null;
  }
  return {
    tiles, light,
    loadStart: (said) => {
      let n = 0;
      return Promise.all(tiles.map(async (t) => { t.lo = await texture(`tile_${t.key}_lo.ktx2`); t.mat.albedoTexture = t.lo; said(++n / N); }));
    },
    /** Detail for the nearest length within reach (s: where you are along the cloth, d: how far from it). */
    check(s, d) {
      const far = (t) => Math.hypot(Math.max(0, Math.abs(t.mid - s) - t.half), d);
      for (const t of tiles) if (t.hi && !t.loading && far(t) > 5) soften(t);
      if (tiles.some((t) => t.loading)) return null;
      const next = tiles.filter((t) => !t.hi && far(t) < 2.2).sort((a, b) => far(a) - far(b))[0];
      return next ? sharpen(next) : null;
    },
    levels: () => tiles.filter((t) => t.hi).map((t) => t.key).join(','),
  };
}

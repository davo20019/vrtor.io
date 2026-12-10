// A painted surface: a photograph cut into tiles on planes of the work's real size, each with the relief read from it
// (assets-src/art/paint.py). It starts with small tiles; a tile's full photograph loads when you come near it.
import { Mesh, PBRMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';

/**
 * `size` [w, h] metres; `grid` [cols, rows]; `base` the folder of the tiles; `near` (m) when the full photograph loads.
 * Returns { root, tiles, loadStart(), check(eye), busy(), at(fx, fy) }. The face is at the root's z = 0, towards -z.
 */
export function createPainting(scene, { name, size: [W, H], grid: [cols, rows], base, v = '1', near = 1.6, relief = 1, roughness = 0.55, f0 = 0.5, coat = null }) {
  const root = new TransformNode(name, scene);
  const tiles = [];
  const tw = W / cols, th = H / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r}${c}`;
      const x0 = -W / 2 + c * tw, y1 = H / 2 - r * th;
      const mesh = new Mesh(`paint_${key}`, scene);
      const vd = new VertexData();
      vd.positions = [x0, y1 - th, 0, x0 + tw, y1 - th, 0, x0 + tw, y1, 0, x0, y1, 0];
      vd.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
      vd.uvs = [0, 1, 1, 1, 1, 0, 0, 0]; // the photograph's top row first, as KTX2 stores it
      vd.indices = [0, 1, 2, 0, 2, 3];
      vd.applyToMesh(mesh);
      mesh.parent = root;
      mesh.receiveShadows = true;
      const mat = new PBRMaterial(`paint_${key}`, scene);
      mat.metallic = 0;
      mat.roughness = roughness;
      mat.metallicF0Factor = f0;
      if (coat) {
        mat.clearCoat.isEnabled = true;
        mat.clearCoat.intensity = coat.intensity;
        mat.clearCoat.roughness = coat.roughness;
        mat.clearCoat.indexOfRefraction = 1.5;
      }
      mat.backFaceCulling = true;
      mesh.material = mat;
      tiles.push({ key, mesh, mat, level: '', loading: false });
    }
  }
  const texture = (file, linear = false) => new Promise((resolve, reject) => {
    const t = new Texture(`${base}${file}?v=${v}`, scene, {
      noMipmap: false, invertY: false, gammaSpace: !linear,
      onLoad: () => resolve(t), onError: (_, e) => reject(e ?? new Error(file)),
    });
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
  });
  async function use(t, level) {
    if (t.loading || t.level === level) return;
    t.loading = true;
    try {
      const color = await texture(`tile_${t.key}_${level}.ktx2`);
      const old = t.mat.albedoTexture;
      t.mat.albedoTexture = color;
      old?.dispose();
      t.level = level;
    } finally { t.loading = false; }
  }
  async function useRelief(t) {
    const n = await texture(`tile_${t.key}_normal.ktx2`, true);
    n.level = relief;
    t.mat.bumpTexture = n;
    // The maps are glTF's (+Y up the picture) on planes whose v runs down.
    t.mat.invertNormalMapX = true;
    t.mat.invertNormalMapY = true;
  }
  return {
    root, tiles,
    async loadStart() {
      await Promise.all(tiles.map((t) => use(t, 'lo')));
      await Promise.all(tiles.map((t) => useRelief(t).catch((e) => console.warn('[gallery] relief', t.key, e))));
    },
    /** Loads the full photograph of the nearest tile within reach that doesn't have it yet. */
    check(eye) {
      if (tiles.some((t) => t.loading)) return null;
      let best = null, bd = near;
      for (const t of tiles) {
        if (t.level !== 'lo') continue;
        const bb = t.mesh.getBoundingInfo().boundingBox;
        const d = Vector3.Distance(eye, Vector3.Clamp(eye, bb.minimumWorld, bb.maximumWorld));
        if (d < bd) { bd = d; best = t; }
      }
      return best ? use(best, 'hi') : null;
    },
    waiting: () => tiles.some((t) => t.loading || t.level === 'lo'),
    levels: () => tiles.map((t) => t.level).join(','),
    /** The place of a point of the picture (fractions from its top left) in the world. */
    at(fx, fy) {
      return Vector3.TransformCoordinates(new Vector3((fx - 0.5) * W, (0.5 - fy) * H, 0), root.computeWorldMatrix(true));
    },
  };
}

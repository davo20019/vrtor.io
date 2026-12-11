// A picture frame built from its moulding's section, for frames that move.
import { Color3, Mesh, PBRMaterial, VertexData } from '@babylonjs/core';

/**
 * prof: [[out, forward, kind]], from the opening (w x h) outwards, metres; forward is towards -z (or +z with back).
 * A strip takes the kind of its second point: mats[kind]. Returns one mesh per kind.
 */
export function frameMeshes(scene, name, w, h, prof, mats, { back = false } = {}) {
  const s = back ? -1 : 1;
  const strips = {};
  const ring = ([o, f]) => [[-w / 2 - o, -h / 2 - o], [w / 2 + o, -h / 2 - o], [w / 2 + o, h / 2 + o], [-w / 2 - o, h / 2 + o]].map(([x, y]) => [x, y, -f * s]);
  for (let k = 0; k + 1 < prof.length; k++) {
    const a = ring(prof[k]), b = ring(prof[k + 1]);
    const st = (strips[prof[k + 1][2]] ??= { positions: [], indices: [] });
    for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4, n = st.positions.length / 3;
      st.positions.push(...a[c], ...a[d], ...b[d], ...b[c]);
      const q = [n, n + 3, n + 2, n, n + 2, n + 1];
      st.indices.push(...(back ? q.reverse() : q));
    }
  }
  return Object.entries(strips).map(([kind, st]) => {
    const m = new Mesh(`${name}-${kind}`, scene);
    const vd = new VertexData();
    vd.positions = st.positions;
    vd.indices = st.indices;
    vd.normals = [];
    VertexData.ComputeNormals(vd.positions, vd.indices, vd.normals);
    vd.applyToMesh(m);
    m.material = mats[kind];
    m.isPickable = false;
    return m;
  });
}

export function paintMaterial(scene, name, color, { roughness = 0.5, metallic = 0 } = {}) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(color).toLinearSpace();
  m.roughness = roughness;
  m.metallic = metallic;
  return m;
}

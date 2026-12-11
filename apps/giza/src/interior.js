// The inside of the Great Pyramid. Where things are comes from the survey (interior-layout.js); the stone itself, block
// by block with the lamps' light already worked out on it, is made ahead by assets-src/giza/interior and fetched here
// (tex/in_model.bin), since tracing that light takes minutes. Stands here: loading it, showing only the rooms that can
// be seen from where you are, and the switch between today's electric lamps and a torch in the dark.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { interiorMaterials } from './interior-material.js';
import { lamps, low, spaces } from './interior-layout.js';

export { coreFaceZ } from './interior-layout.js';
export { interiorMaterials };

/** The parts drawn, by zone, and the stone each is of: build.mjs makes the same list. */
const PARTS = {
  gallery: ['lime'], modern: ['wood'], king: ['granite', 'lime'], queen: ['lime'], down: ['lime', 'rough'], asc: ['lime', 'granite'],
  tunnel: ['rough'], campbell: ['rough', 'granite', 'marks'], davison: ['granite'], nfc: ['rough'],
};
/** From each zone, which others can be seen into. */
const SEEN = {
  down: ['down', 'tunnel', 'asc'], tunnel: ['tunnel', 'down', 'asc'], asc: ['asc', 'tunnel', 'gallery', 'queen'],
  gallery: ['gallery', 'asc', 'queen', 'king'], queen: ['queen', 'gallery', 'asc'], king: ['king', 'gallery'],
  campbell: ['campbell'], davison: ['davison'], nfc: ['nfc'],
};
const ZONE = {
  descending: 'down', lower: 'down', 'dead end': 'down', 'subterranean chamber': 'down', "Al-Ma'mun's tunnel": 'tunnel',
  ascending: 'asc', 'Grand Gallery': 'gallery', "queen's passage": 'queen', "queen's chamber": 'queen', 'low passage': 'king',
  antechamber: 'king', "King's Chamber": 'king', "Campbell's chamber": 'campbell', "Davison's chamber": 'davison',
  'North Face Corridor': 'nfc',
};

export function buildInterior(scene, mats = interiorMaterials(scene)) {
  const engine = scene.getEngine();
  if (!mats.state) mats = interiorMaterials(scene);
  const meshes = [], byName = {};
  for (const [zone, list] of Object.entries(PARTS)) for (const mat of list) {
    const m = new Mesh(`inside-${zone}-${mat}`, scene);
    m.material = mats[mat];
    m.isPickable = false;
    m.freezeWorldMatrix();
    m.applyFog = false;
    m.metadata = { zone };
    meshes.push(m);
    byName[`${zone}-${mat}`] = m;
  }
  const floor = new Mesh('inside-floors', scene);
  floor.isVisible = false;
  floor.isPickable = true;
  floor.freezeWorldMatrix();

  const torch = new PointLight('torch', Vector3.Zero(), scene);
  torch.diffuse = new Color3(1, 0.62, 0.3);
  torch.specular = torch.diffuse;
  torch.range = 11;
  torch.intensity = 3.6;
  // Only the stone in here, which reads it itself: nothing outside takes any notice of it, nor has to be recompiled.
  torch.includedOnlyMeshes = [...meshes];
  torch.setEnabled(false);
  mats.state.torch = torch;

  /** Carry a torch through the dark (true) or leave today's electric lamps on (false). */
  function setTorch(on) {
    torch.setEnabled(on);
    mats.state.lamps = on ? 0 : 1;
    mats.state.faint = on ? [0.0011, 0.0011, 0.0013] : [0, 0, 0];
  }
  /** Today's boards, handrails and lamps: shown or not. */
  let modern = true;
  function setModern(on) {
    modern = on;
    byName['modern-wood'].setEnabled(on);
  }

  // ---------------------------------------------------------------- only the rooms you can see into

  const inBox = (p, sp, m) => {
    if (sp.box) return p.x > sp.box[0] - m && p.x < sp.box[3] + m && p.y > sp.box[1] - m && p.y < sp.box[4] + m && p.z > sp.box[2] - m && p.z < sp.box[5] + m;
    const dx = sp.b[0] - sp.a[0], dy = sp.b[1] - sp.a[1], dz = sp.b[2] - sp.a[2];
    const L = Math.hypot(dx, dz) || 1;
    const t = ((p.x - sp.a[0]) * dx + (p.z - sp.a[2]) * dz) / (L * L);
    if (t * L < -m || t * L > L + m) return false;
    const y = sp.a[1] + dy * t;
    return Math.abs((p.x - sp.a[0]) * dz - (p.z - sp.a[2]) * dx) / L < sp.w / 2 + m && p.y > y - m && p.y < y + sp.h + m;
  };
  let tick = 0;
  scene.onBeforeRenderObservable.add(() => {
    if (tick++ % 8) return;
    const p = scene.activeCamera?.globalPosition;
    if (!p) return;
    const near = (m) => spaces.filter((sp) => ZONE[sp.name] && inBox(p, sp, m));
    // Or a head just through a wall, or at the mouth of the tunnel; or, right outside, what shows through the ways in.
    let at = near(0.6);
    if (!at.length) at = near(2.5);
    const seen = new Set(at.length ? at.flatMap((sp) => SEEN[ZONE[sp.name]]) : SEEN.tunnel);
    for (const m of meshes) m.isVisible = m.metadata.zone === 'modern' ? at.length > 0 : seen.has(m.metadata.zone);
  });

  // ---------------------------------------------------------------- the stone, when it arrives

  const ready = (async () => {
    const pending = {};
    scene.addPendingData(pending);
    try {
      const buf = await (await fetch('./tex/in_model.bin')).arrayBuffer();
      const n = new DataView(buf).getUint32(4, true);
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
      const base = 8 + n;
      for (const d of head.meshes) {
        const m = d.name === 'floors' ? floor : byName[d.name];
        if (!m) continue;
        const q = new Uint16Array(buf, base + d.p, d.verts * 3);
        const pos = new Float32Array(d.verts * 3);
        for (let i = 0; i < pos.length; i++) pos[i] = d.min[i % 3] + (q[i] / 65535) * d.size[i % 3];
        m.setVerticesData(VertexBuffer.PositionKind, pos);
        if (d.n !== undefined) {
          const bytes = (kind, Type, at, size, type) => m.setVerticesBuffer(new VertexBuffer(engine, new Type(buf, base + at, d.verts * size), kind, { size, type, normalized: true }));
          bytes(VertexBuffer.NormalKind, Int8Array, d.n, 4, VertexBuffer.BYTE);
          bytes(VertexBuffer.TangentKind, Int8Array, d.t, 4, VertexBuffer.BYTE);
          bytes('tint', Uint8Array, d.c, 4, VertexBuffer.UNSIGNED_BYTE);
          bytes('bake', Uint8Array, d.b, 4, VertexBuffer.UNSIGNED_BYTE);
          bytes('dom', Int8Array, d.d, 4, VertexBuffer.BYTE);
          const uvq = new Int16Array(buf, base + d.uv, d.verts * 2), uv = new Float32Array(d.verts * 2);
          for (let i = 0; i < uv.length; i++) uv[i] = (uvq[i] / 32767) * d.uv1;
          m.setVerticesData(VertexBuffer.UVKind, uv);
        }
        m.setIndices(new Uint16Array(buf, base + d.i, d.index));
        m.refreshBoundingInfo();
      }
      setModern(modern);
    } finally {
      scene.removePendingData(pending);
    }
  })();

  return { meshes, floor, spaces, low, lamps, torch, setTorch, setModern, ready, materials: mats };
}

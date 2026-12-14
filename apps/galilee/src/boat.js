// The boat (assets-src/galilee/boat.py): its materials, the sail, rigging, oars and steering oars, and how it moves
// on the waves. Other boats (Mark 4:36: "Other small boats were also with him") are copies of it.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, SceneLoader, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { createSoftLines } from '@vrtor/xr-shell';

const BASE = import.meta.env.BASE_URL;
const V = (x, y, z) => new Vector3(x, y, z);
/** Baseline below the water (m): draught loaded, an estimate (boat.md: roughly 0.35 to 0.45 m). */
export const DRAUGHT = 0.42;

export async function loadBoat(scene) {
  const hull = await fetch(`${BASE}boat/hull.json`).then((r) => r.json());
  const res = await SceneLoader.ImportMeshAsync('', `${BASE}boat/`, 'boat.glb', scene);
  const parts = {};
  for (const m of res.meshes) if (m.name && m.getTotalVertices?.() > 0) parts[m.name] = m;
  const tex = (f) => { const t = new Texture(`${BASE}boat/${f}`, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE); t.anisotropicFilteringLevel = 8; return t; };
  const pitch = new StandardMaterial('pitch', scene);
  pitch.diffuseTexture = tex('pitch.jpg');
  pitch.bumpTexture = tex('pitch_n.png'); pitch.bumpTexture.level = 0.6;
  pitch.specularColor = new Color3(0.12, 0.11, 0.1); pitch.specularPower = 24;
  const wood = new StandardMaterial('wood', scene);
  wood.diffuseTexture = tex('wood.jpg');
  wood.specularColor = new Color3(0.04, 0.04, 0.04); wood.specularPower = 16;
  const sack = new StandardMaterial('sack', scene);
  sack.diffuseTexture = tex('linen.jpg'); sack.diffuseColor = new Color3(0.62, 0.5, 0.36);
  sack.specularColor = Color3.Black();
  const linen = new StandardMaterial('linen', scene);
  linen.diffuseTexture = tex('linen.jpg');
  linen.backFaceCulling = false; linen.twoSidedLighting = true;
  linen.specularColor = Color3.Black();
  const byName = { pitch, wood, sack };
  for (const m of Object.values(parts)) {
    m.material = byName[m.material?.name] ?? wood;
    m.isPickable = false;
  }
  for (const m of res.meshes) { m.setParent(null); }
  res.meshes.filter((m) => !m.getTotalVertices?.()).forEach((m) => m.dispose());
  return { hull, parts, materials: { pitch, wood, sack, linen } };
}

// Brails: lines sewn to the sail's front through rings, running from its foot up over the yard and aft to the deck;
// hauled, they gather the cloth up under the yard in soft bunches between them (Migdal mosaic; Roman reliefs; the
// Kyrenia II and Ginosar museum replicas). Five here (estimate for a 4.8 m sail).
const BRAILS = [0.1, 0.3, 0.5, 0.7, 0.9];

/** A point on the sail's front at s (0..1 across) and r (0 at the yard, 1 at the foot), in the sail's frame. */
function sailPoint(w, h, belly, folds, t, s, r) {
  const x = (s - 0.5) * w;
  // drawn up at each brail, sagging between them
  const ph = (s - 0.1) / 0.2, bay = Math.floor(ph), sag = Math.pow(Math.sin(Math.PI * (ph - bay)), 2);
  const uneven = 0.65 + 0.7 * ((Math.sin(bay * 12.9898 + 3.1) * 43758.5453) % 1 + 1) % 1;   // no two bunches alike
  const hang = h * (1 - folds * (0.3 - 0.3 * sag * uneven));
  const y = -r * hang;
  const bell = Math.sin(Math.PI * s) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, r * 1.1 + 0.05)));
  const flutter = Math.sin(t * 7 + s * 9 + r * 5) * 0.03 * belly;
  // the gathered cloth: a soft roll forward of the yard, and a few vertical creases where the brails pull it in
  const bunch = folds * Math.sin(Math.PI * r) * (0.1 + 0.06 * sag);
  const crease = folds * 0.025 * Math.sin((x * 2 * Math.PI) / 0.6) * Math.sin(Math.PI * r);
  return [x, y, bell * belly + flutter + bunch + crease];
}

/** A sail `w` wide hanging `h` under the yard, bellied forward by `belly`; brailed (`folds` 1), gathered up. */
function sailGeometry(w, h, belly, folds, t) {
  const NX = 48, NY = 10, p = [], uv = [], idx = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const s = i / NX, r = j / NY;
    p.push(...sailPoint(w, h, belly, folds, t, s, r));
    uv.push(s * w / 1.2, r * Math.max(h, 0.5) / 1.2);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { p, uv, idx };
}

/**
 * One boat: rest (where it lies, heading), motion (heave, pitch, roll about a pivot), the gear on it. `full` adds the
 * rigging lines (only on the boat you are in).
 */
export function createBoat(scene, kit, root, { name = 'boat', full = true } = {}) {
  const { hull, parts, materials } = kit;
  const rest = new TransformNode(`${name}-rest`, scene);
  rest.parent = root;
  const motion = new TransformNode(`${name}-motion`, scene);
  motion.parent = rest;
  motion.rotationQuaternion = new Quaternion();
  const body = new TransformNode(`${name}-body`, scene);
  body.parent = motion;
  const mid = hull.mid;
  const clone = (m, parent) => {
    const c = full && name === 'boat' ? m : m.createInstance(`${name}-${m.name}`);
    if (c !== m) c.isPickable = false;
    c.parent = parent;
    return c;
  };
  for (const k of ['hull_pitch', 'hull_wood', 'sandbags']) clone(parts[k], body);
  // mast, yard and sail
  const mastNode = new TransformNode(`${name}-mast`, scene); mastNode.parent = body; mastNode.position.z = hull.mast.u - mid;
  clone(parts.mast, mastNode).position.set(0, 0, 0);
  const yardNode = new TransformNode(`${name}-yard`, scene); yardNode.parent = mastNode;
  const sail = new Mesh(`${name}-sail`, scene);
  sail.material = materials.linen; sail.isPickable = false;
  sail.parent = mastNode; sail.position.set(0, hull.mast.yardY - 0.05, 0.08);
  const SAIL_W = 4.8, SAIL_H = 3.1;                    // estimates (spec.md)
  const sailVd = new VertexData();
  let sailState = { h: SAIL_H, belly: 0.5, folds: 0 }, sailTarget = { ...sailState }, sailT = 0;
  const drawSail = (t) => {
    const g = sailGeometry(SAIL_W, sailState.h, sailState.belly, sailState.folds, t);
    sailVd.positions = g.p; sailVd.indices = g.idx; sailVd.uvs = g.uv;
    const normals = []; VertexData.ComputeNormals(g.p, g.idx, normals); sailVd.normals = normals;
    sailVd.applyToMesh(sail, true);
  };
  drawSail(0);
  // oars at the tholes; steering oars at the stern quarters, lashed at the caprail about 0.9 m from the stern
  const oars = hull.tholes.map((t, i) => {
    const pivot = new TransformNode(`${name}-oar${i}`, scene); pivot.parent = body;
    pivot.position.set(t.x, t.y + 0.06, t.z);
    const o = clone(parts.oar, pivot); o.position.set(0, 0, 0); o.rotationQuaternion = null;
    o.scaling.x = t.side;                              // outboard on each side
    return { pivot, side: t.side, mesh: o };
  });
  const rudders = [1, -1].map((side) => {
    const pivot = new TransformNode(`${name}-rudder${side}`, scene); pivot.parent = body;
    const u = 1.05, sb = hull.sheer.reduce((b, s) => (Math.abs(s[0] - u) < Math.abs(b[0] - u) ? s : b));
    pivot.position.set(side * (sb[2] + 0.05), sb[1] + 0.05, u - mid);
    // loom up and forward to the helmsman's hands, blade trailing aft and down (Migdal mosaic, ancient practice)
    pivot.rotation.x = 0.62; pivot.rotation.z = side * 0.1;
    const r = clone(parts.rudder, pivot); r.position.set(0, -0.3, 0); r.rotationQuaternion = null; r.rotation.set(Math.PI, 0, 0);
    return pivot;
  });
  let lines = null;
  // Rigging as the reconstruction has it (Charlton 1992; the Migdal mosaic): forestay and backstay, halyard,
  // braces from the yard's ends aft, sheets from the sail's lower corners, and the brails down the sail's front.
  const linePoints = () => {
    const mh = hull.mast.height, yy = hull.mast.yardY, mz = hull.mast.u - mid;
    const yaw = yardNode.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw);
    const onSail = (s, r) => {
      const [x, y, z] = sailPoint(SAIL_W, sailState.h, sailState.belly, sailState.folds, sailT, s, r);
      const zz = z + 0.03;                              // just in front of the cloth
      return V(x * c + zz * sn, yy - 0.05 + y, mz + 0.08 - x * sn + zz * c);
    };
    const yend = (s) => V(c * s * 2.55, yy, mz - sn * s * 2.55);
    const stemHead = V(0, 1.84, 8.93 - mid), sternHead = V(0, 2.05, 0.3 - mid);
    const side = (s, u) => { const sb = hull.sheer.reduce((b, x) => (Math.abs(x[0] - u) < Math.abs(b[0] - u) ? x : b)); return V(s * sb[2], sb[1], u - mid); };
    const out = [
      [V(0, mh, mz), V(0, (mh + stemHead.y) / 2 + 0.25, (mz + stemHead.z) / 2), stemHead],   // forestay
      [V(0, mh, mz), V(0, (mh + sternHead.y) / 2 + 0.25, (mz + sternHead.z) / 2), sternHead], // backstay
      [yend(1), side(1, 1.3)], [yend(-1), side(-1, 1.3)],                                   // braces
      [V(0.07, mh - 0.1, mz), V(0.07, (mh + 1.0) / 2, mz), V(0.07, 1.0, mz)],                  // halyard down the mast
    ];
    // sheets: taut when the sail is set; brailed up, they are cast off and coiled, so drawn as nothing (zero length).
    // Every line keeps its point count: createSoftLines' update() needs the same layout each frame.
    for (const k of [-1, 1]) {
      const a = onSail(k < 0 ? 0 : 1, 1);
      out.push([a, sailState.folds < 0.5 ? side(k, 2.7) : a.clone()]);
    }
    for (const s of BRAILS) out.push([onSail(s, 0), onSail(s, 0.33), onSail(s, 0.66), onSail(s, 1)]);
    return out;
  };
  if (full) {
    lines = createSoftLines(scene, `${name}-rig`, linePoints(), { color: new Color3(0.16, 0.13, 0.1), alpha: 0.9, width: 0.9 });
    lines.mesh.parent = body;
    lines.mesh.alwaysSelectAsActiveMesh = true;
  }
  sail.rotationQuaternion = null;
  rest.getChildMeshes(false).forEach((m) => { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; });

  // motion: spring-damper on heave, pitch and roll, driven by the sea under the hull (storm.md: heave and pitch
  // periods 1.2 to 2 s, roll 2.5 to 3.5 s, lightly damped)
  const st = { heave: 0, heaveV: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, yaw: 0 };
  const pivot = V(0, 1.0, 2.5);
  let rowT = 0, rowing = 0, oarMode = 'shipped', heel = 0, sailYaw = 0;
  const local = (x, y, z) => Vector3.TransformCoordinates(V(x, y, z), rest.getWorldMatrix().multiply(Matrix.Invert(root.getWorldMatrix())));

  function step(dt, sea, list, t) {
    // sample the sea at the bow, stern and both sides amidships (lake frame)
    const bow = local(0, 0, 3.4), stern = local(0, 0, -3.2), port = local(-1.05, 0, -0.6), stbd = local(1.05, 0, -0.6), ctr = local(0, 0, 0);
    const h = (p) => sea.height(p.x, p.z, list);
    const hb = h(bow), hs = h(stern), hp = h(port), hst = h(stbd), hc = h(ctr);
    const heaveT = (hb + hs + hp + hst + 2 * hc) / 6;
    // in the storm she labours: running before a steep following sea a small boat rolls hard and plunges her bow
    // into the back of the wave ahead (storm.md: pitch 5 to 10 deg, peaks 15 to 20; roll 5 to 12)
    const rough = sea.storm;
    const pitchT = Math.atan2(hb - hs, 6.6) * (0.85 + 0.45 * rough);
    const rollT = Math.atan2(hst - hp, 2.1) * (0.9 + 0.6 * rough) + rough * 0.07 * Math.sin(t * 0.61) * Math.sin(t * 0.23 + 1.0);
    const spring = (k, v, target, w, z) => { const a = w * w * (target - st[k]) - 2 * z * w * st[v]; st[v] += a * dt; st[k] += st[v] * dt; };
    spring('heave', 'heaveV', heaveT, (2 * Math.PI) / 1.5, 0.55);
    spring('pitch', 'pitchV', pitchT, (2 * Math.PI) / 1.6, 0.45);
    spring('roll', 'rollV', rollT + heel, (2 * Math.PI) / 3.0, 0.18);
    st.yaw = Math.sin(t * 0.37) * 0.05 * sea.storm + Math.sin(t * 0.11) * 0.01;
    // motion about the pivot: q = rotation, position = pivot - q*pivot + heave
    const q = Quaternion.RotationYawPitchRoll(st.yaw, -st.pitch, st.roll);
    motion.rotationQuaternion.copyFrom(q);
    const rp = pivot.applyRotationQuaternion(q);
    motion.position.set(pivot.x - rp.x, pivot.y - rp.y + st.heave - DRAUGHT, pivot.z - rp.z);
    // sail
    for (const k of ['h', 'belly', 'folds']) sailState[k] += (sailTarget[k] - sailState[k]) * Math.min(1, dt * 0.9);
    yardNode.rotation.y += (sailYaw - yardNode.rotation.y) * Math.min(1, dt);
    sail.rotation.y = yardNode.rotation.y;
    sailT = t;
    drawSail(t);
    lines?.update(linePoints());
    // oars
    rowT += dt * (rowing > 0 ? (2 * Math.PI) / 2.2 : 0);
    for (const o of oars) {
      let sweep = 0, dip = 0;
      if (oarMode === 'row') { sweep = Math.sin(rowT) * 0.42; dip = (Math.cos(rowT) > 0 ? 0.12 : -0.05) - 0.15; }
      else if (oarMode === 'out') { sweep = 0.35; dip = -0.14; }
      if (oarMode === 'shipped') { o.pivot.rotation.set(0, -o.side * Math.PI / 2 + o.side * 0.05, 0); o.pivot.position.y = 0.95 - 0.5; o.mesh.position.x = o.side * -0.1; }
      else { o.pivot.rotation.set(0, o.side * sweep, -o.side * (0.28 + dip)); o.mesh.position.x = 0; }
    }
  }
  return {
    rest, motion, body, sail, rudders, oars, pivot, state: st,
    step,
    /** Gear: sail 'set' | 'brailed', oars 'shipped' | 'row' | 'out', heel (rad, + to starboard), yard brace (rad). */
    setGear({ sail: s, oars: o, heel: hl = 0, brace = 0 }) {
      if (s === 'set') sailTarget = { h: SAIL_H, belly: 0.55, folds: 0 };
      if (s === 'brailed') sailTarget = { h: 0.55, belly: 0.05, folds: 1 };
      if (o) {
        oarMode = o; rowing = o === 'row' ? 1 : 0;
        if (o === 'shipped') oars.forEach((x) => { x.pivot.position.y = 0.9; });
        else oars.forEach((x, i) => { x.pivot.position.y = kit.hull.tholes[i].y + 0.06; });
      }
      heel = hl; sailYaw = brace;
    },
    snapGear() { sailState = { ...sailTarget }; drawSail(0); },
    /** Lake-frame matrix of the hull (for keeping the lake's water out of it). */
    lakeMatrix() { return body.getWorldMatrix().multiply(Matrix.Invert(root.getWorldMatrix())); },
    place(x, z, headingDeg) {
      rest.position.set(x, 0, z);
      rest.rotation.y = (headingDeg * Math.PI) / 180;
      st.heave = st.pitch = st.roll = 0; st.heaveV = st.pitchV = st.rollV = 0;
    },
  };
}

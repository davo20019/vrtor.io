// The Antechamber's contents where they lay, as the 1:10 plan of Hall and Hauser (Griffith Institute, Carter MSS
// i.G.11) draws them and Harry Burton photographed them in 1922-23; sizes from Carter's object cards (Griffith
// Institute transcriptions), cross-checked with the Cairo catalogue figures where those exist. Plan coordinates are
// (E, N): metres east of the west wall and north of the south wall, which are this scene's x and z.
//
// The shapes are built from those sizes in simple solids. What is measured: each object's overall size, where it
// stood and which way it faced. What is simplified: the carving of the animal heads and the statues' faces, the
// inlay and painted scenes, the chariots' openwork and harness.
import { Mesh, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { Builder, V, box, cyl, ellipsoid, lathe, spline, torus, tube, noise3 } from './geo.js';
import { ROOM } from './plan.js';

const deg = (d) => (d * Math.PI) / 180;

export function buildFurniture(scene, mats) {
  const F = new Builder();
  const labels = [];  // what the captions say, and where
  const blockers = []; // footprints for walking: [x0, z0, x1, z1]
  const nodes = [];
  const node = (x, y, z, ry = 0, parent = null, rx = 0, rz = 0) => {
    const n = new TransformNode('n', scene);
    if (parent) n.parent = parent;
    n.position.set(x, y, z); n.rotation.set(rx, ry, rz);
    n.computeWorldMatrix(true);
    nodes.push(n);
    return n;
  };
  /** Bake `mesh` into the `key` part, placed in `parent`'s frame. */
  const put = (key, mesh, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tile = 0) => {
    mesh.parent = parent; mesh.position.set(x, y, z);
    if (!mesh.rotationQuaternion) mesh.rotation.set(rx, ry, rz);
    F.absorb(key, mesh, tile);
  };
  const label = (x, y, z, title, en, h = 0.6) => labels.push({ x, y, z, h, title, en });

  couches(scene, F, node, put, label, blockers);
  statues(scene, F, node, put, label, blockers);
  chariots(scene, F, node, put, label, blockers);
  smalls(scene, F, node, put, label, blockers);

  const meshes = F.build(scene, mats, 'f');
  nodes.forEach((n) => n.dispose());
  return { meshes: Object.values(meshes), labels, blockers };
}

// ------------------------------------------------------------------------------------------------ the three couches
// Card 35 (lion), 73 (cow, Mehet-weret), 137 (hippopotamus, Ammut). Each comes apart in four: two animal sides, a bed
// that hooks on, and an open pedestal coated with black resin. Heads to the north. The bodies' tops stand about 0.98 m
// up: the cards give the tail tops (lion 157, tail rising 58 above the body; cow 144, tail 45.8 above it), and the
// hippopotamus's withers 105. Beds 181 long, 91.5 wide (card 35), "curved to receive occupant", with a foot panel 43
// high bearing djed and tyet signs.
const COUCHES = [
  { kind: 'hippo', no: 137, z0: 0.88, z1: 2.70, head: 1.34, len: 2.365 },
  { kind: 'cow', no: 73, z0: 3.12, z1: 4.93, head: 1.79, len: 2.2 },
  { kind: 'lion', no: 35, z0: 5.35, z1: 7.10, head: 1.34, len: 2.3 },
];
const BODY = 0.98, PED = 0.1, XC = 0.675;

function couches(scene, F, node, put, label, blockers) {
  for (const c of COUCHES) {
    const L = c.z1 - c.z0;
    const root = node(XC, 0, c.z0);
    // Pedestal: an open frame of square rails.
    for (const x of [-0.6, 0.6]) put('resin', box(scene, 0.07, PED, L), root, x, PED / 2, L / 2);
    for (const z of [0.035, L - 0.035]) put('resin', box(scene, 1.27, PED, 0.07), root, 0, PED / 2, z);
    // Two animals, facing north, one each side of the bed.
    for (const side of [-1, 1]) animal(scene, put, node(side * 0.53, 0, 0, 0, root), c, L, side);
    // The bed: a gilded frame, sagging 3 cm in the middle, and its foot panel.
    const bed = node(0, BODY, (L - 1.81) / 2 + 0.02, 0, root);
    bedFrame(scene, put, bed, 1.81, 0.915, c.kind === 'cow' ? 'gilt' : 'gilt');
    put('gilt', box(scene, 0.915, 0.43, 0.03), bed, 0, 0.215, 0.015);
    for (const x of [-0.3, 0, 0.3]) put('blue', box(scene, 0.2, 0.3, 0.008), bed, x, 0.23, 0.033);
    for (const x of [-0.3, 0, 0.3]) put('gilt', box(scene, 0.06, 0.24, 0.012), bed, x, 0.23, 0.04);
    blockers.push([0, c.z0 - 0.05, 1.32, c.z1 + 0.05]);
  }
  label(1.25, 1.2, 1.8, 'Couch with hippopotamus heads (Carter 137)', 'The southernmost of the three gilded couches: hippopotamus heads with ivory teeth and a red tongue, a crocodile tail. 1.34 m high, 2.36 m long. Under its head end, wrapped in linen, the golden throne.');
  label(1.25, 1.4, 4.0, 'Couch with cow heads (Carter 73)', 'The cow of the sky, Mehet-weret, gold spotted with blue trefoils, a sun disc between her horns. Under it, 48 white boxes of food for the king. Carter saw it straight ahead through the hole.');
  label(1.25, 1.2, 6.2, 'Couch with lion heads (Carter 35)', 'Lionesses with crystal eyes and blue glass tear marks. 1.56 m high at the tail. Piled on it, an ebony bed with bows and staves; under it, chests and two black shrines.');
}

function bedFrame(scene, put, bed, L, W, key) {
  const pos = [], nrm = [], uv = [], idx = [];
  const nx = 6, nz = 14;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = -W / 2 + (W * i) / nx, z = (L * j) / nz;
    const sag = -0.03 * Math.sin((Math.PI * j) / nz) * Math.sin((Math.PI * i) / nx);
    pos.push(x, sag + 0.03, z); nrm.push(0, 1, 0); uv.push(x * 4, z * 4);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const m = new Mesh('bed', scene);
  const vd = new VertexData(); vd.positions = pos; vd.normals = nrm; vd.uvs = uv; vd.indices = idx;
  vd.applyToMesh(m);
  put(key, m, bed);
  // Side rails and end rails of the frame, 4 cm thick, 12 wide (card 35).
  for (const x of [-W / 2, W / 2]) put(key, box(scene, 0.05, 0.08, L), bed, x, 0, L / 2);
  put(key, box(scene, W, 0.08, 0.05), bed, 0, 0, L);
}


function animal(scene, put, a, c, L, side) {
  const body = c.kind === 'cow' ? 'cow' : 'gilt';
  const zf = L - 0.13, zb = 0.13;
  // Legs, from the pedestal up to the body: tapering, a paw (lion, hippopotamus: "feline legs") or a hoof (cow).
  for (const z of [zb, zf]) {
    put(body, tube(scene, [V(0, BODY - 0.08, z), V(0, 0.55, z + 0.01), V(0, PED + 0.07, z)], (t) => 0.05 - 0.018 * t), a);
    if (c.kind === 'cow') put('blue', cyl(scene, 0.04, 0.06, 14, 0.035), a, 0, PED + 0.03, z);
    else put('gilt', ellipsoid(scene, 0.045, 0.035, 0.07), a, 0, PED + 0.035, z + 0.03);
  }
  // The body: long and thin, "curiously attenuated", 12 by 13 cm.
  put(body, tube(scene, [V(0, BODY - 0.065, zb - 0.06), V(0, BODY - 0.065, zf + 0.04)], 0.064, { tess: 10 }), a);
  // Neck and head.
  const neckTop = c.kind === 'cow' ? V(0, 1.38, L + 0.12) : c.kind === 'lion' ? V(0, 1.13, L + 0.1) : V(0, 1.1, L + 0.05);
  put(body, tube(scene, spline([V(0, BODY - 0.06, zf), V(0, BODY + 0.08, zf + 0.08), neckTop]), (t) => 0.085 - 0.025 * t), a);
  const h = node2(scene, a, neckTop);
  if (c.kind === 'lion') lionHead(scene, put, h);
  if (c.kind === 'cow') cowHead(scene, put, h);
  if (c.kind === 'hippo') hippoHead(scene, put, h);
  // Tail.
  if (c.kind === 'lion' || c.kind === 'cow') {
    const rise = c.kind === 'lion' ? 0.58 : 0.46;
    const path = spline([V(0, BODY - 0.04, zb - 0.06), V(0, BODY + rise * 0.45, zb - 0.2), V(0, BODY + rise * 0.92, zb - 0.12), V(0, BODY + rise, zb + 0.04), V(0, BODY + rise * 0.82, zb + 0.16)], 5);
    put(body, tube(scene, path, (t) => 0.028 - 0.012 * t, { tess: 8 }), a);
  } else {
    // A crocodile's tail, heavy at the root, curling down behind.
    const path = spline([V(0, BODY - 0.05, zb - 0.05), V(0, BODY - 0.15, zb - 0.25), V(0, 0.55, zb - 0.3), V(0, 0.35, zb - 0.22)], 5);
    put('gilt', tube(scene, path, (t) => 0.05 - 0.04 * t, { tess: 8 }), a);
  }
}
function node2(scene, parent, p) {
  const n = new TransformNode('h', scene); n.parent = parent; n.position.copyFrom(p); n.computeWorldMatrix(true); return n;
}

function lionHead(scene, put, h) {
  put('gilt', ellipsoid(scene, 0.11, 0.115, 0.12), h, 0, 0.09, 0.02);
  put('gilt', ellipsoid(scene, 0.07, 0.065, 0.09), h, 0, 0.05, 0.13);
  // A ruff of fur round the face.
  put('gilt', torus(scene, 0.1, 0.03, 20), h, 0, 0.08, 0.05, deg(80), 0, 0);
  for (const s of [-1, 1]) {
    put('gilt', cyl(scene, 0.035, 0.06, 10, 0.005), h, s * 0.07, 0.2, -0.02, 0, 0, -s * 0.4);
    put('crystal', ellipsoid(scene, 0.018, 0.012, 0.01, 10), h, s * 0.045, 0.11, 0.115);
    put('blue', box(scene, 0.008, 0.05, 0.008), h, s * 0.05, 0.075, 0.12, 0, 0, -s * 0.2);   // tear marks, blue glass
  }
  put('blue', ellipsoid(scene, 0.022, 0.016, 0.014, 10), h, 0, 0.08, 0.215);               // nose, blue glass
}
function cowHead(scene, put, h) {
  put('cow', ellipsoid(scene, 0.085, 0.1, 0.1), h, 0, 0.06, 0.0);
  put('cow', tube(scene, [V(0, 0.07, 0.02), V(0, 0.0, 0.16), V(0, -0.08, 0.28)], (t) => 0.075 - 0.02 * t), h);
  for (const s of [-1, 1]) {
    // Lyre horns of blue paste, the sun disc between them.
    const p = spline([V(s * 0.05, 0.13, 0), V(s * 0.15, 0.17, 0), V(s * 0.17, 0.27, 0), V(s * 0.12, 0.37, 0), V(s * 0.06, 0.41, 0)], 4);
    put('blue', tube(scene, p, (t) => 0.022 - 0.014 * t, { tess: 8 }), h);
    put('cow', ellipsoid(scene, 0.03, 0.05, 0.012, 10), h, s * 0.1, 0.11, -0.01, 0, 0, s * 0.7);   // ears
    put('eye', ellipsoid(scene, 0.016, 0.012, 0.01, 10), h, s * 0.065, 0.08, 0.075);
  }
  put('gilt', cyl(scene, 0.1, 0.02, 24), h, 0, 0.32, 0, deg(90), 0, 0);
}
function hippoHead(scene, put, h) {
  put('gilt', ellipsoid(scene, 0.12, 0.13, 0.13), h, 0, 0.12, 0);
  // Open jaws: upper and lower, ivory teeth, the tongue stained red.
  put('gilt', ellipsoid(scene, 0.105, 0.07, 0.19), h, 0, 0.1, 0.2, deg(-8), 0, 0);
  put('gilt', ellipsoid(scene, 0.095, 0.05, 0.17), h, 0, 0.0, 0.17, deg(18), 0, 0);
  put('tongue', ellipsoid(scene, 0.06, 0.02, 0.12), h, 0, 0.035, 0.17, deg(10), 0, 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      put('ivory', cyl(scene, 0.012, 0.045, 8, 0.002), h, s * (0.07 - i * 0.008), 0.055, 0.32 - i * 0.05, deg(180), 0, 0);
      put('ivory', cyl(scene, 0.011, 0.04, 8, 0.002), h, s * (0.065 - i * 0.008), 0.045, 0.29 - i * 0.05, deg(-20), 0, 0);
    }
    put('eye', ellipsoid(scene, 0.022, 0.016, 0.012, 10), h, s * 0.08, 0.2, 0.1);
    put('gilt', ellipsoid(scene, 0.03, 0.04, 0.015, 10), h, s * 0.08, 0.26, 0.0);
  }
  // Mane down the back of the head and neck.
  put('gilt', ellipsoid(scene, 0.04, 0.12, 0.14), h, 0, 0.15, -0.12);
}

// ------------------------------------------------------------------------------------------------ the guardians
// Cards 22 and 29: wooden figures 173 cm high on bases 99 x 34 x 17; "facing each other like sentinels" (Carter) across
// the sealed door, each turned a little out towards the room. Flesh black resin; headdress, collar, armlets, kilt and
// sandals gilded; a gilt mace in the right hand, a gilt staff about 168 cm long in the left. 22 (east) wears the nemes;
// 29 (west) is usually described with the khat (bag) headdress. Proportions follow the Egyptian 18-square grid.
function statues(scene, F, node, put, label, blockers) {
  const S = [
    { no: 29, x: 0.835, z: 7.54, face: 90 + 12, headdress: 'khat' },
    { no: 22, x: 2.96, z: 7.615, face: 270 - 12, headdress: 'nemes' },
  ];
  for (const s of S) {
    const base = node(s.x, 0, s.z, deg(s.face < 180 ? 90 : 270));
    put('resin', box(scene, 0.34, 0.17, 0.99), base, 0, 0.085, 0);
    const f = node(0, 0.17, 0, deg(s.face - (s.face < 180 ? 90 : 270)), base);
    figure(scene, put, f, s.headdress, node);
    blockers.push([s.x - 0.55, s.z - 0.25, s.x + 0.55, ROOM.l]);
  }
  label(0.84, 1.6, 7.4, 'The king as guardian (Carter 29)', 'One of two life-size figures of the king in black and gold at the Burial Chamber door: wood coated with black resin, gilded headdress, collar, kilt and sandals, a mace and a staff. 1.90 m with its base.');
  label(2.96, 1.6, 7.45, 'The king as guardian (Carter 22)', 'Its twin across the doorway, wearing the striped nemes headdress. Carter: "facing each other like sentinels, gold kilted, gold sandalled, armed with mace and staff".');
}

function figure(scene, put, f, headdress, node) {
  // Heights above the sole (m), the figure 1.73 overall.
  const knee = 0.5, hem = 0.6, waist = 1.03, shoulder = 1.4, chin = 1.47, eye = 1.57;
  // Legs: left forward.
  for (const [s, dz] of [[1, 0.2], [-1, -0.17]]) {
    const hip = V(s * 0.085, waist - 0.12, dz * 0.08), k = V(s * 0.08, knee, dz * 0.55), ank = V(s * 0.075, 0.085, dz);
    put('resin', tube(scene, [hip, k], (t) => 0.078 - 0.022 * t, { tess: 12 }), f);
    put('resin', tube(scene, [k, ank], (t) => 0.056 - 0.024 * t, { tess: 12 }), f);
    put('resin', ellipsoid(scene, 0.045, 0.04, 0.12), f, s * 0.075, 0.04, dz + 0.06);
    put('gilt', box(scene, 0.095, 0.012, 0.27), f, s * 0.075, 0.006, dz + 0.06);
  }
  // The kilt: a gilded wrap from the waist to above the knee, its stiff front apron spreading forward (55 cm).
  put('gilt', lathe(scene, [[0, hem], [0.2, hem], [0.17, waist - 0.12], [0.15, waist], [0, waist]], { tess: 20, scaleX: 1.05, scaleZ: 0.82 }), f);
  put('gilt', tube(scene, [V(0, waist - 0.05, 0.05), V(0, hem + 0.02, 0.33)], (t) => 0.03 + 0.07 * t, { tess: 4 }), f);
  put('gilt', cyl(scene, 0.155, 0.06, 20), f, 0, waist + 0.01, 0);
  // Torso, neck, head.
  put('resin', lathe(scene, [[0, waist], [0.15, waist], [0.17, 1.2], [0.23, shoulder - 0.05], [0.18, shoulder + 0.02], [0, shoulder + 0.03]], { tess: 20, scaleZ: 0.55 }), f);
  put('resin', cyl(scene, 0.055, 0.1, 14), f, 0, shoulder + 0.05, 0.01);
  put('resin', ellipsoid(scene, 0.078, 0.105, 0.095), f, 0, eye - 0.02, 0.02);
  put('resin', ellipsoid(scene, 0.016, 0.03, 0.02, 8), f, 0, eye - 0.04, 0.11);
  for (const s of [-1, 1]) {
    put('eye', ellipsoid(scene, 0.016, 0.009, 0.008, 10), f, s * 0.033, eye, 0.098);
    put('gilt', box(scene, 0.035, 0.006, 0.006), f, s * 0.033, eye + 0.022, 0.1);
  }
  // Broad collar of eight rows, and the pectoral.
  put('gilt', lathe(scene, [[0.06, 0.03], [0.21, -0.01], [0.21, -0.03], [0.06, 0.01]], { tess: 24, scaleZ: 0.6 }), f, 0, shoulder - 0.02, 0.0);
  put('gilt', box(scene, 0.08, 0.07, 0.015), f, 0, 1.25, 0.1);
  // Headdress.
  if (headdress === 'nemes') {
    put('gilt', ellipsoid(scene, 0.11, 0.1, 0.115), f, 0, eye + 0.06, -0.005);
    put('gilt', box(scene, 0.25, 0.22, 0.05), f, 0, eye - 0.1, -0.08, deg(8), 0, 0);
    for (const s of [-1, 1]) put('gilt', box(scene, 0.06, 0.2, 0.025), f, s * 0.1, shoulder - 0.02, 0.06);
  } else {
    put('gilt', ellipsoid(scene, 0.105, 0.1, 0.115), f, 0, eye + 0.055, -0.01);
    put('gilt', ellipsoid(scene, 0.09, 0.07, 0.1), f, 0, eye - 0.05, -0.08);
  }
  put('bronze', tube(scene, spline([V(0, eye + 0.08, 0.1), V(0, eye + 0.13, 0.12), V(0, eye + 0.1, 0.13)], 3), 0.008, { tess: 6 }), f);
  // Arms: the right hangs with the mace, the left reaches forward to the staff.
  const r = [V(-0.215, shoulder - 0.04, 0), V(-0.235, 1.12, -0.02), V(-0.22, 0.87, 0.03)];
  put('resin', tube(scene, r.slice(0, 2), (t) => 0.048 - 0.008 * t, { tess: 10 }), f);
  put('resin', tube(scene, r.slice(1), (t) => 0.04 - 0.012 * t, { tess: 10 }), f);
  put('resin', ellipsoid(scene, 0.035, 0.05, 0.04), f, -0.22, 0.83, 0.04);
  put('gilt', tube(scene, [V(-0.22, 0.86, -0.08), V(-0.22, 0.8, 0.3)], 0.012, { tess: 6 }), f);
  put('gilt', ellipsoid(scene, 0.04, 0.035, 0.055), f, -0.22, 0.79, 0.33);
  const l = [V(0.215, shoulder - 0.04, 0), V(0.24, 1.13, 0.1), V(0.23, 1.05, 0.3)];
  put('resin', tube(scene, l.slice(0, 2), (t) => 0.048 - 0.008 * t, { tess: 10 }), f);
  put('resin', tube(scene, l.slice(1), (t) => 0.04 - 0.012 * t, { tess: 10 }), f);
  put('resin', ellipsoid(scene, 0.035, 0.045, 0.045), f, 0.23, 1.04, 0.33);
  put('gilt', cyl(scene, 0.011, 1.68, 8), f, 0.23, 0.84, 0.34);
  for (const p of [r[0], l[0]]) put('gilt', torus(scene, 0.05, 0.01, 16), f, p.x * 1.05, 1.25, p.z + (p.x > 0 ? 0.05 : 0));
  for (const p of [V(-0.22, 0.9, 0.025), V(0.235, 1.08, 0.26)]) put('gilt', torus(scene, 0.04, 0.008, 16), f, p.x, p.y, p.z, deg(70), 0, 0);
}

// ------------------------------------------------------------------------------------------------ the chariots
// "The rest of the south wall and the whole of the east, as far as the entrance doorway, were taken up by the parts of
// no fewer than four chariots" (Carter). Axles sawn through to get them down the passage, wheels stacked in the middle
// of the heap, 122 "perched precariously upon a heap of dismounted wheels" (card). Bodies about 1.02 to 1.05 wide,
// 0.75 to 0.78 high, floors 0.44 to 0.46 deep; poles 2.43; wheels 0.94 to 0.97 across with six spokes. How each lay is
// read from the plan and Burton's p0037 to p0045 and is approximate.
function chariots(scene, F, node, put, label, blockers) {
  const wheel = (key, n) => {
    put(key, torus(scene, 0.47, 0.028, 40), n, 0, 0, 0, deg(90), 0, 0);
    put(key, cyl(scene, 0.065, 0.385, 14), n, 0, 0, 0, deg(90), 0, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      put(key, cyl(scene, 0.017, 0.41, 8, 0.013), n, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0, 0, 0, a - Math.PI / 2);
    }
  };
  const body = (key, n, w = 1.02, hgt = 0.76) => {
    // Floor: a D-shaped frame with its woven floor; the siding rises to a rail 0.75 up at the front.
    const N = 14, floor = [], top = [];
    for (let i = 0; i <= N; i++) {
      const t = -Math.PI / 2 + (i / N) * Math.PI;
      const x = Math.sin(t) * w / 2, z = Math.cos(t) * 0.44;
      floor.push(V(x, 0, z));
      top.push(V(x * 0.98, 0.25 + (hgt - 0.25) * Math.cos(t) ** 0.7, z * 0.96));
    }
    put('leather', box(scene, w * 0.95, 0.03, 0.42), n, 0, 0, 0.2);
    put(key, tube(scene, floor, 0.025, { tess: 8 }), n);
    put(key, tube(scene, top, 0.022, { tess: 8 }), n);
    for (let i = 1; i < N; i += 2) put(key, tube(scene, [floor[i], top[i]], 0.016, { tess: 6 }), n);
    // Gilded panels across the front of the state chariots.
    if (key === 'chariot') {
      for (let i = 4; i < N - 4; i++) {
        const a = floor[i], b = floor[i + 1], c = top[i];
        const p = box(scene, Vector3.Distance(a, b) + 0.01, (c.y - 0.05) * 0.85, 0.012);
        put('chariot', p, n, (a.x + b.x) / 2, c.y * 0.47, (a.z + b.z) / 2 + 0.005, 0, Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2, 0);
      }
    }
    // The pole, rising to the yoke; the axle sawn off short.
    put('wood', tube(scene, spline([V(0, -0.02, 0.4), V(0, -0.05, 1.2), V(0, 0.15, 2.0), V(0, 0.4, 2.4)], 4), 0.035, { tess: 8 }), n);
    put('wood', cyl(scene, 0.035, 0.9, 10), n, 0, -0.04, 0.05, 0, 0, deg(90));
  };
  // Wheels, in groups against each other and the east wall (plan N 0.9 to 3.4, E 2.2 to 3.45).
  const W = [
    ['chariot', 3.25, 0.5, 2.95, 90, -14], ['chariot', 3.05, 0.49, 2.72, 96, -22],      // 131 with 132
    ['chariot', 3.27, 0.49, 1.95, 88, -12], ['chariot', 3.08, 0.48, 1.78, 84, -20], ['chariot', 2.86, 0.47, 1.62, 78, -28], // 133, 134, 136
    ['chariot', 2.05, 0.47, 1.05, 30, 20],                                               // 143 on chariot 120
    ['wood', 3.2, 0.49, 0.62, 100, -16], ['wood', 3.0, 0.48, 0.48, 110, -24],            // 144, 145
  ];
  for (const [key, x, y, z, yaw, lean] of W) wheel(key, node(x, y, z, deg(yaw), null, 0, deg(lean)));
  // Bodies: 122 on the wheel stack, 120 on its side at the south end, 121 up-ended in the corner, 161 by the south wall.
  body('chariot', node(2.55, 0.92, 2.25, deg(200), null, deg(-25), deg(35)));
  body('chariot', node(1.95, 0.45, 0.75, deg(150), null, deg(10), deg(80)));
  body('chariot', node(2.95, 0.65, 0.35, deg(250), null, deg(-60), deg(10)), 1.0, 0.72);
  body('wood', node(1.75, 0.35, 0.3, deg(95), null, deg(5), deg(-12)), 1.05, 0.7);
  blockers.push([1.3, 0, ROOM.w, 3.45]);
  label(2.5, 1.2, 2.6, 'Four chariots (Carter 120, 121, 122, 161)', 'Taken apart to get them down the passage: axles sawn in two, wheels stacked, bodies overturned by the robbers. Two are gilded state chariots. Wheels 94 to 97 cm across, six spokes each.', 0.9);
}

// ------------------------------------------------------------------------------------------------ everything else
function smalls(scene, F, node, put, label, blockers) {
  const at = (x, z, yaw = 0, y = 0) => node(x, y, z, deg(yaw));
  const vase = (key, n, h, top, belly, foot, y = 0) => put(key, lathe(scene, [[0, 0], [foot, 0], [foot * 0.8, h * 0.08], [belly, h * 0.45], [top * 0.7, h * 0.85], [top, h], [top * 0.85, h], [0, h * 0.9]], { tess: 20 }), n, 0, y, 0);
  const chest = (key, n, L, W, H, lid = 'flat', lidKey = key) => {
    put(key, box(scene, W, H * 0.8, L), n, 0, H * 0.4, 0);
    if (lid === 'flat') put(lidKey, box(scene, W + 0.02, H * 0.2, L + 0.02), n, 0, H * 0.9, 0);
    if (lid === 'round') put(lidKey, cyl(scene, W / 2, L, 20), n, 0, H * 0.8, 0, deg(90), 0, 0);
    if (lid === 'gable') { const g = box(scene, W * 0.72, W * 0.72, L); put(lidKey, g, n, 0, H * 0.8, 0, 0, 0, deg(45)); }
  };

  // ---- Under the cow couch: 48 white ovoid boxes of food (62), on a reed mat, four layers (plan N 3.25-4.85, E 0.2-1.15).
  put('reed', box(scene, 1.1, 0.01, 1.65), at(0.675, 4.05), 0, 0.005, 0);
  let k = 0;
  for (let layer = 0; layer < 4; layer++) {
    const n = [13, 13, 12, 10][layer];
    for (let i = 0; i < n; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 0.32 + col * 0.33 + (layer % 2) * 0.1 + noise3(i, layer, 1) * 0.04;
      const z = 3.36 + row * 0.33 + (layer % 2) * 0.14 + noise3(i, layer, 2) * 0.04;
      if (z > 4.85 || x > 1.15) continue;
      const box1 = ellipsoid(scene, 0.13, 0.095, 0.16, 12); // flattened ovoids, lying long side out, as Burton shows them
      put('white', box1, at(x, z, 12 * noise3(i, layer, 5)), 0, 0.1 + layer * 0.18, 0, deg(8 * noise3(i, layer, 3)), 0, deg(8 * noise3(i, layer, 4)));
      k++;
    }
  }

  // ---- On the cow couch: the white bed 80 (181.5 x 68 x 63.1), "obviously not in original position", askew, with the
  // ebony and rush chair 82 balanced on it.
  const bed80 = node(0.6, BODY + 0.02, 4.0, deg(-12), null, deg(4), deg(-6));
  put('white', box(scene, 0.68, 0.05, 1.815), bed80, 0, 0.35, 0);
  for (const [x, z] of [[-0.3, -0.85], [0.3, -0.85], [-0.3, 0.85], [0.3, 0.85]]) put('white', box(scene, 0.05, 0.33, 0.05), bed80, x, 0.17, z);
  put('white', box(scene, 0.68, 0.3, 0.03), bed80, 0, 0.5, -0.9);
  const chair82 = node(0.15, 0.4, 0.2, deg(25), bed80, deg(-12));
  put('ebony', box(scene, 0.45, 0.04, 0.42), chair82, 0, 0.42, 0);
  for (const [x, z] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) put('ebony', box(scene, 0.035, 0.42, 0.035), chair82, x, 0.21, z);
  put('reed', box(scene, 0.42, 0.45, 0.03), chair82, 0, 0.66, -0.2);

  // ---- On the lion couch: the ebony bed 47 (184.5 x 90, 75.5 high at the foot) with bows and staves 48 criss-cross.
  const bed47 = node(0.675, BODY + 0.02, 6.2, deg(3));
  put('ebony', box(scene, 0.9, 0.05, 1.845), bed47, 0, 0.36, 0);
  for (const [x, z] of [[-0.42, -0.88], [0.42, -0.88], [-0.42, 0.88], [0.42, 0.88]]) put('ebony', box(scene, 0.05, 0.36, 0.05), bed47, x, 0.18, z);
  put('ebony', box(scene, 0.9, 0.4, 0.03), bed47, 0, 0.58, -0.92);
  put('gilt', box(scene, 0.6, 0.25, 0.01), bed47, 0, 0.58, -0.94);
  for (let i = 0; i < 14; i++) {
    put(i % 3 ? 'wood' : 'gilt', cyl(scene, 0.012, 1.4 + (i % 4) * 0.15, 6), bed47, -0.35 + (i * 0.05), 0.42 + (i % 3) * 0.02, -0.1 + noise3(i, 0, 1) * 0.3, deg(90), deg(-20 + 40 * noise3(i, 1, 1)), 0);
  }
  // Between bed 47 and the couch: the gilt and faience casket 44 (48.8 x 33.9 x 32.6), lid askew.
  const c44 = node(0.75, BODY + 0.04, 6.85, deg(12));
  chest('gilt', c44, 0.488, 0.339, 0.326, 'flat', 'gilt');

  // ---- Under the lion couch: chest 32 (83 x 60.5 x 63.5, ebony, ivory and red wood), the two black shrines 37 and 38
  // on sleds (about 32 wide, 65 deep, 81 high, doors to the east), the child's chair 39 (71 high) under the tail end.
  chest('redwood', at(0.45, 6.55, 0), 0.83, 0.605, 0.635, 'flat', 'ebony');
  for (const [x, z] of [[1.0, 6.05], [1.02, 5.62]]) {
    const n = at(x, z, 90);
    put('resin', box(scene, 0.29, 0.04, 0.82), n, 0, 0.02, 0);
    put('resin', box(scene, 0.3, 0.68, 0.62), n, 0, 0.38, 0);
    put('resin', box(scene, 0.36, 0.06, 0.68), n, 0, 0.75, 0);
    put('gilt', box(scene, 0.012, 0.012, 0.6), n, 0, 0.72, 0.31);
  }
  const c39 = at(0.45, 5.6, 80);
  put('ebony', box(scene, 0.37, 0.03, 0.39), c39, 0, 0.32, 0);
  for (const [x, z] of [[-0.16, -0.17], [0.16, -0.17], [-0.16, 0.17], [0.16, 0.17]]) put('ebony', box(scene, 0.03, 0.32, 0.03), c39, x, 0.16, z);
  put('ebony', box(scene, 0.37, 0.38, 0.025), c39, 0, 0.52, -0.18);

  // ---- In front of the lion couch: the long hinged box 50 (136 x 36 x 49 on its legs), lying north-south.
  const b50 = at(1.5, 5.7, 0);
  put('ebony', box(scene, 0.36, 0.3, 1.36), b50, 0, 0.34, 0);
  put('white', box(scene, 0.3, 0.2, 1.2), b50, 0, 0.34, 0.0);
  for (const [x, z] of [[-0.15, -0.62], [0.15, -0.62], [-0.15, 0.62], [0.15, 0.62]]) put('redwood', box(scene, 0.04, 0.19, 0.04), b50, x, 0.095, z);
  blockers.push([1.3, 4.95, 1.75, 6.45]);

  // ---- Between the lion and the cow couches: the carved calcite vases 57 to 61 (52.9, 65.5, 36.9, 50.2, 61.0 high).
  const V5 = [[0.3, 5.12, 0.655, 0.09, 0.14, 0.08], [0.6, 5.05, 0.529, 0.07, 0.12, 0.07], [0.88, 5.18, 0.61, 0.08, 0.13, 0.08], [1.12, 5.08, 0.502, 0.08, 0.12, 0.07], [0.45, 5.25, 0.369, 0.06, 0.1, 0.06]];
  for (const [x, z, h, t, b, f] of V5) vase('calcite', at(x, z), h, t, b, f);

  // ---- In front of the cow couch, south to north: stool 83 (46.5 x 30, 34.5 high), white box 68, papyrus stool 66
  // (50 x 44, 38 high), ebony and red box 54 (55.5 x 39 x 39). All at E 1.35 to 1.80.
  const s83 = at(1.57, 2.83, 0);
  put('ebony', box(scene, 0.3, 0.04, 0.465), s83, 0, 0.33, 0);
  for (const [x, z] of [[-0.12, -0.2], [0.12, -0.2], [-0.12, 0.2], [0.12, 0.2]]) put('ivory', box(scene, 0.03, 0.31, 0.03), s83, x, 0.155, z);
  chest('white', at(1.57, 3.3, 8), 0.4, 0.34, 0.36, 'gable');
  const s66 = at(1.57, 4.1, 0);
  put('reed', box(scene, 0.44, 0.04, 0.5), s66, 0, 0.36, 0);
  for (const [x, z] of [[-0.2, -0.22], [0.2, -0.22], [-0.2, 0.22], [0.2, 0.22]]) put('white', box(scene, 0.03, 0.34, 0.03), s66, x, 0.17, z);
  chest('redwood', at(1.57, 4.62, 0), 0.555, 0.39, 0.39, 'round', 'ebony');
  blockers.push([1.3, 2.58, 1.85, 4.98]);

  // ---- Between the cow and hippopotamus couches: the cedar chair 87 (96 high) lying on its side.
  const c87 = node(0.7, 0.24, 2.92, deg(80), null, 0, deg(90));
  put('redwood', box(scene, 0.475, 0.04, 0.51), c87, 0, 0.42, 0);
  for (const [x, z] of [[-0.21, -0.22], [0.21, -0.22], [-0.21, 0.22], [0.21, 0.22]]) put('redwood', box(scene, 0.04, 0.42, 0.04), c87, x, 0.21, z);
  put('redwood', box(scene, 0.475, 0.54, 0.03), c87, 0, 0.69, -0.24);

  // ---- The hippopotamus couch: chest 101 on top, lying east-west; under its head end the golden throne 91 (104 x 53 x
  // 64.5), leaning back, wrapped in linen, its footstool 90 on the seat; white stool 84 at its NE corner.
  const c101 = node(0.7, BODY + 0.03, 1.9, deg(90));
  chest('white', c101, 0.86, 0.48, 0.5, 'round', 'ebony');
  const th = node(0.85, 0.02, 2.2, deg(-90), null, deg(-18));
  put('gilt', box(scene, 0.53, 0.06, 0.5), th, 0, 0.5, 0.05);
  for (const [x, z] of [[-0.23, -0.2], [0.23, -0.2], [-0.23, 0.25], [0.23, 0.25]]) put('gilt', tube(scene, [V(x, 0.48, z), V(x, 0.25, z + 0.02), V(x, 0.04, z + 0.06)], (t) => 0.035 - 0.012 * t, { tess: 8 }), th);
  put('gilt', box(scene, 0.53, 0.55, 0.05), th, 0, 0.8, -0.22);
  put('linen', box(scene, 0.55, 0.4, 0.07), th, 0, 0.82, -0.25);
  for (const s of [-1, 1]) put('gilt', ellipsoid(scene, 0.05, 0.06, 0.07), th, s * 0.25, 0.6, 0.28);
  put('gilt', box(scene, 0.63, 0.13, 0.37), th, 0, 0.6, 0.02, deg(10));
  const s84 = at(1.5, 2.42);
  put('white', box(scene, 0.3, 0.03, 0.33), s84, 0, 0.28, 0);
  for (const [x, z] of [[-0.13, -0.14], [0.13, -0.14], [-0.13, 0.14], [0.13, 0.14]]) put('white', box(scene, 0.025, 0.28, 0.025), s84, x, 0.14, z);
  blockers.push([1.3, 2.2, 1.7, 2.65]);

  // ---- South end: the small golden shrine 108 (50.5 x 32 x 26.5 on a sled), against the south wall; the mannequin 116,
  // the king's torso with a white-painted shirt and a yellow crown (76.5 published), "peeping from behind" the chariots.
  const sh = at(0.72, 0.3, 0);
  put('gilt', box(scene, 0.307, 0.025, 0.48), sh, 0, 0.0125, 0);
  put('gilt', box(scene, 0.265, 0.43, 0.32), sh, 0, 0.24, 0);
  put('gilt', box(scene, 0.29, 0.06, 0.34), sh, 0, 0.48, 0, deg(6));
  const mq = at(1.75, 0.3, 0);
  put('white', lathe(scene, [[0, 0], [0.15, 0], [0.13, 0.25], [0.21, 0.45], [0, 0.47]], { tess: 16, scaleZ: 0.6 }), mq, 0, 0, 0);
  put('resin', cyl(scene, 0.05, 0.08, 12), mq, 0, 0.5, 0);
  put('resin', ellipsoid(scene, 0.07, 0.09, 0.085), mq, 0, 0.6, 0.01);
  put('yellow', cyl(scene, 0.075, 0.13, 16, 0.09), mq, 0, 0.71, -0.01);
  // Half a large pottery jar (105) against the wall by the Annexe door.
  vase('pottery', at(0.2, 0.75), 0.48, 0.12, 0.2, 0.1);

  // ---- The east side, right of the doorway: calcite vase 16 (34.5 high, 31 across the top), the two bouquets 17 and
  // 18 leaning on the wall (their height is not on the cards; 1.2 m here), jar 20, the painted chest 21 (61 x 43 x 44),
  // standing out into the room, turned about 35°.
  vase('calcite', at(3.16, 6.15), 0.345, 0.155, 0.16, 0.108);
  for (const [z, lean] of [[6.62, -12], [6.98, -8]]) {
    const n = node(3.33, 0, z, deg(90), null, deg(lean));
    put('reed', cyl(scene, 0.03, 0.5, 8), n, 0, 0.25, 0);
    put('leaves', ellipsoid(scene, 0.25, 0.45, 0.1, 12), n, 0, 0.78, 0);
  }
  vase('calcite', at(2.14, 6.73), 0.19, 0.06, 0.08, 0.05);
  painted(scene, put, node(2.52, 0, 7.03, deg(35)));
  blockers.push([3.0, 6.0, ROOM.w, 7.2], [2.1, 6.6, 2.95, 7.45]);

  // ---- At the sealed door: the lid of reed basket 119 (26; 49 across) leaning at its foot, the small bouquet 51,
  // painted jars 23 and 24 (30 high), footstool 30 on its side by statue 29.
  put('reed', cyl(scene, 0.245, 0.02, 24), node(2.0, 0.24, 7.81, 0, null, deg(-75)));
  put('leaves', ellipsoid(scene, 0.12, 0.05, 0.2, 10), at(1.8, 7.45, 30), 0, 0.04, 0);
  vase('pottery', at(2.1, 7.28), 0.304, 0.05, 0.11, 0.06);
  vase('pottery', at(2.27, 7.38), 0.29, 0.05, 0.105, 0.06);
  put('ebony', box(scene, 0.523, 0.29, 0.06), node(0.3, 0.145, 7.3, deg(90)));

  // ---- The wishing cup (14), calcite, 18 high, 30 across its handles, on the threshold: "we had to step over it".
  const cup = at(3.78, 4.32, 90);
  put('calcite', lathe(scene, [[0, 0], [0.045, 0], [0.03, 0.02], [0.025, 0.06], [0.06, 0.08], [0.085, 0.13], [0.088, 0.18], [0.08, 0.18], [0.07, 0.1], [0, 0.09]], { tess: 24 }), cup);
  for (const s of [-1, 1]) put('calcite', torus(scene, 0.045, 0.012, 14), cup, s * 0.105, 0.12, 0, 0, 0, deg(90));
  label(3.78, 0.3, 4.32, 'The wishing cup (Carter 14)', 'A lotus-shaped cup of translucent calcite, 18 cm high and 30 across its handles, lying on the very threshold. Carter: "we had to step over it".', 0.4);
  label(2.52, 0.7, 7.03, 'The painted chest (Carter 21)', 'Wood covered in gesso and painted: the king in his chariot hunting lions and desert game on the lid, routing Nubians and Syrians on the sides. 61 by 43 cm, 44 high.', 0.5);
  label(0.72, 0.8, 0.45, 'The little golden shrine (Carter 108)', 'Wood and gesso covered with embossed sheet gold, 50.5 cm high, its double doors closed with ebony bolts, standing on a sled.', 0.5);
  label(1.75, 0.9, 0.45, 'A figure of the king (Carter 116)', 'A wooden torso of the king, painted with a white shirt and a yellow flat-topped crown. Carter saw it "peeping from behind" the chariots.', 0.5);
  label(0.0, 0.5, 1.42, 'The Annexe door (Carter 171)', 'Low in the wall under the hippopotamus couch, a robbers\' hole that was never mended. Through it, another small room crammed with things. Carter saw it on 27 November.', 0.5);
  label(1.83, 1.2, 7.86, 'The sealed door (Carter 28)', 'The wall between the statues is only a partition, plastered over the blocking and stamped with 151 seals. Low on the right, a patch: robbers broke through here and it was filled and sealed again. Beyond it, the Burial Chamber, opened on 17 February 1923.', 0.9);
  label(0.6, 0.6, 4.0, 'Boxes of food (Carter 62)', '48 oval wooden boxes of food, painted white outside and coated with black resin inside, stacked on a reed mat under the cow couch.', 0.5);
}

/** The painted chest (21): gessoed wood, its curved lid and sides painted in tempera on an ivory ground. */
function painted(scene, put, n) {
  put('painted', box(scene, 0.43, 0.3, 0.61), n, 0, 0.21, 0);
  put('painted', cyl(scene, 0.215, 0.61, 24), n, 0, 0.36, 0, deg(90), 0, 0);
  for (const [x, z] of [[-0.19, -0.27], [0.19, -0.27], [-0.19, 0.27], [0.19, 0.27]]) put('teal', box(scene, 0.04, 0.06, 0.04), n, x, 0.03, z);
  put('gilt', ellipsoid(scene, 0.02, 0.02, 0.02, 8), n, 0, 0.2, 0.31);
}

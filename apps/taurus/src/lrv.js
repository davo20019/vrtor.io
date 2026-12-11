// The Rover as it's seen: one shape whose parts move (assets-src/taurus/rover.py), its own small shadow map, the dials of
// its console, and the tracks and dust it leaves. How it drives is rover.js's.
import { Camera, Color4, Constants, DynamicTexture, FreeCamera, Matrix, Mesh, Quaternion, RenderTargetTexture, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import { ROVER_MAP } from './light.js';
import { createHard } from './physics.js';
import { PARTS, createDrive, pose } from './rover.js';

const DEG = Math.PI / 180;
/** Half the side of the square its shadow is drawn in (m). */
const ROUND = 2.75;
/** Where the driver's eyes are, on the left seat; where its wheels meet the ground. */
export const EYES = new Vector3(-0.375, 1.43, -0.34);
/** The left seat's back edge, where you sit; and where a hand on the controller is. */
export const PAN = new Vector3(-0.375, 0.70, -0.50), ON_STICK = new Vector3(0.0, 1.02, 0.09);

/** One flat face, its corners given from the top left, clockwise seen from in front. */
function quad(corners, [u0, v0, u1, v1]) {
  const data = new VertexData(), [a, b, , d] = corners;
  const n = Vector3.Cross(b.subtract(a), d.subtract(a)).normalize();
  data.positions = corners.flatMap((c) => [c.x, c.y, c.z]);
  data.normals = corners.flatMap(() => [n.x, n.y, n.z]);
  data.uvs = [u0, v0, u1, v0, u1, v1, u0, v1];
  data.colors = corners.flatMap(() => [1, 1, 1, 1]);
  data.indices = [0, 2, 1, 0, 3, 2];
  return data;
}

// ---------------------------------------------------------------- the console's face (the handbook's figure 1-22, and NASA's photographs of it)
const W = 832, H = 1024;
function drawFace(g) {
  const ink = '#e9e6da';
  g.fillStyle = '#0e0e0f';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (s, x, y, size = 17, align = 'center') => { g.font = `700 ${size}px Arial, sans-serif`; g.textAlign = align; g.fillStyle = ink; s.split('\n').forEach((l, i) => g.fillText(l, x, y + i * size * 1.1)); };
  const line = (...p) => { g.lineWidth = 3; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const breaker = (x, y) => { g.fillStyle = '#26262a'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.lineWidth = 2; g.strokeStyle = '#8c8a82'; g.stroke(); g.fillStyle = '#55534d'; g.beginPath(); g.arc(x - 2, y - 3, 8, 0, 7); g.fill(); };
  const toggle = (x, y, up = true) => {
    g.fillStyle = '#2b2b2e'; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill();
    g.strokeStyle = '#c9c6bc'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + (up ? -20 : 20)); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = '#e8e4d6'; g.beginPath(); g.arc(x, y + (up ? -22 : 22), 7, 0, 7); g.fill();
  };
  g.lineWidth = 5;
  g.strokeStyle = '#3a3936';
  g.strokeRect(3, 3, W - 6, H - 6);
  g.strokeStyle = ink;
  for (const [x, y] of [[26, 26], [W - 26, 26], [26, H - 26], [W - 26, H - 26], [W / 2, H - 22]]) { g.fillStyle = '#9a978e'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  // Navigation.
  text('HEADING', 178, 62, 22);
  text('SPEED', 634, 62, 22);
  text('NAV\nPOWER', 762, 52, 18);
  breaker(762, 118);
  text('GYRO\nTORQUING', 590, 296, 18);
  toggle(600, 362); text('LEFT', 552, 362, 14); text('RIGHT', 652, 362, 14); text('OFF', 600, 394, 14);
  text('SYSTEM\nRESET', 752, 296, 18);
  toggle(752, 362); text('OFF', 752, 394, 14);
  // The sun shadow device: its scale, along the top.
  line(370, 196, 530, 196);
  for (let k = -5; k <= 5; k++) line(450 + k * 15, 196, 450 + k * 15, 196 - (k % 5 ? 14 : 26));
  text('15', 375, 216, 14); text('0', 450, 216, 14); text('15', 525, 216, 14);
  line(0, 418, W, 418);
  // Power, down the left.
  text('POWER', 132, 444, 20);
  text('AUX', 92, 478, 15); breaker(136, 478);
  ['BUS A', 'BUS B', 'BUS C', 'BUS D'].forEach((s, i) => { const y = 544 + i * 74; text(s, 176, y, 15); breaker(128, y); });
  text('BAT\n1', 62, 572, 15); text('BAT\n2', 62, 720, 15);
  line(84, 544, 100, 544); line(84, 544, 84, 618); line(84, 618, 100, 618); line(84, 692, 100, 692); line(84, 692, 84, 766); line(84, 766, 100, 766);
  text('±15 VDC', 66, 836, 15); toggle(70, 892); toggle(150, 892); text('PRIM', 70, 936, 14); text('SEC', 150, 936, 14); text('DC', 150, 836, 15);
  line(222, 418, 222, 1024);
  // The monitor: what's left in the batteries, and how hot things are.
  text('POWER / TEMPERATURE MONITOR', 524, 444, 20);
  const meter = (x, title, marks, at) => {
    text(title, x, 478, 14);
    g.fillStyle = '#e4dfcd'; g.fillRect(x - 33, 512, 66, 180);
    g.fillStyle = '#17171a';
    marks.forEach((m, i) => { const y = 524 + (i * 156) / (marks.length - 1); g.fillRect(x - 33, y - 1, 12, 3); g.fillRect(x + 21, y - 1, 12, 3); g.font = '700 14px Arial'; g.textAlign = 'center'; g.fillText(m, x, y); });
    g.fillStyle = '#c8551f'; for (const [k, v] of at.entries()) { g.beginPath(); const y = 524 + (1 - v) * 156, s = k ? 1 : -1; g.moveTo(x + s * 20, y); g.lineTo(x + s * 33, y - 6); g.lineTo(x + s * 33, y + 6); g.fill(); }
  };
  meter(292, 'AMP-HR', ['120', '90', '60', '30', '0', '-15'], [0.72, 0.7]);
  meter(380, 'VOLTS\nAMPS', ['100', '75', '50', '25', '0'], [0.72, 0.18]);
  meter(668, 'BATTERY\n°F', ['180', '140', '100', '60', '20', '0'], [0.56, 0.6]);
  meter(756, 'MOTOR\n°F', ['500', '425', '350', '275', '200'], [0.1, 0.14]);
  text('SELECT', 524, 478, 15);
  text('MOTOR TEMP', 524, 504, 14); text('FWD', 480, 544, 13); toggle(524, 548); text('REAR', 572, 544, 13);
  text('BATTERY', 524, 606, 14); text('VOLTS ×½', 524, 628, 13); toggle(524, 662); text('AMPS', 524, 694, 13);
  line(222, 712, W, 712);
  // Which wheels are steered and driven.
  text('STEERING', 296, 738, 19); text('DRIVE POWER', 490, 738, 19); text('DRIVE ENABLE', 716, 738, 19);
  text('FORWARD', 296, 766, 14); toggle(296, 806); text('BUS A', 262, 842, 12); text('BUS D', 330, 842, 12);
  text('REAR', 296, 884, 14); toggle(296, 924); text('BUS D', 262, 960, 12); text('BUS A', 330, 960, 12);
  line(372, 712, 372, 1024); line(610, 712, 610, 1024);
  [['LF', 430], ['RF', 552]].forEach(([s, x]) => { text(s, x, 766, 15); toggle(x, 806); text('BUS A', x, 842, 12); });
  [['LR', 430], ['RR', 552]].forEach(([s, x]) => { text(s, x, 884, 15); toggle(x, 924); text('BUS C', x, 960, 12); });
  [['LF', 664], ['RF', 776]].forEach(([s, x]) => { text(s, x, 766, 15); toggle(x, 806); text('PWM 1', x, 842, 12); });
  [['LR', 664], ['RR', 776]].forEach(([s, x]) => { text(s, x, 884, 15); toggle(x, 924); text('PWM 2', x, 960, 12); });
}
/** What moves on it: the compass card and its counters, the speed, and how far it leans. Drawn small, as it's drawn often. */
const DW = 512, DH = 256;
function drawDials(g, { heading, bearing, range, distance, kmh, pitch }) {
  const ink = '#e9e6da';
  g.fillStyle = '#0e0e0f';
  g.fillRect(0, 0, DW, DH);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  // Heading: a card that turns under a pointer at the top, counters in the middle of it.
  g.save();
  g.translate(128, 130);
  g.fillStyle = '#1a1a1d';
  g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill();
  g.strokeStyle = '#a9a69b'; g.lineWidth = 3; g.stroke();
  g.rotate(-heading);
  for (let k = 0; k < 36; k++) {
    g.save();
    g.rotate(k * 10 * DEG);
    g.fillStyle = ink;
    g.fillRect(-1.5, -118, 3, k % 3 ? 9 : 16);
    if (k % 3 === 0) { g.font = '700 19px Arial'; g.fillText(k === 0 ? 'N' : k === 9 ? 'E' : k === 18 ? 'S' : k === 27 ? 'W' : String(k), 0, -91); }
    g.restore();
  }
  g.restore();
  g.fillStyle = '#e0641e';
  g.beginPath(); g.moveTo(128, 34); g.lineTo(118, 4); g.lineTo(138, 4); g.fill();
  const counter = (v, title, x, y) => {
    g.fillStyle = ink; g.font = '700 14px Arial'; g.fillText(title, x, y - 22);
    g.fillRect(x - 31, y - 13, 62, 26);
    g.fillStyle = '#111'; g.font = '700 21px "Courier New", monospace'; g.fillText(v, x, y + 1);
  };
  counter(String(Math.round(bearing / DEG + 360) % 360).padStart(3, '0'), 'BEARING', 128, 104);
  counter((distance / 1000).toFixed(1).padStart(4, '0'), 'DISTANCE', 90, 160);
  counter((range / 1000).toFixed(1).padStart(4, '0'), 'RANGE', 166, 160);
  // Speed.
  g.fillStyle = '#1a1a1d';
  g.fillRect(262, 4, 156, 120);
  g.strokeStyle = '#a9a69b'; g.lineWidth = 3; g.strokeRect(262, 4, 156, 120);
  g.fillStyle = ink;
  for (let k = 0; k <= 20; k++) {
    const a = (-52 + (104 * k) / 20) * DEG, l = k % 5 ? 8 : 14, x = Math.sin(a), y = -Math.cos(a);
    g.strokeStyle = ink; g.lineWidth = k % 5 ? 2 : 3; g.beginPath(); g.moveTo(340 + x * 92, 112 + y * 92); g.lineTo(340 + x * (92 - l), 112 + y * (92 - l)); g.stroke();
    if (k % 5 === 0) { g.font = '700 17px Arial'; g.fillText(String(k), 340 + x * 64, 112 + y * 64); }
  }
  g.font = '700 14px Arial'; g.fillText('KM/HR', 340, 84);
  const a = (-52 + 104 * Math.min(1, kmh / 20)) * DEG;
  g.strokeStyle = '#e0641e'; g.lineWidth = 5; g.beginPath(); g.moveTo(340, 114); g.lineTo(340 + Math.sin(a) * 86, 114 - Math.cos(a) * 86); g.stroke();
  // How far its nose is up or down.
  g.fillStyle = '#e4dfcd'; g.fillRect(432, 4, 76, 120);
  g.fillStyle = '#15151a'; g.font = '700 13px Arial'; g.fillText('PITCH', 470, 16); g.fillText('U', 446, 34); g.fillText('D', 446, 114);
  for (let k = -2; k <= 2; k++) { const y = 72 + k * 20; g.fillRect(490, y - 1, 14, 2); g.fillText(String(Math.abs(k * 10)), 476, y); }
  const p = 72 + Math.max(-24, Math.min(24, pitch / DEG)) * 2;
  g.fillStyle = '#c8551f'; g.beginPath(); g.moveTo(508, p); g.lineTo(492, p - 6); g.lineTo(492, p + 6); g.fill();
}

/**
 * The Rover at one place. `o`: where it's parked (content.js); `to`: what its console calls home, [x, z];
 * `material(kind, defines, samplers)`: things.js's.
 */
export function createLrv(scene, name, { data, dish, veil, geo, ground, o, to, sun, earth, material, foil, skins }) {
  const mesh = new Mesh(`${name}-rover`, scene);
  data.applyToMesh(mesh, false);
  // Which part each corner belongs to.
  const of = new Float32Array(data.positions.length / 3);
  { let i = 0; geo.counts.forEach((n, part) => { of.fill(part, i, i + n); i += n; }); }
  mesh.setVerticesData('part', of, false, 1);
  const made = material('rover', ['GAIN 0.62', 'SKIN', `PARTS ${PARTS}`], { foil, skins });
  mesh.material = made;
  mesh.isPickable = false;
  mesh.rotationQuaternion = new Quaternion();
  mesh.alwaysSelectAsActiveMesh = false;
  const parts = new Float32Array(PARTS * 16), views = Array.from({ length: PARTS }, () => new Matrix());

  // ---- the console
  const face = new DynamicTexture(`${name}-console`, { width: W, height: H }, scene, true), dials = new DynamicTexture(`${name}-dials`, { width: DW, height: DH }, scene, true);
  drawFace(face.getContext());
  face.update();
  face.anisotropicFilteringLevel = 8;
  dials.anisotropicFilteringLevel = 8;
  const faceMat = material('console', ['DASH', 'GAIN 0.62'], { cloth: face }), dialMat = material('dials', ['DASH', 'GAIN 0.62'], { cloth: dials });
  const [[ty, tz], [by, bz]] = geo.FACE, X = geo.HALF, up = new Vector3(0, ty - by, tz - bz).normalize(), out = Vector3.Cross(Vector3.Right(), up).scale(-1);
  if (out.z > 0) out.scaleInPlace(-1);
  /** A place on the face: across and down it, as a share of each; `off`: that far proud of it (m). */
  const spot = (u, v, off) => new Vector3((u - 0.5) * 2 * X, ty - (ty - by) * v, tz - (tz - bz) * v).add(out.scale(off));
  const onFace = (u0, v0, u1, v1, off) => [spot(u0, v0, off), spot(u1, v0, off), spot(u1, v1, off), spot(u0, v1, off)];
  const stuck = (id, q, m) => {
    const s = new Mesh(`${name}-${id}`, scene);
    q.applyToMesh(s, false);
    s.material = m;
    s.isPickable = false;
    s.parent = mesh;
    return s;
  };
  // Pictures here have their tops at v = 1.
  const at = (x0, y0, x1, y1) => [x0 / DW, 1 - y0 / DH, x1 / DW, 1 - y1 / DH];
  const wide = (px) => px / W, high = (px) => px / H;
  const box = new Vector3(-0.160, 1.052, 0.318), lean = new Vector3(0, Math.sin(62 * DEG), Math.cos(62 * DEG));
  const boxOut = new Vector3(0, Math.cos(62 * DEG), -Math.sin(62 * DEG)), tip = (u, v) => box.add(new Vector3(u * 0.027, 0, 0)).add(lean.scale(v * 0.0385)).add(boxOut.scale(0.0365));
  const meshes = [mesh,
    stuck('console', quad(onFace(0, 0, 1, 1, 0.004), [0, 1, 1, 0]), faceMat),
    stuck('heading', quad(onFace(wide(38), high(90), wide(318), high(374), 0.006), at(0, 4, 256, 256)), dialMat),
    stuck('speed', quad(onFace(wide(548), high(92), wide(720), high(258), 0.006), at(260, 2, 420, 126)), dialMat),
    stuck('attitude', quad([tip(-1, 1), tip(1, 1), tip(1, -1), tip(-1, -1)], at(430, 2, 510, 126)), dialMat),
  ];

  // ---- its dish: ribs, and wire netting you can half see through
  const dishes = [['dish', dish, material('dish', ['GAIN 0.62', 'SKIN'], { foil, skins })], ['veil', veil, material('veil', ['GAIN 0.62', 'SKIN', 'VEIL'], { foil, skins })]].map(([id, d, m]) => {
    const s = stuck(id, d, m);
    s.position.set(...geo.DISH);
    s.rotationQuaternion = new Quaternion();
    return s;
  });
  meshes.push(...dishes);

  // ---- its shadow
  const cam = new FreeCamera(`${name}-rover-sun`, new Vector3(0, 60, 0), scene, false);
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.orthoLeft = cam.orthoBottom = -ROUND;
  cam.orthoRight = cam.orthoTop = ROUND;
  cam.minZ = 1;
  cam.maxZ = 130;
  cam.inputs.clear();
  const map = new RenderTargetTexture(`${name}-rover-shadow`, ROVER_MAP, scene, { generateMipMaps: false, samplingMode: Texture.NEAREST_SAMPLINGMODE, type: Constants.TEXTURETYPE_UNSIGNED_BYTE, generateStencilBuffer: false });
  map.createDepthStencilTexture(Constants.LEQUAL, true, false, 1, Constants.TEXTUREFORMAT_DEPTH32_FLOAT);
  map.activeCamera = cam;
  map.clearColor = new Color4(1, 1, 1, 1);
  map.renderList = [mesh, dishes[0]];
  map.noPrePassRenderer = true;
  const cast = new ShaderMaterial(`${name}-rover-cast`, scene, { vertex: 'cast', fragment: 'cast' }, { attributes: ['position', 'part'], uniforms: ['viewProjection', 'world', 'parts'], defines: [`#define PARTS ${PARTS}`] });
  cast.backFaceCulling = false;
  const castDish = new ShaderMaterial(`${name}-dish-cast`, scene, { vertex: 'cast', fragment: 'cast' }, { attributes: ['position'], uniforms: ['viewProjection', 'world'] });
  castDish.backFaceCulling = false;
  map.setMaterialForRendering([dishes[0]], castDish);
  map.setMaterialForRendering([mesh], cast);
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const matrix = new Matrix(), toSun = new Vector3(...sun);
  let listed = false, stale = true;
  const watch = scene.onBeforeRenderObservable.add(() => {
    if (!stale || !mesh.isEnabled() || !cast.isReady(mesh) || !castDish.isReady(dishes[0])) return;
    stale = false;
    if (!listed) { listed = true; scene.customRenderTargets.push(map); }
    map.resetRefreshCounter();
  });

  // ---- where it is
  const own = [o.x, o.z, o.round, 0.5];
  const stones = new Map();
  for (const [x, z, d] of ground.site.stones) {
    if (d < 0.22 || d > 0.75) continue;
    for (let i = Math.floor(x - 0.5); i <= Math.floor(x + 0.5); i++) for (let j = Math.floor(z - 0.5); j <= Math.floor(z + 0.5); j++) {
      const k = i * 1000 + j;
      if (!stones.has(k)) stones.set(k, []);
      stones.get(k).push([x, z, d]);
    }
  }
  const bump = (x, z) => {
    let h = 0;
    for (const [sx, sz, d] of stones.get(Math.floor(x) * 1000 + Math.floor(z)) ?? []) h = Math.max(h, d * 0.42 * Math.max(0, 1 - ((x - sx) ** 2 + (z - sz) ** 2) / (d * 0.75) ** 2));
    return h;
  };
  let drive = null;
  const centre = new Vector3(), stick = [0, 0];
  let shown = '';
  function show() {
    const { s } = drive;
    pose(geo, s, stick, parts);
    views.forEach((m, k) => Matrix.FromArrayToRef(parts, k * 16, m));
    made.setMatrices('parts', views);
    cast.setMatrices('parts', views);
    mesh.position.set(s.x, s.y, s.z);
    Quaternion.RotationYawPitchRollToRef(s.yaw, s.pitch, s.roll, mesh.rotationQuaternion);
    mesh.computeWorldMatrix(true);
    for (const m of meshes.slice(1)) m.computeWorldMatrix(true);
    own[0] = s.x;
    own[1] = s.z;
    centre.set(s.x, s.y + 1.05, s.z);
    cam.position.copyFrom(centre).addInPlace(toSun.scale(60));
    cam.setTarget(centre);
    cam.getViewMatrix(true).multiplyToRef(cam.getProjectionMatrix(true), matrix);
    stale = true;
  }
  function read() {
    const { s } = drive, home = Math.atan2(to[0] - s.x, to[1] - s.z);
    const turn = ((s.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const d = { heading: turn, bearing: home, range: Math.hypot(to[0] - s.x, to[1] - s.z), distance: s.gone, kmh: Math.abs(s.v) * 3.6, pitch: s.pitch };
    const key = [Math.round(turn * 60), Math.round(d.bearing * 57), Math.round(d.range / 100), Math.round(d.distance / 100), Math.round(d.kmh * 4), Math.round(d.pitch * 60)].join();
    if (key === shown) return;
    shown = key;
    drawDials(dials.getContext(), d);
    dials.update();
  }

  // Where it's touched, in its own space: as it stood when it was made.
  const body = createHard([{ positions: data.positions, indices: data.indices, world: Matrix.Identity().m }]);
  const back = new Matrix(), p = new Vector3(), q = new Vector3();
  const hard = {
    get ready() { return body.ready; },
    more: (n) => body.more(n),
    touch(x, y, z, r, firm) {
      if ((x - centre.x) ** 2 + (z - centre.z) ** 2 > 9) return null;
      mesh.getWorldMatrix().invertToRef(back);
      Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, back, p);
      const hit = body.touch(p.x, p.y, p.z, r, firm);
      if (!hit) return null;
      q.set(hit.x, hit.y, hit.z);
      Vector3.TransformNormalToRef(q, mesh.getWorldMatrix(), q);
      hit.x = q.x; hit.y = q.y; hit.z = q.z;
      return hit;
    },
  };

  const trail = [0, 0], spot2 = [0, 0];
  let dusted = 0, dialled = 0;
  const lrv = {
    meshes, material: made, map, matrix, hard, solid: own, stick,
    get s() { return drive.s; },
    /** Gives it what it can't drive through. */
    ready(solids, height) {
      drive = createDrive({ geo, height, solids, own, bump });
      lrv.home();
    },
    /** Back where it was parked. */
    home() {
      drive.put(o.x, o.z, o.yaw * DEG);
      stick[0] = stick[1] = 0;
      trail.fill(0);
      show();
      // The crew aimed its dish at the Earth at each stop.
      const aim = Vector3.TransformNormal(new Vector3(...earth), Matrix.Invert(mesh.getWorldMatrix())).normalize();
      for (const d of dishes) Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, aim, d.rotationQuaternion);
      show();
      read();
    },
    show,
    /** A step of driving: `input` { go, turn, brake }. Leaves tracks on `marks` and throws up dust. */
    step(dt, input, marks, dust) {
      const { s } = drive, was = [s.x, s.y, s.z, s.yaw, s.pitch, s.roll];
      drive.step(dt, input);
      const k = 1 - Math.exp(-dt * 14);
      stick[0] += ((input.turn ?? 0) - stick[0]) * k;
      stick[1] += ((input.brake ? -0.8 : input.go ?? 0) - stick[1]) * k;
      const still = Math.hypot(s.x - was[0], s.y - was[1], s.z - was[2]) < 2e-4 && Math.abs(s.yaw - was[3]) + Math.abs(s.pitch - was[4]) + Math.abs(s.roll - was[5]) < 2e-4 && Math.abs(stick[0] - (input.turn ?? 0)) < 0.01 && Math.abs(s.steer - (input.turn ?? 0)) < 0.01;
      if (!still) show();
      if ((dialled -= dt) < 0) { dialled = 0.2; read(); }
      // The back wheels roll over what the front ones left.
      for (let i = 0; i < 2; i++) {
        const far = s.spin[2 + i] * geo.R;
        if (Math.abs(far - trail[i]) < 0.3 || !s.down[2 + i]) continue;
        trail[i] = far;
        drive.wheelAt(2 + i, spot2);
        marks.track(spot2[0], spot2[1], s.yaw, far);
      }
      const fast = Math.abs(s.v);
      if (fast > 0.6 && (dusted -= dt) < 0) {
        dusted = 0.07;
        const a = Math.sin(s.yaw), b = Math.cos(s.yaw), way = Math.sign(s.v);
        for (let i = 0; i < 4; i++) {
          if (!s.down[i]) continue;
          drive.wheelAt(i, spot2);
          // Off the back of each wheel, low, as the fenders catch the rest; but the right rear one is only mended with maps.
          const up = fast * (i === 3 ? 0.62 : 0.34), on = -way * fast * 0.42;
          const x = spot2[0] - a * 0.28 * way, z = spot2[1] - b * 0.28 * way;
          dust.spray(x, ground.height(x, z) + 0.05, z, [a * on, up, b * on], Math.round((i === 3 ? 4 : 2) * Math.min(1.5, fast / 2) + s.slide * 3));
        }
      }
    },
    /** A place on it (its own x, y, z), in the world. */
    point(v, ref = new Vector3()) { return Vector3.TransformCoordinatesToRef(v, mesh.getWorldMatrix(), ref); },
    /** A place in the world, on it. */
    local(v, ref = new Vector3()) { mesh.getWorldMatrix().invertToRef(back); return Vector3.TransformCoordinatesToRef(v, back, ref); },
    /** Where the hand controller's grip is. */
    get grip() { return lrv.point(new Vector3(0, 1.03, 0.13)); },
    dispose() {
      scene.onBeforeRenderObservable.remove(watch);
      const i = scene.customRenderTargets.indexOf(map);
      if (i >= 0) scene.customRenderTargets.splice(i, 1);
      cast.dispose();
      castDish.dispose();
      map.dispose();
      face.dispose();
      dials.dispose();
      cam.dispose();
    },
  };
  return lrv;
}

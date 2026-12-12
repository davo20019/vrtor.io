// VRtor Fly like a bird (/soar): stand on the edge of the cliff at Mürren, 800 m above the floor of the Lauterbrunnen
// valley, spread your arms and step off. Your arms are your wings: hold them out to glide, beat them to climb, sweep them
// back or fold them to dive, push them forward to slow down and land; you fly where your body faces, and leaning your
// arms tightens the turn. The valley is swisstopo's (terrain.js), its waterfalls and river OpenStreetMap's (falls.js),
// the air rises off the sunny slopes as it does there (lift.js); how you fly is flight.js.
//
// Comfort comes first, because flying is what makes people sick in VR when it's done wrong: your view is never turned or
// tipped for you (you turn by turning, so your body and eyes agree), speed changes are held gentle, nothing bounces, the
// frame rate is held, and the edges of the view dim softly while you turn or swoop (less, more or none from the card).
//
// Flat screens: W or Space beats your wings, A/D turn, S slows (and lands), Shift dives; drag to look.
import {
  Color3, Color4, DirectionalLight, Engine, HemisphericLight, KhronosTextureContainer2, Mesh, MeshBuilder, Quaternion,
  ReflectionProbe, RenderTargetTexture, Scene, StandardMaterial, UniversalCamera, Vector3, VertexBuffer,
} from '@babylonjs/core';
import { continueInVr, createCard, createMenuControls, createXr, onPhoneTurn, startHeadsetLog, xrSupported } from '@vrtor/xr-shell';
import { SUN } from './air.js';
import { createSky } from './sky.js';
import { createClouds } from './clouds.js';
import { buildTerrain } from './terrain.js';
import { buildFalls } from './falls.js';
import { createAir, CLOUD_BASE } from './lift.js';
import { createFlight, EYE } from './flight.js';
import { createWings } from './wings.js';
import { createAudio } from './audio.js';
import { createBirds } from './birds.js';
import { createGliders } from './gliders.js';
import { createWoods } from './woods.js';
import { createGrass } from './grass.js';
import { createTouch } from './touch.js';
import './style.css';

const BASE = import.meta.env.BASE_URL;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
};

const params = new URLSearchParams(location.search);
/** Debug only: `?speed=2` runs time twice as fast. */
const TIME_SCALE = Math.min(4, Math.max(0.25, Number(params.get('speed')) || 1));

/**
 * Where you can start (LV95 east, north), and which way to look for the edge: you're put just back from where the
 * ground drops away. `air`: start already flying, this high above the ground (m).
 */
const PERCHES = [
  { id: 'murren', name: 'Mürren', at: [2634980, 1156560], toward: 90 },
  { id: 'staubbach', name: 'Staubbach Falls', at: [2635690, 1159990], toward: 100 },
  { id: 'wengen', name: 'Wengen', at: [2636980, 1161640], toward: 255 },
  { id: 'jungfrau', name: 'Jungfrau', at: [2640194, 1154068], toward: 330, summit: true },
  { id: 'air', name: 'In the air', at: [2636100, 1161200], toward: 190, air: 400 },
];
/** Cowbells: the alps of Mürren, Gimmelwald, Wengen, Isenfluh, Wengernalp and Stechelberg's meadows (LV95). */
const HERDS = [[2634400, 1156900], [2634300, 1155300], [2637500, 1161900], [2635300, 1163300], [2638600, 1159300], [2635900, 1154200]];
/** Lauterbrunnen's church. */
const CHURCH = [2636022, 1160378];

const $ = (sel) => document.querySelector(sel);
const ui = {
  loading: $('.loading'), pct: $('.loading-pct'), readout: $('.readout'), vr: $('[data-enter-vr]'),
  action: $('[data-action]'), hint: $('.hint'), card: $('.card'), cardTitle: $('.card-title'), cardBody: $('.card-body'),
  cardFact: $('.card-fact'), cardActions: $('.card-actions'),
};

const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const scene = new Scene(engine);
const HAZE = Color3.FromHexString('#a9c1dd');
scene.clearColor = new Color4(HAZE.r, HAZE.g, HAZE.b, 1);
// Draw order: sky (0), the land and what's on it (1, its own logarithmic depth), then what's on you (2: your wings, the
// card) over it with a fresh depth buffer.
scene.onNewMeshAddedObservable.add((mesh) => {
  if (mesh.renderingGroupId === 0 && mesh.name !== 'sky' && !mesh.name.startsWith('terrain-')) mesh.renderingGroupId = 2;
});
const sky = createSky(scene);
const skyProbe = new ReflectionProbe('sky-probe', 64, scene);
skyProbe.renderList.push(sky);
skyProbe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
scene.environmentTexture = skyProbe.cubeTexture;
scene.environmentIntensity = 0.6;
const hemi = new HemisphericLight('sky-light', new Vector3(0, 1, 0), scene);
hemi.intensity = 0.75;
hemi.diffuse = Color3.FromHexString('#dfe9f5');
hemi.groundColor = Color3.FromHexString('#6f7a5c');
const sun = new DirectionalLight('sun', SUN.scale(-1), scene);
sun.intensity = 2.4;
sun.diffuse = Color3.FromHexString('#fff4e2');

const camera = new UniversalCamera('eye', new Vector3(0, 1000, 0), scene);
camera.minZ = 0.05;
camera.maxZ = 300000;
camera.fov = 1.05;
camera.inertia = 0.6;
camera.angularSensibility = 1500;
camera.keysUp = camera.keysDown = camera.keysLeft = camera.keysRight = [];
camera.attachControl(true);

const audio = createAudio();
const wings = createWings(scene);
let terrain = null, clouds = null, falls = null, air = null, flight = null, birds = null, gliders = null, grass = null, woods = null, rig = null, card = null, feel = null;
let river = [];
const inXr = () => !!rig?.inXr();
const touch = matchMedia('(pointer: coarse)').matches;
const active = () => (inXr() ? rig.camera : camera);
/** Options, kept between visits. */
const prefs = { comfort: 'gentle', easy: false, ...JSON.parse(localStorage.getItem('vrtor-soar') || '{}') };
const savePrefs = () => localStorage.setItem('vrtor-soar', JSON.stringify(prefs));

const log = startHeadsetLog(() => ({
  phase: flight?.state.phase,
  agl: flight ? Math.round(flight.aboveGround()) : null,
  v: flight ? +flight.state.airspeed.toFixed(1) : null,
  vy: flight ? +flight.state.vel.y.toFixed(1) : null,
  fps: Math.round(engine.getFps()),
  xr: inXr() ? rig.stats() : 'flat',
}));

// --- Places ---------------------------------------------------------------------------------

const local = ([e, n]) => ({ x: e - terrain.meta.center.lv95[0], z: n - terrain.meta.center.lv95[1] });
/** Just back from the edge, along `toward` (degrees from north), from `at`: where the ground ahead drops 60 m within 40 m. */
function edgeOf(perch) {
  const p = local(perch.at);
  const a = (perch.toward * Math.PI) / 180, dx = Math.sin(a), dz = Math.cos(a);
  if (perch.summit) {
    // The highest point within 60 m.
    let best = p, top = -Infinity;
    for (let i = -12; i <= 12; i++) for (let k = -12; k <= 12; k++) {
      const x = p.x + i * 5, z = p.z + k * 5, y = terrain.groundAt(x, z);
      if (y > top) { top = y; best = { x, z }; }
    }
    return { ...best, heading: a };
  }
  for (let s = 0; s < 1500; s += 3) {
    const x = p.x + dx * s, z = p.z + dz * s;
    const here = terrain.groundAt(x, z), ahead = terrain.groundAt(x + dx * 40, z + dz * 40);
    if (here - ahead > 60) return { x: x - dx * 2, z: z - dz * 2, heading: a };
  }
  return { ...p, heading: a };
}
let perch = PERCHES[0];
let session = null;
function goTo(next = perch) {
  perch = next;
  const spot = edgeOf(perch);
  session = { started: performance.now(), lean: null, offered: false, strokeWas: 0, said: new Set(), headingWas: 0 };
  if (perch.air) {
    flight.stand(spot.x, spot.z, spot.heading, terrain.groundAt(spot.x, spot.z) + perch.air);
    flight.launch(12.5, 0);
  } else flight.stand(spot.x, spot.z, spot.heading);
  lastHeading = flight.state.heading;
  woods.clearAt(flight.state.pos);
  placeViewer();
  clouds.scatter(new Vector3(spot.x, 0, spot.z), air.thermals);
  log.note('perch', { id: perch.id, x: Math.round(spot.x), z: Math.round(spot.z) });
}
/** Puts the viewer where the flight is: standing (feet on the ground), or in the air. */
let moving = false;
async function placeViewer() {
  const s = flight.state;
  const feet = new Vector3(s.pos.x, s.pos.y - EYE, s.pos.z);
  const look = feet.add(new Vector3(Math.sin(s.face), 0, Math.cos(s.face)).scale(10));
  terrain.update(new Vector3(s.pos.x, s.pos.y, s.pos.z), 0, true);
  if (inXr()) {
    // The old head pose is still live until the fade and reference-space change finish.
    moving = true;
    card.hide();
    try {
      await rig.moveTo(feet, look.add(new Vector3(0, EYE - 0.4, 0)), null, { eyeHeight: EYE });
    } finally {
      moving = false;
    }
    if (!inXr()) return;
  } else {
    camera.position.set(s.pos.x, s.pos.y, s.pos.z);
    camera.setTarget(new Vector3(look.x, s.pos.y - 2.5, look.z));
  }
  showCard();
}

// --- Inputs ---------------------------------------------------------------------------------

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  audio.start();
  if (!flight) return;
  if ((e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') && flight.state.phase === 'standing') {
    e.preventDefault();
    takeOff();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
const held = (...codes) => codes.some((c) => keys.has(c));
let flatBeat = 0;
let flatTurn = 0;
/** Flat-screen intents: wings held out unless folded; beats while W or Space is held. */
function keyboardInput(dt) {
  const beating = held('KeyW', 'ArrowUp', 'Space');
  flatBeat = beating ? flatBeat + dt * 1.6 : 0;
  const stroke = beating ? Math.max(0, Math.sin(flatBeat * Math.PI * 2)) * 1.1 : 0;
  const turn = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
  flatTurn += (turn - flatTurn) * Math.min(1, dt * 3);
  const dive = held('ShiftLeft', 'ShiftRight');
  return { spread: dive ? 0.1 : 1, pitch: held('KeyS', 'ArrowDown') ? 0.9 : 0, bank: flatTurn * 0.8, flap: stroke, face: null, turn: flatTurn * 0.75, beat: beating ? flatBeat : -1 };
}

const pressed = new Map();
function edge(controller, id) {
  const component = controller.motionController?.getComponent(id);
  const key = `${controller.uniqueId}:${id}`;
  const down = !!component?.pressed;
  const was = pressed.get(key);
  pressed.set(key, down);
  return down && !was;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
/** The headset's hands (controllers or bare hands), by side: position and how the hand is turned. */
function handsBySide() {
  const out = {};
  for (const c of rig.xr.input.controllers) {
    const side = c.inputSource?.handedness;
    if (side !== 'left' && side !== 'right') continue;
    const node = c.grip ?? c.pointer;
    out[side] = { controller: c, pos: node.position, rot: node.rotationQuaternion, stick: c.motionController?.getComponent('xr-standard-thumbstick') };
  }
  return out;
}
const handWas = {};
let chestYaw = null;
let snapReady = true;
/** Headset intents, from where your hands are relative to your head. */
function headsetInput(dt) {
  const hands = handsBySide();
  const head = rig.camera.position;
  const look = rig.camera.getDirection(Vector3.Forward());
  const headYaw = Math.atan2(look.x, look.z);
  const L = hands.left, R = hands.right;
  const s = flight.state;
  const result = { spread: 1, pitch: 0, bank: 0, flap: 0, face: null, stroke: 0 };
  const only = rig.comfort.oneHand() ? (hands[rig.comfort.oneHand()] ?? L ?? R) : null;

  // How fast each hand is going up or down, relative to your head (moving your head isn't a beat).
  for (const [side, h] of Object.entries(hands)) {
    const y = h.pos.y - head.y;
    const was = handWas[side];
    const vy = was ? (y - was.y) / Math.max(dt, 1e-3) : 0;
    handWas[side] = { y, vy: was ? was.vy + (vy - was.vy) * Math.min(1, dt * 18) : 0 };
  }
  const downSpeed = (side) => -(handWas[side]?.vy ?? 0);

  if (L && R && !only) {
    const span = Vector3.Distance(L.pos, R.pos);
    // Arms out (hands 1.2 m apart and more) is full spread; by your sides (0.55 m), folded.
    result.spread = clamp01((span - 0.55) / 0.65);
    // Where your chest faces: square to the line from your left hand to your right, when your arms are out.
    const rx = R.pos.x - L.pos.x, rz = R.pos.z - L.pos.z;
    if (Math.hypot(rx, rz) > 0.6) {
      const yaw = Math.atan2(-rz, rx);
      // Which of the two ways: the one nearer where you're looking.
      chestYaw = Math.abs(Math.atan2(Math.sin(yaw - headYaw), Math.cos(yaw - headYaw))) < Math.PI / 2 ? yaw : yaw + Math.PI;
    } else if (chestYaw === null || s.phase === 'standing') chestYaw = headYaw;
    const fx = Math.sin(chestYaw), fz = Math.cos(chestYaw);
    // Lean your arms: right hand lower than the left turns you right.
    const tilt = Math.atan2(L.pos.y - R.pos.y, Math.max(0.3, Math.hypot(rx, rz)));
    result.bank = clamp(tilt / 0.55, -1, 1);
    // Hands forward of your shoulders slows you (and lands you); swept back, you dive.
    const ahead = ((L.pos.x + R.pos.x) / 2 - head.x) * fx + ((L.pos.z + R.pos.z) / 2 - head.z) * fz;
    result.pitch = clamp((ahead - 0.08) / 0.28, -1, 1);
    // A beat: both hands going down, fast, with the arms out.
    const beat = Math.min(downSpeed('left'), downSpeed('right'));
    result.flap = result.spread > 0.35 ? clamp((beat - 0.45) / 1.4, 0, 1.4) : 0;
    result.face = chestYaw;
  } else if (only) {
    // One hand: held out to the side, it's both wings. Tip it to turn, raise its front to slow, beat it down to climb.
    const q = only.rot ?? Quaternion.Identity();
    const up = Vector3.Up().applyRotationQuaternion(q), fwd = Vector3.Forward().applyRotationQuaternion(q);
    result.spread = 1;
    result.bank = clamp(-Math.atan2(up.x * Math.cos(headYaw) - up.z * Math.sin(headYaw), up.y) / 0.6, -1, 1);
    result.pitch = clamp(Math.asin(clamp(fwd.y, -1, 1)) / 0.6, -1, 1);
    result.flap = clamp((downSpeed(rig.comfort.oneHand()) - 0.45) / 1.4, 0, 1.4);
    result.face = headYaw;
  } else {
    result.face = headYaw;
  }
  // The stick turns you 30 degrees at a flick, for sitting down (on a chair that doesn't turn).
  const stick = (R ?? L)?.stick ?? (L ?? R)?.stick;
  const sx = stick?.axes?.x ?? 0;
  if (Math.abs(sx) < 0.3) snapReady = true;
  if (snapReady && Math.abs(sx) > 0.75) {
    snapReady = false;
    snapTurn(Math.sign(sx) * (Math.PI / 6));
  }
  // Standing on the edge: with your arms out, lean or step forward over it and you're off; or pull a trigger.
  if (s.phase === 'standing' && !card?.visible && session.offered) {
    // Measured from where your head settles: a jump of the head (entering, moving place) starts it again.
    if (!session.lean || Math.hypot(head.x - session.lean.px, head.z - session.lean.pz) > 0.5) session.lean = { x: head.x, z: head.z };
    session.lean.px = head.x;
    session.lean.pz = head.z;
    const fwd = (head.x - session.lean.x) * Math.sin(s.face) + (head.z - session.lean.z) * Math.cos(s.face);
    if (result.spread > 0.6 && fwd > 0.28) takeOff();
    for (const h of [L, R]) if (h && edge(h.controller, 'xr-standard-trigger')) takeOff();
  }
  return result;
}

/** Turns you about where your head is (headset only). */
function snapTurn(angle) {
  const cam = rig.camera;
  const e = cam.rotationQuaternion.toEulerAngles();
  Quaternion.FromEulerAnglesToRef(e.x, e.y + angle, e.z, cam.rotationQuaternion);
  if (chestYaw !== null) chestYaw += angle;
  flight.state.face += angle;
  vignette.kick(0.6);
}

function takeOff() {
  const s = flight.state;
  if (s.phase !== 'standing') return;
  audio.start();
  hideCard();
  // Off the edge you step forward into the air, already gliding; from the meadow you leap into your first beats.
  const ahead = terrain.groundAt(s.pos.x + Math.sin(s.face) * 30, s.pos.z + Math.cos(s.face) * 30);
  const drop = s.pos.y - EYE - ahead > 15;
  flight.launch(drop ? 10 : 5, drop ? 0.2 : 2.4);
  audio.stroke(1);
  log.note('takeoff', { drop });
}

// --- Each frame -----------------------------------------------------------------------------

/** Debug only (`?debug`): wings held as a script says, for testing in a headset nobody is wearing. */
let debugInput = null;
// Babylon samples the two eye poses before onBeforeRender. Moving the parent camera there leaves
// the eyes behind its vignette, mist and wings for one frame (more than a metre in a dive).
// Apply the step only once both eyes have drawn, ready for the next XR reference space.
const xrStep = new Vector3();
scene.onAfterRenderObservable.add(() => {
  if (inXr() && !moving) rig.camera.position.addInPlace(xrStep);
  xrStep.setAll(0);
});
let time = 0;
let readoutAt = 0;
let songAt = 0;
let choughAt = 0;
let lastHeading = 0;
let lastClimb = 0;
scene.onBeforeRenderObservable.add(() => {
  if (!flight) return;
  const dt = Math.min(0.1, engine.getDeltaTime() / 1000) * TIME_SCALE;
  time += dt;
  const s = flight.state;
  const paused = moving || (inXr() ? card.visible : !ui.card.hidden);
  let input = { spread: 1, flap: 0, beat: -1 };
  if (!paused) {
    xrStep.set(s.pos.x, s.pos.y, s.pos.z);
    input = inXr() ? headsetInput(dt) : keyboardInput(dt);
    if (debugInput) input = { ...input, ...debugInput };
    s.easy = prefs.easy;
    const steps = Math.max(1, Math.ceil(dt / 0.011));
    for (let i = 0; i < steps; i++) flight.step(dt / steps, input);
    xrStep.set(s.pos.x - xrStep.x, s.pos.y - xrStep.y, s.pos.z - xrStep.z);
  }

  // A downstroke starting: its sound, and the hands feel the air.
  const strokeNow = input.flap > 0.15;
  if (strokeNow && !session.strokeWas && s.phase === 'flying') audio.stroke(input.flap);
  session.strokeWas = strokeNow;
  if (s.phase === 'standing' && session.landedSaid !== s.landedAt && s.landedAt > 0 && time > 2) {
    session.landedSaid = s.landedAt;
    audio.land(2);
    feel?.land();
  }

  const cam = active();
  if (!inXr()) {
    cam.position.set(s.pos.x, s.pos.y, s.pos.z);
    // A flat screen turns its view with you, and leans a little with the bank (only here: in a headset that's sickening).
    let yaw = s.phase === 'flying' ? s.heading - lastHeading : 0;
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    if (s.phase === 'standing') yaw = 0;
    camera.rotation.y += yaw;
    const ahead = camera.getDirection(Vector3.Forward());
    Vector3.Up().rotateByQuaternionToRef(Quaternion.RotationAxis(ahead, -s.bank * 0.35), camera.upVector);
  }
  lastHeading = s.heading;

  const eye = cam.globalPosition ?? cam.position;
  terrain.update(eye, time);
  terrain.clock.time = time;
  clouds.update(eye, time, dt, cam);
  falls.update(time, eye);
  birds.update(time, dt, eye);
  gliders.update(time);
  grass.update(eye, flight.aboveGround());
  woods.update(eye);
  if (paused) wings.update(null);
  else updateWings(input);
  if (!paused) feel?.update(s, input, time, dt);

  // Comfort: the edges of the view dim as your path turns, or swoops up or down.
  const turnRate = s.phase === 'flying' ? Math.abs(Math.atan2(Math.sin(s.heading - session.headingWas), Math.cos(s.heading - session.headingWas))) / Math.max(dt, 1e-3) : 0;
  session.headingWas = s.heading;
  const swoop = Math.abs(s.vel.y - lastClimb) / Math.max(dt, 1e-3);
  lastClimb = s.vel.y;
  const k = { off: 0, gentle: 1, strong: 1.8 }[prefs.comfort] ?? 1;
  vignette.set(inXr() && !paused ? k * Math.min(0.8, turnRate * 0.55 + Math.max(0, swoop - 1.5) * 0.06 + s.pull * 0.3 + Math.max(0, s.airspeed - 26) * 0.012) : 0);

  // Sound: the air past you, from where you are and which way your ears face.
  cam.getDirectionToRef(Vector3.RightReadOnly, earRight);
  const w = flight.wind;
  const rel = { x: s.vel.x - w.x, y: s.vel.y - w.y, z: s.vel.z - w.z };
  const sp = Math.max(0.5, Math.hypot(rel.x, rel.y, rel.z));
  const into = (earRight.x * rel.x + earRight.y * rel.y + earRight.z * rel.z) / sp;
  const f = cam.getDirection(Vector3.Forward()), u = cam.getDirection(Vector3.Up());
  audio.update({
    airspeed: paused || s.phase === 'standing' ? 2 + Math.hypot(w.x, w.z) : s.airspeed,
    ears: [-into, into],
    dive: clamp01(1 - input.spread),
    listener: { x: eye.x, y: eye.y, z: eye.z, fx: f.x, fy: f.y, fz: f.z, ux: u.x, uy: u.y, uz: u.z },
    river: nearestRiver(eye),
    agl: flight.aboveGround(),
    t: time,
  });
  // Small birds in the trees when you're low over them; choughs near their flocks.
  const agl = flight.aboveGround();
  if (agl < 90 && time > songAt) {
    songAt = time + 1.2 + Math.random() * 4;
    const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 60;
    const x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r;
    audio.songbird(x, terrain.groundAt(x, z) + 8, z);
  }
  if (time > choughAt) {
    choughAt = time + 0.8 + Math.random() * 3;
    const b = birds.nearest(eye);
    if (b && Vector3.Distance(b, eye) < 400) audio.chough(b.x, b.y, b.z);
  }
  updateReadout();
});
const earRight = new Vector3();

/** The nearest point of the river, for its sound. */
function nearestRiver(p) {
  let best = null, bd = Infinity;
  for (const line of river) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const abx = b[0] - a[0], abz = b[2] - a[2], l2 = abx * abx + abz * abz || 1;
      const t = clamp(((p.x - a[0]) * abx + (p.z - a[2]) * abz) / l2, 0, 1);
      const x = a[0] + abx * t, z = a[2] + abz * t, d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = { x, y: a[1] + (b[1] - a[1]) * t, z }; }
    }
  }
  return best;
}

/** Your wings: on your arms in the headset; on a flat screen, at the edges of the view, beating as you do. */
function updateWings(input) {
  const s = flight.state;
  if (inXr()) {
    const hands = handsBySide();
    const head = rig.camera.position;
    const yaw = chestYaw ?? s.face;
    const fwd = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const neck = head.subtract(fwd.scale(0.09)).addInPlaceFromFloats(0, -0.2, 0);
    const sides = {};
    for (const side of ['left', 'right']) {
      let h = hands[side];
      if (debugInput?.arms) {
        // Debug: arms held straight out to the sides, a little below the shoulders.
        const sign = side === 'right' ? 1 : -1;
        h = { pos: head.add(right.scale(0.78 * sign)).addInPlace(fwd.scale(0.05)).addInPlaceFromFloats(0, -0.28, 0), rot: null };
      }
      if (!h) continue;
      // A hand near your face (or the card open, where you point at it) folds that wing away, so it never covers your eyes.
      if (card?.visible || Vector3.Distance(h.pos, head) < 0.42) continue;
      const shoulder = neck.add(right.scale(side === 'right' ? 0.19 : -0.19)).addInPlaceFromFloats(0, -0.06, 0);
      // The hand's own forward tips the feathers at its end, as a wrist does.
      const hf = h.rot ? Vector3.Forward().applyRotationQuaternion(h.rot) : fwd;
      const forward = fwd.scale(0.6).addInPlace(hf.scale(0.4));
      sides[side] = { shoulder, hand: h.pos.clone(), forward };
    }
    wings.update(rig.comfort.oneHand() ? null : sides);
    return;
  }
  // Flat: just in sight at the sides, below, raised and lowered with each beat.
  const c = camera;
  const fwd = c.getDirection(Vector3.Forward()), right = c.getDirection(Vector3.Right()), up = c.getDirection(Vector3.Up());
  const beat = input.beat >= 0 ? Math.sin(input.beat * Math.PI * 2) : 0;
  const folded = 1 - input.spread;
  const sides = {};
  for (const side of [-1, 1]) {
    const shoulder = c.position.add(fwd.scale(0.15)).addInPlace(up.scale(-0.32)).addInPlace(right.scale(side * 0.2));
    const out = right.scale(side * (0.62 - folded * 0.35)).addInPlace(up.scale(0.1 + beat * 0.22 - s.bank * side * 0.18 - folded * 0.2)).addInPlace(fwd.scale(-0.05 - folded * 0.35));
    sides[side < 0 ? 'left' : 'right'] = { shoulder, hand: shoulder.add(out), forward: fwd };
  }
  wings.update(sides);
}

// --- Readout (flat screens) ----------------------------------------------------------------

function updateReadout() {
  const now = performance.now();
  if (now - readoutAt < 200) return;
  readoutAt = now;
  const s = flight.state;
  const above = Math.round(s.pos.y - EYE + terrain.meta.reference);
  const agl = Math.max(0, Math.round(flight.aboveGround() - (s.phase === 'standing' ? EYE : 0)));
  const climb = s.vel.y;
  const lifting = s.phase === 'flying' && flight.wind.y > 0.6 ? ' · rising air' : '';
  ui.readout.textContent = s.phase === 'standing'
    ? `${perch.name} · ${above.toLocaleString('en')} m above the sea`
    : `${above.toLocaleString('en')} m · ${agl} m up · ${Math.round(s.airspeed * 3.6)} km/h · ${climb >= 0 ? '↑' : '↓'} ${Math.abs(climb).toFixed(1)} m/s${lifting}${params.has('xrdebug') ? ` · ${Math.round(engine.getFps())} fps` : ''}`;
  ui.action.textContent = s.phase === 'standing' ? 'Fly' : 'Places';
  ui.hint.textContent = s.phase === 'standing'
    ? 'Space to step off · drag to look'
    : 'WASD to fly: W beats your wings, A/D turn, S slows and lands · Shift dives · drag to look';
}

// --- Comfort: the soft dark edge of the view ------------------------------------------------

const vignette = (() => {
  const shell = MeshBuilder.CreateSphere('vignette', { diameter: 0.5, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const positions = shell.getVerticesData(VertexBuffer.PositionKind);
  const colors = new Float32Array((positions.length / 3) * 4);
  const CLEAR = Math.cos((30 * Math.PI) / 180);
  const DARK = Math.cos((62 * Math.PI) / 180);
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
    const ahead = positions[i + 2] / Math.hypot(positions[i], positions[i + 1], positions[i + 2]);
    const t = Math.min(1, Math.max(0, (CLEAR - ahead) / (CLEAR - DARK)));
    colors[j + 3] = t * t * (3 - 2 * t);
  }
  shell.setVerticesData(VertexBuffer.ColorKind, colors);
  shell.hasVertexAlpha = true;
  const mat = new StandardMaterial('vignette', scene);
  mat.disableLighting = true;
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mat.alpha = 0;
  shell.material = mat;
  shell.isPickable = false;
  shell.renderingGroupId = 3;
  shell.setEnabled(false);
  let current = 0, extra = 0;
  return {
    attach(cam) { shell.parent = cam; },
    kick(k) { extra = Math.max(extra, k); },
    set(k) {
      extra *= 0.9;
      const want = Math.max(k, extra);
      current += (want - current) * (want > current ? 0.25 : 0.06);
      mat.alpha = current;
      shell.setEnabled(current > 0.02 && !!shell.parent);
    },
  };
})();

// --- The card -------------------------------------------------------------------------------

function cardContent() {
  const s = flight.state;
  const places = PERCHES.filter((p) => p !== perch).map((p) => ({ label: p.name, onClick: () => goTo(p) }));
  const options = [
    { label: prefs.easy ? 'Easy flying: on' : 'Easy flying: off', onClick: () => { prefs.easy = !prefs.easy; savePrefs(); showCard(); } },
    ...(inXr() ? [{ label: `Comfort: ${{ off: 'off', gentle: 'gentle', strong: 'strong' }[prefs.comfort]}`, onClick: () => { prefs.comfort = { off: 'gentle', gentle: 'strong', strong: 'off' }[prefs.comfort]; savePrefs(); showCard(); } }] : []),
  ];
  if (s.phase === 'standing') {
    return {
      kicker: `${perch.name} · ${Math.round(s.pos.y - EYE + terrain.meta.reference).toLocaleString('en')} m above sea level`,
      title: 'Spread your arms',
      body: inXr()
        ? (rig.comfort.oneHand()
          ? 'Hold your hand out: it is both your wings. Tip it to turn, raise its front to slow down, beat it down to climb. Pull the trigger to step off.'
          : 'Spread your arms to glide. Beat them to climb, tilt to turn, tuck to dive and reach forward to land. Pull a trigger or lean forward to take off. A or X pauses flight.')
        : touch ? 'Tap Fly to step off. Push the stick up to beat your wings, sideways to turn, down to slow down and land.'
        : 'Space steps off. W or Space beats your wings, A and D turn, S slows you down and lands you, Shift dives.',
      fact: 'Look for Staubbach Falls, where the water drops 297 m into the Lauterbrunnen valley.',
      actions: [{ label: 'Fly', primary: true, onClick: () => { hideCard(); if (s.phase === 'standing' && !inXr()) takeOff(); } }, ...places.slice(0, 4), ...options],
    };
  }
  return {
    kicker: `In the air · ${Math.round(flight.aboveGround())} m above the ground`,
    title: 'Flight paused',
    body: 'Choose another place or resume here at the same speed.',
    fact: 'Watch for circling birds. Glide in a circle with them to ride the rising air.',
    actions: [{ label: 'Resume flight', primary: true, onClick: hideCard }, ...places.slice(0, 5), ...options],
  };
}
function showCard() {
  if (moving && inXr()) return;
  const c = cardContent();
  session.offered = true;
  session.lean = null;
  if (inXr()) {
    ui.card.hidden = true;
    card.setContent({ ...c, onClose: hideCard });
    // The next eye position already includes the last flight step. The cached
    // globalPosition can still be a whole step behind when a button opens the menu.
    card.place(rig.camera.position.clone(), rig.headForward(), null, { distance: 1.1, drop: 0.13, scale: 1.13, glide: false });
    setLasers(true);
    return;
  }
  ui.card.hidden = false;
  ui.cardTitle.textContent = c.title;
  ui.cardBody.textContent = c.body;
  ui.cardFact.textContent = c.fact;
  ui.cardActions.replaceChildren(...c.actions.map((a) => {
    const b = document.createElement('button');
    b.className = `btn${a.primary ? ' btn-primary' : ''}`;
    b.type = 'button';
    b.textContent = a.label;
    b.addEventListener('click', () => {
      audio.start();
      a.onClick();
    });
    return b;
  }));
}
function hideCard() {
  ui.card.hidden = true;
  card?.hide();
  setLasers(false);
  // Pointing at a button isn't a wingbeat or the trigger press that launches you.
  handWas.left = handWas.right = null;
  if (inXr()) {
    snapReady = false;
    for (const c of rig.xr.input.controllers) edge(c, 'xr-standard-trigger');
  }
  if (session) session.lean = null;
}
function setLasers(on) {
  const ps = rig?.xr.pointerSelection;
  if (!ps) return;
  ps.displayLaserPointer = on;
  ps.displaySelectionMesh = on;
}
ui.action.addEventListener('click', () => {
  audio.start();
  if (flight?.state.phase === 'standing') takeOff();
  else showCard();
});
// A phone turned to look round looks round.
onPhoneTurn((yaw, pitch) => {
  camera.rotation.y += yaw;
  camera.rotation.x = clamp(camera.rotation.x - pitch, -1.4, 1.4);
});

async function start() {
  try {
    terrain = await buildTerrain(scene, (k) => (ui.pct.textContent = `${Math.round(k * 40)}%`));
    air = createAir(terrain);
    flight = createFlight({ groundAt: terrain.groundAt, air: air.at });
    falls = await buildFalls(scene);
    ui.pct.textContent = '55%';
    river = await fetch(`${BASE}terrain/river.json`).then((r) => r.json()).then((j) => j.rivers.map((r) => r.points)).catch(() => []);
    clouds = createClouds(scene, terrain, CLOUD_BASE);
    terrain.setShade(clouds.shade);
    birds = createBirds(scene, air.thermals, terrain);
    gliders = createGliders(scene, terrain, air.thermals);
    grass = createGrass(scene, terrain);
    woods = createWoods(scene, terrain, clouds.shade);
    const herd = HERDS.map((h) => { const p = local(h); return { ...p, y: terrain.groundAt(p.x, p.z) + 2 }; });
    const church = local(CHURCH);
    audio.setPlaces({
      water: [...falls.sounds, ...river.map(() => ({ x: 0, y: 0, z: 0, kind: 'river', size: 1 }))],
      herds: herd,
      church: { ...church, y: terrain.groundAt(church.x, church.z) + 25 },
    });
    if (params.has('debug')) window.vrtorSoar = { scene, camera, terrain, get flight() { return flight; }, get rig() { return rig; }, wings, falls, clouds, birds, Vector3, goTo, PERCHES, takeOff, set input(v) { debugInput = v; } };
    // The first place, and its tiles in full detail, before the curtain lifts.
    const startAt = PERCHES.find((p) => p.id === params.get('at')) ?? PERCHES[0];
    perch = startAt;
    session = { said: new Set() };
    const spot = edgeOf(startAt);
    terrain.update(new Vector3(spot.x, terrain.groundAt(spot.x, spot.z) + EYE, spot.z), 0, true);
    for (let i = 0; i < 100 && !terrain.readyAround(new Vector3(spot.x, terrain.groundAt(spot.x, spot.z), spot.z)); i++) {
      await new Promise((r) => setTimeout(r, 100));
      ui.pct.textContent = `${60 + Math.min(30, i)}%`;
    }
    goTo(startAt);
    await scene.whenReadyAsync();
    ui.pct.textContent = '100%';
    ui.loading.hidden = true;
    engine.runRenderLoop(() => scene.render());
    addEventListener('resize', () => engine.resize());
    if (await xrSupported()) {
      rig = await createXr(scene, { floorMeshes: [], near: false, walk: false, ownHands: true, resolution: 1, maxResolution: 1.25, foveation: 0.4 });
      if (rig) {
        rig.camera.minZ = camera.minZ;
        rig.camera.maxZ = camera.maxZ;
        card = createCard(scene, { name: 'soar-card' });
        for (const panel of card.panels) rig.mirrorPanel(panel, { interactive: true });
        rig.xr.teleportation?.detach();
        vignette.attach(rig.camera);
        feel = createTouch(rig);
        createMenuControls(scene, rig, card, { open: showCard, close: hideCard, follow: false });
        rig.xr.input.onControllerAddedObservable.add((controller) => {
          controller.onMotionControllerInitObservable.add((mc) => {
            // Your wings are drawn, not the controllers.
            mc.onModelLoadedObservable.add(() => mc.rootMesh?.setEnabled(false));
          });
        });
        ui.vr.hidden = false;
        rig.onChange((entered) => {
          document.body.classList.toggle('in-xr', entered);
          if (entered) {
            chestYaw = null;
            placeViewer();
          } else {
            card.hide();
            const s = flight.state;
            camera.position.set(s.pos.x, s.pos.y, s.pos.z);
            showCard();
          }
        });
      }
    }
    continueInVr(rig, ui.vr);
  } catch (error) {
    ui.pct.textContent = error.message;
    throw error;
  }
}

ui.vr.addEventListener('click', async () => {
  if (!rig || inXr()) return;
  audio.start();
  ui.vr.disabled = true;
  try {
    await rig.enter();
  } finally {
    ui.vr.disabled = false;
  }
});

start();

// VRtor Great Pyramid (/giza): Khufu's pyramid at its real size, course by course from Petrie's survey, with its
// passages and chambers inside, on the real Giza plateau (assets-src/giza/spec.md says what is measured and what is
// estimated).
//
// Two ways to see it: the visit (visit.js), a ten-minute walk from the dark before sunrise to the places nobody has
// stood, and exploring: every place in a list, the hour, the century, a torch. Flat screens: drag to look, arrow keys,
// WASD or the wheel to walk (a Walk button on phones). Headset: walk with the left stick, teleport with the right; in
// low passages you crouch automatically.
// The headset's hands and controllers come as glTF models.
import '@babylonjs/loaders/glTF';
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  ImageProcessingConfiguration,
  Plane,
  Ray,
  ReflectionProbe,
  Scene,
  ShadowGenerator,
  Tools,
  UniversalCamera,
  Vector3,
} from '@babylonjs/core';
import {
  continueInVr, createCard, createMenuControls, createPresence, createSignposts, createXr, headsetNote, mountPresenceControls, presenceCard,
  startHeadsetLog, xrPose, xrSupported,
  onPhoneTurn,
} from '@vrtor/xr-shell';
import { createAudio } from './audio.js';
import { buildMuons, buildPlatform, buildTorch } from './carry.js';
import { ABOUT, SOURCES, places } from './content.js';
import { buildCasing, buildNorthFace, buildShell, casingStone, coreStone, createBlocks } from './exterior.js';
import { buildInterior } from './interior.js';
import { buildPlateau } from './plateau.js';
import { buildShip } from './ship.js';
import { createLight } from './light.js';
import { NEIGHBOURS, S, TUNNEL, casingHalf } from './survey.js';
import { createVisit, lift, scenes } from './visit.js';
import { createApron, createGround, createSky, farPyramid, stone } from './world.js';
import { buildXray } from './xray.js';
import './style.css';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#scene');
const ui = {
  loading: $('.loading'), pct: $('.loading-pct'), retry: $('[data-retry]'), veil: $('.veil'),
  hero: $('.hero'), bar: $('.bar'), hint: $('.hint'), walk: $('[data-walk]'), vr: $('[data-enter-vr]'),
  card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'),
  source: $('.card-source'), actions: $('.card-actions'),
  caption: $('.caption'), capKicker: $('.caption-kicker'), capLine: $('.caption-line'), dots: $('.dots'),
  capBack: $('[data-visit-back]'), capNext: $('[data-visit-next]'), capLeave: $('[data-visit-leave]'),
  places: $('.places'), list: $('.places-list'), placesBtn: $('[data-places]'),
  built: $('[data-built]'), xray: $('[data-xray]'), torch: $('[data-torch]'), light: $('[data-light]'),
  sound: $('[data-sound]'), about: $('[data-about]'),
};
const V = (x, y, z) => new Vector3(x, y, z);
const EYE = 1.6;
const GROUND = -S.pavement.thick;

// ---------------------------------------------------------------- scene

const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
const scene = new Scene(engine);
scene.clearColor = Color4.FromHexString('#c9d6dfff');
const ip = scene.imageProcessingConfiguration;
ip.toneMappingEnabled = true;
ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
ip.exposure = 1.5;
scene.fogMode = Scene.FOGMODE_EXP2;
scene.fogDensity = 0.00022;

const sky = createSky(scene);
const sun = new DirectionalLight('sun', V(0, -1, 0), scene);
const fill = new HemisphericLight('skyfill', V(0, 1, 0), scene);
fill.specular = Color3.Black();

// ---------------------------------------------------------------- materials

const T = (n) => ({ albedo: `${n}_albedo.jpg`, normal: `${n}_normal.jpg`, roughMap: `${n}_rough.jpg` });
const lit = {
  core: coreStone(scene),
  far: coreStone(scene, true),
  afar: stone(scene, 'afar', { albedo: 'out_stone_albedo.jpg', normal: 'out_stone_normal.jpg', tile: 1 }),
  fine: stone(scene, 'fine', { ...T('fine'), tile: 1, bump: 1.2, tint: '#e8dcc8' }),
  casing: stone(scene, 'casing', { ...T('fine'), tile: 1, bump: 0.5, tint: '#fbf6ec' }),
  built: casingStone(scene),
  granite: stone(scene, 'granite', { ...T('granite'), tile: 1 }),
  sand: stone(scene, 'sand', { albedo: 'site_grit_albedo.jpg', normal: 'site_grit_normal.jpg', tile: 1, bump: 0.35 }),
  wood: stone(scene, 'wood', { ...T('wood'), tile: 1, tint: '#d8b48c' }),
};
// ---------------------------------------------------------------- the plateau and the pyramid

const ground = createGround(scene, lit.sand);
ground.position.y = GROUND;
ground.freezeWorldMatrix();
const apron = createApron(scene, lit.sand, S.half, GROUND);
const shell = buildShell(scene, lit.far); // the floor you climb on, unseen, and its four faces
shell.isPickable = true;
for (const m of shell.faces) m.parent = null; // seen when the floor is not: while the pyramid is being built
shell.freezeWorldMatrix();
const climb = shell;
const blocks = createBlocks(scene, lit.core, sun);
const north = buildNorthFace(scene, lit);
blocks.lit(north.meshes);
const casing = buildCasing(scene);
casing.material = lit.built;
casing.capstone.material = lit.built;
casing.receiveShadows = true;
casing.freezeWorldMatrix();
casing.setEnabled(false);
const neighbours = NEIGHBOURS.flatMap((n) => farPyramid(scene, { ...n, baseY: n.baseY + GROUND }, lit.afar, { casing: lit.fine, granite: lit.granite }));
const interior = buildInterior(scene);
// Places no visitor is let into: where you stand in them, and what you face.
interior.extra = {
  campbell: { stand: [2.8, 61.8, -10.4], at: [2.5, 62.8, -12.8] },
  corridor: { stand: [7.3, 20.7, 82.4], at: [7.3, 21.4, 90] },
};
sun.excludedMeshes = [...interior.meshes];
fill.excludedMeshes = [...interior.meshes];
const xray = buildXray(scene, interior.spaces.filter((sp) => !sp.closed));
const platform = buildPlatform(scene, lit.wood);
const torch = buildTorch(scene);
const muons = buildMuons(scene);
sun.excludedMeshes.push(...torch.meshes);

const shadows = new ShadowGenerator(4096, sun);
shadows.usePercentageCloserFiltering = true;
shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
shadows.bias = 0.0008;
shadows.normalBias = 0.03;
for (const m of [shell.caster, casing, ...north.meshes, ...neighbours]) shadows.addShadowCaster(m, false);
for (const m of [ground, apron, ...north.meshes, ...neighbours]) m.receiveShadows = true;
const shadowMap = shadows.getShadowMap();
shadowMap.refreshRate = 0;

const probe = new ReflectionProbe('sky-probe', 64, scene);
probe.renderList.push(sky.mesh);
probe.refreshRate = 0;
scene.environmentTexture = probe.cubeTexture;

let built = false; // 2560 BC, not today
const light = createLight({ scene, sun, fill, sky, shadowMap, probe, era: () => (built ? 'built' : 'today') });
light.setHour(7.35);

// ---------------------------------------------------------------- cameras

const orbit = new ArcRotateCamera('orbit', 0, 1.3, 330, V(-60, 46, -80), scene);
orbit.setPosition(V(405, 34, -175));
// On a phone held upright the pyramid alone, above the words.
if (innerHeight > innerWidth) {
  orbit.target.set(0, -30, 0);
  orbit.setPosition(V(690, 40, -300));
}
orbit.minZ = 0.3;
orbit.maxZ = 14000;
orbit.wheelDeltaPercentage = 0.01;
orbit.pinchDeltaPercentage = 0.004;
orbit.lowerRadiusLimit = 20;
orbit.upperRadiusLimit = 1600;
orbit.upperBetaLimit = 1.52;
orbit.panningSensibility = 0;

// On your feet: drag to look; WASD or the arrow keys, or the wheel, to walk on the floors.
const walker = new UniversalCamera('walker', V(0, 1.6, 150), scene);
walker.minZ = 0.03;
walker.maxZ = 14000;
walker.fov = 1.0;
walker.inertia = 0.6;
walker.angularSensibility = 1400;
walker.inputs.removeByType('FreeCameraKeyboardMoveInput');
walker.inputs.removeByType('FreeCameraMouseWheelInput');
let active = orbit;
onPhoneTurn((yaw, pitch) => { if (!inXr() && active === walker) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
scene.activeCamera = orbit;
orbit.attachControl(canvas, true);

function use(camera) {
  if (active === camera) return;
  active.detachControl();
  camera.attachControl(canvas, true);
  active = camera;
  scene.activeCamera = camera;
}

const floors = [climb, ground, apron, interior.floor, north.floor];
const ray = new Ray(Vector3.Zero(), V(0, -1, 0), 6);
function groundAt(x, z, fromY) {
  ray.origin.set(x, fromY, z);
  ray.length = 6;
  const hit = scene.pickWithRay(ray, (m) => floors.includes(m) && m.isEnabled());
  return hit?.hit ? hit.pickedPoint.y : null;
}

/** How high the ceiling is above the floor here, if you are in one of the low passages. */
function lowCeiling(p) {
  for (const l of interior.low) {
    const dx = l.b[0] - l.a[0], dz = l.b[2] - l.a[2];
    const L2 = dx * dx + dz * dz;
    const t = ((p.x - l.a[0]) * dx + (p.z - l.a[2]) * dz) / L2;
    if (t < -0.02 || t > 1.02) continue;
    const cx = l.a[0] + dx * t, cz = l.a[2] + dz * t;
    if (Math.hypot(p.x - cx, p.z - cz) > l.w / 2 + 0.15) continue;
    const fy = l.a[1] + (l.b[1] - l.a[1]) * Math.max(0, Math.min(1, t));
    if (Math.abs(p.y - EYE - fy) > 1.5 && Math.abs(p.y - fy) > 1.5) continue;
    return { floor: fy, h: l.h };
  }
  return null;
}

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button, input, dialog')) return;
  keys.add(e.key.toLowerCase());
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
let wheelPush = 0;
canvas.addEventListener('wheel', (e) => {
  if (active !== walker) return;
  wheelPush += -Math.sign(e.deltaY) * 0.6;
  e.preventDefault();
}, { passive: false });
let walkHeld = false;
ui.walk.addEventListener('pointerdown', (e) => {
  ui.walk.setPointerCapture(e.pointerId);
  walkHeld = true;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) ui.walk.addEventListener(type, () => { walkHeld = false; });

function walk(dt) {
  if (active !== walker || riding) return;
  const f = walker.getDirection(Vector3.Forward());
  f.y = 0;
  f.normalize();
  const r = new Vector3(f.z, 0, -f.x);
  let mv = Vector3.Zero();
  const k = (a, b) => keys.has(a) || keys.has(b);
  if (walkHeld || k('w', 'arrowup')) mv.addInPlace(f);
  if (k('s', 'arrowdown')) mv.subtractInPlace(f);
  if (k('d', 'arrowright')) mv.addInPlace(r);
  if (k('a', 'arrowleft')) mv.subtractInPlace(r);
  const speed = keys.has('shift') ? 5 : 1.6;
  if (mv.lengthSquared() > 0) mv = mv.normalize().scale(speed * dt);
  if (wheelPush) {
    const step = Math.sign(wheelPush) * Math.min(Math.abs(wheelPush), 4 * dt);
    mv.addInPlace(f.scale(step));
    wheelPush -= step;
  }
  const p = walker.position;
  const feetNow = groundAt(p.x, p.z, p.y + 0.4);
  if (mv.lengthSquared() > 0) {
    // Straight on if the floor goes on; otherwise along the wall or the ledge.
    for (const [dx, dz] of [[mv.x, mv.z], [mv.x, 0], [0, mv.z]]) {
      const there = groundAt(p.x + dx, p.z + dz, p.y + 0.4);
      if (there === null || (feetNow !== null && Math.abs(there - feetNow) >= 0.5)) continue;
      p.x += dx;
      p.z += dz;
      break;
    }
  }
  const feet = groundAt(p.x, p.z, p.y + 0.4);
  if (feet === null) return;
  // Crouch in the low passages.
  const low = lowCeiling(new Vector3(p.x, feet + EYE, p.z));
  const eye = low ? Math.min(EYE, low.h - 0.14) : EYE;
  p.y += (feet + eye - p.y) * Math.min(1, dt * 10);
}

// ---------------------------------------------------------------- inside or out, then or now

let isInside = false;
let mouthInView = false; // inside, but with the day in sight
let seeThrough = false;
let torchOn = false, torchPower = 4;
let rise = null; // the pyramid part-built: { y: the core's top, from: the casing's foot or null }
let plateau = null; // the real plateau, once it has loaded
let ship = null;

/** Whether the eye is within the pyramid's body (or under the ground), so the outside need not be drawn. */
function within(p) {
  if (p.y > S.apex) return false;
  const h = casingHalf(Math.max(0, p.y)) - 5;
  return Math.abs(p.x) < h && Math.abs(p.z) < h && inSpace(p);
}

/** Whether a point is in one of the passages or chambers (with a little margin): not, say, in the notch outside. */
function inSpace(p) {
  const m = 0.6;
  for (const sp of interior.spaces) {
    if (sp.box) {
      const [x0, y0, z0, x1, y1, z1] = sp.box;
      if (p.x > x0 - m && p.x < x1 + m && p.y > y0 - m && p.y < y1 + 2 && p.z > z0 - m && p.z < z1 + m) return true;
      continue;
    }
    const ax = sp.b[0] - sp.a[0], ay = sp.b[1] - sp.a[1], az = sp.b[2] - sp.a[2];
    const L2 = ax * ax + ay * ay + az * az;
    const t = ((p.x - sp.a[0]) * ax + (p.y - sp.a[1]) * ay + (p.z - sp.a[2]) * az) / L2;
    const L = Math.sqrt(L2);
    if (t * L < -0.3 || t * L > L + 0.3) continue;
    const c = [sp.a[0] + ax * t, sp.a[1] + ay * t, sp.a[2] + az * t];
    if (Math.hypot(p.x - c[0], p.z - c[2]) < sp.w / 2 + m && p.y > c[1] - m && p.y < c[1] + sp.h + 2) return true;
  }
  return false;
}

/** Whether the eye is in the robbers' tunnel, where the day shows at its mouth. */
const seesOut = (p) => Math.abs(p.x - TUNNEL.x) < 2.5 && p.z > 76 && p.y > 5 && p.y < 10.5;

/** Shows what can be seen from where you are, in the century you are in. */
function refreshWorld() {
  const out = !isInside, open = out || mouthInView;
  sky.mesh.setEnabled(open);
  for (const m of [ground, apron]) m.setEnabled(open && !plateau);
  plateau?.setVisible(open);
  plateau?.setEra(built ? 'built' : 'today');
  plateau?.setNight(light.dark);
  const core = out && (!built || !!rise);
  for (const m of shell.faces) m.setEnabled(core);
  shell.caster.setEnabled(core && !rise);
  climb.setEnabled(out && !built);
  blocks.setEnabled(out && !built);
  for (const m of north.meshes) m.setEnabled(out && !built);
  casing.setEnabled(out && built && (!rise || rise.from !== null));
  for (const m of neighbours) m.setEnabled(out && !built);
  ship?.root.setEnabled(out && built);
  scene.fogEnabled = open;
  light.indoors = isInside;
  scene.clearColor = Color4.FromHexString(out ? '#c9d6dfff' : '#000000ff');
}

function updateInside() {
  const eye = inXr() ? rig.headPosition() : active.position;
  const now = within(eye) && !seeThrough;
  const mouth = now && seesOut(eye);
  if (now === isInside && mouth === mouthInView) return;
  mouthInView = mouth;
  if (now === isInside) return refreshWorld();
  isInside = now;
  refreshWorld();
  setSoundPlace();
  render({ stay: true });
}

function setBuilt(on) {
  built = on;
  refreshWorld();
  light.refresh();
}

/** The hour; the stars and the city's lamps with it. */
function setHour(h, opts) {
  light.setHour(h, opts);
  plateau?.setNight(light.dark);
}

function setSeeThrough(on) {
  seeThrough = on;
  for (const m of xray) m.setEnabled(on);
  // The pyramid becomes a ghost.
  for (const m of [lit.core, lit.far, lit.built, lit.fine, lit.casing, ...north.materials]) {
    m.alpha = on ? 0.16 : 1;
    m.transparencyMode = on ? 2 : null;
  }
  blocks.setEnabled(!on && !isInside && !built);
  if (on) isInside = false;
  refreshWorld();
  if (on) blocks.setEnabled(false);
}

function setTorch(on) {
  torchOn = on;
  torch.setEnabled(on);
  interior.setTorch?.(on);
  setSoundPlace();
}

/** The pyramid part-built: its core up to `y`, its casing down to `from`. Nulls: as it stands. */
function setRise(y, from) {
  const was = rise;
  rise = y === null ? null : { y, from };
  for (const m of [lit.core, lit.far]) m.clipPlane = rise ? new Plane(0, 1, 0, -rise.y) : null;
  lit.built.clipPlane = rise && from !== null ? new Plane(0, -1, 0, from) : null;
  if (!was !== !rise || (was && rise && (was.from === null) !== (from === null))) refreshWorld();
}

// ---------------------------------------------------------------- sound

const audio = createAudio();
function setSoundPlace(name = null) {
  if (name) return audio.setPlace(name);
  if (isInside) return audio.setPlace(torchOn ? 'torch' : 'inside');
  const p = inXr() ? rig.headPosition() : active.position;
  audio.setPlace(p.y > 60 ? 'high' : 'outside');
}
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
addEventListener('keydown', () => audio.unlock());

// ---------------------------------------------------------------- going places

let rig = null;
let riding = false;
const inXr = () => !!rig?.inXr();

/** The screen fades to black, `change` happens, and it comes back (flat screens; the headset has its own). */
async function veil(change) {
  ui.veil.classList.add('on');
  await new Promise((r) => setTimeout(r, 320));
  try { await change(); } finally { ui.veil.classList.remove('on'); }
}

/** Puts you on your feet at `stand` facing `at`; `change` happens in the dark between. */
async function go(stand, at, change = null) {
  const to = V(...stand), look = V(...at);
  // Out on the plateau, on the ground as it really lies.
  if (plateau && Math.abs(to.y - GROUND) < 0.01 && Math.max(Math.abs(to.x), Math.abs(to.z)) > 122) to.y = plateau.groundY(to.x, to.z);
  if (inXr()) {
    crouch = 0;
    await rig.moveTo(to, look, change);
    updateInside();
    return;
  }
  await veil(async () => {
    await change?.();
    use(walker);
    walker.position.copyFrom(to.add(V(0, EYE, 0)));
    const low = lowCeiling(walker.position);
    if (low) walker.position.y = to.y + Math.min(EYE, low.h - 0.14);
    walker.setTarget(look);
    walker.cameraRotation?.set(0, 0);
    wheelPush = 0;
    updateInside();
  });
}

const PLACES = places(interior);
const placeOf = (id) => PLACES.find((p) => p.id === id);

/** To one of the places, exploring. */
async function travel(id) {
  const p = placeOf(id);
  if (!p) return;
  picked = id;
  mode = 'explore';
  cardOpen = true;
  page = 'card';
  render({ stay: true });
  await go(p.stand, p.at, () => {
    endVisitStage();
    if (seeThrough) setSeeThrough(false);
    if (built && p.inside) setBuilt(false);
  });
  render();
}

function overview() {
  picked = 'intro';
  if (inXr()) return travel('corner');
  return veil(() => {
    use(orbit);
    updateInside();
    render();
  });
}

// ---------------------------------------------------------------- the visit

const HARBOUR = { stand: [913, -40, 130], at: [0, 70, 0] }; // until the ship is in
let visit = null;
let staged = false; // a scene of the visit has set the hour, the century, the torch
const visitApp = {
  changed: () => render({ stay: true }),
  move: (s, change) => go(s.stand, s.at, change),
  /** Sets the stage for a scene, in the dark. */
  stage(s) {
    staged = true;
    if (seeThrough) setSeeThrough(false);
    setRise(null, null);
    setBuilt(s.era === 'built');
    torchPower = s.torch || 4;
    setTorch(!!s.torch);
    interior.setModern?.(!s.torch);
    setHour(s.hour ?? 10);
    if (s.id === 'ship' && ship) light.focus(ship.root.position, 36);
    else light.focus(Vector3.Zero(), 400);
    if (s.seeThrough) setSeeThrough(true);
    muons.mesh.setEnabled(!!s.seeThrough);
    setRiding(!!s.ride);
    if (s.ride) platform.position.set(...lift(0));
    setSoundPlace(s.sound);
  },
  setHour: (h) => setHour(h, { shadows: !rise }),
  setRise,
  /** Carries the platform, and you on it, to [x, y, z]. */
  ride(to) {
    const at = V(...to);
    const d = at.subtract(platform.position);
    platform.position.copyFrom(at);
    (inXr() ? rig.camera : walker).position.addInPlace(d);
  },
  next: () => visit.next(),
  ended() {
    endVisitStage();
    setHour(8.2);
    travel('corner');
  },
};

function setRiding(on) {
  riding = on;
  platform.setEnabled(on);
  const tp = rig?.xr.teleportation;
  if (tp && tp.attached === on) (on ? tp.detach() : tp.attach());
}

/** What a scene of the visit may have changed, put back. */
function endVisitStage() {
  if (!staged) return;
  staged = false;
  if (riding) setRiding(false);
  if (torchOn) setTorch(false);
  torchPower = 4;
  interior.setModern?.(true);
  muons.mesh.setEnabled(false);
  if (rise) setRise(null, null);
  if (seeThrough) setSeeThrough(false);
  if (built) setBuilt(false);
  light.focus(Vector3.Zero(), 400);
}

function startVisit(i = 0) {
  audio.unlock();
  mode = 'visit';
  cardOpen = true;
  page = 'card';
  picked = 'visit';
  render({ stay: true });
  return visit.start(i);
}

// ---------------------------------------------------------------- what the interface shows

let mode = 'home'; // home | explore | visit
let cardOpen = true;
let more = false; // the card's extra lines, on a flat screen
let picked = 'intro';
let page = 'card'; // card | places | people (the headset's card)
let presence = null;
let refreshPresence = () => {};
const card = createCard(scene, { name: 'giza-card', width: 0.78, height: 0.3 });
const act = (label, onClick, primary = false) => ({ label, onClick, primary });
const turn = (p) => () => { page = p; cardOpen = true; render(); };

function content() {
  if (page === 'people' && presence) return presenceCard(presence, act, turn('card'));
  if (page === 'places') {
    return {
      kicker: 'Go to', title: 'Places', body: '', fact: '',
      choices: PLACES.map((p) => act(p.title, () => travel(p.id))),
      actions: [act('Back', turn('card'), true)],
    };
  }
  if (mode === 'visit' && visit.state) {
    const s = visit.state;
    const actions = [];
    if (s.n > 0) actions.push(act('Back', visit.back));
    actions.push(act(s.next, visit.next, true));
    return { kicker: `The visit · ${s.n + 1} of ${s.of}`, title: s.title, body: s.line, fact: '', actions };
  }
  const p = placeOf(picked);
  if (p) {
    const i = PLACES.indexOf(p);
    const actions = [];
    if (i > 0) actions.push(act('Back', () => travel(PLACES[i - 1].id)));
    if (i < PLACES.length - 1) actions.push(act(`Next: ${PLACES[i + 1].short ?? PLACES[i + 1].title}`, () => travel(PLACES[i + 1].id), true));
    else actions.push(act('Start again', () => travel(PLACES[0].id), true));
    return { kicker: p.kicker, title: p.title, body: p.text, fact: p.fact, actions };
  }
  const a = ABOUT[picked] ?? ABOUT.intro;
  if (picked === 'intro') return { kicker: a.kicker, title: a.title, body: a.text, fact: '', actions: [act('Look around', close), act('Start the visit', () => startVisit(), true)] };
  return { kicker: a.kicker, title: a.title, body: a.text, fact: a.fact, source: picked === 'about' ? SOURCES : '', actions: [act('Close', close)] };
}

/** The headset card's strip. */
function tools() {
  if (page !== 'card') return [];
  const sound = act(audio.on ? 'Sound off' : 'Sound on', () => { audio.setOn(!audio.on); render({ stay: true }); });
  if (mode === 'visit') return [act('Leave the visit', () => visit.stop()), sound];
  const list = [act('The visit', () => startVisit()), act('Places', turn('places'))];
  if (!isInside) {
    list.push(act(built ? 'As today' : 'As built', () => pick(built ? 'today' : 'built')));
    list.push(act(light.following.name, () => pick('light')));
  }
  list.push(act(seeThrough ? 'Solid stone' : 'See through', () => pick('xray')));
  if (isInside) list.push(act(torchOn ? 'Lamps' : 'Torch', () => pick('torch')));
  if (presence && presence.state.status !== 'off') list.push(act('Visitors', turn('people')));
  list.push(sound);
  return list;
}

/** One of the things the bar changes. */
async function pick(what) {
  mode = 'explore';
  if (what === 'built' || what === 'today') {
    if (isInside) await travel('corner');
    setBuilt(what === 'built');
    picked = what;
  } else if (what === 'xray') {
    const on = !seeThrough;
    if (on && !inXr() && active === walker && within(walker.position)) await overview();
    setSeeThrough(on);
    if (!on) updateInside();
    picked = on ? 'xray' : picked === 'xray' ? 'intro' : picked;
  } else if (what === 'torch') {
    setTorch(!torchOn);
  } else if (what === 'light') {
    light.setHour(light.following.hour);
    picked = 'light';
  }
  cardOpen = true;
  render();
}

function close() {
  cardOpen = false;
  page = 'card';
  if (mode === 'home') mode = 'explore';
  render();
}

/** `stay`: leave the headset's card where it is (its words changed, not the place). */
function render({ stay = false } = {}) {
  const visiting = mode === 'visit';
  if (inXr()) {
    for (const el of [ui.card, ui.caption, ui.hero, ui.bar]) el.hidden = true;
    if (!cardOpen) return card.hide();
    card.setContent({ ...content(), tools: tools(), onClose: visiting ? null : close });
    if (stay && card.visible) return;
    card.place(rig.headPosition(), rig.headForward(), null, { distance: 1.3, drop: visiting ? 0.44 : 0.4 });
    return;
  }
  card.hide();
  document.body.classList.toggle('visiting', visiting);
  ui.hero.hidden = mode !== 'home';
  ui.bar.hidden = mode !== 'explore';
  ui.caption.hidden = !visiting;
  ui.walk.hidden = !(matchMedia('(pointer: coarse)').matches && active === walker && !riding);
  ui.hint.textContent = active === walker ? 'Drag to look · W A S D or the wheel to walk' : 'Drag to look round · scroll to get closer';
  ui.built.setAttribute('aria-pressed', String(built));
  ui.xray.setAttribute('aria-pressed', String(seeThrough));
  ui.torch.setAttribute('aria-pressed', String(torchOn));
  ui.torch.hidden = !isInside;
  ui.built.hidden = ui.light.hidden = isInside;
  ui.light.textContent = light.following.name;

  if (visiting) {
    ui.card.hidden = true;
    const s = visit.state;
    if (!s) return;
    ui.capKicker.textContent = s.title;
    if (ui.capLine.textContent !== s.line) ui.capLine.textContent = s.line;
    ui.capNext.textContent = s.next;
    ui.capNext.classList.toggle('pulse', s.done);
    ui.capBack.disabled = s.n === 0;
    if (ui.dots.children.length !== s.of) ui.dots.replaceChildren(...Array.from({ length: s.of }, () => document.createElement('li')));
    [...ui.dots.children].forEach((d, i) => { d.className = i < s.n ? 'past' : i === s.n ? 'now' : ''; });
    return;
  }
  ui.card.hidden = !cardOpen || mode === 'home';
  if (ui.card.hidden) return;
  const data = content();
  ui.kicker.textContent = data.kicker;
  ui.title.textContent = data.title;
  ui.body.textContent = data.body;
  ui.fact.textContent = data.fact;
  ui.fact.hidden = !data.fact || !more;
  ui.source.textContent = data.source ?? '';
  ui.source.hidden = !data.source;
  const buttons = data.actions.map((x) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = x.primary ? 'btn btn-primary' : 'btn';
    b.textContent = x.label;
    b.addEventListener('click', x.onClick);
    return b;
  });
  if (data.fact && !more) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-text';
    b.textContent = 'More';
    b.addEventListener('click', () => { more = true; render(); more = false; });
    buttons.unshift(b);
  }
  ui.actions.replaceChildren(...buttons);
}

// ---------------------------------------------------------------- headset: crouch in low passages

let crouch = 0;
function xrCrouch() {
  const cam = rig.camera;
  const head = cam.position;
  const low = lowCeiling(head);
  // How far down the world must move so your head clears the roof.
  const natural = head.y - crouch;
  const want = low ? Math.min(0, low.floor + low.h - 0.12 - natural) : 0;
  const d = want - crouch;
  if (Math.abs(d) < 0.005) return;
  cam.position.y += d;
  crouch = want;
}

// ---------------------------------------------------------------- each frame

const lastFeet = new Vector3();
let stride = 0;
/** A footstep for every stride you take (walking, not being carried or teleported). */
function steps() {
  const p = inXr() ? rig.camera.position : walker.position;
  if (!inXr() && active !== walker) return;
  const d = Math.hypot(p.x - lastFeet.x, p.z - lastFeet.z);
  lastFeet.copyFrom(p);
  if (riding || d > 0.6) return;
  stride += d;
  if (stride < 0.72) return;
  stride = 0;
  audio.step();
}

/** The torch in your right hand, or low on the right of the screen. */
function carryTorch(dt) {
  if (!torchOn) return;
  const hand = inXr() && rig.xr.input.controllers.find((c) => c.inputSource.handedness === 'right');
  let grip = hand && (hand.grip ?? hand.pointer);
  // A controller that has lost its place says it is where your head is.
  if (grip && Vector3.Distance(grip.absolutePosition, rig.headPosition()) < 0.22) grip = null;
  const holder = grip || (inXr() ? rig.camera : active);
  if (torch.root.parent !== holder) torch.root.parent = holder;
  if (grip) {
    torch.root.position.set(0, 0.02, 0.06);
    torch.root.rotation.set(0.5, 0, 0);
  } else {
    torch.root.position.set(0.5, -0.56, 0.95);
    torch.root.rotation.set(0.12, 0, -0.1);
  }
  const k = torch.tick(dt);
  if (interior.torch) {
    interior.torch.position.copyFrom(torch.light());
    interior.torch.intensity = torchPower * k;
  }
}

let frames = 0;
let last = performance.now();
let touched = false;
canvas.addEventListener('pointerdown', () => { touched = true; });
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
engine.runRenderLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // Until you take hold of it, the first view drifts slowly round.
  if (mode === 'home' && !touched && !still && active === orbit) orbit.alpha += dt * 0.012;
  walk(dt);
  visit?.tick(dt);
  carryTorch(dt);
  muons.tick(dt);
  steps();
  audio.tick(dt);
  const eye = inXr() ? rig.headPosition() : active.position;
  // (On the platform every stone in view is new: a little at a time, so the ride runs smoothly.)
  if (!isInside && !built && !seeThrough) blocks.update(eye, riding ? 0.9 : 1.8);
  if (++frames % 5 === 0) {
    plateau?.update(eye, sun.direction);
    updateInside();
  }
  scene.render();
});
addEventListener('resize', () => engine.resize());

// How far up the buttons reach, which the card and the Walk button keep clear of.
{
  const bar = $('.bar');
  const measure = () => {
    if (!bar.hidden) document.documentElement.style.setProperty('--bar-top', `${Math.ceil(innerHeight - bar.getBoundingClientRect().top)}px`);
  };
  new ResizeObserver(measure).observe(bar);
  addEventListener('resize', measure);
}

// ---------------------------------------------------------------- start

/** The real plateau, and Khufu's ship in its harbour. Without them the pyramid stands on a plain of sand. */
async function loadSite() {
  try {
    plateau = await buildPlateau(scene);
    const stand = (meshes) => {
      floors.push(...meshes);
      for (const m of meshes) rig?.xr.teleportation.addFloorMesh(m);
    };
    const cast = (meshes) => { for (const m of meshes) shadows.addShadowCaster(m, false); };
    stand([...plateau.floors]);
    plateau.onFloors = stand;
    plateau.onCasters = (meshes) => { cast(meshes); light.refresh(); };
    ship = await buildShip(scene);
    ship.root.position.copyFrom(plateau.harbour.position);
    ship.root.rotation.y = plateau.harbour.heading;
    const world = ship.root.computeWorldMatrix(true);
    stand([ship.deckFloor]);
    cast(ship.meshes);
    HARBOUR.stand = Vector3.TransformCoordinates(V(...ship.stand.fore).add(V(-0.5, 0.02, 1.2)), world).asArray();
    refreshWorld();
    plateau.ready.then(() => {
      cast(plateau.shadowCasters);
      refreshWorld();
      light.refresh();
    }).catch((err) => console.warn('[giza] part of the plateau is missing', err));
  } catch (err) {
    console.warn('[giza] the plateau could not load', err);
  }
}

async function start() {
  const t0 = performance.now();
  startHeadsetLog(() => ({ fps: Math.round(engine.getFps()), xr: inXr(), inside: isInside, chunks: blocks.count, mode, picked, built, seeThrough }));
  await loadSite();
  visit = createVisit(visitApp, scenes({ harbour: HARBOUR, extra: { ...interior.extra } }));
  await Promise.race([scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 8000))]);
  headsetNote('loaded', { ms: Math.round(performance.now() - t0) });
  const first = placeOf(new URLSearchParams(location.search).get('at')) ?? placeOf('corner');
  try {
    if (await xrSupported()) rig = await createXr(scene, { floorMeshes: floors, start: { position: V(...first.stand), lookAt: V(...first.at) } });
  } catch (err) {
    console.warn('[giza] VR unavailable', err);
  }
  startPresence();
  if (rig) startXr();
  continueInVr(rig, ui.vr);
  ui.loading.hidden = true;
  ui.sound.hidden = false;
  showSound();
  const q = new URLSearchParams(location.search);
  if (placeOf(q.get('at'))) await travel(q.get('at'));
  render();
}

function startXr() {
  rig.camera.minZ = 0.05;
  rig.camera.maxZ = 14000;
  ui.vr.hidden = false;
  document.body.classList.add('xr-ready');
  for (const panel of card.panels) rig.mirrorPanel(panel, { interactive: true });
  let framesSinceEnter = -1;
  rig.onChange((entered) => {
    document.body.classList.toggle('in-xr', entered);
    framesSinceEnter = entered ? 0 : -1;
    crouch = 0;
    audio.unlock();
    if (entered && mode === 'home') mode = 'explore';
    if (!entered) {
      setRiding(false);
      if (mode === 'visit') visit.stop();
      render();
    }
  });
  rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
    if (!riding) xrCrouch();
    if (framesSinceEnter < 0 || ++framesSinceEnter < 6) return;
    framesSinceEnter = -1;
    cardOpen = true;
    render();
  });
  // Outside, the places you can go are named out where they are.
  createSignposts(scene, rig, {
    shown: () => card.visible && mode === 'explore' && !isInside,
    far: 1300,
    list: () => PLACES.filter((p) => !p.inside).map((p) => {
      const [x, y, z] = p.stand;
      const ground = plateau && Math.abs(y - GROUND) < 0.01 ? plateau.groundY(x, z) : y;
      return { id: p.id, name: p.title, at: V(x, ground, z), go: () => travel(p.id) };
    }),
  });
  createMenuControls(scene, rig, card, { open: () => { cardOpen = true; render(); }, close });
}

/** Other people here: see them, and talk with those near you. */
function startPresence() {
  const getPose = () => {
    const area = built ? 1 : 0; // today's visitors and Khufu's time don't meet
    if (inXr()) return xrPose(rig, area);
    return active === walker ? { area, head: walker.position.clone(), forward: walker.getDirection(Vector3.Forward()) } : null;
  };
  try {
    presence = createPresence(scene, {
      subject: 'giza', getPose,
      onChange: (state) => {
        refreshPresence(state);
        if (inXr() && cardOpen && page === 'people') render({ stay: true });
      },
    });
    refreshPresence = mountPresenceControls(presence, $('.presence-controls'));
    refreshPresence(presence.state);
  } catch (err) {
    console.warn('[giza] visitors unavailable', err);
  }
}

// ---------------------------------------------------------------- the flat screen's buttons

ui.vr.addEventListener('click', async () => {
  if (!rig || inXr()) return;
  ui.vr.disabled = true;
  try { await rig.enter(); } catch (err) { console.error('[giza] could not enter VR', err); } finally { ui.vr.disabled = false; }
});
for (const b of document.querySelectorAll('[data-visit]')) b.addEventListener('click', () => startVisit());
$('[data-explore]').addEventListener('click', () => travel('corner'));
$('.card .card-close').addEventListener('click', close);
ui.capBack.addEventListener('click', () => visit.back());
ui.capNext.addEventListener('click', () => visit.next());
ui.capLeave.addEventListener('click', () => visit.stop());
ui.capLine.addEventListener('click', () => visit.skipLine());
ui.built.addEventListener('click', () => pick(built ? 'today' : 'built'));
ui.xray.addEventListener('click', () => pick('xray'));
ui.torch.addEventListener('click', () => pick('torch'));
ui.light.addEventListener('click', () => pick('light'));
ui.about.addEventListener('click', () => { if (mode !== 'visit') mode = 'explore'; picked = 'about'; cardOpen = true; render(); });
ui.retry.addEventListener('click', () => location.reload());
function showSound() {
  ui.sound.setAttribute('aria-pressed', String(audio.on));
  ui.sound.textContent = audio.on ? '♪' : '♪̸';
  ui.sound.title = audio.on ? 'Sound is on' : 'Sound is off';
}
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); showSound(); });

for (const [group, name] of [['out', 'Outside'], ['in', 'Inside'], ['closed', 'Closed to visitors']]) {
  const list = PLACES.filter((p) => p.group === group);
  if (!list.length) continue;
  const h = document.createElement('h3');
  h.textContent = name;
  const ul = document.createElement('ul');
  for (const p of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p.title;
    b.addEventListener('click', () => { ui.places.close(); travel(p.id); });
    const li = document.createElement('li');
    li.append(b);
    ul.append(li);
  }
  ui.list.append(h, ul);
}
ui.placesBtn.addEventListener('click', () => {
  ui.places.showModal();
  ui.placesBtn.setAttribute('aria-expanded', 'true');
});
ui.places.addEventListener('close', () => ui.placesBtn.setAttribute('aria-expanded', 'false'));
ui.places.addEventListener('click', (e) => { if (e.target === ui.places) ui.places.close(); });

addEventListener('keydown', (e) => {
  if (inXr() || e.target.closest?.('input, dialog')) return;
  if (e.key === 'Escape') close();
  if (mode !== 'visit') return;
  if (e.key === 'Enter' && !e.target.closest?.('button')) visit.next();
  if (e.key === ' ') { visit.skipLine(); e.preventDefault(); }
});

// Dev only: ?shot frames the homepage card's view with no interface, for a headless screenshot.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('shot')) {
  document.body.style.visibility = 'hidden';
  canvas.style.visibility = 'visible';
  touched = true;
  orbit.target.set(0, 42, 0);
  orbit.alpha = 0.62;
  orbit.beta = 1.44;
  orbit.radius = 330;
}
if (import.meta.env.DEV) {
  window.__giza = {
    shot: (width, height) => Tools.CreateScreenshotUsingRenderTargetAsync(engine, scene.activeCamera, { width, height }, 'image/png', 4),
    scene, engine, orbit, walker, blocks, travel, light, pick, setBuilt, setSeeThrough, setTorch, setRise, interior, PLACES, V, startVisit, get plateau() { return plateau; }, get ship() { return ship; }, get visit() { return visit; }, get rig() { return rig; },
  };
}

start().catch((err) => {
  console.error('[giza] failed to start', err);
  ui.pct.textContent = 'The pyramid could not load.';
  ui.retry.hidden = false;
});

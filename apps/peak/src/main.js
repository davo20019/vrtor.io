// VRtor Everest (/peak): the summit, and four other places to see it from, with the real mountains round you out to
// 260 km. Heights and colours come from satellites through the scripts in assets-src/peak (spec.md there says what is
// measured and what is made up).
//
// Flat screens: drag to look; WASD, the arrow keys, the wheel or a tap on the snow to walk. Headset: left stick or
// teleport, only along the safe strip.
import { Color4, Engine, HemisphericLight, Matrix, Mesh, Ray, Scene, UniversalCamera, Vector3, VertexData } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { createAir } from './air.js';
import { ABOUT, INTRO, PLACES, SOURCES, START, STOPS } from './content.js';
import { orderLand } from './depth.js';
import { createLand, createLook } from './land.js';
import { createNames } from './names.js';
import { createNear } from './near.js';
import { createSky } from './sky.js';
import { createSound } from './sound.js';
import { clock, sunAt, sunCode } from './sun.js';
import './style.css';

const canvas = document.querySelector('#scene');
const V = (x, y, z) => new Vector3(x, y, z);
const EYE = 1.62, D = Math.PI / 180;

const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
engine.setHardwareScalingLevel(1 / Math.min(2, devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.2, 0.3, 0.45, 1);
scene.skipPointerMovePicking = true;
scene.autoClear = true;
new HemisphericLight('hands', V(0.2, 1, 0.1), scene).intensity = 1.1;

const walker = new UniversalCamera('walker', V(0, EYE, 0), scene);
Object.assign(walker, { minZ: 0.06, maxZ: 900000, fov: 1.02, inertia: 0.6, angularSensibility: 1500 });
for (const k of ['FreeCameraKeyboardMoveInput', 'FreeCameraMouseWheelInput', 'FreeCameraTouchInput']) walker.inputs.removeByType(k);
scene.activeCamera = walker;
walker.attachControl(canvas, true);

// ---------------------------------------------------------------- the world

const air = createAir(scene), look = createLook(scene, air), land = createLand(scene, look), names = createNames(scene), sound = createSound();
orderLand(scene);
const sky = createSky(scene, look);
let near = null;
const inXr = () => stage.inXr();
const floors = {};
let here = null, floor = null;     // which place, and its floor
let hour = START.t, running = false, clouds = false, cloudNow = 0;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const side = V(0, 0, 0), up = V(0, 0, 0);
function pointSun(sun) {
  const v = look.v;
  v.sunDir.set(...sun.dir);
  side.set(v.sunDir.z, 0, -v.sunDir.x).normalize();
  Vector3.CrossToRef(v.sunDir, side, up);
  if (up.y < 0) up.scaleInPlace(-1);
  v.sunSide.copyFrom(side);
  v.sunUp.copyFrom(up);
  v.sunS = sunCode(sun.el);
  v.evening = sun.pm ? 1 : 0;
  v.shadeOn = smooth(-4, -1.5, sun.el) * (1 - smooth(6, 12, sun.el));
  near?.material.setFloat('elevation', sun.el);
}
function takeLight() {
  const v = look.v, l = air.light;
  v.sunHigh.copyFrom(l.sunHigh);
  v.sunLow.copyFrom(l.sunLow);
  v.skyUp.copyFrom(l.up);
  v.skySide.copyFrom(l.level);
  v.exposure = l.exposure;
  if (land.outline && v.shadeOn > 0) look.outline(land.outline);
}
const airFor = (sun) => ({ eyeKm: PLACES[here ?? 'top'].height / 1000, sun: sun.dir });
/** Sets the hour, all at once. */
function setHour(t) {
  hour = t;
  coming = null;
  const sun = sunAt(t);
  pointSun(sun);
  air.set(airFor(sun));
  takeLight();
}
/** In a headset, over a few frames, so nothing stops while the sky is worked out. */
let coming = null;
function bringHour(t) {
  hour = t;
  if (inXr()) coming = sunAt(t);
  else setHour(t);
}
/** A little of the day each frame: slow at sunrise and sunset, quick at noon. */
function runDay(dt) {
  const el = sunAt(hour).el;
  hour += dt * (el < 9 ? 0.022 : el < 25 ? 0.06 : 0.28);
  if (hour > 18.95) hour = 4.75;
  const sun = sunAt(hour);
  pointSun(sun);
  if (air.step(airFor(sun), inXr() ? 5 : 14)) takeLight();
}

function floorOf(id) {
  if (floors[id]) return floors[id];
  const q = land.plan.floors[id], m = new Mesh(`floor-${id}`, scene), vd = new VertexData(), ix = [];
  for (let k = 0; k < q.length / 3; k += 4) ix.push(k, k + 2, k + 1, k, k + 3, k + 2);
  vd.positions = q;
  vd.indices = ix;
  vd.applyToMesh(m);
  m.visibility = 0;
  m.freezeWorldMatrix();
  return (floors[id] = m);
}

/** Sets out a place: its land, what stands there, its floor, its wind. */
async function setOut(id) {
  if (here === id) return;
  const p = PLACES[id];
  await land.show(p.set, land.plan.stops[id].at);
  here = id;
  near.show(id, land.plan);
  names.show(id, land.plan, land.plan.stops[id].at);
  const next = floorOf(id);
  for (const f of Object.values(floors)) f.setEnabled(f === next);
  if (inXr()) {
    if (floor) stage.rig.xr.teleportation.removeFloorMesh(floor);
    stage.rig.xr.teleportation.addFloorMesh(next);
  }
  floor = next;
  look.v.wind = p.wind;
  sky.plume.setEnabled(id !== 'top');
  sky.drift.setEnabled(p.drift);
  sound.place(p.wind, p.cloth);
}

// ---------------------------------------------------------------- getting about

const veil = document.createElement('div');
veil.className = 'veil';
veil.innerHTML = '<p></p>';
document.body.append(veil);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let moving = false, queued = null;

/** Where a spot stands you, and what it looks at. */
function aim(spot) {
  const [x, z] = spot.stand, p = onFloor(V(x, 1, z)), [az, el] = spot.look, r = 50;
  return { feet: p, at: V(p.x + Math.sin(az * D) * Math.cos(el * D) * r, p.y + EYE + Math.sin(el * D) * r, p.z + Math.cos(az * D) * Math.cos(el * D) * r) };
}
const high = (id) => PLACES[id].height > 7000;
async function arrive(spot) {
  const t = setTimeout(() => (veil.firstChild.textContent = 'Loading…'), 350);
  try { await setOut(spot.at); } finally { clearTimeout(t); veil.firstChild.textContent = ''; }
  // the sea of cloud is seen from above: the two low places would stand in it
  if (!high(spot.at)) clouds = false;
  else if (stop >= 0) clouds = !!spot.clouds;
  cloudNow = Number(clouds);
  if (spot.t) { running = false; setHour(spot.t); }
  else setHour(hour);
}
async function go(spot) {
  if (moving) { queued = spot; return; }
  moving = true;
  try {
    if (inXr()) {
      // The floor there isn't known until it's loaded, so load it first; the fade then hides the change.
      await land.load(PLACES[spot.at].set);
      const stand = V(spot.stand[0], heightAt(spot.at, ...spot.stand), spot.stand[1]), [az, el] = spot.look;
      const at = stand.add(V(Math.sin(az * D) * 50, EYE + Math.sin(el * D) * 50, Math.cos(az * D) * 50));
      await stage.rig.moveTo(stand, at, () => arrive(spot));
      return;
    }
    veil.classList.add('on');
    await wait(260);
    await arrive(spot);
    face(spot);
    glide = null;
    await new Promise((r) => scene.onAfterRenderObservable.addOnce(r));
  } finally {
    moving = false;
    const q = queued;
    queued = null;
    if (q) go(q);
    else veil.classList.remove('on');
    stage.render();
  }
}
function face(spot) {
  const { feet, at } = aim(spot);
  walker.position.set(feet.x, feet.y + EYE, feet.z);
  // on a tall screen the card covers the foot: look lower, so the view sits above it
  walker.setTarget(at);
  walker.fov = spot.fov ?? 1.02;
  if (innerWidth < innerHeight) walker.rotation.x += 0.12;
}
/** The ground's height near a place, from the small grid that comes with it. */
function heightAt(id, x, z) {
  const g = land.plan.ground[id], i = Math.round((x + g.half) / g.c), j = Math.round((z + g.half) / g.c);
  return g.h[Math.min(g.n - 1, Math.max(0, j)) * g.n + Math.min(g.n - 1, Math.max(0, i))];
}

const ray = new Ray(V(0, 0, 0), V(0, -1, 0), 6);
const isFloor = (m) => m === floor;
function groundAt(x, z, fromY) {
  ray.origin.set(x, fromY + 2, z);
  ray.length = 9;
  const hit = scene.pickWithRay(ray, isFloor);
  return hit?.hit ? hit.pickedPoint.y : null;
}
function onFloor(p) {
  const y = groundAt(p.x, p.z, p.y + 1.6);
  p.y = y ?? heightAt(here, p.x, p.z);
  return p;
}

const keys = new Set();
addEventListener('keydown', (e) => { if (!e.target.closest?.('button')) keys.add(e.key.toLowerCase()); });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
let wheelPush = 0, glide = null, down = null, mouse = null;
canvas.addEventListener('wheel', (e) => { wheelPush -= Math.sign(e.deltaY) * 0.4; e.preventDefault(); }, { passive: false });
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; sound.start(); });
canvas.addEventListener('pointermove', (e) => { mouse = e; });
canvas.addEventListener('pointerleave', () => { mouse = null; });
const rayTo = (e) => {
  const s = canvas.getBoundingClientRect();
  return scene.createPickingRay((e.clientX - s.left) * (engine.getRenderWidth() / s.width), (e.clientY - s.top) * (engine.getRenderHeight() / s.height), Matrix.IdentityReadOnly, walker);
};
canvas.addEventListener('pointerup', (e) => {
  if (!down || down.id !== e.pointerId || inXr()) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9 || performance.now() - down.t > 350) return;
  const r = rayTo(e);
  r.length = 40;
  const hit = scene.pickWithRay(r, isFloor);
  if (hit?.hit) glide = hit.pickedPoint.clone();
  else mouse = e;     // a tap on a mountain: its name
});

function step(p, mv) {
  if (groundAt(p.x + mv.x, p.z + mv.z, p.y) === null) return false;
  p.x += mv.x;
  p.z += mv.z;
  return true;
}
const fwd = V(0, 0, 1), right = V(1, 0, 0), mv = V(0, 0, 0), FORWARD = Vector3.Forward(), tmp = V(0, 0, 0);
function walk(dt) {
  if (inXr() || !floor || moving) return;
  walker.getDirectionToRef(FORWARD, fwd);
  fwd.y = 0;
  fwd.normalize();
  right.set(fwd.z, 0, -fwd.x);
  mv.setAll(0);
  const k = (a, b) => keys.has(a) || keys.has(b);
  if (k('w', 'arrowup')) mv.addInPlace(fwd);
  if (k('s', 'arrowdown')) mv.subtractInPlace(fwd);
  if (k('d', 'arrowright')) mv.addInPlace(right);
  if (k('a', 'arrowleft')) mv.subtractInPlace(right);
  const p = walker.position;
  if (mv.lengthSquared() > 0) { mv.normalize().scaleInPlace(1.1 * dt); glide = null; }
  if (wheelPush) {
    const s = Math.sign(wheelPush) * Math.min(Math.abs(wheelPush), 2 * dt);
    mv.addInPlace(tmp.copyFrom(fwd).scaleInPlace(s));
    wheelPush -= s;
    glide = null;
  }
  if (glide) {
    const l = Math.hypot(glide.x - p.x, glide.z - p.z);
    if (l < 0.05) glide = null;
    else mv.set(glide.x - p.x, 0, glide.z - p.z).scaleInPlace(Math.min(l, 1.2 * dt) / l);
  }
  if (mv.lengthSquared() > 0) {
    const { x, z } = mv;
    if (!step(p, mv) && !step(p, mv.set(x, 0, 0)) && !step(p, mv.set(0, 0, z))) { wheelPush = 0; glide = null; }
    const feet = groundAt(p.x, p.z, p.y);
    if (feet !== null) p.y += (feet + EYE - p.y) * Math.min(1, dt * 8);
  }
}

// ---------------------------------------------------------------- the cards

let stop = -1, topic = 'intro';
function travel(i) {
  stop = i;
  stage.show();
  return go(STOPS[i]);
}
function overview() {
  stop = -1;
  topic = 'intro';
  stage.show();
  return go(START);
}
function visit(id) {
  stop = -1;
  topic = 'intro';
  const s = id === 'top' ? START : STOPS.find((q) => q.at === id);
  stage.show();
  return go({ ...s, t: undefined });
}
const readout = () => { const p = PLACES[here ?? 'top']; return `${clock(hour)} · ${p.height.toLocaleString('en-US')} m · air ${Math.round((p.hpa / 1013) * 100)}% of sea level`; };

function content() {
  if (stop >= 0) {
    const s = STOPS[stop], small = innerWidth < 600 && !inXr();
    const actions = [stop > 0 ? act('Back', () => travel(stop - 1)) : act('Start', overview)];
    if (stop < STOPS.length - 1) actions.push(act(small ? 'Next' : `Next: ${STOPS[stop + 1].title}`, () => travel(stop + 1), { primary: true }));
    else actions.push(act('Back to the top', overview, { primary: true }));
    return { kicker: `${stop + 1} of ${STOPS.length} · ${s.kicker}`, title: s.title, body: s.text, fact: s.fact, source: readout(), actions };
  }
  if (topic === 'about') return { kicker: ABOUT.kicker, title: ABOUT.title, body: ABOUT.text, fact: ABOUT.fact, source: ABOUT.source, actions: [act('Back', () => { topic = 'intro'; stage.render(); }), act('Take the tour', () => travel(0), { primary: true })] };
  const p = PLACES[here ?? 'top'], small = innerWidth < 600 && !inXr(), places = Object.entries(PLACES).map(([id, q]) => act(q.name, () => visit(id), { pressed: id === here }));
  const spot = here && here !== 'top' ? STOPS.find((q) => q.at === here) : null;
  if (topic === 'places') return { kicker: INTRO.kicker, title: 'Where to stand', choices: places, actions: [act('Back', () => { topic = 'intro'; stage.render(); })] };
  return {
    kicker: spot?.kicker ?? INTRO.kicker, title: spot ? p.name : INTRO.title, body: (spot ?? INTRO).text, fact: (spot ?? INTRO).fact, source: readout(),
    actions: [act('Take the tour', () => travel(0), { primary: true }), ...(small ? [act('Places', () => { topic = 'places'; stage.render(); })] : []), act('About', () => { topic = 'about'; stage.render(); })],
    choices: small ? [] : places,
  };
}

const TIMES = [['Dawn', 5.32], ['Morning', 7.5], ['Noon', 11.9], ['Sunset', 18.35]];
const sameHour = (t) => !running && Math.abs(hour - t) < 0.2;
const pickHour = (t) => () => { running = false; bringHour(t); stage.render(); };
const runLabel = () => (running ? 'Stop the clock' : 'Run the day');
const toggles = () => [
  act(runLabel(), () => { running = !running; stage.render(); }, { pressed: running }),
  act('Names', () => { names.setAll(!names.all); stage.render(); }, { pressed: names.all }),
  ...(high(here ?? 'top') ? [act('Clouds', () => { clouds = !clouds; stage.render(); }, { pressed: clouds })] : []),
  act(sound.on ? 'Sound off' : 'Sound on', () => { sound.set(!sound.on); sound.start(); stage.render(); }),
];
const bar = () => [...TIMES.map(([n, t]) => act(n, pickHour(t), { pressed: sameHour(t) })), ...toggles()];
const tools = () => [...TIMES.filter((t) => t[0] !== 'Morning').map(([n, t]) => act(n, pickHour(t))), ...toggles().slice(0, 3)];

let entered = false;
const stage = createStage({
  code: 'peak', scene, engine, content, bar, tools,
  hint: () => 'Drag to look · WASD or tap the snow to walk · point at a mountain for its name',
  xr: () => ({ floorMeshes: floor ? [floor] : [], start: { position: V(START.stand[0], heightAt('top', ...START.stand), START.stand[1]), lookAt: V(20, 0, -50) } }),
  clip: { minZ: 0.06, maxZ: 900000 },
  onEnter: (rig) => {
    entered = true;
    sound.start();
    for (const f of Object.values(floors)) rig.xr.teleportation.removeFloorMesh(f);
    rig.xr.teleportation.addFloorMesh(floor);
    const p = walker.position.clone();
    p.y -= EYE;
    rig.moveTo(p, walker.position.add(walker.getDirection(FORWARD).scale(4)));
  },
  onExit: (rig) => {
    walker.detachControl();
    walker.attachControl(canvas, true);
    scene.activeCamera = walker;
    if (!entered) return;
    entered = false;
    const h = rig.headPosition(), f = rig.headForward(), g = groundAt(h.x, h.z, h.y - 1);
    if (g !== null) { walker.position.set(h.x, g + EYE, h.z); walker.setTarget(walker.position.add(f)); }
  },
  onXrFrame: (rig) => {
    let dir = null;
    for (const c of rig.xr.input.controllers) if (c.pointer && c.inputSource.handedness === 'right') { c.pointer.getDirectionToRef(FORWARD, tmp); dir = tmp; }
    names.point(dir);
  },
});

scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000), v = look.v;
  walk(dt);
  if (running && !moving) runDay(dt);
  else if (coming && !moving && air.step(airFor(coming), 8)) { pointSun(coming); coming = null; takeLight(); }
  v.time = (v.time + dt) % 3600;
  cloudNow += (Number(clouds) - cloudNow) * Math.min(1, dt * 1.2);
  if (Math.abs(clouds - cloudNow) < 0.004) cloudNow = Number(clouds);
  v.cloudOn = cloudNow;
  sky.sea.setEnabled(cloudNow > 0.5);
  look.drift.x = v.time * -6;
  look.drift.y = v.time * 2;
  const cam = scene.activeCamera ?? walker;
  v.eyeAt.copyFrom(cam.globalPosition).subtractInPlace(v.landAt);
  if (!inXr()) names.point(mouse && mouse.pointerType !== 'touch' ? rayTo(mouse).direction : null);
  look.push();
});

stage.start((async () => {
  await land.open();
  stage.progress('10%');
  near = createNear(scene, look, await land.picture('rock.webp', { wrap: true }));
  stage.progress('30%');
  const first = new URLSearchParams(location.search).get('at');
  const spot = PLACES[first] && first !== 'top' ? STOPS.find((q) => q.at === first) : START;
  await land.load('top');
  stage.progress('90%');
  await setOut(spot.at);
  setHour(spot.t);
  face(spot);
})()).then(() => {
  setTimeout(() => ['col', 'kala', 'rong'].reduce((p, id) => p.then(() => land.load(id)), Promise.resolve()).catch((err) => console.warn('[peak]', err)), 2500);
});
engine.runRenderLoop(() => scene.render());

if (import.meta.env.DEV) {
  window.__vr = {
    scene, engine, stage, walker, land, look, air, names, sky, STOPS, PLACES, START,
    stop: travel, go, visit, setHour,
    view: (az, el, fov) => { walker.rotation.set(-el * D, az * D, 0); if (fov) walker.fov = fov; },
    clouds: (on) => { clouds = on; cloudNow = Number(on); },
    still: () => { sky.drift.setEnabled(false); },
    hideCard: () => stage.close(),
    bare: () => document.head.insertAdjacentHTML('beforeend', '<style>body > *:not(canvas):not(:has(canvas)) { display: none !important }</style>'),
    stats: () => ({ meshes: scene.getActiveMeshes().length, tris: Math.round(scene.getActiveIndices() / 3), draws: engine._drawCalls?.current }),
  };
}

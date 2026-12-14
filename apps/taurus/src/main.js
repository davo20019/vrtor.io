import { Color4, Engine, FreeCamera, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { ABOUT, DRIVING, PLACES, STOPS } from './content.js';
import { createAboard } from './aboard.js';
import { loadGround } from './ground.js';
import { loadThings, model } from './things.js';
import { createDents, createFigure, createFloor, createPrints, createRocks } from './body.js';
import { createDust } from './dust.js';
import { createGloves } from './gloves.js';
import { createSuit } from './suit.js';
import { createBareHands } from './hands.js';
import { G, R, carry, met, release, stop as stopAt } from './physics.js';
import { EYES, ON_STICK, PAN } from './lrv.js';
import { createSky } from './sky.js';
import { createSound } from './sound.js';
import { onPhoneTurn } from '@vrtor/xr-shell';

const EYE = 1.66, DEG = Math.PI / 180, EDGE = 39;
/** Off the ground at this speed (m/s), a hop rises half a metre and lasts a second and a half. */
const HOP = 1.27;
/** How hard your boots can push you along (m/s²): friction is a share of your weight, and here that's a sixth. */
const PUSH = 0.8 * G;
/** How fast the headset's walking stick goes, pushed right over (xr-shell's walk.js), and where it starts. Pushed part way
 * you walk; right over, you skip (pose.js's LOPE). */
const STRIDE = 1.4, DEAD = 0.15;
/** On a screen (m/s): the crew's slow walk, and the skip they broke into to cover ground, after holding a way this long (s). */
const WALKING = 0.65, SKIPPING = 1.5, BREAK = 1.2;
const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const canvas = $('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1);
scene.skipPointerMovePicking = true;
// The sky and the far hills are drawn first (group 0); everything else over them, whatever its depth.
scene.onNewMeshAddedObservable.add((m) => { if (!m.renderingGroupId && !m.isSky) m.renderingGroupId = 1; });

const camera = new FreeCamera('camera', new Vector3(0, EYE, 0), scene);
camera.minZ = 0.06;
camera.maxZ = 120000;
camera.inputs.clear();

const sky = createSky(scene);
const prints = createPrints();
const floor = createFloor(scene);
const figure = createFigure();
const dents = createDents();
const dust = createDust(scene);
const sound = createSound();
let rig = null, rocks = null, gloves = null, suit = null;
const inXr = () => !!rig?.inXr();

// ---------------------------------------------------------------- places
/** `seat`: what you're sitting on, if you are: { at: [x, y, z] the middle of its back edge, yaw, feet: how far below it they rest (m) }. */
const state = { step: 0, card: 'tour', place: null, exposure: 2.2, seat: null };
const places = new Map();
let here = null;
function load(name) {
  if (!places.has(name)) {
    places.set(name, (async () => {
      const ground = await loadGround(scene, name, PLACES[name].objects);
      ground.setEnabled(false);
      const things = await loadThings(scene, ground, PLACES[name]);
      things.setEnabled(false);
      return { name, ground, things };
    })());
    places.get(name).catch(() => places.delete(name));
  }
  return places.get(name);
}
async function arrive(stop) {
  const p = await load(stop.place);
  leave();
  if (here !== p) {
    here?.ground.setEnabled(false);
    here?.things.setEnabled(false);
    // Only this place and the one before it stay in memory.
    for (const [name, other] of places) {
      if (name === p.name || name === here?.name) continue;
      places.delete(name);
      other.then((o) => { o.things.dispose(); o.ground.dispose(); });
    }
    here = p;
    p.ground.setEnabled(true);
    p.things.setEnabled(true);
    sky.aim(p.ground.site);
    prints.use(p.ground);
    dents.use(p.ground);
    rocks?.clear();
    light();
    for (const m of [...p.ground.materials, ...p.things.materials]) m.setVector3('sunDir', new Vector3(...p.ground.site.sun));
  }
  // The Rover's where they parked it.
  p.ground.roam(true);
  p.things.lrv.home();
  lay(0, 0);
  stand(stop);
}
/** This place's Sun and shadows, for what goes with you. */
function light() {
  for (const m of [dust.material, gloves?.material, suit?.material]) {
    if (!m || !here) continue;
    here.things.shade(m);
    m.setVector3('sunDir', new Vector3(...here.ground.site.sun));
  }
  const { name, date, far } = PLACES[here.name];
  gloves?.cuff({ title: 'Apollo 17', rows: [['Where', name], ['When', date], ['To Challenger', far], ['Your weight', 'one sixth']] });
}
/** Where your feet are, and how fast you're going. `up`: off the ground, with nothing to push on until you're down. */
const me = { x: 0, z: 0, floor: 0, v: 0, vx: 0, vz: 0, up: false };
/** In the headset: how fast the stick, or a hop, is carrying you; and, for both, where you're trying to go. */
const glide = { x: 0, z: 0 }, want = { x: 0, z: 0 };
function stand(stop) {
  const { at: [x, z], look: [lx, lz], up = 0 } = tall() ? { ...stop, ...stop.phone } : stop;
  grounded();
  Object.assign(me, { x, z, v: 0, vx: 0, vz: 0, floor: here.ground.height(x, z) });
  glide.x = glide.z = 0;
  view.yaw = camera.rotation.y = Math.atan2(lx - x, lz - z) - (stage.isOpen && wide() ? 0.13 : 0);
  view.pitch = camera.rotation.x = -up * DEG + (tall() && stage.isOpen ? 0.16 : 0);
  here.ground.centre(x, z);
}
const tall = () => engine.getRenderHeight() > engine.getRenderWidth();
const wide = () => !tall() && canvas.clientWidth > 900;

let going = false, seen = false;
/** Goes to a stop: a blink, and you are there. */
async function go(i) {
  if (going) return;
  going = true;
  aboard.leave(true);
  sound.hush();
  state.step = i;
  state.card = 'tour';
  const stop = STOPS[i];
  try {
    if (inXr()) {
      const [x, z] = stop.at, [lx, lz] = stop.look, eye = rig.camera.position.y;
      await rig.moveTo(new Vector3(x, 0, z), new Vector3(x + (lx - x) * 10, eye, z + (lz - z) * 10), async () => { await arrive(stop); });
      settle();
    } else if (seen) {
      $('.black').classList.add('on');
      await Promise.all([load(stop.place), new Promise((r) => setTimeout(r, 280))]);
      await arrive(stop);
      await new Promise((r) => setTimeout(r, 150));
      $('.black').classList.remove('on');
    } else await arrive(stop);
    seen = true;
    sound.tune(stop.radio?.[0]);
  } finally {
    going = false;
  }
  stage.show();
  // The next place, ready before you ask for it.
  const next = STOPS[i + 1];
  if (next && next.place !== stop.place) setTimeout(() => { if (state.step === i) load(next.place).catch(() => undefined); }, 2500);
}

// ---------------------------------------------------------------- moving
const view = { yaw: 0, pitch: 0, zoom: 1 };
const keys = new Set(), pointers = new Map();
let pinch = 0;

// ---------------------------------------------------------------- aboard Challenger
const bare = createBareHands();
const aboard = createAboard({
  scene, engine, camera, me, view, want, sound, inXr, bare, at: () => here, stage: () => stage, rig: () => rig, gloves: () => gloves,
  dust, buzz: (source, v, ms) => buzz(source, v, ms), outside: { get floor() { return floor.mesh; }, settle: () => settle(), home: () => lay(0, 0) },
});

for (const ev of ['pointerup', 'keydown', 'touchend']) addEventListener(ev, () => sound.start());
canvas.addEventListener('pointerdown', (e) => { pointers.set(e.pointerId, e); canvas.setPointerCapture(e.pointerId); pinch = 0; });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => pointers.delete(e.pointerId));
canvas.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId);
  if (!was || inXr()) return;
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    const [a, b] = [...pointers.values()];
    const gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) view.zoom = clamp(view.zoom * (pinch / gap), 0.15, 1.3);
    pinch = gap;
    return;
  }
  const k = camera.fov / canvas.clientHeight;
  view.yaw -= (e.clientX - was.clientX) * k;
  view.pitch = clamp(view.pitch - (e.clientY - was.clientY) * k, -1.5, 1.5);
});
onPhoneTurn((yaw, pitch) => {
  if (inXr()) return;
  view.yaw += yaw;
  view.pitch = clamp(view.pitch - pitch, -1.5, 1.5);
});
// A click, not a drag: what you point at aboard Challenger.
let pressed = null;
canvas.addEventListener('pointerdown', (e) => { pressed = [e.offsetX, e.offsetY]; });
canvas.addEventListener('pointerup', (e) => { if (pressed && Math.hypot(e.offsetX - pressed[0], e.offsetY - pressed[1]) < 6) aboard.click(e.offsetX, e.offsetY); pressed = null; });
canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) aboard.pointer(e.offsetX, e.offsetY); });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom = clamp(view.zoom * Math.exp(clamp(e.deltaY, -80, 80) * 0.002), 0.15, 1.3); }, { passive: false });
const KEYS = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0], arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0] };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); keys.add(k); if (!e.repeat && !ride.on) hop(); return; }
  if (k === 'shift') keys.add(k);
  if (!KEYS[k]) return;
  e.preventDefault();
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-walk]')) {
  const d = `walk:${b.dataset.walk}`;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(d); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => keys.delete(d));
}
$('[data-hop]').addEventListener('pointerdown', (e) => { e.preventDefault(); if (ride.on) { keys.add(' '); e.target.setPointerCapture(e.pointerId); } else hop(); });
for (const ev of ['pointerup', 'pointercancel']) $('[data-hop]').addEventListener(ev, () => keys.delete(' '));

function hop() {
  if (aboard.on || me.up || going || !here || ride.on) return;
  me.up = true;
  me.v = HOP;
  if (inXr()) { glide.x = me.vx; glide.z = me.vz; }
  sound.step(0.8);
  // In the air there's nothing to push on: no walking, and no jumping ahead, until you're down.
  if (!inXr()) return;
  aloft = true;
  rig.xr.teleportation?.removeFloorMesh(floor.mesh);
}
let aloft = false;
function grounded() {
  me.up = false;
  if (!aloft) return;
  aloft = false;
  rig.xr.teleportation?.addFloorMesh(floor.mesh);
}
/** Keeps a place out of what's solid and on the ground there is. `landed`: you've just jumped there. */
function keepOut(p, landed = false) {
  const { hard } = here.things, close = hard.ready && !landed;
  for (const [x, z, r, core] of here.things.solids) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), gap = (close ? core : r) + 0.3;
    if (d < gap && d > 1e-3) { p.x = x + (dx / d) * gap; p.z = z + (dz / d) * gap; }
  }
  if (close) stopAt(p, me.floor, 1.7, hard);
  const ex = p.x - yard.x, ez = p.z - yard.z, d = Math.hypot(ex, ez);
  if (d > EDGE) { p.x = yard.x + ex * EDGE / d; p.z = yard.z + ez * EDGE / d; }
}
/** The middle of the ground you can walk on: the place's own, or the Rover where you've left it far off. */
const yard = { x: 0, z: 0 };
function lay(x, z) {
  Object.assign(yard, { x, z });
  floor.lay(here.ground.height, x, z);
}
/** Off the ground: up and down by the Moon's pull alone, until your feet meet the ground, wherever that is by then. */
function fall(dt, ground) {
  me.floor += me.v * dt - 0.5 * G * dt * dt;
  me.v -= G * dt;
  if (me.floor > ground || me.v > 0) return;
  dust.puff(me.x - 0.1, ground + 0.02, me.z, 0.7 - me.v, [me.vx, me.vz], 26);
  dust.puff(me.x + 0.1, ground + 0.02, me.z, 0.7 - me.v, [me.vx, me.vz], 26);
  me.floor = ground;
  sound.land(-me.v);
  if (bounding()) {
    // Keep hold of the button and you lope, as they did: push off again the moment you're down, the way you're heading.
    const now = inXr() ? glide : { x: me.vx, z: me.vz };
    const ax = want.x - now.x, az = want.z - now.z, a = Math.hypot(ax, az), k = a > 0.5 ? 0.5 / a : 1;
    now.x += ax * k;
    now.z += az * k;
    if (!inXr()) { me.vx = now.x; me.vz = now.z; }
    me.v = HOP * 0.72;
    return;
  }
  me.v = 0;
  grounded();
}
/** Whether the hop button is being held. */
function bounding() {
  if (!inXr()) return keys.has(' ');
  return rig.xr.input.controllers.some((c) => ['b-button', 'y-button'].some((id) => c.motionController?.getComponent(id)?.pressed));
}

// ---------------------------------------------------------------- rocks
const hands = { left: null, right: null };
const was = { left: [], right: [] }, turned = { left: [], right: [] }, shut = { left: false, right: false };
let holding = null, grasp = null, against = false;
/** Each glove: where what it touches lets it be, what that is, and how fast the hand goes (m/s). */
const palms = { left: { p: new Vector3(), off: new Vector3(), what: null, speed: 0 }, right: { p: new Vector3(), off: new Vector3(), what: null, speed: 0 } };
const PALM = 0.045;
const buzz = (source, v, ms) => { try { source?.motionController?.pulse(v, ms); } catch { /* bare hands */ } };
/** Somewhere in front of you, where a hand would be. */
const ahead = new Vector3();
function before() {
  const cam = scene.activeCamera ?? camera, f = cam.getDirection(Vector3.Forward()), x = cam.getDirection(Vector3.Right()), u = cam.getDirection(Vector3.Up());
  return ahead.copyFrom(cam.globalPosition).addInPlace(f.scale(0.75)).addInPlace(x.scale(0.26)).addInPlace(u.scale(-0.2));
}
function rock() {
  if (!rocks || aboard.on) return;
  if (!rocks.held) {
    rocks.take(here.things.pebble, hands.right ?? hands.left ?? before());
    holding = inXr() ? 'open' : 'flat';
    grasp = null;
  } else if (!inXr()) {
    const f = camera.getDirection(Vector3.Forward());
    rocks.throw(f.scale(5.5).add(new Vector3(me.vx, 2.6, me.vz)));
  } else rocks.throw(Vector3.Zero(), Vector3.Zero());
  stage.render();
}

// ---------------------------------------------------------------- words and buttons
const touch = matchMedia('(pointer: coarse)').matches;
const HOW = {
  xr: 'Left stick: walk; push it right over and you skip, as Gene Cernan did. Right stick: jump ahead and turn. B or Y: hop, at a sixth of your weight.',
  flat: 'Drag to look round. W, A, S, D or the arrow keys walk; keep going, or hold Shift, and you skip, as Gene Cernan did. Space hops, at a sixth of your weight.',
  touch: 'Drag to look round. Close this card for the buttons to walk and hop. Keep walking and you break into a skip.',
};
/** While you hold a rock: 12 cm of basalt. */
const HELD = {
  xr: 'Hold the grip, or pinch, and let go to throw. It is as hard to swing as 1.5 kg ever is, but weighs what 250 g does at home. With no air, it goes about six times as far.',
  flat: 'It has the mass of 1.5 kg, but weighs what 250 g does at home. Thrown just as hard, with no air, it goes about six times as far.',
};
function content() {
  if (ride.on && state.card !== 'about') {
    return {
      kicker: DRIVING.kicker, title: DRIVING.title, body: DRIVING.body, fact: DRIVING.how[inXr() ? 'xr' : touch ? 'touch' : 'flat'],
      actions: [act('Back to the tour', () => go(state.step)), act('Get out', alight, { primary: true })],
    };
  }
  if (state.card === 'about') {
    return { kicker: 'Apollo 17', ...ABOUT, actions: [act('Back to the tour', () => { state.card = 'tour'; stage.render(); }, { primary: true })] };
  }
  if (aboard.on) return aboard.card();
  const stop = STOPS[state.step];
  return {
    kicker: `${state.step + 1} of ${STOPS.length} · ${stop.name}`,
    title: stop.title, body: stop.body,
    choices: stop.name === 'The lunar module' ? aboard.flights() : [],
    fact: sound.playing && stop.radio ? `On the radio, as recorded in 1972: ${stop.radio[1]}.` : rocks?.held ? HELD[inXr() ? 'xr' : 'flat'] : stop.how ? HOW[inXr() ? 'xr' : touch ? 'touch' : 'flat'] : stop.fact,
    actions: [
      ...(STOPS[state.step].name === 'The lunar module' ? [act('Climb aboard', () => aboard.climb())] : []),
      ...(state.step > 0 ? [act('Back', () => go(state.step - 1))] : []),
      act('About', () => { state.card = 'about'; stage.render(); }),
      ...(stop.drive ? [act('Drive it', board)] : []),
      act(state.step < STOPS.length - 1 ? 'Next' : 'Start again', () => go((state.step + 1) % STOPS.length), { primary: true }),
    ],
  };
}
const controls = () => [
  ...(aboard.on ? aboard.buttons() : [
  act(ride.on ? 'Get out' : 'Drive the Rover', ride.on ? alight : board),
  ...(ride.on ? [] : [...(inXr() || !touch ? [act('Hop', hop)] : []),
  act(rocks?.held ? (inXr() ? 'Drop the rock' : 'Throw the rock') : 'Pick up a rock', rock),
  ...(here?.name === 'lm' ? [act('Climb aboard', () => aboard.climb())] : [])]),
  ]),
  act('Radio', () => { sound.start(); if (!sound.on) sound.set(true); if (sound.playing) sound.hush(); else sound.tune(STOPS[state.step].radio?.[0]); stage.render(); }, { pressed: !!sound.playing }),
  act('Sound', () => { sound.start(); sound.set(!sound.on); stage.render(); }, { pressed: sound.on }),
];
const stage = createStage({
  code: 'taurus', scene, engine, content,
  bar: () => [...(stage.isOpen ? [] : [act('Tour', () => stage.show(), { primary: true })]), ...controls()],
  tools: controls,
  hint: () => (stage.isOpen || touch ? '' : aboard.flying ? 'Drag to look round' : aboard.inside ? 'Drag to look · WASD to move · Click a switch' : ride.on ? 'Drag to look · WASD to drive · Space to brake' : 'Drag to look · WASD to walk · Space to hop'),
  xr: () => ({ floorMeshes: [floor.mesh], near: false, ownHands: true, start: { position: new Vector3(me.x, me.floor, me.z), lookAt: new Vector3(STOPS[state.step].look[0], me.floor + EYE, STOPS[state.step].look[1]) } }),
  clip: { minZ: 0.06, maxZ: 120000 },
  onEnter: () => { arriving = 5; suit?.pose.reset(); sound.start(); },
  onExit: () => { aboard.leave(true); gloves?.hide(); suit?.pose.reset(); worn.left = worn.right = null; if (ride.on) { leave(); here.things.lrv.home(); } lay(0, 0); stand(STOPS[state.step]); holding = rocks?.held ? 'flat' : null; stage.render(); },
  onXrFrame: (r, dt) => xrFrame(r, dt),
  stats: () => ({ place: here?.name, step: state.step }),
});

// ---------------------------------------------------------------- in the headset
let arriving = 0;
/** What each glove is worn on, this frame (gloves.js). */
const worn = { left: null, right: null };
sound.onRadio(() => stage.render());
const seenButtons = new WeakSet();
function settle() {
  const p = rig.camera.position;
  grounded();
  Object.assign(me, { v: 0, vx: 0, vz: 0, x: p.x, z: p.z, floor: here.ground.height(p.x, p.z) });
  glide.x = glide.z = 0;
  here.ground.centre(p.x, p.z);
}
/** Where the walking stick is taking you (m/s), as walk.js reads it. */
function striding() {
  want.x = want.z = 0;
  const source = rig.xr.input.controllers.find((c) => c.inputSource.handedness === 'left' && c.motionController);
  const { x = 0, y = 0 } = source?.motionController.getComponent('xr-standard-thumbstick')?.axes ?? {}, tilt = Math.hypot(x, y);
  if (tilt < DEAD || rig.comfort?.oneHand?.() === 'left' || !rig.xr.teleportation?.attached) return;
  const f = rig.camera.getDirection(Vector3.Forward()), l = Math.hypot(f.x, f.z);
  if (l < 1e-3) return;
  const s = (STRIDE * Math.min(1, (tilt - DEAD) / (1 - DEAD))) / tilt / l;
  want.x = (f.x * -y + f.z * x) * s;
  want.z = (f.z * -y - f.x * x) * s;
}
/** The glove of one hand: stopped by what it touches, which you feel, and hear through the suit. */
function feel(side, source, at, now, dt) {
  const palm = palms[side], track = was[side], n = track.length;
  palm.speed = n > 1 ? Math.min(8, Math.hypot(...[1, 2, 3].map((k) => track[n - 1][k] - track[n - 2][k])) / Math.max(0.005, dt)) : 0;
  if (Vector3.Distance(palm.p, at) > 0.5) palm.p.copyFrom(at);
  const touching = carry(palm.p, at, here.ground.height, here.things.hard, PALM) ? met.what : null;
  palm.p.subtractToRef(at, palm.off);
  // Right through something thin: let it go.
  if (palm.off.length() > 0.3) { palm.p.copyFrom(at); palm.off.setAll(0); }
  if (touching && !palm.what && now - (palm.when ?? 0) > 180) {
    palm.when = now;
    sound.touch(touching, palm.speed);
    buzz(source, Math.min(0.7, 0.2 + palm.speed * 0.25), 25);
    if (touching === 'soil') dust.puff(palm.p.x, palm.p.y - PALM, palm.p.z, 0.6 + palm.speed, [0, 0], 10);
  }
  palm.what = touching;
  const flag = here.things.flag;
  if (flag && n > 1 && here.things.hard.touch(at.x, at.y, at.z, 0.07)?.kind.name === 'cloth') {
    const a = track[n - 2], b = track[n - 1];
    flag.push((b[1] - a[1]) / dt, (b[3] - a[3]) / dt, Math.min(0.2, dt * 5));
  }
}
function xrFrame(r, dt) {
  rig = r;
  if (!here || going) return;
  const cam = rig.camera, p = cam.position;
  if (arriving > 0 && --arriving === 0) { if (aboard.on) { aboard.arrive(); return; } if (ride.on) seat(); else settle(); }
  if (!ride.on) {
    striding();
    if (!me.up && aboard.xr(r, dt, want)) return;
  }
  if (ride.on) carried(cam, dt);
  else walked(cam, p, dt);
  grasped(dt);
}
/** On your own feet. */
function walked(cam, p, dt) {
  const jumped = Math.hypot(p.x - me.x, p.z - me.z) > 0.6;
  if (jumped) glide.x = glide.z = 0;
  if (me.up) {
    // The speed you left the ground with is the speed you keep.
    p.x += glide.x * dt;
    p.z += glide.z * dt;
  } else {
    // The stick would start and stop you dead. But you weigh little, so your boots grip little: it takes a step or two.
    const ax = want.x - glide.x, az = want.z - glide.z, a = Math.hypot(ax, az), most = PUSH * dt, k = a > most ? most / a : 1;
    glide.x += ax * k;
    glide.z += az * k;
    if (!jumped) {
      p.x += (glide.x - want.x) * dt;
      p.z += (glide.z - want.z) * dt;
    }
  }
  const px = p.x, pz = p.z;
  keepOut(p, jumped);
  const ox = p.x - px, oz = p.z - pz, o = Math.hypot(ox, oz);
  if (o > 1e-4) {
    // What you walk into stops you.
    const into = Math.min(0, (glide.x * ox + glide.z * oz) / o);
    glide.x -= (into * ox) / o;
    glide.z -= (into * oz) / o;
  }
  if (!me.up && dt > 0) {
    // Your speed over the ground: walking, not a head turning; nor a jump ahead.
    const vx = (p.x - me.x) / dt, vz = (p.z - me.z) / dt, k = 1 - Math.exp(-dt * 9);
    if (Math.hypot(vx, vz) < 4) { me.vx += (vx - me.vx) * k; me.vz += (vz - me.vz) * k; }
  }
  me.x = p.x;
  me.z = p.z;
  const ground = here.ground.height(p.x, p.z);
  if (me.up) fall(dt, ground);
  else me.floor += (ground - me.floor) * (Math.abs(ground - me.floor) > 0.6 ? 1 : 1 - Math.exp(-dt * 8));
  p.y = me.floor + cam.realWorldHeight;
  here.ground.centre(p.x, p.z);
}
/** Your hands: the gloves on them, what they touch and what they hold. */
function grasped(dt) {
  hands.left = hands.right = null;
  const tracked = rig.xr.baseExperience.featuresManager.getEnabledFeature('xr-hand-tracking'), now = performance.now();
  worn.left = worn.right = null;
  for (const source of rig.xr.input.controllers) {
    const side = source.inputSource.handedness;
    if (side !== 'left' && side !== 'right') continue;
    const hand = source.inputSource.hand ? bare.read(side, tracked?.getHandByControllerId(source.uniqueId) ?? null, dt) : null;
    if (source.inputSource.hand && !hand) continue;
    const node = source.grip ?? source.pointer, at = hand ? hand.at : node.getAbsolutePosition();
    hands[side] = at;
    const track = was[side], turns = turned[side], q = (node.absoluteRotationQuaternion ?? Quaternion.Identity()).clone();
    track.push([now, at.x, at.y, at.z]);
    turns.push(q);
    if (track.length > 12) { track.shift(); turns.shift(); }
    const mc = source.motionController;
    if (mc && !seenButtons.has(mc)) {
      seenButtons.add(mc);
      for (const id of ['b-button', 'y-button']) mc.getComponent(id)?.onButtonStateChangedObservable.add((c) => { if (c.pressed && inXr()) hop(); });
    }
    const grip = hand ? Math.max(mc?.getComponent('xr-standard-trigger')?.value ?? 0, hand.closed) : (mc?.getComponent('xr-standard-squeeze')?.value ?? 0);
    if (!hand && mc?.rootMesh) mc.rootMesh.setEnabled(false);
    if (ride.on) { palms[side].p.copyFrom(at); palms[side].off.setAll(0); palms[side].what = null; } else feel(side, source, at, now, dt);
    worn[side] = { grip: hand ? null : node, pointer: source.pointer, at: hand?.wrist, q: hand?.q, off: palms[side].off, closed: grip };
    const tight = grip > 0.6 || (shut[side] && grip > 0.3), closed = tight && !shut[side];
    shut[side] = tight;
    if (ride.on) { reach(side, at, closed, tight, source); if (!rocks?.held) continue; }
    if (!rocks) continue;
    if (!rocks.held) {
      // Close your hand on one you threw, or on any stone lying in reach; or dig one out of the soil.
      if (closed) {
        let got = rocks.again(at, 0.2);
        const stone = !got && here.things.lift(at.x, at.y, at.z, 0.14);
        if (stone) got = rocks.take(here.things.pebble, at, 1, stone);
        else if (!got && palms[side].what === 'soil') got = rocks.take(here.things.pebble, at, 0.45 + 0.4 * Math.random());
        if (got) {
          holding = side;
          grasp = null;
          against = false;
          buzz(source, 0.4, 30);
          sound.grab();
          if (at.y < here.ground.height(at.x, at.z) + 0.3) dust.puff(at.x, here.ground.height(at.x, at.z) + 0.02, at.z, 1.2, [0, 0], 16);
          stage.render();
        }
      }
    } else if (holding === 'open' && closed) {
      holding = side;
      grasp = null;
      buzz(source, 0.4, 30);
      sound.grab();
    } else if (holding === side && !tight) {
      // Let go: it flies on as your hand was moving, and turning.
      const v = release(track), n = turns.length, o = Math.max(0, n - 5), w = new Vector3();
      if (n > o + 1) {
        const d = turns[n - 1].multiply(Quaternion.Inverse(turns[o]));
        if (d.w < 0) d.scaleInPlace(-1);
        const s = Math.hypot(d.x, d.y, d.z), t = Math.max(0.02, (track[n - 1][0] - track[o][0]) / 1000);
        if (s > 1e-4) w.set(d.x, d.y, d.z).scaleInPlace((2 * Math.atan2(s, d.w)) / s / t);
      }
      rocks.throw(against ? Vector3.Zero() : new Vector3(...v), w);
      buzz(source, 0.25, 20);
      holding = null;
      stage.render();
    }
    if (rocks.held && (holding === side || (holding === 'open' && (side === 'right' || !hands.right)))) {
      const mesh = rocks.held.mesh;
      if (grasp?.side !== side) grasp = { side, turn: Quaternion.Inverse(q).multiply(mesh.rotationQuaternion) };
      q.multiplyToRef(grasp.turn, mesh.rotationQuaternion);
      const stopped = rocks.carry(at, here.ground.height, here.things.hard);
      if (stopped && !against) {
        buzz(source, 0.5, 25);
        sound.touch(met.what === 'soil' ? 'soil' : 'stone', palms[side].speed);
      }
      against = stopped;
      // The glove stays on the rock.
      mesh.position.subtractToRef(at, palms[side].off);
      worn[side].closed = 0.7;
    }
  }
  for (const side of ['left', 'right']) {
    if (!worn[side]) palms[side].speed = 0;
    gloves?.wear(side, worn[side] && { ...worn[side], off: palms[side].off }, worn[side]?.closed ?? 0, dt);
  }
}

/** A step: heard through the boot, and whatever small stone is under it is kicked on. */
function tread([x, z, way], pace) {
  sound.step(pace);
  if (!rocks || pace < 0.5) return;
  const stone = here.things.lift(x, here.ground.height(x, z) + 0.03, z, 0.07);
  const loose = rocks.kicked(x, z);
  if (stone) loose.push(rocks.make(here.things.pebble, null, 1, stone));
  for (const r of loose) {
    const a = way + (Math.random() - 0.5) * 0.9, s = pace * (0.7 + 0.5 * Math.random()) * Math.min(1.2, (R / r.r) ** 1.5);
    r.v.set(Math.sin(a) * s, 0.35 * s, Math.cos(a) * s);
    r.still = false;
    r.calm = 0;
  }
}

// ---------------------------------------------------------------- your body
/** The suit, where your head and hands say it must be; and a glove on the end of an arm that has no hand to follow. */
function dress(dt, pace) {
  if (!suit) return;
  const cam = inXr() ? rig.camera : camera, up = cam.getDirection(Vector3.Up()), { left, right } = hands;
  const a = (v) => [v.x, v.y, v.z];
  suit.stand({
    head: a(head), fwd: a(forward), top: a(up), floor: me.floor, height: here.ground.height, eye: inXr() ? rig.camera.realWorldHeight : null,
    speed: [me.vx, me.vz], up: me.up, reach: inXr() && left && right ? a(left.add(right).scaleInPlace(0.5)) : null, seat: state.seat ?? null, dt,
  });
  stroll += pace * dt * 4.2;
  if (gloves) {
    for (const [side, way] of [['left', 1], ['right', -1]]) {
      const glove = gloves.hands[side];
      if (!inXr() || !worn[side]) {
        const hang = suit.rest(side, glove, Math.sin(stroll) * way * (suit.pose.lope ? 0.2 : Math.min(1, pace)), dt), drives = ride.on && side === 'right';
        // Driving, your right hand's on the controller.
        if (drives) here.things.lrv.point(ON_STICK, hang.at);
        gloves.wear(side, hang, drives ? 0.8 : 0.35, dt);
      }
      suit.reach(side, glove);
    }
  }
  suit.show(figure.a, figure.b, state.exposure);
}
let stroll = 0;
// ---------------------------------------------------------------- the Rover
/** `on`: you're driving it. `hold`: the hand on its controller, and where that took hold; `ask`: what your hands ask of it. */
const ride = { on: false, hold: null, ask: null, base: 0, since: 0, hit: 0 };
const eyes = new Vector3(), ahead2 = new Vector3(), from = new Vector3(), onSeat = new Vector3();
/** Where the driver's eyes and look are, level: it rocks under you, but your view doesn't. */
function seated() {
  const { lrv } = here.things, { s } = lrv;
  lrv.point(EYES, eyes);
  ahead2.set(eyes.x + Math.sin(s.yaw) * 10, eyes.y - 0.6, eyes.z + Math.cos(s.yaw) * 10);
  lrv.point(PAN, onSeat);
  if (ride.on) state.seat = { at: [onSeat.x, onSeat.y, onSeat.z], yaw: s.yaw, feet: 0.21 };
}
/** Puts you in its seat, in the headset. */
async function seat() {
  seated();
  await rig.moveTo(eyes, ahead2, async () => { seated(); }, { eyeHeight: 0 });
  ride.base = ride.since = 0;
  rig.xr.teleportation?.detach();
}
/** Gets in and takes the controls. */
async function board() {
  if (ride.on || going || !here) return;
  going = true;
  const { ground, things } = here;
  const take = async () => {
    await ground.roam();
    grounded();
    Object.assign(me, { v: 0, vx: 0, vz: 0 });
    glide.x = glide.z = 0;
    keys.clear();
    ride.on = true;
    seated();
    ride.hold = null;
    ride.hit = 0;
    $('[data-hop]').textContent = 'Brake';
    ground.centre(eyes.x, eyes.z);
  };
  try {
    sound.start();
    if (inXr()) {
      seated();
      await rig.moveTo(eyes, ahead2, take, { eyeHeight: 0 });
      ride.base = ride.since = 0;
      rig.xr.teleportation?.detach();
    } else {
      $('.black').classList.add('on');
      await Promise.all([take(), new Promise((r) => setTimeout(r, 280))]);
      view.yaw = camera.rotation.y = things.lrv.s.yaw;
      view.pitch = camera.rotation.x = 0.1;
      view.zoom = 1;
      camera.position.copyFrom(eyes);
      $('.black').classList.remove('on');
    }
    sound.touch('metal', 0.6);
    state.card = 'drive';
  } catch (err) {
    console.error('[taurus] no Rover', err);
    leave();
    $('.black').classList.remove('on');
  } finally {
    going = false;
  }
  if (touch && !inXr()) stage.close();
  else stage.show();
}
/** No longer driving. */
function leave() {
  if (!ride.on) return;
  ride.on = false;
  ride.hold = null;
  state.seat = null;
  $('[data-hop]').textContent = 'Hop';
  keys.clear();
  sound.motor(0, 0);
  if (inXr()) rig.xr.teleportation?.attach();
}
/** Gets out, on its left. */
async function alight() {
  if (!ride.on || going) return;
  going = true;
  const { lrv } = here.things, spot = new Vector3(), look = new Vector3();
  const out = async () => {
    const { s } = lrv;
    s.v = 0;
    // On whichever side there's room.
    let side = -1;
    const clear = (x, z) => here.things.solids.every(([a, b, r], i) => here.things.solids[i] === lrv.solid || Math.hypot(a - x, b - z) > r + 0.4);
    for (const k of [-1, 1]) {
      lrv.point(new Vector3(k * 2.3, 0, 0.2), spot);
      if (clear(spot.x, spot.z)) { side = k; break; }
    }
    lrv.point(new Vector3(side * 2.3, 0, 0.2), spot);
    lrv.point(new Vector3(side * 0.6, 0.6, 1.6), look);
    leave();
    const far = Math.hypot(s.x, s.z) > EDGE - 12;
    lay(far ? s.x : 0, far ? s.z : 0);
    Object.assign(me, { x: spot.x, z: spot.z, v: 0, vx: 0, vz: 0, floor: here.ground.height(spot.x, spot.z) });
    here.ground.centre(spot.x, spot.z);
  };
  try {
    if (inXr()) {
      lrv.point(new Vector3(-2.3, 0, 0.2), spot);
      const floorAt = new Vector3(), lookAt = new Vector3();
      await rig.moveTo(floorAt, lookAt, async () => {
        await out();
        floorAt.set(spot.x, me.floor, spot.z);
        lookAt.set(look.x, me.floor + (rig.camera.realWorldHeight || EYE) - 0.5, look.z);
      });
      settle();
    } else {
      $('.black').classList.add('on');
      await new Promise((r) => setTimeout(r, 280));
      await out();
      view.yaw = camera.rotation.y = Math.atan2(look.x - spot.x, look.z - spot.z);
      view.pitch = camera.rotation.x = 0.15;
      $('.black').classList.remove('on');
    }
    sound.land(0.8);
    dust.puff(me.x, me.floor + 0.02, me.z, 1.2, [0, 0], 26);
    state.card = 'tour';
  } finally {
    going = false;
  }
  stage.render();
}
/** A hand by the controller takes hold of it, and lets go of it. */
function reach(side, at, closed, tight, source) {
  const { lrv } = here.things;
  if (ride.hold?.side === side) {
    if (!tight) { ride.hold = null; buzz(source, 0.15, 15); return; }
    const p = lrv.local(at), past = (v, dead, full) => Math.sign(v) * clamp((Math.abs(v) - dead) / (full - dead), 0, 1);
    ride.ask = { go: past(p.z - ride.hold.at.z, 0.012, 0.085), turn: past(p.x - ride.hold.at.x, 0.01, 0.075), brake: 0 };
    return;
  }
  if (!ride.hold && closed && Vector3.Distance(at, lrv.grip) < 0.2) {
    ride.hold = { side, at: lrv.local(at) };
    buzz(source, 0.5, 30);
    sound.touch('metal', 0.4);
  }
}
/** What the headset's sticks ask of it, unless a hand's on its own controller. */
function steered() {
  if (ride.hold && ride.ask) return ride.ask;
  const want = { go: 0, turn: 0, brake: 0 };
  for (const c of rig.xr.input.controllers) {
    const { x = 0, y = 0 } = c.motionController?.getComponent('xr-standard-thumbstick')?.axes ?? {};
    const eased = (v) => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)) ** 1.4);
    if (Math.abs(y) > Math.abs(want.go)) want.go = -eased(y);
    if (Math.abs(x) > Math.abs(want.turn)) want.turn = eased(x);
    if (['b-button', 'y-button'].some((id) => c.motionController?.getComponent(id)?.pressed)) want.brake = 1;
  }
  return want;
}
/** A step of driving. */
function rolled(dt, input) {
  const { ground, things: { lrv } } = here, { s } = lrv;
  const was = s.v;
  lrv.step(dt, going ? { brake: 1 } : input, ground.marks, dust);
  seated();
  Object.assign(me, { x: eyes.x, z: eyes.z, vx: 0, vz: 0, floor: ground.height(eyes.x, eyes.z) });
  ground.centre(s.x + Math.sin(s.yaw) * 2, s.z + Math.cos(s.yaw) * 2);
  sound.motor(Math.abs(s.v), clamp(Math.abs(s.v - was) / Math.max(dt, 0.005) / 0.6, 0, 1));
  const knock = Math.max(s.hit, s.thump * 0.6), now = performance.now();
  if (knock > 0.35 && now - ride.hit > 250) {
    ride.hit = now;
    sound.land(Math.min(1.4, knock));
    if (inXr()) for (const c of rig.xr.input.controllers) buzz(c, Math.min(0.8, 0.25 + knock * 0.3), 50);
  }
  if (s.edge && !ride.edge && !inXr()) stage.render();
  ride.edge = s.edge;
}
/** In the headset: you go where it goes. It turns you as it turns, and lifts you as it lifts; but never tips you. */
function carried(cam, dt) {
  const { s } = here.things.lrv, yaw = s.yaw;
  if (going) return;
  seated();
  from.copyFrom(eyes);
  rolled(dt, steered());
  const dyaw = s.yaw - yaw, a = Math.sin(dyaw), b = Math.cos(dyaw), p = cam.position, x = p.x - from.x, z = p.z - from.z;
  p.set(eyes.x + x * b + z * a, p.y + eyes.y - from.y, eyes.z - x * a + z * b);
  if (dyaw) {
    const e = cam.rotationQuaternion.toEulerAngles();
    Quaternion.FromEulerAnglesToRef(e.x, e.y + dyaw, e.z, cam.rotationQuaternion);
  }
  // Sit down or stand up in your room, and your eyes are brought back to the seat's.
  const h = cam.realWorldHeight;
  if (!h) return;
  if (!ride.base) { ride.base = h; return; }
  if (Math.abs(h - ride.base) < 0.25) { ride.since = 0; return; }
  ride.since += dt;
  if (ride.since < 1.2) return;
  p.y -= h - ride.base;
  ride.base = h;
  ride.since = 0;
}
/** On a screen: the keys drive. */
function driven(dt) {
  let go = 0, turn = 0;
  for (const key of keys) {
    const d = key.startsWith('walk:') ? key.slice(5).split(',').map(Number) : KEYS[key];
    if (d) { turn += d[0]; go += d[1]; }
  }
  const { s } = here.things.lrv, yaw = s.yaw;
  rolled(dt, { go: clamp(go, -1, 1), turn: clamp(turn, -1, 1), brake: keys.has(' ') ? 1 : 0 });
  view.yaw += s.yaw - yaw;
  camera.rotation.y += s.yaw - yaw;
  camera.position.copyFrom(eyes);
}

// ---------------------------------------------------------------- each frame
const head = new Vector3(), forward = new Vector3();
/** How long a way to walk has been held. */
let heading = 0;
scene.onBeforeRenderObservable.add(() => {
  if (!here) return;
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  let moving = 0;
  if (!inXr()) {
    const target = (tall() ? 1.15 : 0.92) * view.zoom;
    camera.fov += (clamp(target, 0.12, 1.4) - camera.fov) * (1 - Math.exp(-dt * 8));
    const k = 1 - Math.exp(-dt * 16);
    camera.rotation.y += (view.yaw - camera.rotation.y) * k;
    camera.rotation.x += (view.pitch - camera.rotation.x) * k;
    if (ride.on) driven(dt);
    else {
      let dx = 0, dz = 0;
      for (const key of keys) {
        const d = key.startsWith('walk:') ? key.slice(5).split(',').map(Number) : KEYS[key];
        if (d) { dx += d[0]; dz += d[1]; }
      }
      const l = Math.hypot(dx, dz);
      heading = l > 0 ? heading + dt : 0;
      const top = keys.has('shift') || heading > BREAK ? SKIPPING : WALKING;
      const speed = l > 0 && !going ? top / l : 0, y = camera.rotation.y;
      want.x = (Math.sin(y) * dz + Math.cos(y) * dx) * speed;
      want.z = (Math.cos(y) * dz - Math.sin(y) * dx) * speed;
      if (aboard.on) me.vx = me.vz = 0;
      else if (!me.up) {
        // You weigh little, so your boots grip little: it takes a step or two to get going, and as many to stop.
        const ax = want.x - me.vx, az = want.z - me.vz;
        const a = Math.hypot(ax, az), most = PUSH * dt, k2 = a > most ? most / a : 1;
        me.vx += ax * k2;
        me.vz += az * k2;
      }
      if (!aboard.flat(dt)) {
      const fromX = me.x, fromZ = me.z;
      me.x += me.vx * dt;
      me.z += me.vz * dt;
      keepOut(me);
      // What you walk into stops you.
      if (dt > 0) { const gx = (me.x - fromX) / dt, gz = (me.z - fromZ) / dt; if (Math.hypot(gx, gz) < Math.hypot(me.vx, me.vz)) { me.vx = gx; me.vz = gz; } }
      moving = Math.min(1, Math.hypot(me.vx, me.vz) / 1.5);
      const ground = here.ground.height(me.x, me.z);
      if (me.up) fall(dt, ground);
      else me.floor += (ground - me.floor) * (Math.abs(ground - me.floor) > 0.8 ? 1 : 1 - Math.exp(-dt * 9));
      camera.position.set(me.x, me.floor + EYE, me.z);
      here.ground.centre(me.x, me.z);
      }
    }
    if (rocks?.held && !aboard.on) rocks.carry(before(), here.ground.height, here.things.hard);
  }
  // The machines' surfaces are got ready a little each frame, or at once when a rock is picked up.
  here.things.hard.more(rocks?.held ? 12000 : 3000);
  here.things.flag?.step(dt);
  // A rock in flight keeps the Moon's own time even through a slow frame (dt above stops at 50 ms, which would slow it).
  rocks?.step(Math.min(0.25, engine.getDeltaTime() / 1000), here.ground.height, here.things.hard);
  const cam = scene.activeCamera ?? camera;
  head.copyFrom(inXr() ? rig.camera.globalPosition : camera.position);
  forward.copyFrom(cam.getDirection(Vector3.Forward()));
  const yaw = Math.atan2(forward.x, forward.z);
  figure.pose(head, me.floor, yaw, inXr() ? hands : null, moving, dt);
  const pace = Math.hypot(me.vx, me.vz);
  // (Inside Challenger there's no room to look down past your suit: only your gloves are drawn.)
  if (aboard.on) { suit?.hide(); if (!inXr()) gloves?.hide(); } else dress(dt, pace);
  const trod = aboard.on ? null : suit ? suit.pose.trod && prints.land(suit.pose.trod) : prints.step(head.x, head.z, yaw, !me.up && !ride.on);
  sound.strain(dt, clamp(pace / 2.4 + (me.up ? 0.35 : 0), 0, 1), inXr() ? clamp((palms.left.speed + palms.right.speed) / 3, 0, 1) : 0);
  if (trod) tread(trod, pace);
  if (trod) dust.puff(trod[0] + Math.sin(trod[2]) * 0.14, here.ground.height(trod[0], trod[1]) + 0.02, trod[1] + Math.cos(trod[2]) * 0.14, 1.5, [Math.sin(trod[2]) * 2, Math.cos(trod[2]) * 2], 8);

  // Your eyes open a little facing the Sun, where the ground is at its darkest.
  const sun = here.ground.site.sun;
  const toward = (forward.x * sun[0] + forward.z * sun[2]) / Math.hypot(sun[0], sun[2]);
  const open = (PLACES[here.name].exposure ?? 2.2) * (1 + 0.85 * smooth(-0.2, 0.9, toward));
  state.exposure += (open - state.exposure) * (1 - Math.exp(-dt * 2.2));
  dust.step(dt, state.exposure);
  if (gloves) {
    gloves.material.setFloat('exposure', aboard.inside ? 9 : state.exposure);
    if (suit) gloves.shade(figure.a, figure.b);
    gloves.dim(0.8);
  }
  const { ground, things } = here, strays = rocks?.shade;
  for (const m of ground.materials) {
    m.setFloat('exposure', state.exposure);
    if (m.name.includes('-far')) continue;
    m.setArray4('limbA', figure.a);
    m.setArray4('limbB', figure.b);
    m.setFloat('visitorOn', aboard.on ? 0 : 1);
    if (strays) m.setArray4('stray', strays);
  }
  things.eyes.exposure = state.exposure;
  for (const m of things.materials) {
    m.setFloat('exposure', state.exposure);
    if (m !== things.rock && m !== things.pebble) continue;
    m.setArray4('limbA', figure.a);
    m.setArray4('limbB', figure.b);
    m.setFloat('visitorOn', aboard.on ? 0 : 1);
    if (strays) m.setArray4('stray', strays);
  }
  aboard.step(dt);
  sky.update(head, state.exposure);
  document.body.classList.toggle('card-open', stage.isOpen);
});

engine.runRenderLoop(() => scene.render());
async function begin() {
  const first = Math.max(0, Math.min(STOPS.length - 1, (parseInt(new URLSearchParams(location.search).get('stop') ?? '1', 10) || 1) - 1));
  state.step = first;
  stage.progress('The valley');
  const shapes = await Promise.all([0, 2, 5].map((k) => model(`stone${k}a`)));
  rocks = createRocks(scene, shapes, (r, speed, what) => {
    if (what === 'cloth') here.things.flag?.push(r.v.x, r.v.z, 0.5);
    if (what !== 'soil' || speed < 0.4) return;
    dust.puff(r.p.x, here.ground.height(r.p.x, r.p.z) + 0.02, r.p.z, speed, [r.v.x, r.v.z], Math.min(70, 14 + speed * 14));
    if (speed > 0.8) dents.add(r.p.x, r.p.z, r.r, speed);
  });
  createGloves(scene, `${import.meta.env.BASE_URL}models/glove.glb`).then((g) => { gloves = g; if (here) light(); }).catch((err) => console.warn('[taurus] no gloves', err));
  createSuit(scene, import.meta.env.BASE_URL).then((s) => { suit = s; if (here) light(); }).catch((err) => console.warn('[taurus] no suit', err));
  await arrive(STOPS[first]);
  seen = true;
  sound.tune(STOPS[first].radio?.[0]);
}
stage.start(begin()).then(() => {
  rig = stage.rig;
  $('.pad').hidden = false;
  const next = STOPS.find((s) => s.place !== here?.name);
  if (next && state.step === 0) setTimeout(() => load(next.place).catch(() => undefined), 6000);
});

window.__vr = {
  aboard, scene, engine, stage, state, camera, view, me, ride, board, alight, keys, yard, EYES, sky, places, go, hop, rock, dust, sound, palms, glide, want, dents,
  get gloves() { return gloves; },
  get suit() { return suit; },
  get rocks() { return rocks; },
  xrFrame,
  get here() { return here; },
  get rig() { return rig; },
  /** Stands at x, z facing yaw (degrees), looking `pitch` degrees up. */
  put(x, z, yaw, pitch = 0) { Object.assign(me, { x, z, floor: here.ground.height(x, z) }); view.yaw = camera.rotation.y = yaw * DEG; view.pitch = camera.rotation.x = -pitch * DEG; here.ground.centre(x, z); },
  bare() { for (const s of ['.card', '.bar', '.top', '.pad', '.vr-cta']) { const e = $(s); if (e) e.style.display = 'none'; } },
};

import { Color4, Engine, FreeCamera, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { ABOUT, PLACES, STOPS } from './content.js';
import { loadGround } from './ground.js';
import { loadThings, model } from './things.js';
import { createFigure, createFloor, createPrints, createRocks } from './body.js';
import { createDust } from './dust.js';
import { G, release } from './physics.js';
import { createSky } from './sky.js';

const EYE = 1.66, DEG = Math.PI / 180, EDGE = 39;
/** Off the ground at this speed (m/s), a hop rises half a metre and lasts a second and a half. */
const HOP = 1.27;
/** How hard your boots can push you along (m/s²): friction is a share of your weight, and here that's a sixth. */
const PUSH = 0.8 * G;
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
const prints = createPrints(scene);
const floor = createFloor(scene);
const figure = createFigure();
const dust = createDust(scene);
let rig = null, rocks = null;
const inXr = () => !!rig?.inXr();

// ---------------------------------------------------------------- places
const state = { step: 0, card: 'tour', place: null, exposure: 2.2 };
const places = new Map();
let here = null;
function load(name) {
  if (!places.has(name)) {
    places.set(name, (async () => {
      const ground = await loadGround(scene, name);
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
    floor.lay(p.ground.height);
    prints.use(p.ground);
    rocks?.clear();
    p.things.shade(dust.material);
    for (const m of [...p.ground.materials, ...p.things.materials, dust.material]) m.setVector3('sunDir', new Vector3(...p.ground.site.sun));
  }
  stand(stop);
}
/** Where your feet are, and how fast you're going. `up`: off the ground, with nothing to push on until you're down. */
const me = { x: 0, z: 0, floor: 0, v: 0, vx: 0, vz: 0, up: false };
function stand(stop) {
  const { at: [x, z], look: [lx, lz], up = 0 } = tall() ? { ...stop, ...stop.phone } : stop;
  grounded();
  Object.assign(me, { x, z, v: 0, vx: 0, vz: 0, floor: here.ground.height(x, z) });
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
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom = clamp(view.zoom * Math.exp(clamp(e.deltaY, -80, 80) * 0.002), 0.15, 1.3); }, { passive: false });
const KEYS = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0], arrowup: [0, 1], arrowdown: [0, -1], arrowleft: [-1, 0], arrowright: [1, 0] };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); if (!e.repeat) hop(); return; }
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
$('[data-hop]').addEventListener('pointerdown', (e) => { e.preventDefault(); hop(); });

function hop() {
  if (me.up || going || !here) return;
  me.up = true;
  me.v = HOP;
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
/** Keeps a place out of what's solid and on the ground there is. */
function keepOut(p) {
  for (const [x, z, r] of here.things.solids) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), gap = r + 0.3;
    if (d < gap && d > 1e-3) { p.x = x + (dx / d) * gap; p.z = z + (dz / d) * gap; }
  }
  const d = Math.hypot(p.x, p.z);
  if (d > EDGE) { p.x *= EDGE / d; p.z *= EDGE / d; }
}
/** Off the ground: up and down by the Moon's pull alone, until your feet meet the ground, wherever that is by then. */
function fall(dt, ground) {
  me.floor += me.v * dt - 0.5 * G * dt * dt;
  me.v -= G * dt;
  if (me.floor > ground || me.v > 0) return;
  dust.puff(me.x - 0.1, ground + 0.02, me.z, 0.7 - me.v, [me.vx, me.vz], 26);
  dust.puff(me.x + 0.1, ground + 0.02, me.z, 0.7 - me.v, [me.vx, me.vz], 26);
  me.floor = ground;
  me.v = 0;
  grounded();
}

// ---------------------------------------------------------------- rocks
const hands = { left: null, right: null };
const was = { left: [], right: [] }, turned = { left: [], right: [] }, shut = { left: false, right: false };
let holding = null, grasp = null, against = false;
const buzz = (source, v, ms) => { try { source?.motionController?.pulse(v, ms); } catch { /* bare hands */ } };
/** Somewhere in front of you, where a hand would be. */
const ahead = new Vector3();
function before() {
  const cam = scene.activeCamera ?? camera, f = cam.getDirection(Vector3.Forward()), x = cam.getDirection(Vector3.Right()), u = cam.getDirection(Vector3.Up());
  return ahead.copyFrom(cam.globalPosition).addInPlace(f.scale(0.75)).addInPlace(x.scale(0.26)).addInPlace(u.scale(-0.2));
}
function rock() {
  if (!rocks) return;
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
  xr: 'Left stick: walk. Right stick: jump ahead and turn. B or Y: hop, at a sixth of your weight.',
  flat: 'Drag to look round. W, A, S, D or the arrow keys walk. Space hops, at a sixth of your weight.',
  touch: 'Drag to look round. Close this card for the buttons to walk and hop.',
};
/** While you hold a rock: 12 cm of basalt. */
const HELD = {
  xr: 'Hold the grip, or pinch, and let go to throw. It is as hard to swing as 1.5 kg ever is, but weighs what 250 g does at home. With no air, it goes about six times as far.',
  flat: 'It has the mass of 1.5 kg, but weighs what 250 g does at home. Thrown just as hard, with no air, it goes about six times as far.',
};
function content() {
  if (state.card === 'about') {
    return { kicker: 'Apollo 17', ...ABOUT, actions: [act('Back to the tour', () => { state.card = 'tour'; stage.render(); }, { primary: true })] };
  }
  const stop = STOPS[state.step];
  return {
    kicker: `${state.step + 1} of ${STOPS.length} · ${stop.name}`,
    title: stop.title, body: stop.body,
    fact: rocks?.held ? HELD[inXr() ? 'xr' : 'flat'] : stop.how ? HOW[inXr() ? 'xr' : touch ? 'touch' : 'flat'] : stop.fact,
    actions: [
      ...(state.step > 0 ? [act('Back', () => go(state.step - 1))] : []),
      act('About', () => { state.card = 'about'; stage.render(); }),
      act(state.step < STOPS.length - 1 ? 'Next' : 'Start again', () => go((state.step + 1) % STOPS.length), { primary: true }),
    ],
  };
}
const controls = () => [
  ...(inXr() || !touch ? [act('Hop', hop)] : []),
  act(rocks?.held ? (inXr() ? 'Drop the rock' : 'Throw the rock') : 'Pick up a rock', rock),
];
const stage = createStage({
  code: 'taurus', scene, engine, content,
  bar: () => [...(stage.isOpen ? [] : [act('Tour', () => stage.show(), { primary: true })]), ...controls()],
  tools: controls,
  hint: () => (stage.isOpen || touch ? '' : 'Drag to look · WASD to walk · Space to hop'),
  xr: () => ({ floorMeshes: [floor.mesh], near: false, start: { position: new Vector3(me.x, me.floor, me.z), lookAt: new Vector3(STOPS[state.step].look[0], me.floor + EYE, STOPS[state.step].look[1]) } }),
  clip: { minZ: 0.06, maxZ: 120000 },
  onEnter: () => { arriving = 5; },
  onExit: () => { stand(STOPS[state.step]); holding = rocks?.held ? 'flat' : null; stage.render(); },
  onXrFrame: (r, dt) => xrFrame(r, dt),
  stats: () => ({ place: here?.name, step: state.step }),
});

// ---------------------------------------------------------------- in the headset
let arriving = 0;
const seenButtons = new WeakSet();
function settle() {
  const p = rig.camera.position;
  grounded();
  Object.assign(me, { v: 0, vx: 0, vz: 0, x: p.x, z: p.z, floor: here.ground.height(p.x, p.z) });
  here.ground.centre(p.x, p.z);
}
function xrFrame(r, dt) {
  rig = r;
  if (!here || going) return;
  const cam = rig.camera, p = cam.position;
  if (arriving > 0 && --arriving === 0) settle();
  if (me.up) {
    // The speed you left the ground with is the speed you keep.
    p.x += me.vx * dt;
    p.z += me.vz * dt;
  }
  keepOut(p);
  if (!me.up && dt > 0) {
    // Your speed over the ground: walking, not a head turning; nor a jump ahead.
    const vx = (p.x - me.x) / dt, vz = (p.z - me.z) / dt, k = 1 - Math.exp(-dt * 9);
    if (Math.hypot(vx, vz) < 4) { me.vx += (vx - me.vx) * k; me.vz += (vz - me.vz) * k; }
  }
  const jumped = me.up;
  me.x = p.x;
  me.z = p.z;
  const ground = here.ground.height(p.x, p.z);
  if (me.up) fall(dt, ground);
  else me.floor += (ground - me.floor) * (Math.abs(ground - me.floor) > 0.6 ? 1 : 1 - Math.exp(-dt * 8));
  p.y = me.floor + cam.realWorldHeight;
  if (jumped && !me.up) me.vx = me.vz = 0;
  here.ground.centre(p.x, p.z);
  hands.left = hands.right = null;
  for (const source of rig.xr.input.controllers) {
    const side = source.inputSource.handedness;
    if (side !== 'left' && side !== 'right') continue;
    const node = source.grip ?? source.pointer, at = node.getAbsolutePosition();
    hands[side] = at;
    const track = was[side], turns = turned[side], q = (node.absoluteRotationQuaternion ?? Quaternion.Identity()).clone();
    track.push([performance.now(), at.x, at.y, at.z]);
    turns.push(q);
    if (track.length > 12) { track.shift(); turns.shift(); }
    const mc = source.motionController;
    if (mc && !seenButtons.has(mc)) {
      seenButtons.add(mc);
      for (const id of ['b-button', 'y-button']) mc.getComponent(id)?.onButtonStateChangedObservable.add((c) => { if (c.pressed && inXr()) hop(); });
    }
    const grip = source.inputSource.hand ? (mc?.getComponent('xr-standard-trigger')?.value ?? 0) : (mc?.getComponent('xr-standard-squeeze')?.value ?? 0);
    const tight = grip > 0.6 || (shut[side] && grip > 0.3), closed = tight && !shut[side];
    shut[side] = tight;
    if (!rocks) continue;
    if (!rocks.held) {
      // One you threw, lying within reach: close your hand on it.
      if (closed && rocks.again(at, 0.24)) { holding = side; grasp = null; buzz(source, 0.4, 30); stage.render(); }
    } else if (holding === 'open' && closed) {
      holding = side;
      grasp = null;
      buzz(source, 0.4, 30);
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
      const met = rocks.carry(at, here.ground.height, here.things.hard);
      if (met && !against) buzz(source, 0.5, 25);
      against = met;
    }
  }
}

// ---------------------------------------------------------------- each frame
const head = new Vector3(), forward = new Vector3();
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
    let dx = 0, dz = 0;
    for (const key of keys) {
      const d = key.startsWith('walk:') ? key.slice(5).split(',').map(Number) : KEYS[key];
      if (d) { dx += d[0]; dz += d[1]; }
    }
    const l = Math.hypot(dx, dz);
    if (!me.up) {
      // You weigh little, so your boots grip little: it takes a step or two to get going, and as many to stop.
      const speed = l > 0 && !going ? (keys.has('shift') ? 3 : 1.5) / l : 0, y = camera.rotation.y;
      const ax = (Math.sin(y) * dz + Math.cos(y) * dx) * speed - me.vx, az = (Math.cos(y) * dz - Math.sin(y) * dx) * speed - me.vz;
      const a = Math.hypot(ax, az), most = PUSH * dt, k2 = a > most ? most / a : 1;
      me.vx += ax * k2;
      me.vz += az * k2;
    }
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
    if (rocks?.held) rocks.carry(before(), here.ground.height, here.things.hard);
  }
  // The machines' surfaces are got ready a little each frame, or at once when a rock is picked up.
  here.things.hard.more(rocks?.held ? 12000 : 1200);
  rocks?.step(dt, here.ground.height, here.things.hard);
  const cam = scene.activeCamera ?? camera;
  head.copyFrom(inXr() ? rig.camera.globalPosition : camera.position);
  forward.copyFrom(cam.getDirection(Vector3.Forward()));
  const yaw = Math.atan2(forward.x, forward.z);
  figure.pose(head, me.floor, yaw, inXr() ? hands : null, moving, dt);
  const trod = prints.step(head.x, head.z, yaw, !me.up);
  if (trod) dust.puff(trod[0] + Math.sin(trod[2]) * 0.14, here.ground.height(trod[0], trod[1]) + 0.02, trod[1] + Math.cos(trod[2]) * 0.14, 1.5, [Math.sin(trod[2]) * 2, Math.cos(trod[2]) * 2], 8);

  // Your eyes open a little facing the Sun, where the ground is at its darkest.
  const sun = here.ground.site.sun;
  const toward = (forward.x * sun[0] + forward.z * sun[2]) / Math.hypot(sun[0], sun[2]);
  const want = (PLACES[here.name].exposure ?? 2.2) * (1 + 0.85 * smooth(-0.2, 0.9, toward));
  state.exposure += (want - state.exposure) * (1 - Math.exp(-dt * 2.2));
  dust.step(dt, state.exposure);
  const { ground, things } = here, strays = rocks?.shade;
  for (const m of ground.materials) {
    m.setFloat('exposure', state.exposure);
    if (m.name.includes('-far')) continue;
    m.setArray4('limbA', figure.a);
    m.setArray4('limbB', figure.b);
    m.setFloat('visitorOn', 1);
    if (strays) m.setArray4('stray', strays);
  }
  for (const m of things.materials) {
    m.setFloat('exposure', state.exposure);
    if (m !== things.rock && m !== things.pebble) continue;
    m.setArray4('limbA', figure.a);
    m.setArray4('limbB', figure.b);
    m.setFloat('visitorOn', 1);
    if (strays) m.setArray4('stray', strays);
  }
  sky.update(head, state.exposure);
  document.body.classList.toggle('card-open', stage.isOpen);
});

engine.runRenderLoop(() => scene.render());
async function begin() {
  const first = Math.max(0, Math.min(STOPS.length - 1, (parseInt(new URLSearchParams(location.search).get('stop') ?? '1', 10) || 1) - 1));
  state.step = first;
  stage.progress('The valley');
  const shapes = await Promise.all([0, 2, 5].map((k) => model(`stone${k}a`)));
  rocks = createRocks(scene, shapes, (r, speed, soil) => { if (soil && speed > 0.4) dust.puff(r.p.x, here.ground.height(r.p.x, r.p.z) + 0.02, r.p.z, speed, [r.v.x, r.v.z], Math.min(70, 14 + speed * 14)); });
  await arrive(STOPS[first]);
  seen = true;
}
stage.start(begin()).then(() => {
  rig = stage.rig;
  $('.pad').hidden = false;
  const next = STOPS.find((s) => s.place !== here?.name);
  if (next && state.step === 0) setTimeout(() => load(next.place).catch(() => undefined), 6000);
});

window.__vr = {
  scene, engine, stage, state, camera, view, me, sky, places, go, hop, rock, dust,
  get rocks() { return rocks; },
  xrFrame,
  get here() { return here; },
  get rig() { return rig; },
  /** Stands at x, z facing yaw (degrees), looking `pitch` degrees up. */
  put(x, z, yaw, pitch = 0) { Object.assign(me, { x, z, floor: here.ground.height(x, z) }); view.yaw = camera.rotation.y = yaw * DEG; view.pitch = camera.rotation.x = -pitch * DEG; here.ground.centre(x, z); },
  bare() { for (const s of ['.card', '.bar', '.top', '.pad', '.vr-cta']) { const e = $(s); if (e) e.style.display = 'none'; } },
};

import { Color4, Engine, FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { ABOUT, PLACES, STOPS } from './content.js';
import { loadGround } from './ground.js';
import { loadThings, model } from './things.js';
import { createFigure, createFloor, createPrints, createRocks, G } from './body.js';
import { createSky } from './sky.js';

const EYE = 1.66, DEG = Math.PI / 180, EDGE = 39;
/** Off the ground at this speed (m/s), a hop rises half a metre and lasts a second and a half. */
const HOP = 1.27;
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
    for (const m of [...p.ground.materials, ...p.things.materials]) m.setVector3('sunDir', new Vector3(...p.ground.site.sun));
  }
  stand(stop);
}
const me = { x: 0, z: 0, hop: 0, v: 0, floor: 0, up: false };
function stand(stop) {
  const { at: [x, z], look: [lx, lz], up = 0 } = tall() ? { ...stop, ...stop.phone } : stop;
  Object.assign(me, { x, z, hop: 0, v: 0, up: false, floor: here.ground.height(x, z) });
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
  if (me.up) return;
  me.up = true;
  me.v = HOP;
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
function fall(dt) {
  if (!me.up) return;
  me.v -= G * dt;
  me.hop += me.v * dt;
  if (me.hop <= 0) Object.assign(me, { hop: 0, v: 0, up: false });
}

// ---------------------------------------------------------------- rocks
const hands = { left: null, right: null };
const was = { left: [], right: [] };
let holding = null;
function rock() {
  if (!rocks) return;
  if (!rocks.held) {
    rocks.take(here.things.pebble);
    holding = inXr() ? 'open' : 'flat';
  } else if (!inXr()) {
    const f = camera.getDirection(Vector3.Forward());
    rocks.throw(f.scale(5.5).add(new Vector3(0, 2.6, 0)));
  } else rocks.throw(Vector3.Zero());
  stage.render();
}

// ---------------------------------------------------------------- words and buttons
const touch = matchMedia('(pointer: coarse)').matches;
const HOW = {
  xr: 'Left stick: walk. Right stick: jump ahead and turn. B or Y: hop, at a sixth of your weight.',
  flat: 'Drag to look round. W, A, S, D or the arrow keys walk. Space hops, at a sixth of your weight.',
  touch: 'Drag to look round. Close this card for the buttons to walk and hop.',
};
function content() {
  if (state.card === 'about') {
    return { kicker: 'Apollo 17', ...ABOUT, actions: [act('Back to the tour', () => { state.card = 'tour'; stage.render(); }, { primary: true })] };
  }
  const stop = STOPS[state.step];
  return {
    kicker: `${state.step + 1} of ${STOPS.length} · ${stop.name}`,
    title: stop.title, body: stop.body,
    fact: stop.how ? HOW[inXr() ? 'xr' : touch ? 'touch' : 'flat'] : stop.fact,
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
  me.floor = here.ground.height(p.x, p.z);
  here.ground.centre(p.x, p.z);
}
function xrFrame(r, dt) {
  rig = r;
  if (!here || going) return;
  const cam = rig.camera, p = cam.position;
  if (arriving > 0 && --arriving === 0) settle();
  keepOut(p);
  me.x = p.x;
  me.z = p.z;
  const ground = here.ground.height(p.x, p.z);
  me.floor += (ground - me.floor) * (Math.abs(ground - me.floor) > 0.6 ? 1 : 1 - Math.exp(-dt * 8));
  fall(dt);
  p.y = me.floor + cam.realWorldHeight + me.hop;
  here.ground.centre(p.x, p.z);
  hands.left = hands.right = null;
  for (const source of rig.xr.input.controllers) {
    const side = source.inputSource.handedness;
    if (side !== 'left' && side !== 'right') continue;
    const at = (source.grip ?? source.pointer).getAbsolutePosition();
    hands[side] = at;
    const track = was[side];
    track.push([performance.now(), at.x, at.y, at.z]);
    if (track.length > 8) track.shift();
    const mc = source.motionController;
    if (mc && !seenButtons.has(mc)) {
      seenButtons.add(mc);
      for (const id of ['b-button', 'y-button']) mc.getComponent(id)?.onButtonStateChangedObservable.add((c) => { if (c.pressed && inXr()) hop(); });
    }
    const grip = source.inputSource.hand ? (mc?.getComponent('xr-standard-trigger')?.value ?? 0) : (mc?.getComponent('xr-standard-squeeze')?.value ?? 0);
    if (rocks?.held) {
      if (holding === 'open' && grip > 0.6) holding = side;
      else if (holding === side && grip < 0.3) {
        // Let go: it flies on as your hand was moving.
        const a = track[0], b = track.at(-1), t = Math.max(0.02, (b[0] - a[0]) / 1000);
        rocks.throw(new Vector3((b[1] - a[1]) / t, (b[2] - a[2]) / t, (b[3] - a[3]) / t));
        holding = null;
        stage.render();
      }
    }
  }
  if (rocks?.held) {
    const m = rocks.held.mesh;
    const side = holding === 'left' || holding === 'right' ? holding : hands.right ? 'right' : 'left';
    const h = hands[side];
    if (h) m.position.copyFrom(h);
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
    if (l > 0 && !going) {
      const speed = (keys.has('shift') ? 3 : 1.5) * dt / l, y = camera.rotation.y;
      me.x += (Math.sin(y) * dz + Math.cos(y) * dx) * speed;
      me.z += (Math.cos(y) * dz - Math.sin(y) * dx) * speed;
      moving = 1;
    }
    keepOut(me);
    const ground = here.ground.height(me.x, me.z);
    me.floor += (ground - me.floor) * (Math.abs(ground - me.floor) > 0.8 ? 1 : 1 - Math.exp(-dt * 9));
    fall(dt);
    camera.position.set(me.x, me.floor + EYE + me.hop, me.z);
    here.ground.centre(me.x, me.z);
    if (rocks?.held) {
      const f = camera.getDirection(Vector3.Forward()), x = camera.getDirection(Vector3.Right()), u = camera.getDirection(Vector3.Up());
      rocks.held.mesh.position.copyFrom(camera.position).addInPlace(f.scale(0.75)).addInPlace(x.scale(0.26)).addInPlace(u.scale(-0.2));
    }
  }
  rocks?.step(dt, here.ground.height);
  const cam = scene.activeCamera ?? camera;
  head.copyFrom(inXr() ? rig.camera.globalPosition : camera.position);
  forward.copyFrom(cam.getDirection(Vector3.Forward()));
  const yaw = Math.atan2(forward.x, forward.z);
  figure.pose(head, me.floor + me.hop, yaw, inXr() ? hands : null, moving, dt);
  prints.step(head.x, head.z, yaw, !me.up);

  // Your eyes open a little facing the Sun, where the ground is at its darkest.
  const sun = here.ground.site.sun;
  const toward = (forward.x * sun[0] + forward.z * sun[2]) / Math.hypot(sun[0], sun[2]);
  const want = (PLACES[here.name].exposure ?? 2.2) * (1 + 0.85 * smooth(-0.2, 0.9, toward));
  state.exposure += (want - state.exposure) * (1 - Math.exp(-dt * 2.2));
  const { ground, things } = here;
  for (const m of ground.materials) {
    m.setFloat('exposure', state.exposure);
    if (m.name.includes('-far')) continue;
    m.setArray4('limbA', figure.a);
    m.setArray4('limbB', figure.b);
    m.setFloat('visitorOn', 1);
  }
  for (const m of things.materials) {
    m.setFloat('exposure', state.exposure);
    if (m !== things.rock && m !== things.pebble) continue;
    m.setArray4('limbA', figure.a);
    m.setArray4('limbB', figure.b);
    m.setFloat('visitorOn', 1);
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
  rocks = createRocks(scene, shapes);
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
  scene, engine, stage, state, camera, view, me, sky, places, go, hop, rock,
  get here() { return here; },
  get rig() { return rig; },
  /** Stands at x, z facing yaw (degrees), looking `pitch` degrees up. */
  put(x, z, yaw, pitch = 0) { Object.assign(me, { x, z, floor: here.ground.height(x, z) }); view.yaw = camera.rotation.y = yaw * DEG; view.pitch = camera.rotation.x = -pitch * DEG; here.ground.centre(x, z); },
  bare() { for (const s of ['.card', '.bar', '.top', '.pad', '.vr-cta']) { const e = $(s); if (e) e.style.display = 'none'; } },
};

// VRtor deep sea (/deep): a ride down through the Pacific and three real places on its floor, seen by lamplight.
// The floor is MBARI's own scans (assets-src/deep); the water, the lamps and the moving animals are ours.
//
// Flat screens: drag to look; WASD, the wheel or a tap on the floor to walk; the lamp follows the pointer.
// Headset: the lamp is in your right hand (your left, if that's the one you use); a quick squeeze turns it off and on.
// Walking and teleport are the site's own (xr-shell).
import { Color4, Engine, HemisphericLight, Ray, Scene, UniversalCamera, Vector3, Matrix } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { createDome, push, sea } from './water.js';
import { loadSite } from './site.js';
import { createFlashes, createSnow } from './snow.js';
import { createLander } from './lander.js';
import { createRov } from './rov.js';
import { createLife } from './wild.js';
import { daylight, pressure, temperature } from './depth.js';
import { ABOUT, PLACES, STOPS } from './content.js';
import './style.css';
import { onPhoneTurn } from '@vrtor/xr-shell';

const canvas = document.querySelector('#scene');
const V = (x, y, z) => new Vector3(x, y, z);
const EYE = 1.62, DEEPEST = 10935;

const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
engine.setHardwareScalingLevel(1 / Math.min(2, devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1);
scene.skipPointerMovePicking = true;
scene.autoClear = true;
new HemisphericLight('hands', V(0.3, 1, -0.4), scene).intensity = 0.6;    // for the controllers' own models

const walker = new UniversalCamera('walker', V(0, EYE, 0), scene);
Object.assign(walker, { minZ: 0.05, maxZ: 200, fov: 1.0, inertia: 0.6, angularSensibility: 1400 });
walker.inputs.removeByType('FreeCameraKeyboardMoveInput');
walker.inputs.removeByType('FreeCameraMouseWheelInput');
if (walker.inputs.attached.touch) walker.inputs.removeByType('FreeCameraTouchInput');
walker.attachControl(canvas, true);

onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
// ---------------------------------------------------------------- what's down here

const dome = createDome(scene);
const snow = createSnow(scene), flashes = createFlashes(scene);
const drift = V(0, 0, 0);
const lander = createLander(scene);
let rov = null;
const life = createLife(scene);
const sites = {};
const inXr = () => stage.inXr();

/** Places: where the deck stands in each, what can be walked on. */
let place = null;
const floors = () => (place === 'descent' ? [lander.floor] : [sites[place].floor, lander.floor]);
/** Drawn after everything else that's solid: most of it is hidden, and it's the dearest to draw. */
function last(mesh) {
  scene.meshes.splice(scene.meshes.indexOf(mesh), 1);
  scene.meshes.push(mesh);
}
last(dome.mesh);
const loading = {};
function load(id, onProgress) {
  if (id === 'descent') return Promise.resolve();
  return (loading[id] ??= (async () => {
    const [site, r] = await Promise.all([loadSite(scene, id, { onProgress, coarse: PLACES[id].coarse, springs: PLACES[id].springs }), rov ?? createRov(scene)]);
    rov = r;
    sites[id] = site;
    life.add(id, site);
    last(dome.mesh);
  })().catch((err) => { delete loading[id]; throw err; }));
}
function enter(id) {
  if (place === id) return;
  const xr = inXr() ? stage.rig.xr.teleportation : null;
  if (place) {
    if (xr) for (const f of floors()) xr.removeFloorMesh(f);
    sites[place]?.show(false);
  }
  place = id;
  const site = sites[id];
  site?.show(true);
  rov?.show(!!site);
  if (site) {
    const m = site.meta;
    lander.root.position.set(m.deck[0], m.deck[1] + 0.45, m.deck[2]);
    lander.root.rotation.y = Math.atan2(m.look[0] - m.deck[0], m.look[2] - m.deck[2]);
    rov.place(m.rov, m.aim);
    const l = sea.lamps[1];
    l.pos.set(...m.lamp);
    l.dir.set(...m.aim).subtractInPlace(l.pos).normalize();
  } else {
    lander.root.position.setAll(0);
    lander.root.rotation.y = 0;
  }
  lander.root.computeWorldMatrix(true);
  lander.floor.computeWorldMatrix(true);
  life.enter(id);
  if (xr) for (const f of floors()) xr.addFloorMesh(f);
}

// ---------------------------------------------------------------- depth

let depth = 5, sink = null;
/** Sinks the deck to a depth. The water moves past; the deck, and you, stay still. */
function sinkTo(to) {
  if (Math.abs(to - depth) < 1) return Promise.resolve();
  sink?.done();
  return new Promise((done) => {
    sink = { from: depth, to, t: 0, dur: Math.min(11, 3.5 + Math.abs(to - depth) / 220), way: Math.sign(to - depth), done };
    stage.render();
  });
}
const ease = (t) => t * t * (3 - 2 * t);

const read = document.createElement('dl');
read.className = 'depth';
read.innerHTML = '<div><dt>Depth</dt><dd data-depth></dd></div><div><dt>Pressure</dt><dd data-press></dd></div><div><dt>Water</dt><dd data-temp></dd></div><div class="light"><dt>Daylight left</dt><dd data-light></dd></div><div class="rule"><i></i><b>Surface</b><b>Mariana Trench</b></div>';
document.body.append(read);
const q = (s) => read.querySelector(s);
const ui = { depth: q('[data-depth]'), press: q('[data-press]'), temp: q('[data-temp]'), light: q('[data-light]'), rule: q('.rule i') };
let shown = -1;
function readout() {
  const z = Math.round(depth);
  if (z === shown) return;
  shown = z;
  const left = daylight(z).left * 100;
  ui.depth.textContent = `${z.toLocaleString('en-US')} m`;
  ui.press.textContent = `${Math.round(pressure(z)).toLocaleString('en-US')} × the air’s`;
  ui.temp.textContent = `${temperature(z).toFixed(1)} °C`;
  ui.light.textContent = left > 1 ? `${left.toFixed(0)}%` : left > 0.01 ? `${left.toPrecision(1)}%` : 'none';
  ui.rule.style.width = `${(z / DEEPEST) * 100}%`;
  lander.gauge({ depth: z, pressure: pressure(z), temp: temperature(z) });
}

// ---------------------------------------------------------------- going places

const veil = document.createElement('div');
veil.className = 'veil';
veil.innerHTML = '<p></p>';
document.body.append(veil);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let moving = false, queued = null, glide = null;

/** Where a spot is: on the deck (in the water column, or marked deck), or on the floor. */
function spotOf(s) {
  const tall = innerWidth < innerHeight && !inXr();
  if (s.place !== 'descent' && s.stand) {
    const at = V(...s.at);
    if (tall) at.y -= 0.8;
    return [V(...s.stand), at];
  }
  const m = lander.root.computeWorldMatrix(true);
  const to = (p) => Vector3.TransformCoordinates(V(...p), m);
  return s.stand ? [to(s.stand), to(s.at)] : [to([0.15, 0, 0.1]), to([0.95, 0.95, 0.85])];
}
async function go(s) {
  if (moving) { queued = s; sink && ((sink.t = sink.dur)); return; }
  moving = true;
  try {
    const lampWant = !s.dark;
    // Down through the water first, on the deck, if it's further down than here.
    const swim = s.sink !== false && (s.place === 'descent' ? Math.abs(s.depth - depth) > 1 : s.depth > depth + 50);
    const arrive = async (id) => {
      const first = load(id, (f) => { veil.firstChild.textContent = id === 'descent' ? '' : `Loading… ${Math.round(f * 100)}%`; });
      if (inXr()) {
        const [p, at] = [V(0, 0, 0), V(0, 1.6, 4)];
        await stage.rig.moveTo(p, at, async () => {
          await first;
          enter(id);
          const [stand, look] = spotOf({ ...s, place: id === s.place ? s.place : 'descent', stand: id === s.place ? s.stand : [0, 0, -0.35], at: id === s.place ? s.at : [0, 1.6, 4] });
          p.copyFrom(onFloor(stand)); at.copyFrom(look);
        });
        return;
      }
      veil.classList.add('on');
      await wait(320);
      await first;
      enter(id);
      const own = id === s.place;
      const [stand, look] = spotOf(own ? s : { place: 'descent', stand: [0, 0, -0.35], at: [0, 1.6, 4] });
      const p = onFloor(stand);
      walker.position.set(p.x, p.y + EYE, p.z);
      walker.setTarget(look);
      glide = null;
      await new Promise((r) => scene.onAfterRenderObservable.addOnce(r));
      veil.firstChild.textContent = '';
    };
    if (swim) {
      if (s.place !== 'descent') load(s.place).catch(() => {});
      if (place !== 'descent') await arrive('descent');
      veil.classList.remove('on');
      if (s.place === 'descent') lamps(lampWant || Math.abs(s.depth - depth) > 1);
      await sinkTo(s.depth);
      if (queued) return;
    }
    if (s.place !== 'descent' || place !== 'descent' || !swim) {
      if (place !== s.place || s.place !== 'descent') await arrive(s.place);
      depth = s.depth;
    } else if (!inXr()) walker.setTarget(spotOf(s)[1]);
    lamps(lampWant);
  } finally {
    moving = false;
    const n = queued;
    queued = null;
    if (n) go(n);
    else veil.classList.remove('on');
    stage.render();
  }
}

// ---------------------------------------------------------------- walking on flat screens

const ray = new Ray(Vector3.Zero(), V(0, -1, 0), 6);
function groundAt(x, z, fromY) {
  ray.origin.set(x, fromY, z);
  ray.length = 6;
  const list = floors();
  const hit = scene.pickWithRay(ray, (m) => list.includes(m));
  return hit?.hit ? hit.pickedPoint.y : null;
}
function onFloor(p) {
  const y = groundAt(p.x, p.z, p.y + 1.6);
  if (y !== null) p.y = y;
  return p;
}
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button')) return;
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 'l' && !e.repeat) lamps(!lampsOn);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
let wheelPush = 0;
canvas.addEventListener('wheel', (e) => { wheelPush += -Math.sign(e.deltaY) * 0.5; e.preventDefault(); }, { passive: false });

// The lamp goes where the pointer is (a mouse); on a touch screen, where you look.
const pointer = { x: 0, y: -0.1, on: false };
const tmp = V(0, 0, 0);
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const s = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - s.left) / s.width) * 2 - 1;
  pointer.y = 1 - ((e.clientY - s.top) / s.height) * 2;
  pointer.on = true;
});

let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || down.id !== e.pointerId || inXr() || !place) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9 || performance.now() - down.t > 350) return;
  const s = canvas.getBoundingClientRect();
  const r = scene.createPickingRay((e.clientX - s.left) * (engine.getRenderWidth() / s.width), (e.clientY - s.top) * (engine.getRenderHeight() / s.height), null, walker);
  r.length = 14;
  const list = floors();
  const hit = scene.pickWithRay(r, (m) => list.includes(m));
  if (hit?.hit) glide = hit.pickedPoint.clone();
});
function step(p, mv, feet) {
  const there = groundAt(p.x + mv.x, p.z + mv.z, p.y + 0.4);
  if (there === null || (feet !== null && Math.abs(there - feet) >= 0.62)) return false;
  p.x += mv.x;
  p.z += mv.z;
  return true;
}
function walk(dt) {
  if (inXr() || !place || moving) return;
  const f = walker.getDirection(Vector3.Forward());
  f.y = 0;
  f.normalize();
  const r = V(f.z, 0, -f.x);
  let mv = Vector3.Zero();
  const k = (a, b) => keys.has(a) || keys.has(b);
  if (k('w', 'arrowup')) mv.addInPlace(f);
  if (k('s', 'arrowdown')) mv.subtractInPlace(f);
  if (k('d', 'arrowright')) mv.addInPlace(r);
  if (k('a', 'arrowleft')) mv.subtractInPlace(r);
  if (mv.lengthSquared() > 0) {
    mv = mv.normalize().scale((keys.has('shift') ? 2.4 : 1.1) * dt);
    glide = null;
  }
  if (wheelPush) {
    const s = Math.sign(wheelPush) * Math.min(Math.abs(wheelPush), 2.5 * dt);
    mv.addInPlace(f.scale(s));
    wheelPush -= s;
    glide = null;
  }
  const p = walker.position;
  const feet = groundAt(p.x, p.z, p.y + 0.4);
  if (glide) {
    const d = V(glide.x - p.x, 0, glide.z - p.z), l = d.length();
    if (l < 0.06) glide = null;
    else mv = d.scale(Math.min(l, Math.max(0.8, Math.min(2.4, l * 1.4)) * dt) / l);
  }
  if (mv.lengthSquared() > 0 && !step(p, mv, feet) && !step(p, V(mv.x, 0, 0), feet) && !step(p, V(0, 0, mv.z), feet)) {
    wheelPush = 0;
    glide = null;
  }
  const at = groundAt(p.x, p.z, p.y + 0.4);
  if (at !== null) p.y += (at + EYE - p.y) * Math.min(1, dt * 7);
}

// ---------------------------------------------------------------- lamps

let lampsOn = true, level = 1, torchOff = false;
function lamps(on) {
  if (on === lampsOn) return;
  lampsOn = on;
  stage.render();
}
const [torch, robot, deckLamp] = sea.lamps;
Object.assign(torch, { tint: [1, 0.95, 0.86], inner: 0.965, outer: 0.78, spill: 0.012 });
Object.assign(robot, { tint: [1.28, 0.98, 0.92], inner: 0.93, outer: 0.60, spill: 0.02 });
Object.assign(deckLamp, { tint: [1, 0.97, 0.90], inner: 0.90, outer: 0.45, spill: 0.004 });
const POWER = { torch: 14, robot: 95, deck: 9 };
const hands = [0, 1].map(() => ({ pos: V(0, -99, 0), was: V(0, -99, 0), stir: 0 }));
const fwd = V(0, 0, 1), right = V(1, 0, 0), upv = V(0, 1, 0), pick = new Ray(V(0, 0, 0), V(0, 0, 1), 1);

let squeezed = 0;
/** The hand the lamp is in: the right, unless the visitor uses only the left. */
function lampHand(rig) {
  const side = rig.comfort?.oneHand() ?? 'right', all = rig.xr.input.controllers;
  return all.find((c) => c.inputSource.handedness === side) ?? all[0] ?? null;
}

function aimLamps(dt) {
  if (inXr()) {
    let n = 0;
    for (const c of stage.rig.xr.input.controllers) if (n < 2 && c.pointer) hands[n++].pos.copyFrom((c.grip ?? c.pointer).absolutePosition);
    const held = lampHand(stage.rig);
    if (held?.pointer) {
      torch.pos.copyFrom(held.pointer.absolutePosition);
      held.pointer.getDirectionToRef(fwd.set(0, 0, 1), torch.dir);
      torch.dir.normalize();
    } else {
      torch.pos.copyFrom(stage.rig.headPosition());
      torch.pos.y -= 0.15;
      torch.dir.copyFrom(stage.rig.headForward());
    }
  } else {
    walker.computeWorldMatrix();
    walker.getDirectionToRef(fwd.set(0, 0, 1), tmp);
    if (pointer.on && !moving) {
      scene.createPickingRayToRef((pointer.x * 0.5 + 0.5) * engine.getRenderWidth(), (0.5 - pointer.y * 0.5) * engine.getRenderHeight(), Matrix.IdentityReadOnly, pick, walker);
      tmp.copyFrom(pick.direction);
    }
    walker.getDirectionToRef(right.set(1, 0, 0), right);
    walker.getDirectionToRef(upv.set(0, 1, 0), upv);
    // held low, to your right
    torch.pos.copyFrom(walker.position);
    torch.pos.x += right.x * 0.28 - upv.x * 0.34; torch.pos.y += right.y * 0.28 - upv.y * 0.34; torch.pos.z += right.z * 0.28 - upv.z * 0.34;
    const reach = 4.5;
    tmp.scaleInPlace(reach).addInPlace(walker.position).subtractInPlace(torch.pos).normalize();
    Vector3.LerpToRef(torch.dir, tmp, 1 - Math.exp(-dt * 9), torch.dir);
    torch.dir.normalize();
    hands[0].pos.copyFrom(walker.position).addInPlaceFromFloats(torch.dir.x * 1.1, torch.dir.y * 1.1, torch.dir.z * 1.1);
  }
  hands.forEach((h, i) => {
    const speed = Math.min(3, Vector3.Distance(h.pos, h.was) / Math.max(dt, 0.005));
    h.was.copyFrom(h.pos);
    h.stir += (Math.min(1, speed) - h.stir) * Math.min(1, dt * (speed > h.stir ? 8 : 1.2));
    sea.stir.set([h.pos.x, h.pos.y, h.pos.z, h.stir], i * 4);
  });
  if (place === 'descent') robot.pos.set(0, -99, 0);
  const m = lander.root.computeWorldMatrix();
  Vector3.TransformCoordinatesToRef(tmp.set(0.55, 1.15, 1.38), m, deckLamp.pos);
  Vector3.TransformNormalToRef(tmp.set(0, -0.34, 0.94), m, deckLamp.dir);
  deckLamp.dir.normalize();
  const want = lampsOn ? 1 : 0;
  level += (want - level) * (1 - Math.exp(-dt * (want ? 3 : 2)));
  if (Math.abs(want - level) < 0.004) level = want;
  const dim = place === 'descent' ? Math.min(1, Math.max(0, (depth - 150) / 350)) : 1;   // lamps mean little in sunlight
  torch.power = POWER.torch * level * dim * (torchOff ? 0 : 1);
  robot.power = place === 'descent' ? 0 : POWER.robot * level * (PLACES[place]?.robot ?? 1);
  deckLamp.power = POWER.deck * level * dim * (place === 'descent' ? 1 : 0.55);
  sea.glow = Math.max(0, 1 - level * 1.08);
  sea.exposure = 1 + 0.5 * (1 - level);
  rov?.lamps(level);
  lander.mat.setFloat('on', level * dim);
  lander.screen.level = 0.3 + 0.7 * level;
}

// ---------------------------------------------------------------- the tour and the card

let stop = -1, topic = 'intro';
function travel(i) {
  stop = i;
  topic = null;
  stage.show();
  return go(STOPS[i]);
}
function overview() {
  stop = -1;
  topic = 'intro';
  stage.show();
  return go({ ...STOPS[0], sink: false });
}
/** Straight to a place. */
function jump(id) {
  stop = STOPS.findIndex((s) => s.place === id);
  topic = null;
  stage.show();
  return go({ ...STOPS[stop], sink: false });
}
function content() {
  if (sink && place === 'descent' && stop >= 0) {
    const s = STOPS[stop];
    return { kicker: 'Going down', title: s.place === 'descent' ? `To ${s.depth.toLocaleString('en-US')} metres` : s.title, body: sink.way > 0 ? 'The deck is sinking. Watch the snow go by: flakes of dead plankton on their way to the bottom. They take weeks to get there.' : 'Going up again.', fact: '', source: '', actions: [act('Skip ahead', () => { if (sink) sink.t = sink.dur; }, { primary: true })] };
  }
  if (stop >= 0) {
    const s = STOPS[stop];
    const actions = [stop > 0 ? act('Back', () => travel(stop - 1)) : act('Overview', overview)];
    if (stop < STOPS.length - 1) actions.push(act(STOPS[stop + 1].depth > s.depth + 50 ? 'Go down' : 'Next', () => travel(stop + 1), { primary: true }));
    else actions.push(act('About this dive', about, { primary: true }));
    return { kicker: `${stop + 1} of ${STOPS.length} · ${s.kicker}`, title: s.title, body: s.text, fact: s.fact, source: s.source ?? '', actions, target: null };
  }
  const a = ABOUT[topic] ?? ABOUT.intro;
  const actions = [act(topic === 'about' ? 'Start again' : 'Dive', () => travel(0), { primary: true })];
  if (topic === 'intro') actions.push(act('About', about));
  return { kicker: a.kicker, title: a.title, body: a.text, fact: a.fact, source: a.source ?? '', actions };
}
function about() { stop = -1; topic = 'about'; stage.show(); stage.render(); }
const lampAct = () => act(lampsOn ? 'Lamps off' : 'Lamps on', () => lamps(!lampsOn), { pressed: null });
const bar = () => [
  act('Surface', overview, { pressed: place === 'descent' && depth < 100 }),
  act('Whale', () => jump('whale'), { pressed: place === 'whale' }),
  act('Vent', () => jump('vent'), { pressed: place === 'vent' }),
  act('Octopus Garden', () => jump('garden'), { pressed: place === 'garden' }),
  lampAct(),
];
const tools = () => [act('Whale', () => jump('whale')), act('Vent', () => jump('vent')), act('Octopuses', () => jump('garden')), lampAct()];

let entered = false;
const stage = createStage({
  code: 'deep', scene, engine, content, bar, tools,
  hint: () => (matchMedia('(pointer: coarse)').matches ? 'Drag to look · tap the floor to walk' : 'Drag to look · the lamp follows your mouse · WASD or a click on the floor to walk'),
  xr: () => ({ floorMeshes: place ? floors() : [lander.floor], start: { position: V(0, 0, -0.35), lookAt: V(0, 1.6, 4) } }),
  clip: { minZ: 0.05, maxZ: 200 },
  onEnter: (rig) => {
    entered = true;
    const p = walker.position.clone();
    p.y -= EYE;
    rig.moveTo(p, walker.position.add(walker.getDirection(Vector3.Forward()).scale(4)));
  },
  onExit: (rig) => {
    if (!entered) {
      walker.detachControl();
      walker.attachControl(canvas, true);
      scene.activeCamera = walker;
      return;
    }
    entered = false;
    const h = rig.headPosition();
    scene.activeCamera = walker;
    walker.position.copyFrom(h);
    walker.setTarget(h.add(rig.headForward()));
  },
  onXrFrame: (rig) => {
    // A quick squeeze of the hand with the lamp in it (a longer one may be moving the card).
    const c = lampHand(rig);
    const on = !!c?.motionController?.getComponent('xr-standard-squeeze')?.pressed;
    if (on && !squeezed) squeezed = performance.now();
    else if (!on && squeezed) {
      if (performance.now() - squeezed < 350) torchOff = !torchOff;
      squeezed = 0;
    }
  },
});

scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  sea.time = (sea.time + dt) % 3600;
  if (sink) {
    sink.t += dt;
    const k = Math.min(1, sink.t / sink.dur);
    depth = sink.from + (sink.to - sink.from) * ease(k);
    drift.y += dt * 1.15 * sink.way * Math.min(1, sink.t / 1.5, Math.max(0, sink.dur - sink.t) / 1.5 + 0.02);
    if (k >= 1) { const d = sink.done; sink = null; d(); }
  }
  drift.x += dt * 0.018; drift.z += dt * 0.011; drift.y -= dt * 0.012;
  readout();
  const light = place === 'descent' ? daylight(depth) : null;
  sea.day[0] = light?.rgb[0] ?? 0; sea.day[1] = light?.rgb[1] ?? 0; sea.day[2] = light?.rgb[2] ?? 0;
  sea.depth = depth;
  dome.mat.setFloat('sunlit', place === 'descent' ? Math.max(0, 1 - depth / 110) : 0);
  walker.fov = innerWidth < innerHeight ? 1.25 : 1.0;
  walk(dt);
  aimLamps(dt);
  snow.mat.setVector3('drift', drift); flashes.mat.setVector3('drift', drift);
  flashes.mesh.setEnabled(sea.glow > 0.02);
  snow.mesh.setEnabled(place !== 'descent' || depth > 12);
  const h = inXr() ? 900 : engine.getRenderHeight() * 0.9;
  snow.mat.setFloat('height', h); flashes.mat.setFloat('height', h);
  rov?.update(sea.time);
  life.update(sea.time, dt, { depth, hands, torch, level });
});
// Each eye sees its own sea.
scene.onBeforeCameraRenderObservable.add((cam) => {
  sea.eye.copyFrom(cam.globalPosition);
  dome.mesh.position.copyFrom(sea.eye);
  dome.mesh.computeWorldMatrix(true);
  push();
});

stage.start((async () => {
  const at = new URLSearchParams(location.search).get('at');
  readout();
  enter('descent');
  const [p, look] = spotOf(STOPS[0]);
  walker.position.set(p.x, onFloor(p).y + EYE, p.z);
  walker.setTarget(look);
  if (PLACES[at]) {
    await load(at, (f) => stage.progress(`${Math.round(f * 100)}%`));
    jump(at);
  }
})()).then(() => {
  // The rest comes while the visitor is at the surface.
  setTimeout(() => ['whale', 'garden', 'vent'].reduce((a, id) => a.then(() => load(id)), Promise.resolve()).catch((err) => console.warn('[deep]', err)), 1200);
});
engine.runRenderLoop(() => scene.render());

window.__vr = {
  scene, engine, stage, walker, sites, sea, lander, life, POWER, STOPS, load, go, travel, jump, lamps, pointer, torch,
  get place() { return place; },
  /** Puts you somewhere at once, for pictures: in a place, standing at, looking at. */
  put: async (id, stand, at, opts = {}) => {
    await load(id);
    enter(id);
    depth = opts.depth ?? STOPS.find((s) => s.place === id)?.depth ?? depth;
    walker.position.set(stand[0], stand[1], stand[2]);
    walker.setTarget(V(...at));
    if (opts.lamps !== undefined) lamps(opts.lamps);
  },
  bare: () => document.head.insertAdjacentHTML('beforeend', '<style>body > *:not(canvas):not(:has(canvas)) { display: none !important }</style>'),
  stats: () => ({ meshes: scene.getActiveMeshes().length, tris: Math.round(scene.getActiveIndices() / 3), draws: engine._drawCalls?.current, fps: Math.round(engine.getFps()) }),
};

// VRtor Dinosaurs (/dino): a Triceratops and a woolly mammoth at their real size. First the Smithsonian's own skeletons,
// scanned, then the same bones with skin on, alive, in the world each lived in. Built by the scripts in assets-src/dino
// (spec.md there says what is measured and what is our estimate).
import { ArcRotateCamera, Color4, Engine, ImageProcessingConfiguration, Matrix, Scene, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { createBeast } from './beast.js';
import { MAM, TRI } from './spec.js';
import { createCreek } from './creek.js';
import { createSteppe } from './steppe.js';
import { createHold } from './hold.js';
import { createLabel } from './label.js';
import { createSound } from './sound.js';
import { ABOUT, PARTS, PLACES, SOURCES, STOPS } from './content.js';
import { headset } from './headset.js';
import './style.css';

const canvas = document.querySelector('#scene');
const V = (x, y, z) => new Vector3(x, y, z);

const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
engine.setHardwareScalingLevel(1 / Math.min(2, devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.75, 0.78, 0.8, 1);
scene.skipPointerMovePicking = true;
// front to back, as ORDER says
const sooner = (a, b) => a.getMesh().alphaIndex - b.getMesh().alphaIndex;
scene.setRenderingOrder(0, sooner, sooner);
const ip = scene.imageProcessingConfiguration;
ip.toneMappingEnabled = true;
ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;

const orbit = new ArcRotateCamera('orbit', 0.9, 1.4, 9, V(0, 1.4, 0.6), scene);
Object.assign(orbit, { minZ: 0.08, maxZ: 6000, fov: 0.85, wheelDeltaPercentage: 0.01, pinchDeltaPercentage: 0.004, lowerRadiusLimit: 0.9, upperRadiusLimit: 22, upperBetaLimit: 1.56, lowerBetaLimit: 0.5, panningSensibility: 0, inertia: 0.85 });
orbit.attachControl(canvas, true);
scene.activeCamera = orbit;

// ---------------------------------------------------------------- the two places

const sway = { t: 0 };
const sound = createSound();
const worlds = { tri: createCreek(scene, sway), mam: createSteppe(scene, sway) };
const beasts = { tri: null, mam: null };
const SPECS = { tri: TRI, mam: MAM };
const loading = {};
let place = null;         // 'tri' or 'mam'
let hold = null;

/** Fetches a place and the skeleton in it; its body follows. */
function load(id) {
  loading[id] ??= (async () => {
    const [b] = await Promise.all([
      createBeast(scene, SPECS[id], sway, { onStep: (w) => place === id && sound.step(id, w) }),
      worlds[id].load(),
    ]);
    beasts[id] = b;
    b.setEnabled(place === id);
    b.ready = b.dress().then(() => {
      if (b.wanted !== undefined) b.setSkin(b.wanted, true);
      stage?.render();
    });
    return b;
  })();
  return loading[id];
}

async function setPlace(id) {
  await load(id);
  if (place === id) return;
  hold?.putBack();
  if (place) {
    worlds[place].setEnabled(false);
    beasts[place].setEnabled(false);
  }
  place = id;
  worlds[id].setEnabled(true);
  worlds[id].light(scene);
  beasts[id].setEnabled(true);
  sound.place(id);
  named = null;
  if (inXr()) for (const k of ['tri', 'mam']) stage.rig.xr.teleportation[k === id ? 'addFloorMesh' : 'removeFloorMesh'](worlds[k].floor);
}

const beast = () => beasts[place];
const inXr = () => stage?.inXr();
let stage = null;

// ---------------------------------------------------------------- going to a spot

const veil = document.createElement('div');
veil.className = 'veil';
veil.innerHTML = '<p></p>';
document.body.append(veil);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tall = () => innerWidth < innerHeight * 0.8;
let fly = null;

function poseOf(spot) {
  const at = V(...spot.at), eye = V(...spot.eye), d = eye.subtract(at);
  const radius = d.length() * (tall() ? spot.tall ?? 1.3 : 1);
  return { at, alpha: Math.atan2(d.z, d.x), beta: Math.acos(d.y / d.length()), radius };
}
function setOrbit(p) {
  orbit.setTarget(p.at.clone());
  orbit.alpha = p.alpha;
  orbit.beta = p.beta;
  orbit.radius = p.radius;
  orbit.inertialAlphaOffset = orbit.inertialBetaOffset = orbit.inertialRadiusOffset = 0;
}

let busy = false, queued = null;
/** To a place ('tri' or 'mam') and a spot in it ({ eye, at }), with the skin on or off. */
async function go(id, spot, skin) {
  if (busy) {
    queued = [id, spot, skin];
    return;
  }
  busy = true;
  const other = id !== place;
  const set = (now) => {
    const b = beasts[id];
    if (skin === undefined) return;
    hold?.putBack();
    b.wanted = skin;
    if (b.dressed) b.setSkin(skin, now);
  };
  try {
    if (inXr()) {
      const stand = V(spot.eye[0], 0, spot.eye[2]);
      await stage.rig.moveTo(stand, V(...spot.at), async () => {
        if (other) await setPlace(id);
        set(other);
      });
      return;
    }
    if (other) {
      veil.classList.add('on');
      const slow = setTimeout(() => (veil.firstChild.textContent = 'Going there…'), 500);
      await wait(260);
      await setPlace(id);
      clearTimeout(slow);
      veil.firstChild.textContent = '';
      set(true);
      setOrbit(poseOf(spot));
      fly = null;
      await new Promise((r) => scene.onAfterRenderObservable.addOnce(r));
    } else {
      set(false);
      const to = poseOf(spot);
      let a = to.alpha;
      while (a - orbit.alpha > Math.PI) a -= Math.PI * 2;
      while (a - orbit.alpha < -Math.PI) a += Math.PI * 2;
      fly = { t: 0, from: { at: orbit.target.clone(), alpha: orbit.alpha, beta: orbit.beta, radius: orbit.radius }, to: { ...to, alpha: a } };
    }
  } finally {
    busy = false;
    const q = queued;
    queued = null;
    if (q) go(...q);
    else veil.classList.remove('on');
    stage?.render();
  }
}
canvas.addEventListener('pointerdown', () => (fly = null));
canvas.addEventListener('wheel', () => (fly = null), { passive: true });

// ---------------------------------------------------------------- pointing at a part

let named = null;
function name(part) {
  if (named?.id === part?.id) return;
  named = part;
  const b = beast();
  if (b) b.part.id = part ? part.id : -1;
  const more = part ? PARTS[place]?.[part.key] : '';
  tag.innerHTML = '<strong></strong><span></span>';
  tag.firstChild.textContent = part?.name ?? '';
  tag.lastChild.textContent = more && !/grip/.test(more) ? more : '';
  tag.hidden = !part || inXr();
}
const tag = document.createElement('p');
tag.className = 'tag';
tag.hidden = true;
document.body.append(tag);

const pickable = (m) => m.isPickable && m.isEnabled() && m.metadata?.part !== undefined;
/** The smallest part under the ray, so that a tusk in front of the ribs wins by being in front and not by size. */
function partAt(ray) {
  const hit = scene.pickWithRay(ray, pickable);
  return hit?.hit ? hit.pickedMesh.metadata.part : null;
}
const label = createLabel(scene);
const spotOn = V(0, 0, 0);
let lastPick = 0, pointer = null;
canvas.addEventListener('pointermove', (e) => { pointer = e.buttons ? null : e; });
canvas.addEventListener('pointerleave', () => { pointer = null; name(null); });
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (inXr() || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9 || performance.now() - down.t > 400) return;
  name(partUnder(e));
});
function partUnder(e) {
  const s = canvas.getBoundingClientRect();
  const r = scene.createPickingRay((e.clientX - s.left) * (engine.getRenderWidth() / s.width), (e.clientY - s.top) * (engine.getRenderHeight() / s.height), null, orbit);
  return partAt(r);
}
function pointing(now) {
  if (now - lastPick < 90 || !beast()) return;
  lastPick = now;
  if (beast().skinNow >= 1) {
    label.show(null);
    return name(null);
  }
  if (inXr()) {
    const sel = stage.rig.xr.pointerSelection;
    let part = null;
    for (const c of stage.rig.xr.input.controllers) part ??= sel?.getMeshUnderPointer(c.uniqueId)?.metadata?.part ?? null;
    name(part);
    for (const p of beast().picks) if (p.metadata.part === part) spotOn.copyFrom(p.getBoundingInfo().boundingBox.centerWorld);
    label.show(part?.name, part && PARTS[place]?.[part.key], spotOn, stage.rig.camera.globalPosition);
  } else if (pointer && pointer.pointerType === 'mouse') name(partUnder(pointer));
}

// ---------------------------------------------------------------- the tour and the card

let stop = -1;
let topic = 'tri';

function travel(i) {
  stop = i;
  const s = STOPS[i];
  name(null);
  stage.show();
  return go(s.place, s, s.skin);
}
function roam(id) {
  stop = -1;
  topic = id;
  name(null);
  stage.show();
  return go(id, PLACES[id].spot, id === place ? undefined : 0);
}
function about() {
  stop = -1;
  topic = 'about';
  stage.show();
}
function setSkin(v) {
  const b = beast();
  hold?.putBack();
  b.wanted = v;
  if (b.dressed) b.setSkin(v);
  name(null);
  stage.render();
}
async function walkIn() {
  const b = beast();
  if (!b.dressed || b.life.walking) return;
  stop = -1;
  topic = place;
  if (b.skinNow < 1) {
    b.wanted = 1;
    b.setSkin(1, true);
  }
  await go(place, PLACES[place].walk);
  b.life.startWalk(13);
  b.top.position.z = -13;
  stage.render();
}

function content() {
  const small = innerWidth < 600 && !inXr();
  if (stop >= 0) {
    const s = STOPS[stop];
    const actions = [stop > 0 ? act('Back', () => travel(stop - 1)) : act('Start again', () => roam('tri'))];
    if (stop < STOPS.length - 1) actions.push(act('Next', () => travel(stop + 1), { primary: true }));
    else actions.push(act('Done', () => roam(place), { primary: true }));
    const text = inXr() && s.vr ? s.vr : s.text;
    return { kicker: `${stop + 1} of ${STOPS.length} · ${s.kicker}`, title: s.title, body: text, fact: s.fact, source: small ? '' : s.source ?? '', actions, target: inXr() ? V(...s.at) : null };
  }
  if (topic === 'about') {
    return { ...ABOUT, actions: [act('Back', () => roam(place)), act('Take the tour', () => travel(0), { primary: true })] };
  }
  const p = PLACES[place ?? 'tri'], alive = beast()?.skin >= 1;
  return {
    kicker: p.kicker, title: p.title, body: alive ? p.alive : p.bones, fact: alive ? p.aliveFact : p.bonesFact, source: small ? '' : SOURCES[place ?? 'tri'],
    actions: [act('About', about), act('Take the tour', () => travel(0), { primary: true })],
  };
}

const skinAct = () => {
  const b = beast();
  return act(b?.skin >= 1 ? 'Take the skin off' : 'Put the skin on', () => setSkin(b.skin >= 1 ? 0 : 1), { disabled: !b?.dressed });
};
const bar = () => [
  act('Triceratops', () => roam('tri'), { pressed: place === 'tri' }),
  act('Mammoth', () => roam('mam'), { pressed: place === 'mam' }),
  skinAct(),
  act('Half and half', () => setSkin(beast().skin === PLACES[place].half ? 0 : PLACES[place].half), { pressed: beast()?.skin > 0 && beast()?.skin < 1, disabled: !beast()?.dressed }),
  act('See it walk', walkIn, { disabled: !beast()?.dressed }),
  act('A person for size', () => { person = !person; stage.render(); }, { pressed: person }),
  act('Sound', () => { sound.toggle(); stage.render(); }, { pressed: sound.on }),
];
const tools = () => [
  place === 'tri' ? act('Mammoth', () => roam('mam')) : act('Triceratops', () => roam('tri')),
  skinAct(),
  act('Walk', walkIn, { disabled: !beast()?.dressed }),
  act(person ? 'Hide person' : 'Person', () => { person = !person; stage.render(); }),
  act(sound.on ? 'Sound off' : 'Sound on', () => { sound.toggle(); stage.render(); }),
];
let person = false;

let entered = false;
stage = createStage({
  code: 'dino', scene, engine, content, bar, tools,
  hint: () => (tall() ? 'Drag to look round · pinch to get closer · tap a bone' : 'Drag to look round · scroll to get closer · point at a bone for its name'),
  xr: () => ({ floorMeshes: [worlds.tri.floor, worlds.mam.floor], start: { position: V(PLACES.tri.spot.eye[0], 0, PLACES.tri.spot.eye[2]), lookAt: V(...PLACES.tri.spot.at) } }),
  clip: { minZ: 0.06, maxZ: 6000 },
  onEnter: (rig) => {
    entered = true;
    headset.set(true);
    sound.start();
    for (const k of ['tri', 'mam']) {
      rig.xr.teleportation.removeFloorMesh(worlds[k].floor);
      if (k === place) rig.xr.teleportation.addFloorMesh(worlds[k].floor);
    }
    hold ??= createHold(scene, rig, () => beast(), () => stage.render());
    const s = PLACES[place].spot;
    rig.moveTo(V(s.eye[0], 0, s.eye[2]), V(...s.at));
  },
  onExit: () => {
    hold?.putBack();
    label.show(null);
    if (!entered) return;
    entered = false;
    headset.set(false);
    orbit.detachControl();
    orbit.attachControl(canvas, true);
    scene.activeCamera = orbit;
    setOrbit(poseOf(PLACES[place].spot));
  },
});

// On a phone the card takes the lower half: the picture is slid up, like a camera's shift lens, so that it hides no animal.
const cardEl = document.querySelector('.card');
const lens = Matrix.Identity();
let shift = 0, lensFor = '';
function lift(dt) {
  const on = tall();
  shift += ((on && !cardEl.hidden ? 0.34 : 0) - shift) * Math.min(1, dt * 4);
  if (shift < 0.002) shift = 0;
  const key = `${on} ${shift.toFixed(4)} ${engine.getRenderWidth()} ${engine.getRenderHeight()}`;
  if (key === lensFor) return;
  lensFor = key;
  orbit.unfreezeProjectionMatrix();
  orbit.fov = on ? 1.2 : 0.85;
  if (!shift) return;
  lens.copyFrom(orbit.getProjectionMatrix(true));
  lens.addAtIndex(9, shift);
  orbit.freezeProjectionMatrix(lens);
}

const head = V(0, 1.6, 8);
scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  sway.t += dt;
  if (!inXr()) {
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 1.8);
      const k = fly.t * fly.t * (3 - 2 * fly.t), { from: a, to: b } = fly;
      Vector3.LerpToRef(a.at, b.at, k, head);
      orbit.target.copyFrom(head);
      orbit.alpha = a.alpha + (b.alpha - a.alpha) * k;
      orbit.beta = a.beta + (b.beta - a.beta) * k;
      orbit.radius = a.radius + (b.radius - a.radius) * k;
      if (fly.t >= 1) fly = null;
    }
    lift(dt);
    // never under the ground
    const least = 0.35;
    orbit.upperBetaLimit = Math.min(1.62, Math.acos(Math.max(-1, Math.min(1, (least - orbit.target.y) / orbit.radius))));
  }
  const cam = inXr() ? stage.rig.camera : orbit;
  head.copyFrom(cam.globalPosition);
  if (place) {
    beast().update(dt, head);
    worlds[place].update(dt, head, beast(), person);
    pointing(performance.now());
  }
});

stage.start((async () => {
  const at = new URLSearchParams(location.search).get('at');
  const id = at === 'mammoth' ? 'mam' : 'tri';
  stage.progress('Bones first…');
  await load(id);
  await setPlace(id);
  topic = id;
  setOrbit(poseOf(PLACES[id].spot));
})()).then(() => {
  // The other animal comes while you look at the first.
  beast()?.ready.then(() => wait(1500)).then(() => load(place === 'tri' ? 'mam' : 'tri')).catch((err) => console.warn('[dino]', err));
});
addEventListener('pointerdown', () => sound.start(), { once: true });
engine.runRenderLoop(() => scene.render());

window.__vr = {
  scene, engine, stage, orbit, worlds, beasts, STOPS, travel, roam, go, setSkin, walkIn, sound, headset,
  look: (eye, at) => { fly = null; setOrbit(poseOf({ eye, at, tall: 1 })); },
  skin: (v) => { beast().wanted = v; beast().setSkin(v, true); },
  person: (on) => { person = on; },
  bare: () => document.head.insertAdjacentHTML('beforeend', '<style>body > *:not(canvas):not(:has(canvas)) { display: none !important }</style>'),
  stats: async () => { const n = () => engine._drawCalls?.current ?? 0; await new Promise((r) => scene.onAfterRenderObservable.addOnce(r)); const a = n(); await new Promise((r) => scene.onAfterRenderObservable.addOnce(r)); return { place, meshes: scene.getActiveMeshes().length, tris: Math.round(scene.getActiveIndices() / 3), draws: n() - a }; },
};

// VRtor Solar System (/sol): the planets where they are today, any world in your hands, all of them side by side at
// their true sizes, and their true distances. You stay where you are; the worlds come to you, through a fade.
import { ArcRotateCamera, Color4, Engine, MeshBuilder, PointerEventTypes, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { BODIES, MOONS, PLANETS, SOURCES, TOUR, bodyCard } from './bodies.js';
import { createDistance, STOPS, along } from './distance.js';
import { HAND, createHold, enableGrab } from './hold.js';
import { fromJulian } from './orbits.js';
import { CENTRE, createOrrery } from './orrery.js';
import { createReadout } from './readout.js';
import { createSky } from './sky.js';
import { END, SIZE_ORDER, createTrueSize, sizeSpot, sizeView } from './truesize.js';
import { createWorlds } from './worlds.js';
import './style.css';

const canvas = document.querySelector('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.004, 0.005, 0.01, 1);
scene.skipPointerMovePicking = false;
// The sky draws first, behind everything; worlds next; the cards over them.
scene.onNewMeshAddedObservable.add((m) => {
  if (!m.metadata?.sky && m.renderingGroupId === 0) m.renderingGroupId = 1;
});

const orbit = new ArcRotateCamera('orbit', -Math.PI / 2, 1.15, 4, CENTRE.clone(), scene);
orbit.minZ = 0.01;
orbit.maxZ = 2000;
orbit.wheelDeltaPercentage = 0.01;
orbit.pinchDeltaPercentage = 0.006;
orbit.panningSensibility = 0;
orbit.attachControl(canvas, true);
// For the two places you walk: drag to look, W A S D or the arrows to move.
const walker = new UniversalCamera('walker', new Vector3(0, 1.6, 0), scene);
walker.minZ = 0.02;
walker.maxZ = 2000;
walker.inputs.clear();

createSky(scene);
const worlds = createWorlds(scene);
const readout = createReadout(scene);
const orrery = createOrrery(scene, worlds, { changed: () => stage?.render() });
const hold = createHold(scene, worlds);
const size = createTrueSize(scene, worlds);
// The orrery can be walked into, in the headset.
const orreryFloor = MeshBuilder.CreateGround('orrery-floor', { width: 9, height: 9 }, scene);
orreryFloor.position.set(CENTRE.x, 0, CENTRE.z);
orreryFloor.visibility = 0;
const distance = createDistance(scene, worlds, { changed: () => stage?.render() });

const MODES = { orrery: 'Today', hold: 'Hold a world', size: 'True size', distance: 'True distance' };
let stage = null;
let mode = null;
/** What the card says: 'welcome', 'mode', 'worlds', 'moons' or 'about'. */
let page = 'welcome';
/** Which stop of the tour, or -1. */
let tour = -1;
/** The world the true-size card is about. */
let sizeAt = 'earth';
let moving = false;

const fade = document.createElement('div');
fade.className = 'fade';
canvas.after(fade);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const inXr = () => !!stage?.inXr();

// ---------- Going somewhere ----------

function swap(next, id, light) {
  if (mode === 'orrery') orrery.exit();
  if (mode === 'hold') hold.exit();
  if (mode === 'size') size.exit();
  if (mode === 'distance') distance.exit();
  worlds.hideAll();
  mode = next;
  orreryFloor.setEnabled(mode === 'orrery');
  if (mode === 'orrery') orrery.enter();
  if (mode === 'hold') hold.enter(id ?? 'earth', light);
  if (mode === 'size') {
    sizeAt = id ?? 'earth';
    size.enter();
  }
  if (mode === 'distance') distance.enter();
  aimFlat();
}

/** Points the flat screen's camera at the mode. */
function aimFlat() {
  const walking = mode === 'size' || mode === 'distance';
  if (!inXr()) scene.activeCamera = walking ? walker : orbit;
  // On a phone the card fills the lower half: things sit above it.
  const tall = innerHeight > innerWidth;
  if (mode === 'orrery') {
    orbit.target.copyFrom(CENTRE);
    orbit.alpha = -Math.PI / 2 - 0.25;
    orbit.beta = 1.08;
    orbit.radius = tall ? 6.8 : 3.9;
    orbit.lowerRadiusLimit = 0.4;
    orbit.upperRadiusLimit = 9;
    orbit.targetScreenOffset.set(tall ? 0 : 0.35, tall ? 1.35 : 0);
  } else if (mode === 'hold') {
    const r = hold.radius * (hold.id === 'saturn' ? 1.9 : 1);
    orbit.target.copyFrom(HAND);
    orbit.alpha = -Math.PI / 2;
    orbit.beta = 1.42;
    orbit.radius = r * (tall ? 6.4 : 3.6);
    orbit.lowerRadiusLimit = hold.radius * 1.35;
    orbit.upperRadiusLimit = hold.radius * 14;
    orbit.targetScreenOffset.set(tall ? 0 : r * 0.35, tall ? r * 1.3 : 0);
  } else if (mode === 'size') {
    const v = sizeView(sizeAt);
    const s = sizeSpot(sizeAt);
    const back = sizeAt === 'sun' ? 0 : s.r * (tall ? 2 : 1.3) + (s.r > 0.5 ? 0 : 0.35);
    const eye = v.stand.add(new Vector3(0, 1.5, -back));
    // Looking lower lifts it clear of a phone's card.
    glideTo(eye, v.look.add(new Vector3(0, tall && sizeAt !== 'sun' ? -0.16 * (v.look.z - eye.z) : 0, 0)));
  } else {
    walker.position.set(0, 1.5, 0);
    look(tall ? new Vector3(0, 0.95, 6) : new Vector3(-0.9, 2.1, 6));
  }
}

let trip = 0;
async function go(next, id, light = 0) {
  const mine = ++trip;
  moving = true;
  const change = () => {
    if (mine !== trip) return;
    swap(next, id, light);
  };
  if (inXr()) {
    const rig = stage.rig;
    let stand = Vector3.Zero(), lookAt = new Vector3(0, 1.4, 5), options = {};
    if (next === 'size') {
      const v = sizeView(id ?? 'earth');
      stand = v.stand;
      lookAt = v.look;
    }
    // Where there's no floor to stand on, your eyes are put level with the worlds.
    if (next === 'hold' || next === 'distance') options = { eyeHeight: 1.5 };
    // Turned towards the point straight ahead at your own height, so nothing tips.
    lookAt = new Vector3(lookAt.x, 0, lookAt.z);
    await rig.moveTo(stand, lookAt.addInPlaceFromFloats(0, options.eyeHeight ?? rig.headPosition().y, 0), change, options);
    if (mine !== trip) return;
    moving = false;
    stage.show();
    cardAside();
    return;
  }
  fade.classList.add('on');
  await wait(mode === null ? 0 : 210);
  change();
  stage?.show();
  await wait(60);
  fade.classList.remove('on');
  moving = false;
}

/** In the headset the card stands to your right, clear of what it's about. */
function cardAside() {
  const rig = stage.rig;
  const head = rig.headPosition(), f = rig.headForward();
  const yaw = Math.atan2(f.x, f.z) + 0.72;
  const to = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const pos = head.add(to.scale(1.12));
  pos.y = head.y - 0.16;
  stage.panel.moveTo(pos, to);
  // Where you walk about, it may come along.
  if (mode === 'size') stage.panel.unpin();
}

function visit(next, id, light) {
  page = 'mode';
  tour = -1;
  return go(next, id, light);
}

function tourTo(i) {
  if (i < 0 || i >= TOUR.length) {
    tour = -1;
    page = 'welcome';
    orrery.today();
    return go('orrery');
  }
  tour = i;
  page = 'mode';
  const t = TOUR[i];
  if (t.mode === 'orrery') orrery.today();
  return go(t.mode, t.id, t.light);
}

function goPage(p) {
  page = p;
  stage.show();
}

/** Along the row of true sizes; on a flat screen it's a glide. */
function sizeTo(id) {
  sizeAt = id;
  if (inXr()) return go('size', id);
  aimFlat();
  stage.show();
}

async function distanceTo(id) {
  distance.ride(false);
  const jump = () => {
    distance.at = along(id);
  };
  if (inXr()) await stage.rig.moveTo(Vector3.Zero(), new Vector3(0, 1.5, 5), jump, { eyeHeight: 1.5 });
  else {
    fade.classList.add('on');
    await wait(210);
    jump();
    fade.classList.remove('on');
  }
  stage.show();
}

// ---------- The card and buttons ----------

const pickWorld = () => act('Pick a world', () => goPage('worlds'));

function content() {
  if (page === 'worlds' || page === 'moons') {
    const ids = page === 'worlds' ? ['sun', ...PLANETS] : MOONS;
    return {
      kicker: 'Hold a world',
      title: page === 'worlds' ? 'Which one?' : 'Which moon?',
      choices: [...ids.map((id) => act(BODIES[id].name, () => visit('hold', id), { pressed: hold.id === id ? true : null })), page === 'worlds' ? act('Moons…', () => goPage('moons')) : act('Planets…', () => goPage('worlds'))],
      actions: [act('Back', () => goPage('mode'))],
    };
  }
  if (page === 'about') {
    return { kicker: 'Solar System', title: 'Where it all comes from', body: SOURCES, fact: 'Approximate: planet positions are within about a tenth of a degree from 1800 to 2050. The belts are drawn, not mapped. A map\'s smooth grey parts have never been photographed.', actions: [act('Back', () => goPage('mode'), { primary: true })] };
  }
  if (page === 'welcome') {
    return {
      kicker: 'The Solar System',
      title: 'Stand among the planets',
      body: 'The planets, where they really are today. Pick one and hold it, see them all at their true sizes, or ride a beam of light from the Sun to Neptune.',
      fact: inXr() ? 'Point and pull the trigger to pick a planet. Take a held world with the grip; use both hands to make it bigger. A or X opens this card.' : 'Distances and sizes here are squeezed to fit.',
      actions: [pickWorld(), act('Take the tour', () => tourTo(0), { primary: true })],
    };
  }
  const t = TOUR[tour];
  const steps = t ? [tour > 0 && act('Back', () => tourTo(tour - 1)), act(tour === TOUR.length - 1 ? 'Finish' : `Next (${tour + 1} of ${TOUR.length})`, () => tourTo(tour + 1), { primary: true })].filter(Boolean) : null;

  if (mode === 'orrery') {
    return {
      kicker: 'Today',
      title: t?.title ?? 'The planets, now',
      body: t?.body ?? 'Each planet in its true direction from the Sun, right now. Start the clock and watch: the inner ones race, the outer ones hardly move.',
      fact: t?.fact ?? 'Distances and sizes are squeezed to fit. The dots are the asteroid belt and, far out, the Kuiper belt.',
      choices: [
        act(orrery.live ? 'Run it back' : 'Slower, back', () => orrery.faster(-1)),
        act('Faster', () => orrery.faster(1)),
        act(orrery.playing ? 'Pause' : orrery.live ? 'Start the clock' : 'Play', () => orrery.toggle()),
        act('Today', () => orrery.today()),
      ],
      actions: steps ?? [act('Sources', () => goPage('about')), act('Take the tour', () => tourTo(0)), act('Pick a world', () => goPage('worlds'), { primary: true })],
    };
  }
  if (mode === 'hold') {
    const b = BODIES[hold.id], c = bodyCard(hold.id), w = hold.world;
    return {
      ...c,
      fact: [c.fact, w.alt ? b.switchTo.note : c.note].filter(Boolean).join('\n\n'),
      choices: [
        hold.id !== 'sun' && act('Turn the light', () => hold.turnLight()),
        b.switchTo && act(w.alt ? b.switchTo.back : b.switchTo.label, () => {
          w.setAlt(!w.alt);
          w.sharpen();
          stage.render();
        }),
        inXr() && act('Put it back', () => hold.reset()),
        ...(b.moons ?? []).map((m) => act(BODIES[m].name, () => visit('hold', m))),
        b.of && act(`Back to ${BODIES[b.of].name}`, () => visit('hold', b.of)),
      ].filter(Boolean),
      actions: steps ?? [act('Others', () => goPage('worlds')), act('Next', () => nextWorld(), { primary: true })],
    };
  }
  if (mode === 'size') {
    const i = SIZE_ORDER.indexOf(sizeAt);
    const b = BODIES[sizeAt];
    const ratio = b.R / 6378.1;
    const how = sizeAt === 'earth' ? 'The ball to measure the rest by.' : ratio > 1.06 ? `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)} times as wide as the Earth.` : ratio > 0.94 ? 'Very nearly as wide as the Earth.' : `You could line up ${(1 / ratio).toFixed(1)} of them across the Earth.`;
    return {
      kicker: t ? 'True size' : `True size · ${b.name}`,
      title: t?.title ?? b.name,
      body: t?.body ?? `${how} ${Math.round(b.R * 2).toLocaleString('en-US')} km across, and here ${cm(b.R)}.${sizeAt === 'sun' ? ' This wall is only its edge; the whole ball is as tall as a 14-storey building, and half of it is under the floor.' : ''}`,
      fact: t?.fact ?? 'One metre here is 32,000 km. The gaps between them are not real.',
      choices: [act('To the Sun’s end', () => sizeTo(SIZE_ORDER[Math.max(0, i - 1)]), { disabled: i === 0 }), act('Next along', () => sizeTo(SIZE_ORDER[Math.min(SIZE_ORDER.length - 1, i + 1)]), { disabled: i === SIZE_ORDER.length - 1 })],
      actions: steps ?? [act(`Hold ${sizeAt === 'moon' ? 'the Moon' : sizeAt === 'sun' ? 'the Sun' : sizeAt === 'earth' ? 'the Earth' : b.name}`, () => visit('hold', sizeAt), { primary: true })],
    };
  }
  const here = distance.stop;
  const i = STOPS.indexOf(here);
  const arrived = here !== 'sun';
  return {
    kicker: 'True distance',
    title: t && !distance.riding && !arrived ? t.title : distance.riding ? 'Riding a beam of light' : arrived ? BODIES[here].name : 'The Sun, at your elbow',
    body: t && !distance.riding && !arrived ? t.body : distance.riding
      ? 'Nothing can go faster. At its real speed, light crawls along here at 3 centimetres a second and needs over 8 minutes to reach the Earth. Speed it up, or wait it out.'
      : here === 'neptune' ? 'Four hours for light, twelve years for Voyager 2. Look behind you: the Sun is 450 metres back, the size of a grapefruit. The nearest other star would be 4,000 km further on.'
        : arrived ? `The speck in the ring is ${BODIES[here].name}, at the same scale as everything else. The next stop is ${BODIES[STOPS[i + 1]]?.name ?? 'the stars'}.`
          : 'Here a metre is 10 million km. The Sun is a ball the size of a grapefruit, and the Earth is a grain of sand 15 metres down the line. Every name ahead of you is a speck too small to see.',
    fact: 'The planets are drawn in one line; really they are scattered all round the Sun.',
    choices: [
      act('Next world', () => distanceTo(STOPS[i + 1]), { disabled: i === STOPS.length - 1 || distance.riding }),
      act('Back to the Sun', () => distanceTo('sun'), { disabled: distance.riding || distance.at < 0.1 }),
      act(`Speed: ${distance.speed === 1 ? 'real light' : `${distance.speed}×`}`, () => distance.nextSpeed()),
    ].filter((a) => !a.disabled),
    actions: [act(distance.riding ? 'Stop' : 'Ride a beam of light', () => distance.ride(!distance.riding), { primary: !steps || distance.riding }), ...(steps ?? [])],
  };
}

const cm = (R) => {
  const m = (R * 2) / 31890;
  return m >= 1 ? `${m.toFixed(1)} m` : m >= 0.1 ? `${Math.round(m * 100)} cm` : `${(m * 100).toFixed(1)} cm`;
};

function nextWorld() {
  const list = MOONS.includes(hold.id) ? MOONS : ['sun', ...PLANETS];
  visit('hold', list[(list.indexOf(hold.id) + 1) % list.length]);
}

const modeButtons = () => Object.entries(MODES).map(([id, label]) => act(label, () => (id === 'hold' ? goPage('worlds') : visit(id)), { pressed: mode === id && page !== 'welcome' }));

stage = createStage({
  code: 'sol',
  scene,
  engine,
  content,
  bar: () => [...modeButtons(), act('Tour', () => tourTo(0), { pressed: tour >= 0 })],
  tools: () => modeButtons(),
  hint: () => (mode === 'size' ? 'Drag to look, W A S D or arrows to walk' : mode === 'distance' ? 'Drag to look round' : mode === 'hold' ? 'Drag to turn it, scroll to come closer' : 'Drag to turn, scroll to zoom, click a planet'),
  xr: () => ({ floorMeshes: [size.floor, orreryFloor], start: { position: Vector3.Zero(), lookAt: new Vector3(0, 1.4, 5) } }),
  clip: { minZ: 0.02, maxZ: 2000 },
  onEnter: () => {
    // The headset knows your height a few frames in.
    setTimeout(() => inXr() && go(mode, mode === 'hold' ? hold.id : mode === 'size' ? sizeAt : undefined, hold.light), 350);
  },
  onExit: () => aimFlat(),
  stats: () => ({ mode, world: hold.id }),
});

// ---------- Every frame ----------

let time = 0, tick = 0;
scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  time += dt;
  const eye = scene.activeCamera.globalPosition;
  if (mode === 'orrery') orrery.update(dt, eye);
  if (mode === 'hold') hold.update(dt, time);
  if (mode === 'size') size.update(dt, eye);
  if (mode === 'distance') distance.update(dt, eye, !inXr() && innerHeight > innerWidth);
  worlds.all.sun?.mat.setFloat('time', time);
  worlds.all.sun?.glow.material.setFloat('time', time);
  walk(dt);
  if ((tick = (tick + 1) % 12) === 0) {
    const lines = mode === 'orrery' ? [fromJulian(orrery.jd).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', ...(orrery.live ? {} : { timeZone: 'UTC' }) }), orrery.speed()] : mode === 'distance' ? distance.readout() : null;
    readout.set(lines, inXr());
    readout.plate.position.set(0, mode === 'orrery' ? 0.72 : 0.95, mode === 'orrery' ? 0.85 : 0.75);
  }
});

// ---------- Picking ----------

let downAt = null;
scene.onPointerObservable.add((info) => {
  const xr = info.event?.pointerType === 'xr';
  if (info.type === PointerEventTypes.POINTERDOWN) downAt = info.pickInfo?.pickedMesh;
  if (xr ? info.type !== PointerEventTypes.POINTERDOWN : info.type !== PointerEventTypes.POINTERTAP) return;
  const mesh = xr ? downAt : scene.pick(scene.pointerX, scene.pointerY)?.pickedMesh;
  const id = mesh?.metadata?.world;
  if (!id || moving) return;
  if (mode === 'size') {
    if (id !== sizeAt || !stage.isOpen) {
      page = 'mode';
      sizeAt = id;
      tour = -1;
      if (inXr()) stage.show();
      else sizeTo(id);
    }
    return;
  }
  if (mode === 'distance' || (mode === 'hold' && id === hold.id)) return;
  visit('hold', id);
});

// ---------- Walking on a flat screen ----------

const keys = new Set();
let drag = null, glide = null;
const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
addEventListener('keydown', (e) => {
  if (KEY[e.code] && scene.activeCamera === walker && !e.metaKey && !e.ctrlKey) keys.add(KEY[e.code]);
});
addEventListener('keyup', (e) => keys.delete(KEY[e.code]));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', (e) => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointerup', () => (drag = null));
addEventListener('pointercancel', () => (drag = null));
addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId || scene.activeCamera !== walker) return;
  glide = null;
  walker.rotation.y -= (e.clientX - drag.x) * 0.003;
  walker.rotation.x = Math.max(-1.3, Math.min(1.3, walker.rotation.x - (e.clientY - drag.y) * 0.003));
  drag.x = e.clientX;
  drag.y = e.clientY;
});
canvas.addEventListener('wheel', (e) => {
  if (scene.activeCamera !== walker || mode !== 'size') return;
  glide = null;
  step(new Vector3(Math.sin(walker.rotation.y), 0, Math.cos(walker.rotation.y)).scale(-Math.sign(e.deltaY) * 0.25));
}, { passive: true });

function step(d) {
  const p = walker.position;
  p.x = Math.max(0.6, Math.min(END + 1, p.x + d.x));
  p.z = Math.max(-16, Math.min(0.6, p.z + d.z));
}
function anglesTo(from, at) {
  const d = at.subtract(from);
  return { yaw: Math.atan2(d.x, d.z), pitch: -Math.atan2(d.y, Math.hypot(d.x, d.z)) };
}
function look(at) {
  glide = null;
  const a = anglesTo(walker.position, at);
  walker.rotation.set(a.pitch, a.yaw, 0);
}
function glideTo(pos, at) {
  const a = anglesTo(pos, at);
  // The first time, or from another place, through the fade, it's already there.
  if (fade.classList.contains('on') || mode !== 'size') {
    walker.position.copyFrom(pos);
    walker.rotation.set(a.pitch, a.yaw, 0);
    glide = null;
    return;
  }
  glide = { t: 0, p0: walker.position.clone(), p1: pos.clone(), r0: walker.rotation.clone(), r1: new Vector3(a.pitch, a.yaw, 0) };
}
function walk(dt) {
  if (scene.activeCamera !== walker) return;
  if (glide) {
    glide.t = Math.min(1, glide.t + dt / 1.1);
    const e = glide.t * glide.t * (3 - 2 * glide.t);
    Vector3.LerpToRef(glide.p0, glide.p1, e, walker.position);
    Vector3.LerpToRef(glide.r0, glide.r1, e, walker.rotation);
    if (glide.t >= 1) glide = null;
  }
  if (mode !== 'size' || !keys.size) return;
  glide = null;
  const f = new Vector3(Math.sin(walker.rotation.y), 0, Math.cos(walker.rotation.y));
  const r = new Vector3(f.z, 0, -f.x);
  const v = f.scale(keys.has('f') - keys.has('b')).add(r.scale(keys.has('r') - keys.has('l')));
  step(v.scale(dt * 2.2));
}

// ---------- Start ----------

let wasTall = innerHeight > innerWidth;
addEventListener('resize', () => {
  const tall = innerHeight > innerWidth;
  if (tall !== wasTall && mode && !inXr()) aimFlat();
  wasTall = tall;
});

async function load() {
  await go('orrery');
  page = 'welcome';
  await worlds.ready();
}
engine.runRenderLoop(() => scene.activeCamera && scene.render());
stage.start(load()).then(() => {
  if (stage.rig) enableGrab(scene, stage.rig, hold, () => mode === 'hold');
});

if (import.meta.env.DEV) {
  window.__sol = { go: visit, tour: tourTo, page: goPage, scene, engine, stage, worlds, hold, orrery, distance, size, orbit, walker, distanceTo, sizeTo, get mode() { return mode; } };
}

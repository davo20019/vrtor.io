// VRtor Galápagos (/gal): snorkel among the lava arches of Los Túneles on Isabela, with whitetip sharks resting in a
// cave, turtles grazing, a sea lion that comes to play, rays and penguins; then dive to the ledge at Darwin's Pillars
// at 18 m while hammerheads school in the blue and a whale shark passes. One tour runs through both places.
// Flat screens: a camera you turn about what you're looking at, or swim with the keys, and an HTML card. Headset: you
// float face down at the surface or hold the ledge at depth; the left stick swims, the tour moves you.
import { ArcRotateCamera, Color4, Engine, Scene, Vector3 } from '@babylonjs/core';
import { beside, createCard, createFlatWalk, createMenuControls, createPresence, createXr, mountPresenceControls, orbitPose, presenceCard, continueInVr, WALK_HINT, xrPose, xrSupported } from '@vrtor/xr-shell';
import { loadPack } from './pack.js';
import { buildTuneles, SNORKEL_EYE } from './tuneles.js';
import { buildDarwin } from './darwin.js';
import { STOPS, WELCOME } from './stops.js';
import { createSound } from './sound.js';
import './style.css';

const $ = (sel) => document.querySelector(sel);
const BASE = import.meta.env.BASE_URL;
const canvas = $('#scene');
const ui = {
  loading: $('.loading'),
  pct: $('.loading-pct'),
  card: $('.card'),
  kicker: $('.card-kicker'),
  title: $('.card-title'),
  body: $('.card-body'),
  fact: $('.card-fact'),
  actions: $('.card-actions'),
  vr: $('[data-enter-vr]'),
  tour: $('[data-tour]'),
  place: $('[data-place]'),
  head: $('[data-head]'),
  sound: $('[data-sound]'),
  hint: $('.hint'),
};

const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.02, 0.05, 0.06, 1);
scene.skipPointerMovePicking = true;

const camera = new ArcRotateCamera('orbit', 0, 1.4, 6, new Vector3(0, -0.5, 0), scene);
camera.minZ = 0.05;
camera.maxZ = 2600;
camera.wheelDeltaPercentage = 0.01;
camera.pinchDeltaPercentage = 0.004;
camera.panningSensibility = 0;
camera.lowerRadiusLimit = 0.3;
camera.upperRadiusLimit = 120;
camera.attachControl(canvas, true);

const card = createCard(scene, { name: 'tour-card' });
const sound = createSound();
const AREA = { tuneles: 0, darwin: 1 };
let rig = null;
let walk = null;
let presence = null;
let animalPack = null;
/** The places, once built. */
const places = { tuneles: null, darwin: null };
const loading = {};
/** 'tuneles' or 'darwin'. */
let here = new URLSearchParams(location.search).get('place') === 'darwin' ? 'darwin' : 'tuneles';
/** -1: welcome; 0..n-1: a stop; n: the end of the tour. */
let index = -1;
let cardOpen = true;
let people = false;

const inXr = () => !!rig?.inXr();
const XR_HOWTO = 'Point and pull the trigger to choose. Left stick: swim. Right stick: forward to jump ahead, left or right to turn. A or X opens and closes this card; B or Y joins other visitors, then turns your mic on and off.';
const up = (h) => new Vector3(0, h, 0);

// ------------------------------------------------------------------ where things are

/** Where a stop puts your eyes and what it turns you to (and, for an animal, what the flat camera follows). */
function spot(name) {
  const t = places.tuneles;
  const d = places.darwin;
  if (['start', 'arch', 'cave', 'turtle', 'sealion', 'rays', 'penguins', 'mangroves', 'above'].includes(name)) {
    if (!t) return null;
    const start = t.start;
    const nearest = [...t.places.arches].sort((a, b) => Math.hypot(a.mid[0] - start.x, a.mid[1] - start.z) - Math.hypot(b.mid[0] - start.x, b.mid[1] - start.z))[0];
    const arch = new Vector3(nearest.mid[0], 0.5, nearest.mid[1]);
    switch (name) {
      case 'start':
        return { eye: start.clone(), look: arch.add(up(-1.65)) };
      case 'arch': {
        // In the channel a few metres from the arch, looking at the slab: whichever side is open water.
        const dir = new Vector3(nearest.dir[0], 0, nearest.dir[1]);
        const side = new Vector3(dir.z, 0, -dir.x);
        const eye = [side, side.scale(-1), dir, dir.scale(-1)].map((v) => arch.add(v.scale(5))).find((p) => t.bedAt(p.x, p.z) !== null) ?? start.clone();
        // Head up: the arch stands above the water.
        eye.y = 0.25;
        return { eye, look: arch.add(up(0.2)) };
      }
      case 'cave': {
        const c = t.places.cave;
        // Over the water at the mouth, looking down and in under the lava.
        const at = (t, y) => new Vector3(c.x + c.out[0] * t, y, c.z + c.out[1] * t);
        return { eye: at(c.mouth + 2.6, SNORKEL_EYE), look: at(c.mouth - 1.2, c.floor + 0.2) };
      }
      case 'turtle': {
        const g = t.life.grazers[0].node.position;
        const eye = new Vector3(g.x + 1.3, SNORKEL_EYE, g.z + 1.3);
        if (t.bedAt(eye.x, eye.z) === null) eye.set(g.x, SNORKEL_EYE, g.z);
        return { eye, look: g.clone() };
      }
      case 'sealion':
      case 'rays':
      case 'penguins': {
        // The sea lion comes to you: stay put and look out over the channel. Rays and penguins pass: follow them.
        if (name === 'sealion') return { eye: start.clone(), look: start.add(arch.subtract(start).normalize().scale(3)).add(up(-0.6)) };
        const who = t.animals.all.find((x) => x.node?.name === (name === 'rays' ? 'eagleray-0' : 'penguin-0'));
        return { eye: start.clone(), look: who.node.position.clone(), follow: who.node, near: name === 'rays' ? 3.5 : 2.2 };
      }
      case 'mangroves': {
        // Face down at the edge of the nearest islet, the seahorse on a root a little below and in front.
        const s = t.life.seahorse?.node.position;
        const p = t.plants.perch;
        if (!s || !p) return { eye: start.clone(), look: arch.add(up(-1.65)) };
        const eye = new Vector3(s.x + p.dir.x * 0.68, SNORKEL_EYE, s.z + p.dir.z * 0.68);
        return { eye, look: s.add(up(-0.02)) };
      }
      case 'above':
        return { eye: new Vector3(start.x, 0.3, start.z), look: arch.add(up(1)) };
    }
  }
  if (!d) return null;
  const ledge = d.eye;
  const along = new Vector3(d.seaward.z, 0, -d.seaward.x);
  switch (name) {
    case 'surface': {
      const e = d.places.entry;
      // Bobbing at the surface out from where the boats drop divers, the pillars and the third stack in view as in the
      // photographs.
      const away = new Vector3(e.x, 0, e.z).normalize().scale(90);
      return { eye: new Vector3(away.x, 0.35, away.z), look: new Vector3(-6, 11, 0) };
    }
    case 'ledge':
      return { eye: ledge.clone(), look: ledge.add(d.seaward.scale(12)).add(up(1)) };
    case 'hammerheads':
      return { eye: ledge.clone(), look: ledge.add(d.seaward.scale(16)).add(up(0.5)) };
    case 'whaleshark':
      return { eye: ledge.clone(), look: ledge.add(along.scale(-14)).add(d.seaward.scale(5)).add(up(1.5)), follow: d.life.whale.node, whale: true, near: 14 };
  }
  return null;
}

function ensurePlace(name) {
  if (places[name]) return Promise.resolve(places[name]);
  loading[name] ??= (name === 'darwin' ? buildDarwin : buildTuneles)(scene, animalPack, {
    onProgress: (p) => (ui.pct.textContent = `${Math.round(p * 100)}%`),
  }).then((p) => {
    places[name] = p;
    p.show(here === name);
    if (here === name) rig?.xr.teleportation?.addFloorMesh(p.swim);
    return p;
  });
  return loading[name];
}

function setPlace(name) {
  const tp = rig?.xr.teleportation;
  if (places[here] && here !== name) tp?.removeFloorMesh(places[here].swim);
  here = name;
  places.tuneles?.show(name === 'tuneles');
  places.darwin?.show(name === 'darwin');
  if (places[name] && tp && !tp.floorMeshes?.includes?.(places[name].swim)) tp.addFloorMesh(places[name].swim);
  ui.place.textContent = name === 'tuneles' ? 'Dive Darwin' : 'Snorkel Los Túneles';
  ui.head.hidden = name !== 'tuneles';
}

/** Moves you to a spot: the headset fades and moves you, a flat screen's camera glides there (or cuts, between places). */
async function travel(to, name) {
  await ensurePlace(to);
  const s = spot(name);
  if (!s) return;
  if (s.whale) places.darwin.life.whaleNow();
  if (inXr()) {
    await rig.moveTo(s.eye.clone(), s.look, () => to !== here && setPlace(to), { eyeHeight: 0 });
    return;
  }
  walk?.leave();
  if (to !== here) {
    setPlace(to);
    jumpCamera(s);
  } else flyTo(s);
}

// ------------------------------------------------------------------ the flat-screen camera

let flight = null;
function cameraFor(s) {
  const off = s.eye.subtract(s.look);
  // On a flat screen, an animal being followed is seen from a few metres, not from where the headset would stand.
  const r = s.follow ? Math.min(off.length(), s.near ?? 4) : Math.max(off.length(), 0.5);
  return { target: s.look.clone(), radius: r, alpha: Math.atan2(off.z, off.x), beta: Math.acos(Math.max(-1, Math.min(1, off.y / r))), follow: s.follow ?? null };
}
function jumpCamera(s) {
  const c = cameraFor(s);
  camera.target.copyFrom(c.target);
  camera.alpha = c.alpha;
  camera.beta = c.beta;
  camera.radius = c.radius;
  flight = c.follow ? { ...c, settled: true } : null;
}
function flyTo(s) {
  flight = cameraFor(s);
}
// Your own drag or scroll ends a glide, but not following an animal.
canvas.addEventListener('pointerdown', () => flight && !flight.follow && (flight = null));
canvas.addEventListener('wheel', () => flight && !flight.follow && (flight = null), { passive: true });
scene.onBeforeRenderObservable.add(() => {
  if (!flight || inXr()) return;
  const k = Math.min(1, engine.getDeltaTime() / 400);
  if (flight.follow) flight.target.copyFrom(flight.follow.getAbsolutePosition());
  Vector3.LerpToRef(camera.target, flight.target, k, camera.target);
  if (flight.settled) return;
  let da = flight.alpha - camera.alpha;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  camera.alpha += da * k;
  camera.beta += (flight.beta - camera.beta) * k;
  camera.radius += (flight.radius - camera.radius) * k;
  if (Math.abs(da) < 0.002 && Math.abs(flight.beta - camera.beta) < 0.002 &&
      Math.abs(flight.radius - camera.radius) < 0.01 && (flight.follow || Vector3.DistanceSquared(camera.target, flight.target) < 0.0001)) {
    if (flight.follow) flight.settled = true;
    else flight = null;
  }
});

// ------------------------------------------------------------------ the card

function content(i) {
  const n = STOPS.length;
  if (people && presence) {
    return presenceCard(presence, (label, onClick, primary = false) => ({ label, onClick, primary }), () => {
      people = false;
      render();
    });
  }
  if (i < 0) {
    const actions = rig && !inXr()
      ? [{ label: 'Tour here', onClick: () => go(0) }, { label: 'Enter VR', primary: true, onClick: enterVr }]
      : [{ label: 'Look around', onClick: close }, { label: 'Start the tour', primary: true, onClick: () => go(0) }, ...peopleAction()];
    return { ...WELCOME, fact: inXr() ? XR_HOWTO : WELCOME.fact, actions };
  }
  if (i >= n) {
    return {
      kicker: 'Tour complete',
      title: 'Two of the Galápagos\' best',
      body: 'Stay as long as you like. Swim about, go back to the lava, or wait on the ledge for the whale shark to come round again.',
      fact: WELCOME.fact,
      actions: [
        { label: 'Start over', onClick: () => go(0) },
        { label: here === 'tuneles' ? 'Dive Darwin' : 'Snorkel Los Túneles', onClick: switchPlace },
        { label: 'Close', primary: true, onClick: close },
      ],
    };
  }
  const stop = STOPS[i];
  const actions = [];
  if (i > 0) actions.push({ label: 'Back', onClick: () => go(i - 1) });
  if (inXr()) actions.push({ label: 'Close', onClick: close });
  actions.push({ label: i === n - 1 ? 'Finish' : 'Next', primary: true, onClick: () => go(i + 1) });
  return { kicker: stop.kicker, title: stop.title, body: stop.body, fact: stop.fact, actions };
}

function tools() {
  if (people) return [];
  const list = [{ label: sound.on ? 'Sound on' : 'Sound off', onClick: toggleSound }];
  if (here === 'tuneles') list.push({ label: 'Lift your head', onClick: liftHead });
  list.push({ label: here === 'tuneles' ? 'Dive Darwin' : 'Snorkel Túneles', onClick: switchPlace });
  return list;
}

function peopleAction() {
  if (!inXr() || !presence || presence.state.status !== 'online') return [];
  const s = presence.state;
  const open = () => {
    people = true;
    render();
  };
  if (!s.joined) return [{ label: s.online > 1 ? `Join ${s.online - 1} here` : 'Join others', onClick: () => { presence.join(); open(); } }];
  return [{ label: `People · ${s.here}`, onClick: open }];
}

async function go(i) {
  sound.start();
  index = i;
  cardOpen = true;
  people = false;
  render();
  const stop = STOPS[i];
  if (stop) {
    await travel(stop.place, stop.spot);
    if (index === i) render();
  }
}

function close() {
  cardOpen = false;
  people = false;
  render();
}

async function switchPlace() {
  sound.start();
  const to = here === 'tuneles' ? 'darwin' : 'tuneles';
  ui.place.disabled = true;
  try {
    index = STOPS.findIndex((s) => s.place === to && (s.spot === 'start' || s.spot === 'ledge'));
    await travel(to, to === 'tuneles' ? 'start' : 'ledge');
  } finally {
    ui.place.disabled = false;
  }
  cardOpen = true;
  render();
}

function liftHead() {
  if (here !== 'tuneles') return;
  sound.start();
  const head = inXr() ? rig.headPosition() : scene.activeCamera.globalPosition;
  travel('tuneles', head.y > 0 ? 'start' : 'above');
}

function toggleSound() {
  sound.start();
  const on = sound.toggle();
  ui.sound.setAttribute('aria-pressed', String(on));
  ui.sound.textContent = on ? 'Sound on' : 'Sound off';
  if (inXr() && cardOpen) render();
}

function render() {
  const data = content(index);
  if (inXr()) {
    ui.card.hidden = true;
    if (!cardOpen) return card.hide();
    card.setContent({ ...data, tools: tools() });
    card.place(rig.headPosition(), beside(rig.headForward()), null);
    return;
  }
  card.hide();
  ui.card.hidden = !cardOpen;
  if (!cardOpen) return;
  ui.kicker.textContent = data.kicker;
  ui.title.textContent = data.title;
  ui.body.textContent = data.body;
  ui.fact.textContent = data.fact ?? '';
  ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((a) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.label;
    b.className = a.primary ? 'btn btn-primary' : 'btn';
    b.addEventListener('click', a.onClick);
    return b;
  }));
}

const swimFloors = () => [places[here]?.swim].filter(Boolean);

function poseNow() {
  if (!places[here]) return null;
  return inXr() ? xrPose(rig, AREA[here]) : walk?.pose() ?? orbitPose(camera, swimFloors(), { area: AREA[here] });
}

// ------------------------------------------------------------------ each frame

scene.onBeforeRenderObservable.add(() => {
  const p = places[here];
  if (!p) return;
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);
  const eye = scene.activeCamera.globalPosition;
  p.update(dt, eye);
  sound.set(here, eye.y < 0);
  sound.tick(dt);
});

// ------------------------------------------------------------------ start

async function start() {
  animalPack = await loadPack(`${BASE}models/animals.bin`, (p) => (ui.pct.textContent = `${Math.round(p * 30)}%`));
  await ensurePlace(here);
  setPlace(here);
  const first = spot(here === 'darwin' ? 'ledge' : 'start');
  jumpCamera(first);

  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'gal',
    getPose: poseNow,
    onChange: (state) => {
      refreshBar(state);
      if (inXr() && cardOpen && (people || index < 0)) card.setContent({ ...content(index), tools: tools() });
    },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls'));
  refreshBar(presence.state);

  // Where you stand: the swim floor sits 1.6 m under your eyes.
  const stand = new Vector3(first.eye.x, first.eye.y - 1.6, first.eye.z);
  try {
    if (await xrSupported()) {
      rig = await createXr(scene, { floorMeshes: swimFloors(), start: { position: stand, lookAt: first.look }, walk: { speed: 0.8 } });
    }
  } catch (err) {
    console.warn('[gal] VR unavailable', err);
  }
  if (rig) {
    rig.camera.minZ = 0.04;
    rig.camera.maxZ = 2600;
    ui.vr.hidden = false;
    document.body.classList.add('xr-ready');
    // In the headset the card is its own compositor layer: text sampled once, at display resolution.
    for (const panel of card.panels) rig.mirrorPanel(panel, { interactive: true });
    let framesSinceEnter = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered);
      framesSinceEnter = entered ? 0 : -1;
      if (!entered) render();
    });
    // The head pose is real a few frames in: put your eyes where this place wants them, whatever your height, then
    // the card.
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (framesSinceEnter < 0 || ++framesSinceEnter < 6) return;
      framesSinceEnter = -1;
      const s = spot(index >= 0 && STOPS[index] && STOPS[index].place === here ? STOPS[index].spot : here === 'darwin' ? 'ledge' : 'start');
      rig.moveTo(s.eye.clone(), s.look, null, { eyeHeight: 0 }).then(() => {
        cardOpen = true;
        render();
      });
    });
    presence.attachXr(rig.xr);
    // A, X or the menu button: the card in front of you, or away when it's already there.
    createMenuControls(scene, rig, card, {
      open: () => {
        cardOpen = true;
        render();
      },
      close,
    });
  }

  walk = createFlatWalk(scene, { orbit: camera, floors: swimFloors, start: { position: stand, lookAt: first.look }, inXr, eye: 1.6, speed: 1.0 });
  if (walk) ui.hint.textContent += ` · ${WALK_HINT}`;
  continueInVr(rig, ui.vr);
  ui.loading.hidden = true;
  ui.hint.hidden = false;
  for (const b of [ui.tour, ui.place, ui.head, ui.sound]) b.disabled = false;
  render();
  // The other place, in the background, so going there is quick.
  ensurePlace(here === 'tuneles' ? 'darwin' : 'tuneles').catch((err) => console.warn('[gal] second place', err));
}

async function enterVr() {
  if (!rig || inXr()) return;
  sound.start();
  ui.vr.disabled = true;
  try {
    walk?.leave();
    await rig.enter();
  } catch (err) {
    console.error('[gal] could not enter VR', err);
  } finally {
    ui.vr.disabled = false;
  }
}

ui.vr.addEventListener('click', enterVr);
$('.card-close').addEventListener('click', close);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && cardOpen && !inXr()) close();
});
ui.tour.addEventListener('click', () => go(index >= 0 && index < STOPS.length ? index : 0));
ui.place.addEventListener('click', switchPlace);
ui.head.addEventListener('click', liftHead);
ui.sound.addEventListener('click', toggleSound);

engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());

start().catch((err) => {
  console.error('[gal]', err);
  ui.pct.textContent = 'Could not load the sea. Reload to try again.';
});

// For automated checks in a browser.
window.__gal = {
  scene,
  camera,
  card,
  places,
  spot,
  go,
  travel,
  content: (i) => content(i),
  get here() { return here; },
  get ready() { return !!places[here] && ui.loading.hidden; },
};

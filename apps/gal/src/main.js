// VRtor Galápagos (/gal): snorkel among the lava arches of Los Túneles on Isabela, with whitetip sharks resting in a
// cave, turtles grazing, a sea lion that comes to play, rays and penguins; then dive to the ledge at Darwin's Pillars
// at 18 m while hammerheads school in the blue and a whale shark passes. One tour runs through both places.
// Flat screens: a camera you turn about what you're looking at, or swim with the keys, and an HTML card. Headset: you
// float face down at the surface or hold the ledge at depth; the left stick swims, the tour moves you.
import { ArcRotateCamera, Color4, Engine, Scene, Vector3 } from '@babylonjs/core';
import { beside, createCard, createFlatWalk, createMenuControls, createPresence, createXr, mountPresenceControls, orbitPose, presenceCard, continueInVr, WALK_HINT, xrPose, xrSupported } from '@vrtor/xr-shell';
import { loadAnimals } from './animals.js';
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
const XR_QUALITY = {
  tuneles: { key: 'gal.tuneles', start: 1, floor: .85, ceiling: 1 },
  darwin: { key: 'gal.darwin', start: .8, floor: .72, ceiling: .85 },
};
let rig = null;
let walk = null;
let presence = null;
const animalModels = loadAnimals(scene, `${BASE}models/`, p => {
  ui.pct.textContent = `${Math.round(p * 30)}%`;
});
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

/** Where a stop puts your eyes and what it turns you to. */
function spot(name) {
  // Keep the full pass in view on a phone. WebXR supplies its own projection.
  const portrait = !inXr() && innerWidth < innerHeight;
  const t = places.tuneles;
  const d = places.darwin;
  if (['start', 'arch', 'cave', 'turtle', 'sealion', 'rays', 'penguins', 'mangroves', 'above', 'birds'].includes(name)) {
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
        // A headset keeps its own pitch. Start beside the grazing turtle
        // so looking straight ahead shows the head and both foreflippers.
        if (inXr()) {
          const side = g.add(new Vector3(-2, .63, .1));
          const floor = t.bedAt(side.x, side.z);
          if (floor !== null && side.y > floor + .5) {
            return { eye: side, look: g.add(new Vector3(0, 0, .45)) };
          }
        }
        const eye = new Vector3(g.x + 1.3, SNORKEL_EYE, g.z + 1.3);
        if (t.bedAt(eye.x, eye.z) === null) eye.set(g.x, SNORKEL_EYE, g.z);
        // Frame the whole stroke above the phone's tour sheet.
        const look = g.clone();
        if (portrait) {
          look.x += .42;
          look.z += .42;
        }
        return { eye, look };
      }
      case 'sealion':
        return { eye: new Vector3(21, SNORKEL_EYE, portrait ? -21.6 : -23),
          look: new Vector3(portrait ? 20.54 : 20.8, -0.91, -25.5) };
      case 'rays':
        return { eye: new Vector3(21, SNORKEL_EYE, -22), look: new Vector3(portrait ? 19.55 : 20.9, -1.5, -25.8), wide: true };
      case 'penguins':
        return { eye: new Vector3(20, SNORKEL_EYE, portrait ? -28.4 : -27),
          look: new Vector3(inXr() ? 19.77 : 20.12, -0.64, -25.3) };
      case 'mangroves': {
        // Face down at the edge of the nearest islet, the seahorse on a root a little below and in front.
        const s = t.life.seahorse?.node.position;
        const p = t.plants.perch;
        if (!s || !p) return { eye: start.clone(), look: arch.add(up(-1.65)) };
        // Line up with the side of the animal, clear of the root.
        const gap = inXr() ? .51 : .32;
        const eye = new Vector3(s.x+p.dir.x*gap, s.y+.084, s.z+p.dir.z*gap);
        return { eye, look: s.add(up(-0.012)) };
      }
      case 'above':
        return { eye: new Vector3(start.x, 0.3, start.z), look: arch.add(up(1)) };
      case 'birds': {
        // Keep the wingtips inside a narrow phone and the feet above the sheet.
        const aspect = engine.getRenderWidth()/engine.getRenderHeight();
        const distance = inXr() ? 2.45 : Math.max(2.45, 1.76/aspect);
        const centre = new Vector3(31.88, 2.07, -21.8);
        const lift = aspect < 1 && window.innerHeight < 760 ? .19 : .145;
        // Leave the left side of the headset view for the reading panel.
        const aim = centre.add(inXr() ? new Vector3(0, 0, .46) : up(-lift*distance));
        return { eye: centre.add(new Vector3(-distance, .32*distance, 0)), look: aim };
      }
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
      return { eye: ledge.clone(), look: ledge.add(d.seaward.scale(3.2)).add(up(-0.43)) };
    case 'hammerheads':
      return { eye: ledge.clone(), look: ledge.add(d.seaward.scale(16)).add(along.scale(inXr() ? -.8 : 2.2)).add(up(1.6)), wide: true };
    case 'whaleshark':
      return { eye: ledge.clone(), look: ledge.add(along.scale(portrait ? -.62 : -3.8)).add(d.seaward.scale(8)).add(up(1.5)), wide: true, whale: true };
  }
  return null;
}

async function ensurePlace(name) {
  const animalPack = await animalModels;
  if (places[name]) return places[name];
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

// Move between stations under a fade. Flying the orbit camera through solid
// lava and across the waterline used to flash between sky and underwater.
let trip = 0;
// A stop selected while tracking settles must not uncover the old pose.
// Also keep two rapid tour selections from animating the fade at once.
let xrTransition = null;
async function travel(to, name) {
  const id = ++trip;
  const place = await ensurePlace(to);
  if (inXr() && xrTransition) await xrTransition;
  if (id !== trip) return;
  const s = spot(name);
  if (!s) return;
  const arrive = () => {
    if (to !== here) setPlace(to);
    place.life.cue?.(name);
    if (s.whale) place.life.whaleNow();
    place.update(0, s.eye);
  };
  if (inXr()) {
    $('.veil').classList.remove('on');
    const move = rig.moveTo(s.eye.clone(), s.look, arrive, { eyeHeight: 0 });
    xrTransition = move.catch(() => {});
    await move;
    return;
  }
  walk?.leave();
  const veil = $('.veil');
  veil.classList.add('on');
  await Promise.allSettled(veil.getAnimations().map(animation => animation.finished));
  if (id !== trip) return;
  try {
    arrive();
    jumpCamera(s);
  } finally {
    veil.classList.remove('on');
  }
}

const orbitFov = camera.fov;
let widePass = false;
function framePass() {
  // Widen the vertical angle only enough to fit a 34 degree horizontal arc.
  const aspect = engine.getRenderWidth()/Math.max(1,engine.getRenderHeight());
  camera.fov = widePass ? Math.min(1.28,Math.max(orbitFov,2*Math.atan(.31/aspect))) : orbitFov;
}

function jumpCamera(s) {
  widePass = !!s.wide;
  framePass();
  const off = s.eye.subtract(s.look);
  camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
  camera.target.copyFrom(s.look);
  camera.radius = Math.max(off.length(), 0.3);
  camera.alpha = Math.atan2(off.z, off.x);
  camera.beta = Math.acos(Math.max(-1, Math.min(1, off.y / camera.radius)));
}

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
    // Leave the middle clear for the shark passes at the reef edge.
    const reef = ['ledge','hammerheads','whaleshark'].includes(STOPS[index]?.spot);
    card.place(rig.headPosition(), beside(rig.headForward()), null,
      reef ? { drop: .24, scale: .93 } : {});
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

// Keep the orbit camera outside the reef even when a pinch or drag
// swings it behind the ledge. Leave tracked headset poses untouched.
camera.onAfterCheckInputsObservable.add(() => {
  if (here !== 'darwin' || !places.darwin || scene.activeCamera !== camera || inXr()) return;
  const { target, alpha, radius } = camera;
  const dx = Math.cos(alpha) * radius, dz = Math.sin(alpha) * radius;
  for (let i = 0; i < 6; i++) {
    const s = Math.sin(camera.beta);
    const floor = places.darwin.heightAt(target.x + dx*s, target.z + dz*s);
    if (floor === null || target.y + Math.cos(camera.beta)*radius >= floor + .26) break;
    camera.beta = Math.min(camera.beta, Math.acos(Math.min(1, (floor + .31 - target.y)/radius)));
    camera.inertialBetaOffset = 0;
  }
});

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
  await ensurePlace(here);
  setPlace(here);
  const first = spot(here === 'darwin' ? 'ledge' : 'start');
  // Look into the channel for the opening swim. The first numbered
  // stop still faces the arch that it describes.
  if (here === 'tuneles') first.look.set(22.4, -1.51, -25.45);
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
      // Each site learns its own starting scale on this headset.
      rig = await createXr(scene, {
        floorMeshes: swimFloors(),
        start: { position: stand, lookAt: first.look, covered: true },
        walk: { speed: 0.8 },
        maxResolution: 1,
        profile: () => XR_QUALITY[here],
        projection: /OculusBrowser/.test(navigator.userAgent),
        foveation: .5,
      });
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
    let framesSinceEnter = -1, finishEntry;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered);
      framesSinceEnter = entered ? 0 : -1;
      if (entered) {
        xrTransition = new Promise(resolve => { finishEntry = resolve; });
      } else {
        ++trip;
        finishEntry?.();
        xrTransition = null;
        render();
      }
    });
    // The head pose is real a few frames in: put your eyes where this place wants them, whatever your height, then
    // the card.
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (framesSinceEnter < 0 || ++framesSinceEnter < 6) return;
      framesSinceEnter = -1;
      const s = spot(index >= 0 && STOPS[index] && STOPS[index].place === here ? STOPS[index].spot : here === 'darwin' ? 'ledge' : 'start');
      const done = finishEntry;
      rig.moveTo(s.eye.clone(), s.look, null, { eyeHeight: 0 }).then(() => {
        if (!inXr() || finishEntry !== done) return;
        cardOpen = true;
        render();
      }).finally(done);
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
window.addEventListener('resize', () => { engine.resize(); framePass(); });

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
  get rig() { return rig; },
  get ready() { return !!places[here] && ui.loading.hidden; },
};

// VRtor Orca (/orca): float in the sea while a family of orcas swims round you at full size, see the bones moving inside
// one, hear wild orcas call; then walk round the real skeleton of one in a museum hall, put its skin back on, and compare
// it with a dolphin. One tour runs through both places. Pointing at a glowing marker in the hall explains it.
// Flat screens: an orbit camera (following an orca in the sea) and an HTML card. Headset: you float, or walk and teleport
// round the hall; a floating card; the tour moves you.
import { ArcRotateCamera, Engine, Matrix, PointerEventTypes, TransformNode, Vector3 } from '@babylonjs/core';
import { beside, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, orbitPose, presenceCard, continueInVr, xrPose, xrSupported } from '@vrtor/xr-shell';
import { buildWorld, createScene, HALL } from './world.js';
import { loadAnimals } from './animals.js';
import { buildSea } from './sea.js';
import { SEA_STOPS, STOPS, WELCOME } from './stops.js';
import { createSound } from './sound.js';
import './style.css';

const $ = (sel) => document.querySelector(sel);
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
  skin: $('[data-skin]'),
  listen: $('[data-listen]'),
  place: $('[data-place]'),
  veil: $('.veil'),
  hint: $('.hint'),
};

const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
const scene = createScene(engine);
scene.skipPointerMovePicking = false;

const camera = new ArcRotateCamera('orbit', 2.6, 1.5, 8.5, new Vector3(0, 1.4, 0), scene);
camera.minZ = 0.02;
camera.maxZ = 200;
camera.wheelDeltaPercentage = 0.01;
camera.pinchDeltaPercentage = 0.004;
camera.panningSensibility = 0;
camera.lowerBetaLimit = 0.08;
// Never below the floor looking up through it.
camera.upperBetaLimit = 1.62;
camera.lowerRadiusLimit = 0.6;
camera.upperRadiusLimit = 16;
camera.attachControl(canvas, true);

const card = createCard(scene, { name: 'tour-card' });
let rig = null;
let world = null;
let animals = null;
let sea = null;
/** The hall and all that's in it. */
let hall = null;
/** 'sea' or 'hall'. */
let place = 'sea';
/** The whole tour: the stops in the sea, then those in the hall. */
let tour = [];
/** Where the headset puts you on entering. */
const start_ = { position: new Vector3(0, 0, 0), lookAt: new Vector3(0, 1.4, 5) };
/** -1: welcome; 0..n-1: a stop; n: the end of the tour. */
let index = -1;
let cardOpen = true;
/** The headset card is showing the visitors page. */
let people = false;
let presence = null;

const inXr = () => !!rig?.inXr();
const XR_HOWTO = 'Point and pull the trigger to choose. Left stick: move about. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card; B or Y joins other visitors, then turns your mic on and off.';

// The recording: U.S. National Park Service, Glacier Bay (public domain). In the sea it comes from the big male.
const sound = createSound(`${import.meta.env.BASE_URL}audio/glacier-bay-orcas.mp3`, refreshButtons);
const listening = () => sound.playing;
const toggleListen = () => (listening() ? sound.stop() : sound.play());

/** The skin goes bones, see-through, solid, then back to bones. */
const NEXT_SKIN = { bones: 'see-through', 'see-through': 'solid', solid: 'bones' };
const skinLabel = () => (place === 'sea' ? (sea.inside ? 'Put the skin back' : 'See inside') : SKIN_LABEL[NEXT_SKIN[animals.skinMode]]);
const placeLabel = () => (place === 'sea' ? 'See a real skeleton' : 'Swim with orcas');
const SKIN_LABEL = { 'see-through': 'Put the skin back', solid: 'Make it solid', bones: 'Bones only' };
function nextSkin() {
  if (!animals) return;
  if (place === 'sea') {
    sea.inside = !sea.inside;
    if (inXr()) sea.face(rig.headForward());
    sea.focus(sea.inside ? 'male' : tour[index]?.who ?? 'male');
    refreshButtons();
    if (cardOpen) render();
    return;
  }
  animals.setSkin(NEXT_SKIN[animals.skinMode], () => world.refreshShadows());
  refreshButtons();
  if (cardOpen) render();
}

function refreshButtons() {
  if (animals) {
    ui.skin.textContent = skinLabel();
    ui.place.textContent = placeLabel();
  }
  ui.listen.textContent = listening() ? 'Stop the calls' : 'Hear orcas call';
  ui.listen.setAttribute('aria-pressed', String(listening()));
  if (inXr() && cardOpen) render();
}

function content(i) {
  const n = tour.length;
  if (people && presence) {
    return presenceCard(presence, (label, onClick, primary = false) => ({ label, onClick, primary }), () => {
      people = false;
      render();
    });
  }
  if (i < 0) {
    const actions = rig && !inXr()
      ? [
          { label: 'Tour here', onClick: () => go(0, true) },
          { label: 'Enter VR', primary: true, onClick: enterVr },
        ]
      : [
          { label: 'Explore', onClick: close },
          { label: 'Start the tour', primary: true, onClick: () => go(0, true) },
          ...peopleAction(),
        ];
    return { ...WELCOME, fact: inXr() ? XR_HOWTO : WELCOME.fact, actions };
  }
  if (i >= n) {
    return {
      kicker: 'Tour complete',
      title: 'A land animal, remade for the sea',
      body: 'Nose on top, a hand in each flipper, a neck pressed flat, a chest that folds and a backbone that drives the tail up and down: the orca still carries the plan of a land mammal, reshaped for the water. Walk around it again, switch its skin on and off, or point at any glowing marker.',
      fact: 'The skeleton is in the Cetacean Gallery of the University of Pisa’s Natural History Museum, in Calci, Italy.',
      actions: [
        { label: 'Start over', onClick: () => go(0, true) },
        { label: 'Back to the sea', primary: true, onClick: () => visit('sea') },
      ],
    };
  }
  const stop = tour[i];
  const actions = [];
  if (i > 0) actions.push({ label: 'Back', onClick: () => go(i - 1, true) });
  // Flat screens close with the card's ×; the headset card has no corner button.
  if (inXr()) actions.push({ label: 'Close', onClick: close });
  if (stop.action === 'skin') actions.push({ label: skinLabel(), onClick: nextSkin });
  if (stop.action === 'listen') actions.push({ label: listening() ? 'Stop' : 'Listen', primary: !listening(), onClick: toggleListen });
  actions.push({ label: i === n - 1 ? 'Finish' : tour[i + 1].place !== stop.place ? 'See a real skeleton' : 'Next', primary: stop.action !== 'listen' || listening(), onClick: () => go(i + 1, true) });
  return { kicker: `Orca · ${i + 1} of ${n}`, title: stop.title, body: stop.body, fact: stop.fact, actions };
}

// In the headset the bar isn't visible: its buttons are a strip under the card.
function tools() {
  if (people) return [];
  // A stop that has the skin or the calls as its own button doesn't repeat it.
  const action = tour[index]?.action;
  const list = [];
  if (action !== 'skin') list.push({ label: skinLabel(), onClick: nextSkin });
  if (action !== 'listen') list.push({ label: listening() ? 'Stop the calls' : 'Hear orcas call', onClick: toggleListen });
  list.push({ label: placeLabel(), onClick: () => visit(place === 'sea' ? 'hall' : 'sea') });
  return list;
}

// In the headset the bar isn't visible, so visitors are a page of the card.
function peopleAction() {
  if (!inXr() || !presence || presence.state.status !== 'online') return [];
  const s = presence.state;
  const open = () => {
    people = true;
    render();
  };
  if (!s.joined) {
    const label = s.online > 1 ? `Join ${s.online - 1} here` : 'Join others';
    return [{ label, onClick: () => { presence.join(); open(); } }];
  }
  return [{ label: `People · ${s.here}`, onClick: open }];
}

function poseNow() {
  if (!animals) return null;
  const area = place === 'sea' ? 1 : 0;
  return inXr() ? xrPose(rig, area) : orbitPose(camera, floors(), { area });
}

const floors = () => (place === 'sea' ? [sea.floor] : world.floors);

/** Swaps the sea for the hall, or back. Call it while the picture is hidden. */
function setPlace(to) {
  const teleport = rig?.xr.teleportation;
  for (const f of floors()) teleport?.removeFloorMesh(f);
  place = to;
  for (const f of floors()) teleport?.addFloorMesh(f);
  sea.show(to === 'sea');
  hall.setEnabled(to === 'hall');
  const first = animals.stops[0];
  if (to === 'hall') {
    world.refreshShadows();
    start_.position.set(first.eye.x, 0, first.eye.z);
    start_.lookAt = first.look;
  } else {
    start_.position.set(0, 0, 0);
    facePod(new Vector3(0, 0, 1));
  }
  camera.lowerRadiusLimit = to === 'sea' ? 2.6 : 0.6;
  camera.upperBetaLimit = to === 'sea' ? 2.0 : 1.62;
  refreshButtons();
}

/** Puts the male before you, about to pass, so that he's what you see. `ahead`: the way you face. */
function facePod(ahead) {
  sea.face(ahead, true);
  sea.bring('male');
  start_.lookAt = new Vector3(ahead.x * 6, 1.4, ahead.z * 6);
}

/** Changes place behind a dip to dark, and puts you in it; `stop`: where (or where a visit starts). */
async function travel(to, stop = null) {
  const eye = to === 'hall' ? (stop ?? animals.stops[0]) : null;
  if (inXr()) {
    const at = eye ? new Vector3(eye.eye.x, 0, eye.eye.z) : new Vector3(0, 0, 0);
    const look = new Vector3();
    if (eye) look.copyFrom(eye.look);
    else look.set(0, 1.4, 6);
    await rig.moveTo(at, look, () => setPlace(to));
    return;
  }
  ui.veil.classList.add('on');
  await new Promise((r) => setTimeout(r, 380));
  setPlace(to);
  flight = null;
  if (eye) aim(eye);
  else aimSea();
  ui.veil.classList.remove('on');
}

/** Goes to a place, off the tour. */
async function visit(to) {
  index = -1;
  people = false;
  animals.select(null);
  sea.sonar = false;
  sea.focus('male');
  if (place !== to) await travel(to);
  cardOpen = true;
  render();
}

/** Shows stop `i`; with `move`, moves the viewer (or the flat-screen camera) to it. */
let going = 0;
async function go(i, move = false) {
  const mine = ++going;
  index = i;
  cardOpen = true;
  people = false;
  const stop = tour[i] ?? null;
  animals.select(stop?.place === 'hall' ? stop : null);
  sea.sonar = stop?.action === 'sonar';
  sea.focus(stop?.who ?? 'male');
  if (stop?.place === 'sea') {
    sea.inside = stop.action === 'inside';
    if (inXr() && place === 'sea') sea.face(rig.headForward());
  }
  refreshButtons();
  if (stop && place !== stop.place) {
    await travel(stop.place, stop);
  } else if (move && stop?.place === 'sea') {
    if (!inXr()) aimSea(stop.who);
  } else if (move && stop?.place === 'hall') {
    if (inXr()) await rig.moveTo(new Vector3(stop.eye.x, 0, stop.eye.z), stop.look);
    else flyTo(stop);
  }
  if (mine === going) render();
}

function close() {
  cardOpen = false;
  people = false;
  animals.select(null);
  render();
}

const XR_DEBUG = new URLSearchParams(location.search).has('xrdebug');
let lastPress = '';

function render() {
  const data = content(index);
  if (XR_DEBUG && inXr()) data.kicker = `${rig.stats()}${lastPress ? ` · ${lastPress}` : ''}`;
  if (inXr()) {
    ui.card.hidden = true;
    if (!cardOpen) return card.hide();
    card.setContent({ ...data, tools: tools() });
    const head = rig.headPosition();
    const stop = tour[index];
    let forward = beside(rig.headForward());
    if (stop?.place === 'hall') {
      const to = stop.look.subtract(head);
      to.y = 0;
      if (to.lengthSquared() > 0.0001) forward = to.normalize();
      // The card sits off to the side of what it describes.
      forward = rotateY(forward, -0.55);
    }
    card.place(head, forward, stop?.marker ? stop.marker.getAbsolutePosition() : null);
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
  ui.actions.replaceChildren(
    ...data.actions.map((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = a.label;
      b.className = a.primary ? 'btn btn-primary' : 'btn';
      b.addEventListener('click', a.onClick);
      return b;
    }),
  );
}

function rotateY(v, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return new Vector3(v.x * c + v.z * s, 0, -v.x * s + v.z * c);
}

// Flat screens: glide the camera to a stop's eye, looking at its subject.
let flight = null;
function shot(stop) {
  const off = stop.eye.subtract(stop.look);
  const radius = off.length();
  return { target: stop.look, radius, alpha: Math.atan2(off.z, off.x), beta: Math.acos(Math.max(-1, Math.min(1, off.y / radius))) };
}
function flyTo(stop) {
  flight = shot(stop);
}
/** There at once. */
function aim(stop) {
  const s = shot(stop);
  camera.target.copyFrom(s.target);
  Object.assign(camera, { radius: s.radius, alpha: s.alpha, beta: s.beta });
}
function aimSea(id = 'male') {
  const p = sea.byId[id].node.position;
  camera.target.copyFrom(p);
  // From the middle of their circle and a little behind, so he swims into the picture.
  Object.assign(camera, { alpha: sea.side(id) + 0.45, beta: 1.66, radius: 7.6 * sea.byId[id].scale * (innerHeight > innerWidth ? 2 : 1) });
}
canvas.addEventListener('pointerdown', () => (flight = null));
canvas.addEventListener('wheel', () => (flight = null), { passive: true });
scene.onBeforeRenderObservable.add(() => {
  if (inXr()) return;
  if (place === 'sea' && sea) {
    const id = tour[index]?.who ?? 'male';
    // Clear of the card: to its right, or above it on a phone.
    const tall = innerHeight > innerWidth;
    const off = cardOpen ? 1 : 0;
    const k = Math.min(1, engine.getDeltaTime() / 450);
    camera.targetScreenOffset.x += ((tall ? 0 : 0.15 * camera.radius) * off - camera.targetScreenOffset.x) * k;
    camera.targetScreenOffset.y += ((tall ? 0.22 * camera.radius : 0) * off - camera.targetScreenOffset.y) * k;
    // Kept on the same side of it as it goes round, so you see it go by and not shrink away.
    camera.alpha += sea.byId[id].turn ?? 0;
    Vector3.LerpToRef(camera.target, sea.byId[id].node.position, Math.min(1, engine.getDeltaTime() / 450), camera.target);
    return;
  }
  camera.targetScreenOffset.set(0, 0);
  if (!flight) return;
  const k = Math.min(1, engine.getDeltaTime() / 250);
  Vector3.LerpToRef(camera.target, flight.target, k, camera.target);
  let da = flight.alpha - camera.alpha;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  camera.alpha += da * k;
  camera.beta += (flight.beta - camera.beta) * k;
  camera.radius += (flight.radius - camera.radius) * k;
  if (Math.abs(da) < 0.002 && Vector3.Distance(camera.target, flight.target) < 0.002 && Math.abs(flight.radius - camera.radius) < 0.002) flight = null;
});
// Keep the orbit camera inside the gallery.
scene.onAfterRenderObservable.add(() => {
  if (inXr() || place === 'sea') return;
  const p = camera.position;
  const margin = 0.4;
  const hx = HALL.width / 2 - margin;
  const hz = HALL.length / 2 - margin;
  if (Math.abs(p.x) > hx || Math.abs(p.z) > hz || p.y > HALL.height - margin) {
    camera.radius = Math.max(camera.lowerRadiusLimit, camera.radius * 0.97);
  }
});

// Pointing: a marker grows under the pointer; a click (or trigger pull) explains its stop.
const hoverBy = new Map();
scene.onPointerObservable.add((info) => {
  if (!animals) return;
  const { type, event } = info;
  const xrPointer = event?.pointerType === 'xr';
  if (type === PointerEventTypes.POINTERMOVE) {
    const stop = animals.stopFor(info.pickInfo?.pickedMesh);
    const id = event?.pointerId ?? 0;
    if (xrPointer && stop && hoverBy.get(id) !== stop) pulse(id);
    hoverBy.set(id, stop);
    animals.hover([...hoverBy.values()].find(Boolean) ?? null);
    canvas.style.cursor = !xrPointer && stop ? 'pointer' : '';
    return;
  }
  const pick = (xrPointer && type === PointerEventTypes.POINTERDOWN) || (!xrPointer && type === PointerEventTypes.POINTERTAP);
  if (!pick) return;
  if (XR_DEBUG && xrPointer) {
    lastPress = `press ${info.pickInfo?.pickedMesh?.name ?? 'nothing'}`;
    if (info.pickInfo?.pickedMesh === card.mesh) setTimeout(render, 50);
  }
  const stop = animals.stopFor(info.pickInfo?.pickedMesh);
  if (!stop) return;
  // Pointing at a marker explains it where you are; on a flat screen the camera goes to it.
  go(tour.indexOf(stop), !inXr());
});

function pulse(pointerId) {
  const controller = rig?.xr.pointerSelection?.getXRControllerByPointerId(pointerId);
  controller?.motionController?.pulse(0.25, 25).catch?.(() => undefined);
}

async function start() {
  const loaded = { sea: 0, hall: 0 };
  const report = () => (ui.pct.textContent = `${Math.round((loaded.sea * 0.2 + loaded.hall * 0.8) * 100)}%`);
  const building = buildSea(scene, { onProgress: (p) => { loaded.sea = p; report(); } });
  world = buildWorld(scene);
  animals = await loadAnimals(scene, STOPS, {
    shadows: world.shadows,
    platform: (...args) => world.floors.push(world.platform(...args)),
    onProgress: (p) => { loaded.hall = p; report(); },
  });
  sea = await building;
  hall = new TransformNode('hall', scene);
  const cards = new Set(card.panels.map((p) => p.mesh));
  for (const n of [...scene.meshes, ...scene.transformNodes]) {
    if (!n.parent && n !== hall && n !== sea.root && !cards.has(n) && !/card/.test(n.name)) n.parent = hall;
  }
  sea.giveBones(animals.bones);
  animals.stops.forEach((s) => (s.place = 'hall'));
  tour = [...SEA_STOPS.map((s) => ({ ...s, place: 'sea' })), ...animals.stops];
  world.refreshShadows();
  sea.focus('male');
  const asked = location.hash === '#hall' ? 'hall' : 'sea';
  setPlace(asked);
  if (asked === 'hall') aim(animals.stops[0]);
  else aimSea();

  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'orca',
    getPose: poseNow,
    onChange: (state) => {
      refreshBar(state);
      if (inXr() && cardOpen && (people || index < 0)) card.setContent({ ...content(index), tools: tools() });
    },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls'));
  refreshBar(presence.state);
  if (XR_DEBUG) window.vrtorPresence = presence;

  // Headset setup is optional: the tour still works on a flat screen if WebXR fails.
  try {
    if (await xrSupported()) {
      rig = await createXr(scene, {
        floorMeshes: floors(),
        start: start_,
      });
    }
  } catch (err) {
    console.warn('[orca] VR unavailable', err);
  }
  if (rig) {
    rig.camera.minZ = 0.04;
    rig.camera.maxZ = 200;
    ui.vr.hidden = false;
    document.body.classList.add('xr-ready');
    for (const panel of card.panels) rig.mirrorPanel(panel, { interactive: true });
    let framesSinceEnter = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered);
      framesSinceEnter = entered ? 0 : -1;
      if (!entered) render();
      // In the sea, the calls are part of it.
      else if (place === 'sea') sound.play();
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (framesSinceEnter < 0 || ++framesSinceEnter < 6) return;
      framesSinceEnter = -1;
      cardOpen = true;
      render();
    });
    presence.attachXr(rig.xr);
    // A, X or the menu button: the card in front of you, or away when it's already there.
    createMenuControls(scene, rig, card, {
      open: () => {
        cardOpen = true;
        animals.select(tour[index]?.place === 'hall' ? tour[index] : null);
        render();
      },
      close,
    });
  }

  continueInVr(rig, ui.vr);
  ui.loading.hidden = true;
  ui.hint.hidden = false;
  ui.tour.disabled = ui.skin.disabled = ui.listen.disabled = ui.place.disabled = false;
  refreshButtons();
  render();
}

async function enterVr() {
  if (!rig || inXr()) return;
  if (place === 'sea') facePod(new Vector3(0, 0, 1));
  ui.vr.disabled = true;
  try {
    await rig.enter();
  } catch (err) {
    console.error('[orca] could not enter VR', err);
  } finally {
    ui.vr.disabled = false;
  }
}
ui.vr.addEventListener('click', enterVr);
$('.card-close').addEventListener('click', close);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && cardOpen && !inXr()) close();
});
ui.tour.addEventListener('click', () => go(index >= 0 && index < tour.length ? index : 0, true));
ui.skin.addEventListener('click', nextSkin);
ui.listen.addEventListener('click', toggleListen);
ui.place.addEventListener('click', () => visit(place === 'sea' ? 'hall' : 'sea'));

// Where the calls come from, as you turn.
const view = new Matrix();
scene.onBeforeRenderObservable.add(() => {
  if (!sea || !listening()) return;
  const eye = scene.activeCamera;
  if (place !== 'sea') return sound.at(0, 0, -1);
  eye.getWorldMatrix().invertToRef(view);
  const p = Vector3.TransformCoordinates(sea.byId.male.node.position, view);
  sound.at(p.x, p.y, -p.z);
});

engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());

start().catch((err) => {
  console.error('[orca]', err);
  ui.pct.textContent = 'The skeleton could not load. Reload to try again.';
});

// For automated checks in a browser.
window.__orca = { scene, card, camera, content: (i) => content(i), go: (i) => go(i, true), nextSkin, visit, get animals() { return animals; }, get sea() { return sea; }, get tour() { return tour; }, get rig() { return rig; }, get world() { return world; } };

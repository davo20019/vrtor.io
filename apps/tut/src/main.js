import { Color3, Engine, KhronosTextureContainer2, UniversalCamera, Vector3 } from '@babylonjs/core';
// glTF 2.0 (the replicas; the tracked hands), with its extensions fetched only when a file uses one.
import '@babylonjs/loaders/glTF/2.0/glTFLoader.js';
import { registerBuiltInGLTFExtensions } from '@babylonjs/loaders/glTF/2.0/Extensions/dynamic.js';
import { continueInVr, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn } from '@vrtor/xr-shell';
import { buildWorld } from './world.js';
import { replicaShare } from './replicas.js';
import { V } from './geo.js';
import { createAudio } from './audio.js';
import { createLabels, createSubtitles } from './captions.js';
import { stepTo } from './walk.js';
import { CANDLE, LAMP, TORCH } from './light.js';
import { AXIS_Z, BLOCK13, BREACH, GATE_B, GROUND, PASSAGE, ROOM, STAIR, passageFloor } from './plan.js';
import './style.css';

registerBuiltInGLTFExtensions();
const BASE = import.meta.env.BASE_URL;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
// One decoder worker: each worker fetches the 230 KB transcoder for itself, and on a slow line four at once cost seconds.
KhronosTextureContainer2.DefaultNumWorkers = 1;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'), jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'), wasmZSTDDecoder: ktx2('zstddec.wasm'),
};

const $ = (s) => document.querySelector(s);
const EYE = 1.62;
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint'), sound: $('[data-sound]'), said: $('.said') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const keys = new Set();
const audio = createAudio();
let world, scene, walker, panel, rig, presence, labels, subs;
let page = -1, open = true, people = false, places = false;
let stage = 'sealed';
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });

// ------------------------------------------------------------------------------------------------ where to stand
const pf = passageFloor;
const SPOTS = {
  top: { stand: V(STAIR.x1 + 1.8, GROUND, AXIS_Z), at: V(STAIR.x0, GATE_B.y + 1.2, AXIS_Z) },
  door4: { stand: V(STAIR.x0 + 0.85, GATE_B.y, AXIS_Z + 0.1), at: V(STAIR.x0, GATE_B.y + 1.3, AXIS_Z) },
  gateB: { stand: V(STAIR.x0 + 0.5, GATE_B.y, AXIS_Z), at: V(PASSAGE.x1 - 0.3, GATE_B.y + 1.2, AXIS_Z) },
  door13: { stand: V(5.9, pf(5.9), AXIS_Z + 0.2), at: V(BLOCK13.x1, 1.0, AXIS_Z) },
  hole: { stand: V(BLOCK13.x1 + 0.42, pf(BLOCK13.x1 + 0.42), BREACH.z + 0.05), at: V(BLOCK13.x1, BREACH.y, BREACH.z) },
  enter: { stand: V(3.95, 0, AXIS_Z), at: V(0.8, 1.0, 4.0) },
  couches: { stand: V(2.55, 0, 3.95), at: V(0.6, 1.0, 4.0) },
  north: { stand: V(2.1, 0, 5.7), at: V(1.85, 1.2, ROOM.l) },
  chariots: { stand: V(2.55, 0, 4.0), at: V(2.7, 0.6, 1.6) },
};

// ------------------------------------------------------------------------------------------------ the story
const CARTER = 'Howard Carter, The Tomb of Tut.ankh.Amen, 1923';
const PAGES = [
  { stage: 'sealed', at: 'top', title: 'The sixteen steps', body: 'The Valley of the Kings, Egypt, November 1922. On the 4th Howard Carter\'s workmen, clearing old huts below the tomb of Ramesses VI, found a step cut in the rock. By the afternoon of the 24th all sixteen were clear, and at the bottom stood a doorway, blocked and plastered. Go down.' },
  { stage: 'sealed', at: 'door4', title: 'The first doorway', body: 'Rough stones, plastered and stamped with seals while the plaster was wet. Most carry the king\'s name, Nebkheperure: Tutankhamun. In the upper left corner the plaster is different, and its seals show only the necropolis jackal over nine bound captives. Robbers had broken in there, twice, and the tomb had been closed again.' },
  { stage: 'fill', at: 'gateB', title: '25 November: the passage', body: 'The seals were noted and photographed and the blocking came down. Behind it, a passage packed to the roof with clean white limestone chips, except up in the left corner: a tunnel dug through and filled again with dark flint. The robbers\' way in.' },
  { stage: 'door2', at: 'door13', title: '26 November', body: 'All morning they cleared the chips, slowly, for broken jars and pots were mixed in them. Then, in the middle of the afternoon, about 9 m down, a second doorway, sealed like the first and resealed in the same corner. Lord Carnarvon, his daughter Lady Evelyn Herbert and Arthur Callender wait behind Carter. You carry the candle.' },
  { stage: 'breach', at: 'hole', title: 'The breach', body: '"With trembling hands I made a tiny breach in the upper left hand corner." An iron testing-rod met nothing: beyond is empty space, not more rubble. A candle tests the air for foul gas. Hold it to the hole and look in.', action: 'breach' },
  { stage: 'breach', at: 'hole', title: 'Wonderful things', body: 'At first Carter saw nothing: hot air from the chamber made the flame flicker. Then, as his eyes grew used to the light, "details of the room within emerged slowly from the mist, strange animals, statues, and gold", "everywhere the glint of gold".', fact: 'In his book of 1923 he answers Carnarvon "Yes, wonderful things". His journal of that day has "Yes, it is wonderful".', action: 'look' },
  { stage: 'torch', at: 'hole', title: 'The electric torch', body: 'They widened the hole so that both could see and put in an electric torch. Straight ahead, "three great gilt couches, their sides carved in the form of monstrous animals", their heads "throwing grotesque distorted shadows on the wall behind them". On the right, two black statues of the king. On the left, "a confused pile of overturned chariots".', fact: 'That evening they closed the hole, locked the grille and rode home down the Valley, "strangely silent and subdued".', action: 'look' },
  { stage: 'inside', at: 'enter', title: '27 November: inside', body: 'Next morning Callender brought electric light down from the Valley\'s supply, the blocking was taken down, and by noon they were in, stepping over the calcite cup on the threshold. Everything here lies where the excavators\' 1:10 plan of the room puts it.' },
  { stage: 'inside', at: 'couches', title: 'The three couches', body: 'Hippopotamus, cow and lioness, each in four pieces hooked together, standing on black pedestals, heads to the north. Under the cow couch, 48 white boxes of food. Under the hippopotamus\'s head, wrapped in linen, the king\'s golden throne. Behind it, low in the wall, a robbers\' hole into the Annexe, never mended.' },
  { stage: 'inside', at: 'north', title: 'The sealed door', body: 'The north wall is a plastered partition. Between the two black and gold guardians, its doorway is sealed 151 times; low on the right, a patch where robbers broke through and it was sealed again. On 17 February 1923 Carter took it down: behind it, a gilded shrine almost filling the Burial Chamber, and inside it, in the end, the king.' },
  { stage: 'inside', at: 'chariots', title: 'The chariots', body: 'Four chariots, taken apart to get them down the passage: axles sawn through, wheels stacked against the wall, bodies thrown over by the robbers. Two are gilded state chariots, their gold catching the lamp.' },
];
const PLACES = [['top', 'Top of the steps', 'sealed'], ['door4', 'First doorway', 'sealed'], ['door13', 'Second doorway', 'door2'], ['hole', 'The hole', 'torch'], ['enter', 'Inside', 'inside'], ['couches', 'The couches', 'inside'], ['north', 'The sealed door', 'inside'], ['chariots', 'The chariots', 'inside']];
const controls = () => (inXr() ? 'Left stick: walk. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card.' : 'Drag to look. Walk with WASD or the arrow keys.');

function content() {
  if (people && presence) return presenceCard(presence, action, () => { people = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  if (places) {
    return { kicker: 'Tutankhamun · Go to', title: 'Where to?', body: 'Pick a place and a day.', fact: '', actions: [...PLACES.map(([k, label, s]) => action(label, () => { places = false; page = -1; go(k, s); close(); })), action('Back', () => { places = false; render(); })] };
  }
  if (page >= 0) {
    const p = PAGES[page], last = page === PAGES.length - 1;
    const acts = [];
    if (p.action === 'breach' && reveal.state === 'none') acts.push(action('Make the breach', () => { breach(); render(); }, true));
    else if (p.action === 'breach' || p.action === 'look') { if (!inXr() && !looking) acts.push(action('Look in', () => { lookIn(); close(); }, p.action !== 'breach')); }
    acts.push(action('Look around', close));
    if (!(p.action === 'breach' && reveal.state === 'none')) acts.push(action(last ? 'Done' : 'Next', () => { if (last) { page = -1; close(); return; } turn(page + 1); }, !acts.some((a) => a.primary)));
    return { kicker: `Tutankhamun · ${page + 1} of ${PAGES.length}`, title: p.title, body: p.body, fact: p.fact ?? '', actions: acts };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { people = true; render(); })] : [];
  return {
    kicker: 'History · Valley of the Kings, Egypt',
    title: 'Tutankhamun\'s tomb, November 1922',
    body: 'Go down the sixteen steps to the sealed doors of the tomb of Tutankhamun and be there when Howard Carter breaks a hole and holds up a candle. The tomb\'s size and each object\'s place follow the excavators\' plans and Harry Burton\'s photographs; the objects are measured replicas, fitted to those photographs.',
    fact: controls(),
    actions: [action('Begin', () => turn(0), true), action('Go to', () => { places = true; render(); }), sound, ...extra],
  };
}
function render() {
  const data = content();
  document.body.classList.toggle('card-open', open);
  document.body.classList.toggle('walking', !inXr());
  if (inXr()) {
    ui.card.hidden = true;
    if (!open) { panel.hide(); return; }
    panel.setContent({ ...data, onClose: close });
    const f = rig.headForward(), a = -0.45;
    panel.place(rig.headPosition(), V(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a)));
    return;
  }
  panel?.hide(); ui.card.hidden = !open;
  if (!open) return;
  ui.kicker.textContent = data.kicker; ui.title.textContent = data.title; ui.body.textContent = data.body; ui.fact.textContent = data.fact; ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = x.primary ? 'btn btn-primary' : 'btn'; b.textContent = x.label; b.addEventListener('click', x.onClick); return b; }));
  ui.sound.setAttribute('aria-pressed', String(audio.on));
}
function close() { open = false; people = false; places = false; render(); if (!inXr()) $('#scene').focus({ preventScroll: true }); }
function turn(i) { page = i; const p = PAGES[i]; go(p.at, p.stage); open = true; render(); }

// ------------------------------------------------------------------------------------------------ days and light
const reveal = { state: 'none', t: 0 };
let looking = false;
function setStage(s) {
  // Going back to the breach from a later day: the hole is small again and the room dark.
  if (s === 'breach' && (reveal.state === 'torch' || reveal.state === 'inside')) { reveal.state = 'none'; reveal.t = 0; }
  stage = s;
  const t = world.tomb;
  t.block4.setEnabled(s === 'sealed');
  t.fill.forEach((m) => m.setEnabled(s === 'fill'));
  t.grille.setEnabled(s !== 'sealed' && s !== 'fill');
  t.block13.setEnabled(s !== 'inside');
  if (s === 'sealed' || s === 'fill' || s === 'door2') t.block13.open('none');
  if (s === 'breach' && reveal.state === 'none') t.block13.open('none');
  if (s === 'breach' && reveal.state !== 'none') t.block13.open('candle');
  if (s === 'torch') { t.block13.open('torch'); reveal.state = 'torch'; reveal.t = Math.max(reveal.t, 20); }
  if (s === 'inside') { reveal.state = 'inside'; }
  if (s !== 'breach' && s !== 'torch' && s !== 'inside') { reveal.state = 'none'; reveal.t = 0; }
  world.floors.set(s);
  world.lamps.set(s === 'inside');
  world.candle.setEnabled(['door2', 'breach', 'torch'].includes(s));
  world.torch.setEnabled(s === 'torch');
  labels.enabled = s === 'inside';
  if (s !== 'breach' && s !== 'torch') unlook();
  holdLights();
}
/** Put the candle and torch where they belong: in the hand, or (once inserted) in the hole. */
function holdLights() {
  const c = world.candle.root, inHole = reveal.state !== 'none' && stage !== 'inside';
  if (inHole) {
    c.parent = null; c.position.set(BLOCK13.x0 - 0.12, BREACH.y - 0.3, BREACH.z + 0.17); c.rotation.set(0, 0, 0);
  } else hold(c, 'right', V(0.16, -0.22, 0.42));
  hold(world.torch.root, 'left', V(-0.16, -0.18, 0.38));
}
let hands = { left: null, right: null };
function hold(node, side, flatOffset) {
  if (inXr()) {
    const h = hands[side] ?? hands[side === 'left' ? 'right' : 'left'];
    if (h) { node.parent = h; node.position.set(0, 0, side === 'left' ? 0.02 : 0.0); node.rotation.set(side === 'left' ? 0 : -0.3, 0, 0); return; }
    node.parent = rig.camera; node.position.copyFrom(flatOffset); node.rotation.set(0, 0, 0); return;
  }
  node.parent = walker; node.position.copyFrom(flatOffset); node.rotation.set(0, 0, 0);
}

/** Carter's breach: taps of the chisel, the rod's hole, then wide enough for the candle. */
function breach() {
  if (reveal.state !== 'none') return;
  audio.unlock(); audio.chisel(6);
  world.tomb.block13.open('rod');
  reveal.state = 'rod';
  setTimeout(() => { audio.chisel(4); }, 3000);
  setTimeout(() => { world.tomb.block13.open('candle'); reveal.state = 'open'; audio.sigh(); render(); }, 5200);
}
/** The candle goes in and the eyes start to see. */
function peek() {
  if (reveal.state !== 'open') return;
  reveal.state = 'seeing'; reveal.t = 0;
  holdLights();
  const said = () => ({ head: head(), forward: forward(), xr: inXr() });
  setTimeout(() => subs.say({ who: 'Lord Carnarvon', words: 'Can you see anything?' }, said(), 4.5), 9500);
  setTimeout(() => subs.say({ who: 'Howard Carter', words: 'Yes, wonderful things.', note: 'As in his book of 1923. His journal for the day has "Yes, it is wonderful".' }, said(), 7), 14500);
  setTimeout(() => { if (page === 4) { page = 5; open = true; render(); } }, 22000);
}
function lookIn() {
  if (inXr()) return;
  if (reveal.state === 'none') breach();
  looking = true;
  const p = V(BLOCK13.x0 + 0.05, BREACH.y + 0.01, BREACH.z - 0.02);
  walker.position.copyFrom(p); walker.setTarget(V(0.9, 1.05, 5.2)); walker.minZ = 0.01;
  if (reveal.state === 'open') peek(); else setTimeout(peek, 5400);
}
function unlook() { if (!looking) return; looking = false; walker.minZ = 0.05; feet = SPOTS.hole.stand.clone(); walker.position.copyFrom(feet.add(V(0, EYE, 0))); }

let feet = V(0, 0, 0);
async function go(key, s = stage) {
  const spot = SPOTS[key];
  const apply = () => { if (s !== stage) setStage(s); holdLights(); };
  if (inXr()) { await rig.moveTo(spot.stand, spot.at, apply); return; }
  apply(); unlook();
  feet = spot.stand.clone();
  walker.position.copyFrom(feet.add(V(0, EYE, 0))); walker.setTarget(spot.at);
}
const head = () => (inXr() ? rig.headPosition() : walker.position.clone());
const forward = () => (inXr() ? rig.headForward() : walker.getDirection(Vector3.Forward()));

/** Each frame: the room's light, the eyes adjusting, the candle in its draught. */
let probeFrames = 0;
/** Light the room by the lamps for a few frames and let the probe take it in (again, once every surface is in). */
function captureRoom() { world.lamps.set(true); probeFrames = 3; world.probe.capture(); }
function lightFrame(dt) {
  const w = world, ip = scene.imageProcessingConfiguration, spot = w.roomLight.spot;
  const h = head();
  // Where you are: in the sun, down the stair, in the passage, in the room.
  const depth = Math.max(0, GROUND - (h.y - 1.5));
  const under = h.x < STAIR.roofTo;
  let exposure = 1 + Math.min(1.4, Math.max(0, depth - 1.5) * 0.25) + (under ? 0.4 : 0);
  let draught = 0, roomLevel = 0, roomColor = CANDLE;
  if (reveal.state === 'open' || reveal.state === 'rod') draught = 0.6;
  if (reveal.state === 'seeing' || reveal.state === 'torch') {
    reveal.t += dt;
    const t = reveal.t;
    // "At first I could see nothing": the flame gutters in the outflow, the eyes take ten seconds or more.
    draught = Math.max(0.15, 1 - t / 9);
    const eyes = Math.min(1, Math.max(0, (t - 1.2) / 13)) ** 1.6;
    // Even with the eyes used to it, one candle leaves most of the room black: shapes come out of it where the gold
    // catches the flame ("strange animals, statues, and gold, everywhere the glint of gold").
    exposure = 0.3 + 1.15 * eyes;
    roomLevel = Math.min(1, t / 1.5);
    scene.fogColor.set(0.05, 0.035, 0.02);
    scene.fogDensity = 0.08 + 1.4 * (1 - eyes);
  } else {
    scene.fogColor.set(0.91, 0.86, 0.77);
    scene.fogDensity = h.x < STAIR.x0 + 0.5 ? 0.0 : 0.0012;
  }
  const flick = w.candle.update(dt, draught);
  // Looking in on a flat screen, your own torch would sit in front of your eye: keep just its light.
  if (looking && stage === 'torch') w.torch.root.setEnabled(false);
  // Once, as the replicas arrive: light the room by the lamps for a frame so the probe can take it in. You are at the
  // top of the steps then, where the room's lights reach nothing you can see.
  const probing = probeFrames > 0;
  if (probing && --probeFrames === 0) w.lamps.set(stage === 'inside');
  if (stage === 'inside' || probing) {
    // Callender's lamps: the first in the doorway throws the shadows, the second hangs in the room.
    spot.position.set(ROOM.w + 0.3, 1.85, AXIS_Z); spot.direction.set(-1, -0.35, 0.05);
    spot.angle = 2.9; spot.exponent = 0.6; spot.diffuse = LAMP; spot.specular = LAMP; spot.intensity = 24;
    roomLevel = 1; roomColor = LAMP; exposure = 1.25;
  } else if (reveal.state === 'torch') {
    // The torch, pointed where you point it, from the hole.
    const from = V(BLOCK13.x0 - 0.04, BREACH.y - 0.02, BREACH.z);
    let dir = inXr() ? (hands.left ?? hands.right) ? (hands.left ?? hands.right).getDirection(Vector3.Forward()) : rig.headForward() : walker.getDirection(Vector3.Forward());
    if (dir.x > -0.2) dir = V(-1, dir.y, dir.z);
    spot.position.copyFrom(from); spot.direction.copyFrom(dir.normalize());
    spot.angle = 0.62; spot.exponent = 4; spot.diffuse = TORCH; spot.specular = TORCH; spot.intensity = 26;
    roomColor = TORCH;
    exposure = Math.max(exposure, 1.6);
  } else if (reveal.state === 'seeing') {
    spot.position.set(BLOCK13.x0 - 0.04, BREACH.y, BREACH.z); spot.direction.set(-1, -0.25, 0.1);
    spot.angle = 2.7; spot.exponent = 2.2; spot.diffuse = CANDLE; spot.specular = CANDLE;
    spot.intensity = 9 * roomLevel * flick;
  } else spot.intensity = 0;
  // The candle in the hole still burns while the torch is in.
  w.candle.light.intensity *= 1;
  // Reflections and bounce from the room follow the light in it.
  scene.environmentIntensity = stage === 'inside' ? 0.55 : reveal.state === 'torch' ? 0.12 : reveal.state === 'seeing' ? 0.03 * roomLevel * flick : 0;
  // A small flame and a hard beam: deep blacks between the lit places. The lamps light the room more evenly.
  const contrast = reveal.state === 'seeing' ? 1.55 : reveal.state === 'torch' ? 1.35 : stage === 'inside' ? 1.12 : 1;
  ip.contrast += (contrast - ip.contrast) * Math.min(1, dt * 2);
  ip.exposure += (exposure - ip.exposure) * Math.min(1, dt * (reveal.state === 'seeing' ? 6 : 1.5));
  w.dust.set(roomLevel, roomColor);
  audio.update(dt, { depth, inside: under, breath: ['breach', 'torch'].includes(stage) && !inXr() ? 1 : ['breach', 'torch'].includes(stage) ? 1 : stage === 'door2' ? 0.5 : 0, flame: world.candle.root.isEnabled() ? draught : -1 });
}

// ------------------------------------------------------------------------------------------------ start
const q0 = new URLSearchParams(location.search);
async function start() {
  ui.pct.textContent = '10%';
  world = await buildWorld(engine); scene = world.scene;
  ui.pct.textContent = '40%';
  await new Promise((r) => setTimeout(r, 0));
  walker = new UniversalCamera('walk', V(0, 40, 0), scene);
  Object.assign(walker, { minZ: 0.05, maxZ: 3000, fov: 1.0, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  labels = createLabels(scene, world.labels);
  subs = createSubtitles(scene, ui.said);
  panel = createCard(scene, { name: 'tut-card', height: 0.96 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'tut',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && people) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  const first = SPOTS.top;
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: world.floorMeshes, start: { position: first.stand, lookAt: first.at } }); } catch (e) { console.warn('[tut] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    rig.camera.maxZ = walker.maxZ; rig.camera.minZ = 0.02;
    let frames = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1;
      if (!entered) {
        hands = { left: null, right: null };
        const h = rig.headPosition(), y = stepTo(h.x, h.z, h.y - EYE, stage, world.blockers);
        if (y !== null) feet = V(h.x, y, h.z);
        walker.position.copyFrom(feet.add(V(0, EYE, 0)));
      }
      holdLights(); render();
    });
    rig.xr.input.onControllerAddedObservable.add((src) => {
      const side = src.inputSource.handedness;
      if (side !== 'left' && side !== 'right') return;
      const take = () => { hands[side] = src.grip ?? src.pointer; holdLights(); };
      if (src.grip || src.pointer) take(); else src.onMotionControllerInitObservable.addOnce(take);
    });
    rig.xr.input.onControllerRemovedObservable.add((src) => { const side = src.inputSource.handedness; if (hands[side]) { hands[side] = null; holdLights(); } });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  setStage('sealed');
  world.replicas.then(() => {
    if (q0.has('debug')) console.info('[tut] replicas in');
    captureRoom();
  }).catch((e) => console.warn('[tut] replicas', e));
  feet = first.stand.clone(); walker.position.copyFrom(feet.add(V(0, EYE, 0))); walker.setTarget(first.at);
  let stepAcc = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    const h = head();
    // In the headset, the candle goes in when you bring your face (or the candle) up to the hole.
    if (inXr() && reveal.state === 'open') {
      const hole = V(BLOCK13.x1, BREACH.y, BREACH.z);
      const c = world.candle.root.getAbsolutePosition();
      if (Vector3.Distance(h, hole) < 0.32 || Vector3.Distance(c, hole) < 0.14) peek();
    }
    lightFrame(dt);
    labels.update(h, forward());
    if (inXr() || looking) {
      if (looking && keys.size) { unlook(); }
      return;
    }
    const fwd = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!fwd && !side) return;
    const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
    const g = f.scale(fwd).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(1.3 * dt);
    let y = stepTo(feet.x + g.x, feet.z + g.z, feet.y, stage, world.blockers), nx = feet.x + g.x, nz = feet.z + g.z;
    if (y === null) { y = stepTo(feet.x + g.x, feet.z, feet.y, stage, world.blockers); nz = feet.z; }
    if (y === null) { y = stepTo(feet.x, feet.z + g.z, feet.y, stage, world.blockers); nx = feet.x + 0; nx = feet.x; nz = feet.z + g.z; }
    if (y === null) return;
    const next = V(nx, y, nz);
    stepAcc += Vector3.Distance(next, feet);
    if (stepAcc > 0.7) { stepAcc = 0; audio.step(stage === 'fill' && next.x < STAIR.x0 + 0.2); }
    feet = next; walker.position.copyFrom(feet.add(V(0, EYE, 0)));
  });
  // Real progress, in the order things are needed: the surfaces at the top of the steps open the page; their relief
  // comes next; then, while you look round and go down, the rest of the tomb's surfaces and the Antechamber's objects.
  const mats = world.mats;
  const uniq = () => [...new Map(world.ready.map((t) => [t.url ?? t.name, t])).values()];
  const share = () => uniq().filter((t) => t.isReady()).length / mats.total();
  const allIn = () => uniq().every((t) => t.isReady());
  const until = performance.now() + 30000;
  await new Promise((done) => {
    const check = () => {
      ui.pct.textContent = `${Math.round(40 + 55 * uniq().filter((t) => t.isReady()).length / Math.max(1, uniq().length))}%`;
      if (allIn() || performance.now() > until) done(); else setTimeout(check, 150);
    };
    check();
  });
  mats.loadNext();
  const after = () => { if (allIn()) { mats.loadNext(); world.loadObjects(); } else setTimeout(after, 200); };
  after();
  await Promise.race([scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 1500))]);
  let objectsIn = false;
  world.replicas.then(() => { objectsIn = true; }, () => { objectsIn = true; });
  const rest = () => {
    const k = share(), o = replicaShare(), p = Math.round(100 * (0.45 * k + 0.55 * o));
    ui.hint.textContent = k < 1 || !objectsIn ? `Bringing in the tomb: ${Math.min(99, p)}%` : 'Drag to look · WASD to walk';
    if (k < 1 || !objectsIn) setTimeout(rest, 400);
    else captureRoom();
  };
  setTimeout(rest, 0);
  continueInVr(rig, ui.vr);
  const q = new URLSearchParams(location.search);
  if (q.has('debug')) window.tutDebug = { rig, labels, world, walker, go, turn, setStage, engine, scene, breach, peek, lookIn, reveal, get stage() { return stage; } };
  if (q.has('page')) { turn(Math.max(0, Math.min(PAGES.length - 1, +q.get('page') - 1))); }
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false; render();
}

ui.learn.addEventListener('click', () => { turn(page >= 0 ? page : 0); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[tut] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => { audio.unlock(); if (e.key === 'Escape') { close(); return; } const k = e.key.toLowerCase(); if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); } });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
start().catch((e) => { console.error('[tut]', e); ui.pct.textContent = 'The tomb could not load. Please try again.'; $('[data-retry]').hidden = false; });

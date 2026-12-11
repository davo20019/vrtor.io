import { Color3, Color4, DynamicTexture, Engine, FreeCamera, MeshBuilder, Quaternion, Scene, StandardMaterial, TransformNode, Vector3, Buffer, SceneInstrumentation } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { ABOUT, ABOUT_KIND, LAYERS, TOUR } from './content.js';
import { createBrain } from './brain.js';
import { enableGrab } from './grab.js';
import { loadJson, url } from './load.js';
import { createCellMaterial, createDarkMaterial, createSpotMaterial } from './shaders.js';
import { createSheet, createSlicer } from './slicer.js';
import { createSynapse } from './synapse.js';
import { KINDS, createTissue } from './tissue.js';
import { createView } from './view.js';
import { Texture } from '@babylonjs/core';

const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const v3 = (a) => new Vector3(a[0], a[1], a[2]);
/** Metres a micrometre is drawn at. */
const SIZE = { sample: 0.001, forest: 0.03, synapse: 0.5 };
/** How tall someone of 1.7 m is, shrunk as far as each place asks. */
const SCALE = {
  brain: { times: 'Life size', you: 'your own size' },
  sample: { times: '1,000 times bigger', you: '1.7 mm tall' },
  forest: { times: '30,000 times bigger', you: '0.06 mm tall' },
  synapse: { times: '500,000 times bigger', you: '0.003 mm tall' },
};

const canvas = $('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: false }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.03, 0.025, 0.045, 1);
scene.skipPointerMovePicking = true;
const camera = new FreeCamera('camera', new Vector3(0, 0, -1), scene);
camera.minZ = 0.01;
camera.maxZ = 160;
camera.inputs.clear();

const dark = MeshBuilder.CreateSphere('dark', { diameter: 60, segments: 12 }, scene);
dark.material = createDarkMaterial(scene);
dark.infiniteDistance = true;
dark.isPickable = false;
dark.alwaysSelectAsActiveMesh = true;
scene.setRenderingOrder(0, (a, b) => (a.getMesh() === dark ? -1 : b.getMesh() === dark ? 1 : a._distanceToCamera - b._distanceToCamera));

const room = new TransformNode('room', scene);
const black = $('.black');
let rig = null, brain, tissue, synapse, slicer = null, sheet, labels = [], heldMat, heldNode, knobs;
const inXr = () => !!rig?.inXr();

const state = { step: 0, place: null, card: 'tour', cell: null, held: null, slice: false, rest: false, ahead: false, knobs: false, loaded: false };

// ---------------------------------------------------------------- places
const view = createView({
  engine, camera, canvas, room,
  isOpen: () => stage?.isOpen,
  onTap: (e) => pointAt(e),
  onHover: (e) => hover(e),
});

function poseOf(stop) {
  if (stop.place === 'brain') {
    if (!stop.near) return { target: Vector3.Zero(), dist: 0.25, tall: 1.6, yaw: 1.95, pitch: 0.12, min: 0.16, max: 0.9, headset: { eye: new Vector3(-0.5, 0.16, 0.16), look: new Vector3(0, 0, 0) } };
    const { spot, out } = brain;
    return { target: spot, dist: 0.085, tall: 1.5, yaw: Math.atan2(-out.x, -out.z) + 0.25, pitch: 0.22, min: 0.03, max: 0.6, headset: { eye: spot.add(out.scale(0.26)).add(new Vector3(0, 0.05, 0)), look: spot } };
  }
  if (stop.place === 'sample') return { target: new Vector3(-0.1, -0.45, 0), dist: 5.1, tall: 1.75, yaw: stop.picture ? 0.35 : -0.3, pitch: 0.05, min: 0.4, max: 9, speed: 0.8, headset: { eye: new Vector3(0.1, -0.3, -2.5), look: new Vector3(-0.15, -0.3, 0) } };
  if (stop.place === 'synapse') return { target: Vector3.Zero(), dist: stop.rest ? 5.2 : 3.4, tall: 1.5, yaw: stop.rest ? 0.45 : 0.12, pitch: 0.12, min: 0.4, max: 9, speed: 0.8, headset: { eye: new Vector3(-0.3, 0.1, -2.5), look: Vector3.Zero() } };
  return { eye: v3(stop.eye).scaleInPlace(SIZE.forest), look: v3(stop.look).scaleInPlace(SIZE.forest), speed: 1.4 };
}

/** Puts up `stop`'s place. */
function setPlace(stop) {
  const p = stop.place, was = state.place;
  state.place = p;
  brain.root.setEnabled(p === 'brain');
  const inTissue = p === 'sample' || p === 'forest';
  tissue.root.setEnabled(inTissue);
  synapse.root.setEnabled(p === 'synapse');
  if (inTissue) {
    tissue.root.scaling.setAll(SIZE[p]);
    tissue.mat.perMicron = tissue.dots.material.perMicron = SIZE[p];
    const s = p === 'sample';
    Object.assign(tissue.mat, { fogK: s ? 0.035 : 0.115, far: 1e9, least: s ? 0.9 : 1.6, lamp: s ? 1 : 0.12, faint: s ? 0.75 : 0 });
    tissue.mat.setFloat('least', tissue.mat.least);
    Object.assign(tissue.dots.material, s ? { hide: [0.1, 0.3], strength: 0.4, fogK: 0.03, size: 7 } : { hide: [5, 10], strength: 0.10, fogK: 0.075, size: 6 });
    if (s && was !== 'sample') growing = 0.0001;
  }
  if (p === 'brain' && was !== 'brain') {
    brain.root.position.setAll(0);
    brain.root.rotationQuaternion.set(0, 0, 0, 1);
    brain.root.scaling.setAll(1);
  }
  for (const l of labels) l.setEnabled(p === 'sample');
  sheet.mesh.setEnabled(p === 'sample' && !!stop.picture);
  clearView();
  if (slicer) slicer.on = p === 'forest' && state.slice;
  synapse.slicer.on = p === 'synapse' && state.slice;
  synapse.meshes.rest.setEnabled(p === 'synapse' && state.rest);
  view.bounds = p === 'forest' ? FOREST : null;
}
const FOREST = [new Vector3(-1750, -2750, -420), new Vector3(1500, 1900, 420)].map((v) => v.scaleInPlace(SIZE.forest));
const SYNAPSE = [new Vector3(-3.2, -3.2, -3.4), new Vector3(3.2, 3.2, 3.4)];
let growing = 0;
/** The glia's thickets would hide the microscope's picture: they go while it's up in the forest. */
function clearView() {
  const off = state.place === 'forest' && (state.slice || (state.card === 'tour' && !!TOUR[state.step].clear));
  for (const c of tissue.cells) if (c.kind === 'astrocyte') tissue.hide(c, off);
}

let going = false;
/** Does `there` behind a blink. */
async function blink(there) {
  if (inXr()) {
    const cam = rig.camera, f = rig.headForward();
    await rig.moveTo(new Vector3(cam.position.x, 0, cam.position.z), new Vector3(cam.position.x + f.x, cam.position.y, cam.position.z + f.z), there, { eyeHeight: cam.position.y });
    return;
  }
  black.classList.add('on');
  await wait(260);
  there();
  await wait(90);
  black.classList.remove('on');
}
async function go(i) {
  if (going) return;
  going = true;
  try {
    const stop = TOUR[i];
    if (stop.place === 'forest' && !state.loaded) {
      stage.progress('');
      state.waiting = true;
      stage.render();
      await more;
      state.waiting = false;
    }
    const there = () => {
      putBack(true);
      Object.assign(state, { step: i, card: 'tour', cell: null, slice: !!stop.slice || stop.place === 'synapse', rest: !!stop.rest, ahead: false });
      showKnobs(false);
      if (stop.place === 'synapse') synapse.slicer.k = 0.9;
      setPlace(stop);
      tissue.focus(stop.focus ?? null);
      if (stop.signal) sendIn = 1.2;
      if (stop.place === 'synapse' && !stop.rest) fireIn = 2.5;
    };
    const stays = state.place === stop.place && !state.held && !inXr();
    if (stays) { there(); view.go(poseOf(stop), { seconds: 2.2 }); }
    else await blink(() => { there(); view.go(poseOf(stop)); });
  } finally { going = false; }
  stage.show();
}
let sendIn = 0, fireIn = 0;

// ---------------------------------------------------------------- pointing at cells
const rayIn = { o: new Vector3(), d: new Vector3() };
function toMicrons(o, d) {
  const inv = tissue.root.getWorldMatrix().clone().invert();
  Vector3.TransformCoordinatesToRef(o, inv, rayIn.o);
  Vector3.TransformNormalToRef(d, inv, rayIn.d);
  rayIn.d.normalize();
  return rayIn;
}
function flatRay(e) {
  const r = canvas.getBoundingClientRect();
  const ray = scene.createPickingRay(e.clientX - r.left, e.clientY - r.top, null, camera);
  return toMicrons(ray.origin, ray.direction);
}
const canPoint = () => tissue?.ready && !state.held && (state.place === 'forest' || state.place === 'sample');
function seen(ray) {
  const s = state.place === 'sample';
  return tissue.find(ray.o, ray.d, s ? { reach: 9000, slack: 14, cone: 0.003 } : { reach: 420, slack: 0.8, cone: 0.011 });
}
function pointAt(e) {
  if (!canPoint()) return;
  const hit = seen(flatRay(e));
  if (hit) choose(hit.cell); else if (state.card === 'cell') unchoose();
}
let hoverAt = 0;
const tip = $('.tip');
function hover(e) {
  const now = performance.now();
  if (now - hoverAt < 60) return;
  hoverAt = now;
  const hit = canPoint() ? seen(flatRay(e)) : null;
  canvas.style.cursor = hit ? 'pointer' : 'grab';
  tip.hidden = !hit;
  if (!hit) return;
  tip.textContent = KINDS[hit.cell.kind].name;
  tip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`;
}
canvas.addEventListener('pointerleave', () => { tip.hidden = true; });

function choose(c) {
  state.cell = c;
  state.card = 'cell';
  tissue.focus(c.id);
  showKnobs(false);
  stage.show();
}
function unchoose() {
  state.cell = null;
  state.card = 'tour';
  tissue.focus(null);
  showKnobs(false);
  stage.render();
}

// ---------------------------------------------------------------- a cell in your hands
let heldMesh = null, parked = null;
async function pull(c) {
  if (going || state.held) return;
  going = true;
  try {
    if (!state.loaded) await more;
    const there = () => {
      heldMesh = tissue.lift(c, heldNode);
      if (!heldMesh) return;
      heldMesh.material = heldMat;
      const b = heldMesh.getBoundingInfo().boundingBox, size = Math.max(b.extendSize.x, b.extendSize.y, b.extendSize.z) * 2;
      heldMesh.position.copyFrom(b.center).scaleInPlace(-1);
      const k = (size > 400 ? 1.15 : 0.85) / size;
      heldNode.metadata = { radius: size / 2, k, min: k * 0.4, max: Math.min(SIZE.forest, k * 8) };
      heldNode.scaling.setAll(k);
      heldNode.rotationQuaternion = new Quaternion();
      parked = { mode: view.state.mode, eye: view.state.eye.clone(), yaw: view.state.yaw, pitch: view.state.pitch };
      state.held = c;
      state.cell = c;
      state.card = 'cell';
      if (inXr()) {
        const eye = view.eye(), f = rig.headForward().clone();
        f.applyRotationQuaternionInPlace(Quaternion.RotationAxis(Vector3.Up(), -room.rotation.y));
        heldNode.position.copyFrom(eye).addInPlace(f.scale(0.95));
        heldNode.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), Math.atan2(f.x, f.z));
      } else {
        heldNode.position.setAll(0);
        view.go({ target: Vector3.Zero(), dist: 1.2, tall: 1.6, yaw: 0.2, pitch: 0.05, min: 0.08, max: 3 });
        view.bounds = null;
      }
      tissue.root.setEnabled(false);
      if (slicer) slicer.on = false;
      heldNode.setEnabled(true);
      showKnobs(state.knobs);
    };
    await blink(there);
  } finally { going = false; }
  stage.show();
}
function putBack(quiet = false) {
  if (!state.held) return;
  heldMesh?.dispose();
  heldMesh = null;
  heldNode.setEnabled(false);
  state.held = null;
  showKnobs(false);
  if (quiet) return;
  tissue.root.setEnabled(true);
  view.bounds = state.place === 'forest' ? FOREST : null;
  if (slicer) slicer.on = state.place === 'forest' && state.slice;
  if (!inXr()) {
    if (parked.mode === 'fly') view.go({ eye: parked.eye, look: parked.eye.add(new Vector3(Math.sin(parked.yaw) * Math.cos(parked.pitch), -Math.sin(parked.pitch), Math.cos(parked.yaw) * Math.cos(parked.pitch))), speed: 1.4 });
    else view.go(poseOf(TOUR[state.step]));
  }
}
async function backIn() {
  if (going) return;
  going = true;
  try { await blink(() => putBack()); } finally { going = false; }
  stage.render();
}

// The places other cells touch it.
async function showKnobs(on) {
  state.knobs = on && !!state.held;
  knobs.setEnabled(false);
  if (!state.knobs) return;
  const c = state.held, list = await tissue.synapsesOf(c);
  if (!list || state.held !== c) return;
  knobs.setVerticesBuffer(new Buffer(engine, list, false, 4, false, true).createVertexBuffer('spot', 0, 4));
  knobs.forcedInstanceCount = list.length / 4;
  knobs.position.copyFrom(heldMesh.position);
  knobs.setEnabled(true);
  stage.render();
}

function signal() {
  const c = state.held ?? state.cell ?? tissue.byId.get(TOUR[state.step].focus ?? 12);
  if (state.place === 'synapse') return synapse.fire();
  if (!c) return;
  tissue.signal(c, state.held ? 0 : c.id);
  if (state.place === 'sample' || state.held) return;
  // In the forest the cells round it answer, a little after.
  if (!state.cell) for (const [id, after] of [[111, 900], [100, 1700], [119, 2400], [1, 3200]]) setTimeout(() => { if (state.place === 'forest' && !state.held) tissue.signal(tissue.byId.get(id)); }, after);
}

// ---------------------------------------------------------------- words and buttons
const many = (n) => n.toLocaleString('en-US');
const FLIGHT = {
  xr: () => {
    const one = rig.comfort?.oneHand?.() ?? null;
    return one ? 'Stick: push to fly where you look, sideways to turn. Trigger: what is it? Grip: pull it out.' : 'Left stick: fly where you look. Right stick: turn, rise and sink. Trigger: what is it? Grip: pull it out.';
  },
  flat: () => (touch ? 'Drag to look, pinch to move. Close this card for a Fly button. Tap a cell to find out what it is.' : 'Drag to look; W, A, S, D or the wheel to fly. Click a cell.'),
};
const touch = matchMedia('(pointer: coarse)').matches;
function content() {
  if (state.card === 'about') return { ...ABOUT, actions: [act('Back to the tour', () => { state.card = 'tour'; stage.render(); }, { primary: true })] };
  if (state.card === 'cell' && state.cell) {
    const c = state.cell, kind = KINDS[c.kind], held = !!state.held;
    const where = c.layer === 7 ? 'In the white matter' : `In ${LAYERS[c.layer]}`;
    const links = c.proof && c.ins ? `${many(c.ins)} connections onto it, found in this one speck.` : '';
    return {
      kicker: held ? 'In your hands' : where,
      title: kind.name,
      body: ABOUT_KIND[c.kind],
      fact: `${links || (c.proof ? 'Its tracing was checked by hand.' : 'Traced by the computer alone: parts may be missing, or someone else\'s.')}${held && inXr() ? ' Take it with the grip; two hands make it bigger.' : ''}`,
      actions: [
        ...(['astrocyte', 'microglia', 'oligo'].includes(c.kind) ? [] : [act('Send a signal', signal, { primary: !held })]),
        ...(held && c.proof && c.ins ? [act(state.knobs ? 'Hide connections' : 'Show connections', () => showKnobs(!state.knobs).then(() => stage.render()), { pressed: state.knobs })] : []),
        held ? act('Put it back', backIn, { primary: true }) : act('Pull it out', () => pull(c)),
        ...(held ? [] : [act('Close', unchoose)]),
      ],
    };
  }
  const stop = TOUR[state.step], n = TOUR.length;
  const extra = [];
  if (stop.signal) extra.push(act('Send a signal', signal));
  if (stop.place === 'synapse' && !stop.rest) extra.push(act('Send a signal', signal));
  return {
    kicker: `${state.step + 1} of ${n} · ${stop.kicker}`,
    title: stop.title,
    body: stop.body,
    fact: state.waiting ? 'Growing the forest…' : inXr() && stop.xrFact ? stop.xrFact : stop.eye && !stop.focus && !stop.signal && !stop.slice ? `${stop.fact} ${inXr() ? FLIGHT.xr() : FLIGHT.flat()}` : stop.fact,
    actions: [
      ...(state.step > 0 ? [act('Back', () => go(state.step - 1))] : []),
      ...extra,
      act(state.step < n - 1 ? 'Next' : 'Start again', () => go((state.step + 1) % n), { primary: true, disabled: state.waiting }),
    ],
  };
}
const sheets = () => (state.place === 'synapse' ? synapse.slicer : state.place === 'forest' ? slicer : null);
function slideBy(n) {
  const s = sheets();
  if (!s) return;
  s.k += n / (s.count - 1);
  slider.value = s.k;
}
function setSlice(on) {
  state.slice = on;
  const s = sheets();
  if (s) s.on = on;
  clearView();
  stage.render();
}
const controls = () => [
  ...(sheets() && !state.held ? [act('Microscope', () => setSlice(!state.slice), { pressed: state.slice })] : []),
  ...(inXr() && sheets() && state.slice ? [act('◀ Slide', () => slideBy(-3)), act('Slide ▶', () => slideBy(3))] : []),
  ...(state.place === 'synapse' ? [act('Everything', () => { state.rest = !state.rest; synapse.meshes.rest.setEnabled(state.rest); stage.render(); }, { pressed: state.rest })] : []),
  ...(inXr() && state.place === 'forest' && !state.held ? [act('Fly ahead', () => { state.ahead = !state.ahead; stage.render(); }, { pressed: state.ahead })] : []),
  act('About', () => { state.card = 'about'; stage.show(); }),
];
const stage = createStage({
  code: 'brain', scene, engine, content,
  bar: () => [...(stage.isOpen ? [] : [act(state.held ? 'What is it?' : 'Tour', () => stage.show(), { primary: true })]), ...(state.held && !stage.isOpen ? [act('Put it back', backIn)] : []), ...controls()],
  tools: controls,
  hint: () => (stage.isOpen || touch ? '' : view.state.mode === 'fly' ? 'Drag to look · WASD or wheel to fly · E, Q up and down' : 'Drag to turn · wheel to go closer'),
  xr: { floorMeshes: [], walk: false, near: false },
  clip: { minZ: 0.05, maxZ: 160 },
  onEnter: (r) => enterXr(r),
  onExit: () => { view.home(); plate.setEnabled(false); putBack(); view.go(poseOf(TOUR[state.step])); stage.render(); },
  onXrFrame: (r, dt) => xrFrame(r, dt),
  stats: () => ({ place: state.place, step: state.step, draws: drawn.draws, tris: drawn.tris, fine: tissue?.fine }),
});
const instruments = new SceneInstrumentation(scene);
const drawn = { draws: 0, tris: 0 };

// ---------------------------------------------------------------- the headset
function enterXr(r) {
  rig = r;
  view.rig = r;
  arriving = 5;
  tip.hidden = true;
}
let arriving = 0, grab = null, sliding = null, xrHover = null, frame = 0, good = 0;
function xrFrame(r, dt) {
  rig = r;
  if (!brain) return;
  if (arriving > 0) {
    if (--arriving === 0) {
      rig.xr.teleportation?.detach?.();
      view.go(poseOf(TOUR[state.step]));
      grab ??= enableGrab(scene, rig, { current: grabbable, free: pressed });
    }
    return;
  }
  const fly = state.place === 'forest' && !state.held;
  view.xrFrame(r, dt, { canFly: state.place !== 'brain' && !state.held, ahead: fly && state.ahead, bounds: state.place === 'forest' ? FOREST : state.place === 'synapse' ? SYNAPSE : null, scale: 1 });
  if (sliding) {
    const inv = room.getWorldMatrix().clone().invert();
    const z = Vector3.TransformCoordinates(sliding.node.getAbsolutePosition(), inv).z;
    sheets().k = sliding.k + ((z - sliding.z) * 3) / sliding.span;
  }
  frame++;
  if (frame % 5 === 0) xrPoint();
  plateStep(dt);
  // Finer when there's time to spare, coarser when there isn't.
  good += engine.getFps() > 69 ? dt : -dt * 3;
  if (good < -2) { tissue.fine = Math.max(0.5, tissue.fine - 0.1); good = 0; }
  if (good > 12) { tissue.fine = Math.min(1, tissue.fine + 0.05); good = 0; }
}
const grabbable = () => {
  if (state.held) return (held.radius = heldNode.metadata.radius * 0.7, held.min = heldNode.metadata.min, held.max = heldNode.metadata.max, held.root = heldNode, held);
  if (state.place === 'brain') return (brain.min = 0.5, brain.max = 4, brain);
  return null;
};
const held = {};
const sourceRay = (source) => toMicrons(source.pointer.getAbsolutePosition(), source.pointer.forward);
function pressed(source, how, down) {
  if (!down) { if (sliding?.source === source) sliding = null; return; }
  if (how === 'grip' && state.slice && sheets()) {
    const node = source.grip ?? source.pointer, inv = room.getWorldMatrix().clone().invert(), s = sheets();
    const span = (s === slicer ? 72 * SIZE.forest : synapse.half[2] * 2 * SIZE.synapse);
    sliding = { source, node, span, k: s.k, z: Vector3.TransformCoordinates(node.getAbsolutePosition(), inv).z };
    return;
  }
  if (!canPoint()) return;
  const hit = seen(sourceRay(source));
  if (!hit) return;
  if (how === 'grip') pull(hit.cell); else choose(hit.cell);
}
function xrPoint() {
  let hit = null;
  if (canPoint()) for (const source of rig.xr.input.controllers) {
    if (rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId)) continue;
    hit = seen(sourceRay(source));
    if (hit) break;
  }
  if (hit?.cell !== xrHover) {
    if (xrHover && !state.cell && !TOUR[state.step].focus) tissue.table.bright(xrHover.id, 1);
    xrHover = hit?.cell ?? null;
    if (xrHover && !state.cell && !TOUR[state.step].focus) tissue.table.bright(xrHover.id, 1.5);
  }
}

// How big you are, always there if you look down.
const plateTex = new DynamicTexture('plate', { width: 768, height: 192 }, scene, true);
const plate = MeshBuilder.CreatePlane('plate', { width: 0.44, height: 0.11 }, scene);
{
  const m = new StandardMaterial('plate', scene);
  m.disableLighting = true;
  m.emissiveTexture = plateTex;
  m.opacityTexture = plateTex;
  plateTex.hasAlpha = true;
  plate.material = m;
  plate.isPickable = false;
  plate.renderingGroupId = 1;
  plate.setEnabled(false);
  plate.rotationQuaternion = null;
}
let plateYaw = 0, plateWords = '';
function plateStep(dt) {
  plate.setEnabled(true);
  const cam = rig.camera, f = rig.headForward(), at = cam.globalPosition;
  const yaw = Math.atan2(f.x, f.z);
  let d = Math.atan2(Math.sin(yaw - plateYaw), Math.cos(yaw - plateYaw));
  plateYaw += d * (1 - Math.exp(-dt * (Math.abs(d) > 0.5 ? 3 : 0.4)));
  plate.position.set(at.x + Math.sin(plateYaw) * 0.72, at.y - 0.6, at.z + Math.cos(plateYaw) * 0.72);
  plate.rotation.set(0.7, plateYaw, 0);
  const aim = xrHover && canPoint() ? KINDS[xrHover.kind].name : '';
  const words = [SCALE[state.held ? 'sample' : state.place].times, aim || where() || `You are ${SCALE[state.place].you}`];
  if (state.held) words[0] = KINDS[state.held.kind].name, words[1] = 'In your hands';
  const key = words.join('|');
  if (key === plateWords) return;
  plateWords = key;
  const g = plateTex.getContext();
  g.clearRect(0, 0, 768, 192);
  g.textAlign = 'center';
  g.fillStyle = '#ffe3b8';
  g.font = '600 62px system-ui, sans-serif';
  g.fillText(words[0], 384, 76);
  g.fillStyle = '#cfd3e6';
  g.font = '400 50px system-ui, sans-serif';
  g.fillText(words[1], 384, 152);
  plateTex.update();
}

// ---------------------------------------------------------------- readout
const eyeUm = new Vector3();
/** Which part of the cortex your eye is in. */
function where() {
  if (state.place !== 'forest') return '';
  view.eye(eyeUm).scaleInPlace(1 / SIZE.forest);
  const l = tissue.layerAt(eyeUm.x, eyeUm.y);
  if (!l) return 'Outside the sample';
  const name = LAYERS[l];
  return name[0] === 'l' ? `L${name.slice(1)}` : 'White matter';
}
const readout = $('.flight'), slider = $('.slide input'), slideBox = $('.slide'), flyBox = $('.fly');
slider.addEventListener('input', () => { const s = sheets(); if (s) s.k = Number(slider.value); });
for (const b of flyBox.querySelectorAll('button')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); view.hold = Number(b.dataset.fly); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { view.hold = 0; });
}
let readAt = 0;
function read(now) {
  if (now - readAt < 250) return;
  readAt = now;
  const s = SCALE[state.place];
  $('[data-times]').textContent = state.held ? `${many(Math.round((heldNode.scaling.x * 1e6) / 100) * 100)} times bigger` : s.times;
  $('[data-you]').textContent = s.you;
  $('.flight-you').hidden = !!state.held;
  const w = state.held ? '' : where();
  $('[data-where]').textContent = w;
  $('.flight-where').hidden = !w;
  const sh = state.slice && !state.held ? sheets() : null;
  slideBox.hidden = !sh;
  if (sh && document.activeElement !== slider) slider.value = sh.k;
  if (sh) $('[data-slice]').textContent = `Picture ${sh.index + 1} of ${sh.count}`;
  flyBox.hidden = !(touch && view.state.mode === 'fly' && !state.held && !stage.isOpen);
}

// ---------------------------------------------------------------- every frame
let prev = performance.now();
scene.onBeforeRenderObservable.add(() => {
  const now = performance.now(), dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  if (!state.place) return;
  view.update(dt);
  if (growing) {
    growing = Math.min(1, growing + dt / 1.8);
    const k = ease(growing);
    tissue.root.scaling.setAll(SIZE.sample * (0.02 + 0.98 * k));
    if (growing >= 1) growing = 0;
  }
  if (sendIn > 0 && (sendIn -= dt) <= 0) signal();
  if (fireIn > 0 && (fireIn -= dt) <= 0) synapse.fire();
  if (state.place === 'sample') tissue.detail(eyeUm.setAll(0), { all: true });
  else if (state.place === 'forest' && !state.held) tissue.detail(view.eye(eyeUm).scaleInPlace(1 / SIZE.forest));
  if (state.place === 'synapse') synapse.update(dt);
  else if (tissue.running.length || state.held) {
    tissue.runSignals(dt, tissue.mat);
    if (state.held) heldMat.pulses.splice(0, 24, ...tissue.mat.pulses);
  }
  if (state.held) { heldMat.perMicron = heldNode.scaling.x; knobs.material.perMicron = heldNode.scaling.x; }
  tissue.table.flush();
  if (!inXr()) read(now);
});
scene.onAfterRenderObservable.add(() => {
  drawn.draws = instruments.drawCallsCounter.current;
  drawn.tris = Math.round(scene.getActiveIndices() / 3);
});

// ---------------------------------------------------------------- loading
function label(text, x, y, parent) {
  const t = new DynamicTexture(`label ${text}`, { width: 512, height: 96 }, scene, true), g = t.getContext();
  g.font = '500 56px system-ui, sans-serif';
  g.textAlign = 'right';
  g.fillStyle = '#c9cde0';
  g.fillText(text, 506, 68);
  t.hasAlpha = true;
  t.update();
  const p = MeshBuilder.CreatePlane(`label ${text}`, { width: 0.8, height: 0.15 }, scene);
  const m = new StandardMaterial(`label ${text}`, scene);
  m.disableLighting = true;
  m.emissiveTexture = t;
  m.opacityTexture = t;
  m.backFaceCulling = false;
  p.material = m;
  p.parent = parent;
  p.position.set(x - 0.6, y, 0);
  p.isPickable = false;
  p.setEnabled(false);
  return p;
}
async function load() {
  const [b, t, s] = await Promise.all([createBrain(scene, room), createTissue(scene, room, (text) => stage.progress(text)), createSynapse(scene, room)]);
  brain = b; tissue = t; synapse = s;
  synapse.root.scaling.setAll(SIZE.synapse);
  synapse.mat.perMicron = SIZE.synapse;
  // The whole sample's picture, and the layers' names beside it.
  const { picture, mids } = tissue.sample;
  const tex = new Texture(url('cells/sample.avif'), scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.anisotropicFilteringLevel = 8;
  sheet = createSheet(scene, tex, { added: true, bright: 0.62 });
  sheet.mesh.parent = tissue.root;
  sheet.mesh.position.set((picture.x0 + picture.x1) / 2, (picture.y0 + picture.y1) / 2, picture.z);
  sheet.mesh.scaling.set(picture.x1 - picture.x0, picture.y1 - picture.y0, 1);
  const LEFT = { 1: -0.62, 2: -0.8, 3: -1.0, 4: -1.1, 5: -1.16, 6: -1.28, 7: -1.36 };
  labels = Object.entries(mids).map(([l, m]) => label(l === '7' ? 'White matter' : `Layer ${l}`, LEFT[l], m[1] * SIZE.sample, room));
  heldNode = new TransformNode('held', scene);
  heldNode.parent = room;
  heldNode.setEnabled(false);
  heldMat = createCellMaterial(scene, tissue.table, { fog: 0.03, least: 1.7 });
  Object.assign(heldMat, { faint: 0.85, lamp: 0.4 });
  knobs = MeshBuilder.CreatePlane('knobs', { size: 2 }, scene);
  knobs.parent = heldNode;
  knobs.isPickable = false;
  knobs.alwaysSelectAsActiveMesh = true;
  knobs.material = createSpotMaterial(scene, ['#fff0b8'], { size: 0.45, fog: 0.02, hide: [0.02, 0.05], strength: 0.9 });
  knobs.setEnabled(false);
  setPlace(TOUR[0]);
  view.go(poseOf(TOUR[0]));
}
let more = null;
const ready = load();
ready.then(() => {
  more = (async () => {
    const [, s] = await Promise.all([tissue.loadMore().then(() => { state.loaded = true; }), loadJson('slices/slices.json').catch(() => null)]);
    if (s) {
      slicer = createSlicer(scene, tissue.root, { zs: s.zs, name: (i) => `slices/${String(i).padStart(3, '0')}.avif`, box: [s.x, s.y, s.w, s.h], px: s.px, bright: 0.8 });
      slicer.k = 0.4;
      slicer.on = state.place === 'forest' && state.slice;
    }
  })();
  more.catch((e) => console.error('[brain] the forest could not load', e));
});
stage.start(ready);
readout.hidden = false;
engine.runRenderLoop(() => scene.render());

window.__vr = { enterXr, xrFrame, room, scene, engine, stage, view, state, go, drawn, choose, pull, signal, setSlice, get tissue() { return tissue; }, get synapse() { return synapse; }, get slicer() { return slicer; }, get brain() { return brain; }, get heldNode() { return heldNode; },
  /** For pictures: nothing but the place. */
  bare() { document.body.classList.add('bare'); stage.close(); engine.resize(); },
  at(eye, look) { view.go({ eye: v3(eye).scaleInPlace(SIZE.forest), look: v3(look).scaleInPlace(SIZE.forest) }); } };

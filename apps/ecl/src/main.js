import { Color4, Engine, FreeCamera, KhronosTextureContainer2, Scene, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { light, measure } from './air.js';
import { createDesk } from './desk.js';
import { ABOUT, MOMENTS, REAL, TOUR } from './content.js';
import { CONTACT, END, START, TOTAL, clamp, clock, eclipse, smooth } from './eclipse.js';
import { createGlasses } from './glasses.js';
import { createMaterials } from './materials.js';
import { createPatches } from './patches.js';
import { createSite, FACE, SHEET, STAND, free } from './site.js';
import { createSky } from './sky.js';
import { onPhoneTurn } from '@vrtor/xr-shell';

const EYE = 1.65, DEG = Math.PI / 180;
const RATES = [1, 10, 60];
const $ = (s) => document.querySelector(s);
const BASE = import.meta.env.BASE_URL;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'), jsMSCTranscoder: ktx2('msc_basis_transcoder.js'), wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'), wasmZSTDDecoder: ktx2('zstddec.wasm'),
};

const canvas = $('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1);
scene.skipPointerMovePicking = true;
// The sky is drawn first (group 0), everything else over it.
scene.onNewMeshAddedObservable.add((m) => { if (!m.renderingGroupId && m.name !== 'sky' && m.name !== 'stars') m.renderingGroupId = 1; });
const camera = new FreeCamera('camera', STAND.add(new Vector3(0, EYE, 0)), scene);
camera.minZ = 0.1;
camera.maxZ = 60000;
camera.inputs.clear();

const sky = createSky(scene);
const materials = createMaterials(scene);

// ---- the moment
const state = { t: TOUR[0].t, rate: 1, playing: true, glasses: false, low: 0, big: 1, names: false, look: 'statues', card: 'tour', step: 0 };
const eased = { low: 0, big: 1, glasses: 0 };
let e = eclipse(state.t);
let jumped = true;
let rig = null;
const inXr = () => !!rig?.inXr();

/** The Sun's place when brought down: over the gap between the statues. */
const OVER = Math.atan2(FACE.x - STAND.x, FACE.z - STAND.z);
const LOW_ALT = 27 * DEG;
/** Beside the sheet under the tree. */
const UNDER = SHEET.add(STAND.subtract(FACE).normalize().scale(1.9));
UNDER.y = 0;

/** Which way something is, from where you stand. */
function direction(what) {
  if (what === 'sun' || what === 'planets') {
    if (state.low) return new Vector3(Math.sin(OVER) * Math.cos(LOW_ALT), Math.sin(LOW_ALT), Math.cos(OVER) * Math.cos(LOW_ALT));
    return new Vector3(...e.sun);
  }
  if (what === 'tree') return new Vector3(SHEET.x, 0.15, SHEET.z).subtract(new Vector3(UNDER.x, EYE, UNDER.z)).normalize();
  if (what === 'shadow') return new Vector3(Math.sin(OVER), Math.sin(17 * DEG), Math.cos(OVER)).normalize();
  if (what === 'behind') return new Vector3(-Math.sin(OVER), 0.1, -Math.cos(OVER)).normalize();
  return new Vector3(Math.sin(OVER), Math.sin(9.5 * DEG), Math.cos(OVER)).normalize();
}
/** How wide to look at it, for a flat screen (radians, top to bottom). */
const WIDE = { statues: 0.78, shadow: 0.95, sun: 0.80, tree: 0.62, planets: 1.0, behind: 0.9 };

// ---- the flat screen's view
const view = { yaw: OVER, pitch: 0, fov: 0.8, toYaw: OVER, toPitch: 0, toFov: 0.8 };
const portrait = () => canvas.clientHeight > canvas.clientWidth;
function aim(now = false) {
  const d = direction(state.look), tall = portrait();
  const open = stage.isOpen;
  let fov = WIDE[state.look] ?? 0.8;
  if (tall) fov = state.look === 'sun' && state.big > 1 ? 0.95 : Math.min(1.35, fov * 1.65);
  if (state.look === 'tree') fov = tall ? 1.2 : 0.8;
  view.toFov = fov;
  const aside = open && !tall && canvas.clientWidth > 800 ? Math.atan((215 / canvas.clientWidth) * 2 * Math.tan(fov / 2) * (canvas.clientWidth / canvas.clientHeight)) : 0;
  let pitch = -Math.asin(clamp(d.y, -1, 1));
  // With the Sun over the statues, both in view.
  if (state.look === 'sun' && state.low) pitch += tall ? 0.10 : 0.12;
  if (tall && open) pitch += 0.17 * fov;
  view.toPitch = clamp(pitch, -1.55, 1.4);
  view.toYaw = Math.atan2(d.x, d.z) - aside / Math.max(0.35, Math.cos(view.toPitch));
  // A tall screen has room for one statue.
  if (tall && state.look === 'statues') view.toYaw += 14 * DEG;
  if (view.toPitch < -1.2) view.toYaw = Math.atan2(d.x, d.z);
  while (view.toYaw - view.yaw > Math.PI) view.yaw += 2 * Math.PI;
  while (view.yaw - view.toYaw > Math.PI) view.yaw -= 2 * Math.PI;
  if (now) Object.assign(view, { yaw: view.toYaw, pitch: view.toPitch, fov: view.toFov });
}
const pointers = new Map();
let pinch = 0, down = null, walkTo = null;
canvas.addEventListener('pointerdown', (ev) => {
  pointers.set(ev.pointerId, ev);
  canvas.setPointerCapture(ev.pointerId);
  pinch = 0;
  down = pointers.size === 1 ? { x: ev.clientX, y: ev.clientY, at: performance.now(), id: ev.pointerId } : null;
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (ev) => {
  pointers.delete(ev.pointerId);
  pinch = 0;
  if (n === 'pointerup' && down?.id === ev.pointerId && !inXr() && performance.now() - down.at < 350 && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 8) {
    // A tap on the ground walks there.
    const r = canvas.getBoundingClientRect();
    const ray = scene.createPickingRay((ev.clientX - r.left) * (engine.getRenderWidth() / r.width), (ev.clientY - r.top) * (engine.getRenderHeight() / r.height), null, camera);
    if (ray.direction.y < -0.03) {
      const k = -ray.origin.y / ray.direction.y;
      if (k < 45) walkTo = { x: ray.origin.x + ray.direction.x * k, z: ray.origin.z + ray.direction.z * k };
    }
  }
  down = null;
});
canvas.addEventListener('pointermove', (ev) => {
  const was = pointers.get(ev.pointerId);
  if (!was || inXr()) return;
  pointers.set(ev.pointerId, ev);
  if (pointers.size > 1) {
    const [a, b] = [...pointers.values()];
    const gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) zoomBy(pinch / gap);
    pinch = gap;
    return;
  }
  const k = camera.fov / canvas.clientHeight;
  view.yaw = view.toYaw -= ((ev.clientX - was.clientX) * k) / Math.max(0.35, Math.cos(view.pitch));
  view.pitch = view.toPitch = clamp(view.pitch - (ev.clientY - was.clientY) * k, -1.56, 1.4);
});
onPhoneTurn((yaw, pitch) => {
  if (inXr()) return;
  view.yaw = view.toYaw += yaw;
  view.pitch = view.toPitch = clamp(view.pitch - pitch, -1.56, 1.4);
});
const zoomBy = (k) => { view.toFov = clamp(view.toFov * k, 0.02, 1.4); };
canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); zoomBy(Math.exp(clamp(ev.deltaY, -80, 80) * 0.0022)); }, { passive: false });
const keys = new Set();
addEventListener('keydown', (ev) => {
  if (ev.target.closest?.('button, input')) return;
  keys.add(ev.key.toLowerCase());
  if (ev.key === ' ') { ev.preventDefault(); playPause(); }
  else if (ev.key === 'g') setGlasses(!state.glasses);
  else if (ev.key === '+' || ev.key === '=') zoomBy(0.8);
  else if (ev.key === '-') zoomBy(1.25);
});
addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
function walk(dt) {
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  let dx = 0, dz = 0;
  const p = camera.position;
  if (f || r) {
    walkTo = null;
    const s = (keys.has('shift') ? 6 : 2.4) * dt / Math.hypot(f, r), sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
    dx = (sy * f + cy * r) * s;
    dz = (cy * f - sy * r) * s;
  } else if (walkTo) {
    dx = walkTo.x - p.x;
    dz = walkTo.z - p.z;
    const l = Math.hypot(dx, dz);
    if (l < 0.08) { walkTo = null; return; }
    const s = Math.min(l, Math.max(1.5, Math.min(5, l * 1.4)) * dt) / l;
    dx *= s; dz *= s;
  } else return;
  if (free(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
  else if (free(p.x + dx, p.z)) p.x += dx;
  else if (free(p.x, p.z + dz)) p.z += dz;
  else walkTo = null;
}

// ---- moving through time
let jumping = false;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function jump(to, { instant = false } = {}) {
  if (jumping) return;
  const apply = () => {
    if (to.t !== undefined) state.t = clamp(to.t, START, END);
    if (to.rate !== undefined) { state.rate = to.rate || state.rate; state.playing = to.rate > 0; }
    for (const k of ['low', 'big', 'glasses', 'look']) if (to[k] !== undefined) state[k] = to[k];
    state.names = !!to.names;
    Object.assign(eased, { low: state.low, big: state.big, glasses: +state.glasses });
    jumped = true;
    if (!inXr()) {
      const p = to.at === 'tree' ? UNDER : STAND;
      camera.position.set(p.x, EYE, p.z);
      aim(true);
    }
    stage.render();
    readout(true);
  };
  if (instant) return apply();
  jumping = true;
  try {
    if (inXr()) {
      // In a headset, through a blink: to the sheet under the tree and back, or where you are. Either way it ends up in front of you.
      const h = rig.headPosition(), f = rig.headForward(), y = rig.camera.position.y;
      const under = to.at === 'tree', was = state.under;
      state.under = under;
      const p = under ? UNDER : was || Math.hypot(h.x - STAND.x, h.z - STAND.z) > 60 ? STAND : new Vector3(h.x, 0, h.z);
      if (to.look) Object.assign(state, { look: to.look, low: to.low ?? state.low });
      const d = under ? SHEET.subtract(UNDER) : to.look ? direction(to.look) : f;
      await rig.moveTo(new Vector3(p.x, 0, p.z), new Vector3(p.x + d.x * 10, y, p.z + d.z * 10), apply);
      settle = 4;
    } else {
      $('.black').classList.add('on');
      await wait(230);
      apply();
      await wait(60);
      $('.black').classList.remove('on');
    }
  } finally {
    jumping = false;
  }
}
function playPause() {
  if (!state.playing && state.t >= END - 1) state.t = START;
  state.playing = !state.playing;
  stage.render();
  readout(true);
}
function setRate(by = 0) {
  const i = RATES.indexOf(state.rate);
  state.rate = RATES[by ? clamp(i + by, 0, RATES.length - 1) : (i + 1) % RATES.length];
  state.playing = true;
  stage.render();
  readout(true);
}
const rateText = () => (!state.playing ? 'Paused' : state.rate === 1 ? 'Real time' : `${state.rate}x speed`);
function seek(t) {
  if (Math.abs(t - state.t) > 20) jumped = true;
  state.t = clamp(t, START, END);
}
function moment(by) {
  const i = by > 0 ? MOMENTS.findIndex((m) => m.t > state.t + 5) : MOMENTS.findLastIndex((m) => m.t < state.t - 12);
  if (i >= 0) toMoment(MOMENTS[i]);
}
function toMoment(m) {
  stage.close();
  return jump(m);
}
function setGlasses(on) { state.glasses = on; stage.render(); readout(true); }
function setLow(on) {
  state.low = on ? 1 : 0;
  if (!inXr()) { state.look = 'sun'; aim(); }
  stage.render();
}
function setBig(on) { state.big = on ? 10 : 1; stage.render(); }
function face(what) {
  state.look = what;
  aim();
  stage.render();
}

// ---- words
function toStep(i) {
  state.step = i;
  state.card = 'tour';
  stage.show();
  jump({ names: false, ...TOUR[i] });
}
function content() {
  if (state.card === 'moments') {
    return {
      kicker: 'Jump to', title: 'Moments of the eclipse', body: 'The times are Luxor\'s own.', target: null,
      choices: MOMENTS.map((m) => act(`${m.name}, ${clock(m.t, false)}`, () => toMoment(m))),
      actions: [act('Tour', () => toStep(state.step), { primary: true })],
    };
  }
  if (state.card === 'about') return { ...ABOUT, target: null, actions: [act('The real one', () => openCard('real')), act('Tour', () => toStep(state.step), { primary: true })] };
  if (state.card === 'real') return { ...REAL, target: null, actions: [act('About', () => openCard('about')), act('Tour', () => toStep(state.step), { primary: true })] };
  const s = TOUR[state.step];
  return {
    kicker: s.kicker, title: s.title, body: s.body, fact: s.fact, target: null,
    actions: [
      act('Back', () => toStep(state.step - 1), { disabled: state.step === 0 }),
      state.step < TOUR.length - 1 ? act(state.step ? 'Next' : 'Start', () => toStep(state.step + 1), { primary: true }) : act('The real one', () => openCard('real'), { primary: true }),
    ],
  };
}
function openCard(card) {
  if (stage.isOpen && state.card === card) return stage.close();
  state.card = card;
  stage.show();
  if (!inXr()) aim();
}
const bar = () => [
  act(state.playing ? 'Pause' : 'Play', playPause, { primary: true }),
  act(state.rate === 1 ? 'Real time' : `${state.rate}x`, () => setRate(0)),
  act('Glasses', () => setGlasses(!state.glasses), { pressed: state.glasses }),
  act('Lower the Sun', () => setLow(!state.low), { pressed: !!state.low }),
  act('Sun 10x', () => setBig(state.big === 1), { pressed: state.big > 1 }),
  act('Names', () => { state.names = !state.names; stage.render(); }, { pressed: state.names }),
  act('Moments', () => openCard('moments')),
  act('Tour', () => openCard('tour')),
  act('About', () => openCard('about')),
];
const tools = () => [
  act('Moments', () => { state.card = 'moments'; stage.show(); }),
  act('Tour', () => { state.card = 'tour'; stage.show(); }),
  act('About', () => { state.card = 'about'; stage.show(); }),
];

let settle = 0;
let site = null;
const stage = createStage({
  code: 'ecl', scene, engine, content, bar, tools,
  hint: () => 'Drag to look, scroll to zoom, WASD or tap to walk',
  xr: () => ({ floorMeshes: [site.floor], foveation: 0.5, start: { position: STAND.clone(), lookAt: FACE.clone() } }),
  clip: { minZ: 0.1, maxZ: 60000 },
  card: { width: 0.9, height: 0.74 },
  onEnter(r) { rig = r; settle = 8; },
  onExit() { state.under = false; desk.hide(); glasses.hide(); aim(true); },
  onXrFrame(r) {
    if (settle > 0 && --settle === 0) placeDesk();
    glasses.update(r);
  },
  stats: () => ({ t: Math.round(state.t) }),
});
function placeDesk() {
  const h = rig.headPosition(), f = rig.headForward();
  const yaw = Math.atan2(f.x, f.z);
  desk.place(h, yaw);
  glasses.place(h, yaw);
}

const desk = createDesk(scene, {
  play: playPause, rate: () => setRate(0), step: moment, seekLine: (x) => seek(fromLine(x)),
  glasses: () => setGlasses(!state.glasses), low: () => setLow(!state.low), big: () => setBig(state.big === 1),
  here: placeDesk,
});
const glasses = createGlasses(scene, { wear: (on) => { if (on !== state.glasses) setGlasses(on); } });
const patches = createPatches(scene);

// ---- the time line: totality takes up a third of it
const MARKS = [[0, START], [0.3, TOTAL.from - 150], [0.36, TOTAL.from - 30], [0.64, TOTAL.to + 30], [0.7, TOTAL.to + 150], [1, END]];
const toLine = (t) => { for (let i = 1; i < MARKS.length; i++) { const [x0, t0] = MARKS[i - 1], [x1, t1] = MARKS[i]; if (t <= t1) return x0 + ((x1 - x0) * (t - t0)) / (t1 - t0); } return 1; };
const fromLine = (x) => { for (let i = 1; i < MARKS.length; i++) { const [x0, t0] = MARKS[i - 1], [x1, t1] = MARKS[i]; if (x <= x1) return t0 + ((t1 - t0) * (x - x0)) / (x1 - x0); } return END; };
const slider = $('.time input');
slider.addEventListener('input', () => { seek(fromLine(Number(slider.value))); readout(true); });
for (const m of MOMENTS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.name = m.name;
  b.setAttribute('aria-label', m.name);
  b.style.left = `${toLine(m.t) * 100}%`;
  b.addEventListener('click', () => toMoment(m));
  $('.ticks').append(b);
}

/** A guess at the air's temperature: 41 degrees, falling by about 6, some minutes behind the light. */
const warmth = new Float32Array(400);
{
  let w = 41;
  for (let i = 0; i < 400; i++) {
    const t = START + ((END - START) * i) / 399;
    const l = eclipse(t).light[1];
    w += (41 - 6.4 * (1 - l) - w) * (1 - Math.exp(-(END - START) / 399 / 700));
    warmth[i] = w;
  }
}
const airAt = (t) => { const x = clamp(((t - START) / (END - START)) * 399, 0, 398.99), i = Math.floor(x); return warmth[i] + (warmth[i + 1] - warmth[i]) * (x - i); };
const left = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.floor(s) % 60).padStart(2, '0')} s` : `${Math.ceil(s)} s`);
function stateText(short = false) {
  const t = state.t;
  if (t < CONTACT.C1) return 'Before the Moon';
  if (t < TOTAL.from) return TOTAL.from - t < 1800 ? `${short ? '' : 'Totality '}in ${left(TOTAL.from - t)}` : 'Part covered';
  if (t < TOTAL.to) return `Totality: ${left(TOTAL.to - t)} left`;
  if (t < CONTACT.C4) return 'Part covered';
  return 'All over';
}
let readAt = 0;
function readout(now = false) {
  const at = performance.now();
  if (!now && at - readAt < (inXr() ? 300 : 120)) return;
  readAt = at;
  const covered = e.total ? '100%' : `${Math.min(99.9, e.covered * 100).toFixed(e.covered > 0.99 ? 1 : 0)}%`;
  const lightLeft = e.total ? 'like deep dusk' : light.bright > 0.1 ? `${Math.min(100, Math.round(e.flux * 100))}%` : e.flux > 0.001 ? `${(e.flux * 100).toFixed(1)}%` : 'under 0.1%';
  const air = airAt(state.t), airText = `${Math.round(air)} °C (${Math.round(air * 1.8 + 32)} °F)`;
  const d = { t: state.t, clock: clock(state.t), state: stateText(), covered, light: lightLeft, air: airText, rate: rateText(), playing: state.playing, x: toLine(state.t), glasses: state.glasses, low: !!state.low, big: state.big > 1, safe: e.total || state.glasses || !e.covered };
  if (inXr()) return desk.set(d);
  $('[data-clock]').textContent = d.clock;
  $('[data-state]').textContent = d.state;
  $('[data-covered]').textContent = covered;
  $('[data-light]').textContent = lightLeft;
  $('[data-air]').textContent = airText;
  if (document.activeElement !== slider || state.playing) slider.value = d.x;
}

const HEAD = new Vector3();
const across = [1, 0];
let bandAt = 0, bare = false;
scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
  if (state.playing && !jumping) {
    state.t += state.rate * dt;
    // Sped up, it slows by itself for the part that matters.
    const gap = state.t < TOTAL.from ? TOTAL.from - state.t : 0;
    if (state.rate > 1 && gap > 0 && gap < 90 && state.t - state.rate * dt < TOTAL.from) { state.rate = 1; stage.render(); }
    if (state.t >= END) { state.t = END; state.playing = false; stage.render(); }
  }
  e = eclipse(state.t);
  // In a headset the sky's light is worked out over eight frames, unless time has leapt.
  measure(e, inXr() && !jumped ? 0.125 : 1);
  // Through the glasses there's nothing but the Sun, so nothing else is drawn.
  if (site && bare !== eased.glasses > 0.5) { bare = !bare; for (const m of site.seen) m.setEnabled(!bare); materials.refresh(); }

  const k = 1 - Math.exp(-dt * 4);
  eased.low += (state.low - eased.low) * k;
  eased.big += (state.big - eased.big) * k;
  eased.glasses += (+state.glasses - eased.glasses) * (1 - Math.exp(-dt * 9));
  if (!inXr()) {
    const q = 1 - Math.exp(-dt * 5);
    view.yaw += (view.toYaw - view.yaw) * q;
    view.pitch += (view.toPitch - view.pitch) * q;
    view.fov += (view.toFov - view.fov) * q;
    camera.rotation.set(view.pitch, view.yaw, 0);
    camera.fov = view.fov;
    walk(dt);
  }
  const cam = scene.activeCamera ?? camera;
  HEAD.copyFrom(cam.globalPosition);

  // Shadow bands: thin ripples for the last and first two minutes of sunlight, along the crescent.
  const b = e.beads[0];
  if (b) { const l = Math.hypot(b[0], b[1]) || 1; across[0] = (e.east[0] * b[0] + e.north[0] * b[1]) / l; across[1] = (e.east[2] * b[0] + e.north[2] * b[1]) / l; const n = Math.hypot(...across) || 1; across[0] /= n; across[1] /= n; }
  bandAt += dt * 2.2;
  const strength = e.total ? 0 : 0.17 * smooth(0.02, 0.004, e.flux) * smooth(0, 2e-5, e.flux);
  const exposure = materials.update(e, dt, { head: HEAD, glasses: eased.glasses > 0.5 ? 1 : 0, jump: jumped, bandStrength: strength, bandAcross: across, bandAt });
  sky.update(e, {
    exposure, glasses: eased.glasses > 0.5 ? 1 : 0, big: eased.big, low: eased.low < 0.001 ? 0 : eased.low > 0.999 ? 1 : eased.low,
    azimuth: OVER, altitude: LOW_ALT, bright: light.bright, head: HEAD, cam, names: state.names,
    label: inXr() ? 0.032 : (32 / canvas.clientHeight) * 2 * Math.tan(camera.fov / 2),
    scale: inXr() ? 1.5 : Math.max(1, engine.getRenderHeight() / 1000),
  });
  patches.update(e, exposure, eased.glasses > 0.5);
  jumped = false;
  readout();
});

engine.runRenderLoop(() => scene.render());
addEventListener('resize', () => { if (!inXr()) aim(true); });
const ready = createSite(scene, materials, (f) => stage.progress(`${Math.round(f * 100)}%`)).then((s) => {
  site = s;
  patches.build();
});
stage.start(ready).then(() => {
  rig = stage.rig;
  aim(true);
  $('.now').hidden = false;
  $('.time').hidden = false;
});

window.__vr = { scene, engine, stage, state, view, jump, sky, materials, light, TOTAL, CONTACT, camera, toStep, get e() { return e; }, get site() { return site; },
  /** Faces a compass bearing and height in degrees, with a field of view. */
  look(az, el, fov = 45) { Object.assign(view, { yaw: az * DEG, toYaw: az * DEG, pitch: -el * DEG, toPitch: -el * DEG, fov: fov * DEG, toFov: fov * DEG }); },
  bare() { stage.close(); for (const s of ['.card', '.bar', '.now', '.top']) $(s).style.display = 'none'; },
};

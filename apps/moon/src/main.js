import { Color3, Color4, DirectionalLight, Engine, FreeCamera, HemisphericLight, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { createConsole } from './console.js';
import { MOMENTS, TOUR } from './content.js';
import { END, KM_PER_MILE, START, clamp, clock, flight, smooth } from './flight.js';
import { createOrion } from './orion.js';
import { createSky } from './sky.js';
import { onPhoneTurn } from '@vrtor/xr-shell';

const EYE = 1.6;
const RATES = [1, 60, 300, 1200, 3600];
const LENSES = [1, 3, 8];
const DEG = Math.PI / 180;
const $ = (s) => document.querySelector(s);

const canvas = $('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1);
// The sky is drawn first (group 0); everything else over it, whatever its depth.
scene.onNewMeshAddedObservable.add((m) => { if (!m.renderingGroupId) m.renderingGroupId = 1; });

const camera = new FreeCamera('camera', new Vector3(0, EYE, 0), scene);
camera.minZ = 0.1;
camera.maxZ = 20000;
camera.inputs.clear();

// ---- what's near: the sky's frame of reference, and what keeps still in a headset
const sky = createSky(scene);
const sunLight = new DirectionalLight('sun', new Vector3(-1, 0, 0), scene);
sunLight.autoUpdateExtends = true;
const orion = createOrion(scene, sunLight);
orion.root.position.set(-18.5, EYE - 6.2, 13.5);
orion.root.rotation.set(-0.10, 0.78, 0.35);
const moonLight = new HemisphericLight('moonlight', new Vector3(0, 0, 1), scene);
moonLight.groundColor = Color3.Black();
moonLight.specular = Color3.Black();

const deck = new TransformNode('deck', scene);
{
  const dark = new StandardMaterial('deck', scene);
  dark.disableLighting = true;
  dark.emissiveColor = new Color3(0.035, 0.037, 0.042);
  dark.alpha = 0.85;
  const line = new StandardMaterial('deck-line', scene);
  line.disableLighting = true;
  line.emissiveColor = new Color3(0.55, 0.38, 0.08);
  const disc = MeshBuilder.CreateDisc('deck', { radius: 0.95, tessellation: 64 }, scene);
  disc.rotation.x = Math.PI / 2;
  disc.material = dark;
  const rim = MeshBuilder.CreateTorus('deck-rim', { diameter: 1.9, thickness: 0.018, tessellation: 96 }, scene);
  rim.material = line;
  for (const m of [disc, rim]) { m.parent = deck; m.isPickable = false; }
  deck.setEnabled(false);
}

// ---- time
let sharpened = false;
const state = { t: TOUR[0].t, rate: 60, playing: true, zoom: 1, look: 'moon', names: false, step: 0, card: 'tour', lensAim: null };
let f = flight(state.t);
let jumped = true;
let rig = null;

/** Where something is: a unit vector from the visitor. */
function direction(what) {
  if (what === 'earth') {
    // Near the Moon's edge, the place on the edge where Earth goes or comes; elsewhere, Earth.
    const e = f.eDir;
    if (f.eAng < f.limb * 2 && state.zoom > 1) {
      const k = Math.hypot(e[0], e[1]) || 1;
      const a = f.limb + 0.55 * DEG;
      return new Vector3((Math.sin(a) * e[0]) / k, (Math.sin(a) * e[1]) / k, Math.cos(a));
    }
    return new Vector3(...e);
  }
  if (what === 'terminator') {
    // Where day meets night, at the middle of what shows.
    const s = f.sunFromMoon, k = -s[2];
    const p = new Vector3(-s[0] * k, -s[1] * k, -1 - s[2] * k).normalize().scaleInPlace(1737.4 / f.d);
    return p.add(new Vector3(0, 0, 1)).normalize();
  }
  if (what === 'sun') return new Vector3(...f.sDir);
  if (what === 'orion') return orion.root.position.subtract(new Vector3(0, EYE, 0)).normalize();
  return new Vector3(0, 0, 1);
}

// ---- the flat screen's view: drag to look, scroll or pinch to zoom
const view = { yaw: 0, pitch: 0, fov: 0.8, toYaw: 0, toPitch: 0, toFov: 0.8, follow: true };
const portrait = () => engine.getRenderHeight() > engine.getRenderWidth();
const baseFov = () => (portrait() ? (stage.isOpen ? 1.45 : 1.05) : 0.78);
/** Faces what state.look names, beside or above the card. */
function aim() {
  const d = direction(state.look);
  const cardOpen = stage.isOpen;
  view.toFov = baseFov() / (portrait() ? Math.max(1, state.zoom * 0.7) : state.zoom);
  const tall = portrait();
  const aside = cardOpen && !tall && engine.getRenderWidth() > 1000 * Math.min(2, devicePixelRatio) ? 0.10 * view.toFov * engine.getAspectRatio(camera) : 0;
  view.toYaw = Math.atan2(d.x, d.z) - aside;
  view.toPitch = -Math.asin(clamp(d.y, -1, 1)) + (tall ? (cardOpen ? 0.235 : 0.02) : 0.03) * view.toFov;
  while (view.toYaw - view.yaw > Math.PI) view.yaw += 2 * Math.PI;
  while (view.yaw - view.toYaw > Math.PI) view.yaw -= 2 * Math.PI;
}
const pointers = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => { pointers.set(e.pointerId, e); canvas.setPointerCapture(e.pointerId); pinch = 0; });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => { pointers.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId);
  if (!was || rig?.inXr()) return;
  pointers.set(e.pointerId, e);
  view.follow = false;
  if (pointers.size > 1) {
    const [a, b] = [...pointers.values()];
    const gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) zoomBy(pinch / gap);
    pinch = gap;
    return;
  }
  const k = camera.fov / canvas.clientHeight;
  view.yaw = view.toYaw -= (e.clientX - was.clientX) * k;
  view.pitch = view.toPitch = clamp(view.pitch - (e.clientY - was.clientY) * k, -1.5, 1.5);
});
onPhoneTurn((yaw, pitch) => {
  if (rig?.inXr()) return;
  view.follow = false;
  view.yaw = view.toYaw += yaw;
  view.pitch = view.toPitch = clamp(view.pitch - pitch, -1.5, 1.5);
});
function zoomBy(k) {
  view.toFov = clamp(view.toFov * k, 0.015, 1.5);
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomBy(Math.exp(clamp(e.deltaY, -80, 80) * 0.0022));
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button, input')) return;
  const turn = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (turn) {
    view.follow = false;
    view.toYaw += turn[0] * view.toFov * 0.12;
    view.toPitch = clamp(view.toPitch + turn[1] * view.toFov * 0.12, -1.5, 1.5);
  } else if (e.key === ' ') { e.preventDefault(); playPause(); }
  else if (e.key === '+' || e.key === '=') zoomBy(0.8);
  else if (e.key === '-') zoomBy(1.25);
});

// ---- moving through time
const inXr = () => !!rig?.inXr();
let jumping = false;
/** To another moment, through a blink. */
async function jump(to, { instant = false } = {}) {
  const apply = () => {
    const { t, rate, zoom = 1, look = 'moon' } = to;
    if (t !== undefined) state.t = clamp(t, START, END);
    if (rate !== undefined) {
      state.playing = rate > 0;
      if (rate > 0) state.rate = rate;
    }
    state.zoom = zoom;
    state.look = look;
    if (to.names !== undefined) state.names = to.names;
    f = flight(state.t);
    jumped = true;
    state.lensAim = zoom > 1 ? direction(look) : null;
    view.follow = true;
    aim();
    view.yaw = view.toYaw;
    view.pitch = view.toPitch;
    view.fov = view.toFov;
    stage.render();
    readout(true);
  };
  // The same moment, another way to face: just turn.
  const near = to.t === undefined || Math.abs(to.t - state.t) < 0.5;
  if (instant) return apply();
  if (near && !inXr() && (to.zoom ?? 1) === state.zoom) {
    const { yaw, pitch, fov } = view;
    apply();
    Object.assign(view, { yaw, pitch, fov });
    return;
  }
  if (near && inXr() && (to.zoom ?? 1) === state.zoom) return apply();
  if (jumping) return;
  jumping = true;
  try {
    if (inXr()) {
      const h = rig.headPosition();
      const eye = rig.camera.position.y;
      await rig.moveTo(new Vector3(h.x, 0, h.z), new Vector3(h.x, eye, h.z + 10), () => { apply(); }, { eyeHeight: eye });
    } else {
      $('.black').classList.add('on');
      await new Promise((r) => setTimeout(r, 240));
      apply();
      $('.black').classList.remove('on');
    }
  } finally {
    jumping = false;
  }
}
function playPause() {
  if (!state.playing && state.t >= END - 0.1) state.t = START;
  state.playing = !state.playing;
  stage.render();
  readout(true);
}
function setRate(by) {
  const i = RATES.findIndex((r) => r >= state.rate);
  const n = by === 0 ? (i + 1) % RATES.length : clamp(i + by, 0, RATES.length - 1);
  state.rate = RATES[n];
  state.playing = true;
  stage.render();
  readout(true);
}
const rateText = () => (!state.playing ? 'Paused' : state.rate === 1 ? 'Real time' : `${state.rate}x`);
function seek(t) {
  state.t = clamp(t, START, END);
  f = flight(state.t);
  jumped = true;
}
function moment(by) {
  const list = MOMENTS.map((m) => m.from);
  const i = by > 0 ? list.findIndex((t) => t > state.t + 4) : list.findLastIndex((t) => t < state.t - 4);
  if (i >= 0) toMoment(MOMENTS[i]);
}
const toMoment = (m) => {
  stage.close();
  return jump({ t: m.from, rate: m.rate, zoom: m.zoom, look: m.look });
};
function lens() {
  const i = LENSES.findIndex((z) => z >= state.zoom);
  const zoom = LENSES[(i + 1) % LENSES.length];
  if (inXr()) return jump({ t: state.t, zoom, look: f.eAng < f.limb * 1.6 && f.eAng > f.limb * 0.7 ? 'earth' : 'moon', names: state.names });
  state.zoom = zoom;
  view.toFov = baseFov() / zoom;
  stage.render();
}
function toggleNames() {
  state.names = !state.names;
  stage.render();
}

// ---- words
const toStep = (i) => {
  state.step = i;
  state.card = 'tour';
  jump({ names: false, ...TOUR[i] });
  stage.show();
};
function content() {
  if (state.card === 'moments') {
    return {
      kicker: 'Jump to', title: 'Moments of the flyby', body: 'Times are US Eastern, 6 April 2026.', target: null,
      choices: MOMENTS.map((m) => act(`${m.name}, ${clock(m.t).replace(/^Apr \d, /, '').replace(' EDT', '')}`, () => toMoment(m))),
      actions: [act('Tour', () => toStep(state.step), { primary: true })],
    };
  }
  const s = TOUR[state.step];
  return {
    ...s, target: null,
    actions: [
      act('Back', () => toStep(state.step - 1), { disabled: state.step === 0 }),
      state.step < TOUR.length - 1 ? act(state.step ? 'Next' : 'Start the tour', () => toStep(state.step + 1), { primary: true }) : act('Explore', () => stage.close(), { primary: true }),
    ],
  };
}
const openCard = (card) => {
  if (stage.isOpen && state.card === card) return stage.close();
  state.card = card;
  stage.show();
};
const bar = () => [
  act(state.playing ? 'Pause' : 'Play', playPause, { primary: true }),
  act(state.rate === 1 ? 'Real time' : `${state.rate}x`, () => setRate(0)),
  act('Moments', () => openCard('moments')),
  act('Tour', () => openCard('tour')),
  act(state.look === 'earth' ? 'Face the Moon' : 'Face Earth', () => { jump({ look: state.look === 'earth' ? 'moon' : 'earth', zoom: state.zoom, names: state.names }); }),
  act(`Lens ${state.zoom}x`, lens),
  act('Names', toggleNames, { pressed: state.names }),
];
const tools = () => [
  act('Moments', () => { state.card = 'moments'; stage.show(); }),
  act('Tour', () => { state.card = 'tour'; stage.show(); }),
  act(state.names ? 'Hide names' : 'Names', toggleNames),
];

const stage = createStage({
  code: 'moon', scene, engine, content, bar, tools,
  hint: () => 'Drag to look, scroll to zoom',
  xr: () => ({ floorMeshes: [], start: { position: Vector3.Zero(), lookAt: new Vector3(0, EYE, 10) }, walk: false }),
  clip: { minZ: 0.05, maxZ: 20000 },
  follow: false,
  card: { width: 0.9, height: 0.7 },
  onEnter(r) {
    rig = r;
    deck.setEnabled(true);
    settle = 8;
  },
  onExit() {
    deck.setEnabled(false);
    desk.hide();
    aim();
  },
  onXrFrame() {
    if (settle > 0 && --settle === 0) desk.place(rig.headPosition());
  },
  stats: () => ({ t: Math.round(state.t), sharp: sky.isSharp }),
});
let settle = 0;
// The card stands to the right of the Moon, not over it.
const place = stage.panel.place.bind(stage.panel);
stage.panel.place = (head, forward, target, options) => {
  const yaw = 36 * DEG;
  const there = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const away = Vector3.Dot(there, forward) < Math.cos(75 * DEG);
  place(head, away ? forward : there, target, options);
};
const desk = createConsole(scene, { play: playPause, slower: () => setRate(-1), faster: () => setRate(1), step: moment, seek, lens, names: toggleNames });

// ---- the readouts
const slider = $('.time input');
slider.min = START;
slider.max = END;
slider.value = state.t;
slider.addEventListener('input', () => { seek(Number(slider.value)); readout(true); });
for (const m of MOMENTS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.name = m.name;
  b.setAttribute('aria-label', m.name);
  b.style.left = `${((m.t - START) / (END - START)) * 100}%`;
  b.addEventListener('click', () => toMoment(m));
  $('.ticks').append(b);
}
const n0 = (x) => Math.round(x).toLocaleString('en-US');
const both = (km) => `${n0(km / KM_PER_MILE)} mi (${n0(km)} km)`;
let readAt = 0;
function readout(now = false) {
  const at = performance.now();
  if (!now && at - readAt < (inXr() ? 400 : 100)) return;
  readAt = at;
  const moonDeg = (2 * f.limb) / DEG, earthDeg = (2 * f.eRad) / DEG;
  const d = {
    t: state.t, playing: state.playing, zoom: state.zoom, rateText: rateText(),
    moon: both(f.altitude), earth: both(f.earthAltitude),
    speed: `${n0((f.speed * 3600) / KM_PER_MILE)} mph past the Moon`,
    size: f.earthShows ? `Moon ${moonDeg.toFixed(0)}°, Earth ${earthDeg.toFixed(1)}° wide` : f.silent ? 'No signal: Earth is hidden' : '',
  };
  if (inXr()) return desk.set(d);
  $('[data-clock]').textContent = clock(state.t);
  const small = canvas.clientWidth <= 640;
  $('[data-moon]').textContent = small ? d.moon.replace(/ \(.*/, '') : d.moon;
  $('[data-earth]').textContent = small ? d.earth.replace(/ \(.*/, '') : d.earth;
  $('[data-speed]').textContent = `${n0((f.speed * 3600) / KM_PER_MILE)} mph`;
  $('[data-size]').textContent = f.earthShows ? `Moon ${moonDeg.toFixed(0)}°, Earth ${earthDeg.toFixed(1)}°` : `Moon ${moonDeg.toFixed(0)}°, Earth hidden`;
  if (document.activeElement !== slider || state.playing) slider.value = state.t;
}

scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
  if (state.playing) {
    state.t += (state.rate * dt) / 60;
    if (state.t >= END) {
      state.t = END;
      state.playing = false;
      stage.render();
    }
  }
  f = flight(state.t);

  if (!inXr()) {
    if (view.follow) aim();
    const k = 1 - Math.exp(-dt * 5);
    view.yaw += (view.toYaw - view.yaw) * k;
    view.pitch += (view.toPitch - view.pitch) * k;
    view.fov += (view.toFov - view.fov) * k;
    camera.rotation.set(view.pitch, view.yaw, view.roll ?? 0);
    camera.fov = view.fov;
  }
  const eye = scene.activeCamera ?? camera;
  sky.names.setEnabled(state.names);
  if (sharpened && (view.fov < 0.4 || state.zoom > 1)) sky.loadCloser();
  sky.update(f, {
    dt, head: eye.globalPosition, jump: jumped,
    // With sunlit Earth filling a lens, a camera stops down.
    exposure: state.look === 'earth' && state.zoom > 1 && f.earthShows > 0 ? 0.74 : 1,
    zoom: inXr() ? state.zoom : 1,
    aim: inXr() ? state.lensAim : null,
    label: inXr() ? 0.036 : ((portrait() ? 30 : 34) / canvas.clientHeight) * 2 * Math.tan(camera.fov / 2),
    points: inXr() ? 1.3 : Math.max(0.9, engine.getRenderHeight() / 1000),
  });
  jumped = false;

  // Sunlight on the ship, and moonlight while the Moon's lit side shows; by Earth and Moon alone in the eclipse.
  sunLight.direction.set(-f.sDir[0], -f.sDir[1], -f.sDir[2]);
  orion.face(new Vector3(...f.sDir));
  sunLight.intensity = 3.3 * f.sunShows;
  const lit = Math.max(0, (1 + f.sunFromMoon[2] * -1) / 2);
  moonLight.intensity = 0.03 + 0.04 * sky.dark + 0.5 * lit * smooth(0, 0.22, f.limb) * f.sunShows;
  orion.glass.emissiveColor.set(0.5, 0.36, 0.2).scaleInPlace(0.008 + 0.6 * sky.dark);
  readout();
});

engine.runRenderLoop(() => scene.render());
const ready = sky.load(() => stage.progress('The Moon is in sight'));
stage.start(ready).then(() => {
  rig = stage.rig;
  aim();
  Object.assign(view, { yaw: view.toYaw, pitch: view.toPitch, fov: view.toFov });
  $('.flight').hidden = false;
  $('.time').hidden = false;
  sky.loadSharp().then(() => { sharpened = true; }).catch((err) => console.warn('[moon] no sharp maps', err));
});

if (import.meta.env.DEV) {
  window.__moon = {
    state, view, scene, engine, sky, orion, flight, desk, readout,
    /** jump(minutes or step index words): __moon.jump({ t, zoom, look, names, rate }) at once, with the card closed. */
    jump(to) {
      stage.close();
      return jump({ rate: 0, ...to }, { instant: true });
    },
    tour: (i) => { state.step = i; state.card = 'tour'; stage.show(); jump({ names: false, ...TOUR[i], rate: 0 }, { instant: true }); },
    /** Faces azimuth and elevation in degrees, with a field of view in degrees. */
    look(az, el, fov = 45) {
      view.follow = false;
      Object.assign(view, { yaw: az * DEG, toYaw: az * DEG, pitch: -el * DEG, toPitch: -el * DEG, fov: fov * DEG, toFov: fov * DEG });
    },
    /** Aims at a place on the Moon (degrees east, north), the picture turned by `roll` degrees: to set beside a photograph. */
    face(lon, lat, fov = 5, roll = 0) {
      const lo = lon * DEG, la = lat * DEG;
      const b = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
      const p = [0, 1, 2].map((i) => b[0] * f.moonToBody[0][i] + b[1] * f.moonToBody[1][i] + b[2] * f.moonToBody[2][i]);
      const k = 1737.4 / f.d;
      const x = p[0] * k, y = p[1] * k, z = 1 + p[2] * k;
      this.look(Math.atan2(x, z) / DEG, Math.asin(y / Math.hypot(x, y, z)) / DEG, fov);
      view.roll = roll * DEG;
    },
    bare() { for (const s of ['.card', '.bar', '.flight', '.top']) $(s).style.display = 'none'; },
  };
}

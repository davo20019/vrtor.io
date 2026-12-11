// VRtor The universe (/uni): from the stars by the Sun out to the first light, one map you can fly through, take hold
// of, slice and light up. map.js is where you are in it; layers.js what there is; this is the page and the visit.
import { Color3, Color4, Engine, Quaternion, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { ABOUT, ARMS, FARTHEST, KINDS, PLACES, SAY, STEPS, TOUR } from './content.js';
import { count, left, lightYears, lookback, reach, setTable, then, yearsAgo } from './cosmos.js';
import { createMark, createRing } from './guide.js';
import { createHands } from './hands.js';
import { makeLabel } from './labels.js';
import { createLayers } from './layers.js';
import { createMap, ease, facing, NORTH, pitch, sky, smooth, yawBy } from './map.js';
import { pickPoint } from './pick.js';
import { createReadout } from './readout.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const canvas = $('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.003, 0.004, 0.008, 1);
scene.skipPointerMovePicking = true;
// The sky is drawn first (group 0); names and rings over it.
scene.onNewMeshAddedObservable.add((m) => { if (!m.renderingGroupId && !m.metadata?.sky) m.renderingGroupId = 1; });
const eye = new UniversalCamera('eye', new Vector3(0, 1.5, 0), scene);
eye.inputs.clear();
eye.minZ = 0.05;
eye.maxZ = 2000;
eye.fov = 0.9;

const map = createMap();
const layers = createLayers(scene, map);
const readout = createReadout(scene);
const tall = () => innerHeight > innerWidth;
const inXr = () => !!stage?.inXr();

const state = {
  step: 'stars', tour: 0, touring: true, page: 'tour', pick: null, names: true,
  /** 'off', 'ring' (a scale to judge by), 'shell' (light's shell lit up) or 'ride'. */
  light: 'ring', shellLy: 0, age: 30, ride: 0, slice: 'off', sliceAt: 0.5, ruler: false, loaded: false,
};

// ---------------------------------------------------------------- where to look from
const ORION = sky(83.8, -0.5), ASIDE = (() => {
  // 700 light years off, square to Orion, towards the celestial west.
  const o = Vector3.FromArray(ORION), n = Vector3.FromArray(NORTH);
  return Vector3.Cross(n, o).normalize().scaleInPlace(700).asArray();
})();
const V = (x, y, z) => new Vector3(x, y, z);
/** In front of you: to the right of the card on a wide screen, above it on a phone, straight ahead in the headset. */
const ahead = (x, y, z) => (inXr() ? V(0, y - 0.1, z * 0.82) : tall() ? V(0, y + 0.2 * z, z) : V(x, y, z));
const roomy = (k = 1.7) => (tall() && !inXr() ? k : 1);
const fanTurn = (tip) => pitch(tip).multiply(facing(sky(193, 0), NORTH));
function viewOf(id) {
  switch (id) {
    case 'orion': return { focus: [0, 0, 0], scale: 3, at: V(0, 0, 0), turn: lookTo(ORION, [0.30, -0.02]) };
    case 'aside': {
      const to = ORION.map((x, i) => x * 720 - ASIDE[i]);
      return { focus: ASIDE, scale: 3, at: V(0, 0, 0), turn: lookTo(to, [0.2, 0.02]), seconds: 9 };
    }
    case 'age': return { focus: [0, 0, 0], scale: 19 * roomy(1.5), at: ahead(0.4, -0.15, 2.6), turn: pitch(-0.5).multiply(facing([0.3, 0, 1], [0, 1, 0])) };
    case 'milky': return { focus: [0, 0, 20000], scale: 33000 * roomy(1.9), at: ahead(0.55, -0.1, 2.9), turn: pitch(-0.62).multiply(yawBy(0.35)) };
    case 'near': {
      // Andromeda close by, and home far off behind it to the left; rolled so that its spiral shows.
      const m31 = layers.info.photos.find((g) => g.n.startsWith('Andromeda'));
      const at = ahead(0.75, -0.25, tall() ? 2.6 : 2.1), home = m31.p.map((x) => -x);
      const turn = towards(home, inXr() ? V(-0.62, 0.22, 0.75) : tall() ? V(-0.22, 0.3, 0.93) : V(-0.7, 0.24, 0.66), m31, at);
      return { focus: m31.p, scale: 4.2e5 * roomy(1.2), at, turn };
    }
    case 'virgo': return { focus: [0, 0, 0], scale: 5.5e7 * roomy(1.6), at: ahead(0.4, 0, 2.6), turn: pitch(-0.3).multiply(facing(sky(192, 18), [0.1, 1, 0.1])) };
    case 'web': return { focus: [0, 0, 0], scale: 7e9 * roomy(2.2), at: ahead(0.75, -0.05, 4.1), turn: fanTurn(-1.12) };
    case 'walls': return { focus: sky(192, 0.5, 1.0e9), scale: 8.5e8 * roomy(1.6), at: ahead(0.4, -0.1, 2.5), turn: fanTurn(-1.0) };
    case 'ruler': return { focus: sky(185, 0.5, 2.4e9), scale: 7.5e8 * roomy(1.6), at: ahead(0.45, 0, 2.6), turn: fanTurn(-1.15) };
    case 'edge': return { focus: [0, 0, 0], scale: 3.9e10 * roomy(1.7), at: ahead(0.6, 0, 3.4), turn: fanTurn(-0.75) };
    case 'stars': return { focus: [0, 0, 0], scale: 3, at: V(0, 0, 0), turn: map.turn };
    default: return {};
  }
}
/** The turn that puts map direction `f` ahead, celestial north up, and `[right, up]` (rad) off the middle of a flat screen. */
function lookTo(f, [right, up]) {
  const t = facing(f, NORTH);
  if (inXr()) return t;
  if (tall()) return pitch(-0.2).multiply(t);
  return yawBy(right).multiply(pitch(-up)).multiply(t);
}
/** The turn that puts map direction `f` along the room's `to`, rolled about it until galaxy `g`, at `at`, is seen most from above. */
function towards(f, to, g, at) {
  const a = Vector3.FromArray(f).normalize(), b = to.clone().normalize(), q = new Quaternion();
  Quaternion.FromUnitVectorsToRef(a, b, q);
  const n = Vector3.Cross(Vector3.FromArray(g.u), Vector3.FromArray(g.v)).normalize(), look = at.clone().normalize();
  let best = null, most = -1;
  for (let i = 0; i < 72; i++) {
    const r = Quaternion.RotationAxis(b, (i / 36) * Math.PI).multiply(q);
    // Two thirds of the way to face on looks best: you can see that it's a disc.
    const s = -Math.abs(Math.abs(Vector3.Dot(n.applyRotationQuaternion(r), look)) - 0.72);
    if (!best || s > most) { best = r; most = s; }
  }
  return best;
}
const FIRST = { stars: 'orion', milky: 'milky', near: 'near', web: 'web', edge: 'edge' };

function goView(id, opts = {}) {
  const v = viewOf(id);
  map.go(v, { seconds: v.seconds, ...opts });
}
function clearTools() {
  state.ruler = false;
  state.slice = 'off';
  state.light = 'ring';
  state.shellLy = 0;
  state.pick = null;
  layers.fanOnly = 1;
}
function goStep(id, { view = FIRST[id] } = {}) {
  clearTools();
  state.step = id;
  state.touring = false;
  state.page = 'place';
  goView(view);
  stage.show();
}
function goStop(i) {
  const n = Math.max(0, Math.min(TOUR.length - 1, i)), s = TOUR[n];
  clearTools();
  state.touring = true;
  state.tour = n;
  state.step = s.step;
  state.page = 'tour';
  if (s.view === 'age') setAge(state.age);
  if (s.view === 'ruler') state.ruler = true;
  goView(s.view);
  stage.show();
}

// ---------------------------------------------------------------- light: its ring, its shell, and riding it
const ring = createRing(scene, 'ring', { alpha: 0.42 });
const ball = createRing(scene, 'ball', { ball: true, alpha: 0.4 });
const ruler = createRing(scene, 'ruler', { ball: true, color: new Color3(0.5, 1, 0.9), alpha: 0.75, width: 1.3 });
const RULER = 479.8e6;
const here = createMark(scene, 'here', '120,220,255'), mark = createMark(scene, 'mark');
const snap = (x) => {
  const e = 10 ** Math.floor(Math.log10(x)), m = x / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
};
/** How far out the ring is (light years). */
const ringLy = () => (state.shellLy > 0 ? state.shellLy : snap((map.inside ? 3.2 : 0.85) * map.scale));
function setAge(years) {
  state.age = Math.max(5, Math.min(100, years));
  state.light = 'shell';
  state.shellLy = state.age;
  state.askAge = true;
}
/** Every so often through time, for the Earlier and Later buttons. */
const TIMES = [10, 30, 100, 300, 1000, 4500, 11000, 26000, 100000, 1e6, 2.5e6, 1.2e7, 3.4e7, 6.6e7, 1.5e8, 2.52e8, 5.3e8, 1e9, 2.4e9, 4.57e9, 8e9, 1e10, 1.2e10, 1.31e10];
function shellStep(way) {
  const now = lookback(state.shellLy || ringLy());
  const next = way > 0 ? TIMES.find((t) => t > now * 1.02) : TIMES.findLast((t) => t < now * 0.98);
  if (next) setShell(reach(next));
}
function setShell(ly) {
  state.light = 'shell';
  state.shellLy = ly;
  state.askAge = false;
  stage.render();
}
const RIDE = { seconds: 64, from: 4, to: 45e9 };
function ride() {
  clearTools();
  state.light = 'ride';
  state.ride = 0;
  state.page = 'ride';
  state.touring = false;
  state.shellLy = RIDE.from;
  map.go({ focus: [0, 0, 0], scale: RIDE.from / 0.95, at: ahead(0.45, -0.05, 2.5), turn: pitch(-0.45) }, { seconds: 2.5, done: () => { state.ride = 1e-6; } });
  stage.show();
}
const stepAt = (log) => (log < 2.9 ? 'stars' : log < 5.2 ? 'milky' : log < 8 ? 'near' : log < 9.95 ? 'web' : 'edge');

function rideOn(dt) {
  if (state.light !== 'ride' || state.ride <= 0) return;
  state.ride = Math.min(1, state.ride + dt / RIDE.seconds);
  const s = state.ride;
  state.shellLy = RIDE.from * (RIDE.to / RIDE.from) ** s;
  map.scale = (state.shellLy / (inXr() ? 0.95 : 0.85)) * roomy(1.5);
  map.turn = Quaternion.Slerp(Quaternion.Slerp(pitch(-0.45), pitch(-0.62).multiply(yawBy(0.35)), smooth(0.2, 0.4, s)), fanTurn(-0.95), smooth(0.6, 0.82, s)).multiply(Quaternion.Identity());
  const st = stepAt(map.log);
  if (st !== state.step) { state.step = st; stage.render(); }
  if (s >= 1) {
    clearTools();
    state.step = 'edge';
    state.page = 'place';
    goView('edge');
    stage.show();
  }
}

// On a screen, a slider through time: from a few years back to the first light.
const slider = document.createElement('label');
slider.className = 'time';
slider.hidden = true;
slider.innerHTML = '<span>Now</span><input type="range" min="0" max="1" step="0.0005" aria-label="How long ago"><span>First light</span>';
document.body.append(slider);
const knob = slider.querySelector('input'), EARLY = Math.log(4), LATE = Math.log(1.379e10);
knob.addEventListener('input', () => {
  const years = Math.exp(EARLY + (LATE - EARLY) * knob.value);
  state.light = 'shell';
  state.shellLy = reach(years);
  // The view follows when the shell would be too small to see, or all round and out of sight.
  const r = state.shellLy / map.scale;
  if (r > 2.2 || r < 0.35) {
    map.stop();
    map.go({ focus: [0, 0, 0], scale: Math.max(3, state.shellLy / 0.95) * roomy(1.5), at: ahead(0.45, -0.05, 2.5), turn: turnAt(years) }, { seconds: 0.8 });
  }
});
knob.addEventListener('change', () => { state.step = stepAt(map.log); stage.render(); });
/** Which way round looks best that long ago: the galaxy's disc, then the fans. */
const turnAt = (years) => (years > 5e8 ? fanTurn(-0.95) : pitch(-0.62).multiply(yawBy(0.35)));

// ---------------------------------------------------------------- names
const names = [];
/** A name at map place `p`, shown while the scale's power of ten is between `from` and `to`. */
function addName(n, p, from, to, o = {}) {
  names.push({ n, p, from, to, label: null, ...o });
}
const NAMED_STARS = ['Sirius', 'Betelgeuse', 'Rigel', 'Bellatrix', 'Alnilam', 'Saiph', 'Aldebaran', 'Vega', 'Arcturus', 'Polaris', 'Rigil Kentaurus', 'Antares', 'Capella', 'Canopus', 'Procyon', 'Deneb', 'Altair', 'Pleiades'];
function makeNames() {
  const { named, centre, near, photos } = layers.info;
  for (const s of named) if (NAMED_STARS.includes(s.n)) addName(s.n === 'Rigil Kentaurus' ? 'Alpha Centauri' : s.n, s.p, -1, 1.7, { sub: lightYears(Math.hypot(...s.p), 3) });
  addName('The Sun', [0, 0, 0], 0.4, 2.6, { away: 0.5, strong: true });
  addName('You are here', [0, 0, 0], 2.6, 12, { away: 0.5, strong: true });
  addName('The middle of the galaxy', centre, 3.2, 5.3, { sub: '26,700 light years' });
  for (const a of ARMS) addName(a.n, a.p, 4.0, 4.9);
  if (photos.length) {
    for (const g of photos) {
      const far = Math.hypot(...g.p);
      addName(g.n, g.p, far < 3e5 ? 4.2 : far < 3e6 ? 5.2 : 5.8, far < 3e5 ? 5.9 : far < 3e6 ? 6.7 : 6.9, { sub: lightYears(far), r: Math.hypot(...g.v) });
    }
    addName('The Milky Way', centre, 5.3, 6.8, { sub: 'home' });
    for (const p of PLACES) addName(p.n, p.p, p.from, p.to, { sub: lightYears(Math.hypot(...p.p)) });
    addName('Farthest quasar known', FARTHEST.p, 8.9, 10.8, { sub: '29.9 billion light years' });
  }
}
let namesMade = false;
const onScreen = new Vector3(), dirv = new Vector3();
function placeNames(camera) {
  const at = camera.globalPosition, f = camera.getDirection(Vector3.Forward());
  const shown = [];
  for (const l of names) {
    const hidden = !state.names && !l.strong;
    let on = !hidden && map.log >= l.from && map.log <= l.to && state.page !== 'ride' || (l.strong && map.log >= l.from && map.log <= l.to);
    if (on) {
      map.toRoom(l.p, onScreen);
      onScreen.subtractToRef(at, dirv);
      const d = dirv.length();
      on = d > (l.away ?? 0.25) && Vector3.Dot(dirv, f) / d > 0.55;
      if (on) {
        // Not over one another: the first in the list wins.
        dirv.scaleInPlace(1 / d);
        for (const s of shown) if (Vector3.Dot(s, dirv) > 0.9975) { on = false; break; }
        if (on) shown.push(dirv.clone());
        l.d = d;
      }
    }
    if (!on) { if (l.label) l.label.show(false); continue; }
    l.label ??= makeLabel(scene, l.n, { size: inXr() ? 0.028 : 0.026, sub: l.sub ?? '' });
    l.label.show(true);
    onScreen.y += Math.max(l.d * 0.034, ((l.r ?? 0) / map.scale) * 0.55 + l.d * 0.02);
    l.label.at(onScreen, at);
  }
}

// ---------------------------------------------------------------- pointing at things
let picked = null;
function point(origin, dir) {
  const cone = inXr() ? 0.022 : 0.014;
  let best = null;
  // The named first, as they're what people aim at.
  for (const l of names) {
    if (map.log < l.from || map.log > l.to || l.strong) continue;
    map.toRoom(l.p, onScreen).subtractInPlace(origin);
    const d = onScreen.length(), off = Math.acos(Math.min(1, Vector3.Dot(onScreen, dir) / d));
    if (d > 0.1 && off < (best?.off ?? 0.03)) best = { name: l.n, p: l.p, off };
  }
  const hit = pickPoint(layers, map, origin, dir, best ? best.off * 0.4 : cone);
  if (hit) best = describe(hit);
  if (!best) {
    if (state.pick) { state.pick = null; state.page = state.touring ? 'tour' : 'place'; stage.render(); }
    return false;
  }
  choose(best);
  return true;
}
function describe({ layer, part, i, p }) {
  if (layer.kind === 'star') {
    const s = layers.info.named.find((x) => x.i === i);
    const c = layer.colour(i);
    return { p, name: s?.n ?? 'A star', what: c < 0.05 ? 'a hot blue star' : c < 0.45 ? 'a white star' : c < 0.85 ? 'a yellow star, like the Sun' : c < 1.35 ? 'an orange star' : 'a cool red star', star: true };
  }
  if (layer.kind === 'globular') return { p, name: layers.info.globularsNames?.[i] ?? layer.names?.[i] ?? 'A globular cluster', what: 'a ball of hundreds of thousands of old stars' };
  if (layer.kind === 'cluster') return { p, name: 'A star cluster', what: 'stars born together' };
  if (layer.kind === 'near') return { p, name: layers.info.near[i].n, what: 'a galaxy' };
  const kind = part ? part.kinds[i * 8 + 6] : 4;
  return { p, name: KINDS[kind][0], what: KINDS[kind][1] };
}
function choose(b) {
  const place = PLACES.find((x) => x.n === b.name);
  state.pick = { ...b, d: Math.hypot(...b.p), what: b.what ?? '', more: place?.d ?? (b.name === 'Farthest quasar known' ? FARTHEST.d : '') };
  state.page = 'pick';
  if (picked) picked.dispose();
  picked = makeLabel(scene, state.pick.name, { size: inXr() ? 0.03 : 0.028, sub: lightYears(state.pick.d, 3) });
  stage.show();
}
function goTo(p) {
  const d = Math.hypot(...p);
  // A galaxy with a photograph: near enough to fill the view.
  const shot = layers.info.photos.find((g) => Math.hypot(...g.p.map((x, i) => x - p[i])) < d * 0.03);
  const scale = shot ? Math.hypot(...shot.v) * 1.25 : d < 4000 ? 6 : d < 2e5 ? 4000 : d < 8e7 ? 3e4 : d < 2e9 ? 1e8 : 7e8;
  const inside = scale < 10;
  map.go({ focus: p, scale: Math.max(scale, d * 0.0026) * roomy(1.6), at: inside ? ahead(0.3, 0, 1.2) : ahead(0.45, 0, 1.9) });
  state.step = stepAt(Math.log10(scale));
}

// ---------------------------------------------------------------- the card and the buttons
const sayStep = (s) => ({ ...SAY[s] });
const NUM = (n) => n.toLocaleString('en-US');
function lightChoices() {
  return [act('Closer', () => shellStep(-1)), act('Farther back', () => shellStep(1))];
}
function content() {
  const tour = TOUR[state.tour];
  if (state.page === 'about') return { kicker: 'About', title: 'What is real here', body: ABOUT.fact, fact: ABOUT.body, actions: [act('Back', () => { state.page = state.touring ? 'tour' : 'place'; stage.render(); }, { primary: true })] };
  if (state.page === 'pick' && state.pick) {
    const { name, what, more, d, p } = state.pick;
    return {
      kicker: what || 'You picked', title: name,
      body: d < 1 ? 'Home.' : `${lightYears(d, 3)} away${d > 1e8 ? ' now' : ''}. Its light left ${left(d)}.${more ? ` ${more}` : ''}`,
      fact: d > 3e8 ? `Space grew on the way, so ${count(d, 3)} light years took the light only ${count(lookback(d), 3)} years.` : state.pick.star && d < 120 ? 'If you are as old as that, this light set out when you were born.' : '',
      actions: [act('Back', () => { state.pick = null; state.page = state.touring ? 'tour' : 'place'; stage.render(); }), act('Light its shell', () => { const ly = d; state.page = 'light'; setShell(ly); }), act('Go there', () => goTo(p), { primary: true })],
    };
  }
  if (state.page === 'ride') {
    return {
      kicker: 'Ride the light', title: 'Back through time',
      body: 'The ball is everything whose light set out at one moment and is arriving today. It grows until there is nothing farther to see. The galaxies it touches light up.',
      fact: '', actions: [act('Stop here', () => { state.light = 'shell'; state.ride = 0; state.page = 'light'; stage.render(); }), act('Skip to the edge', () => { state.ride = 1; }, { primary: true })],
    };
  }
  if (state.page === 'light') {
    const ly = state.shellLy || ringLy(), y = lookback(ly);
    return {
      kicker: 'Look back in time', title: `${count(y, 3)} years ago`,
      body: `Everything lit up now shines with light that set out ${then(y)}. It was ${y > 5e8 ? `nearer then; today it is ${lightYears(ly, 3)} away` : `${lightYears(ly, 3)} away`}.`,
      fact: 'The shell is not a thing out there. It is a moment, seen from here.',
      choices: [...lightChoices(), act('Fit it in view', () => map.go({ focus: [0, 0, 0], scale: Math.max(3, ly / 0.95) * roomy(1.5), at: ahead(0.45, -0.05, 2.5) })), act('Ride it out', ride)],
      actions: [act('Done', () => { clearTools(); state.page = state.touring ? 'tour' : 'place'; stage.render(); }, { primary: true })],
    };
  }
  const base = state.touring ? { ...tour, kicker: `Tour · ${state.tour + 1} of ${TOUR.length}` } : sayStep(state.step);
  let fact = typeof base.fact === 'function' ? null : base.fact;
  if (state.touring && tour.view === 'web' && layers.info.web) fact = `You see ${count(layers.info.web.count, 3)} galaxies and quasars of the 14.7 million in DESI’s first release: all of them in a thin slice, and a fair sample of the rest.`;
  const choices = [];
  if (state.step === 'stars') {
    if (state.touring && tour.view === 'age') choices.push(act(`Younger than ${state.age}`, () => { setAge(state.age - 5); stage.render(); }), act(`Older than ${state.age}`, () => { setAge(state.age + 5); stage.render(); }));
    else if (!state.touring) choices.push(act('Step to one side', () => goView('aside')), act('Back to the Sun', () => goView('orion')), act('Light as old as you', () => goStop(2)));
  }
  if (state.step === 'web') {
    choices.push(act(state.slice === 'on' ? 'Whole map' : 'Slice it', () => { state.slice = state.slice === 'on' ? 'off' : 'on'; stage.render(); }));
    choices.push(act(layers.fanOnly ? 'Show every direction' : 'Just the fans', () => { layers.fanOnly = layers.fanOnly ? 0 : 1; stage.render(); }));
    if (!state.touring) choices.push(act(state.ruler ? 'Put the ruler away' : 'Take the ruler', () => { state.ruler = !state.ruler; stage.render(); }), act('The farthest quasar', () => { choose({ name: 'Farthest quasar known', p: FARTHEST.p }); map.go({ focus: FARTHEST.p.map((x) => x * 0.45), scale: 1.15e10 * roomy(1.5), at: ahead(0.6, -0.5, 3.8), turn: fanTurn(-0.35) }); }));
  }
  if (state.step === 'near' && !state.touring) choices.push(act('Andromeda', () => goTo(sky(10.685, 41.27, 2.53e6))), act('Farther out', () => goView('virgo')));
  if (state.step === 'edge' && !state.touring) choices.push(act('Stand inside it', () => map.go({ focus: [0, 0, 0], scale: 1.5e10, at: inXr() ? V(0, -0.35, 0.8) : V(0.3, -0.35, 1.1), turn: fanTurn(-0.5) })), act('See it from outside', () => goView('edge')));
  if (inXr()) choices.push(act('Bigger', () => nudge(1.8)), act('Smaller', () => nudge(1 / 1.8)));
  const last = state.tour === TOUR.length - 1;
  const actions = state.touring
    ? [state.tour > 0 ? act('Back', () => goStop(state.tour - 1)) : act('Explore', () => goStep('stars')), act(last ? 'Ride the light' : 'Next', () => (last ? ride() : goStop(state.tour + 1)), { primary: true })]
    : [act('About', () => { state.page = 'about'; stage.render(); }), act('Look back in time', () => { state.page = 'light'; setShell(ringLy()); }, { primary: true })];
  return { kicker: base.kicker, title: base.title, body: base.body, fact: fact ?? '', choices, actions };
}
function nudge(k) {
  const rig = stage.rig;
  if (inXr()) map.rebase(rig.camera.globalPosition.add(rig.headForward().scale(1.6)));
  const now = map.scale;
  map.zoom(k);
  const to = map.scale;
  map.scale = now;
  map.go({ scale: to }, { seconds: 0.7 });
}
const stepButtons = () => STEPS.map((s) => act(s.name, () => goStep(s.id), { pressed: state.step === s.id, disabled: !state.loaded && s.id !== 'stars' && s.id !== 'milky' }));
const bar = () => [...stepButtons(), act('Ride the light', ride, { disabled: !state.loaded, pressed: state.page === 'ride' }), act('Tour', () => goStop(0), { pressed: state.touring && stage?.isOpen })];
const tools = () => [...stepButtons(), act('Ride the light', ride, { disabled: !state.loaded }), act('Tour', () => goStop(0)), act(state.names ? 'Hide names' : 'Names', () => { state.names = !state.names; stage.render(); }), act('About', () => { state.page = 'about'; stage.render(); })];

const stage = createStage({
  code: 'uni', scene, engine, content, bar, tools,
  hint: () => (tall() ? '' : map.inside ? 'Drag to look · W A S D to fly · click a star' : 'Drag to turn · scroll to zoom · W A S D to fly · click anything'),
  xr: { floorMeshes: [], walk: false, near: false },
  clip: { minZ: 0.05, maxZ: 2000 },
  card: { width: 0.9, height: 0.7 },
  onEnter: () => {
    arriving = 8;
    // Half of the million at first; more as the headset shows it can.
    layers.share = 0.55;
  },
  onExit: () => {
    floor.show(false);
    layers.share = 1;
    map.home.set(0, 1.5, 0);
    map.yaw = Quaternion.Identity();
    again();
  },
  onXrFrame: (rig, dt) => xrFrame(rig, dt),
  stats: () => ({ step: state.step, log: +map.log.toFixed(2), share: +layers.share.toFixed(2) }),
});
/** The view again, for the screen or the headset. */
function again() {
  if (state.page === 'ride') return;
  if (state.touring) goView(TOUR[state.tour].view, { seconds: 0.01 });
  else goView(FIRST[state.step], { seconds: 0.01 });
}

// ---------------------------------------------------------------- in the headset
// Something that keeps still: a faint ring about your feet.
const floor = createRing(scene, 'floor', { color: new Color3(0.4, 0.55, 0.8), alpha: 0.22 });
floor.show(false);
let arriving = 0;
const hands = createHands(scene, map, { point: (o, d) => point(o, d), flying: () => flySpeed() });
const flySpeed = () => Math.max(0.9, Math.min(9, 26 / map.scale));
const slicePlane = { n: new Vector3(0, 0, 1), p: new Vector3(), half: 0.05 };
function settleHome(rig) {
  // Where the head is now, however the visitor sits or lies (rig.comfort); which way it faces.
  map.home.copyFrom(rig.camera.globalPosition);
  const f = rig.headForward();
  map.yaw = Quaternion.RotationAxis(Vector3.Up(), Math.atan2(f.x, f.z));
  floor.place(map.home.add(new Vector3(0, -1.25, 0)), 0.75, Quaternion.Identity());
  floor.show(true);
  again();
}
let listening = false;
function xrFrame(rig, dt) {
  if (arriving > 0 && --arriving === 0) {
    rig.xr.teleportation?.detach?.();
    settleHome(rig);
    if (!listening) {
      listening = true;
      // Sitting up, lying down: everything is put before them again.
      rig.comfort?.onChange?.(() => inXr() && settleHome(rig));
    }
  }
  hands.frame(rig, dt);
  steady(dt);
}
// Too slow for the headset: fewer of the million points, each a little brighter.
let slowFor = 0, fastFor = 0;
function steady(dt) {
  const ms = engine.getDeltaTime();
  if (ms > 15.2 && ms < 100) { slowFor += dt; fastFor = 0; } else { fastFor += dt; slowFor = Math.max(0, slowFor - dt); }
  if (slowFor > 1) { layers.share = Math.max(0.2, layers.share * 0.82); slowFor = 0; }
  if (fastFor > 8 && layers.share < 0.95) { layers.share = Math.min(1, layers.share * 1.08); fastFor = 0; }
}

// ---------------------------------------------------------------- on a flat screen: drag, wheel, pinch, keys, click
const fingers = new Map();
let pinch = 0, moved = 0;
canvas.addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 1) moved = 0;
  pinch = 0;
  canvas.focus?.({ preventScroll: true });
});
addEventListener('pointerup', (e) => {
  const was = fingers.get(e.pointerId);
  fingers.delete(e.pointerId);
  pinch = 0;
  if (was && e.target === canvas && moved < 8 && !inXr()) {
    const ray = scene.createPickingRay(e.clientX - canvas.getBoundingClientRect().left, e.clientY - canvas.getBoundingClientRect().top, null, eye);
    point(ray.origin, ray.direction);
  }
});
addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
addEventListener('pointermove', (e) => {
  mouse.x = e.clientX / innerWidth;
  mouse.y = e.clientY / innerHeight;
  const f = fingers.get(e.pointerId);
  if (!f || inXr()) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y;
  f.x = e.clientX;
  f.y = e.clientY;
  moved += Math.hypot(dx, dy);
  if (moved < 4) return;
  if (fingers.size >= 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoomBy(d / pinch);
    pinch = d;
    return;
  }
  const inside = map.inside;
  if (e.buttons === 2 || e.shiftKey) return map.slide(V(dx, -dy, 0).scaleInPlace((inside ? 1 : map.at.z) * 0.0011));
  const k = inside ? 0.0016 : -0.004;
  if (map.moving) map.stop();
  map.spin(yawBy(dx * k).multiply(pitch(dy * k)));
});
const mouse = { x: 0.5, y: 0.5 };
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function zoomBy(k) {
  if (map.inside) {
    // From among the stars, out: about a place a little ahead.
    if (k > 1) return map.slide(V(0, 0, -Math.log(k) * flySpeed()));
    map.rebase(V(0, 1.5, 2.2));
  }
  map.zoom(k);
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomBy(Math.exp(-e.deltaY * 0.0016));
}, { passive: false });
const keys = new Set();
const KEYS = { KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.target?.tagName === 'INPUT') return;
  if (KEYS[e.code]) keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const speed = new Vector3();
function fly(dt) {
  const want = V(0, 0, 0);
  for (const k of keys) want.addInPlaceFromFloats(...KEYS[k]);
  if (want.lengthSquared()) want.normalize().scaleInPlace(flySpeed());
  Vector3.LerpToRef(speed, want, 1 - Math.exp(-dt * 5), speed);
  if (speed.length() > 0.002) map.slide(speed.scale(-dt));
}
let wasTall = tall();
addEventListener('resize', () => {
  if (tall() !== wasTall && !inXr()) again();
  wasTall = tall();
});

// ---------------------------------------------------------------- the readout
let readAt = 0;
function read() {
  const now = performance.now();
  if (now - readAt < 120) return;
  readAt = now;
  const ly = ringLy(), y = lookback(ly);
  let a, b;
  if (state.light === 'shell' || state.light === 'ride') {
    a = y < 300 ? `Light from ${count(y, 3)} years ago` : `${yearsAgo(y)}`;
    b = then(y);
  } else if (map.inside) {
    const off = Math.hypot(...map.toMap(scene.activeCamera.globalPosition));
    a = off < 0.6 ? 'You are at the Sun' : `You are ${lightYears(off, 3)} from the Sun`;
    b = off < 0.6 ? 'Every star you see is as it was when its light left' : `The sunlight reaching you left ${left(off)}`;
  } else if (Math.hypot(...map.focus) > map.scale * 4.5) {
    const far = Math.hypot(...map.focus);
    a = `What is ahead is ${lightYears(far)} from home`;
    b = `Its light left ${left(far)}`;
  } else {
    a = `The ring is ${lightYears(ly)} out`;
    b = `Its light left ${y < 5000 ? then(y) : `${count(y, 3)} years ago, ${then(y)}`}`;
  }
  slider.hidden = inXr() || state.page !== 'light' || !stage.isOpen;
  if (!slider.hidden && document.activeElement !== knob) knob.value = (Math.log(Math.max(4, y)) - EARLY) / (LATE - EARLY);
  if (state.page === 'light' && Math.abs(Math.log(y / (state.told ?? y))) > 0.02) stage.render();
  if (state.page === 'light') state.told = y;
  readout.set([a, b.charAt(0).toUpperCase() + b.slice(1)], inXr());
}

// ---------------------------------------------------------------- every frame
scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  const camera = scene.activeCamera;
  if (!camera) return;
  if (!inXr()) fly(dt);
  rideOn(dt);
  map.update(dt);
  const at = camera.globalPosition;
  layers.shell = state.light === 'shell' || state.light === 'ride' ? state.shellLy : 0;
  // The slice: across the line you point along, or (flat) across the view where the pointer is.
  if (state.slice === 'on') {
    let set = false;
    if (inXr()) {
      const hand = hands.aim[stage.rig.comfort?.oneHand?.() ?? 'right'];
      if (hand) {
        Vector3.Up().applyRotationQuaternionToRef(hand.q, slicePlane.n);
        slicePlane.p.copyFrom(hand.p);
        set = true;
      }
    }
    if (!set) {
      // A sheet lying the way the fans lie, raised and lowered by the pointer.
      Vector3.FromArray(NORTH).applyRotationQuaternionToRef(map.q, slicePlane.n);
      slicePlane.p.copyFrom(map.anchor).addInPlace(slicePlane.n.scale((0.5 - mouse.y) * 1.6));
    }
    slicePlane.half = inXr() ? 0.07 : 0.12;
    layers.slice = slicePlane;
  } else layers.slice = null;
  const focused = layers.get('galaxies');
  layers.edge = state.step === 'edge';
  layers.update(camera, dt);

  // The rings.
  const inside = map.inside;
  const sun = map.toRoom([0, 0, 0]);
  const r = ringLy() / map.scale;
  const lit = state.light === 'shell' || state.light === 'ride';
  ring.show(!lit && !inside && r < 60);
  const figures = layers.get('figures');
  if (figures) figures.off = lit;
  ball.show(lit && r < 400);
  (lit ? ball : ring).place(sun, r, map.q);
  here.show(!inside && map.log > 1.6);
  if (!inside) here.at(sun, at, 0.022);
  ruler.show(state.ruler && map.log > 7 && map.log < 10.4);
  if (state.ruler) {
    const hand = inXr() ? hands.aim[stage.rig.comfort?.oneHand?.() ?? 'left'] : null;
    ruler.place(hand ? hand.p : map.anchor, RULER / map.scale, map.q);
  }
  // What's picked.
  mark.show(!!state.pick);
  picked?.show(!!state.pick);
  if (state.pick) {
    const p = map.toRoom(state.pick.p);
    mark.at(p, at, 0.034);
    p.y += Vector3.Distance(p, at) * 0.036;
    picked.at(p, at);
  }
  placeNames(camera);
  read();
  if (inXr()) {
    const rig = stage.rig;
    // The figures, low down and still in the room.
    readout.plate.position.set(0, -0.62, 0.85).applyRotationQuaternionInPlace(map.yaw).addInPlace(map.home);
    readout.plate.rotation.y = Math.atan2(map.yaw.y, map.yaw.w) * 2;
  }
});

// ---------------------------------------------------------------- begin
async function load() {
  setTable(await (await fetch(`${import.meta.env.BASE_URL}data/cosmo.json`)).json());
  await layers.begin();
  makeNames();
  Object.assign(map, { scale: 3 });
  map.jump(viewOf('orion'));
  // The rest comes while the visitor looks at the stars.
  layers.rest((k) => stage.progress(`${Math.round(k * 100)}%`)).then(() => {
    state.loaded = true;
    for (const l of names.splice(0)) l.label?.dispose();
    makeNames();
    stage.render();
  }).catch((err) => console.warn('[uni] part of it did not load', err));
}
engine.runRenderLoop(() => scene.activeCamera && scene.render());
stage.start(load());
window.__vr = { scene, engine, stage, map, layers, state, goStop, goStep, goView, goTo, ride, point, choose, setShell, hands, names, read };

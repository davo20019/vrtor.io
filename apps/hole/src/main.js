// VRtor Black hole (/hole): hover over a black hole, see what it does to light and time, and fall in.
//
// You stand on a small deck at the scene's origin and never move: the hole is straight ahead (+Z), and "moving"
// changes your distance r (in rs, the horizon's radius) and your height over the disk, which are what the sky's
// shader draws (sky.js, from the physics in schwarzschild.js). assets-src/hole/spec.md says what is exact.
import { Color3, DirectionalLight, Engine, HemisphericLight, Matrix, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { ABOUT, END, FALLING, SOURCES, TOUR } from './content.js';
import { createLab } from './lab.js';
import { createPlatform } from './platform.js';
import { SGR_A, fallTime, hoverRate, orbitRate, orbitSpeed, shadowEdge } from './schwarzschild.js';
import { createSky } from './sky.js';
import './style.css';
import { onPhoneTurn } from '@vrtor/xr-shell';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#scene');
const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const phone = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900);

/** How near and far you can hover (rs), and where a plunge starts and ends. */
const NEAR = 1.06, FAR = 60, ORBIT_MIN = 3, FALL_FROM = 14, FALL_END = 0.022;
/** An orbit, sped up, takes this long (s). */
const ORBIT_SECONDS = 70;

const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true, powerPreference: 'high-performance' }, true);
if (devicePixelRatio > 1.5) engine.setHardwareScalingLevel(1 / (phone ? 1.4 : Math.min(2, devicePixelRatio)));
const scene = new Scene(engine);
scene.clearColor.set(0, 0, 0, 1);
scene.skipPointerMovePicking = true;

const eye = new UniversalCamera('eye', V(0, 1.6, 0), scene);
eye.minZ = 0.05;
eye.maxZ = 100;
eye.inputs.clear();
scene.activeCamera = eye;
const hemi = new HemisphericLight('hemi', V(0, 1, 0), scene);
hemi.intensity = 0.45;
hemi.groundColor = Color3.FromHexString('#20242c');
const glow = new DirectionalLight('glow', V(0, -0.35, -1), scene);
glow.diffuse = Color3.FromHexString('#ffd6a0');

const sky = createSky(scene, engine);
const platform = createPlatform(scene);
const lab = createLab(scene, () => { picked = 'beam'; stage.show(); });

// ---------------------------------------------------------------- where you are

const st = { r: 22, tilt: 9, disk: 1, film: false, marks: false, orbit: false, turn: 0, lab: false, fade: 1 };
const goal = { r: st.r, tilt: st.tilt, turn: 0 };
/** The plunge: null, or { paused, over }. */
let fall = null;
let vignette = true;
let stop = -1;
let picked = 'intro';
let time = 0;
let mine = 0, theirs = 0;

const inXr = () => stage.inXr();

/** The world turned into the hole's frame: up the disk's axis is Y there. */
const turnMatrix = new Matrix(), toHole = new Matrix();
function holeFrame() {
  const i = (st.tilt * Math.PI) / 180;
  // Rows are where the world's axes go (Babylon's row vectors): about Y by the orbit, then about X by the tilt.
  Matrix.RotationYToRef(st.turn, turnMatrix);
  turnMatrix.multiplyToRef(Matrix.RotationX(i), toHole);
  return toHole;
}

// The sky's own frame: the galaxy's centre straight ahead behind the hole, its band leaning across.
const toSky0 = (() => {
  // stars.bin's directions: ecliptic longitude l and latitude b -> (cos b cos l, sin b, cos b sin l).
  const dir = (l, b) => {
    const [x, y] = [(l * Math.PI) / 180, (b * Math.PI) / 180];
    return V(Math.cos(y) * Math.cos(x), Math.sin(y), Math.cos(y) * Math.sin(x));
  };
  const centre = dir(266.84, -5.54);     // Sagittarius A*
  const pole = dir(180.02, 29.81);       // the galaxy's north pole
  const lean = (62 * Math.PI) / 180;
  const across = Vector3.Cross(pole, centre).normalize();
  const up = pole.scale(Math.cos(lean)).add(across.scale(Math.sin(lean)));
  const right = Vector3.Cross(up, centre).normalize();
  const top = Vector3.Cross(centre, right).normalize();
  const m = Matrix.Identity();
  m.setRow(0, right.toVector4 ? right.toVector4(0) : { x: right.x, y: right.y, z: right.z, w: 0 });
  m.setRow(1, top.toVector4 ? top.toVector4(0) : { x: top.x, y: top.y, z: top.z, w: 0 });
  m.setRow(2, centre.toVector4 ? centre.toVector4(0) : { x: centre.x, y: centre.y, z: centre.z, w: 0 });
  return m;
})();

const ER = V(0, 0, -1);
const toSky = new Matrix(), fromSky = new Matrix(), fromHole = new Matrix();
const n = V(0, 1, 0), dx = V(1, 0, 0), dy = V(0, 0, 1);
const still = { dir: V(1, 0, 0), speed: 0 }, orbiting = { dir: V(-1, 0, 0), speed: 0 };
function drawSky() {
  const m = holeFrame();
  m.multiplyToRef(toSky0, toSky);
  toSky.transposeToRef(fromSky);
  m.transposeToRef(fromHole);
  Vector3.TransformNormalFromFloatsToRef(0, 1, 0, fromHole, n);
  Vector3.TransformNormalFromFloatsToRef(1, 0, 0, fromHole, dx);
  Vector3.TransformNormalFromFloatsToRef(0, 0, 1, fromHole, dy);
  const frame = fall ? 'fall' : 'hover';
  const orbit = st.orbit && !fall && st.r >= ORBIT_MIN;
  if (orbit) orbiting.speed = orbitSpeed(st.r);
  // Close in, everything arrives brighter by the fourth power of your slow clock: your eyes (a camera's exposure) adapt.
  // Falling, it is what's ahead that brightens and what's behind that dims.
  const ahead = 1 + Math.cos(shadowEdge(st.r, 'fall')) / Math.sqrt(st.r);
  const adapt = fall ? ahead ** 1.8 : (1 - 1 / st.r) ** 1.2;
  const behind = fall ? 1 + 1.6 * clamp((4 - st.r) / 3, 0, 1) : (1 - 1 / st.r) ** 0.4;
  sky.update({
    r: st.r, frame, er: ER, n, dx, dy, toSky, fromSky,
    boost: orbit ? orbiting : still,
    disk: st.disk, peak: st.film ? 3600 : 3300, bright: st.film ? 4.5 : 9, shift: !st.film,
    skyGain: 0.16 * behind, diskGain: adapt, fade: st.fade, marks: st.marks ? 0.85 : 0,
    time, vignette: fall && vignette ? (inXr() ? 1 : 0) : 0,
  });
}

// ---------------------------------------------------------------- fading, travelling

let fadeRun = 0;
function fadeTo(to, seconds = 0.35) {
  const run = ++fadeRun;
  const from = st.fade, t0 = performance.now();
  return new Promise((done) => {
    const obs = scene.onBeforeRenderObservable.add(() => {
      const k = Math.min(1, (performance.now() - t0) / 1000 / seconds);
      if (run === fadeRun) st.fade = from + (to - from) * k;
      if (k < 1 && run === fadeRun) return;
      scene.onBeforeRenderObservable.remove(obs);
      done(run === fadeRun);
    });
  });
}

/** Out of the plunge, or to a new place: in the headset through a fade, on a page a glide. */
async function go({ r = goal.r, tilt = goal.tilt, turn = 0, fade = inXr() }, meanwhile) {
  const jump = fade || fall || st.orbit;
  if (jump) await fadeTo(0);
  meanwhile?.();
  fall = null;
  goal.r = r;
  goal.tilt = tilt;
  goal.turn = turn;
  if (jump) {
    st.r = r;
    st.tilt = tilt;
    st.turn = turn;
  }
  document.body.classList.remove('in-fall');
  stage.render();
  if (jump) await fadeTo(1, 0.6);
}

function setLab(on) {
  st.lab = on;
  lab.show(on);
  if (on) lookGoal = innerWidth > 800 ? { yaw: -0.3, pitch: 0.46 } : { yaw: 0, pitch: 0.95 };
  else lookGoal = { yaw: 0, pitch: 0 };
  if (!on) lab.clear();
}

function travel(i) {
  const s = TOUR[i];
  stop = i;
  picked = 'tour';
  stage.show();
  go({ r: s.r, tilt: s.tilt }, () => {
    st.orbit = false;
    st.disk = s.disk === false ? 0 : 1;
    st.marks = !!s.marks;
    st.film = false;
    setLab(!!s.lab);
    if (s.look) lookGoal = { ...s.look };
  });
}

function overview() {
  stop = -1;
  picked = 'intro';
  stage.show();
  go({ r: 22, tilt: 9 }, () => {
    st.orbit = false;
    st.disk = 1;
    st.marks = false;
    setLab(false);
  });
}

function dive() {
  stop = -1;
  picked = 'fall';
  stage.show();
  go({ r: FALL_FROM, tilt: 22, fade: true }, () => {
    st.orbit = false;
    st.disk = 1;
    st.marks = false;
    setLab(false);
  }).then(() => {
    // Let go: from hovering to falling behind a short fade.
    fadeTo(0, 0.3).then((ok) => {
      if (!ok) return;
      fall = { paused: false, over: false };
      mine = 0;
      document.body.classList.add('in-fall');
      stage.render();
      fadeTo(1, 0.8);
    });
  });
}

function endFall() {
  fall.over = true;
  fall.paused = true;
  fadeTo(0, 1.2);
  picked = 'end';
  stage.show();
}

function setOrbit(on) {
  if (on && st.r < ORBIT_MIN + 0.5) goal.r = 4;
  st.orbit = on;
  setLab(false);
  stage.render();
}

// ---------------------------------------------------------------- the words and buttons

function fallLine() {
  let line = FALLING[0];
  for (const f of FALLING) if (st.r <= f.r) line = f;
  return line;
}

function content() {
  const back = act('Back to the start', overview);
  if (picked === 'end') return { ...END, actions: [act('Fall again', dive), act('Back to the start', overview, { primary: true })] };
  if (fall) {
    const l = fallLine();
    return { ...l, actions: [act('Stop and go back', overview), act(fall.paused ? 'Go on' : 'Hold here', () => { fall.paused = !fall.paused; stage.render(); }, { primary: true })] };
  }
  if (picked === 'fall') return { ...FALLING[0], actions: [act('Stop and go back', overview)] };
  if (picked === 'beam' && lab.last) {
    const l = lab.last;
    const away = l.end === 'away';
    return {
      kicker: `Aimed to miss by ${l.b.toFixed(2)} radii`,
      title: away ? `Bent ${Math.round((l.bend * 180) / Math.PI)} degrees` : 'It never came out',
      body: away
        ? l.bend > Math.PI * 2 ? 'That one went right round the hole, and more, before it got away.' : l.bend > 2 ? 'It swung right round the back of the hole.' : l.bend > 0.5 ? 'A hard turn. Light this close needs no mirror.' : 'A gentle bend. The Sun bends starlight like this too, tens of thousands of times less: measuring that in 1919 made Einstein famous.'
        : 'Closer than 2.598 radii, every beam ends inside, though it was aimed to miss.',
      fact: 'Press the table to aim again.',
      actions: [...labButtons(), stop >= 0 ? act(`Next: ${TOUR[(stop + 1) % TOUR.length].title}`, () => travel((stop + 1) % TOUR.length), { primary: true }) : act('Close the table', () => { setLab(false); overview(); }, { primary: true })],
    };
  }
  if (picked === 'tour' || (picked === 'beam' && stop >= 0)) {
    const s = TOUR[stop];
    const next = TOUR[stop + 1];
    return {
      kicker: `${stop + 1} of ${TOUR.length} · ${s.kicker}`, title: s.title, body: s.body, fact: s.lab && phone ? '' : s.fact,
      actions: [
        stop > 0 ? act('Back', () => travel(stop - 1)) : back,
        ...(s.lab ? labButtons() : []),
        next ? act(`Next: ${next.title}`, () => travel(stop + 1), { primary: true }) : act('Let go', dive, { primary: true }),
      ],
    };
  }
  if (picked === 'beam') {
    return { kicker: 'The beam table', title: 'Shoot a beam past it', body: TOUR.find((s) => s.lab).body, fact: '', actions: [...labButtons(), act('Close the table', overview)] };
  }
  const a = ABOUT[picked] ?? ABOUT.intro;
  const how = inXr() ? 'Push the left stick forward to move nearer.' : phone ? 'Pinch to move nearer.' : 'Scroll to move nearer.';
  return {
    ...a, fact: a.fact ?? how, source: picked === 'real' ? SOURCES : '',
    actions: picked === 'real' ? [act('Back', () => { picked = 'intro'; stage.render(); })] : [act('What is real?', () => { picked = 'real'; stage.render(); }), act('Take the tour', () => travel(0), { primary: true })],
  };
}

const labButtons = () => [act('Fire nine', () => { lab.fan(); stage.render(); }), act('Clear', () => { lab.clear(); if (stop >= 0) picked = 'tour'; stage.render(); })];

const diskButton = () => act('Disk', () => { st.disk = st.disk ? 0 : 1; stage.render(); }, { pressed: !!st.disk });
const filmButton = () => act('Film colours', () => { st.film = !st.film; stage.render(); }, { pressed: st.film });
const ringsButton = () => act('Mark rings', () => { st.marks = !st.marks; stage.render(); }, { pressed: st.marks });
const orbitButton = () => act('Orbit', () => setOrbit(!st.orbit), { pressed: st.orbit });
const beamButton = () => act('Light beam', () => { setLab(!st.lab); picked = st.lab ? 'beam' : stop >= 0 ? 'tour' : 'intro'; stage.show(); }, { pressed: st.lab });

function bar() {
  if (fall?.over) return [act('Fall again', dive), act('Back to the start', overview)];
  if (fall) return [act('Stop and go back', overview), act('Turn to look', () => { lookGoal = { yaw: (Math.round(yaw / (Math.PI / 2)) + 1) * (Math.PI / 2), pitch: 0 }; }), act(fall.paused ? 'Go on' : 'Hold here', () => { if (!fall.over) fall.paused = !fall.paused; stage.render(); })];
  return [
    act(stop >= 0 ? 'Next stop' : 'Tour', () => travel(stop >= 0 ? (stop + 1) % TOUR.length : 0)),
    act('Fall in', dive), diskButton(), filmButton(), ringsButton(), beamButton(), orbitButton(),
  ];
}

const on = (a) => ({ ...a, label: `${a.label}: ${a.pressed ? 'on' : 'off'}` });
function tools() {
  if (fall) return [act(`Dark edges: ${vignette ? 'on' : 'off'}`, () => { vignette = !vignette; stage.render(); })];
  return [
    act('Nearer', () => step(1 / 1.35)), act('Further', () => step(1.35)), act('Higher', () => climb(15)), act('Lower', () => climb(-15)),
    on(diskButton()), on(filmButton()), on(ringsButton()), on(beamButton()), on(orbitButton()), act('Fall in', dive),
  ];
}
// A step in the headset is a short dip to black, not a lurch.
function step(k) { go({ r: clamp(goal.r * k, NEAR, FAR), tilt: goal.tilt, turn: st.turn }); }
function climb(by) { go({ r: goal.r, tilt: clamp(goal.tilt + by, -85, 85), turn: st.turn }); }

const stage = createStage({
  code: 'hole', scene, engine, content, bar, tools,
  hint: () => (fall ? '' : phone ? '' : st.lab ? 'Click the table to shoot a beam' : 'Drag to look round · scroll to move nearer'),
  // No floors to walk on: the left stick moves you through space instead (xrFrame), the right still turns you.
  xr: () => ({ floorMeshes: [], start: { position: V(0, 0, 0), lookAt: V(0, 1.6, 5) }, maxResolution: 1.25, foveation: 0.5 }),
  clip: { minZ: 0.05, maxZ: 100 },
  follow: false,
  onEnter: (rig) => {
    platform.panel.setEnabled(true);
    // Nowhere to teleport to: the sticks turn you and move you (xrFrame).
    if (rig.xr.teleportation) rig.xr.teleportation.teleportationEnabled = false;
  },
  onExit: () => platform.panel.setEnabled(false),
  onXrFrame: xrFrame,
  stats: () => ({ r: +st.r.toFixed(2), fall: !!fall, stop }),
});

// In the headset the card would hang right in front of the hole: facing that way, it goes to the left of it instead.
const placeCard = stage.panel.place;
stage.panel.place = (head, forward, target, options) => {
  const off = Math.atan2(forward.x, forward.z);
  const a = Math.abs(off) < 1 ? -0.74 : off;
  placeCard.call(stage.panel, head, V(Math.sin(a), 0, Math.cos(a)), target, { drop: 0.24, ...options });
};

// ---------------------------------------------------------------- moving: the page

let yaw = 0, pitch = 0, lookGoal = null;
const touches = new Map();
let pinch = 0;
const toward = (k) => {
  if (fall) return;
  goal.r = clamp(goal.r * k, NEAR, FAR);
};
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId);
  if (!t || inXr()) return;
  if (touches.size === 1) {
    const k = (eye.fov * 1.1) / canvas.clientHeight;
    yaw -= (e.clientX - t.x) * k;
    pitch = clamp(pitch - (e.clientY - t.y) * k, -1.5, 1.5);
    lookGoal = null;
  }
  t.x = e.clientX;
  t.y = e.clientY;
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) toward(pinch / d);
    pinch = d;
  }
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => { touches.delete(e.pointerId); pinch = 0; });
onPhoneTurn((turn, up) => {
  if (inXr()) return;
  yaw += turn;
  pitch = clamp(pitch - up, -1.5, 1.5);
  lookGoal = null;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  toward(Math.exp(clamp(e.deltaY, -60, 60) * 0.0016));
}, { passive: false });
addEventListener('keydown', (e) => {
  if (inXr() || e.target.closest?.('button, input')) return;
  const k = { ArrowUp: () => toward(0.94), w: () => toward(0.94), ArrowDown: () => toward(1.06), s: () => toward(1.06), ArrowLeft: () => { yaw -= 0.06; lookGoal = null; }, ArrowRight: () => { yaw += 0.06; lookGoal = null; } }[e.key];
  k?.();
});

let lift = 0, aim = 0;
/** On a tall screen: how far down to look so that the hole sits in the middle of what the panels leave clear (rad). */
function clearAim() {
  if (inXr() || st.lab || innerWidth >= innerHeight) return 0;
  const panel = $('.card');
  const top = dash.el.hidden ? 0 : dash.el.getBoundingClientRect().bottom;
  const bottom = panel.hidden ? innerHeight * 0.8 : panel.getBoundingClientRect().top;
  return Math.atan((1 - (top + bottom) / innerHeight) * Math.tan(eye.fov / 2));
}
const dash = { el: $('.dash'), far: $('[data-far]'), farIn: $('[data-far-in]'), tilt: $('[data-tilt]'), tiltIn: $('[data-tilt-in]'), mine: $('[data-mine]'), theirs: $('[data-theirs]'), mineLabel: $('[data-mine-label]'), theirsLabel: $('[data-theirs-label]'), note: $('[data-note]') };
const toSlider = (r) => Math.log(r / NEAR) / Math.log(FAR / NEAR);
const fallSlider = (r) => Math.log(r / FALL_END) / Math.log(FALL_FROM / FALL_END);
dash.farIn.addEventListener('input', () => {
  const x = +dash.farIn.value;
  if (!fall) goal.r = NEAR * (FAR / NEAR) ** x;
  else if (!fall.over) {
    // Scrubbing the plunge holds it there.
    st.r = FALL_END * 1.05 * (FALL_FROM / FALL_END) ** x;
    fall.paused = true;
    stage.render();
  }
});
dash.tiltIn.addEventListener('input', () => { goal.tilt = +dash.tiltIn.value; });

// ---------------------------------------------------------------- moving: the headset

function xrFrame(rig, dt) {
  // With one hand only, its stick moves you nearer and farther, and turns you.
  const one = rig.comfort.oneHand();
  const c = rig.xr.input.controllers.find((s) => s.motionController?.handedness === (one ?? 'left'));
  const stick = c?.motionController?.getComponent('xr-standard-thumbstick');
  if (!stick || fall) return;
  const { x, y } = stick.axes;
  // Slow, and only while you hold it: about five seconds to halve the distance.
  if (Math.abs(y) > 0.2) goal.r = st.r = clamp(st.r * Math.exp(y * 0.14 * dt * 1.0), NEAR, FAR);
  if (!one && Math.abs(x) > 0.35 && Math.abs(x) > Math.abs(y)) goal.tilt = st.tilt = clamp(st.tilt + x * 8 * dt, -85, 85);
}

// ---------------------------------------------------------------- every frame

const hms = (s) => {
  const t = Math.max(0, s);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`;
};
const km = (r) => {
  const m = (r * SGR_A.rs) / 1e9;
  return m >= 10 ? `${Math.round(m)} million km` : m >= 1 ? `${m.toFixed(1)} million km` : `${Math.round((m * 1000) / 10) * 10 || Math.round(m * 1000)} thousand km`;
};
let lastLine = null, sinceDash = 0;

function readout() {
  const rate = fall ? null : st.orbit && st.r >= ORBIT_MIN ? orbitRate(st.r) : hoverRate(st.r);
  const legend = st.marks ? [['#0db3ff', 'last orbit, 3'], ['#ff8c0d', 'light orbits, 1.5']] : [];
  const where = `${st.r >= 10 ? st.r.toFixed(1) : st.r.toFixed(2)} radii`;
  let rows, note;
  if (fall) {
    const left = fallTime(st.r) * SGR_A.crossing;
    const toHorizon = (fallTime(st.r) - fallTime(1)) * SGR_A.crossing;
    const t = st.r > 1 ? toHorizon : left;
    const seen = 1 / (1 + 1 / Math.sqrt(st.r));
    rows = [['From the middle', km(st.r)], [st.r > 1 ? 'To the horizon' : 'To the end', t > 90 ? `${(t / 60).toFixed(1)} min` : `${t.toFixed(1)} s`], ['A clock behind you', `runs at ${Math.round(seen * 100)}%`]];
    note = fall.paused ? 'Held' : fall.speed > 1.6 ? `Hurried ${fall.speed >= 10 ? Math.round(fall.speed) : fall.speed.toFixed(1)} times` : 'Real time';
    dash.mineLabel.textContent = rows[1][0];
    dash.mine.textContent = rows[1][1];
    dash.theirsLabel.textContent = 'Clock behind you';
    dash.theirs.textContent = `${Math.round(seen * 100)}%`;
  } else {
    const slow = (1 - rate) * 100;
    rows = [['Distance', where], ['Your clock', hms(mine)], ['Far away', hms(theirs)]];
    note = `Your clock runs ${slow < 10 ? slow.toFixed(1) : Math.round(slow)}% slow`;
    dash.mineLabel.textContent = 'Your clock';
    dash.theirsLabel.textContent = 'Far away';
    dash.mine.textContent = hms(mine);
    dash.theirs.textContent = hms(theirs);
  }
  dash.far.textContent = fall ? km(st.r) : where;
  dash.note.textContent = legend.length ? `Blue line: 3 radii. Orange: 1.5` : note;
  dash.tilt.textContent = `${Math.round(st.tilt)}°`;
  if (document.activeElement !== dash.farIn || !dash.farIn.matches(':active')) dash.farIn.value = fall ? fallSlider(st.r) : toSlider(st.r);
  if (!dash.tiltIn.matches(':active')) dash.tiltIn.value = goal.tilt;
  if (inXr()) platform.write(note, rows, legend);
}

function frame(dt) {
  time += dt;
  if (fall) {
    if (!fall.paused && st.fade > 0.2) {
      // Your own time runs this many times too fast: hurried outside the horizon, real inside it.
      const real = 1 / (SGR_A.crossing * Math.sqrt(st.r));
      const shown = real + Math.max(0, st.r - 1) * 0.08;
      fall.speed = shown / real;
      st.r = Math.max(FALL_END, st.r - shown * dt);
      if (st.r <= FALL_END) endFall();
    }
    if (!fall?.over) {
      const line = fallLine();
      if (line !== lastLine) {
        lastLine = line;
        stage.render();
      }
    }
  } else {
    const k = 1 - Math.exp(-dt * 2.6);
    st.r *= (goal.r / st.r) ** k;
    st.tilt += (goal.tilt - st.tilt) * k;
    if (st.orbit) st.turn = goal.turn = (st.turn + (dt * 2 * Math.PI) / ORBIT_SECONDS) % (2 * Math.PI);
    else st.turn += Math.atan2(Math.sin(goal.turn - st.turn), Math.cos(goal.turn - st.turn)) * k;
    const rate = st.orbit && st.r >= ORBIT_MIN ? orbitRate(st.r) : hoverRate(st.r);
    mine += dt * rate;
    theirs += dt;
    if (st.orbit && st.r < ORBIT_MIN) goal.r = Math.max(goal.r, ORBIT_MIN + 0.01);
  }
  if (lookGoal && !inXr()) {
    const k = 1 - Math.exp(-dt * 3);
    yaw += (lookGoal.yaw - yaw) * k;
    pitch += (lookGoal.pitch - pitch) * k;
    if (Math.abs(lookGoal.pitch - pitch) < 0.002 && Math.abs(lookGoal.yaw - yaw) < 0.002) lookGoal = null;
  }
  lift += (aim - lift) * (1 - Math.exp(-dt * 4));
  eye.rotation.set(clamp(pitch + lift, -1.5, 1.5), yaw, 0);
  // A tall, narrow screen needs a taller view to keep the hole's width in it.
  const aspect = engine.getAspectRatio(eye);
  const wide = aspect >= 1.1 ? 0.95 : clamp(2 * Math.atan(Math.tan(0.5) / aspect), 0.95, 1.45);
  // Close in, the hole outgrows the screen: the view widens to keep its edge in sight for longer.
  eye.fov = wide + (1.85 - wide) * (fall?.over || st.lab ? 0 : clamp((5 - st.r) / (fall ? 4 : 2.5), 0, 1));
  lab.update(dt);
  // The disk's light on the deck.
  glow.intensity = (st.disk ? 0.9 : 0.12) * st.fade;
  hemi.intensity = 0.2 + 0.25 * st.fade;
  drawSky();
  sinceDash += dt;
  if (sinceDash > 0.1) {
    sinceDash = 0;
    aim = clearAim();
    readout();
  }
}

let last = performance.now();
engine.runRenderLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frame(dt);
  scene.render();
});

const card = $('.bar');
new ResizeObserver(() => document.documentElement.style.setProperty('--bar-top', `${card.offsetHeight}px`)).observe(card);

if (import.meta.env.DEV) {
  window.__hole = {
    st, goal, scene, engine, eye, sky, lab, stage, platform, travel, dive, overview, setLab, setOrbit, TOUR,
    /** Straight to a view, no glide, no card: for screenshots. */
    set(o = {}) {
      if (o.fall !== undefined) {
        fall = o.fall ? { paused: true, over: false, speed: 1 } : null;
        document.body.classList.toggle('in-fall', !!fall);
      }
      for (const k of ['r', 'tilt', 'turn']) if (o[k] !== undefined) goal[k] = st[k] = o[k];
      for (const k of ['disk', 'film', 'marks', 'fade', 'orbit']) if (o[k] !== undefined) st[k] = o[k];
      if (o.yaw !== undefined) { yaw = o.yaw; lookGoal = null; }
      if (o.pitch !== undefined) { pitch = o.pitch; lookGoal = null; }
      if (o.lab !== undefined) setLab(o.lab);
      if (o.card === false) stage.close();
    },
    /** The bare picture: no interface, no deck. */
    bare() {
      for (const el of document.querySelectorAll('header, .card, .bar, .dash, .vr-cta')) el.style.visibility = 'hidden';
      platform.root.setEnabled(false);
    },
  };
}

stage.start(sky.ready).then(() => { dash.el.hidden = false; });

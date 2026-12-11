import { Color4, Engine, FreeCamera, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import './style.css';
import { STOPS } from './content.js';
import { createGloves } from './gloves.js';
import { createBareHands, createPinchFlying } from './hands.js';
import { createMover } from './move.js';
import { sunThrough } from './air.js';
import { ALT, LAP, orbit, untilSun } from './orbit.js';
import { createSky } from './sky.js';
import { createSound } from './sound.js';
import { createStation, loadSolid } from './station.js';
import { onPhoneTurn } from '@vrtor/xr-shell';

const EYE = 1.6, DEG = Math.PI / 180;
const RATES = [1, 10, 60];
const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const v3 = (a) => new Vector3(a[0], a[1], a[2]);

const canvas = $('#scene');
const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1);
scene.skipPointerMovePicking = true;
// The sky is drawn first (group 0); everything else over it, whatever its depth.
scene.onNewMeshAddedObservable.add((m) => { if (!m.renderingGroupId && !m.isSky) m.renderingGroupId = 1; });

const camera = new FreeCamera('camera', new Vector3(0, EYE, 0), scene);
camera.minZ = 0.08;
camera.maxZ = 12000;
camera.inputs.clear();

const sky = createSky(scene);
const station = createStation(scene);
const sound = createSound();
let solid = null, mover = null, gloves = null, rig = null;

const state = { t: STOPS[0].t, rate: 1, step: 0, card: 'tour', jumped: true };
let o = orbit(state.t);
let exposure = 1, night = 0, shade = 1, nextShade = 0;

// ---------------------------------------------------------------- getting about
/** Goes to a stop on the walk: a blink, and you are there. */
let going = false;
async function go(i) {
  if (going || !mover) return;
  going = true;
  state.step = i;
  state.card = 'tour';
  const stop = STOPS[i];
  const there = () => {
    state.t = stop.t;
    state.rate = 1;
    state.jumped = true;
    station.parts.aim(v3(orbit(stop.t).sun), 0, true, orbit(stop.t).sun[1] > -0.345);
    stand(stop);
  };
  try {
    if (inXr()) {
      const cam = rig.camera, f = rig.headForward();
      await rig.moveTo(new Vector3(cam.position.x, 0, cam.position.z), new Vector3(cam.position.x + f.x, cam.position.y, cam.position.z + f.z), there, { eyeHeight: cam.position.y });
    } else if (state.seen) {
      $('.black').classList.add('on');
      await new Promise((r) => setTimeout(r, 280));
      there();
      await new Promise((r) => setTimeout(r, 120));
      $('.black').classList.remove('on');
    } else there();
    state.seen = true;
  } finally {
    going = false;
  }
  stage.show();
}
function stand(stop) {
  const at = v3(stop.at), look = v3(stop.look);
  const eyeAt = (scene.activeCamera ?? camera).globalPosition;
  const yaw = inXr() ? Math.atan2(rig.headForward().x, rig.headForward().z) : 0;
  mover.step(0, { at: eyeAt, positions: {}, thrust: null });
  mover.stand(at, look, yaw);
  const d = look.subtract(at).normalize();
  Object.assign(view, { yaw: 0, pitch: -Math.asin(d.y) });
  const hook = new Vector3();
  mover.nearestRail(at, hook);
  mover.hook(hook);
}

const inXr = () => !!rig?.inXr();
const view = { yaw: 0, pitch: 0 };
const keys = new Set(), jets = new Vector3();
const pointers = new Map();
canvas.addEventListener('pointerdown', (e) => { pointers.set(e.pointerId, e); canvas.setPointerCapture(e.pointerId); sound.start(); });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => pointers.delete(e.pointerId));
let pinch = 0;
canvas.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId);
  if (!was || inXr()) return;
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    const [a, b] = [...pointers.values()];
    const gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) zoom = clamp(zoom * (pinch / gap), 0.25, 1.35);
    pinch = gap;
    return;
  }
  pinch = 0;
  const k = camera.fov / canvas.clientHeight;
  view.yaw -= (e.clientX - was.clientX) * k;
  view.pitch = clamp(view.pitch - (e.clientY - was.clientY) * k, -1.55, 1.55);
});
onPhoneTurn((yaw, pitch) => {
  if (inXr()) return;
  view.yaw += yaw;
  view.pitch = clamp(view.pitch - pitch, -1.55, 1.55);
});
let zoom = 1;
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(clamp(e.deltaY, -80, 80) * 0.002), 0.25, 1.35); }, { passive: false });
const KEYS = { w: [0, 0, 1], s: [0, 0, -1], a: [-1, 0, 0], d: [1, 0, 0], e: [0, 1, 0], q: [0, -1, 0], arrowup: [0, 0, 1], arrowdown: [0, 0, -1], arrowleft: [-1, 0, 0], arrowright: [1, 0, 0], ' ': [0, 1, 0] };
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button, input') && e.key === ' ') return;
  const k = e.key.toLowerCase();
  if (!KEYS[k] || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  sound.start();
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-jet]')) {
  const d = `jet:${b.dataset.jet}`;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(d); sound.start(); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => keys.delete(d));
}

// ---------------------------------------------------------------- words and buttons
const HOW = {
  xr: 'Reach for a handrail and squeeze the grip to hold it, then pull yourself along. Let go while you move and you drift. Left stick: the jetpack. Right stick: turn, rise and sink.',
  bare: 'Reach for a handrail and make a fist to hold it, then pull yourself along. Open your hand while you move and you drift. To fly, point away from this card, pinch finger and thumb, and push that hand the way you want to go. Pinch with both, and turn them, to turn.',
  flat: 'Drag to look round. W, A, S, D or the arrow keys fly the jetpack; E and Q go up and down.',
  touch: 'Drag to look round. Close this card for the jetpack\'s buttons.',
};
const handsOnly = () => rig.xr.input.controllers.some((c) => c.inputSource.hand);
const touch = matchMedia('(pointer: coarse)').matches;
function content() {
  const stop = STOPS[state.step];
  return {
    kicker: `${state.step + 1} of ${STOPS.length} · ${stop.name}`,
    title: stop.title,
    body: stop.how ? `${stop.body} ${inXr() ? (handsOnly() ? HOW.bare : HOW.xr) : ''}`.trim() : stop.body,
    fact: stop.how && !inXr() ? HOW[touch ? 'touch' : 'flat'] : stop.fact,
    actions: [
      ...(state.step > 0 ? [act('Back', () => go(state.step - 1))] : []),
      act(state.step < STOPS.length - 1 ? 'Next' : 'Start again', () => go((state.step + 1) % STOPS.length), { primary: true }),
    ],
  };
}
const inDay = () => o.sun[1] > -0.345;
function skip() {
  state.t = (state.t + untilSun(state.t, !inDay()) - 25 + LAP) % LAP;
  state.rate = 1;
  state.jumped = true;
  stage.render();
}
function faster() {
  state.rate = RATES[(RATES.indexOf(state.rate) + 1) % RATES.length];
  stage.render();
}
const controls = () => [
  act(inDay() ? 'See the sunset' : 'See the sunrise', skip),
  act(state.rate === 1 ? 'Real time' : `Time ×${state.rate}`, faster, { pressed: state.rate !== 1 }),
  act('Tether', () => { mover.tethered = !mover.tethered; stage.render(); }, { pressed: !!mover?.tethered }),
  act('Sound', () => { sound.start(); sound.set(!sound.on); stage.render(); }, { pressed: sound.on }),
];
const stage = createStage({
  code: 'iss', scene, engine, content,
  bar: () => [...(stage.isOpen ? [] : [act('Tour', () => stage.show(), { primary: true })]), ...controls()],
  tools: controls,
  hint: () => (stage.isOpen || touch ? '' : 'Drag to look · WASD to fly · E, Q up and down'),
  xr: { floorMeshes: [], walk: false, near: false, ownHands: true },
  clip: { minZ: 0.05, maxZ: 12000 },
  onEnter: () => { arriving = 5; sound.start(); },
  onExit: () => {
    gloves?.hide();
    hold.left = hold.right = null;
    stand(STOPS[state.step]);
  },
  onXrFrame: (r, dt) => xrFrame(r, dt),
  stats: () => ({ t: Math.round(state.t), ...station.drawing, tiles: sky.tiles, tris: Math.round(engine._drawCalls?.current ?? 0) }),
});
let arriving = 0;

// ---------------------------------------------------------------- in the headset: hands, and the sticks
const hold = { left: null, right: null };
const palms = { left: null, right: null };
let turned = false, wasBare = false;
const stickOf = (mc) => mc?.getComponent('xr-standard-thumbstick')?.axes ?? { x: 0, y: 0 };
const pulse = (source, k, ms) => source?.motionController?.pulse?.(k, ms)?.catch?.(() => undefined);
const bare = createBareHands(), pinchFlying = createPinchFlying();
function xrFrame(r, dt) {
  rig = r;
  if (!mover) return;
  if (handsOnly() !== wasBare) {
    wasBare = handsOnly();
    stage.render();
  }
  if (arriving > 0 && --arriving === 0) {
    rig.xr.teleportation?.detach?.();
    stand(STOPS[state.step]);
  }
  const at = rig.camera.globalPosition;
  palms.left = palms.right = null;
  let push = null, spin = 0, rise = 0;
  // Someone with one hand pushes and turns with the same stick.
  const one = rig.comfort?.oneHand?.() ?? null;
  const tracked = rig.xr.baseExperience.featuresManager.getEnabledFeature('xr-hand-tracking');
  const using = { left: null, right: null }, pinches = { left: null, right: null };
  for (const source of rig.xr.input.controllers) {
    const side = source.inputSource.handedness;
    if (side === 'left' || side === 'right') using[side] = source;
  }
  for (const side of ['left', 'right']) {
    const source = using[side], mc = source?.motionController;
    let pos = null, closed = 0;
    if (!source || source.inputSource.hand) {
      const h = bare.read(side, source ? tracked?.getHandByControllerId(source.uniqueId) : null, dt);
      if (h) {
        pos = h.at;
        closed = h.closed;
        if (h.pinched) pinches[side] = h.pinch;
        gloves?.wear(side, { at: h.wrist, q: h.q }, Math.max(closed, hold[side]?.what ? 1 : 0), dt);
      } else gloves?.wear(side, null);
    } else {
      const grip = source.grip ?? source.pointer;
      pos = grip.getAbsolutePosition().clone();
      closed = mc?.getComponent('xr-standard-squeeze')?.value ?? 0;
      if (mc?.rootMesh) mc.rootMesh.setEnabled(false);
      gloves?.wear(side, { grip, pointer: source.pointer }, Math.max(closed, hold[side] ? 1 : 0), dt);
      const s = stickOf(mc);
      if (side === (one ?? 'left') && Math.hypot(one ? 0 : s.x, s.y) > 0.15) {
        const f = rig.camera.getDirection(Vector3.Forward()), x = rig.camera.getDirection(Vector3.Right());
        push = f.scale(-s.y).add(x.scale(one ? 0 : s.x));
      }
      if (side === (one ?? 'right')) {
        if (Math.abs(s.x) > 0.7 && Math.abs(s.x) > Math.abs(s.y)) {
          if (!turned) spin = Math.sign(s.x) * 30 * DEG;
          turned = true;
        } else if (Math.abs(s.x) < 0.3) turned = false;
        if (!one && Math.abs(s.y) > 0.2 && Math.abs(s.y) > Math.abs(s.x)) rise = -s.y;
      }
    }
    palms[side] = pos;
    if (!pos) {
      if (hold[side]) mover.release(side);
      hold[side] = null;
      continue;
    }
    const was = hold[side];
    if (!was && closed > 0.6) {
      const what = mover.grab(side, pos);
      hold[side] = { what };
      if (what) {
        sound.grab();
        pulse(source, 0.6, 45);
      }
    } else if (was && closed < 0.35) {
      mover.release(side);
      hold[side] = null;
    } else if (!was) {
      // A hand near a rail feels it.
      const can = mover.canGrab(pos) === 'rail';
      if (can && !near[side]) pulse(source, 0.15, 18);
      near[side] = can;
    }
  }
  const flown = pinchFlying.step(pinches, (side) => !hold[side] && !near[side] && !rig.xr.pointerSelection?.getMeshUnderPointer(using[side]?.uniqueId));
  if (flown.push) push = (push ?? new Vector3()).add(flown.push);
  if (rise) push = (push ?? new Vector3()).add(new Vector3(0, rise, 0));
  spin += flown.spin;
  if (spin) mover.spin(Vector3.Up(), spin);
  step(dt, at, palms, push);
}
const near = { left: false, right: false };

let bumpAt = 0;
function step(dt, at, positions, push) {
  mover.step(dt, { at, positions, thrust: push, brake: inXr() ? (mover.holding() ? 0 : 0.05) : 1.1 });
  sound.jets(push ? Math.min(1, push.length()) : 0);
  if (mover.bumped > 0.12 && performance.now() - bumpAt > 400) {
    bumpAt = performance.now();
    sound.bump(mover.bumped);
  }
}

// ---------------------------------------------------------------- the tether
const rope = (() => {
  const n = 25, path = Array.from({ length: n }, (_, i) => new Vector3(0, 0, i * 0.01));
  const mat = new StandardMaterial('rope', scene);
  mat.disableLighting = true;
  let mesh = MeshBuilder.CreateTube('rope', { path, radius: 0.005, tessellation: 5, updatable: true }, scene);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  let lag = new Vector3();
  return (at, dt, light) => {
    mesh.setEnabled(!!mover?.anchored && inXr());
    if (!mesh.isEnabled()) return;
    mat.emissiveColor.set(light, light * 0.98, light * 0.94);
    const f = rig.headForward();
    const from = at.add(new Vector3(f.x * 0.12, -0.72, f.z * 0.12)), to = mover.toRoom(mover.anchor);
    const far = Vector3.Distance(from, to), slack = Math.max(0.05, Math.min(1.2, (28 - far) * 0.05));
    lag = Vector3.Lerp(lag, mover.drift, 1 - Math.exp(-dt * 1.5));
    const side = Vector3.Cross(to.subtract(from), new Vector3(0.3, 1, 0.2)).normalize();
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), bow = 4 * t * (1 - t);
      Vector3.LerpToRef(from, to, t, path[i]);
      path[i].addInPlace(side.scale(bow * slack * 0.35 * Math.sin(t * 5 + 0.6))).addInPlace(lag.scale(bow * 0.5)).addInPlaceFromFloats(0, -bow * slack * 0.18, 0);
    }
    mesh = MeshBuilder.CreateTube('rope', { path, instance: mesh });
  };
})();

// ---------------------------------------------------------------- the readouts
/** What is below, by when (seconds into the lap) you pass over it. */
const OVER = [[0, 'South Pacific'], [700, 'Patagonia, Chile'], [800, 'Argentina'], [930, 'South Atlantic'], [1140, 'Brazil'], [1290, 'South Atlantic'], [1800, 'Atlantic, at the equator'], [2030, 'Senegal'], [2090, 'Mauritania'], [2190, 'Sahara, Mali'], [2270, 'Sahara, Algeria'], [2500, 'Mediterranean'], [2570, 'Sardinia'], [2620, 'Italy'], [2680, 'Adriatic Sea'], [2720, 'Bosnia'], [2780, 'Romania'], [2840, 'Ukraine'], [2960, 'Russia'], [3120, 'Kazakhstan'], [3420, 'Mongolia'], [3700, 'China'], [3985, 'East China Sea'], [4080, 'Philippine Sea'], [4430, 'West Pacific'], [4560, 'New Guinea'], [4800, 'Coral Sea'], [5060, 'South Pacific'], [5360, 'New Zealand'], [5440, 'South Pacific']];
const over = () => OVER.filter(([t]) => t <= state.t).at(-1)[1];
const mins = (s) => (s >= 90 ? `${Math.round(s / 60)} min` : `${Math.max(0, Math.round(s / 5) * 5)} s`);
let readAt = 0, wasDay = null;
function readout() {
  const now = performance.now();
  if (now - readAt < 500) return;
  readAt = now;
  const day = inDay(), until = untilSun(state.t, !day);
  if (day !== wasDay) {
    wasDay = day;
    stage.render();
  }
  if (inXr()) {
    const tie = mover.anchored ? `${Vector3.Distance(mover.eye(), mover.anchor).toFixed(0)} of 26 m` : mover.tethered ? 'Hook a rail' : 'OFF';
    gloves?.cuff({
      title: 'EVA CUFF CHECKLIST',
      rows: [['Over', over()], ['Height', '420 km'], ['Speed', '27,600 km/h'], [day ? 'Sunset in' : 'Sunrise in', mins(until)], ['Tether', tie], ['Drift', `${(mover.drift.length() * 100).toFixed(0)} cm/s`]],
    });
    return;
  }
  $('[data-over]').textContent = over();
  $('[data-next]').textContent = day ? 'Sunset in' : 'Sunrise in';
  $('[data-until]').textContent = mins(until);
}

// ---------------------------------------------------------------- each frame
let fine = touch ? 0.7 : 1, weighAt = 0, wasXr = false;
const sunS = new Vector3(), sunR = new Vector3(), downR = new Vector3(), lamp = new Vector3();
scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
  state.t = (state.t + state.rate * dt) % LAP;
  o = orbit(state.t);
  sunS.set(...o.sun);
  station.parts?.aim(sunS, state.rate * dt, state.jumped, inDay());
  const cam = scene.activeCamera ?? camera;
  if (!inXr()) {
    const tall = engine.getRenderHeight() > engine.getRenderWidth();
    camera.fov += (clamp((tall ? 1.25 : 0.95) * zoom, 0.2, 1.5) - camera.fov) * (1 - Math.exp(-dt * 8));
    const k = 1 - Math.exp(-dt * 14);
    camera.rotation.y += (view.yaw - camera.rotation.y) * (state.jumped ? 1 : k);
    camera.rotation.x += (view.pitch - camera.rotation.x) * (state.jumped ? 1 : k);
    if (mover) {
      jets.setAll(0);
      for (const key of keys) jets.addInPlace(v3(key.startsWith('jet:') ? key.slice(4).split(',').map(Number) : KEYS[key]));
      let push = null;
      if (jets.lengthSquared() > 0) {
        push = camera.getDirection(Vector3.Forward()).scale(jets.z).add(camera.getDirection(Vector3.Right()).scale(jets.x)).add(new Vector3(0, jets.y, 0)).scale(1.6);
      }
      step(dt, camera.globalPosition, {}, push);
    }
  }
  if (!mover) return;
  const head = cam.globalPosition;
  station.root.position.copyFrom(mover.place);
  station.root.rotationQuaternion.copyFrom(mover.turn);
  station.root.computeWorldMatrix(true);
  const eye = mover.toStation(head);

  sunS.applyRotationQuaternionToRef(mover.turn, sunR);
  downR.set(0, -1, 0).applyRotationQuaternionInPlace(mover.turn);
  // How much of the Sun you can see past the station: looked up a few times a second, eased.
  if (performance.now() > nextShade || state.jumped) {
    nextShade = performance.now() + 60;
    shadeTo = solid.clear(eye, sunS);
  }
  shade += (shadeTo - shade) * (state.jumped ? 1 : 1 - Math.exp(-dt * 14));

  // Your eyes: narrowed in the Sun, opening to the dark over some seconds.
  const tint = sunThrough(ALT, o.sun[1]);
  const light = Math.max(...tint);
  const target = Math.exp(Math.log(1.2) + Math.log(20) * (1 - smooth(0.0, 0.35, light)));
  const rate = target > exposure ? 0.35 : 1.6;
  exposure = state.jumped ? target : Math.exp(Math.log(exposure) + (Math.log(target) - Math.log(exposure)) * (1 - Math.exp(-dt * rate)));
  night = smooth(4, 18, exposure);

  sky.tint = sky.update(o, { dt, head, turn: mover.turn, exposure, night, shows: shade, points: inXr() ? 1.3 : Math.max(0.9, engine.getRenderHeight() / 1000), lap: LAP });
  const sunColor = new Vector3(...sky.tint);
  const g = 0.52 * Math.max(0, (o.sun[1] + 0.12) / 1.12) + 0.0009;
  const earthColor = new Vector3(g * 0.90, g * 0.97, g * 1.07);
  const lampOn = 0.05 * smooth(2, 9, exposure);
  lamp.copyFrom(cam.getDirection(Vector3.Forward()));
  const lampS = mover.toStation(lamp.add(mover.place));
  station.aim(sunS, state.jumped);
  // Nearer pieces get the finer model; how near, by what this device can draw smoothly.
  if (performance.now() > weighAt) {
    weighAt = performance.now() + 1500;
    if (inXr() !== wasXr) {
      wasXr = inXr();
      fine = wasXr || touch ? 0.7 : 1;
    } else fine = clamp(fine * (engine.getFps() < (inXr() ? 66 : 45) ? 0.85 : 1.04), 0.35, inXr() || touch ? 0.9 : 1);
  }
  station.detail(eye, { near: 9 * fine, mid: 32 * fine });
  station.update({ sun: sunS, sunColor, earthColor, eye, lampDir: lampS, lamp: lampOn, exposure });
  const bright = clamp((0.6 * light * (0.3 + 0.7 * shade) + g + lampOn) * exposure, 0, 1);
  gloves?.light({ sunRoom: sunR, downRoom: downR, sunColor, earthColor, head, lamp: lampOn, exposure, shade, pageLight: bright });
  if (inXr()) rope(head, dt, 0.15 + 0.6 * bright);
  else rope(head, dt, 0);
  readout();
  document.body.classList.toggle('card-open', stage.isOpen);
  state.jumped = false;
});
let shadeTo = 1;

engine.runRenderLoop(() => scene.render());
async function load() {
  const rails = fetch(`${import.meta.env.BASE_URL}station/rails.json`).then((r) => r.json());
  await Promise.all([
    sky.load((s) => orbit(s).axes[1]),
    station.load((text) => stage.progress(text)),
    loadSolid(() => station.parts).then((s) => { solid = s; }),
    createGloves(scene, `${import.meta.env.BASE_URL}models/glove.glb`).then((g) => { gloves = g; }).catch((err) => console.warn('[iss] no gloves', err)),
  ]);
  mover = createMover(solid, await rails, station.parts);
  mover.step(0, { at: camera.globalPosition, positions: {}, thrust: null });
  station.parts.aim(v3(o.sun), 0, true, true);
  stand(STOPS[0]);
  state.seen = true;
}
stage.start(load()).then(() => {
  rig = stage.rig;
  $('.flight').hidden = false;
  $('.jets').hidden = false;
});

if (import.meta.env.DEV) {
  window.__iss = {
    state, view, scene, engine, station, sky, STOPS, camera, sound, sunS, bareHands: bare, pinchFlying, get rig() { return rig; },
    get mover() { return mover; }, get gloves() { return gloves; }, get exposure() { return exposure; }, get solid() { return solid; },
    go,
    /** Stands at `at` looking to `look` (station axes), `t` seconds into the lap. */
    put(at, look, t, rate = 0) {
      if (t !== undefined) state.t = t;
      state.rate = rate;
      state.jumped = true;
      stage.close();
      station.parts.aim(v3(orbit(state.t).sun), 0, true, orbit(state.t).sun[1] > -0.345);
      stand({ at, look });
    },
    bare() { for (const s of ['.card', '.bar', '.flight', '.top']) $(s).style.display = 'none'; },
  };
}

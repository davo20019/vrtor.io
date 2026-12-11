// VRtor Roadster (/rds): a full-size model of the second-generation Roadster revealed on 15 October 2026,
// built in assets-src/roadster with the building-3d-replicas skill, in the pale studio of Tesla's film
// (studio.js). Walk round it, open its butterfly doors and raise its wing.
// Flat screens: an orbit camera, set views, and an HTML card (About brings it back). Headset: walk and
// teleport round the studio; A, X or the menu button opens and closes the card. Other visitors show up as
// avatars and can talk (presence, from xr-shell).
import {
  ArcRotateCamera,
  Color3,
  DefaultRenderingPipeline,
  DirectionalLight,
  Engine,
  GlowLayer,
  HDRFiltering,
  ImageProcessingConfiguration,
  LoadAssetContainerAsync,
  PointerEventTypes,
  Quaternion,
  RenderTargetTexture,
  Scene,
  ShadowGenerator,
  Vector3,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import {
  continueInVr,
  createCard,
  createMenuControls,
  createPresence,
  createXr,
  mountPresenceControls,
  orbitPose,
  presenceCard,
  roomsCard,
  startHeadsetLog,
  xrPose,
  xrSupported,
} from '@vrtor/xr-shell';
import { createStudio, reflections } from './studio.js';
import './style.css';

const BASE = import.meta.env.BASE_URL;
/** The model's version: its files are cached for an hour at a stable path, so the app asks for this one. */
const MODEL_V = '20261210a';
/** Seconds for a door to open or shut. */
const DOOR_SECONDS = 1.4;
/** The turntable's speed, rad/s: once round in about 50 s. */
const TURN_SPEED = 0.125;

const $ = (sel) => document.querySelector(sel);
const canvas = $('#scene');
const ui = {
  loading: $('.loading'),
  pct: $('.loading-pct'),
  retry: $('[data-retry]'),
  card: $('.card'),
  kicker: $('.card-kicker'),
  title: $('.card-title'),
  body: $('.card-body'),
  fact: $('.card-fact'),
  actions: $('.card-actions'),
  vr: $('[data-enter-vr]'),
  bar: $('.bar'),
  doors: $('[data-doors]'),
  wing: $('[data-wing]'),
  turn: $('[data-turn]'),
  lights: $('[data-lights]'),
  menu: $('[data-menu]'),
  views: [...document.querySelectorAll('[data-view]')],
  hint: $('.hint'),
};

const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
const scene = new Scene(engine);
scene.clearColor.set(0.5, 0.5, 0.52, 1);
scene.ambientColor = new Color3(0.25, 0.25, 0.27);
const ip = scene.imageProcessingConfiguration;
ip.toneMappingEnabled = true;
ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
ip.exposure = 1.0;
ip.contrast = 1.1;
ip.vignetteEnabled = true;
ip.vignetteWeight = 1.6;
ip.ditheringEnabled = true;

/** Looking at the front left three-quarter, as the reveal photos do. */
const HOME = { alpha: Math.PI / 2 + 0.8, beta: 1.33, radius: 6.6, target: new Vector3(0, 0.62, 0) };
const camera = new ArcRotateCamera('orbit', HOME.alpha, HOME.beta, HOME.radius, HOME.target.clone(), scene);
camera.minZ = 0.02;
camera.maxZ = 200;
camera.lowerRadiusLimit = 2.2;
camera.upperRadiusLimit = 16;
camera.lowerBetaLimit = 0.03;
camera.upperBetaLimit = 1.52;
camera.wheelDeltaPercentage = 0.01;
camera.pinchDeltaPercentage = 0.004;
camera.panningSensibility = 0;
camera.attachControl(canvas, true);
// Desktop and phone only: the headset keeps its own MSAA layer, and the materials tone-map themselves.
const pipeline = new DefaultRenderingPipeline('sharp-view', false, scene, [camera]);
pipeline.imageProcessingEnabled = false;
pipeline.samples = engine.webGLVersion > 1 ? 4 : 1;
pipeline.fxaaEnabled = pipeline.samples < 2;

// ---------------------------------------------------------------- the studio

const studio = createStudio(scene, BASE);
/** A key light high over the front left, so the shoulders and the hood's facets read. */
const TO_KEY = new Vector3(-0.3, 0.9, 0.3).normalize();
const key = new DirectionalLight('key', TO_KEY.scale(-1), scene);
key.position = TO_KEY.scale(20);
/** The key's strength with the studio lit; with the lights out it comes from low on the car's left. */
const KEY_LIT = 0.35;
key.intensity = KEY_LIT;
key.specular = Color3.Black();       // the paint and the glass mirror the studio's lights, not this one
const shadows = new ShadowGenerator(2048, key);
shadows.usePercentageCloserFiltering = true;
shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
shadows.bias = 0.003;
shadows.normalBias = 0.03;
key.autoCalcShadowZBounds = true;
/** The shadow is drawn once; a door or the turntable moving asks for it again. */
let shadowStale = false;
const shadowMoved = () => { shadowStale = true; };
scene.onBeforeRenderObservable.add(() => {
  if (!shadowStale) return;
  shadowStale = false;
  shadows.getShadowMap().resetRefreshCounter();
});

// White paint and gold glass show what surrounds them: the studio as an HDR cube map (studio.js), then
// blurred for every roughness, as a photographed environment would be.
scene.environmentIntensity = 1.0;
/** Resolves once the reflections are ready. */
const mirrored = (async () => {
  const cube = reflections(scene);
  void cube.sphericalPolynomial;                  // the soft light from all round, read before the filtering replaces it
  try {
    await new HDRFiltering(engine, { quality: 512 }).prefilter(cube);
  } catch (e) {
    console.warn('[rds] reflections are not filtered', e);
  }
  scene.environmentTexture = cube;
})();

// Flat screens only: the lamps glow.
const lampGlow = new GlowLayer('lamps', scene, { mainTextureRatio: 0.5, blurKernelSize: 48 });
lampGlow.intensity = 0.35;
lampGlow.customEmissiveColorSelector = (mesh, sub, mat, out) => {
  const lamp = /light_front|light_rear|headlamp|red$/.test(mat?.name ?? '');
  if (lamp) out.set(mat.emissiveColor.r, mat.emissiveColor.g, mat.emissiveColor.b, 1);
  else out.set(0, 0, 0, 1);
};
function flatEffects(on) {
  lampGlow.isEnabled = on;
  ip.vignetteEnabled = on;
}
flatEffects(true);

/** The studio's lights: 1 on, 0 out; `lit` eases to `litTarget`. */
let lit = 1;
let litTarget = 1;
const TO_SIDE = new Vector3(-0.8, 0.5, 0.35).normalize();
function setLights(on) {
  litTarget = on ? 1 : 0;
  render();
}
function moveLights(dt) {
  if (lit === litTarget) return;
  lit = litTarget > lit ? Math.min(1, lit + dt / 1.2) : Math.max(0, lit - dt / 1.2);
  const k = lit * lit;
  studio.dim(k);
  scene.environmentIntensity = 0.025 + 0.975 * k;
  lampGlow.intensity = 0.35 + 0.5 * (1 - lit);
  // the key fades out, changes place, and fades in again
  const side = lit < 0.5;
  key.intensity = side ? 0.5 * (1 - lit * 2) : KEY_LIT * (lit * 2 - 1);
  const to = side ? TO_SIDE : TO_KEY;
  if (!key.position.equalsWithEpsilon(to.scale(20), 0.01)) {
    to.scaleToRef(-1, key.direction);
    key.position = to.scale(20);
    shadowMoved();
  }
}

// ---------------------------------------------------------------- the car

/** The car stands on the turntable and turns with it. */
const pose = studio.table;
/** Doors by node name (door_l, door_r): node, axis, how far it opens, and how far open it is now (0..1). */
const doors = {};
/** The active rear wing: t runs through its poses (0 stowed, 1 long tail, 2 downforce); null until the model loads. */
let wing = null;
let turning = false;
let turns = 0;

async function loadCar() {
  const info = await (await fetch(`${BASE}models/roadster.json?v=${MODEL_V}`)).json();
  const container = await LoadAssetContainerAsync(`${BASE}models/roadster.glb?v=${MODEL_V}`, scene, {
    onProgress: (e) => e.lengthComputable && (ui.pct.textContent = `${Math.round((e.loaded / e.total) * 100)}%`),
  });
  container.addAllToScene();
  const root = container.meshes[0];
  root.parent = pose;
  for (const m of container.meshes) {
    if (m.getTotalVertices() === 0) continue;
    if (m.material?.name !== 'glass') shadows.addShadowCaster(m, false);
    m.receiveShadows = m.material?.name !== 'glass';
    // the vertex colours are baked shade, their alpha always 1
    m.hasVertexAlpha = false;
  }
  for (const mat of container.materials) {
    if (mat.name === 'glass') {
      mat.backFaceCulling = false;       // an open door's glass is seen from inside too
    }
  }
  // The doors' nodes sit on their hinges, so turning the node about the json's axis swings the door.
  // The axis is in glTF's frame, which is the node's own (the loader's root does the change to Babylon's).
  for (const [name, d] of Object.entries(info.doors ?? {})) {
    const node = container.transformNodes.find((n) => n.name === name);
    if (!node) continue;
    node.rotationQuaternion ??= Quaternion.Identity();
    const meshes = new Set(node.getChildMeshes());
    doors[name] = { node, axis: Vector3.FromArray(d.axis).normalize(), open: (d.openDeg * Math.PI) / 180, t: 0, target: 0, meshes };
  }
  if (info.wing) {
    const find = (name) => container.transformNodes.find((n) => n.name === name);
    const node = find(info.wing.node);
    if (node) {
      node.rotationQuaternion ??= Quaternion.Identity();
      // The model's nodes are in millimetres under a root scaled to metres.
      const poses = info.wing.poses.map((p) => ({ name: p.name, angle: (p.deg * Math.PI) / 180, y: p.shift[0] * 1000, z: p.shift[1] * 1000 }));
      const links = info.wing.links.map((l) => {
        const n = find(l.node);
        n.rotationQuaternion ??= Quaternion.Identity();
        return { node: n, foot: Vector3.FromArray(l.foot).scale(1000), head: Vector3.FromArray(l.head).scale(1000) };
      });
      wing = { node, home: node.position.clone(), poses, links, t: 0, target: 0, meshes: new Set([node, ...links.map((l) => l.node)].flatMap((n) => n.getChildMeshes())) };
      poseWing();
    }
  }
  shadows.getShadowMap().refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  return { root, info, meshes: container.meshes.filter((m) => m.getTotalVertices() > 0) };
}

const doorsOpen = () => Object.values(doors).some((d) => d.target > 0.5);
function setDoors(open) {
  for (const d of Object.values(doors)) d.target = open ? 1 : 0;
  render();
}
/** The wing's button: what the next press does. It goes stowed, long tail, downforce, and back. */
const WING_NEXT = ['Raise wing', 'Wing: downforce', 'Stow wing'];
const wingLabel = () => WING_NEXT[wing?.target ?? 0];
function nextWing() {
  if (wing) wing.target = (wing.target + 1) % wing.poses.length;
  render();
}
function toggleDoor(name) {
  if (name === 'wing') return nextWing();
  const d = doors[name];
  if (!d) return;
  d.target = d.target > 0.5 ? 0 : 1;
  render();
}
const ease = (t) => t * t * (3 - 2 * t);
const wingAt = new Vector3();
/** Stands the wing at wing.t, and each of its links between its foot on the body and its head under the wing. */
function poseWing() {
  const i = Math.min(wing.poses.length - 2, Math.floor(wing.t));
  const a = wing.poses[i];
  const b = wing.poses[i + 1];
  const u = ease(wing.t - i);
  const mix = (p, q, k) => p + (q - p) * k;
  // out of its seat it lifts before it slides back
  const slide = i === 0 ? ease(Math.max(0, (wing.t - 0.15) / 0.85)) : u;
  Quaternion.RotationAxisToRef(Vector3.Right(), mix(a.angle, b.angle, u), wing.node.rotationQuaternion);
  wing.node.position.set(wing.home.x, wing.home.y + mix(a.y, b.y, u), wing.home.z + mix(a.z, b.z, slide));
  for (const l of wing.links) {
    l.head.rotateByQuaternionToRef(wing.node.rotationQuaternion, wingAt);
    wingAt.addInPlace(wing.node.position).subtractInPlace(l.foot);
    const length = wingAt.length();
    Quaternion.FromUnitVectorsToRef(Vector3.Up(), wingAt.scale(1 / length), l.node.rotationQuaternion);
    l.node.scaling.y = length;
  }
}
function moveDoors(dt) {
  let moving = false;
  const step = (d) => {
    if (d.t === d.target) return false;
    const k = dt / DOOR_SECONDS;
    d.t = d.target > d.t ? Math.min(d.target, d.t + k) : Math.max(d.target, d.t - k);
    return (moving = true);
  };
  for (const d of Object.values(doors)) if (step(d)) Quaternion.RotationAxisToRef(d.axis, d.open * ease(d.t), d.node.rotationQuaternion);
  if (wing && step(wing)) poseWing();
  if (moving) shadowMoved();
}
/** Which door a picked mesh belongs to, if any. */
function doorOf(mesh) {
  for (const [name, d] of Object.entries(doors)) if (d.meshes.has(mesh)) return name;
  if (wing?.meshes.has(mesh)) return 'wing';
  return null;
}

// ---------------------------------------------------------------- views (flat screens)

const VIEWS = {
  home: HOME,
  front: { alpha: Math.PI / 2, beta: 1.45, radius: 5.8, target: new Vector3(0, 0.55, 0) },
  side: { alpha: Math.PI, beta: 1.45, radius: 8.6, target: new Vector3(0, 0.55, 0) },
  rear: { alpha: -Math.PI / 2, beta: 1.36, radius: 5.8, target: new Vector3(0, 0.6, 0) },
  top: { alpha: Math.PI, beta: 0.03, radius: 9.5, target: new Vector3(0, 0.6, 0) },
};
let flight = null;
function fly(name) {
  const v = VIEWS[name];
  // The views are of the car, wherever the turntable has turned it.
  flight = { ...v, alpha: v.alpha - pose.rotation.y };
}
function flyStep(dt) {
  if (!flight) return;
  const k = Math.min(1, dt / 0.12);
  Vector3.LerpToRef(camera.target, flight.target, k, camera.target);
  const da = Math.atan2(Math.sin(flight.alpha - camera.alpha), Math.cos(flight.alpha - camera.alpha));
  camera.alpha += da * k;
  camera.beta += (flight.beta - camera.beta) * k;
  camera.radius += (flight.radius - camera.radius) * k;
  if (Math.abs(da) < 0.001 && Math.abs(flight.beta - camera.beta) < 0.001 && Math.abs(camera.radius - flight.radius) < 0.01) flight = null;
}
canvas.addEventListener('pointerdown', () => (flight = null));
/** Portrait screens fit the car's length across; landscape ones its height. */
function fitCamera() {
  camera.fovMode = innerWidth < innerHeight ? ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED : ArcRotateCamera.FOVMODE_VERTICAL_FIXED;
  camera.fov = innerWidth < innerHeight ? 1.0 : 0.8;
}
fitCamera();
/**
 * How far (view units at the target) puts the car in the middle of the space the card leaves: to its right on a
 * wide screen, above it on a narrow one.
 */
function cardShift() {
  const r = ui.card.getBoundingClientRect();
  const aspect = engine.getAspectRatio(camera);
  const tan = camera.radius * Math.tan(camera.fov / 2);
  const halfW = camera.fovMode === ArcRotateCamera.FOVMODE_HORIZONTAL_FIXED ? tan : tan * aspect;
  if (innerWidth > 760) return { x: (((r.right + innerWidth) / 2 - innerWidth / 2) / (innerWidth / 2)) * halfW, y: 0 };
  const halfH = halfW / aspect;
  return { x: 0, y: ((innerHeight / 2 - Math.max(60, r.top) / 2) / (innerHeight / 2)) * halfH * 0.9 };
}
canvas.addEventListener('wheel', () => (flight = null), { passive: true });

// ---------------------------------------------------------------- the card

let rig = null;
let presence = null;
let panel = null;
let busy = true;
let cardOpen = true;
/** Which page of the card: intro, sizes, people, rooms. */
let page = 'intro';
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick: () => { if (!busy) onClick(); }, primary });
const doorAction = (primary = true) => action(doorsOpen() ? 'Close doors' : 'Open doors', () => setDoors(!doorsOpen()), primary);
const wingAction = () => action(wingLabel(), nextWing);
const CONTROLS_XR = 'Left stick: walk. Right stick: forward to teleport, left or right to turn. Point at a door or the wing and pull the trigger to move it. A or X opens and closes this card; B or Y joins other visitors.';
const CONTROLS_FLAT = 'Drag to look around, scroll to zoom. Click a door or the rear wing to move it.';

function content() {
  if (busy) return { kicker: 'Roadster', title: 'Rolling it out…', body: 'Loading the model.', fact: '', actions: [] };
  if (page === 'rooms') return roomsCard('rds', rig, action, () => { page = 'intro'; render(); });
  if (page === 'people' && presence) return presenceCard(presence, action, () => { page = 'intro'; render(); });
  if (page === 'sizes') {
    return {
      kicker: 'Sizes',
      title: '2,825 mm between the axles',
      body: 'Tesla has given the wheelbase (2,825 mm), the width (2 m) and the tyres (295/30 on 20-inch wheels in front, 335/30 on 21-inch behind). Everything else is measured from nine of its photos, each through the camera that took it: 4.59 m long and 1.18 m high, good to about one percent.',
      fact: 'The door hinge and both raised poses of the wing are measured from photos too. Estimated: the sizes inside the cabin, and the links that carry the wing.',
      actions: [action('Back', () => { page = 'intro'; render(); }), doorAction(), wingAction()],
    };
  }
  return {
    kicker: 'Revealed 15 October 2026',
    title: 'Roadster',
    body: 'A full-size model of the new two-seat Roadster, built from Tesla\'s photos and film. Walk round it, open the butterfly doors, raise the rear wing to its long tail and then to full downforce, and stand beside it: the roof comes up to about your chest.',
    fact: inXr() ? CONTROLS_XR : CONTROLS_FLAT,
    actions: [action('Sizes', () => { page = 'sizes'; render(); }), ...peopleAction(), doorAction(), wingAction()],
  };
}
// In the headset the bar isn't visible, so visitors are a page of the card.
function peopleAction() {
  if (!inXr() || !presence || presence.state.status !== 'online') return [];
  const s = presence.state;
  const open = () => { page = 'people'; render(); };
  if (!s.joined) return [action(s.online > 1 ? `Join ${s.online - 1} here` : 'Join others', () => { presence.join(); open(); })];
  return [action(`People · ${s.here}`, open)];
}
/** The headset's strip under the card: what the bar does on a flat screen. */
function tools() {
  if (busy || page === 'people' || page === 'rooms') return [];
  return [
    action(turning ? 'Stop turntable' : 'Turntable', toggleTurn),
    action(litTarget ? 'Lights out' : 'Lights on', () => setLights(!litTarget)),
    action('Change room', () => { page = 'rooms'; cardOpen = true; render(); }),
  ];
}

function render() {
  const data = content();
  ui.doors.textContent = doorsOpen() ? 'Close doors' : 'Open doors';
  if (ui.wing) ui.wing.textContent = wingLabel();
  if (ui.lights) ui.lights.textContent = litTarget ? 'Lights out' : 'Lights on';
  ui.turn.textContent = turning ? 'Stop turning' : 'Turntable';
  for (const b of [ui.doors, ui.wing, ui.turn, ui.lights, ui.menu, ...ui.views].filter(Boolean)) b.disabled = busy;
  if (inXr()) {
    ui.card.hidden = true;
    if (!cardOpen) {
      panel.hide();
      return;
    }
    panel.setContent({ ...data, tools: tools(), onClose: close });
    const f = rig.headForward();
    const a = -0.45;
    panel.place(rig.headPosition(), new Vector3(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a)));
    return;
  }
  panel?.hide();
  ui.card.hidden = !cardOpen;
  if (!cardOpen) return;
  ui.kicker.textContent = data.kicker;
  ui.title.textContent = data.title;
  ui.body.textContent = data.body;
  ui.fact.textContent = data.fact;
  ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((a) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = a.primary ? 'btn btn-primary' : 'btn';
    b.textContent = a.label;
    b.disabled = busy;
    b.addEventListener('click', a.onClick);
    return b;
  }));
}
function close() {
  cardOpen = false;
  page = 'intro';
  render();
  if (!inXr()) canvas.focus({ preventScroll: true });
}
function toggleTurn() {
  turning = !turning;
  render();
}

// Clicking a door (or pointing at it in the headset and pulling the trigger) opens or shuts it.
scene.onPointerObservable.add((info) => {
  if (busy) return;
  const xr = info.event?.pointerType === 'xr';
  if (xr ? info.type !== PointerEventTypes.POINTERDOWN : info.type !== PointerEventTypes.POINTERTAP) return;
  const hit = xr ? info.pickInfo : scene.pick(scene.pointerX, scene.pointerY);
  const name = hit?.hit ? doorOf(hit.pickedMesh) : null;
  if (name) toggleDoor(name);
});

// The card sits just above the bar, however many rows the bar wraps to.
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--bar-top', `${Math.round(innerHeight - ui.bar.getBoundingClientRect().top)}px`);
}).observe(ui.bar);

// ---------------------------------------------------------------- start

async function start() {
  const [car] = await Promise.all([loadCar(), Promise.race([mirrored, new Promise((r) => setTimeout(r, 8000))])]);
  panel = createCard(scene, { name: 'rds-card' });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'rds',
    getPose: () => (inXr() ? xrPose(rig) : orbitPose(camera, studio.floors)),
    onChange: (state) => {
      refreshBar(state);
      if (inXr() && cardOpen && !busy && (page === 'people' || page === 'intro')) panel.setContent({ ...content(), tools: tools(), onClose: close });
    },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls'));
  refreshBar(presence.state);
  try {
    if (await xrSupported()) {
      // You arrive at the front left corner, 2 m off it, looking at the car.
      rig = await createXr(scene, { floorMeshes: studio.floors, start: { position: new Vector3(-2.9, 0, 3.6), lookAt: new Vector3(0, 0.7, 0) } });
    }
  } catch (e) {
    console.warn('[rds] VR unavailable', e);
  }
  if (rig) {
    ui.vr.hidden = false;
    document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    let frames = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered);
      frames = entered ? 0 : -1;
      flatEffects(!entered);
      if (!entered) render();
    });
    // A few frames in, the card opens in front of you (the headset knows where you're looking by then).
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (frames < 0 || ++frames < 6) return;
      frames = -1;
      cardOpen = true;
      render();
    });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { cardOpen = true; render(); }, close });
  }
  startHeadsetLog(() => ({ fps: Math.round(engine.getFps()), xr: inXr(), doors: Object.values(doors).map((d) => +d.t.toFixed(2)), turning }));

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    moveDoors(dt);
    moveLights(dt);
    if (turning) {
      pose.rotation.y += TURN_SPEED * dt;
      if (++turns % 6 === 0) shadowMoved();
    }
    if (!inXr()) {
      flyStep(dt);
      // With the card open, the car moves over into the space the card leaves.
      const want = cardOpen && ui.card.offsetWidth ? cardShift() : { x: 0, y: 0 };
      const k = Math.min(1, dt / 0.2);
      camera.targetScreenOffset.x += (want.x - camera.targetScreenOffset.x) * k;
      camera.targetScreenOffset.y += (want.y - camera.targetScreenOffset.y) * k;
    }
  });

  // Hide the loading screen once the car's shaders are compiled, so nothing pops in (8 s at most).
  const until = performance.now() + 8000;
  await new Promise((done) => {
    const check = () => (car.meshes.every((m) => m.isReady(true)) || performance.now() > until ? done() : setTimeout(check, 100));
    check();
  });
  continueInVr(rig, ui.vr);
  ui.loading.hidden = true;
  ui.hint.hidden = false;
  busy = false;
  render();
}

ui.doors.addEventListener('click', () => setDoors(!doorsOpen()));
ui.wing?.addEventListener('click', nextWing);
ui.turn.addEventListener('click', toggleTurn);
ui.lights?.addEventListener('click', () => setLights(!litTarget));
ui.menu.addEventListener('click', () => { cardOpen = !cardOpen || page !== 'intro'; page = 'intro'; render(); });
for (const b of ui.views) b.addEventListener('click', () => fly(b.dataset.view));
ui.vr.addEventListener('click', async () => {
  ui.vr.disabled = true;
  try {
    await rig.enter();
  } catch (e) {
    console.warn('[rds] Enter VR failed', e);
  } finally {
    ui.vr.disabled = false;
  }
});
ui.retry.addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
  if (e.target.matches?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'm' || e.key === 'M') { cardOpen = !cardOpen; page = 'intro'; render(); }
  if (e.key === 'd' || e.key === 'D') setDoors(!doorsOpen());
  if (e.key === 'l' || e.key === 'L') setLights(!litTarget);
  if (e.key === 'w' || e.key === 'W') nextWing();
});
window.addEventListener('resize', () => {
  engine.resize();
  fitCamera();
});
engine.runRenderLoop(() => scene.render());
// `?xrdebug`: the scene in the console, for poking at it.
if (new URLSearchParams(location.search).has('xrdebug')) window.rds = { scene, camera, doors, wing: () => wing, poseWing, moveDoors, engine };
render();
start().catch((e) => {
  console.error('[rds]', e);
  ui.pct.textContent = 'The car could not load. Please try again.';
  ui.retry.hidden = false;
});

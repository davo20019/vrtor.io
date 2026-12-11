// VRtor Titanic (/rms): the ship at her real size on the night of 14 April 1912, her forward first-class staircase,
// and the bow as it lies now. Built from the builders' plans and photographs by the scripts in assets-src/rms
// (spec.md there says what is measured and what is estimated).
//
// Flat screens: look round the ship, then go aboard: drag to look; WASD, the arrow keys, the wheel or a tap on the deck
// to walk. Headset: walk with the left stick, teleport with the right.
import { ArcRotateCamera, Color4, Engine, ImageProcessingConfiguration, Ray, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { act, createStage } from '@vrtor/stage';
import { createSignposts, onPhoneTurn } from '@vrtor/xr-shell';
import { createStair } from './stair.js';
import { createShip } from './ship.js';
import { createWreck } from './wreck.js';
import { ABOUT, SOURCES, STOPS } from './content.js';
import './style.css';

const canvas = document.querySelector('#scene');
const V = (x, y, z) => new Vector3(x, y, z);
const EYE = 1.62;

const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
engine.setHardwareScalingLevel(1 / Math.min(2, devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.01, 0.012, 0.02, 1);
scene.skipPointerMovePicking = true;
const ip = scene.imageProcessingConfiguration;
ip.toneMappingEnabled = true;
ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;

// ---------------------------------------------------------------- cameras

const orbit = new ArcRotateCamera('orbit', -0.5, 1.4, 230, V(0, 8, 0), scene);
Object.assign(orbit, { minZ: 0.5, maxZ: 9000, wheelDeltaPercentage: 0.01, pinchDeltaPercentage: 0.004, lowerRadiusLimit: 25, upperRadiusLimit: 600, upperBetaLimit: 1.555, panningSensibility: 0 });
const walker = new UniversalCamera('walker', V(0, 1.6, 0), scene);
Object.assign(walker, { minZ: 0.05, maxZ: 9000, fov: 1.0, inertia: 0.6, angularSensibility: 1400 });
walker.inputs.removeByType('FreeCameraKeyboardMoveInput');
walker.inputs.removeByType('FreeCameraMouseWheelInput');
if (walker.inputs.attached.touch) {
  walker.inputs.removeByType('FreeCameraTouchInput');
}
let active = orbit;
scene.activeCamera = orbit;
orbit.attachControl(canvas, true);
onPhoneTurn((yaw, pitch) => {
  if (inXr()) return;
  if (active === walker) {
    walker.rotation.y += yaw;
    walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch));
  } else {
    orbit.alpha += yaw; // turning the phone carries you round the ship
    orbit.beta += pitch;
  }
});

function use(cam) {
  if (active === cam) return;
  active.detachControl();
  cam.attachControl(canvas, true);
  active = cam;
  scene.activeCamera = cam;
}

// ---------------------------------------------------------------- places

const places = { ship: createShip(scene, { inXr: () => stage.inXr() }), stair: createStair(scene), wreck: createWreck(scene) };
let place = null;

const veil = document.createElement('div');
veil.className = 'veil';
veil.innerHTML = '<p></p>';
document.body.append(veil);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function load(id) {
  const t = setTimeout(() => (veil.firstChild.textContent = 'Loading…'), 350);
  try {
    await places[id].load((f) => veil.classList.contains('on') && (veil.firstChild.textContent = `Loading… ${Math.round(f * 100)}%`));
  } finally {
    clearTimeout(t);
    veil.firstChild.textContent = '';
  }
}

function switchTo(id) {
  const next = places[id];
  if (place === next) return;
  if (place) {
    place.leave();
    if (inXr()) for (const f of place.floors) stage.rig.xr.teleportation.removeFloorMesh(f);
  }
  place = next;
  const ready = place.enter();
  if (inXr()) for (const f of place.floors) stage.rig.xr.teleportation.addFloorMesh(f);
  return ready;
}

const inXr = () => stage.inXr();
let moving = false;

/** Goes to a place: to stand somewhere in it ({ stand, at }), or to look round it from outside ({ orbit }). */
/** Looks at something from outside. On a tall screen, from further off, with the thing above the card. */
function frame({ target: [x, y, z], alpha, beta, radius }) {
  const tall = innerWidth < innerHeight;
  orbit.setTarget(V(x, y, tall ? z + 22 : z));
  orbit.alpha = alpha;
  orbit.beta = tall ? beta - 0.2 : beta;
  orbit.radius = radius * (tall ? 2.4 : 1);
}

let queued = null;      // asked for while on the way somewhere else: gone to next
async function go(id, spot) {
  if (moving) {
    queued = [id, spot];
    return;
  }
  moving = true;
  try {
    if (inXr()) {
      const stand = V(...(spot.stand ?? spot.vr.stand)), at = V(...(spot.at ?? spot.vr.at));
      await stage.rig.moveTo(stand, at, async () => {
        await load(id);
        await switchTo(id);
        onFloor(stand);
      });
      return;
    }
    veil.classList.add('on');
    await wait(260);
    await load(id);
    await switchTo(id);
    if (spot.stand) {
      use(walker);
      const p = onFloor(V(...spot.stand));
      walker.position.set(p.x, p.y + EYE, p.z);
      walker.setTarget(V(...spot.at));
    } else {
      use(orbit);
      frame(spot.orbit);
    }
    glide = null;
    await new Promise((r) => scene.onAfterRenderObservable.addOnce(r));
  } finally {
    moving = false;
    const q = queued;
    queued = null;
    if (q) go(...q);
    else veil.classList.remove('on');
    stage.render();
  }
}

// ---------------------------------------------------------------- walking on flat screens

const ray = new Ray(Vector3.Zero(), V(0, -1, 0), 6);
function groundAt(x, z, fromY) {
  ray.origin.set(x, fromY, z);
  ray.length = 6;
  const hit = scene.pickWithRay(ray, (m) => place.floors.includes(m) && m.isEnabled());
  return hit?.hit ? hit.pickedPoint.y : null;
}

/** Sets a spot's height to the floor's there, if there is one. */
function onFloor(p) {
  const y = groundAt(p.x, p.z, p.y + 1.6);
  if (y !== null) p.y = y;
  return p;
}

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button')) return;
  keys.add(e.key.toLowerCase());
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
let wheelPush = 0;
let glide = null;
canvas.addEventListener('wheel', (e) => {
  if (active !== walker) return;
  wheelPush += -Math.sign(e.deltaY) * 0.6;
  e.preventDefault();
}, { passive: false });

// A tap on the floor walks there.
let down = null;
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
});
canvas.addEventListener('pointerup', (e) => {
  if (!down || down.id !== e.pointerId || active !== walker || inXr()) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9 || performance.now() - down.t > 350) return;
  const s = canvas.getBoundingClientRect();
  const r = scene.createPickingRay((e.clientX - s.left) * (engine.getRenderWidth() / s.width), (e.clientY - s.top) * (engine.getRenderHeight() / s.height), null, walker);
  r.length = 40;
  const floor = scene.pickWithRay(r, (m) => place.floors.includes(m) && m.isEnabled());
  if (!floor?.hit) return;
  const seen = scene.pickWithRay(r, (m) => m.isEnabled() && m.isVisible && m.metadata?.mat && m.metadata.mat !== 'walk');
  if (seen?.hit && seen.distance < floor.distance - 0.6) return;
  glide = floor.pickedPoint.clone();
});

function step(p, mv, feetNow) {
  const there = groundAt(p.x + mv.x, p.z + mv.z, p.y + 0.4);
  if (there === null || (feetNow !== null && Math.abs(there - feetNow) >= 0.5)) return false;
  p.x += mv.x;
  p.z += mv.z;
  return true;
}

function walk(dt) {
  if (active !== walker || inXr() || !place) return;
  const f = walker.getDirection(Vector3.Forward());
  f.y = 0;
  f.normalize();
  const r = V(f.z, 0, -f.x);
  let mv = Vector3.Zero();
  const k = (a, b) => keys.has(a) || keys.has(b);
  if (k('w', 'arrowup')) mv.addInPlace(f);
  if (k('s', 'arrowdown')) mv.subtractInPlace(f);
  if (k('d', 'arrowright')) mv.addInPlace(r);
  if (k('a', 'arrowleft')) mv.subtractInPlace(r);
  const speed = keys.has('shift') ? 5 : 1.8;
  if (mv.lengthSquared() > 0) {
    mv = mv.normalize().scale(speed * dt);
    glide = null;
  }
  if (wheelPush) {
    const s = Math.sign(wheelPush) * Math.min(Math.abs(wheelPush), 4 * dt);
    mv.addInPlace(f.scale(s));
    wheelPush -= s;
    glide = null;
  }
  const p = walker.position;
  const feetNow = groundAt(p.x, p.z, p.y + 0.4);
  if (glide) {
    const d = V(glide.x - p.x, 0, glide.z - p.z);
    const l = d.length();
    if (l < 0.06) glide = null;
    else mv = d.scale(Math.min(l, Math.max(1.6, Math.min(5, l * 1.6)) * dt) / l);
  }
  if (mv.lengthSquared() > 0) {
    // Straight on, or along whatever is in the way.
    if (!step(p, mv, feetNow) && !step(p, V(mv.x, 0, 0), feetNow) && !step(p, V(0, 0, mv.z), feetNow)) {
      wheelPush = 0;
      glide = null;
    }
  }
  const feet = groundAt(p.x, p.z, p.y + 0.4);
  if (feet !== null) p.y += (feet + EYE - p.y) * Math.min(1, dt * 10);
}

// ---------------------------------------------------------------- the tour and the card

let stop = -1;
let topic = 'intro';

function travel(i) {
  stop = i;
  topic = null;
  const s = STOPS[i];
  stage.show();
  return go(s.place, s);
}

function overview() {
  stop = -1;
  topic = 'intro';
  stage.show();
  return go('ship', ABOUT.start);
}

function roam(id) {
  stop = -1;
  topic = id;
  stage.show();
  return go(id === 'deck' ? 'ship' : id, ABOUT[id].spot);
}

function content() {
  if (stop >= 0) {
    const s = STOPS[stop];
    const actions = [stop > 0 ? act('Back', () => travel(stop - 1)) : act('Overview', overview)];
    if (stop < STOPS.length - 1) actions.push(act(innerWidth < 600 && !inXr() ? 'Next' : `Next: ${STOPS[stop + 1].title}`, () => travel(stop + 1), { primary: true }));
    else actions.push(act('Back to the ship', overview, { primary: true }));
    return { kicker: `${stop + 1} of ${STOPS.length} · ${s.kicker}`, title: s.title, body: s.text, fact: s.fact, source: s.source ?? '', actions, target: inXr() && s.at ? V(...s.at) : null };
  }
  const a = ABOUT[topic] ?? ABOUT.intro;
  return {
    kicker: a.kicker, title: a.title, body: a.text, fact: a.fact, source: a.source ?? (topic === 'intro' ? SOURCES : ''),
    actions: [act('Take the tour', () => travel(0), { primary: true })],
  };
}

const ship = places.ship;
const lightLabel = () => (ship.day ? 'Night' : 'Daylight');
const bar = () => {
  const list = [
    act('The ship', overview, { pressed: place === ship && active === orbit }),
    act('Boat deck', () => roam('deck'), { pressed: place === ship && active === walker }),
    act('Grand Staircase', () => roam('stair'), { pressed: place === places.stair }),
    act('The wreck', () => roam('wreck'), { pressed: place === places.wreck }),
  ];
  if (place === ship) {
    list.push(act(lightLabel(), () => { ship.setDay(!ship.day); stage.render(); }));
    if (active === orbit) list.push(act(ship.dry ? 'Put the sea back' : 'Lift the sea away', () => { ship.setDry(!ship.dry); stage.render(); }));
  }
  return list;
};
const tools = () => [
  act('Boat deck', () => roam('deck')),
  act('Staircase', () => roam('stair')),
  act('Wreck', () => roam('wreck')),
  ...(place === ship ? [act(lightLabel(), () => { ship.setDay(!ship.day); stage.render(); })] : []),
];

let signposts = null;
let entered = false;     // into a headset, for real: a session can be refused
const stage = createStage({
  code: 'rms', scene, engine, content, bar, tools,
  hint: () => (active === walker ? 'Drag to look · WASD, the wheel or a tap on the floor to walk' : 'Drag to look round · scroll to get closer'),
  xr: () => ({ floorMeshes: place?.floors ?? [], start: { position: V(...ABOUT.deck.spot.stand), lookAt: V(...ABOUT.deck.spot.at) } }),
  clip: { minZ: 0.06, maxZ: 9000 },
  onEnter: (rig) => {
    entered = true;
    // The tour's stops in this part, named out where they are.
    signposts ??= createSignposts(scene, rig, {
      shown: () => stage.panel.visible && !moving,
      list: () => STOPS.flatMap((s, i) => (places[s.place] === place && s.stand ? [{ id: i, name: s.title, at: V(...s.stand), go: () => travel(i) }] : [])),
    });
    for (const p of Object.values(places)) for (const f of p.floors) rig.xr.teleportation.removeFloorMesh(f);
    for (const f of place.floors) rig.xr.teleportation.addFloorMesh(f);
    // You arrive where you were standing; from the view of the whole ship, on the boat deck.
    if (active !== walker) rig.moveTo(onFloor(V(...ABOUT.deck.spot.stand)), V(...ABOUT.deck.spot.at));
    else {
      const p = walker.position.clone();
      p.y -= EYE;
      rig.moveTo(p, walker.position.add(walker.getDirection(Vector3.Forward()).scale(4)));
    }
  },
  onExit: (rig) => {
    if (!entered) {     // it never began: the view stays as it was
      active.detachControl();
      active.attachControl(canvas, true);
      scene.activeCamera = active;
      return;
    }
    entered = false;
    const h = rig.headPosition();
    use(walker);
    walker.position.copyFrom(h);
    walker.setTarget(h.add(rig.headForward()));
  },
});

scene.onBeforeRenderObservable.add(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  walk(dt);
  if (active === orbit) {     // on a tall screen, above the card and never under the sea
    const tall = innerWidth < innerHeight;
    orbit.targetScreenOffset.set(0, tall ? orbit.radius * 0.133 : 0);
    orbit.upperBetaLimit = tall ? 1.42 : 1.555;
  }
  const cam = inXr() ? stage.rig.camera : active;
  place?.update(dt, cam.globalPosition, cam);
});

stage.start((async () => {
  const id = new URLSearchParams(location.search).get('at') ?? 'ship';
  await places.ship.load((f) => stage.progress(`${Math.round(f * 100)}%`));
  switchTo('ship');
  frame(ABOUT.start.orbit);
  if (id !== 'ship' && ABOUT[id]) roam(id);
})()).then(() => {
  // The rest comes while the visitor looks at the ship.
  setTimeout(() => places.stair.load().then(() => places.wreck.load()).catch((err) => console.warn('[rms]', err)), 1500);
});
engine.runRenderLoop(() => scene.render());

if (import.meta.env.DEV) {
  window.__rms = {
    scene, engine, orbit, walker, places, stage, STOPS,
    /** Stands you in a place, looking at something. */
    stand: (id, x, y, z, ax, ay, az) => go(id, { stand: [x, y, z], at: [ax, ay, az] }),
    look: (id, target, alpha, beta, radius) => go(id, { orbit: { target, alpha, beta, radius } }),
    stop: (i) => travel(i),
    roam, overview,
    hideCard: () => stage.close(),
    /** Hides everything but the picture, for screenshots. */
    bare: () => document.head.insertAdjacentHTML('beforeend', '<style>body > *:not(canvas):not(:has(canvas)) { display: none !important }</style>'),
    stats: () => ({ meshes: scene.getActiveMeshes().length, tris: Math.round(scene.getActiveIndices() / 3), draws: engine._drawCalls?.current }),
  };
}

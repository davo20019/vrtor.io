// Without a headset: walking through a place that is otherwise seen by orbiting, on the floors VR walks on.
// W A S D (or the page layer's stick, which presses them) or a tap on the floor gets you walking from where the orbit
// camera is; anything that moves the orbit camera calls leave() first, and it carries on from where you stood.
// Nothing here runs in a headset: its browser gets none of it, and on a computer with one plugged in it is inert while
// inXr() says so.
import { FreeCamera, Ray, Vector3 } from '@babylonjs/core';
import { isHeadset } from './xr.js';

/** The highest step up or down you walk over in one go (m), as in VR (walk.js). */
const STEP = 0.45;
const KEYS = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], d: [1, 0] };
const TURNS = { arrowleft: -1, arrowright: 1 };

/** What the page's hint says, so people know (and the page layer puts up its stick). */
export const WALK_HINT = 'WASD to walk';

/** The page layer's "turn your phone to look": `turn(yaw, pitch)` in radians, right and up, whenever the phone has turned. */
export function onPhoneTurn(turn) {
  if (isHeadset()) return;
  document.body.dataset.vrtorTurn = '';
  addEventListener('vrtor:turn', (e) => turn(e.detail.yaw, e.detail.pitch));
}

/**
 * - `orbit`: the ArcRotateCamera the place is seen with
 * - `floors()`: the meshes you can stand on; `blocks()`: what a tap may hit in front of them (it isn't a walk then); anything pickable if left out
 * - `start`: { position, lookAt } where you stand if there's no floor under the orbit camera
 * - `inXr()`, `ready()`: false while walking shouldn't begin
 * - `onChange(walking)`
 * Null in a headset's browser.
 */
export function createFlatWalk(scene, { orbit, floors, blocks = null, start, inXr = () => false, ready = () => true, eye = 1.65, speed = 1.7, margin = 0.3, onChange }) {
  if (isHeadset()) return null;
  const engine = scene.getEngine(), canvas = engine.getRenderingCanvas();
  const camera = new FreeCamera('flat-walk', new Vector3(0, eye, 0), scene, false);
  camera.inputs.clear();
  const keys = new Set(), pointers = new Map();
  let on = false, feet = 0, glide = null, push = 0, pinch = 0, down = null, level = 0;

  const ray = new Ray(Vector3.Zero(), Vector3.Down(), 1);
  const isFloor = (m) => floors().includes(m) && m.isEnabled();
  /** The floor under (x, z), from `top` down as far as `reach`; null if there's none. */
  function groundAt(x, z, top, reach) {
    ray.origin.set(x, top, z);
    ray.length = reach;
    const hit = scene.pickWithRay(ray, isFloor);
    return hit?.hit ? hit.pickedPoint.y : null;
  }
  const stepTo = (x, z) => groundAt(x, z, feet + STEP + 0.05, 2 * STEP + 0.1);

  function begin() {
    if (on || inXr() || !ready()) return on;
    const from = orbit.globalPosition.clone(), dir = orbit.getDirection(Vector3.Forward());
    let y = groundAt(from.x, from.z, from.y + 0.1, 2000);
    if (y === null) {
      if (!start) return false;
      from.set(start.position.x, (start.position.y || 0) + eye, start.position.z);
      y = groundAt(from.x, from.z, from.y, 10) ?? (start.position.y || 0);
      start.lookAt.subtractToRef(from, dir);
      dir.normalize();
    }
    feet = y;
    // Down from the air your eyes come level; from where you'd be standing anyway they stay on what they were on.
    level = from.y - y > eye + 1 ? 1 : 0;
    camera.position.copyFrom(from);
    camera.rotation.set(-Math.asin(Math.max(-1, Math.min(1, dir.y))), Math.atan2(dir.x, dir.z), 0);
    camera.fov = orbit.fov;
    camera.minZ = orbit.minZ;
    camera.maxZ = orbit.maxZ;
    orbit.detachControl();
    scene.activeCamera = camera;
    on = true;
    onChange?.(true);
    return true;
  }

  /** Back to the orbit camera, from where you stand. */
  function leave() {
    if (!on) return;
    on = false;
    glide = null;
    push = 0;
    pointers.clear();
    if (!inXr()) {
      const dir = camera.getDirection(Vector3.Forward());
      const r = Math.max(orbit.lowerRadiusLimit ?? 0, Math.min(orbit.radius, orbit.upperRadiusLimit ?? Infinity));
      orbit.inertialAlphaOffset = orbit.inertialBetaOffset = orbit.inertialRadiusOffset = orbit.inertialPanningX = orbit.inertialPanningY = 0;
      orbit.target = camera.position.add(dir.scale(r));
      orbit.radius = r;
      orbit.alpha = Math.atan2(-dir.z, -dir.x);
      orbit.beta = Math.acos(Math.max(-1, Math.min(1, -dir.y)));
      scene.activeCamera = orbit;
      orbit.attachControl(canvas, true);
    }
    onChange?.(false);
  }

  // ---------------------------------------------------------------- keys

  addEventListener('keydown', (e) => {
    if (inXr() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, dialog')) return;
    const k = e.key.toLowerCase();
    if (!(k in KEYS) && !(on && k in TURNS)) return;
    if (!on && !begin()) return;
    e.preventDefault();
    keys.add(k);
    glide = null;
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ---------------------------------------------------------------- looking, and tapping the floor

  canvas.addEventListener('pointerdown', (e) => {
    if (inXr()) return;
    down = pointers.size ? null : { x: e.clientX, y: e.clientY, t: performance.now() };
    if (!on) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a press that has already ended */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = on && !inXr() && pointers.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    was.x = e.clientX;
    was.y = e.clientY;
    if (pointers.size > 1) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch && d) camera.fov = Math.max(0.25, Math.min(orbit.fov, camera.fov * (pinch / d)));
      pinch = d;
      return;
    }
    // As if you had hold of the picture.
    const k = camera.fov / canvas.clientHeight;
    look(-dx * k, dy * k);
  });
  function look(yaw, pitch) {
    camera.rotation.y += yaw;
    camera.rotation.x = Math.max(-1.5, Math.min(1.5, camera.rotation.x - pitch));
    level = 0;
  }
  const up = (e) => {
    pointers.delete(e.pointerId);
    pinch = 0;
  };
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerup', (e) => {
    up(e);
    const d = down;
    down = null;
    if (!d || inXr() || !ready() || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9 || performance.now() - d.t > 400) return;
    const r = canvas.getBoundingClientRect();
    const hit = scene.pick(e.clientX - r.left, e.clientY - r.top, (m) => isFloor(m) || (m.isEnabled() && (blocks ? blocks().includes(m) : m.isPickable && m.isVisible)));
    if (!hit?.hit || !isFloor(hit.pickedMesh) || !begin()) return;
    glide = hit.pickedPoint.clone();
  });
  canvas.addEventListener('wheel', (e) => {
    if (!on || inXr()) return;
    push = Math.max(-2, Math.min(2, push - Math.sign(e.deltaY) * 0.35));
    glide = null;
    e.preventDefault();
  }, { passive: false });
  onPhoneTurn((yaw, pitch) => {
    if (inXr() || !ready()) return;
    if (on || begin()) look(yaw, pitch);
  });

  // ---------------------------------------------------------------- walking

  /** One step of (dx, dz), or along a wall on whichever axis still goes. */
  function step(dx, dz) {
    const p = camera.position;
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      const l = Math.hypot(mx, mz);
      if (l < 1e-6) continue;
      const there = stepTo(p.x + mx, p.z + mz);
      if (there === null || Math.abs(there - feet) > STEP) continue;
      // A hand's reach from the edge of the floor, which is mostly a wall (unless you're that close already).
      const k = margin / l;
      if (stepTo(p.x + mx + mx * k, p.z + mz + mz * k) === null && stepTo(p.x + mx * k, p.z + mz * k) !== null) continue;
      p.x += mx;
      p.z += mz;
      feet = there;
      return true;
    }
    return false;
  }

  scene.onBeforeRenderObservable.add(() => {
    if (!on) return;
    if (inXr()) { on = false; return; }
    const dt = Math.min(0.08, engine.getDeltaTime() / 1000);
    let side = 0, ahead = 0, turn = 0;
    for (const k of keys) {
      side += KEYS[k]?.[0] ?? 0;
      ahead += KEYS[k]?.[1] ?? 0;
      turn += TURNS[k] ?? 0;
    }
    if (turn) camera.rotation.y += turn * 1.6 * dt;
    const s = Math.sin(camera.rotation.y), c = Math.cos(camera.rotation.y), l = Math.hypot(side, ahead);
    if (l) {
      const v = (keys.has('shift') ? 2.5 : 1) * speed * dt / l;
      step((s * ahead + c * side) * v, (c * ahead - s * side) * v);
      push = 0;
    } else if (Math.abs(push) > 0.001) {
      const v = Math.sign(push) * Math.min(Math.abs(push), 2 * speed * dt);
      push = step(s * v, c * v) ? push - v : 0;
    } else if (glide) {
      const dx = glide.x - camera.position.x, dz = glide.z - camera.position.z, far = Math.hypot(dx, dz);
      const v = Math.min(far, Math.max(speed * 1.4, far * 1.2) * dt);
      if (far < 0.05 || !step((dx / far) * v, (dz / far) * v)) glide = null;
    }
    const k = 1 - Math.exp(-6 * dt);
    camera.position.y += (feet + eye - camera.position.y) * k;
    if (level) camera.rotation.x += (0 - camera.rotation.x) * k;
  });
  addEventListener('keydown', (e) => { if (on && e.key === 'Shift') keys.add('shift'); });

  return {
    camera,
    begin,
    leave,
    get on() { return on; },
    /** Where you are, for presence: null when not walking. */
    pose: (area = 0) => (on ? { area, head: camera.position, forward: camera.getDirection(Vector3.Forward()) } : null),
  };
}

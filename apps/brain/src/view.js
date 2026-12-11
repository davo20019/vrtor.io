// Where you are and how you move. On a flat screen a camera circles what's shown, or flies. In a headset you stay put and
// the place moves round you: `room` holds everything, and is set so that the place's viewpoint is where your head is.
import { Quaternion, Vector3 } from '@babylonjs/core';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => t * t * (3 - 2 * t);
export const dirOf = (yaw, pitch) => new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
export const anglesTo = (from, to) => {
  const d = to.subtract(from);
  return { yaw: Math.atan2(d.x, d.z), pitch: -Math.atan2(d.y, Math.hypot(d.x, d.z)) };
};

export function createView({ engine, camera, canvas, room, isOpen, onTap, onHover, drag }) {
  let rig = null;
  const inXr = () => !!rig?.inXr();
  const v = { mode: 'orbit', target: Vector3.Zero(), dist: 1, min: 0.1, max: 10, yaw: 0, pitch: 0, eye: Vector3.Zero(), speed: 1.4, home: null };
  let moving = null;            // { from, to, t, seconds }
  const vel = new Vector3(), push = new Vector3();
  let toYaw = 0, toPitch = 0, toDist = 1;
  let bounds = null;

  const place = () => (v.mode === 'orbit' ? v.target.subtract(dirOf(v.yaw, v.pitch).scale(v.dist)) : v.eye);
  function settle() { toYaw = v.yaw; toPitch = v.pitch; toDist = v.dist; vel.setAll(0); }

  /** pose: { target, dist, yaw, pitch } to circle, or { eye, look } to fly; `headset`: { eye, look } when that's different. */
  function go(pose, { seconds = 0 } = {}) {
    v.home = pose;
    if (inXr()) return standAt(pose);
    const fly = !!pose.eye;
    const to = fly ? { eye: pose.eye.clone(), ...anglesTo(pose.eye, pose.look) } : { target: pose.target.clone(), dist: pose.dist * (portrait() ? pose.tall ?? 1.35 : 1), yaw: pose.yaw ?? 0, pitch: pose.pitch ?? 0 };
    const mode = fly ? 'fly' : 'orbit';
    if (pose.speed) v.speed = pose.speed;
    v.min = pose.min ?? (pose.dist ?? 1) * 0.15;
    v.max = pose.max ?? (pose.dist ?? 1) * 3;
    if (seconds && mode === v.mode) {
      settle();
      let dy = to.yaw - v.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      moving = { t: 0, seconds, from: { eye: v.eye.clone(), target: v.target.clone(), dist: v.dist, yaw: v.yaw, pitch: v.pitch }, to: { ...to, yaw: v.yaw + dy } };
      return;
    }
    moving = null;
    v.mode = mode;
    Object.assign(v, to);
    settle();
  }

  // ---- the headset
  const heading = () => { const f = rig.camera.getDirection(Vector3.Forward()); return Math.atan2(f.x, f.z); };
  function standAt(pose) {
    const p = pose.headset ?? pose;
    const eye = p.eye ?? pose.target.subtract(dirOf(pose.yaw ?? 0, 0).scale(pose.dist));
    const look = p.look ?? pose.target;
    const yaw = Math.atan2(look.x - eye.x, look.z - eye.z);
    const head = rig.camera.globalPosition;
    room.rotation.y = heading() - yaw;
    const at = eye.rotateByQuaternionToRef(Quaternion.RotationAxis(Vector3.Up(), room.rotation.y), new Vector3());
    room.position.copyFrom(head).subtractInPlace(at);
    room.computeWorldMatrix(true);
    if (pose.speed) v.speed = pose.speed;
    vel.setAll(0);
  }
  function turn(angle) {
    const head = rig.camera.globalPosition, q = Quaternion.RotationAxis(Vector3.Up(), -angle);
    room.position.subtractInPlace(head).applyRotationQuaternionInPlace(q).addInPlace(head);
    room.rotation.y -= angle;
  }
  /** Your eye, in the room. */
  function eye(out = new Vector3()) {
    if (!inXr()) return out.copyFrom(camera.position);
    const inv = room.getWorldMatrix().clone().invert();
    return Vector3.TransformCoordinatesToRef(rig.camera.globalPosition, inv, out);
  }

  // ---- mouse, fingers, keys
  const portrait = () => engine.getRenderHeight() > engine.getRenderWidth();
  const fingers = new Map();
  let pinch = 0, travelled = 0, dragging = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    fingers.set(e.pointerId, e);
    canvas.setPointerCapture(e.pointerId);
    pinch = 0;
    if (fingers.size === 1) { travelled = 0; dragging = drag?.start?.(e) ?? null; }
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
    const was = fingers.delete(e.pointerId);
    if (was && ev === 'pointerup' && !fingers.size && travelled < 8 && !inXr()) onTap?.(e);
    if (!fingers.size) dragging = null;
    pinch = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (inXr()) return;
    if (!was) return onHover?.(e);
    fingers.set(e.pointerId, e);
    const dx = e.clientX - was.clientX, dy = e.clientY - was.clientY;
    if (fingers.size > 1) {
      travelled = 99;
      const [a, b] = [...fingers.values()];
      const apart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinch) nearer(pinch / apart);
      pinch = apart;
      return;
    }
    travelled += Math.abs(dx) + Math.abs(dy);
    if (dragging) return dragging(dx, dy);
    moving = null;
    const k = v.mode === 'fly' ? (camera.fov / canvas.clientHeight) * 1.1 : 0.006;
    const s = v.mode === 'fly' ? -1 : 1;
    toYaw += dx * k * s;
    toPitch = clamp(toPitch + dy * k * s, -1.45, 1.45);
  });
  function nearer(k) {
    moving = null;
    if (drag?.zoom?.(k)) return;
    if (v.mode === 'orbit') toDist = clamp(toDist * k, v.min, v.max);
    else vel.addInPlace(dirOf(v.yaw, v.pitch).scale((1 - k) * v.speed * 5));
  }
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); nearer(Math.exp(clamp(e.deltaY, -80, 80) * 0.0018)); }, { passive: false });
  const keys = new Set();
  const KEYS = { KeyW: [0, 0, 1], ArrowUp: [0, 0, 1], KeyS: [0, 0, -1], ArrowDown: [0, 0, -1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('button, input, a') || e.metaKey || e.ctrlKey || !KEYS[e.code]) return;
    keys.add(e.code);
    moving = null;
    e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  let held = 0;
  function update(dt) {
    if (inXr()) return;
    if (moving) {
      moving.t = Math.min(1, moving.t + dt / moving.seconds);
      const k = ease(moving.t), { from, to } = moving;
      if (to.eye) Vector3.LerpToRef(from.eye, to.eye, k, v.eye);
      if (to.target) Vector3.LerpToRef(from.target, to.target, k, v.target);
      if (to.dist) v.dist = Math.exp(Math.log(from.dist) + (Math.log(to.dist) - Math.log(from.dist)) * k);
      v.yaw = from.yaw + (to.yaw - from.yaw) * k;
      v.pitch = from.pitch + (to.pitch - from.pitch) * k;
      if (moving.t >= 1) moving = null;
      const keep = vel.clone();
      settle();
      vel.copyFrom(keep.scaleInPlace(0));
    } else {
      const k = 1 - Math.exp(-dt * 12);
      v.yaw += (toYaw - v.yaw) * k;
      v.pitch += (toPitch - v.pitch) * k;
      v.dist += (toDist - v.dist) * k;
      push.setAll(0);
      for (const key of keys) push.addInPlaceFromFloats(...KEYS[key]);
      if (held) push.z += held;
      if (v.mode === 'orbit') {
        if (push.lengthSquared()) {
          toYaw += push.x * dt * 1.2;
          toDist = clamp(toDist * Math.exp(-push.z * dt * 1.2), v.min, v.max);
          toPitch = clamp(toPitch - push.y * dt, -1.45, 1.45);
        }
      } else {
        const f = dirOf(v.yaw, v.pitch), r = new Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
        const want = f.scale(push.z).addInPlace(r.scale(push.x)).addInPlace(new Vector3(0, push.y, 0)).scaleInPlace(v.speed);
        const q = 1 - Math.exp(-dt * (push.lengthSquared() ? 5 : 2.6));
        vel.addInPlace(want.subtract(vel).scaleInPlace(q));
        v.eye.addInPlace(vel.scale(dt));
        if (bounds) Vector3.ClampToRef(v.eye, bounds[0], bounds[1], v.eye);
      }
    }
    camera.position.copyFrom(place());
    camera.rotation.set(v.pitch, v.yaw, 0);
    // What's shown keeps clear of the card: to its right on a wide screen, above it on a tall one.
    camera.fov = portrait() ? 1.15 : 0.9;
    if (v.mode === 'orbit' && isOpen()) {
      const h = v.dist * Math.tan(camera.fov / 2);
      if (portrait()) camera.position.addInPlace(camera.getDirection(Vector3.Up()).scale(-h * 0.42));
      else if (canvas.clientWidth > 900) camera.position.addInPlace(camera.getDirection(Vector3.Right()).scale(-h * engine.getAspectRatio(camera) * 0.17));
    }
  }

  // Sticks: one flies where you look, the other turns you. With one hand, the same stick does both.
  let turned = false;
  const stick = new Vector3();
  function xrFrame(r, dt, { canFly = true, ahead = false, bounds: b = null, scale = 1 } = {}) {
    rig = r;
    const one = rig.comfort?.oneHand?.() ?? null;
    stick.setAll(0);
    let spin = 0;
    for (const source of rig.xr.input.controllers) {
      const side = source.inputSource.handedness, s = source.motionController?.getComponent('xr-standard-thumbstick')?.axes;
      if (!s) continue;
      if (side === (one ?? 'left')) {
        if (Math.abs(s.y) > 0.15 && (!one || Math.abs(s.y) > Math.abs(s.x))) stick.z -= s.y;
        if (!one && Math.abs(s.x) > 0.15) stick.x += s.x;
      }
      if (side === (one ?? 'right')) {
        if (Math.abs(s.x) > 0.7 && Math.abs(s.x) > Math.abs(s.y)) {
          if (!turned) spin = (Math.sign(s.x) * Math.PI) / 6;
          turned = true;
        } else if (Math.abs(s.x) < 0.3) turned = false;
        if (!one && Math.abs(s.y) > 0.2 && Math.abs(s.y) > Math.abs(s.x)) stick.y -= s.y;
      }
    }
    if (ahead) stick.z = Math.max(stick.z, 0.6);
    if (spin) turn(spin);
    const cam = rig.camera;
    const want = !canFly ? Vector3.Zero() : cam.getDirection(Vector3.Forward()).scale(stick.z).addInPlace(cam.getDirection(Vector3.Right()).scale(stick.x)).addInPlace(new Vector3(0, stick.y, 0)).scaleInPlace(v.speed * scale);
    vel.addInPlace(want.subtract(vel).scaleInPlace(1 - Math.exp(-dt * 7)));
    if (vel.lengthSquared() < 1e-5) return;
    room.position.subtractInPlace(vel.scale(dt));
    if (b) {
      room.computeWorldMatrix(true);
      const at = eye(), kept = Vector3.Clamp(at, b[0], b[1]);
      if (!kept.equals(at)) room.position.addInPlace(Vector3.TransformNormal(at.subtract(kept), room.getWorldMatrix()));
    }
  }

  return {
    state: v, go, eye, update, xrFrame, turn, inXr, keys,
    set rig(r) { rig = r; },
    set bounds(b) { bounds = b; },
    /** Hold to fly: 1 ahead, -1 back, 0. */
    set hold(k) { held = k; },
    /** Back on a flat screen: the room where it was. */
    home() { room.position.setAll(0); room.rotation.y = 0; },
    portrait,
  };
}

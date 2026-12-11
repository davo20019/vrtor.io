// The visitor: the suited shadow they throw, the prints they leave, and the rocks they throw, with the dents those make.
import { Mesh, MeshBuilder, Quaternion, Vector3 } from '@babylonjs/core';
import { LIMBS, STRAYS } from './light.js';
import { R, carry, fly, knock } from './physics.js';

/** The shadow's capsules, for a head at `head`, the ground at `floor` under it and a body facing `yaw`: until the suit itself is here (suit.js), which knows better. */
export function createFigure() {
  const a = new Float32Array(LIMBS * 4), b = new Float32Array(LIMBS * 4);
  let swing = 0;
  return {
    a, b,
    pose(head, floor, yaw, hands, moving, dt) {
      swing += moving * dt * 5;
      const f = [Math.sin(yaw), Math.cos(yaw)], r = [Math.cos(yaw), -Math.sin(yaw)];
      const tall = Math.max(0.9, head.y - floor), s = tall / 1.66;
      const set = (i, p, q, rad) => {
        for (const [arr, [x, y, z]] of [[a, p], [b, q]]) {
          arr[i * 4] = head.x + r[0] * x * s + f[0] * z * s;
          arr[i * 4 + 1] = floor + y * s;
          arr[i * 4 + 2] = head.z + r[1] * x * s + f[1] * z * s;
          arr[i * 4 + 3] = rad * s;
        }
      };
      const k = Math.sin(swing) * 0.22 * Math.min(1, moving);
      set(0, [0, 1.0, 0], [0, 1.32, 0], 0.27);
      set(1, [0, 1.64, 0.02], [0, 1.71, 0.02], 0.175);
      set(2, [-0.1, 1.02, -0.28], [0.1, 1.02, -0.28], 0.17);
      set(3, [-0.1, 1.58, -0.27], [0.1, 1.58, -0.27], 0.16);
      set(4, [0, 1.1, -0.28], [0, 1.5, -0.28], 0.235);
      set(5, [-0.15, 0.95, 0], [-0.16, 0.53, k / 2], 0.125);
      set(6, [-0.16, 0.53, k / 2], [-0.17, 0.12, k], 0.125);
      set(7, [0.15, 0.95, 0], [0.16, 0.53, -k / 2], 0.125);
      set(8, [0.16, 0.53, -k / 2], [0.17, 0.12, -k], 0.125);
      const arm = (i, side, hand) => {
        const z = 0.20 - side * k * 0.6;
        set(i, [side * 0.25, 1.38, 0], [side * 0.305, 1.165, z / 2], 0.10);
        set(i + 1, [side * 0.305, 1.165, z / 2], [side * 0.36, 0.95, z], 0.10);
        if (hand) {
          b[i * 4 + 4] = hand.x;
          b[i * 4 + 5] = hand.y;
          b[i * 4 + 6] = hand.z;
          for (let n = 0; n < 3; n++) b[i * 4 + n] = a[i * 4 + 4 + n] = (a[i * 4 + n] + b[i * 4 + 4 + n]) / 2;
        }
      };
      arm(9, -1, hands?.left);
      arm(11, 1, hands?.right);
    },
  };
}

/** The prints you leave as you walk, among the crew's (marks.js). */
export function createPrints() {
  let ground = null, last = null, left = false;
  return {
    use(g) {
      ground = g;
      g.marks.clear();
      last = null;
    },
    /** One where a boot has come down. */
    land({ x, z, yaw, left: side, way }) {
      if (!ground) return null;
      ground.marks.print(x, z, yaw, side);
      return [x, z, way];
    },
    step(x, z, yaw, onGround) {
      if (!ground) return null;
      let trod = null;
      if (last && onGround && Math.hypot(x - last[0], z - last[1]) > 0.55) {
        left = !left;
        const way = Math.atan2(x - last[0], z - last[1]), o = left ? -0.12 : 0.12;
        if (Math.hypot(x - last[0], z - last[1]) < 2) {
          trod = [x + Math.cos(way) * o, z - Math.sin(way) * o, way];
          ground.marks.print(trod[0], trod[1], yaw + (left ? -0.1 : 0.1), left);
        }
        last = [x, z];
      } else if (!last || !onGround) last = [x, z];
      return trod;
    },
  };
}

/** The dents rocks leave where they come down. */
export function createDents() {
  let ground = null;
  return {
    use(g) { ground = g; },
    /** One at x, z, made by a rock of size r at `speed` (m/s). */
    add(x, z, r, speed) { ground?.marks.dent(x, z, Math.min(1.5, (r / R) * (0.45 + 0.14 * speed))); },
  };
}

const MOST = 32;
/** The rocks you pick up and throw (physics.js moves them). `onHit(rock, speed, what)` hears each knock. */
export function createRocks(scene, shape, onHit) {
  const rocks = [], shade = new Float32Array(STRAYS * 4), q = new Quaternion();
  let held = null, made = 0;
  // The last few to move have shadows.
  const recent = (r) => { rocks.splice(rocks.indexOf(r), 1); rocks.push(r); };
  return {
    get held() { return held; },
    rocks,
    /** x, y, z and size of those that throw a shadow on the ground. */
    get shade() {
      shade.fill(0);
      rocks.slice(-STRAYS).forEach((r, i) => shade.set([r.p.x, r.p.y, r.p.z, r.r], i * 4));
      return shade;
    },
    /** A new one, loose, at `at`. `size`: 1 is 12 cm long; `stone`: one of those strewn about (things.js), as it lay. */
    make(material, at, size = 1, stone = null) {
      const mesh = new Mesh('rock', scene);
      (stone?.data ?? shape[made++ % shape.length]).applyToMesh(mesh, false);
      mesh.material = material;
      mesh.isPickable = false;
      if (stone) mesh.scaling.copyFrom(stone.scale);
      else mesh.scaling.set(0.12 * size, 0.095 * size, 0.11 * size);
      mesh.rotationQuaternion = stone?.turn.clone() ?? Quaternion.RotationYawPitchRoll(made, 2, 0.5);
      mesh.position.copyFrom(stone?.at ?? at);
      const rock = { mesh, p: mesh.position, v: new Vector3(), w: new Vector3(), r: stone?.r ?? R * size, still: true, calm: 0 };
      rocks.push(rock);
      if (rocks.length > MOST) rocks.shift().mesh.dispose();
      return rock;
    },
    /** A new one, in the hand at `at`. */
    take(material, at, size = 1, stone = null) {
      held = this.make(material, at, size, stone);
      return held;
    },
    /** Loose ones a boot at x, z has caught. */
    kicked(x, z) { return rocks.filter((r) => r !== held && r.still && Math.hypot(r.p.x - x, r.p.z - z) < 0.16 + r.r); },
    /** Takes up again one that's lying (or flying) within `reach` of `at`. */
    again(at, reach) {
      let best = null, near = reach;
      for (const r of rocks) {
        const d = Vector3.Distance(r.p, at) - r.r + R;
        if (r !== held && d < near) { best = r; near = d; }
      }
      if (!best || held) return null;
      held = best;
      recent(best);
      best.v.setAll(0);
      best.w.setAll(0);
      return best;
    },
    /** The one in the hand, moved to `to`; true where something's in its way. */
    carry(to, height, hard) { return carry(held.p, to, height, hard, held.r); },
    /** Lets go, at v (m/s) and turning w (rad/s). */
    throw(v, w = null) {
      if (!held) return;
      held.v.copyFrom(v);
      if (w) held.w.copyFrom(w);
      else held.w.set(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2);
      held.still = false;
      held.calm = 0;
      held = null;
    },
    step(dt, height, hard) {
      for (const r of rocks) {
        if (r === held || r.still) continue;
        fly(r, dt, height, hard, (speed, what) => onHit?.(r, speed, what));
        for (const o of rocks) if (o !== r && o !== held) knock(r, o);
        const l = r.w.length();
        if (l > 0.01) {
          Quaternion.RotationAxisToRef(r.w.scale(1 / l), l * dt, q);
          q.multiplyToRef(r.mesh.rotationQuaternion, r.mesh.rotationQuaternion);
          r.mesh.rotationQuaternion.normalize();
        }
      }
    },
    clear() {
      for (const r of rocks) r.mesh.dispose();
      rocks.length = 0;
      held = null;
    },
  };
}

/** What the headset walks and teleports on: a plain, unseen copy of the ground. */
export function createFloor(scene) {
  const n = 46, half = 41, side = n + 1;
  const mesh = MeshBuilder.CreateGround('floor', { width: 2 * half, height: 2 * half, subdivisions: n, updatable: true }, scene);
  mesh.isVisible = false;
  mesh.isPickable = true;
  return {
    mesh,
    /** Over the ground round x, z. */
    lay(height, x = 0, z = 0) {
      const p = mesh.getVerticesData('position');
      mesh.position.set(x, 0, z);
      for (let i = 0; i < side * side; i++) p[i * 3 + 1] = height(x + p[i * 3], z + p[i * 3 + 2]);
      mesh.updateVerticesData('position', p);
      mesh.refreshBoundingInfo();
    },
  };
}

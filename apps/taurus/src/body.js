// The visitor: the suited shadow they throw, the prints they leave, and the rocks they throw, with the dents those make.
import { Matrix, Mesh, MeshBuilder, Quaternion, Vector3, VertexData } from '@babylonjs/core';
import { LIMBS, STRAYS } from './light.js';
import { R, carry, fly, knock } from './physics.js';

/** The shadow's capsules, for a head at `head`, the ground at `floor` under it and a body facing `yaw`. */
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
      set(5, [-0.15, 0.95, 0], [-0.17, 0.12, k], 0.125);
      set(6, [0.15, 0.95, 0], [0.17, 0.12, -k], 0.125);
      const arm = (i, side, hand) => {
        set(i, [side * 0.25, 1.38, 0], [side * 0.36, 0.95, 0.20 - side * k * 0.6], 0.10);
        if (hand) {
          b[i * 4] = hand.x;
          b[i * 4 + 1] = hand.y;
          b[i * 4 + 2] = hand.z;
        }
      };
      arm(7, -1, hands?.left);
      arm(8, 1, hands?.right);
    },
  };
}

const PRINTS = 500;
/** Boot prints: the crew's, near you, and your own as you walk. */
export function createPrints(scene) {
  const mesh = new Mesh('prints', scene);
  const data = new VertexData();
  data.positions = [-0.14, 0, -0.24, 0.14, 0, -0.24, 0.14, 0, 0.24, -0.14, 0, 0.24];
  data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  data.indices = [0, 2, 1, 0, 3, 2];
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const all = [];
  const mats = new Float32Array(PRINTS * 16);
  let ground = null, near = new Vector3(1e6, 0, 0), dirty = true, last = null, left = false;
  const m = new Matrix();
  function write(p, i) {
    const [x, z, a] = p;
    const n = new Vector3((ground.height(x - 0.15, z) - ground.height(x + 0.15, z)) / 0.3, 1, (ground.height(x, z - 0.15) - ground.height(x, z + 0.15)) / 0.3).normalize();
    const f = new Vector3(Math.sin(a), 0, Math.cos(a));
    const right = Vector3.Cross(n, f).normalize(), fwd = Vector3.Cross(right, n);
    Matrix.FromValuesToRef(right.x, right.y, right.z, 0, n.x, n.y, n.z, 0, fwd.x, fwd.y, fwd.z, 0, x, ground.height(x, z) + 0.007, z, 1, m);
    m.copyToArray(mats, i * 16);
  }
  return {
    mesh,
    use(g) {
      ground = g;
      all.length = 0;
      const soil = g.site.soil;
      all.push(...g.site.prints.filter(([x, z]) => !soil || Math.hypot(x - soil[0], z - soil[1]) > 3));
      mesh.material = g.printMat;
      dirty = true;
      last = null;
    },
    step(x, z, yaw, onGround) {
      if (!ground) return null;
      let trod = null;
      if (last && onGround && Math.hypot(x - last[0], z - last[1]) > 0.55) {
        left = !left;
        const way = Math.atan2(x - last[0], z - last[1]), o = left ? -0.12 : 0.12;
        if (Math.hypot(x - last[0], z - last[1]) < 2) {
          trod = [x + Math.cos(way) * o, z - Math.sin(way) * o, way];
          all.push([trod[0], trod[1], yaw + (left ? -0.1 : 0.1)]);
          if (all.length > 2500) all.splice(ground.site.prints.length, 1);
          dirty = true;
        }
        last = [x, z];
      } else if (!last || !onGround) last = [x, z];
      if (dirty || Math.hypot(near.x - x, near.z - z) > 2.5) {
        dirty = false;
        near.set(x, 0, z);
        // Only those close enough to see the tread of.
        const list = all.filter((p) => Math.abs(p[0] - x) < 13 && Math.abs(p[1] - z) < 13).slice(-PRINTS);
        list.forEach(write);
        mesh.thinInstanceSetBuffer('matrix', mats, 16, false);
        mesh.thinInstanceCount = list.length;
        mesh.setEnabled(list.length > 0);
      }
      return trod;
    },
  };
}

const DENTS = 64;
/** The dents rocks leave where they come down. */
export function createDents(scene) {
  const mesh = new Mesh('dents', scene), data = new VertexData();
  data.positions = [-0.13, 0, -0.13, 0.13, 0, -0.13, 0.13, 0, 0.13, -0.13, 0, 0.13];
  data.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  data.indices = [0, 2, 1, 0, 3, 2];
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  const mats = new Float32Array(DENTS * 16), m = new Matrix();
  let ground = null, count = 0;
  return {
    mesh,
    use(g) {
      ground = g;
      count = 0;
      mesh.material = g.dentMat;
      mesh.setEnabled(false);
    },
    /** One at x, z, made by a rock of size r at `speed` (m/s). */
    add(x, z, r, speed) {
      const s = Math.min(1.5, (r / R) * (0.45 + 0.14 * speed)), a = Math.random() * 6.28, e = 0.12;
      const n = new Vector3((ground.height(x - e, z) - ground.height(x + e, z)) / (2 * e), 1, (ground.height(x, z - e) - ground.height(x, z + e)) / (2 * e)).normalize();
      const right = Vector3.Cross(n, new Vector3(Math.sin(a), 0, Math.cos(a))).normalize(), f = Vector3.Cross(right, n);
      Matrix.FromValuesToRef(right.x * s, right.y * s, right.z * s, 0, n.x, n.y, n.z, 0, f.x * s, f.y * s, f.z * s, 0, x, ground.height(x, z) + 0.008, z, 1, m);
      m.copyToArray(mats, (count++ % DENTS) * 16);
      mesh.thinInstanceSetBuffer('matrix', mats, 16, false);
      mesh.thinInstanceCount = Math.min(count, DENTS);
      mesh.setEnabled(true);
    },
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
    lay(height) {
      const p = mesh.getVerticesData('position');
      for (let i = 0; i < side * side; i++) p[i * 3 + 1] = height(p[i * 3], p[i * 3 + 2]);
      mesh.updateVerticesData('position', p);
      mesh.refreshBoundingInfo();
    },
  };
}

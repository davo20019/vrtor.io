// The visitor: the suited shadow they throw, the prints they leave, the hop, and the rocks they throw.
import { Matrix, Mesh, MeshBuilder, Quaternion, Vector3, VertexData } from '@babylonjs/core';
import { LIMBS } from './light.js';

export const G = 1.62;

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
      if (!ground) return;
      if (last && onGround && Math.hypot(x - last[0], z - last[1]) > 0.55) {
        left = !left;
        const way = Math.atan2(x - last[0], z - last[1]), o = left ? -0.12 : 0.12;
        if (Math.hypot(x - last[0], z - last[1]) < 2) {
          all.push([x + Math.cos(way) * o, z - Math.sin(way) * o, yaw + (left ? -0.1 : 0.1)]);
          if (all.length > 2500) all.splice(ground.site.prints.length, 1);
          dirty = true;
        }
        last = [x, z];
      } else if (!last) last = [x, z];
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
    },
  };
}

/** Rocks in flight: one sixth of the Earth's pull, and no air to slow them. */
export function createRocks(scene, shape) {
  const rocks = [];
  let held = null;
  return {
    get held() { return held; },
    rocks,
    take(material) {
      const mesh = new Mesh('rock', scene);
      shape[rocks.length % shape.length].applyToMesh(mesh, false);
      mesh.material = material;
      mesh.isPickable = false;
      mesh.scaling.set(0.12, 0.095, 0.11);
      mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(1, 2, 0.5);
      held = { mesh, v: new Vector3(), spin: new Vector3(), still: false };
      rocks.push(held);
      if (rocks.length > 12) rocks.shift().mesh.dispose();
      return held;
    },
    throw(v) {
      if (!held) return;
      held.v.copyFrom(v);
      held.spin.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
      held.flying = true;
      held = null;
    },
    step(dt, height) {
      for (const r of rocks) {
        if (r === held || r.still || !r.flying) continue;
        r.v.y -= G * dt;
        const p = r.mesh.position;
        p.addInPlace(r.v.scale(dt));
        const l = r.spin.length();
        if (l > 0.01) r.mesh.rotationQuaternion = Quaternion.RotationAxis(r.spin.scale(1 / l), l * dt).multiply(r.mesh.rotationQuaternion);
        const floor = height(p.x, p.z) + 0.03;
        if (p.y < floor) {
          p.y = floor;
          // The soil takes most of it: a small bounce, a roll, and it lies where it stops.
          r.v.y = Math.abs(r.v.y) > 0.4 ? -r.v.y * 0.22 : 0;
          r.v.x *= 0.5; r.v.z *= 0.5;
          r.spin.scaleInPlace(0.5);
          if (r.v.lengthSquared() < 0.01) r.still = true;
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

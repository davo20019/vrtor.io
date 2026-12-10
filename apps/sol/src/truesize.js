// The worlds side by side at one scale: one metre is about 32,000 km, so the Earth is 40 cm across, Jupiter four and a
// half metres, and the Sun a wall 44 metres high at the end of the row.
import { MeshBuilder, Vector3 } from '@babylonjs/core';
import { BODIES } from './bodies.js';
import { makeLabel } from './labels.js';
import { floorMaterial } from './shaders.js';

export const KM_PER_M = 31890;
const R = (id) => BODIES[id].R / KM_PER_M;
const PATH_Z = 0;
const FACE = 1.15;
/** [id, gap before it (m)], along +x from the Sun. */
const ROW = [['mercury', 1.7], ['venus', 0.35], ['earth', 0.4], ['moon', 0.3], ['mars', 0.4], ['ceres', 0.35], ['jupiter', 0.5], ['saturn', 2.9], ['uranus', 2.9], ['neptune', 0.7], ['pluto', 0.6], ['ganymede', 0.7], ['titan', 0.3], ['callisto', 0.3], ['io', 0.3], ['europa', 0.3], ['triton', 0.3]];

const spots = {};
let x = 0;
for (const [id, gap] of ROW) {
  const r = R(id);
  x += gap + r;
  const saturn = id === 'saturn';
  spots[id] = { x, r, pos: new Vector3(x, saturn ? 2.35 : Math.max(1.35, r + 0.06), saturn ? FACE + 4.5 : FACE + r) };
  x += r;
}
const SUN_R = R('sun');
spots.sun = { x: 1.2, r: SUN_R, pos: new Vector3(-SUN_R, 1.5, 4) };
export const END = x;
export const SIZE_ORDER = ['sun', ...ROW.map((r) => r[0])];
export const sizeSpot = (id) => spots[id];

/** Where to stand for it (the floor under you), and where to look. */
export function sizeView(id) {
  const s = spots[id];
  if (id === 'sun') return { stand: new Vector3(4.5, 0, -6), look: new Vector3(-2.5, 4, 1) };
  const back = id === 'jupiter' ? -2.6 : id === 'saturn' ? -2.4 : s.r > 0.5 ? -1 : 0.15;
  return { stand: new Vector3(s.x, 0, back), look: new Vector3(s.x, id === 'jupiter' || id === 'saturn' ? 1.7 : s.r > 0.5 ? 1.3 : 1.35, s.pos.z) };
}

export function createTrueSize(scene, worlds) {
  let labels = null, floor = null, grid = null, on = false;
  function build() {
    grid = MeshBuilder.CreateGround('size-grid', { width: 120, height: 120 }, scene);
    grid.position.set(END / 2, 0, 0);
    grid.material = floorMaterial(scene, 40, 1);
    grid.isPickable = false;
    // Where teleport can land: along the row, not through it.
    floor.scaling.set(1, 1, 1);
    labels = Object.fromEntries(SIZE_ORDER.map((id) => [id, makeLabel(scene, BODIES[id].name, { size: 0.022 })]));
  }
  floor = MeshBuilder.CreateGround('size-floor', { width: END + 1.5, height: 14.6 }, scene);
  floor.position.set((END + 2.2) / 2, 0, 0.6 - 7.3);
  floor.visibility = 0;
  floor.setEnabled(false);
  return {
    floor,
    enter() {
      if (!labels) build();
      on = true;
      grid.setEnabled(true);
      floor.setEnabled(true);
      for (const id of SIZE_ORDER) {
        const w = worlds.get(id);
        const s = spots[id];
        w.setVisible(true);
        w.setAxis('shown');
        w.setDetail(s.r > 1.5 ? 'fine' : s.r > 0.3 ? 'mid' : 'low');
        w.place(s.pos, s.r, id === 'sun' ? 0 : 0.14);
        w.spin = -Math.PI / 2;
        w.sun.set(-0.75, 0.25, -0.75).normalize();
        labels[id].show(true);
        if (id === 'sun') {
          w.mat.setFloat('fine', 18);
          w.glow.setEnabled(false);
        } else w.mat.setFloat('ambient', 0.02);
      }
      // Their sharp maps: here they are metres across.
      worlds.get('jupiter').sharpen();
      worlds.get('saturn').sharpen();
    },
    exit() {
      on = false;
      floor.setEnabled(false);
      if (!labels) return;
      grid.setEnabled(false);
      for (const id of SIZE_ORDER) {
        worlds.get(id).setVisible(false);
        labels[id].show(false);
      }
      worlds.get('jupiter').soften();
      worlds.get('saturn').soften();
    },
    update(dt, eye) {
      if (!on) return;
      for (const id of SIZE_ORDER) {
        const w = worlds.get(id);
        const s = spots[id];
        w.spin += dt * 0.04 * Math.sign(w.b.spin);
        const at = id === 'sun' ? new Vector3(0.6, 2.2, 2.2) : new Vector3(s.x, s.r > 0.5 ? 0.45 : s.pos.y + s.r + 0.1, s.r > 0.5 ? FACE - 0.1 : s.pos.z);
        labels[id].at(at, eye);
        // Across the path from far off, the small ones' names would pile up.
        labels[id].show(s.r > 0.15 || Vector3.Distance(at, eye) < 3.2);
      }
    },
  };
}

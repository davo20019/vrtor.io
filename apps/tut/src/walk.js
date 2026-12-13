// Where you can stand, day by day. On 24 November the first doorway is still sealed; on the 25th the passage behind it
// is full of chips; on the 26th it is cleared to the second doorway; from the 27th you can go in.
// Without a headset `floorAt` answers; in the headset the same areas are invisible floor meshes (`floorMeshes`).
import { Mesh, VertexData } from '@babylonjs/core';
import { valley } from './valley.js';
import { AXIS_Z, BLOCK13, BLOCK4, GATE_B, GATE_I, GROUND, PASSAGE, ROOM, STAIR, passageFloor, stairFloor } from './plan.js';

export const STAGES = ['sealed', 'fill', 'door2', 'breach', 'torch', 'inside'];
const R = 0.2; // half a body
const atLeast = (stage, s) => STAGES.indexOf(stage) >= STAGES.indexOf(s);

/** Every floor under (x, z) that is open on `stage`. */
export function floorsAt(x, z, stage, blockers) {
  const out = [];
  const band = (w) => Math.abs(z - AXIS_Z) < w / 2 - R;
  const inCut = x > STAIR.roofTo && x < STAIR.x1 && Math.abs(z - AXIS_Z) < PASSAGE.w / 2;
  if (Math.hypot(x - 20, z - 4) < 110 && !inCut && valley(x, z) < 0.2) out.push(GROUND);
  if (x >= STAIR.x0 && x < STAIR.x1 + 0.3 && band(STAIR.w)) out.push(x >= STAIR.x1 ? GROUND : stairFloor(x));
  const gateMin = stage === 'sealed' ? BLOCK4.x1 + R : stage === 'fill' ? PASSAGE.x1 + 0.6 : PASSAGE.x1 - 0.01;
  if (x >= Math.max(GATE_B.x0, gateMin) && x < GATE_B.x1 + 0.01 && band(GATE_B.w)) out.push(GATE_B.y);
  if (atLeast(stage, 'door2')) {
    const min = stage === 'inside' ? PASSAGE.x0 - 0.01 : BLOCK13.x1 + R;
    if (x >= min && x <= PASSAGE.x1 && band(PASSAGE.w)) out.push(passageFloor(x));
  }
  if (stage === 'inside') {
    if (x >= GATE_I.x0 - 0.01 && x < GATE_I.x1 + 0.01 && z > GATE_I.z0 + R && z < GATE_I.z1 - R) out.push(0);
    if (x > R && x < ROOM.w - R && z > R && z < ROOM.l - R && !blockers.some((b) => x > b[0] - R && x < b[2] + R && z > b[1] - R && z < b[3] + R)) out.push(0);
  }
  return out;
}

/** The floor you'd be on after stepping to (x, z) from height y, or null: no floor, or a step too tall. */
export function stepTo(x, z, y, stage, blockers) {
  let best = null;
  for (const f of floorsAt(x, z, stage, blockers)) if (Math.abs(f - y) < 0.45 && (best === null || Math.abs(f - y) < Math.abs(best - y))) best = f;
  return best;
}

/**
 * Invisible floors for the headset's walking and teleport, one per stretch, switched by stage.
 * Grid cells at 0.1 m, kept where `floorsAt` has a floor at about the right height.
 */
export function buildFloors(scene, blockers) {
  const make = (name, x0, x1, z0, z1, heightAt, stage, cell = 0.1) => {
    const pos = [], idx = [];
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
      const y = heightAt(x, z);
      if (y === null || !floorsAt(x, z, stage, blockers).some((f) => Math.abs(f - y) < 0.01)) continue;
      const b = pos.length / 3, h = cell / 2;
      pos.push(x - h, y, z - h, x + h, y, z - h, x - h, y, z + h, x + h, y, z + h);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    const m = new Mesh(name, scene);
    if (pos.length) {
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = []; VertexData.ComputeNormals(pos, idx, vd.normals);
      vd.applyToMesh(m);
    }
    m.visibility = 0; m.isPickable = true;
    m.freezeWorldMatrix();
    return m;
  };
  const z0 = AXIS_Z - 1, z1 = AXIS_Z + 1;
  const stairY = (x) => (x >= STAIR.x1 ? GROUND : stairFloor(x));
  const F = {
    stair: make('floor-stair', BLOCK4.x1, STAIR.x1 + 0.4, z0, z1, stairY, 'sealed'),
    gateOuter: make('floor-gate-b', PASSAGE.x1 + 0.6, BLOCK4.x1 + 0.3, z0, z1, () => GATE_B.y, 'fill'),
    gateInner: make('floor-gate-b-in', PASSAGE.x1 - 0.05, PASSAGE.x1 + 0.6, z0, z1, () => GATE_B.y, 'door2'),
    passage: make('floor-passage', BLOCK13.x1 + R, PASSAGE.x1, z0, z1, passageFloor, 'door2'),
    lower: make('floor-passage-low', PASSAGE.x0 - 0.02, BLOCK13.x1 + R, z0, z1, passageFloor, 'inside'),
    room: make('floor-room', -0.02, GATE_I.x1 + 0.02, 0, ROOM.l, (x) => (x > GATE_I.x1 ? null : 0), 'inside'),
  };
  const on = {
    sealed: ['stair'], fill: ['stair', 'gateOuter'], door2: ['stair', 'gateOuter', 'gateInner', 'passage'],
    breach: ['stair', 'gateOuter', 'gateInner', 'passage'], torch: ['stair', 'gateOuter', 'gateInner', 'passage'],
    inside: ['stair', 'gateOuter', 'gateInner', 'passage', 'lower', 'room'],
  };
  return {
    list: Object.values(F),
    set(stage) { for (const [k, m] of Object.entries(F)) m.setEnabled(on[stage].includes(k)); },
  };
}

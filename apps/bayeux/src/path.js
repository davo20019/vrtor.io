// Where the cloth hangs: along the near side of an island, round its end (a half circle) and back along the far side.
// s: metres from the cloth's start. App frame: x right, y up, z into the near wall.
import { Vector3 } from '@babylonjs/core';

export const L = 68.39, BOTTOM = 1.149, TOP = 1.854;
const A = 33.9, R = 2;                                     // as in assets-src/art/rooms2.py, bay()

/** The place of the cloth s metres along, and the way it faces: { x, z, nx, nz, turn } (turn: 0 near side, PI far side). */
export function at(s) {
  if (s <= A) return { x: s, z: 0, nx: 0, nz: -1, turn: 0 };
  const f = Math.min(Math.PI, (s - A) / R);
  const c = Math.cos(f - Math.PI / 2), n = Math.sin(f - Math.PI / 2);
  return { x: A + R * c - Math.max(0, s - A - Math.PI * R), z: R + R * n, nx: c, nz: n, turn: f };
}

/** How far along the cloth the point nearest p is. */
export function along(p) {
  let s;
  if (p.x > A) s = A + R * (Math.atan2(p.z - R, p.x - A) + Math.PI / 2);
  else s = p.z < R ? p.x : A + Math.PI * R + A - p.x;
  return Math.max(0, Math.min(L, s));
}

/** A point d metres out from the cloth, at height y. */
export function out(s, d, y) {
  const p = at(s);
  return new Vector3(p.x + p.nx * d, y, p.z + p.nz * d);
}

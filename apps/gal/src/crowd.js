// Keeping the animals out of each other, out of the rock and off the visitor.
//
// Every animal is a capsule: a segment along its body from near the snout to the root of the tail, and a radius from
// its own built size. Each frame, after the animals have been moved along their paths, every pair that overlaps is
// pushed apart, the lighter one giving way more (a creolefish gets out of a whale shark's way, not the other way
// round). The push is kept as an offset from the animal's own path that eases back to nothing once it is clear, and
// the animal turns a little into its dodge, so it swims round rather than sliding sideways. Resting animals (sharks
// in the cave, grazing turtles, the seahorse) and the visitor are fixed: others go round them.
import { Vector3 } from '@babylonjs/core';

const CELL = 2.5;
/** How far from the visitor (summed over x, y and z) animals are kept apart: past the clear water at Darwin. */
const SIGHT = 45;
let ids = 0;

/**
 * Wraps the place's `animals` maker so that every animal it makes is also in the crowd.
 * `floor(x, z)`: the height of the rock or sand under a point, or null where there is no water (lava above the sea);
 * `ceiling`: the highest a swimming animal's back may go (the sea surface), or null.
 */
export function crowd(animals, { floor = () => null, ceiling = null } = {}) {
  const agents = [];
  const schools = [];

  function dims(species, scale) {
    const e = animals.entry(species);
    const len = (e.length ?? e.hi[2] - e.lo[2]) * scale;
    const mode = animals.mode(species);
    let half, r;
    if (mode === 'ray') {
      // A disc: wings out to the span, the tail a whip that bends out of the way.
      r = Math.max(-e.lo[0], e.hi[0]) * scale * 0.97;
      half = 0.08 * len;
    } else if (mode === 'flipper' || mode === 'still') {
      half = 0.28 * len;
      r = Math.min(.5*(e.hi[1]-e.lo[1])*scale, .2*len) + .06*len;
      // Leave space for a foreflipper sweep on either side of the torso.
      if (species==='turtle') r = Math.max(r,.34*len);
      if (species==='sealion') r = Math.max(r,.20*len);
    } else {
      // The body's depth without the fins, roughly 60 % of the outline's: deep-bodied reef fish come out fat, sharks
      // slim.
      half = 0.36 * len;
      r = 0.5 * 0.62 * (e.hi[1] - e.lo[1]) * scale;
    }
    // Include the leading edge of the hammer and allow for lateral
    // excursion of the whale shark's tail at the back of its stroke.
    if (species==='hammerhead') r = Math.max(r,.127*len);
    if (species==='whaleshark') { half = .395*len; r = Math.max(r,.113*len); }
    return { len, half, r, mass: len * len * len, speed: animals.speed(species) };
  }

  function agent(base, scale) {
    return { ...base, id: ids++, off: new Vector3(), was: new Vector3(), applied: new Vector3(), yaw: 0, appliedYaw: 0, fixed: false,
      raw: new Vector3(), p: new Vector3(), f: new Vector3(0, 0, 1), ...dims(base.species, scale) };
  }

  const wrapped = {
    ...animals,
    one(species, opts = {}) {
      const a = animals.one(species, opts);
      const g = agent({ species, a }, opts.scale ?? 1);
      agents.push(g);
      a.crowd = g;
      return a;
    },
    school(species, count, opts = {}) {
      const s = animals.school(species, count, opts);
      const raw = new Float32Array(count * 6);
      const set = s.set;
      const members = [];
      for (let i = 0; i < count; i++) {
        const g = agent({ species, s, i }, (opts.scale ?? 1) * s.size[i]);
        members.push(g);
        agents.push(g);
      }
      s.set = (i, p, heading, pitch = 0, roll = 0) => {
        const o = i * 6;
        raw[o] = p.x; raw[o + 1] = p.y; raw[o + 2] = p.z;
        raw[o + 3] = heading; raw[o + 4] = pitch; raw[o + 5] = roll;
      };
      const commit = s.commit;
      s.commit = () => {};
      schools.push({ s, raw, set, commit, members });
      return s;
    },
  };

  /** Marks an animal as fixed: others go round it, it does not move. */
  function hold(a) {
    if (a.crowd) a.crowd.fixed = true;
  }

  /** Before the animals move: takes each one back to where its own path put it. */
  function before() {
    for (const g of agents) {
      if (g.a && !g.fixed) {
        g.a.node.position.subtractInPlace(g.applied);
        g.a.node.rotation.y += g.appliedYaw;
      }
    }
  }

  const grid = new Map();
  let held = 0, frame = 0;
  const big = [];
  // Cells as one number: 1024 cells a side is 2.5 km, more than either place.
  const key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const q = new Vector3();

  /** Reads each animal's position and heading as its path left it. */
  function read(g) {
    if (g.a) {
      const n = g.a.node;
      g.raw.copyFrom(n.position);
      forward(n.rotation.y, n.rotation.x, g.f);
    } else {
      const raw = schoolOf.get(g.s).raw, o = g.i * 6;
      g.raw.set(raw[o], raw[o + 1], raw[o + 2]);
      forward(raw[o + 3], raw[o + 4], g.f);
    }
    g.p.copyFrom(g.raw).addInPlace(g.off);
  }
  const schoolOf = new Map();

  /** After the animals move: pushes apart whatever overlaps and puts each one where it ends up. `eye`: the visitor. */
  function after(dt, eye) {
    if (!schoolOf.size) for (const sc of schools) schoolOf.set(sc.s, sc);
    for (const list of grid.values()) list.length = 0;
    big.length = 0;
    for (const g of agents) {
      read(g);
      g.was.copyFrom(g.off);
      g.big = g.half + g.r > CELL / 2;
      if (g.big) big.push(g);
      else {
        const k = key(Math.floor(g.p.x / CELL), Math.floor(g.p.y / CELL), Math.floor(g.p.z / CELL));
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push(g);
      }
    }
    // Pushing apart runs every other frame (the offsets ease, so nothing shows) and only within sight of the visitor:
    // on the Quest's processor the whole crowd every frame cost 3.6 ms.
    held += dt;
    frame++;
    const rate = Math.min(1, held * 5);
    const busy = rate > 0 && (frame & 1) === 0;
    const spent = held;
    if (busy) held = 0;
    if (busy) {
      for (const g of agents) g.near = !eye || Math.abs(g.p.x - eye.x) + Math.abs(g.p.y - eye.y) + Math.abs(g.p.z - eye.z) < SIGHT;
      for (const g of agents) {
        if (g.big || !g.near) continue;
        const cx = Math.floor(g.p.x / CELL), cy = Math.floor(g.p.y / CELL), cz = Math.floor(g.p.z / CELL);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const list = grid.get(key(cx + dx, cy + dy, cz + dz));
          if (!list) continue;
          for (const h of list) if (h !== g && order(g, h)) separate(g, h, rate);
        }
      }
      for (const g of big) if (g.near) for (const h of agents) if (h !== g && h.near && (!h.big || order(g, h))) separate(g, h, rate);
      if (eye) for (const g of agents) if (!g.fixed && g.near) visitor(g, eye, rate);
    }
    // Ease back to the path, keep within reach of it, out of the rock and under the surface.
    const ease = Math.exp(-dt * 0.45);
    for (const g of agents) {
      if (g.fixed) continue;
      g.off.scaleInPlace(ease);
      const most = Math.max(1.2, g.len * 1.5);
      const l = g.off.length();
      if (l > most) g.off.scaleInPlace(most / l);
      q.copyFrom(g.raw).addInPlace(g.off);
      const bed = floor(q.x, q.z);
      if (bed === null) {
        // Lava: keep only the vertical part of the push.
        g.off.x = g.was.x;
        g.off.z = g.was.z;
      } else if (q.y < bed + g.r * 0.8) g.off.y += bed + g.r * 0.8 - q.y;
      if (ceiling !== null && g.off.y > 0 && g.species !== 'penguin' && g.species !== 'sealion' && g.species !== 'turtle') {
        // Not pushed up out of the sea.
        const over = q.y + g.r - ceiling;
        if (over > 0) g.off.y -= Math.min(g.off.y, over);
      }
      // Turn into the dodge: the sideways part of how the push moved it, against the animal's own speed.
      if (busy && spent > 0) {
        const vx = (g.off.x - g.was.x) / spent, vz = (g.off.z - g.was.z) / spent;
        const side = vx * g.f.z - vz * g.f.x;
        g.want = Math.max(-0.5, Math.min(0.5, Math.atan2(side, Math.max(g.speed, 0.15) * 1.5)));
      }
      g.yaw += ((g.want ?? 0) - g.yaw) * Math.min(1, dt * 3);
    }
    // Write the results.
    for (const g of agents) {
      if (!g.a || g.fixed) continue;
      g.a.node.position.addInPlace(g.off);
      g.applied.copyFrom(g.off);
      g.a.node.rotation.y -= g.yaw;
      g.appliedYaw = g.yaw;
    }
    for (const sc of schools) {
      const { raw, set, members } = sc;
      for (let i = 0; i < members.length; i++) {
        const g = members[i], o = i * 6;
        q.set(raw[o] + g.off.x, raw[o + 1] + g.off.y, raw[o + 2] + g.off.z);
        set(i, q, raw[o + 3] - g.yaw, raw[o + 4], raw[o + 5]);
      }
      sc.commit();
    }
  }

  return { animals: wrapped, before, after, hold, agents };
}

/** Each pair once, unless one of them is fixed (then from the moving one's side only). */
function order(g, h) {
  if (g.fixed && h.fixed) return false;
  return g.fixed !== h.fixed ? !g.fixed : g.id < h.id;
}

const A0 = new Vector3(), A1 = new Vector3(), B0 = new Vector3(), B1 = new Vector3(), PA = new Vector3(), PB = new Vector3(), N = new Vector3();

function separate(g, h, rate) {
  const need = g.r + h.r + .25*Math.min(g.r,h.r);
  const reach = g.half + h.half + need;
  if (Math.abs(g.p.x - h.p.x) > reach || Math.abs(g.p.y - h.p.y) > reach || Math.abs(g.p.z - h.p.z) > reach) return;
  segment(g, A0, A1);
  segment(h, B0, B1);
  closest(A0, A1, B0, B1, PA, PB);
  N.copyFrom(PA).subtractInPlace(PB);
  let d = N.length();
  if (d >= need) return;
  if (d < 1e-4) {
    N.set(g.f.z, 0.2, -g.f.x);
    d = 0;
  }
  N.normalize();
  const push = (need - d) * rate;
  const wg = h.fixed ? 1 : g.fixed ? 0 : h.mass / (g.mass + h.mass);
  if (wg > 0) {
    const k = push * wg;
    g.off.x += N.x * k; g.off.y += N.y * k; g.off.z += N.z * k;
    g.p.x += N.x * k; g.p.y += N.y * k; g.p.z += N.z * k;
  }
  if (wg < 1) {
    const k = -push * (1 - wg);
    h.off.x += N.x * k; h.off.y += N.y * k; h.off.z += N.z * k;
    h.p.x += N.x * k; h.p.y += N.y * k; h.p.z += N.z * k;
  }
}

const EYE = { half: 0.5, r: 0.55, fixed: true, f: new Vector3(), p: new Vector3() };
function visitor(g, eye, rate) {
  // The visitor's head and body, lying along the view a little below the eye; animals keep half a metre clear.
  EYE.p.set(eye.x, eye.y - 0.35, eye.z);
  EYE.f.set(0, 0, 0);
  EYE.half = 0;
  EYE.r = 0.55 + 0.5;
  EYE.id = -1;
  separate(g, EYE, rate);
}

function segment(g, a, b) {
  a.copyFrom(g.f).scaleInPlace(g.half).addInPlace(g.p);
  b.copyFrom(g.f).scaleInPlace(-g.half).addInPlace(g.p);
}

function forward(yaw, pitch, out) {
  const c = Math.cos(pitch);
  return out.set(Math.sin(yaw) * c, -Math.sin(pitch), Math.cos(yaw) * c);
}

/** The closest points between segments p0-p1 and q0-q1. */
function closest(p0, p1, q0, q1, outA, outB) {
  const d1x = p1.x - p0.x, d1y = p1.y - p0.y, d1z = p1.z - p0.z;
  const d2x = q1.x - q0.x, d2y = q1.y - q0.y, d2z = q1.z - q0.z;
  const rx = p0.x - q0.x, ry = p0.y - q0.y, rz = p0.z - q0.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s, t;
  if (a < 1e-8 && e < 1e-8) { s = 0; t = 0; }
  else if (a < 1e-8) { s = 0; t = clamp(f / e); }
  else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e < 1e-8) { t = 0; s = clamp(-c / a); }
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const den = a * e - b * b;
      s = den > 1e-8 ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  outA.set(p0.x + d1x * s, p0.y + d1y * s, p0.z + d1z * s);
  outB.set(q0.x + d2x * t, q0.y + d2y * t, q0.z + d2z * t);
}
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

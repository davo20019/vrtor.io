// How your body stands, sits, walks and reaches, from where your head and hands are: no drawing, so it can be tested. The suit
// (suit.js) hangs on the frames it makes, each a place and a turn along a limb's middle line.

/** How many frames suit.bin hangs on. */
export const FRAMES = 72;

// ---- small sums with [x, y, z]
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** The turn that carries right, up and forward to X, Y and Z. */
export function turning(X, Y, Z) {
  const [a, b, c] = [X[0], Y[1], Z[2]], t = a + b + c;
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  else { const s = Math.sqrt(1 + c - a - b) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; }
  return q;
}
/** The turn with `y` up and `z` as near forward as that allows. */
const facing = (y, z) => {
  const Y = unit(y), Z = unit(add(z, Y, -dot(z, Y)));
  return turning(cross(Y, Z), Y, Z);
};

const STEPS = 40;
/**
 * A limb's middle line, `end` long (m), bent at `joint` over a length `wide`, reaching from its root to `reach` away (m): how far
 * it has gone along and aside, and which way it points, at each of STEPS + 1 places. The line is stretched if it has to be.
 */
export function bent(end, joint, wide, reach) {
  const way = (s) => smooth(joint - wide / 2, joint + wide / 2, s);
  const ds = end / STEPS, w = Array.from({ length: STEPS }, (_, i) => way((i + 0.5) * ds));
  const tip = (a) => { let x = 0, y = 0; for (const k of w) { x += Math.cos(a * k); y += Math.sin(a * k); } return [x * ds, y * ds]; };
  let lo = 0, hi = 2.7;
  const gap = Math.hypot(...tip(hi)), far = clamp(reach, gap, end);
  for (let i = 0; i < 16; i++) { const a = (lo + hi) / 2; if (Math.hypot(...tip(a)) > far) lo = a; else hi = a; }
  const a = (lo + hi) / 2, [tx, ty] = tip(a), chord = Math.atan2(ty, tx), k = reach > end ? reach / end : 1;
  const at = [[0, 0]], angle = [-chord];
  for (let i = 0, x = 0, y = 0; i < STEPS; i++) {
    const t = a * w[i] - chord;
    x += Math.cos(t) * ds * k;
    y += Math.sin(t) * ds * k;
    at.push([x, y]);
    angle.push(a * way((i + 1) * ds) - chord);
  }
  return { at, angle, ds, bend: a };
}

/** The parts of the body, in the order of suit.bin's frames. */
const TORSO = 0, ARM = [1, 2], LEG = [3, 4], BOOT = [5, 6], CUFF = [7, 8];
const NECK = 0.635, HIP = 0.83, KNEE = 0.425, ANKLE = 0.77, ELBOW = 0.30, WRIST = 0.56, SOLE = 0.10;
/** From the eyes to the neck's hinge, and from that to the neck ring (m: up, forward). */
const HINGE = [-0.12, -0.08], RING = [-0.075, -0.03];
export const EYES = 1.66;

// ---- the lope
// Slow, the crew walked: short, flat-footed, wide steps. To cover ground they skipped, Gene Cernan most of all: one foot always
// leading, the other landing just behind it, then a push off the leading foot and a long float to the next pair of prints.
// Walking in low gravity gives out at about 0.8 m/s in theory (a pendulum needs weight to swing over); unsuited people in
// NASA's lunar-gravity flights held on to 1.4 m/s, but the Apollo suits' stiff knees and hips made the skip easier well
// before that (De Witt et al., J Exp Biol 2014; Apollo Lunar Surface Journal).
/** Faster than this (m/s) you skip; slower than LOPE - 0.15 you walk again. */
export const LOPE = 0.85;
/** The leading foot (right; the other trails). */
const LEAD = 1;
/** In one skip (s from the trailing foot coming down): when each foot is down and when it lifts. */
const DOWN = { [-LEAD]: 0, [LEAD]: 0.10 }, UP = { [-LEAD]: 0.20, [LEAD]: 0.32 };
/** The Moon's pull (m/s²): the float between pushes is as long as it takes to rise `h` and come down again. */
const MOON = 1.62;
/** How high a push lifts you (m), and so how long you float: higher the faster you go. */
const rise = (pace) => 0.05 + 0.035 * Math.min(pace, 2);
/** How far ahead of the trailing print the leading one lands (m). */
const PAIR = 0.3;

/** Where everything goes. `frames`: suit.bin's. */
export function createPose(frames) {
  const pos = new Float32Array(FRAMES * 4), turn = new Float32Array(FRAMES * 4);
  frames.forEach(([base, , , n], k) => { for (let i = 0; i < n; i++) pos[(base + i) * 4 + 3] = k === TORSO ? 0 : ((k - 1) % 2) + (k === LEG[0] || k === LEG[1] || k === BOOT[0] || k === BOOT[1] ? 1 : 3); });
  const put = (i, p, q) => {
    pos[i * 4] = p[0]; pos[i * 4 + 1] = p[1]; pos[i * 4 + 2] = p[2];
    // Neighbours are blended, so they must not be each other's opposites.
    const o = i * 4, flip = i > 0 && turn[o - 4] * q[0] + turn[o - 3] * q[1] + turn[o - 2] * q[2] + turn[o - 1] * q[3] < 0 ? -1 : 1;
    for (let k = 0; k < 4; k++) turn[o + k] = q[k] * flip;
  };
  const me = {
    pos, turn, size: 1, yaw: null, tall: 0, eye: 0,
    R: [1, 0, 0], F: [0, 0, 1], U: [0, 1, 0], neck: [0, 0, 0], hips: [0, 0, 0],
    feet: [-1, 1].map((side) => ({ side, at: null, yaw: 0, t: -1, from: [0, 0, 0], y: 0, pitch: 0 })),
    arms: [-1, 1].map((side) => ({ side, root: [0, 0, 0], elbow: [0, 0, 0], end: [0, 0, 0] })),
    legs: [-1, 1].map((side) => ({ side, root: [0, 0, 0], elbow: [0, 0, 0], end: [0, 0, 0] })),
    trod: null, last: null, lope: false, phase: 0,
  };
  /** Lays limb `k` from `a` to `b`, its joint pushed towards `pole`. `way`: 1 bends forward (elbows), -1 back (knees). */
  function limb(k, a, b, pole, way, end, joint, wide, rec) {
    const [base, s0, s1, n] = frames[k], z = me.size, d = sub(b, a), l = len(d) || 1e-6, e1 = [d[0] / l, d[1] / l, d[2] / l];
    const e2 = unit(sub([0, 0, 0], add(pole, e1, -dot(pole, e1)))), c = bent(end * z, joint * z, wide * z, l);
    const at = (s) => {
      const f = clamp(s * z / c.ds, 0, STEPS), i = Math.min(STEPS - 1, Math.floor(f)), t = f - i, before = Math.min(0, s * z), after = Math.max(0, s * z - c.ds * STEPS);
      const x = c.at[i][0] + (c.at[i + 1][0] - c.at[i][0]) * t, y = c.at[i][1] + (c.at[i + 1][1] - c.at[i][1]) * t, g = c.angle[i] + (c.angle[i + 1] - c.angle[i]) * t;
      const dir = add([e1[0] * Math.cos(g), e1[1] * Math.cos(g), e1[2] * Math.cos(g)], e2, Math.sin(g));
      const aside = add([-e1[0] * Math.sin(g), -e1[1] * Math.sin(g), -e1[2] * Math.sin(g)], e2, Math.cos(g));
      return { p: add(add(add(a, e1, x), e2, y), dir, before + after), dir, aside };
    };
    for (let i = 0; i < n; i++) {
      const o = at(s0 + ((s1 - s0) * i) / Math.max(1, n - 1)), Y = [-o.dir[0], -o.dir[1], -o.dir[2]], Z = [o.aside[0] * way, o.aside[1] * way, o.aside[2] * way];
      put(base + i, o.p, turning(cross(Y, Z), Y, Z));
    }
    rec.root = a;
    rec.elbow = at(joint).p;
    rec.end = b;
  }

  /** Where a foot lifting now will come down, `after` s from now: the pair of prints centred on where the hips are mid-pair. */
  function plant(f, speed, pace, after, z) {
    const w = pace > 1e-3 ? [speed[0] / pace, speed[1] / pace] : [me.F[0], me.F[2]];
    const ahead = pace * (UP[LEAD] / 2) - PAIR / 2 + (f.side === LEAD ? PAIR - pace * DOWN[LEAD] : 0);
    const aside = f.side * 0.135 * z;
    return [me.hips[0] + speed[0] * after + w[0] * ahead + me.R[0] * aside, 0, me.hips[2] + speed[1] * after + w[1] * ahead + me.R[2] * aside];
  }
  /** The feet in a skip: each down, or on its way from one print to the next, timed by the Moon's pull. */
  function skip(speed, pace, height, dt, z, start) {
    const h = rise(pace), T = UP[LEAD] + 2 * Math.sqrt((2 * h) / MOON);
    const lift = (f) => {
      const after = (((DOWN[f.side] - me.phase) % T) + T) % T || T;
      f.air = { from: f.at, to: plant(f, speed, pace, after, z), gone: 0, dur: after };
      f.t = -1;
    };
    // Breaking into a skip: both feet go, as from a push.
    if (start) { me.phase = UP[LEAD]; for (const f of me.feet) lift(f); }
    const was = me.phase;
    me.phase += dt;
    const crossed = (t) => { const x = (((t - was) % T) + T) % T; return x > 0 && x <= dt; };
    for (const f of me.feet) {
      if (f.air && crossed(DOWN[f.side])) {
        f.at = f.air.to;
        f.air = null;
        f.yaw = me.yaw + f.side * 0.14;
        me.trod ??= { x: f.at[0], z: f.at[2], yaw: f.yaw, left: f.side < 0, way: Math.atan2(speed[0], speed[1]) };
        f.print = [f.at[0], f.at[2]];
      } else if (!f.air && crossed(UP[f.side])) lift(f);
    }
    if (me.phase >= T) me.phase -= T;
    for (const f of me.feet) {
      if (f.air) {
        const a = f.air;
        a.gone += dt;
        const k = clamp(a.gone / a.dur, 0, 1), s = smooth(0, 1, k);
        // Aim again as you speed up or slow down.
        a.to = plant(f, speed, pace, Math.max(0, a.dur - a.gone), z);
        f.at = mix(a.from, a.to, s);
        f.yaw += turnTo(f.yaw, me.yaw + f.side * 0.14) * (1 - Math.exp(-dt * 6));
        // Toes down off the push, level in the float, heel first onto the ground.
        f.pitch = Math.sin(k * Math.PI * 2) * 0.35;
        f.y = height(f.at[0], f.at[2]) + Math.sin(k * Math.PI) * (h + 0.07);
      } else {
        f.pitch *= Math.exp(-dt * 12);
        f.y = height(f.at[0], f.at[2]);
      }
    }
  }

  return Object.assign(me, {
    /** Starts again: standing here, as tall as is yet to be found out. */
    reset() { me.tall = me.eye = 0; me.size = 1; me.yaw = null; me.lope = false; for (const f of me.feet) { f.at = null; f.air = null; } },
    /**
     * Torso, legs and boots. `head`: [x, y, z] of the eyes; `fwd`, `top`: the ways the face and the crown point; `floor`: the
     * height of the ground you stand on; `height(x, z)`: the ground's; `eye`: how high your eyes are in the room, in the
     * headset (null outside it); `speed`: [x, z] m/s; `up`: off the ground; `reach`: the middle of both hands, if there are
     * two; `seat`: { at: [x, y, z], yaw, feet } you're sitting on.
     */
    stand({ head, fwd, top, floor, height, eye = null, speed = [0, 0], up = false, reach = null, seat = null, dt }) {
      me.trod = null;
      // As tall as you've stood.
      if (eye === null) me.size = 1;
      else {
        me.eye += (eye - me.eye) * (me.eye ? 1 - Math.exp(-dt * 4) : 1);
        if (me.eye > me.tall && me.eye < 2.1) me.tall = me.eye;
        const want = me.tall > 1.25 ? clamp(me.tall / EYES, 0.84, 1.18) : 1;
        me.size += (want - me.size) * (1 - Math.exp(-dt * 3));
      }
      const z = me.size, pace = Math.hypot(speed[0], speed[1]);
      // Which way you face: your face's, or, looking straight down, your crown's. The body follows once the head has turned
      // far enough, or you walk.
      const down = clamp(-fwd[1], -1, 1), fx = fwd[0] + top[0] * down, fz = fwd[2] + top[2] * down;
      let look = Math.atan2(fx, fz);
      if (reach) {
        const hx = reach[0] - head[0], hz = reach[2] - head[2];
        if (Math.hypot(hx, hz) > 0.22) look += clamp(turnTo(look, Math.atan2(hx, hz)), -1, 1) * 0.5;
      }
      if (seat) me.yaw = seat.yaw;
      else if (me.yaw === null) me.yaw = look;
      else {
        const e = turnTo(me.yaw, look), slack = pace > 0.3 || eye === null ? 0 : 0.38, over = Math.sign(e) * Math.max(0, Math.abs(e) - slack);
        me.yaw += over * (1 - Math.exp(-dt * 7)) + (e - over) * (1 - Math.exp(-dt * 0.35));
      }
      const F = me.F = [Math.sin(me.yaw), 0, Math.cos(me.yaw)], R = me.R = [Math.cos(me.yaw), 0, -Math.sin(me.yaw)], UP = [0, 1, 0];
      // The neck: on a screen the view turns about the eyes, so the body leans back out of its way instead.
      let hinge;
      if (eye === null) hinge = add(add(head, UP, HINGE[0] * z), F, (HINGE[1] - 0.05 * Math.max(0, down)) * z);
      else hinge = add(add(head, top, HINGE[0] * z), fwd, HINGE[1] * z);
      const neck = me.neck = add(add(hinge, UP, RING[0] * z), F, (RING[1] - 0.025 * Math.max(0, down)) * z);
      const drop = Math.max(0, (HIP + NECK) * z - (neck[1] - floor));
      let U;
      if (seat) {
        const pan = add(add(seat.at, F, 0.15 * z), UP, 0.12 * z);
        U = unit(add(sub(neck, pan), UP, 0.15));
      } else { const lean = clamp(drop * 0.75, 0, 0.75); U = unit(add(add([0, 0, 0], UP, Math.cos(lean)), F, Math.sin(lean))); }
      me.U = U;
      const hips = me.hips = add(neck, U, -NECK * z), q = facing(U, F);
      const [base, s0, s1, n] = frames[TORSO];
      for (let i = 0; i < n; i++) put(base + i, add(hips, U, (s0 + ((s1 - s0) * i) / (n - 1)) * z), q);

      // ---- the feet
      const mid = mix(hips, neck, 0.35);
      for (const f of me.feet) {
        const home = add(add(mid, R, f.side * 0.135 * z), F, 0.01);
        f.home = home;
        if (!f.at || Math.hypot(f.at[0] - home[0], f.at[2] - home[2]) > 1.1) { f.at = home; f.yaw = me.yaw + f.side * 0.14; f.t = -1; }
      }
      if (seat) {
        for (const f of me.feet) {
          const p = add(add(seat.at, F, 0.66 * z), R, f.side * 0.14);
          f.at = [p[0], seat.at[1] - (seat.feet ?? 0.4), p[2]];
          f.y = f.at[1];
          f.yaw = me.yaw + f.side * 0.1;
          f.pitch = -0.1;
          f.t = -1;
        }
      } else if (up) {
        for (const f of me.feet) {
          const k = 1 - Math.exp(-dt * 7), p = add(f.home, F, f.side * -0.05);
          f.at = mix(f.at, p, k);
          f.y = floor + 0.015;
          f.yaw += turnTo(f.yaw, me.yaw + f.side * 0.14) * k;
          f.pitch += (0.35 - f.pitch) * k;
          f.t = -1;
          f.air = null;
          f.flew = true;
        }
      } else if (me.lope ? pace > LOPE - 0.15 : pace > LOPE) {
        skip(speed, pace, height, dt, z, !me.lope);
        me.lope = true;
      } else {
        me.lope = false;
        const took = clamp(0.44 - pace * 0.09, 0.28, 0.44);
        const [l, r] = me.feet, off = (f) => Math.hypot(f.at[0] - f.home[0], f.at[2] - f.home[2]) / 0.20 + Math.abs(turnTo(f.yaw, me.yaw + f.side * 0.14)) / 0.55;
        // Walking, one foot and then the other; standing, whichever's furthest out.
        const next = pace > 0.3 && me.last ? (me.last === l ? r : l) : off(l) > off(r) ? l : r, other = next === l ? r : l;
        if (next.t < 0 && off(next) > 1 && (other.t < 0 || other.t > 0.72)) { me.last = next; next.t = 0; next.from = next.at; next.turned = next.yaw; }
        for (const f of me.feet) {
          if (f.air) { f.air = null; f.t = -1; }
          const to = [f.home[0] + speed[0] * 0.26, 0, f.home[2] + speed[1] * 0.26];
          let lift = 0;
          f.pitch *= Math.exp(-dt * 12);
          if (f.t >= 0) {
            f.t = Math.min(1, f.t + dt / took);
            const k = smooth(0, 1, f.t);
            f.at = mix(f.from, to, k);
            f.yaw = f.turned + turnTo(f.turned, me.yaw + f.side * 0.14) * k;
            lift = Math.sin(f.t * Math.PI) * (0.035 + Math.min(0.06, pace * 0.04));
            f.pitch = Math.sin(f.t * Math.PI * 2) * Math.min(0.4, 0.1 + pace * 0.2);
          }
          if (f.t >= 1 || f.flew) {
            f.t = -1;
            const gone = Math.hypot(f.at[0] - (f.print?.[0] ?? 1e9), f.at[2] - (f.print?.[1] ?? 1e9));
            if (gone > 0.12) {
              f.print = [f.at[0], f.at[2]];
              me.trod ??= { x: f.at[0], z: f.at[2], yaw: f.yaw, left: f.side < 0, way: pace > 0.2 ? Math.atan2(speed[0], speed[1]) : me.yaw };
            }
            f.flew = false;
          }
          f.y = height(f.at[0], f.at[2]) + lift;
        }
      }
      // ---- and the legs down to them
      me.feet.forEach((f, i) => {
        const hip = add(add(hips, U, 0.03 * z), R, f.side * 0.122 * z);
        let ankle = [f.at[0], f.y + SOLE * z, f.at[2]], d = sub(ankle, hip), l = len(d);
        const most = ANKLE * 0.997 * z, least = 0.30 * z;
        let pitch = f.pitch;
        // Out of reach: the heel comes up, and the foot after it.
        if (l > most) { pitch += Math.min(0.6, (l - most) * 3); ankle = add(hip, d, most / l); }
        else if (l < least) { d = l > 1e-3 ? d : [0, -1, 0]; ankle = add(hip, d, least / (len(d) || 1)); }
        const pole = unit(add(add(F, R, f.side * 0.22), UP, 0.25));
        limb(LEG[i], hip, ankle, pole, -1, ANKLE, KNEE, 0.24, me.legs[i]);
        const f2 = [Math.sin(f.yaw), 0, Math.cos(f.yaw)], s = Math.sin(pitch), c = Math.cos(pitch);
        const Z = [f2[0] * c, -s, f2[2] * c], Y = [f2[0] * s, c, f2[2] * s];
        put(frames[BOOT[i]][0], ankle, turning(cross(Y, Z), Y, Z));
      });
      return me;
    },
    /** Where a hand hangs when there's none to follow: { at: its wrist, q: the way its fingers point, its back up }. `swing`: -1 to 1. */
    rest(i, swing = 0) {
      const s = me.arms[i].side, z = me.size, { R, F, U } = me, S = add(add(me.hips, U, 0.535 * z), R, s * 0.185 * z);
      const at = add(add(add(S, R, s * 0.15 * z), [0, 1, 0], -0.40 * z), F, (0.17 + swing * 0.07) * z);
      const Z = unit(add(add([0, -0.85, 0], F, 0.55), R, -s * 0.12)), Y = unit(add(R, Z, -dot(R, Z) ));
      const out = [Y[0] * s, Y[1] * s, Y[2] * s];
      return { at: add(at, Z, 0.07), q: turning(cross(out, Z), out, Z) };
    },
    /** An arm, to a glove at `at` whose fingers point along `fingers`, its back along `back`. */
    arm(i, at, fingers, back) {
      const s = me.arms[i].side, z = me.size, { R, F, U } = me;
      const wrist = add(at, fingers, -0.10);
      // The shoulder goes out to meet a long reach.
      let S = add(add(add(me.hips, U, 0.535 * z), R, s * 0.185 * z), F, -0.005);
      const d = sub(wrist, S), l = len(d), give = clamp(l - 0.46 * z, 0, 0.10 * z);
      S = add(S, d, (give / (l || 1)) * 0.8);
      limb(ARM[i], S, wrist, unit(add(add([0, -0.8, 0], R, s * 0.55), F, -0.35)), 1, WRIST, ELBOW, 0.20, me.arms[i]);
      // Near the wrist the sleeve goes the glove's way.
      const [base, s0, s1, n] = frames[ARM[i]];
      for (let k = 0; k < n; k++) {
        const w = 0.85 * smooth(0.37, 0.53, s0 + ((s1 - s0) * k) / (n - 1));
        if (w < 0.01) continue;
        const o = (base + k) * 4, q = [turn[o], turn[o + 1], turn[o + 2], turn[o + 3]];
        const y = [2 * (q[0] * q[1] - q[3] * q[2]), 1 - 2 * (q[0] * q[0] + q[2] * q[2]), 2 * (q[1] * q[2] + q[3] * q[0])];
        const zz = [2 * (q[0] * q[2] + q[3] * q[1]), 2 * (q[1] * q[2] - q[3] * q[0]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])];
        // (No wrist bends right back on itself.)
        const to = w * smooth(-0.7, 0.2, -dot(y, fingers));
        put(base + k, [pos[o], pos[o + 1], pos[o + 2]], facing(add(y, sub(sub([0, 0, 0], fingers), y), to), zz));
      }
      const Y = [-fingers[0], -fingers[1], -fingers[2]];
      put(frames[CUFF[i]][0], at, turning(cross(Y, back), Y, back));
    },
    /** Your shadow's capsules (body.js's order). */
    cast(a, b) {
      const z = me.size, at = (x, s, f) => add(add(add(me.hips, me.U, s * z), me.R, x * z), me.F, f * z);
      const set = (i, p, q, r) => { a.set([p[0], p[1], p[2], r * z], i * 4); b.set([q[0], q[1], q[2], r * z], i * 4); };
      set(0, at(0, 0.10, 0), at(0, 0.46, 0), 0.235);
      const crown = at(0, 0.80, 0.02);
      set(1, crown, add(crown, [0, 0.07, 0]), 0.175);
      set(2, at(-0.1, 0.14, -0.29), at(0.1, 0.14, -0.29), 0.16);
      set(3, at(-0.11, 0.76, -0.29), at(0.11, 0.76, -0.29), 0.13);
      set(4, at(0, 0.22, -0.28), at(0, 0.6, -0.28), 0.225);
      me.legs.forEach((l, i) => { set(5 + i * 2, l.root, l.elbow, 0.12); set(6 + i * 2, l.elbow, l.end, 0.10); });
      me.arms.forEach((m, i) => { set(9 + i * 2, mix(m.root, m.elbow, 0.15), m.elbow, 0.088); set(10 + i * 2, m.elbow, m.hand ?? m.end, 0.078); });
    },
  });
}

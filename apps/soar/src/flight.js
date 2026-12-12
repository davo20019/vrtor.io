// How you fly: a body with wings, as a point with mass, in moving air.
//
// Lift and drag are worked out from how fast the air goes past and how your wings are held, so a glide, a dive, a
// swoop back up and a stall come out of the same few lines. The numbers are a large bird's, scaled to a person of
// 80 kg with wings of about 7 m (a condor's are 3 m and carry 12 kg): with wings out you glide about 9 m forward for
// each metre down at about 12.5 m/s, sinking 1.4 m/s; tucked in you drop like a stone to 30 m/s and more; flapping
// hard you climb 1 to 2 m/s, slowly, as a big bird does. Air rising off the sunny slopes and the ridges carries you up.
//
// What it never does is turn or tip your view: you turn by turning yourself, the way you face, and leaning your arms
// makes it a tighter turn. Near the ground or a cliff you pull up and slow by yourself, as a bird would, rather than hit it.

const G = 9.81;
const MASS = 80;
const W = MASS * G;
/** Eyes above the feet, standing. */
export const EYE = 1.65;
/** Lowest the eyes go above the ground in flight: lying on the air, a little above the grass. */
const SKIM = 1.1;
/** Clearance looked for ahead (m) when nothing is in the way. */
const CLEAR = 6;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Speed at which the wings carry your weight (m/s), and lift to drag, for wings `spread` (0 tucked to 1 out) and
 * `pitch` (-1 nose down to 1 nose up).
 */
export function wingTrim(spread, pitch, easy = false) {
  const up = Math.max(0, pitch), down = Math.max(0, -pitch);
  const open = Math.pow(clamp(spread, 0, 1), 0.8);
  const vOpen = 12.5 - 4.0 * up + 9 * down;
  const trim = lerp(34, vOpen, open);
  const ldOpen = 9 - 3.8 * up * up - 2.2 * down;
  const ld = lerp(3, easy ? ldOpen * 2.4 : ldOpen, open);
  return { trim, ld };
}

/**
 * groundAt(x, z): ground height there. air(x, y, z, t, out): the air's own movement there (wind and rising air), into out.
 */
export function createFlight({ groundAt, air }) {
  const s = {
    phase: 'standing',            // standing | flying
    pos: { x: 0, y: 0, z: 0 },    // the eyes
    vel: { x: 0, y: 0, z: 0 },
    heading: 0,                   // where you go, radians from north (east positive)
    face: 0,                      // where your body faces
    bank: 0,                      // how far you lean into a turn (radians), as flown
    pathRate: 0,                  // how fast the path's angle is changing (rad/s): damps the swoops
    airspeed: 0,
    climb: 0,
    lift: 1,                      // lift over weight
    pull: 0,                      // how hard the ground or a cliff is making you pull up, 0..1
    stall: 0,
    t: 0,
    landedAt: -1,
    took: -1,                     // when you last left the ground
    easy: false,
  };
  const wind = { x: 0, y: 0, z: 0 };
  const ground = (x, z) => groundAt(x, z);

  function stand(x, z, heading, y = null) {
    s.phase = 'standing';
    s.pos.x = x; s.pos.z = z;
    s.pos.y = (y ?? ground(x, z)) + EYE;
    s.vel.x = s.vel.y = s.vel.z = 0;
    s.heading = s.face = heading;
    s.bank = s.pathRate = s.pull = s.stall = 0;
    s.landedAt = s.t;
  }

  /** Off the ground: a push forward and up, as a jump off a ledge or a leap into the first beat. */
  function launch(speed = 9, up = 1.2) {
    if (s.phase === 'flying') return;
    s.phase = 'flying';
    s.took = s.t;
    s.heading = s.face;
    s.vel.x = Math.sin(s.heading) * speed;
    s.vel.z = Math.cos(s.heading) * speed;
    s.vel.y = up;
    // The in-air start can stay paused on the menu before the first physics step.
    s.airspeed = Math.hypot(speed, up);
    s.pos.y += 0.3;
  }

  /**
   * One step. input: spread 0..1, pitch -1..1, bank -1..1 (arms leaned; right down positive), flap 0..1.5 (how hard
   * a downstroke is going now), face (radians, where your body faces; null to keep), turn (-1..1, for flat screens:
   * turn this way without having to face it).
   */
  function step(dt, input) {
    s.t += dt;
    if (input.face != null) s.face = input.face;
    if (input.turn) s.face += input.turn * dt * 0.9;
    air(s.pos.x, s.pos.y, s.pos.z, s.t, wind);
    const g = ground(s.pos.x, s.pos.z);

    if (s.phase === 'standing') {
      s.pos.y += (g + EYE - s.pos.y) * Math.min(1, dt * 6);
      s.heading = s.face;
      // Strong beats with the wings out lift you off; leaning hard forward off a drop does too (main.js calls launch).
      if (input.flap > 0.55 && input.spread > 0.5) launch(4.5, 2.6);
      return;
    }

    // --- In the air ---
    const rx = s.vel.x - wind.x, ry = s.vel.y - wind.y, rz = s.vel.z - wind.z;
    const V = Math.max(0.5, Math.hypot(rx, ry, rz));
    const { trim, ld } = wingTrim(input.spread, input.pitch, s.easy);
    // The path's heading follows where you face; leaning your arms tightens the turn, as banking does.
    const off = wrap(s.face - Math.atan2(s.vel.x, s.vel.z));
    const horizontal = Math.hypot(s.vel.x, s.vel.z);
    const wantBank = clamp(off * 0.9 + input.bank * 0.95, -0.95, 0.95) * clamp(input.spread * 1.4, 0.35, 1);
    s.bank += (wantBank - s.bank) * Math.min(1, dt * 2.2);
    // Lift: a bird holds the path its wings are set for, as its tail and wings trim it. That path is the glide (down
    // 1 in ld), tipped up when you're going faster than the wings' trim speed (the swoop back up after a dive, which
    // bleeds the speed off) and down when slower. The lift to hold it is never more than the wings can give at this
    // speed (the stall), or than they give folded. A turn needs more lift; a bird gives it, so you don't sink in a turn
    // as a stone would. Held paths, not free swinging: a lurch up or down in the view, felt by nothing else, is what
    // makes people sick.
    const k = V / trim;
    s.stall = clamp((0.62 - k) / 0.2, 0, 1);
    const open = clamp(input.spread, 0, 1);
    const path = Math.atan2(ry, Math.hypot(rx, rz));
    const aim = -Math.atan(1 / ld) + 0.34 * clamp((V - trim) / trim, -0.6, 1.1) - (1 - open) * 0.5;
    let lift = W * Math.cos(path) / Math.pow(Math.cos(s.bank), 0.85) + MASS * V * (0.9 * (aim - path) - 0.5 * s.pathRate);
    const most = W * Math.min(2.2, k * k * 2.2) * (1 - 0.65 * s.stall) * lerp(0.25, 1, open);
    lift = clamp(lift, 0.05 * W, most);
    const drag = Math.abs(lift) / ld + 0.0045 * V * V * (1 - input.spread) + 0.012 * V * V * s.stall;

    // Directions: along the air flow, and up from it, leaned by the bank.
    const fx = rx / V, fy = ry / V, fz = rz / V;
    // Up from the path: perpendicular to it, in the vertical plane, then turned about it by the bank.
    let ux = -fx * fy, uy = 1 - fy * fy, uz = -fz * fy;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    // Right of the path, level.
    const hl = Math.hypot(fx, fz) || 1;
    const sx = fz / hl, sz = -fx / hl;
    const cb = Math.cos(s.bank), sb = Math.sin(s.bank);
    const lx = ux * cb + sx * sb, ly = uy * cb, lz = uz * cb + sz * sb;

    let ax = (lift * lx - drag * fx) / MASS;
    let ay = (lift * ly - drag * fy) / MASS - G;
    let az = (lift * lz - drag * fz) / MASS;

    // A beat of the wings: forward and up, most of it up when you're slow (taking off), most forward when fast.
    if (input.flap > 0 && input.spread > 0.3) {
      const power = input.flap * clamp(input.spread * 1.25, 0, 1) * (s.easy ? 1.35 : 1);
      const slow = clamp(1 - V / 11, 0, 1);
      const hx = horizontal > 0.5 ? s.vel.x / horizontal : Math.sin(s.face), hz = horizontal > 0.5 ? s.vel.z / horizontal : Math.cos(s.face);
      const forward = 5.4 * power * (1 - 0.4 * slow), upward = power * (2.6 + 10.5 * slow);
      ax += hx * forward; az += hz * forward; ay += upward;
    }

    // --- The ground and the cliffs: look ahead along the path, and pull up (and slow) for what's coming. ---
    s.pull = 0;
    const speed = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
    for (const t of [0.4, 0.9, 1.5, 2.3, 3.2]) {
      const x = s.pos.x + s.vel.x * t, z = s.pos.z + s.vel.z * t, y = s.pos.y + s.vel.y * t;
      const need = ground(x, z) + CLEAR * Math.min(1, t / 1.5) + SKIM;
      if (y < need) {
        const short = need - y;
        s.pull = Math.max(s.pull, clamp(short / (6 + 4 * t), 0, 1));
        // Up enough to clear it by then; never more than about two-thirds of a g on top of what the wings do.
        const want = (2 * short) / (t * t);
        ay += Math.min(want, 6.5) * (1 - 0.4 * clamp(t / 3.2, 0, 1));
        // A wall ahead rather than a slope: slow down as well.
        const rise = (ground(x, z) - g) / Math.max(4, horizontal * t);
        if (rise > 0.9) {
          const brake = Math.min(4, (rise - 0.9) * 3) * clamp(horizontal / 6, 0, 1);
          ax -= (s.vel.x / Math.max(speed, 0.1)) * brake;
          az -= (s.vel.z / Math.max(speed, 0.1)) * brake;
        }
      }
    }

    // Integrate, then the path's angle for the damping.
    const pathBefore = Math.atan2(s.vel.y - wind.y, Math.hypot(s.vel.x - wind.x, s.vel.z - wind.z));
    s.vel.x += ax * dt; s.vel.y += ay * dt; s.vel.z += az * dt;
    const pathAfter = Math.atan2(s.vel.y - wind.y, Math.hypot(s.vel.x - wind.x, s.vel.z - wind.z));
    s.pathRate += ((pathAfter - pathBefore) / dt - s.pathRate) * Math.min(1, dt * 8);
    // Not faster than a stooping falcon's 50 m/s, if only for comfort.
    const v2 = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
    if (v2 > 50) { s.vel.x *= 50 / v2; s.vel.y *= 50 / v2; s.vel.z *= 50 / v2; }
    s.pos.x += s.vel.x * dt; s.pos.y += s.vel.y * dt; s.pos.z += s.vel.z * dt;

    // Never into the ground: met it, you are put on it, moving along it.
    const below = ground(s.pos.x, s.pos.z) + SKIM;
    if (s.pos.y < below) {
      s.pos.y = below;
      if (s.vel.y < 0) s.vel.y = 0;
      // Slow on the grass or the rock.
      const f = Math.max(0, 1 - dt * 1.8);
      s.vel.x *= f; s.vel.z *= f;
    }
    const hv = Math.hypot(s.vel.x, s.vel.z);
    if (hv > 0.5) s.heading = Math.atan2(s.vel.x, s.vel.z);
    s.airspeed = Math.hypot(s.vel.x - wind.x, s.vel.y - wind.y, s.vel.z - wind.z);
    s.climb = s.vel.y;
    s.lift = lift / W;

    // Down on your feet: low, slow, and not long after taking off.
    const h = s.pos.y - ground(s.pos.x, s.pos.z);
    if (h < SKIM + 1.2 && hv < 5.5 && s.vel.y < 1.5 && s.t - s.took > 1.2) {
      s.phase = 'standing';
      s.landedAt = s.t;
      s.vel.x = s.vel.y = s.vel.z = 0;
      s.bank = 0;
    }
  }

  return { state: s, step, stand, launch, wind, aboveGround: () => s.pos.y - ground(s.pos.x, s.pos.z) };
}

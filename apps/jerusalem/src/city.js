// The city round the Temple in AD 33: its walls, Herod's palace and towers, the houses of the Upper and Lower City,
// the Pool of Siloam and the Pilgrimage Road up from it, the Pool of Bethesda, and the tombs across the Kidron.
// Measured monuments are drawn as measured; the houses are plain blocks of local stone where no plan survives
// (most of them), sized like the excavated ones (spec.md).
import { C, LEVEL, PLACES, PLATFORM, FIRST_WALL_NORTH, FIRST_WALL_SOUTH, SECOND_WALL, PILGRIM_ROAD, ll } from './site.js';
import { prism, thickWall, flight, rect, columns, ccw, inset, pit, inside } from './shapes.js';
import { seeded } from './builder.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const segDist = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2))); return len(sub(p, add(a, ab, t))); };
const lineDist = (p, pts) => { let d = Infinity; for (let k = 0; k + 1 < pts.length; k++) d = Math.min(d, segDist(p, pts[k], pts[k + 1])); return d; };

export function buildCity(b, scene, mats, grid, ground, { shadows, keepOut = [] }) {
  const lights = [];          // window glows at night: [x, y, z]
  const out = { lights };

  // ---------------------------------------------------------------- the walls
  // The First Wall, about 5 m thick (Kishle, IAA 2025) and over 10 m high, 60 towers (War 5.144-145); the Second
  // Wall's course is not known (two courses are argued; the short one is drawn, est.), 14 towers (War 5.146).
  const gates = [ll(31.77619, 35.23101), ll(31.77010, 35.22860), ll(31.76970, 35.23509)];   // Gennath, Essenes, Siloam
  const wallLines = [];
  const raise = (pts, t, h, every, side) => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], c = pts[k + 1], L = len(sub(c, a)), d = unit(sub(c, a)), n = [-d[1] * side, d[0] * side];
      const n2 = Math.max(1, Math.round(L / 6));
      for (let s = 0; s < n2; s++) {
        const p = lerp(a, c, s / n2), q = lerp(a, c, (s + 1) / n2), m = lerp(p, q, 0.5);
        if (gates.some((g) => len(sub(g, m)) < 5)) continue;
        if (keepOut.some((f) => f(m[0], m[1]))) continue;
        thickWall(b, 'ashlar', [p, q], t, (x, z) => ground(x, z) - 2, (x, z) => ground(x, z) + h, { tile: 12.84, seg: 0 });
      }
      const nt = Math.floor(L / every);
      for (let s = 1; s <= nt; s++) {
        const m = lerp(a, c, s / (nt + 1));
        if (gates.some((g) => len(sub(g, m)) < 12)) continue;
        if (keepOut.some((f) => f(m[0], m[1]))) continue;
        const tc = add(m, n, t / 2 + 2);
        const g = ground(tc[0], tc[1]);
        prism(b, 'ashlar', rect(tc[0], tc[1], 10, 9, Math.atan2(-d[1], d[0])), g - 2, g + h + 4, { tile: 12.84, topKey: 'roof' });
        grid.block([rect(tc[0], tc[1], 10, 9, Math.atan2(-d[1], d[0]))]);
      }
      grid.band([a, c], t, NaN);
      wallLines.push([a, c]);
    }
    for (const g of gates) grid.paint([rect(g[0], g[1], 12, 6, 0)], (x, z) => ground(x, z), 1);
  };
  const N1 = FIRST_WALL_NORTH.map(([x, z]) => [x, z]), S1 = FIRST_WALL_SOUTH.map(([x, z]) => [x, z]);
  raise(N1, 5, 10, 42, 1);
  raise(S1, 5, 10, 42, -1);
  raise(SECOND_WALL, 4, 9, 34, 1);
  out.wallLines = wallLines;

  // ---------------------------------------------------------------- Herod's palace and its three towers
  // The towers (War 5.161-175): Hippicus 25 cubits square, solid to 30, 80 high; Phasael 40 square, solid to 40,
  // 90 high (its base survives as "David's Tower", 22.5 x 19.7 m on OSM); Mariamne 20 square, 50 high.
  const towers = [[PLACES.hippicus, 25, 30, 80], [PLACES.phasael, 40, 40, 90], [ll(31.77630, 35.22900), 20, 20, 50]];
  for (const [[x, z], side, solid, high] of towers) {
    const g = ground(x, z), s = side * C;
    prism(b, 'ashlar', rect(x, z, s, s, 0.05), g - 3, g + solid * C, { tile: 12.84, topKey: 'paving' });
    prism(b, 'ashlar', rect(x, z, s - 1.2, s - 1.2, 0.05), g + solid * C, g + (high - 5) * C, { tile: 12.84, topKey: 'roof' });
    for (let k = 0; k < 4; k++) {      // turrets (2 cubits) and battlements (3) on the corners, est. 3 m square
      const a = 0.05 + (k * Math.PI) / 2, r = (s - 1.2) / 2 - 1.5, cx = x + Math.cos(a) * r - Math.sin(a) * r, cz = z - Math.sin(a) * r - Math.cos(a) * r;
      prism(b, 'ashlar', rect(cx, cz, 3, 3, 0.05), g + (high - 5) * C, g + high * C, { tile: 12.84, topKey: 'roof' });
    }
    // Windows of the upper storeys (est.): dark slits on each face.
    for (let k = 0; k < 4; k++) for (let w = -1; w <= 1; w++) {
      const a = 0.05 + (k * Math.PI) / 2, dx = Math.sin(a), dz = Math.cos(a), o = (s - 1.2) / 2 + 0.03;
      b.box('dark', x + dx * o + dz * w * s * 0.25, g + (solid + 8) * C, z + dz * o - dx * w * s * 0.25, 1.2, 2.4, 0.04, a, { top: false });
    }
    grid.block([rect(x, z, s + 1, s + 1, 0.05)]);
    lights.push([x, g + (solid + 8) * C, z]);
  }
  // The palace: a podium about 330 x 130 m along the city's west wall (Kishle, Armenian Garden excavations), with
  // two great halls and gardens between (War 5.176-182). Layout est.
  const palace = { a: ll(31.77600, 35.22800), dir: unit(sub(ll(31.77300, 35.22800), ll(31.77600, 35.22800))) };
  {
    const d = palace.dir, n = [-d[1], d[0]];   // n points east
    const at = (t, r) => add(add(palace.a, d, t), n, r);
    const top = 771.5;
    const pod = ccw([at(0, 0), at(320, 0), at(320, 125), at(0, 125)]);
    prism(b, 'ashlar', pod, (x, z) => ground(x, z) - 2, top, { tile: 12.84, topKey: 'paving', seg: 12 });
    grid.paint([pod], top, 6);
    palace.ring = pod;
    const yaw = Math.atan2(-d[1], d[0]);
    // The palace wall, 30 cubits high, round the top (War 5.177).
    const rim = inset(pod, 1.5);
    for (let k = 0; k < 4; k++) thickWall(b, 'ashlar', [rim[k], rim[(k + 1) % 4]], 2.5, top, top + 30 * C, { tile: 12.84, seg: 0 });
    for (const [t0, t1] of [[20, 110], [210, 300]]) {      // the two halls (the Caesareum and the Agrippeum)
      const hall = ccw([at(t0, 15), at(t1, 15), at(t1, 105), at(t0, 105)]);
      prism(b, 'plaster', hall, top, top + 14, { tile: 4, topKey: 'roof' });
      grid.block([hall]);
      const c = lerp(at(t0, 60), at(t1, 60), 0.5);
      for (let w = 0; w < 8; w++) lights.push([...at(t0 + 8 + w * 11, 104).flatMap((v, i) => (i === 0 ? [v, top + 6] : [v]))]);
      void c;
    }
    // The garden between, with porticoes and pools (est.).
    const gpool = ccw([at(140, 45), at(180, 45), at(180, 75), at(140, 75)]);
    pit(b, 'plaster', gpool, top + 0.01, top - 1.2, { tile: 4 });
    b.floor('water', [gpool], top - 0.3);
    grid.block([gpool]);
    out.palaceGarden = { at, top, yaw };
    for (const r of rim) void r;
    grid.block([...[0, 1, 2, 3].map((k) => { const p = rim[k], q = rim[(k + 1) % 4], dd = unit(sub(q, p)), nn = [-dd[1] * 1.3, dd[0] * 1.3]; return [add(p, nn, -1), add(q, nn, -1), add(q, nn, 1), add(p, nn, 1)]; })]);
  }

  // ---------------------------------------------------------------- the Pool of Siloam (Reich and Shukron, 2004+)
  // Three flights of five steps with landings between, round a trapezoid about 60 m across (outline est. +-15 m),
  // the floor at about 630.5; the Pilgrimage Road starts at its north-west corner.
  const siloam = ccw([PLACES.siloamNW, PLACES.siloamNE, PLACES.siloamSE, PLACES.siloamSW]);
  {
    const rim = 634.0, rise = 3.5 / 15;
    let o = 0;
    for (let k = 0; k < 15; k++) {
      const ring = inset(siloam, o), y = rim - k * rise;
      // Each step: its riser down from its tread, and the tread itself, a band round the next step in.
      // Limestone ashlar, each course its own shade, worn pale on the treads (photographs of the excavated steps).
      const sh = 0.86 + ((k * 37) % 10) / 70, col = [sh * 1.02, sh, sh * 0.9, 1];
      o += k % 5 === 4 ? 1.6 : 0.42;
      // The riser down from this tread to the next, facing into the pool.
      if (k < 14) { const r = [...ccw(inset(siloam, o))].reverse(); for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length]; b.wall('ashlar', ax, az, bx, bz, y - rise, y - rise, y, y, { tile: 3, cb: col }); } }
      b.floor('paving', k < 14 ? [ccw(ring), [...ccw(inset(siloam, o))].reverse()] : [ccw(ring)], y, { tile: 3, col: [sh * 0.8, sh * 0.76, sh * 0.66, 1] });
    }
    // The water est. 0.1 m over the third flight's first step, the landing above it dry (its edge where people wash).
    b.floor('water', [inset(siloam, 4.0)], 631.78);
    // Where the land round the pool is higher than its rim, a retaining wall holds it back.
    { const r = [...ccw(inset(siloam, -0.6))].reverse();
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
        for (let k = 0; k < n; k++) {
          const x0 = ax + ((bx - ax) * k) / n, z0 = az + ((bz - az) * k) / n, x1 = ax + ((bx - ax) * (k + 1)) / n, z1 = az + ((bz - az) * (k + 1)) / n;
          const t0 = Math.max(rim, ground(x0, z0) + 0.3), t1 = Math.max(rim, ground(x1, z1) + 0.3);
          if (t0 > rim + 0.05 || t1 > rim + 0.05) b.wall('rubble', x0, z0, x1, z1, rim - 0.05, rim - 0.05, t0, t1, { tile: 3 });
        }
      } }
    prism(b, 'paving', siloam, (x, z) => ground(x, z) - 2, rim, { tile: 8, top: false, seg: 8 });
    grid.paint([siloam], (x, z) => {
      let o = 0, best = rim;
      for (let k = 0; k < 15; k++) { if (!inside(x, z, inset(siloam, o))) break; best = rim - k * rise; o += k % 5 === 4 ? 1.6 : 0.42; }
      return best;
    }, 7);
    grid.block([inset(siloam, 5.5)]);
    out.siloam = siloam;
  }

  // ---------------------------------------------------------------- the Pilgrimage Road (excavated; opened 2026)
  // About 600 m from the pool up to the Temple's SW corner, 8 m wide, paved with big slabs over a drain, in stretches
  // of steps and landings; coins under it run to AD 30/31 (Szanton et al. 2019): new in AD 33.
  const road = [...PILGRIM_ROAD];
  {
    const S = [0];
    for (let k = 1; k < road.length; k++) S.push(S[k - 1] + len(sub(road[k], road[k - 1])));
    const total = S[S.length - 1], y0 = 634.0, y1 = LEVEL.streetSW - 0.4;
    // Heights follow the ground (smoothed and made to climb all the way), between the two ends.
    const raw = []; for (let s = 0; s <= total; s += 4) { const k = S.findIndex((v) => v >= s) || 1, t = (s - S[k - 1]) / (S[k] - S[k - 1]), p = lerp(road[k - 1], road[k], t); raw.push(ground(p[0], p[1])); }
    // The street lies on the ground (the terrain is brought to its excavated levels), smoothed, always climbing.
    let hs = raw.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 3); j <= Math.min(raw.length - 1, i + 3); j++) { s += raw[j]; n++; } return s / n; });
    hs[0] = y0;
    for (let i = 1; i < hs.length; i++) hs[i] = Math.max(hs[i], hs[i - 1] + 0.02);
    const k1 = hs.length - 1, over = hs[k1] - y1;
    if (over > 0) hs = hs.map((v, i) => v - (over * i) / k1);
    const heightAt = (s) => { const f = Math.max(0, Math.min(hs.length - 1.001, s / 4)), i = Math.floor(f); return hs[i] + (hs[i + 1] - hs[i]) * (f - i); };
    // Steps: a riser wherever the rise since the last tread reaches 0.17 m (treads come out 1 to 3 m, as excavated).
    let last = y0, from = 0;
    const W = 8, treads = [];
    for (let s = 0.5; s <= total; s += 0.25) {
      const y = heightAt(s);
      if (y - last >= 0.17 || s >= total - 0.25) { treads.push([from, s, last]); from = s; last = y; }
    }
    for (const tr0 of treads) {
      const [s0, s1, y] = tr0, k = Math.max(1, S.findIndex((v) => v >= (s0 + s1) / 2));
      const a = road[k - 1], c = road[k], d = unit(sub(c, a)), p0 = add(a, d, Math.max(0, s0 - S[k - 1])), p1 = add(a, d, Math.min(S[k] - S[k - 1], s1 - S[k - 1]));
      const n = [-d[1] * W / 2, d[0] * W / 2];
      const ring = ccw([add(p0, n, -1), add(p1, n, -1), add(p1, n), add(p0, n)]);
      prism(b, 'paving', ring, (x, z) => Math.min(y - 0.25, ground(x, z) - 1), y, { tile: 4, col: [0.95, 0.92, 0.84, 1] });
      // Kerbs along both sides, and over the drain that runs under the street's middle, a cover slab with its slot
      // every few treads (Reich and Shukron's drain; Szanton et al. 2019).
      const yaw = Math.atan2(-d[1], d[0]), m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], L = len(sub(p1, p0));
      for (const sd of [-1, 1]) { const q = add(m, n, sd * 0.95); b.box('ashlar', q[0], y + 0.08, q[1], L, 0.2, 0.4, yaw, { tile: 3 }); }
      if (treads.indexOf(tr0) % 4 === 0) b.box('dark', m[0], y + 0.012, m[1], 0.5, 0.02, 0.18, yaw);
    }
    grid.band(road, W - 0.5, (x, z) => {
      let best = Infinity, sAt = 0;
      for (let k = 0; k + 1 < road.length; k++) { const a = road[k], c = road[k + 1], ab = sub(c, a), L = len(ab), t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / (L * L))); const d = len(sub([x, z], add(a, ab, t))); if (d < best) { best = d; sAt = S[k] + t * L; } }
      const tr = treads.find(([s0, s1]) => sAt >= s0 && sAt < s1);
      return tr ? tr[2] : heightAt(sAt);
    }, 3);
    // Shops along it (est.): low rooms with dark doors on either side.
    const rnd = seeded(77);
    for (let s = 30; s < total - 30; s += 9 + rnd() * 6) {
      const k = Math.max(1, S.findIndex((v) => v >= s)), a = road[k - 1], c = road[k], d = unit(sub(c, a)), p = add(a, d, s - S[k - 1]);
      for (const side of [-1, 1]) {
        const n = [-d[1] * side, d[0] * side], q = add(p, n, W / 2 + 3.2), y = heightAt(s);
        const r = rect(q[0], q[1], 7.2, 6, Math.atan2(-d[1], d[0]));
        prism(b, 'rubble', r, (x, z) => Math.min(y, ground(x, z)) - 1, y + 3.4 + rnd() * 0.6, { tile: 3, topKey: 'roof' });
        const door = add(p, n, W / 2 + 0.17);
        b.box('dark', door[0], y + 1.1, door[1], 1.6, 2.2, 0.04, Math.atan2(-d[1], d[0]), { top: false });
        grid.block([r]);
      }
    }
    out.road = { pts: road, heightAt, total, S };
  }

  // ---------------------------------------------------------------- the Pool of Bethesda (John 5:2)
  // Two pools, north 53 x 40 m and south 47 x 52 m, 13 m deep, a dam about 6 m wide between (Gibson, after Van der
  // Vliet); the five porches are not found: colonnades on the four sides and across the dam (est.).
  {
    const [bx, bz] = PLACES.bethesda, top = 735.0, yaw = 0.0;
    const north = rect(bx, bz + 3 + 20, 53, 40, yaw), south = rect(bx + 3, bz - 3 - 26, 47, 52, yaw);
    out.bethesdaPools = [north, south];
    for (const p of [north, south]) { pit(b, 'ashlar', p, top, top - 13, { tile: 12.84 }); b.floor('water', [inset(p, 0.01)], top - 5); grid.block([p]); }
    const all = rect(bx + 1, bz - 3, 60, 112, yaw);
    b.floor('paving', [all, [...north].reverse(), [...south].reverse()], top, { tile: 8 });
    grid.paint([all], top, 7);
    for (const p of [north, south]) grid.block([p]);
    const spots = [];
    const ring = inset(all, 2.5);
    for (let k = 0; k < 4; k++) { const a = ring[k], c = ring[(k + 1) % 4], L = len(sub(c, a)); for (let s = 1.5; s < L; s += 3.6) { const p = add(a, unit(sub(c, a)), s); spots.push([p[0], top, p[1]]); } }
    for (let s = -27; s <= 27; s += 3.6) { spots.push([bx + 1 + s, top, bz - 3 - 1.5], [bx + 1 + s, top, bz - 3 + 1.5]); }
    columns(scene, 'bethesda-cols', spots, { d: 0.6, h: 5.4, material: mats.marble, capital: 'ionic', shadows });
    const roofRing = (r) => { for (let k = 0; k < 4; k++) { const a = r[k], c = r[(k + 1) % 4], m = lerp(a, c, 0.5), dd = unit(sub(c, a)); prism(b, 'roof', rect(m[0] - dd[1] * 2, m[1] + dd[0] * 2, len(sub(c, a)) + 4, 5, Math.atan2(-dd[1], dd[0])), top + 5.4, top + 5.9, { tile: 4 }); } };
    roofRing(ring);
    prism(b, 'roof', rect(bx + 1, bz - 3, 56, 4.6, 0), top + 5.4, top + 5.9, { tile: 4 });
    out.bethesda = all;
  }

  // ---------------------------------------------------------------- tombs across the Kidron (Hachlili 2005; Avigad 1954)
  {
    const [ax, az] = PLACES.absalom, g = ground(ax, az);
    prism(b, 'rock', rect(ax, az, 6.8, 6.8, 0.15), g - 1, g + 6.4, { tile: 3, topKey: 'rock' });
    prism(b, 'rock', rect(ax, az, 6.0, 6.0, 0.15), g + 6.4, g + 8.4, { tile: 3 });
    b.cylinder('rock', ax, g + 8.4, az, 2.6, 2.6, 2.4, { seg: 24, top: true, tile: 3 });
    b.cylinder('rock', ax, g + 10.8, az, 2.6, 0.25, 8.4, { seg: 24, top: true, tile: 3 });
    grid.block([rect(ax, az, 7.6, 7.6, 0.15)]);
    const [zx, zz] = PLACES.zechariah, gz = ground(zx, zz);
    prism(b, 'rock', rect(zx, zz, 5.2, 5.2, 0.15), gz - 1, gz + 5.0, { tile: 3 });
    b.raw('rock', [[zx - 2.7, gz + 5, zz - 2.7], [zx + 2.7, gz + 5, zz - 2.7], [zx + 2.7, gz + 5, zz + 2.7], [zx - 2.7, gz + 5, zz + 2.7], [zx, gz + 9.2, zz]], [0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]);
    grid.block([rect(zx, zz, 6, 6, 0.15)]);
    // Bnei Hezir: a Doric porch of two columns cut into the cliff, 6 m above its foot.
    const [hx, hz] = PLACES.hezir, gh = ground(hx, hz);
    prism(b, 'rock', rect(hx + 6, hz, 10, 12, 0.15), gh - 2, gh + 13, { tile: 3 });
    b.box('dark', hx + 0.95, gh + 7.5, hz, 0.04, 3, 5.2, 0.15 + Math.PI / 2, { top: false });
    for (const s of [-1.2, 1.2]) b.cylinder('rock', hx + 0.6, gh + 6, hz + s, 0.27, 0.24, 3.0, { seg: 12 });
    grid.block([rect(hx + 6, hz, 10, 12, 0.15)]);
  }

  // ---------------------------------------------------------------- houses
  // Lower City: small courtyard houses of field stone, one or two storeys, flat roofs; the Upper City: mansions of
  // dressed stone, plastered, round a courtyard, two storeys (the Palatial Mansion about 600 m2; Avigad; Geva).
  const city = [...S1, ...[...N1].reverse()];
  const second = [ll(31.77619, 35.23101), ...SECOND_WALL, PLATFORM.nw, ll(31.77707, 35.23415)];
  const platform = inset(ccw([PLATFORM.sw, PLATFORM.se, PLATFORM.ne, PLATFORM.nw]), -18);
  const westStreet = [add(PLATFORM.sw, [0, -40]), ll(31.77707, 35.23415)];
  const tyropoeon = (x, z) => x > -150 + (z + 300) * 0.05;   // east of the Tyropoeon's line: the Lower City (est.)
  const rnd = seeded(5);
  const blocked = (x, z, r) => inside(x, z, platform) || inside(x, z, palace.ring) || lineDist([x, z], road) < 6 + r || lineDist([x, z], westStreet) < 10 + r
    || inside(x, z, inset(siloam, -10)) || wallLines.some(([a, c]) => segDist([x, z], a, c) < 7 + r) || towers.some(([[tx, tz]]) => Math.hypot(tx - x, tz - z) < 18)
    || keepOut.some((f) => f(x, z) || f(x - r, z - r) || f(x + r, z - r) || f(x - r, z + r) || f(x + r, z + r));
  // A doorway or window: a dark pane on the wall's face, both sides (it is drawn 3 cm proud of the wall).
  const pane = (x, y, z, w, h, _d, yaw) => {
    const c = Math.cos(yaw) * w / 2, s = Math.sin(yaw) * w / 2, P = [[x - c, y - h / 2, z + s], [x + c, y - h / 2, z - s], [x + c, y + h / 2, z - s], [x - c, y + h / 2, z + s]];
    b.quad('dark', P[0], P[1], P[2], P[3], [[0, 0], [1, 0], [1, 1], [0, 1]]); b.quad('dark', P[1], P[0], P[3], P[2], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  };
  // Doors, windows and stairs only where a stop sees them close (within 300 m of these places).
  // Doors, windows, parapets and yards near where the visitor stands (the stops in the city), and only the walls further off.
  const DETAIL = [[...PLACES.siloamNW, 220], [...PLACES.cenacle, 160], [...PLACES.golgotha, 160]];
  const detailAt = (x, z) => DETAIL.some(([px, pz, r]) => Math.hypot(px - x, pz - z) < r);
  let count = 0;
  const yawCity = -0.12;
  const cy = Math.cos(yawCity), sy = Math.sin(yawCity);
  for (let i = -70; i <= 70; i++) for (let j = -80; j <= 70; j++) {
    const gx = i * 13, gz = j * 13 - 300, x = gx * cy + gz * sy + (rnd() - 0.5) * 3, z = -gx * sy + gz * cy + (rnd() - 0.5) * 3;
    const inCity = inside(x, z, city), inSecond = inside(x, z, second);
    const bezetha = !inCity && !inSecond && z > 300 && z < 470 && x > -260 && x < 40;
    if (!inCity && !inSecond && !(bezetha && rnd() < 0.25)) continue;
    const lower = tyropoeon(x, z) || inSecond;
    if (!lower && (i + j) % 2) continue;           // mansions on a 26 m grid
    const w = lower ? 7.5 + rnd() * 3.5 : 16 + rnd() * 6, d = lower ? 7 + rnd() * 3.5 : 15 + rnd() * 5;
    if (blocked(x, z, Math.max(w, d) / 2)) continue;
    if (rnd() < (lower ? 0.1 : 0.12)) continue;      // yards, gardens, lanes
    const yaw = yawCity + (rnd() - 0.5) * 0.12, r = rect(x, z, w, d, yaw);
    const gs = r.map(([px, pz]) => ground(px, pz)), gmin = Math.min(...gs), gmax = Math.max(...gs);
    if (gmax - gmin > 6) continue;                  // too steep even for a house on its own terrace
    const storeys = lower ? (rnd() < 0.45 ? 2 : 1) : 2;
    const h = (lower ? 3.4 : 4.2) * storeys + (rnd() - 0.5) * 0.4;
    const key = lower ? 'rubble' : 'plaster';
    // Each house its own stone or lime-wash: fieldstone from grey to ochre, plaster from white to cream (est. from the
    // excavated houses of the Lower City and the Herodian Quarter).
    const tone = lower ? [[1.02, 0.98, 0.9], [0.92, 0.86, 0.76], [1.1, 1.0, 0.84], [0.86, 0.84, 0.8]][Math.floor(rnd() * 4)] : [[1.04, 1.02, 0.98], [1.04, 0.98, 0.88], [0.98, 0.95, 0.9]][Math.floor(rnd() * 3)];
    const col = [...tone, 1], near = detailAt(x, z);
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    // A door and small windows high in the wall, on one long face (est. which).
    // Close to the Pool of Siloam (where the stop looks up the slope at them) the doorway has its dressed jambs and
    // lintel and a wooden door, the windows their lintels and sills, and the roof beams' ends show under the parapet
    // (est. after the excavated houses of the City of David and Hirschfeld 1995).
    const fine = Math.hypot(x - PLACES.siloamNW[0], z - PLACES.siloamNW[1]) < 150;
    const dressed = [1.12, 1.07, 0.96, 1];
    const openings = (top, front, hw) => {
      if (!near) return;
      const f = rnd() < 0.5 ? 1 : -1, [dx, dz] = P(0, f * (front + 0.03)), g0 = Math.max(ground(dx, dz), gmin);
      if (fine) {
        const leaf = (count * 7) % 10 < 6;     // (not from rnd(), so the city beyond is laid out as before)
        if (leaf) b.box('wood', ...P(0, f * (front + 0.01)).flatMap((v, i) => (i ? [g0 + 0.95, v] : [v])), 0.92, 1.9, 0.06, yaw, { col: [0.5, 0.4, 0.3, 1] });
        else pane(dx, g0 + 0.95, dz, 0.9, 1.9, 0.05, yaw);
        for (const sgn of [-1, 1]) { const [jx, jz] = P(sgn * 0.57, f * (front + 0.04)); b.box('ashlar', jx, g0 + 1.02, jz, 0.24, 2.04, 0.12, yaw, { col: dressed }); }
        { const [lx, lz] = P(0, f * (front + 0.05)); b.box('ashlar', lx, g0 + 2.16, lz, 1.5, 0.3, 0.14, yaw, { col: dressed }); }
      } else pane(dx, g0 + 0.95, dz, 0.9, 1.9, 0.05, yaw);
      for (let k = 0; k < 2 + (top - gmin > 5 ? 1 : 0); k++) {
        const [wx, wz] = P((k - 1) * hw * 0.6 + 0.8, f * (front + 0.03)); pane(wx, top - 1.3, wz, 0.4, 0.55, 0.05, yaw);
        if (fine) { const [ox, oz] = P((k - 1) * hw * 0.6 + 0.8, f * (front + 0.05)); b.box('ashlar', ox, top - 0.95, oz, 0.72, 0.15, 0.12, yaw, { col: dressed }); b.box('ashlar', ox, top - 1.62, oz, 0.6, 0.08, 0.14, yaw, { col: dressed }); }
      }
      if (fine) for (const sgn of [-1, 1]) for (let bx = -hw + 0.5; bx < hw - 0.3; bx += 0.75) { const [ex, ez] = P(bx, sgn * (front + 0.1)); b.box('wood', ex, top - 0.22, ez, 0.16, 0.16, 0.22, yaw, { col: [0.36, 0.28, 0.2, 1] }); }
    };
    if (lower && near && rnd() < 0.6) {
      // A courtyard house: the rooms across the back, a walled yard in front with its door, and stone stairs up the
      // yard's side to the roof, where much of life went on (Hirschfeld 1995).
      const dr = d * 0.55, rr = rect(...P(0, d / 2 - dr / 2), w, dr, yaw);
      prism(b, key, rr, gmin - 1.5, gmax + h, { tile: 3, topKey: 'roof', col });
      const pr = inset(rr, 0.3);
      for (let k = 0; k < 4; k++) thickWall(b, key, [pr[k], pr[(k + 1) % 4]], 0.35, gmax + h, gmax + h + 0.8, { tile: 3, seg: 0 });
      const y0 = -d / 2 + 0.2, yd = d / 2 - dr, wl = [P(-w / 2 + 0.2, yd), P(-w / 2 + 0.2, y0), P(w / 2 - 0.2, y0), P(w / 2 - 0.2, yd)];
      thickWall(b, key, wl, 0.45, gmin - 0.5, gmax + 2.2, { tile: 3, seg: 0 });
      b.floor('soil', [rect(...P(0, (y0 + yd) / 2), w - 0.8, yd - y0 - 0.2, yaw)], gmax + 0.05, { tile: 3 });
      if (near) {
        for (let k = 0; k < 7; k++) { const [sx, sz] = P(w / 2 - 0.9, yd - 0.4 - k * 0.42), sh = (k + 1) * (h / 7); b.box(key, sx, gmax + sh / 2, sz, 0.9, sh, 0.42, yaw, { col }); }
        const [ox, oz] = P(-w / 4, y0 - 0.25); pane(ox, gmax + 0.95, oz, 0.9, 1.9, 0.05, yaw);
        for (let k = 0; k < 2; k++) { const [wx, wz] = P((k - 0.5) * w * 0.4, yd - 0.03); pane(wx, gmax + h - 1.4, wz, 0.4, 0.55, 0.05, yaw); }
      }
    } else if (lower || rnd() < 0.3) {
      prism(b, key, r, gmin - 1.5, gmax + h, { tile: 3, topKey: 'roof', col });
      // A parapet round the roof (Deut. 22:8), 0.8 m.
      const pr = inset(r, 0.3);
      if (near) for (let k = 0; k < 4; k++) thickWall(b, key, [pr[k], pr[(k + 1) % 4]], 0.35, gmax + h, gmax + h + 0.8, { tile: 3, seg: 0 });
      // Some with a room on the roof (the aliyah).
      if (rnd() < 0.3) prism(b, key, rect(...P(w * 0.2, d * 0.15), w * 0.4, d * 0.45, yaw), gmax + h, gmax + h + 2.6, { tile: 3, topKey: 'roof', col });
      openings(gmax + h, d / 2, w / 2);
    } else {
      // A mansion round its courtyard.
      const court = inset(r, Math.min(w, d) * 0.3);
      prism(b, key, r, gmin - 1.5, gmax + h, { tile: 3, top: false, col });
      openings(gmax + h, d / 2, w / 2);
      b.floor('roof', [r, [...court].reverse()], gmax + h, { tile: 3 });
      pit(b, 'plaster', court, gmax + h, gmax + 0.05, { tile: 3, floorKey: 'paving' });
    }
    grid.block([r]);
    // Lamplight in a window of the front wall, or in the doorway of a courtyard (not a light hung in the air).
    if (rnd() < 0.35) { const [lx, lz] = P((rnd() - 0.5) * w * 0.5, -d / 2 - 0.08); lights.push([lx, gmax + Math.min(h - 1.0, 1.2 + (storeys - 1) * 3.6), lz, 0.7]); }
    count++;
  }
  out.houses = count;
  out.ring = ccw(city);
  out.inside = (x, z) => inside(x, z, out.ring) || inside(x, z, second);
  out.blockedCity = blocked;
  return out;
}

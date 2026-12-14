// The house and stage of the Kärntnertortheater, built from plan.js, lit by its candles ahead of time: the light each
// corner gets from the chandelier, the footlights, the lamps in the wings and the desks' candles is worked out once
// here and kept in the vertices, so the headset draws the theatre without lights of its own.
import { Color3, Mesh, MeshBuilder, StandardMaterial, Vector3, VertexData, SpriteManager, Sprite } from '@babylonjs/core';
import { STAGE, stageY, PROSC, PIT, HOUSE, FRONT, TIERS, BOX, parterreY, SEATS, STANDING, COURT, CHANDELIER, RISERS } from './plan.js';
import * as paint from './paint.js';

const V = (x, y, z) => new Vector3(x, y, z);
const TAU = Math.PI * 2;

// ---------- the polyline of the box fronts, measured along its length
const LEN = [0];
for (let i = 1; i < FRONT.length; i++) LEN.push(LEN[i - 1] + Math.hypot(FRONT[i][0] - FRONT[i - 1][0], FRONT[i][1] - FRONT[i - 1][1]));
const TOTAL = LEN[LEN.length - 1];
/** Point on the box-front line at distance s from the proscenium, its outward normal (toward the side walls). */
export function frontAt(s) {
  s = Math.max(0, Math.min(TOTAL, s));
  let i = 1;
  while (i < LEN.length - 1 && LEN[i] < s) i++;
  const [a, b] = [FRONT[i - 1], FRONT[i]], t = (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1] || 1);
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  // going from the proscenium toward the back, outward is the right-hand side: (-dz, dx) rotated to point to +x
  return { x: a[0] + dx * t, z: a[1] + dz * t, nx: -dz / l, nz: dx / l };
}
/** Arc length along the front of the point nearest to (|x|, z), and the distance outward from the line (+ in a box). */
function frontDistance(x, z) {
  x = Math.abs(x);
  let best = { d2: Infinity, s: 0, out: 0 };
  for (let i = 1; i < FRONT.length; i++) {
    const [a, b] = [FRONT[i - 1], FRONT[i]];
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const px = a[0] + dx * t, pz = a[1] + dz * t, d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 < best.d2) {
      const l = Math.sqrt(l2), nx = -dz / l, nz = dx / l;
      best = { d2, s: LEN[i - 1] + t * Math.sqrt(l2), out: (x - px) * nx + (z - pz) * nz };
    }
  }
  return best;
}

// ---------- the lamps (all inferred for 1824: candles in the chandelier, oil lamps at the stage edge and in the wings,
// two candles on each of the orchestra's desks). Intensities are relative, set by eye against the engraving's even light.
function lamps(desks = []) {
  const L = [];
  const C = CHANDELIER;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    L.push({ p: V(C.x + Math.cos(a) * C.radius, C.y + 0.3, C.z + Math.sin(a) * C.radius), i: 26, house: true, down: true });
  }
  for (let k = 0; k < 15; k++) {   // footlights along the apron, shaded toward the stage
    const x = -6.3 + k * 0.9, z = -apronZ(x) + 0.15;
    L.push({ p: V(x, STAGE.floor + 0.12, z), i: 0.9, dir: V(0, 0.55, 1).normalize() });
  }
  for (const side of [-1, 1]) for (const z of [1.5, 4.5, 8]) for (const y of [3, 7]) {
    L.push({ p: V(side * 7.4, stageY(z) + y, z), i: 1.8, dir: V(-side, -0.25, 0.2).normalize() });
  }
  // the players' desks, two candles each, as one lamp a little in front of the board: their pools on the floor
  for (const d of desks) if (!d.conductor) {
    const h = d.tall ? 1.2 : 0.88;
    L.push({ p: V(d.x + Math.sin(d.yaw) * 0.1, d.y + h + 0.05, d.z + Math.cos(d.yaw) * 0.1), i: 0.3, desk: true });
  }
  if (!desks.length) for (const [x, z] of [[-4, 2.5], [0, 2.5], [4, 2.5], [-4.5, 5], [0, 5], [4.5, 5], [-3, 7.2], [3, 7.2]]) L.push({ p: V(x, stageY(z) + 1.45, z), i: 0.9 });
  // oil lamps on the back wall under tier 1, over the standing parterre [inf: the engraving does not reach so far
  // back; a house had to light its exits and the standing room under the boxes]
  for (const x of [-8.2, -5, -1.6, 1.6, 5, 8.2]) L.push({ p: V(x, 2.75, HOUSE.back + 0.16), i: 0.55, sconce: true });
  for (const side of [-1, 1]) for (const z of [-14, -17.5]) L.push({ p: V(side * (HOUSE.innerHalf - 0.16), 2.75, z), i: 0.55, sconce: true });
  return L;
}
/** z of the curved stage edge (the apron) at x, as a positive depth in front of the curtain line. */
export function apronZ(x) {
  const t = Math.min(1, Math.abs(x) / PROSC.halfFace);
  return STAGE.apronSide + (STAGE.apron - STAGE.apronSide) * (1 - t * t);
}

/** The opening at the box fronts (between a parapet top and the slab above) that a point at height y looks out of. */
function openingFor(y, groundBoxes) {
  const levels = groundBoxes ? TIERS : TIERS.slice(1);
  let lo = groundBoxes ? -9 : -9, hi = groundBoxes ? TIERS[0].floor - 0.35 : TIERS[1].floor - 0.35;
  if (y <= hi + 0.05) return [lo, hi];
  for (let k = 0; k < levels.length; k++) {
    const t = levels[k].top, next = levels[k + 1] ? levels[k + 1].floor - 0.35 : HOUSE.cornice;
    if (y >= levels[k].floor - 0.4 && y <= next + 0.05) return [t, next];
  }
  return [HOUSE.cornice, HOUSE.ceiling];
}
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const isGround = (z) => z < BOX.groundFrom + 0.2 && z > BOX.groundTo - 0.2;

/** How much of lamp `l` reaches point p (0..1): through a box's opening, or through the proscenium. */
function visibility(p, fp, l) {
  let v = 1;
  const pIn = p.z < -PROSC.thick + 0.05, lIn = l.p.z < -PROSC.thick + 0.05;
  if (pIn !== lIn) {
    // through the proscenium opening: cross the plane in the middle of its wall
    const zc = -PROSC.thick / 2, f = (zc - p.z) / (l.p.z - p.z);
    const xc = p.x + (l.p.x - p.x) * f, yc = p.y + (l.p.y - p.y) * f;
    v *= smooth(0.2, -0.2, Math.abs(xc) - PROSC.half) * smooth(0.3, -0.3, yc - PROSC.top);
  }
  if (pIn) {
    if (fp.out > 0.04) {
      const dl = Math.max(0.1, -l.front.out), f = fp.out / (fp.out + dl);
      const yc = p.y + (l.p.y - p.y) * f;
      const [lo, hi] = openingFor(p.y, isGround(p.z));
      v *= smooth(lo - 0.06, lo + 0.06, yc) * smooth(hi + 0.06, hi - 0.06, yc);
    }
  }
  return v;
}
function ambientAt(p, f) {
  if (p.z > 0) return 0.75;
  if (f.out > 0.04) return 0.32 - Math.min(0.2, f.out * 0.1);
  return 1;
}

// ---------- a geometry collector per material
class Geo {
  constructor(name) { this.name = name; this.pos = []; this.nor = []; this.uv = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, u, v) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); return this.count - 1; }
  /** A flat patch: corner a, edges eu and ev, normal n; uv in metres over (su, sv); cut into cells of about `cell` m. */
  quad(a, eu, ev, n, { su = 1, sv = 1, u0 = 0, v0 = 0, cell = 1.2, flipV = false } = {}) {
    const nu = Math.max(1, Math.ceil(eu.length() / cell)), nv = Math.max(1, Math.ceil(ev.length() / cell));
    const base = this.count, lu = eu.length(), lv = ev.length();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv;
      this.vert(a.add(eu.scale(s)).add(ev.scale(t)), n, u0 + (s * lu) / su, flipV ? v0 + ((1 - t) * lv) / sv : v0 + (t * lv) / sv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = base + j * (nu + 1) + i;
      this.idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
    }
  }
  /** A band standing on the polyline pts ([x, z] each), from y0 to y1 (numbers or functions of x, z); normals are the
   *  polyline's own, averaged at the joins, pointing to `side` (+1 outward from the axis, -1 inward). */
  band(pts, y0, y1, side, { su = 1, sv = 1, u0 = 0, cell = 1, vTop = false } = {}) {
    const f0 = typeof y0 === 'function' ? y0 : () => y0, f1 = typeof y1 === 'function' ? y1 : () => y1;
    const N = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return V((-dz / l) * side, 0, (dx / l) * side);
    });
    let u = u0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], seg = Math.hypot(bx - ax, bz - az);
      const ya0 = f0(ax, az), ya1 = f1(ax, az), yb0 = f0(bx, bz), yb1 = f1(bx, bz);
      const nv = Math.max(1, Math.ceil(Math.max(ya1 - ya0, yb1 - yb0) / cell));
      const base = this.count;
      for (let j = 0; j <= nv; j++) {
        const t = j / nv;
        const ya = ya0 + (ya1 - ya0) * t, yb = yb0 + (yb1 - yb0) * t;
        const va = vTop ? (ya1 - ya) / sv : (ya - ya0) / sv, vb = vTop ? (yb1 - yb) / sv : (yb - yb0) / sv;
        this.vert(V(ax, ya, az), N[i], u / su, va);
        this.vert(V(bx, yb, bz), N[i + 1], (u + seg) / su, vb);
      }
      for (let j = 0; j < nv; j++) { const k = base + j * 2; this.idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      u += seg;
    }
    return u;
  }
  /** A horizontal strip between two polylines of equal length, at heights y (number or function), normal up or down. */
  ribbon(a, b, y, up = 1, { s = 1 } = {}) {
    const f = typeof y === 'function' ? y : () => y;
    const base = this.count, n = V(0, up, 0);
    for (let i = 0; i < a.length; i++) {
      this.vert(V(a[i][0], f(a[i][0], a[i][1]), a[i][1]), n, a[i][0] / s, a[i][1] / s);
      this.vert(V(b[i][0], f(b[i][0], b[i][1]), b[i][1]), n, b[i][0] / s, b[i][1] / s);
    }
    for (let i = 0; i < a.length - 1; i++) { const k = base + i * 2; this.idx.push(k, k + 2, k + 3, k, k + 3, k + 1); }
  }
  /** A box (posts, rails, benches): centre c, size (w, h, d), turned by yaw about y. */
  box(c, w, h, d, yaw = 0, opts = {}) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const R = (x, z) => V(x * cs + z * sn, 0, -x * sn + z * cs);
    const ex = R(w, 0), ez = R(0, d), ey = V(0, h, 0);
    const o = c.subtract(ex.scale(0.5)).subtract(ez.scale(0.5)).subtract(V(0, h / 2, 0));
    const nx = ex.normalizeToNew(), nz = ez.normalizeToNew();
    this.quad(o.add(ez), ex, ey, nz, opts);                 // +z face
    this.quad(o, ex, ey, nz.negate(), opts);                // -z face
    this.quad(o.add(ex), ez, ey, nx, opts);                 // +x
    this.quad(o, ez, ey, nx.negate(), opts);                // -x
    this.quad(o.add(ey), ex, ez, V(0, 1, 0), opts);         // top
    if (opts.bottom) this.quad(o, ex, ez, V(0, -1, 0), opts);
  }
  /** Copy of everything so far mirrored across the axis (x to -x). */
  mirror() {
    const n = this.count, idx = this.idx.length;
    for (let i = 0; i < n; i++) {
      this.pos.push(-this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      this.nor.push(-this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]);
      this.uv.push(-this.uv[i * 2], this.uv[i * 2 + 1]);
    }
    for (let i = 0; i < idx; i += 3) this.idx.push(this.idx[i] + n, this.idx[i + 2] + n, this.idx[i + 1] + n);
  }
}

/** Light at a point with a normal, as an RGB triple before tone mapping (exported for placing people). */
let LAMPS = null;
export function lightAt(p, n, { full = false } = {}) {
  let r = 0, g = 0, b = 0;
  const fp = p.z < 0 ? frontDistance(p.x, p.z) : { out: -1 };
  // the light bounced round the house: weaker the higher you go, away from the chandelier's ring and the stage
  const amb = ambientAt(p, fp) * 0.17 * (p.z < 0 ? 1 - 0.55 * smooth(4.5, 15, p.y) : 1);
  r += amb * 1.0; g += amb * 0.78; b += amb * 0.55;
  for (const l of LAMPS) {
    const dx = l.p.x - p.x, dy = l.p.y - p.y, dz = l.p.z - p.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    let ndl = n ? (dx * n.x + dy * n.y + dz * n.z) / d : 0.6;
    if (ndl <= 0) continue;
    if (!n) ndl = 0.6;
    let w = l.i / (d2 + 0.5);
    if (l.dir) w *= 0.12 + 0.88 * Math.max(0, -(dx * l.dir.x + dy * l.dir.y + dz * l.dir.z) / d);
    // the chandelier's crown and drip pans shade what is level with the ring and above it: its light falls downward
    if (l.down) w *= 0.4 + 0.6 * Math.max(0, dy / d);
    if (w * ndl < 0.002) continue;
    const vis = visibility(p, fp, l);
    if (!vis) continue;
    const e = w * ndl * vis;
    r += e; g += e * 0.74; b += e * 0.46;   // candle and oil flames: about 1900 K
  }
  return full ? [r, g, b] : tone(r, g, b);
}
const EXPOSE = 1.8;
const tone = (r, g, b) => [1 - Math.exp(-r * EXPOSE), 1 - Math.exp(-g * EXPOSE), 1 - Math.exp(-b * EXPOSE)];

function finish(scene, geo, material) {
  const m = new Mesh(geo.name, scene);
  const vd = new VertexData();
  vd.positions = geo.pos; vd.normals = geo.nor; vd.uvs = geo.uv; vd.indices = geo.idx;
  const col = new Float32Array(geo.count * 4);
  const p = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < geo.count; i++) {
    p.set(geo.pos[i * 3], geo.pos[i * 3 + 1], geo.pos[i * 3 + 2]);
    n.set(geo.nor[i * 3], geo.nor[i * 3 + 1], geo.nor[i * 3 + 2]);
    const c = lightAt(p, n);
    col.set([c[0], c[1], c[2], 1], i * 4);
  }
  vd.colors = col;
  vd.applyToMesh(m);
  m.material = material;
  m.isPickable = false;
  m.hasVertexAlpha = false;
  m.freezeWorldMatrix();
  m.doNotSyncBoundingInfo = true;
  return m;
}
function mat(scene, name, texture, { color = '#ffffff', alpha = false } = {}) {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;          // the light is in the vertices
  m.diffuseTexture = texture ?? null;
  // Babylon 9 draws an unlit material by its emissive colour, multiplied by the texture and the vertex colours
  m.emissiveColor = Color3.FromHexString(color);
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  if (alpha && texture) texture.hasAlpha = true;
  return m;
}

/** Builds the theatre. Returns its meshes, the floors one may stand on, and the places people sit and stand. */
export function buildTheatre(scene, { desks = [] } = {}) {
  LAMPS = lamps(desks);
  for (const l of LAMPS) l.front = frontDistance(l.p.x, l.p.z);
  const T = {
    plaster: paint.plasterTexture(scene), damask: paint.damaskTexture(scene), back: paint.boxBackTexture(scene),
    parquet: paint.floorTexture(scene, { tone: '#5e4128' }), stage: paint.floorTexture(scene, { tone: '#7a6248', plank: 48 }),
    ceiling: paint.ceilingTexture(scene), pilaster: paint.pilasterTexture(scene), set: paint.setTexture(scene),
    drape: paint.drapeTexture(scene), rail: paint.railTexture(scene),
  };
  const G = {
    plaster: new Geo('plaster'), damask: new Geo('damask'), back: new Geo('box-backs'), parquet: new Geo('parterre-floor'),
    stage: new Geo('stage-floor'), ceiling: new Geo('ceiling'), pilaster: new Geo('pilasters'), set: new Geo('set'),
    drape: new Geo('drapes'), rail: new Geo('rail'), wood: new Geo('wood'), fly: new Geo('flies'),
  };
  const parapets = {}; for (const t of TIERS) parapets[t.pattern] ??= new Geo(`parapet-${t.pattern}`);
  const up = V(0, 1, 0), down = V(0, -1, 0);
  const seats = [], standing = [], boxSeats = [], gallery = [];

  // ----- the right half of the house (mirrored below)
  const bays = Math.round((TOTAL - (LEN[1])) / BOX.pitch);   // boxes between the proscenium box and the axis
  const pitch = (TOTAL - LEN[1]) / bays;
  const sample = (s0, s1, step = 0.4) => { const n = Math.max(1, Math.ceil((s1 - s0) / step)); return Array.from({ length: n + 1 }, (_, i) => frontAt(s0 + ((s1 - s0) * i) / n)); };
  const xz = (f, out = 0) => [f.x + f.nx * out, f.z + f.nz * out];
  const sGround0 = frontDistance(7.585, BOX.groundFrom).s, sGround1 = frontDistance(6.4, BOX.groundTo).s;

  TIERS.forEach((tier, k) => {
    const s0 = tier.ground ? sGround0 : 0, s1 = tier.ground ? sGround1 : TOTAL;
    const line = sample(s0, s1);
    const ceil = TIERS[k + 1] ? TIERS[k + 1].floor - 0.35 : HOUSE.cornice;
    const bandLo = tier.floor - 0.35;
    // parapet front: the gilded band, facing the house; its top; its back
    parapets[tier.pattern].band(line.map((f) => xz(f)), bandLo, tier.top, -1, { su: 1.2, sv: 1.2, vTop: true, cell: 0.6 });
    G.plaster.ribbon(line.map((f) => xz(f)), line.map((f) => xz(f, 0.1)), tier.top, 1, { s: 1 });
    G.damask.band(line.map((f) => xz(f, 0.1)), tier.floor, tier.top, 1, { su: 0.35, sv: 0.35 });
    // the box floor, the slab's soffit seen from below, the box's ceiling
    const outer = line.map((f) => xz(f, BOX.depth));
    G.parquet.ribbon(line.map((f) => xz(f, 0.1)), outer, tier.floor, 1);
    G.plaster.ribbon(line.map((f) => xz(f)), outer, bandLo, -1);
    G.damask.ribbon(line.map((f) => xz(f)), outer, ceil, -1, { s: 0.35 });
    // the back wall with a door per box
    G.back.band(outer, tier.floor, ceil, -1, { su: pitch, sv: 3, u0: -(s0 - LEN[1]) });
    // above the top tier, the cornice; between tiers, the soffit edge of the slab above already closes the opening
    if (!TIERS[k + 1]) parapets.rings.band(line.map((f) => xz(f)), HOUSE.cornice, HOUSE.ceiling, -1, { su: 1.2, sv: 1.2, vTop: true });

    // partitions and the slender posts between boxes; the proscenium box first
    const cuts = [0, LEN[1]];
    for (let b = 1; b <= bays; b++) cuts.push(LEN[1] + b * pitch);
    for (const s of cuts) {
      if (s < s0 - 0.01 || s > s1 + 0.01 || s >= TOTAL - 0.01) continue;
      const f = frontAt(s), a = V(f.x, tier.floor, f.z), e = V(f.nx * BOX.depth, 0, f.nz * BOX.depth), h = V(0, ceil - tier.floor, 0);
      const n = V(-f.nz, 0, f.nx);
      G.damask.quad(a.add(n.scale(0.025)), e, h, n, { su: 0.35, sv: 0.35 });
      G.damask.quad(a.subtract(n.scale(0.025)), e, h, n.negate(), { su: 0.35, sv: 0.35 });
      if (s > 0) {
        const post = V(f.x - f.nx * 0.02, (tier.top + ceil) / 2, f.z - f.nz * 0.02);
        G.plaster.box(post, 0.09, ceil - tier.top, 0.09, Math.atan2(f.nx, f.nz), { cell: 2 });
      }
    }
    // the people in the boxes: up to three at the front of each, more behind in the gallery
    for (let b = 0; b <= bays; b++) {
      const sa = b === 0 ? 0 : LEN[1] + (b - 1) * pitch, sb = b === 0 ? LEN[1] : LEN[1] + b * pitch;
      if (sb <= s0 + 0.2 || sa >= s1 - 0.2) continue;
      const court = k === COURT.tier && b > bays - COURT.bays;
      if (court) continue;                       // the court box stands empty
      const width = sb - sa, n = width > 2 ? 4 : 3;
      for (let j = 0; j < n; j++) {
        const f = frontAt(sa + (width * (j + 0.5)) / n);
        const rec = { x: f.x + f.nx * 0.55, y: tier.floor, z: f.z + f.nz * 0.55, tier: k, box: b, nx: f.nx, nz: f.nz };
        (k === TIERS.length - 1 ? gallery : boxSeats).push(rec);
        {
          // standing behind, in the gallery and the cheaper upper boxes
          const g2 = { x: f.x + f.nx * 1.3, y: tier.floor, z: f.z + f.nz * 1.3, tier: k, box: b, stand: true };
          (k === TIERS.length - 1 ? gallery : boxSeats).push(g2);
        }
      }
    }
  });
  // the court box: red drapes at its two central bays on tier 1, and a gilded crown-shaped cartouche over it
  {
    const t = TIERS[COURT.tier], ceil = TIERS[COURT.tier + 1].floor - 0.35;
    const line = sample(TOTAL - COURT.bays * pitch, TOTAL, 0.25);
    G.drape.band(line.map((f) => xz(f, -0.04)), t.top + 1.25, ceil, -1, { su: 0.5, sv: 1 });
  }
  // the proscenium box on tier 1 has a pediment with drapery (pl. 58)
  {
    const t = TIERS[1], line = sample(0, LEN[1], 0.3);
    G.drape.band(line.map((f) => xz(f, -0.04)), t.top + 1.3, TIERS[2].floor - 0.35, -1, { su: 0.5, sv: 1 });
  }

  // under the ground boxes, down to the parterre floor
  {
    const line = sample(sGround0, sGround1);
    G.plaster.band(line.map((f) => xz(f)), (x, z) => parterreY(z), TIERS[0].floor - 0.35, -1, { su: 2, sv: 2 });
    // where the ground boxes end, the house opens back under tier 1 to the rear wall
  }
  // the proscenium's splayed jamb, its pilaster, and the wall above the opening
  {
    const a = V(PROSC.half, 0, 0), b = V(PROSC.halfFace, 0, -PROSC.thick);
    const e = b.subtract(a), n = V(-1.25, 0, -0.84).normalize();
    G.pilaster.quad(a.add(V(0, STAGE.floor, 0)), e, V(0, PROSC.top - STAGE.floor, 0), n, { su: e.length(), sv: PROSC.top - STAGE.floor, flipV: true, cell: 1 });
    G.plaster.quad(a, e, V(0, STAGE.floor, 0), V(-1, 0, 0), { su: 2, sv: 2 });
    G.plaster.quad(V(0, PROSC.top, -PROSC.thick), V(HOUSE.innerHalf, 0, 0), V(0, HOUSE.ceiling - PROSC.top, 0), V(0, 0, -1), { su: 2, sv: 2 });
    G.plaster.quad(V(0, PROSC.top, -PROSC.thick), V(PROSC.half, 0, 0), V(0, 0, PROSC.thick), down, { su: 2, sv: 2 });
    // the decorated band across the top of the opening and its cartouche
    parapets.scrolls.quad(V(0, PROSC.top + 0.05, -PROSC.thick - 0.02), V(PROSC.halfFace + 0.3, 0, 0), V(0, 1.1, 0), V(0, 0, -1), { su: 1.2, sv: 1.1, flipV: true });
    parapets.swags.quad(V(0, PROSC.top + 1.25, -PROSC.thick - 0.03), V(1.2, 0, 0), V(0, 1.5, 0), V(0, 0, -1), { su: 1.2, sv: 1.5, flipV: true });
    // the stage's side walls behind the opening, dark masking
    G.set.quad(V(PROSC.half, STAGE.floor, 0), V(0, 0, 1.2), V(0, PROSC.top - STAGE.floor, 0), V(-1, 0, 0), { su: 4, sv: 4 });
  }
  // the house curtain, gathered up at the top of the opening
  G.drape.quad(V(0, PROSC.top - 1.3, 0.2), V(PROSC.half, 0, 0), V(0, 1.3, 0), V(0, 0, -1), { su: 0.5, sv: 1.3 });
  for (const s of [1]) G.drape.quad(V(PROSC.half - 0.9, STAGE.floor, 0.25), V(0.9, 0, 0), V(0, PROSC.top - STAGE.floor - 1.2, 0), V(0, 0, -1), { su: 0.45, sv: 12 });

  // ----- the parterre: floor, the gesperrte Sitze, the standing rails, the walls at the back under tier 1
  {
    const W = HOUSE.innerHalf;
    for (let z = 0; z > HOUSE.back; z -= 1) {
      const z1 = Math.max(HOUSE.back, z - 1), xs = [];
      for (let x = 0; x <= W + 1e-6; x += 1) xs.push(x);
      G.parquet.ribbon(xs.map((x) => [x, z]), xs.map((x) => [x, z1]), (x, zz) => parterreY(zz), 1);
    }
    // rear wall under tier 1 and the side walls of the parterre behind the ground boxes
    G.plaster.quad(V(0, 0, HOUSE.back), V(W, 0, 0), V(0, TIERS[1].floor, 0), V(0, 0, 1), { su: 2, sv: 2 });
    G.plaster.quad(V(W, 0, BOX.groundTo), V(0, 0, HOUSE.back - BOX.groundTo), V(0, TIERS[1].floor, 0), V(-1, 0, 0), { su: 2, sv: 2 });
    // soffit of tier 1 over the standing parterre, behind the front line
    // (the tier-1 box floors above are drawn from the line outward; the rest back to the wall is this)
    const arc = sample(sGround1, TOTAL).map((f) => xz(f, BOX.depth));
    G.plaster.ribbon(arc, arc.map(([x]) => [x, HOUSE.back]), TIERS[1].floor - 0.35, -1);
  }
  // the oil lamps over the standing parterre: a bracket and a brass font under each flame
  for (const l of LAMPS) if (l.sconce && l.p.x >= 0) {
    const n = Math.abs(l.p.z - HOUSE.back) < 0.3 ? V(0, 0, 1) : V(-1, 0, 0), b = l.p.subtract(n.scale(0.09));
    G.wood.box(b.add(V(0, -0.12, 0)), n.x ? 0.18 : 0.04, 0.04, n.x ? 0.04 : 0.18, 0, { cell: 1 });
    G.wood.box(l.p.add(V(0, -0.1, 0)), 0.07, 0.08, 0.07, 0, { cell: 1 });
  }
  // the gesperrte Sitze: upholstered benches in shallow arcs
  for (let r = 0; r < SEATS.rows; r++) {
    const z = SEATS.first - r * SEATS.pitch;
    for (let i = 0; i < 10; i++) {
      const x = SEATS.aisle + SEATS.seat * (i + 0.5);
      const zz = z - 0.025 * x * x / 5.5;           // the rows bow back toward the sides [C57]
      const y = parterreY(zz);
      G.wood.box(V(x, y + 0.42, zz), SEATS.seat, 0.06, 0.42, 0, { cell: 1 });
      G.damask.box(V(x, y + 0.47, zz), SEATS.seat * 0.92, 0.05, 0.4, 0, { cell: 1 });
      G.wood.box(V(x, y + 0.66, zz - 0.22), SEATS.seat, 0.48, 0.05, 0, { cell: 1 });
      G.wood.box(V(x - SEATS.seat / 2 + 0.03, y + 0.2, zz), 0.05, 0.4, 0.4, 0, { cell: 1 });
      seats.push({ x, y, z: zz + 0.2, row: r });
    }
  }
  // standing rails behind (posts and a rail); people lean on them
  for (let r = 0; r < STANDING.rails; r++) {
    const z = STANDING.first - r * STANDING.pitch, half = 5.6 - r * 0.25;
    const pts = []; for (let x = 0; x <= half + 1e-6; x += half / 8) pts.push([x, z - 0.06 * x * x / 5]);
    for (const [x, zz] of pts) G.wood.box(V(x, parterreY(zz) + 0.5, zz), 0.07, 1.0, 0.07, 0, { cell: 2 });
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], c = V((ax + bx) / 2, parterreY((az + bz) / 2) + 1.02, (az + bz) / 2);
      G.wood.box(c, Math.hypot(bx - ax, bz - az) + 0.05, 0.06, 0.08, Math.atan2(-(bz - az), bx - ax), { cell: 2 });
    }
    for (let x = 0.3; x < half; x += 0.5 + Math.random() * 0.15) {
      const zz = z - 0.06 * x * x / 5 + 0.35;
      standing.push({ x, y: parterreY(zz), z: zz }); standing.push({ x, y: parterreY(zz - 0.55), z: zz - 0.55 });
    }
  }
  // the orchestra rail: the railed space in front of the stage, where the chorus stands tonight
  {
    const back = PIT.front - PIT.depth, pts = [];
    for (let x = 0; x <= PIT.half + 1e-6; x += 0.6) pts.push([x, back - 0.18 * (1 - (x / PIT.half) ** 2)]);
    const side = [[PIT.half, back], [PIT.half, -apronZ(PIT.half)]];
    for (const line of [pts, side]) {
      G.rail.band(line, 0.08, PIT.rail - 0.06, -1, { su: 0.6, sv: PIT.rail, vTop: true });
      G.rail.band(line, 0.08, PIT.rail - 0.06, 1, { su: 0.6, sv: PIT.rail, vTop: true });
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i], [bx, bz] = line[i + 1];
        G.wood.box(V((ax + bx) / 2, PIT.rail - 0.03, (az + bz) / 2), Math.hypot(bx - ax, bz - az) + 0.04, 0.07, 0.1, Math.atan2(-(bz - az), bx - ax), { cell: 3 });
      }
    }
  }

  // ----- the stage: the apron's curved front, the raked floor, the closed set
  {
    const xs = []; for (let x = 0; x <= PROSC.halfFace + 1e-6; x += 0.5) xs.push(x);
    G.wood.band(xs.map((x) => [x, -apronZ(x)]), 0, STAGE.floor, -1, { su: 1, sv: 1 });
    G.stage.ribbon(xs.map((x) => [x, -apronZ(x)]), xs.map((x) => [x, 0]), STAGE.floor, 1);
    for (let z = 0; z < STAGE.set; z += 0.5) {   // half-metre cells: the desks' candles leave pools on the boards
      const z1 = Math.min(STAGE.set, z + 0.5), row = []; for (let x = 0; x <= 9 + 1e-6; x += 0.5) row.push(x);
      G.stage.ribbon(row.map((x) => [x, z]), row.map((x) => [x, z1]), (x, zz) => stageY(zz), 1);
    }
    // back cloth and wings of the closed set, the borders overhead
    G.set.quad(V(0, stageY(STAGE.set), STAGE.set), V(9.2, 0, 0), V(0, 11, 0), V(0, 0, -1), { su: 4, sv: 4, flipV: true });
    for (const z of [2.6, 5.6, 8.6]) G.set.quad(V(6.9, stageY(z), z), V(2.4, 0, 0.6), V(0, 11, 0), V(-0.25, 0, -1), { su: 4, sv: 4, flipV: true });
    for (const z of [1.5, 4.5, 7.5, 10.5]) G.set.quad(V(0, stageY(z) + 10.2, z), V(9.2, 0, 0), V(0, 1.6, 0), V(0, 0, -1), { su: 4, sv: 1.6, flipV: true });
    // the flies above stay open [inf]: the bare walls of the stage house, the battens and the rolled-up drops of the
    // repertory, the grid under the roof. Heights are conjecture: no section of the stage house survives.
    const FLY = 22, top = (zz) => stageY(zz) + FLY;
    G.fly.quad(V(STAGE.halfWidth, stageY(0), 0), V(0, 0, STAGE.set + 1), V(0, FLY, 0), V(-1, 0, 0), { su: 3, sv: 3, cell: 2 });
    G.fly.quad(V(0, stageY(STAGE.set) + 11, STAGE.set + 0.6), V(STAGE.halfWidth, 0, 0), V(0, FLY - 11, 0), V(0, 0, -1), { su: 3, sv: 3, cell: 2 });
    G.fly.quad(V(0, top(0), 0), V(STAGE.halfWidth, 0, 0), V(0, 0, STAGE.set + 0.6), down, { su: 3, sv: 3, cell: 2 });
    G.fly.quad(V(PROSC.half, PROSC.top, 0.02), V(STAGE.halfWidth - PROSC.half, 0, 0), V(0, top(0) - PROSC.top, 0), V(0, 0, 1), { su: 3, sv: 3, cell: 2 });
    G.fly.quad(V(0, PROSC.top, 0.02), V(PROSC.half, 0, 0), V(0, top(0) - PROSC.top, 0), V(0, 0, 1), { su: 3, sv: 3, cell: 2 });
    for (let z = 0.9; z < STAGE.set; z += 0.75) {
      const y = stageY(z) + 12.6 + ((z * 7.3) % 1) * 1.2;
      G.wood.box(V(0, y, z), 2 * 8.6, 0.07, 0.07, 0, { cell: 4 });                                   // a batten
      if ((Math.round(z * 4) % 3) === 0) G.set.box(V(0, y - 0.2, z), 2 * 8.4, 0.3, 0.3, 0, { cell: 4, su: 4, sv: 1 }); // a rolled drop
    }
    for (let z = 0.5; z < STAGE.set; z += 1.1) G.wood.box(V(STAGE.halfWidth - 1.2, stageY(z) + 8.5, z), 0.06, 0.06, 1.0, 0, { cell: 2 });   // fly-gallery rail
    G.wood.box(V(STAGE.halfWidth - 1.2, stageY(5) + 8.38, STAGE.set / 2), 2.4, 0.08, STAGE.set, 0, { cell: 2 });                     // its floor
  }
  // the ceiling, on its joists, coffered with rosettes [E20]
  {
    const W = HOUSE.innerHalf;
    G.ceiling.quad(V(0, HOUSE.ceiling, -PROSC.thick), V(W, 0, 0), V(0, 0, HOUSE.back + PROSC.thick), down, { su: 2.4, sv: 2.4, cell: 1.2 });
  }

  for (const g of Object.values(G)) g.mirror();
  // the orchestra's risers, not mirrored: they follow the players, who sit round a point left of the axis
  const RT = new Geo('risers'), RF = new Geo('riser-fronts');
  {
    const arc = (r) => { const pts = []; for (let a = RISERS.a0; a <= RISERS.a1 + 1e-6; a += 4) { const t = (a * Math.PI) / 180; pts.push([RISERS.cx + r * Math.sin(t), RISERS.cz + r * Math.cos(t)]); } return pts; };
    for (const [r0, r1, h] of RISERS.bands) {
      const a = arc(r0), b = arc(r1);
      RT.ribbon(a, b, (x, z) => stageY(z) + h, 1, { s: 1 });
      RF.band(a, (x, z) => stageY(z), (x, z) => stageY(z) + h, -1, { su: 1, sv: 1 });
      for (const k of [0, a.length - 1]) RF.band([a[k], b[k]], (x, z) => stageY(z), (x, z) => stageY(z) + h, k ? 1 : -1, { su: 1, sv: 1 });
    }
  }
  for (const g of Object.values(parapets)) g.mirror();
  const meshes = [];
  const add = (g, m) => g.count && meshes.push(finish(scene, g, m));
  add(G.plaster, mat(scene, 'plaster', T.plaster));
  add(G.damask, mat(scene, 'damask', T.damask, { color: '#a89890' }));
  add(G.back, mat(scene, 'box-back', T.back, { color: '#a09088' }));
  add(G.parquet, mat(scene, 'parquet', T.parquet));
  add(G.stage, mat(scene, 'stage', T.stage));
  add(G.ceiling, mat(scene, 'ceiling', T.ceiling));
  add(G.pilaster, mat(scene, 'pilaster', T.pilaster));
  add(G.set, mat(scene, 'set', T.set, { color: '#9a8c78' }));
  add(G.drape, mat(scene, 'drape', T.drape));
  add(G.rail, mat(scene, 'rail', T.rail));
  add(G.wood, mat(scene, 'wood', null, { color: '#4a3020' }));
  add(G.fly, mat(scene, 'flies', T.plaster, { color: '#6a5a48' }));
  add(RT, mat(scene, 'risers', T.stage));
  add(RF, mat(scene, 'riser-fronts', null, { color: '#5a3e28' }));
  for (const [p, g] of Object.entries(parapets)) add(g, mat(scene, `parapet-${p}`, paint.parapetTexture(scene, p)));

  // mirror the places people go
  const both = (list) => list.concat(list.filter((r) => r.x > 0.05).map((r) => ({ ...r, x: -r.x })));
  const out = {
    meshes,
    floors: meshes.filter((m) => /parterre-floor|stage-floor/.test(m.name)),
    seats: both(seats), standing: both(standing), boxSeats: both(boxSeats), gallery: both(gallery),
  };
  chandelier(scene, out);
  return out;
}

/** The chandelier: a gilded crown and ring of candles over the middle of the house [E20; size inferred]. */
function chandelier(scene, out) {
  const C = CHANDELIER, gold = new StandardMaterial('chandelier', scene);
  gold.diffuseColor = Color3.FromHexString('#8a6a30'); gold.emissiveColor = Color3.FromHexString('#5a3e16');
  gold.specularColor = Color3.FromHexString('#ffd890'); gold.specularPower = 24; gold.disableLighting = false;
  const parts = [];
  const ring = MeshBuilder.CreateTorus('chandelier-ring', { diameter: C.radius * 2, thickness: 0.08, tessellation: 48 }, scene);
  ring.position.set(C.x, C.y, C.z); parts.push(ring);
  const ring2 = MeshBuilder.CreateTorus('chandelier-ring2', { diameter: C.radius * 1.2, thickness: 0.06, tessellation: 40 }, scene);
  ring2.position.set(C.x, C.y + 0.9, C.z); parts.push(ring2);
  const crown = MeshBuilder.CreateCylinder('chandelier-crown', { diameterTop: 0.6, diameterBottom: 0.25, height: 0.7, tessellation: 24 }, scene);
  crown.position.set(C.x, C.y + 1.5, C.z); parts.push(crown);
  const chain = MeshBuilder.CreateCylinder('chandelier-rope', { diameter: 0.05, height: HOUSE.ceiling - C.y - 1.8, tessellation: 8 }, scene);
  chain.position.set(C.x, (HOUSE.ceiling + C.y + 1.8) / 2, C.z); parts.push(chain);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const arm = MeshBuilder.CreateCylinder('chandelier-arm', { diameter: 0.035, height: Math.hypot(C.radius, 1.5), tessellation: 6 }, scene);
    arm.position.set(C.x + (Math.cos(a) * C.radius) / 2, C.y + 0.75, C.z + (Math.sin(a) * C.radius) / 2);
    arm.rotation.set(0, 0, 0); arm.lookAt(V(C.x + Math.cos(a) * C.radius, C.y, C.z + Math.sin(a) * C.radius)); arm.rotation.x += Math.PI / 2;
    parts.push(arm);
  }
  const candleMat = new StandardMaterial('candle', scene);
  candleMat.disableLighting = true; candleMat.emissiveColor = Color3.FromHexString('#efe4c8');
  const flames = [];
  const candle = MeshBuilder.CreateCylinder('candle', { diameter: 0.035, height: 0.22, tessellation: 8 }, scene);
  candle.material = candleMat; candle.isPickable = false;
  const mats = [];
  for (let t = 0; t < 2; t++) for (let k = 0; k < C.lights / 2; k++) {
    const a = ((k + t * 0.5) / (C.lights / 2)) * TAU, r = t ? C.radius * 0.6 : C.radius, y = C.y + (t ? 0.9 : 0) + 0.15;
    const p = V(C.x + Math.cos(a) * r, y, C.z + Math.sin(a) * r);
    const m = new Float32Array(16); m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.x, p.y, p.z, 1]); mats.push(...m);
    flames.push(p.add(V(0, 0.15, 0)));
  }
  candle.thinInstanceSetBuffer('matrix', new Float32Array(mats), 16, true);
  candle.thinInstanceRefreshBoundingInfo();
  for (const m of parts) { m.material = gold; m.isPickable = false; m.freezeWorldMatrix(); }
  out.meshes.push(...parts, candle);
  out.flames = flames;
}

/** Flames as sprites (they always face the eye, in both of a headset's eyes): the chandelier's candles, the footlights,
 *  the lamps in the wings, the candles on the orchestra's desks. Each flame has a soft halo. */
export function lightFlames(scene, flames) {
  const tex = paint.flameTexture(scene);
  const mgr = new SpriteManager('flames', null, flames.length * 2 + 8, 128, scene);
  mgr.texture = tex; mgr.isPickable = false; mgr.disableDepthWrite = true; mgr.blendMode = 1; // additive
  mgr.renderingGroupId = 1;
  scene.setRenderingAutoClearDepthStencil(1, false, false, false);   // the flames stay behind whatever stands in front of them
  const list = [];
  for (const f of flames) {
    if (f.glow) {   // the chandelier's own glow: one wide soft halo round the ring of candles, seen through the haze
      const g = new Sprite('glow', mgr); g.position = f.p; g.width = g.height = f.glow; g.color.a = 0.22;
      continue;
    }
    const core = new Sprite('flame', mgr); core.position = f.p ?? f; core.width = f.size ?? 0.09; core.height = (f.size ?? 0.09) * 1.5;
    const halo = new Sprite('halo', mgr); halo.position = (f.p ?? f).clone(); halo.width = halo.height = (f.size ?? 0.09) * 6; halo.color.a = 0.35;
    list.push({ core, halo, base: core.height, phase: Math.random() * 10 });
  }
  scene.onBeforeRenderObservable.add(() => {
    const t = performance.now() / 1000;
    for (const s of list) {
      const flick = 0.92 + 0.08 * Math.sin(t * 9 + s.phase) * Math.sin(t * 3.1 + s.phase * 2);
      s.core.height = s.base * flick; s.halo.color.a = 0.3 * flick;
    }
  });
  return mgr;
}
export { lamps };

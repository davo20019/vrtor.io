// The plants at Los Túneles, built to the numbers in plants-data.js (sources in assets-src/galapagos/plants.md):
// - candelabra cactus (Jasminocereus thouarsii) on the lava, a trunk and upright ribbed arms;
// - Galápagos prickly pear (Opuntia) with its padded crown;
// - the mangrove islets the satellite shows north and east of the tunnels: a low lava islet under a dense crown,
//   red mangrove prop roots arching from it into the water, where a Pacific seahorse holds on.
// Every stem is a tube along a curve, so elbows bend smoothly and each vertex knows where round its stem it is (the
// shader puts the ribs and areoles there). One mesh for all of it, not pickable.
import { Mesh, Vector3, VertexData } from '@babylonjs/core';
import { KIND, plantMaterial } from './plant.js';
import { rockMaterial } from './rock.js';
import { P } from './plants-data.js';

/** Points along a polyline every `step` metres (the bends and joints need rings close enough to show). */
function resample(path, step) {
  const out = [path[0].clone()];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const k = Math.max(1, Math.round(Vector3.Distance(a, b) / step));
    for (let j = 1; j <= k; j++) out.push(Vector3.Lerp(a, b, j / k));
  }
  return out;
}

/** A tube along `path` (Vector3s), radius r(t, metres along) for t 0 to 1 along it, `sides` round; kind per vertex;
 * uv = (round, metres along from v0). Rounded caps at both ends when `cap`. */
function tube(out, path, r, sides, kind, { cap = true, v0 = 0 } = {}) {
  const n = path.length;
  const T = [];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    T.push(b.subtract(a).normalize());
  }
  // Parallel-transported frames, so the ribs don't twist.
  let N = Math.abs(T[0].y) < 0.9 ? Vector3.Cross(T[0], Vector3.Up()).normalize() : Vector3.Cross(T[0], Vector3.Right()).normalize();
  let along = v0;
  const base = out.p.length / 3;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      along += Vector3.Distance(path[i], path[i - 1]);
      const ax = Vector3.Cross(T[i - 1], T[i]);
      if (ax.length() > 1e-6) {
        const ang = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(T[i - 1], T[i]))));
        N = rotate(N, ax.normalize(), ang);
      }
    }
    const B = Vector3.Cross(T[i], N);
    const rad = r(i / (n - 1), along);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const d = N.scale(Math.cos(a)).add(B.scale(Math.sin(a)));
      const q = path[i].add(d.scale(rad));
      out.p.push(q.x, q.y, q.z);
      out.n.push(d.x, d.y, d.z);
      out.uv.push(j / sides, along);
      out.k.push(kind);
    }
  }
  const ring = sides + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = base + i * ring + j, b = a + 1, c = a + ring, d = c + 1;
      out.i.push(a, c, b, b, c, d);
    }
  }
  if (cap) {
    for (const [end, dir] of [[n - 1, 1], [0, -1]]) {
      const tip = path[end].add(T[end].scale(dir * r(end / (n - 1), end ? along : v0) * 0.6));
      const t = out.p.length / 3;
      out.p.push(tip.x, tip.y, tip.z);
      const tn = T[end].scale(dir);
      out.n.push(tn.x, tn.y, tn.z);
      out.uv.push(0.5, end ? along + 0.03 : v0 - 0.03);
      out.k.push(kind);
      const r0 = base + end * ring;
      for (let j = 0; j < sides; j++) {
        if (dir > 0) out.i.push(r0 + j, t, r0 + j + 1);
        else out.i.push(r0 + j, r0 + j + 1, t);
      }
    }
  }
  return along;
}

/** Normals of the triangles added from vertex `from` on, averaged at each vertex. */
function smoothNormals(out, from) {
  const n = out.p.length / 3;
  const acc = new Float32Array((n - from) * 3);
  for (let t = 0; t < out.i.length; t += 3) {
    const [a, b, c] = [out.i[t], out.i[t + 1], out.i[t + 2]];
    if (a < from) continue;
    const P = (k) => new Vector3(out.p[k * 3], out.p[k * 3 + 1], out.p[k * 3 + 2]);
    const f = Vector3.Cross(P(c).subtract(P(a)), P(b).subtract(P(a)));
    for (const k of [a, b, c]) for (let e = 0; e < 3; e++) acc[(k - from) * 3 + e] += [f.x, f.y, f.z][e];
  }
  for (let k = from; k < n; k++) {
    const v = new Vector3(acc[(k - from) * 3], acc[(k - from) * 3 + 1], acc[(k - from) * 3 + 2]).normalize();
    out.n[k * 3] = v.x; out.n[k * 3 + 1] = v.y; out.n[k * 3 + 2] = v.z;
  }
}

function rotate(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return v.scale(c).add(Vector3.Cross(k, v).scale(s)).add(k.scale(Vector3.Dot(k, v) * (1 - c)));
}

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

/** A bumpy ellipsoid (a pad, a lump of leaves, an islet): centre, radii, axes (x, y, z unit vectors), kind. uv: across
 * and up its face in metres (a pad's areoles are laid out on it). */
function blob(out, c, rx, ry, rz, ax, kind, bump, rand, { seg = 8, rings = 6 } = {}) {
  const [X, Y, Z] = ax;
  const base = out.p.length / 3;
  const ph = rand() * 10;
  for (let i = 0; i <= rings; i++) {
    const th = (i / rings) * Math.PI;
    for (let j = 0; j <= seg; j++) {
      const fi = (j / seg) * Math.PI * 2;
      const u = new Vector3(Math.sin(th) * Math.cos(fi), Math.cos(th), Math.sin(th) * Math.sin(fi));
      const w = 1 + bump * (Math.sin(fi * 3 + ph) * Math.sin(th * 2 + ph * 0.7) * 0.6 + Math.sin(fi * 7 + th * 5 + ph) * 0.4);
      const q = c.add(X.scale(u.x * rx * w)).add(Y.scale(u.y * ry * w)).add(Z.scale(u.z * rz * w));
      const nn = X.scale(u.x / rx).add(Y.scale(u.y / ry)).add(Z.scale(u.z / rz)).normalize();
      out.p.push(q.x, q.y, q.z);
      out.n.push(nn.x, nn.y, nn.z);
      out.uv.push(u.x * rx, u.y * ry);
      out.k.push(kind);
    }
  }
  const ring = seg + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = base + i * ring + j, b = a + 1, cc = a + ring, d = cc + 1;
      out.i.push(a, b, cc, b, d, cc);
    }
  }
}

/** Points along a curve: from `a` out along `dir` (horizontal) by `out`, bending up through radius `bend`, to `top`. */
function elbow(a, dir, out, bend, top) {
  const pts = [a.clone()];
  const c = a.add(dir.scale(out - bend)).add(new Vector3(0, bend, 0));
  if (out - bend > 0.02) pts.push(a.add(dir.scale(out - bend)));
  for (let k = 1; k <= 6; k++) {
    const t = ((k / 6) * Math.PI) / 2;
    pts.push(c.add(dir.scale(Math.sin(t) * bend)).add(new Vector3(0, -Math.cos(t) * bend, 0)));
  }
  const last = pts[pts.length - 1];
  const steps = Math.max(2, Math.ceil((top - last.y) / 0.35));
  for (let k = 1; k <= steps; k++) pts.push(new Vector3(last.x, last.y + ((top - last.y) * k) / steps, last.z));
  return pts;
}

/** A candelabra stem's radius: tapering a little to a blunt tip, and pinched at each joint between its segments
 * (P.candelabra.segment metres long, from the stem's own start), so the stem is a chain of sausage-like joints. */
const jointed = (r, thin, seg, from) => (t, along) => {
  const u = (((along - from) / seg) % 1 + 1) % 1;
  return r * (1 - thin * t) * (P.candelabra.pinch + (1 - P.candelabra.pinch) * Math.sin(Math.PI * u) ** 0.35);
};

function candelabra(out, base, size, turn, rand) {
  const C = P.candelabra;
  const h = C.height[0] + size * (C.height[1] - C.height[0]);
  const branchAt = C.branchAt[0] + rand() * (C.branchAt[1] - C.branchAt[0]);
  const rt = C.trunk / 2, ra = C.arm / 2;
  const lean = new Vector3((rand() - 0.5) * 0.12, 1, (rand() - 0.5) * 0.12).normalize();
  const trunk = [];
  for (let k = 0; k <= 8; k++) trunk.push(base.add(lean.scale((h * k) / 8)));
  tube(out, resample(trunk, C.ring), jointed(rt, 0.3, C.segment * 1.2, 0), C.sides, KIND.stem);
  fruits(out, trunk[trunk.length - 1], rt * 0.7, rand);
  // Arms from the upper trunk, curving out and up, most nearly as tall as the leader.
  const arms = C.arms[0] + Math.floor(rand() * (C.arms[1] - C.arms[0] + 1));
  for (let k = 0; k < arms; k++) {
    const a = turn + (k / arms) * Math.PI * 2 + (rand() - 0.5) * 0.8;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    // Mostly low; now and then an arm from higher up the trunk.
    const y0 = rand() < 0.8 ? branchAt + rand() * 0.4 : h * (0.3 + rand() * 0.3);
    const from = base.add(lean.scale(y0)).add(dir.scale(rt * 0.5));
    const reach = C.spread[0] + rand() * (C.spread[1] - C.spread[0]);
    const top = base.y + Math.max(y0 + 0.6, h * (0.6 + rand() * 0.4));
    const path = elbow(from, dir, reach, Math.min(reach * 0.85, C.elbow), top);
    tube(out, resample(path, C.ring), jointed(ra, 0.15, C.segment, y0), C.sides, KIND.stem, { v0: y0 });
    fruits(out, path[path.length - 1], ra, rand);
    if (rand() < C.rebranch) {
      const at = path[Math.floor(path.length * 0.6)];
      const d2 = rotate(dir, AXES[1], (rand() < 0.5 ? 1 : -1) * 1.2);
      const p2 = elbow(at.add(d2.scale(ra * 0.5)), d2, reach * 0.6, Math.min(reach * 0.5, C.elbow), top - h * 0.12);
      tube(out, resample(p2, C.ring), jointed(ra * 0.9, 0.15, C.segment, at.y - base.y), C.sides, KIND.stem, { v0: at.y - base.y });
    }
  }
}

/** Now and then, a few fruits on the side of a stem's top joint. */
function fruits(out, tip, r, rand) {
  const C = P.candelabra;
  if (rand() > C.fruiting) return;
  const n = 1 + Math.floor(rand() * 3);
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2;
    const at = tip.add(new Vector3(Math.cos(a) * (r + C.fruit[1] * 0.4), -0.1 - rand() * 0.35, Math.sin(a) * (r + C.fruit[1] * 0.4)));
    blob(out, at, C.fruit[1] / 2, C.fruit[0] / 2, C.fruit[1] / 2, AXES, KIND.fruit, 0.04, rand, { seg: 6, rings: 4 });
  }
}

function opuntia(out, base, size, turn, rand) {
  const O = P.opuntia;
  const tall = O.trunkHeight[0] + size * (O.trunkHeight[1] - O.trunkHeight[0]);
  const trunk = [];
  for (let k = 0; k <= 5; k++) trunk.push(base.add(new Vector3(Math.sin(k * 0.9 + turn) * 0.04, (tall * k) / 5, Math.cos(k * 0.7) * 0.04)));
  if (tall > 0.2) tube(out, trunk, (t) => (O.trunk / 2) * (1 - 0.3 * t), 7, KIND.bark, { cap: false });
  // The crown: chains of pads, each growing from the edge of the one below, fanning out and up.
  const [L, W, Tk] = O.pad;
  const grow = (at, up, depth) => {
    const s = 1 - depth * 0.08;
    const len = L * s * (0.85 + rand() * 0.3);
    const yaw = rand() * Math.PI * 2;
    const axisY = up.normalize();
    const axisX = Vector3.Cross(axisY, new Vector3(Math.cos(yaw), 0, Math.sin(yaw))).normalize();
    const axisZ = Vector3.Cross(axisX, axisY).normalize();
    const c = at.add(axisY.scale(len * 0.45));
    blob(out, c, W * s * 0.5, len * 0.5, Tk * 0.5, [axisX, axisY, axisZ], KIND.pad, 0.025, rand, { seg: 7, rings: 4 });
    if (depth >= O.depth) return;
    const kids = depth < 1 ? 2 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 1.3);
    for (let k = 0; k < kids; k++) {
      const side = (rand() - 0.5) * 1.6;
      const tip = c.add(axisY.scale(len * 0.4)).add(axisX.scale(side * W * s * 0.3));
      grow(tip, axisY.add(axisX.scale(side)).add(new Vector3(0, 0.5, 0)), depth + 1);
    }
  };
  const top = trunk[trunk.length - 1];
  for (let k = 0; k < O.crown; k++) {
    const a = turn + (k / O.crown) * Math.PI * 2;
    grow(top.add(new Vector3(0, -0.1 * k, 0)), new Vector3(Math.cos(a) * (0.6 + 0.3 * rand()), 1, Math.sin(a) * (0.6 + 0.3 * rand())), 0);
  }
}

/**
 * A mangrove islet: the lava under it, the crown of leaves over its footprint, and red mangrove prop roots arching
 * out from its edge into the water. Returns where on a root, under water, a seahorse can hold on (when m.seahorse).
 */
function mangroveIslet(out, m, bedAt, rand, detail = 1, ground = out) {
  const M = P.mangrove;
  const c = new Vector3(m.x, 0, m.z);
  const rx = m.w / 2, rz = m.d / 2;
  // The islet: a lava mound from the bottom, its top just out of the water under the trees, a shallow bank all round
  // where the prop roots go in, then down to the bottom.
  const height = (rho, a) => {
    const n = 0.12 * Math.sin(a * 5 + m.x) + 0.08 * Math.sin(a * 11 + m.z);
    const r = rho + Math.min(1, rho) * (n + .15 * Math.sin(3 * a + m.z));
    if (r < 0.6) return M.top + n;
    if (r < 1.0) return M.top + ((-M.bank * 0.6 - M.top) * (r - 0.6)) / 0.4 + n;
    if (r < 1.5) return -M.bank * 0.6 + ((-M.bank + M.bank * 0.6) * (r - 1.0)) / 0.5 + n * 0.5;
    return Math.max(-M.floor, -M.bank - (M.floor - M.bank) * Math.min(1, (r - 1.5) / 0.6)) + n * 0.5;
  };
  const islet = (x, z) => {
    const dx = (x - c.x) / rx, dz = (z - c.z) / rz;
    return height(Math.hypot(dx, dz), Math.atan2(dz, dx));
  };
  {
    const rings = 16, seg = 32, base = ground.p.length / 3;
    for (let i = 0; i <= rings; i++) {
      const rho = 2.5 * (i / rings) ** 1.2;
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const x = c.x + Math.cos(a) * rho * rx, z = c.z + Math.sin(a) * rho * rz;
        ground.p.push(x, i === rings ? -5 : islet(x, z), z);
        ground.n.push(0, 1, 0);
        ground.uv.push(x, z);
        ground.k.push(KIND.rock);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j, b = a + 1, cc = a + seg + 1, d = cc + 1;
        ground.i.push(a, cc, b, b, cc, d);
      }
    }
    smoothNormals(ground, base);
  }
  // The crown: a dense mound of leaf clumps over the whole islet and a little past it, its skirt hanging to within
  // M.skirt of the water at the edge, higher in the middle.
  const crown = M.height[0] + rand() * (M.height[1] - M.height[0]);
  const lumps = Math.round(Math.min(70, Math.max(8, (m.w * m.d) / 1.2)) * detail);
  for (let k = 0; k < lumps; k++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 1.02;
    const q = c.add(new Vector3(Math.cos(a) * r * rx, 0, Math.sin(a) * r * rz));
    const top = M.skirt + (crown - M.skirt) * (1 - 0.75 * r * r) * (0.85 + rand() * 0.25);
    const size = (0.45 + rand() * 0.55) * Math.max(1, Math.sqrt((m.w * m.d) / lumps));
    // Never below the skirt: a clump dipping into the sea is cut flat by the surface, a plate seen from under it.
    const sy = Math.min(size * 0.8, Math.max(0.12, (top - M.skirt * 0.6) / 2.1));
    blob(out, q.add(new Vector3(0, top - sy, 0)), size, sy, size, AXES, KIND.leaves, 0.22, rand, { seg: 8, rings: 5 });
    if (k % 4 === 0 && r < 0.8) {
      const stem = [q.add(new Vector3(0, 0.2, 0)), q.add(new Vector3((rand() - 0.5) * 0.4, top * 0.5, (rand() - 0.5) * 0.4)), q.add(new Vector3((rand() - 0.5) * 0.5, top * 0.85, (rand() - 0.5) * 0.5))];
      tube(out, stem, (t) => (M.stem / 2) * (1 - 0.5 * t), 6, KIND.root, { cap: false });
    }
  }
  const roots = Math.round(((Math.PI * (rx + rz)) / M.rootSpacing) * detail);
  let perch = null;
  for (let k = 0; k < roots; k++) {
    const a = (k / roots) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const dir = new Vector3(Math.cos(a), 0, Math.sin(a));
    const inner = 0.55 + rand() * 0.35;
    const edge = c.add(new Vector3(dir.x * rx * inner, 0, dir.z * rz * inner));
    const from = edge.add(new Vector3(0, M.rootFrom[0] + rand() * (M.rootFrom[1] - M.rootFrom[0]), 0));
    const reach = M.rootReach[0] + rand() * (M.rootReach[1] - M.rootReach[0]) + (1 - inner) * Math.hypot(dir.x * rx, dir.z * rz);
    const foot = edge.add(dir.scale(reach)).add(new Vector3((rand() - 0.5) * 0.4, 0, (rand() - 0.5) * 0.4));
    // Into the bank round the islet.
    const bed = bedAt(foot.x, foot.z);
    foot.y = Math.max(islet(foot.x, foot.z), bed ?? -99) - 0.1;
    const pts = [];
    for (let s = 0; s <= 9; s++) {
      const t = s / 9;
      // A hoop: out and a little up from the stem, over, and down steeply into the bottom.
      const q = Vector3.Lerp(from, foot, 0.4 * t + 0.6 * Math.sin((t * Math.PI) / 2));
      q.y = from.y + (foot.y - from.y) * t ** 1.7 + Math.sin(t * Math.PI) ** 0.7 * reach * 0.28;
      pts.push(q);
    }
    tube(out, pts, (t) => (M.root / 2) * (1 - 0.2 * t), 5, KIND.root, { cap: false });
    // Arches grow from arches, each lower and shorter than the one it leaves (up to 6 orders, Méndez-Alonzo et al.
    // 2015): here a second order from part way along most roots, turned a little aside, so the water fills with a
    // tangle rather than a row of hoops.
    if (rand() < 0.7) {
      const j = 5 + Math.floor(rand() * 3);
      const from2 = pts[j];
      const turn = (rand() - 0.5) * 1.4;
      const dir2 = new Vector3(Math.cos(a + turn), 0, Math.sin(a + turn));
      const reach2 = reach * (0.4 + rand() * 0.3);
      const foot2 = from2.add(dir2.scale(reach2));
      foot2.y = Math.max(islet(foot2.x, foot2.z), bedAt(foot2.x, foot2.z) ?? -99) - 0.1;
      const pts2 = [];
      for (let s = 0; s <= 6; s++) {
        const t = s / 6;
        const q = Vector3.Lerp(from2, foot2, Math.sin((t * Math.PI) / 2));
        q.y = from2.y + (foot2.y - from2.y) * t ** 1.8 + Math.sin(t * Math.PI) ** 0.7 * reach2 * 0.25;
        pts2.push(q);
      }
      tube(out, pts2, (t) => (M.root / 2) * 0.7 * (1 - 0.2 * t), 4, KIND.root, { cap: false });
    }
    if (m.seahorse !== undefined && !perch && Math.abs(Math.atan2(Math.sin(a - m.seahorse), Math.cos(a - m.seahorse))) < 0.5) {
      const i = pts.findIndex((q) => q.y < -0.4);
      if (i > 0) {
        // A small lateral root fits inside the tail's 13 mm curl. Carry it
        // across the plane of the curl and then down beside the prop root.
        const side = new Vector3(dir.z,0,-dir.x);
        const at = pts[i].add(dir.scale(.077)).add(side.scale(.072));
        const offshoot = [pts[i], pts[i].add(dir.scale(.014)).add(side.scale(.038)),
          at.subtract(dir.scale(.036)).add(side.scale(-.009)), at.subtract(dir.scale(.018)),
          at, at.add(dir.scale(.013)), at.add(dir.scale(.021)).add(new Vector3(0,-.006,0)),
          at.add(dir.scale(.028)).add(new Vector3(0,-.024,0)),
          at.add(dir.scale(.042)).add(new Vector3(0,-.076,0)).add(side.scale(.019)),
          at.add(dir.scale(.029)).add(new Vector3(0,-.21,0)), pts[i+1] ?? foot];
        tube(out, offshoot, t => .005-.002*t, 9, KIND.root);
        perch = { at, dir };
      }
    }
  }
  return perch;
}

export function buildPlants(scene, look, places, root) {
  const rand = mulberry(31);
  const out = { p: [], n: [], uv: [], i: [], k: [] };
  for (const c of places.cacti ?? []) {
    const base = new Vector3(c.x, (c.y ?? 1) - 0.05, c.z);
    if ((c.kind ?? 'candelabra') === 'candelabra') candelabra(out, base, c.size ?? 0.8, c.turn ?? 0, rand);
    else opuntia(out, base, c.size ?? 0.8, c.turn ?? 0, rand);
  }
  const bedAt = places.bedAt ?? (() => null);
  let perch = null;
  const start = places.start ?? { x: 0, z: 0 };
  // The islets' lava, drawn as the rest of the lava is.
  const rock = { p: [], n: [], uv: [], i: [], k: [] };
  for (const m of P.mangrove.islets) {
    // Islets far off are seen only as a dark-green crown on the water: fewer clumps and roots there.
    const far = Math.hypot(m.x - start.x, m.z - start.z) > 70 ? 0.5 : 1;
    perch = mangroveIslet(out, m, bedAt, rand, far, rock) ?? perch;
  }
  // Small, uneven groups of dry scrub rooted in cracks on the lava.
  // Sample the actual surface to keep them off bridge edges and open water.
  const scrub = [];
  const seed = mulberry(92);
  for (const mesh of places.ground) {
    const p = mesh.getVerticesData('position'), n = mesh.getVerticesData('normal');
    for (let j = 0; j < p.length; j += 3) {
      if (p[j + 1] < 0.82 || n[j + 1] < 0.92 || seed() > 0.008) continue;
      const base = new Vector3(p[j], p[j + 1], p[j + 2]);
      const radius = 0.23 + seed() * 0.54;
      scrub.push({ x: base.x, z: base.z, radius });
      for (let k = 0; k < 5; k++) {
        const angle = seed() * Math.PI * 2;
        const offset = radius * seed() * 0.67;
        const r = radius * (0.32 + seed() * 0.36);
        const at = base.add(new Vector3(Math.sin(angle) * offset, r * 0.21, Math.cos(angle) * offset));
        blob(out, at, r, r * 0.92, r * 0.89, AXES, KIND.scrub, 0.37, seed, { seg: 7, rings: 4 });
      }
    }
  }
  const islets = new Mesh('mangrove-islets', scene);
  const rd = new VertexData();
  rd.positions = rock.p;
  rd.normals = rock.n;
  rd.indices = rock.i;
  rd.applyToMesh(islets);
  islets.material = rockMaterial(look);
  islets.parent = root;
  islets.isPickable = false;
  const data = new VertexData();
  data.positions = out.p;
  data.normals = out.n;
  data.uvs = out.uv;
  data.indices = out.i;
  const mesh = new Mesh('plants', scene);
  data.applyToMesh(mesh);
  mesh.setVerticesData('kind', new Float32Array(out.k), false, 1);
  mesh.material = plantMaterial(look, P.shader);
  mesh.parent = root;
  mesh.isPickable = false;
  return { mesh, islets, perch, scrub, triangles: (out.i.length + rock.i.length) / 3 };
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

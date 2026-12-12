// What lives fixed to the bottom and makes it read as a Galápagos reef up close: built here from a few triangles each,
// merged into one mesh per patch of floor, coloured per vertex. Photographs checked (iNaturalist, Galápagos, research
// grade; Reef Life Survey and divers' footage at Darwin, darwin.md section 5):
// - pencil urchins, Eucidaris galapagensis: a dark maroon test 4 to 5 cm across with 12 to 20 thick blunt spines 4 to
//   6 cm long, grey-brown to pinkish and crusted; wedged in crevices and among rubble (five times commoner in rubble
//   than on open ledges: Brandt, Witman and Chiriboga 2012), everywhere from the shallows to the Theatre;
// - green urchins, Lytechinus semituberculatus: a ball 4 to 6 cm of short dense green spines, on shallow rock;
// - white urchins, Tripneustes depressus: 8 to 12 cm, short cream spines on a dark test, on shallow rock and sand;
// - sea stars, the two commonest on Galápagos rocky reefs (Distribution and feeding ecology of sea stars in the
//   Galápagos rocky subtidal zone, 2022): the Panamic cushion star Pentaceraster cumingi, up to 30 cm, dark red-brown
//   with rows of orange knobs; the chocolate chip star Nidorellia armata, a stubby pentagon 10 to 15 cm, tan to yellow
//   with rows of dark brown spines;
// - feather hydroids (Aglaopheniidae): white to grey plumes 5 to 20 cm in tufts on the Darwin boulders, swaying in the
//   surge.
// Anything only a few pixels across sinks back to its root before it can twinkle (notes on flicker: fine things must
// fade before they get under a pixel).
import { Mesh, VertexData } from '@babylonjs/core';
import { COMMON, REFRACTION, shader } from './water.js';
import { sphere } from './theatre.js';

const VERTEX = `
attribute vec3 position, normal, tint;
attribute vec4 root;
attribute float sway;
uniform mat4 viewProjection;
uniform float time;
uniform vec3 eye;
${REFRACTION}
varying vec3 vP, vN, vTint;
void main() {
  vec3 at = position;
  // Plumes bend back and forth with the surge, more toward their tips.
  float phase = dot(root.xz, vec2(1.7, 2.3));
  vec3 off = at - root.xyz;
  float reach = length(off);
  at += sway * reach * reach * vec3(sin(time * 1.15 + phase), 0., cos(time * .9 + phase * 1.3)) * 2.2;
  float keep = smoothstep(.005, .010, root.w / max(.01, length(root.xyz - eye)));
  at = mix(root.xyz, at, keep);
  vP = at;
  vN = normal;
  vTint = tint;
  gl_Position = viewProjection * apparent(vec4(at, 1.));
}`;

const FRAGMENT = `
varying vec3 vP, vN, vTint;
${COMMON}
void main() {
  vec3 n = normalize(vN);
  // Thin parts are seen from both sides: light the side that faces the eye.
  if (dot(n, eye - vP) < 0.) n = -n;
  vec3 c = lit(vTint, normalize(n + vec3(0., .35, 0.)), vP);
  gl_FragColor = screen(through_(c, vP), 1.);
}`;

function material(look) {
  shader('galBedLife', VERTEX, FRAGMENT);
  const m = look.make('galBedLife', { attributes: ['position', 'normal', 'tint', 'root', 'sway'] });
  m.backFaceCulling = false;
  return m;
}

/** A growing mesh: vertices with a colour, the root they shrink to, and how much they sway. */
function builder() {
  const pos = [], nrm = [], tint = [], root = [], sway = [], idx = [];
  let r = [0, 0, 0, 1], s = 0;
  return {
    pos, idx,
    at(x, y, z, size, flex = 0) { r = [x, y, z, size]; s = flex; },
    v(p, n, c) {
      pos.push(p[0], p[1], p[2]);
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      nrm.push(n[0] / l, n[1] / l, n[2] / l);
      tint.push(c[0], c[1], c[2]);
      root.push(...r);
      sway.push(s);
      return pos.length / 3 - 1;
    },
    tri(a, b, c) { idx.push(a, b, c); },
    mesh(name, scene, mat, parent) {
      if (!idx.length) return null;
      const d = new VertexData();
      d.positions = new Float32Array(pos);
      d.normals = new Float32Array(nrm);
      d.indices = pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
      const m = new Mesh(name, scene);
      d.applyToMesh(m);
      m.setVerticesData('tint', new Float32Array(tint), false, 3);
      m.setVerticesData('root', new Float32Array(root), false, 4);
      m.setVerticesData('sway', new Float32Array(sway), false, 1);
      m.material = mat;
      m.parent = parent;
      m.isPickable = false;
      return m;
    },
  };
}

const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const mixc = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
/** Two unit vectors at right angles to n. */
function frame(n) {
  const t = norm(cross(n, Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
  return [t, cross(n, t)];
}

/** Pencil urchin: a dark test and thick blunt spines, mostly round the top and sides (it sits in a crevice). */
function pencilUrchin(b, p, n, random) {
  const body = .022 + .006 * random(), spine = body * (1.9 + .5 * random());
  b.at(p[0], p[1], p[2], body + spine);
  const centre = add3(p, n, body * .7);
  const [t, u] = frame(n);
  const test = [.075, .016, .022].map((x) => x * (.8 + .4 * random()));
  const unit = sphere(1);
  const first = b.pos.length / 3;
  for (let i = 0; i < unit.positions.length; i += 3) {
    const q = unit.positions.slice(i, i + 3);
    const w = add3(add3(add3([0, 0, 0], t, q[0]), n, q[1] * .8), u, q[2]);
    b.v(add3(centre, w, body), w, test);
  }
  for (let i = 0; i < unit.indices.length; i += 3) b.tri(first + unit.indices[i], first + unit.indices[i + 1], first + unit.indices[i + 2]);
  const count = 13 + Math.floor(random() * 6);
  for (let k = 0; k < count; k++) {
    // Spread over the upper two thirds of the sphere, away from the rock.
    const h = -.35 + 1.3 * ((k + random() * .7) / count), a = k * 2.39996 + random() * .4;
    const s = Math.sqrt(Math.max(0, 1 - h * h));
    const d = norm(add3(add3(add3([0, 0, 0], t, s * Math.cos(a)), u, s * Math.sin(a)), n, h));
    const [e1, e2] = frame(d);
    const len = spine * (.75 + .5 * random()), thick = .0042 + .0012 * random();
    const tip = mixc([.23, .17, .15], [.38, .33, .30], random());
    const base = mixc(tip, test, .5);
    const ring = (along, rad, col) => [0, 1, 2].map((j) => {
      const ang = j * 2.0944 + a;
      const off = add3(add3([0, 0, 0], e1, Math.cos(ang)), e2, Math.sin(ang));
      return b.v(add3(add3(centre, d, along), off, rad), add3(off, d, .3), col);
    });
    const lo = ring(body * .85, thick, base), hi = ring(body + len, thick * .8, tip);
    for (let j = 0; j < 3; j++) {
      const j2 = (j + 1) % 3;
      b.tri(lo[j], hi[j], lo[j2]);
      b.tri(lo[j2], hi[j], hi[j2]);
    }
    b.tri(hi[0], hi[2], hi[1]);
  }
}

/** A ball of short dense spines: the green urchin, or the larger white urchin with its dark test showing. */
function spinyUrchin(b, p, n, random, white) {
  const r = white ? .045 + .015 * random() : .025 + .008 * random();
  b.at(p[0], p[1], p[2], r * 1.3);
  const [t, u] = frame(n);
  const centre = add3(p, n, r * .45);
  const unit = sphere(2);
  const first = b.pos.length / 3;
  const spineCol = white ? mixc([.42, .40, .34], [.55, .52, .45], random()) : mixc([.07, .16, .035], [.13, .24, .05], random());
  const testCol = white ? [.06, .035, .03] : [.05, .07, .025];
  for (let i = 0; i < unit.positions.length; i += 3) {
    const q = unit.positions.slice(i, i + 3);
    // Every other vertex is pushed out as a spine tip, the rest stay at the test.
    const out = ((i / 3) * 7919 % 5) < 3 ? 1.32 : .92;
    const w = add3(add3(add3([0, 0, 0], t, q[0]), n, q[1] * .78), u, q[2]);
    const flat = q[1] < -.3 ? .6 : 1;
    b.v(add3(centre, w, r * out * flat), w, out > 1 ? spineCol : mixc(testCol, spineCol, .35));
  }
  for (let i = 0; i < unit.indices.length; i += 3) b.tri(first + unit.indices[i], first + unit.indices[i + 1], first + unit.indices[i + 2]);
}

/** A sea star lying on the bottom: five arms raised along the middle, coloured per vertex (ridge and edge). */
function seaStar(b, p, n, random, kind) {
  const cushion = kind === 'cushion';
  const R = cushion ? .1 + .04 * random() : .065 + .02 * random();
  const W = cushion ? .034 : .05, H = cushion ? .032 : .022;
  // Pentaceraster cumingi: orange to tan with dark brown knobs along the arms; Nidorellia armata (chocolate chip):
  // tan with dark brown-black knobs.
  const ridgeCol = cushion ? [.10, .035, .02] : [.06, .03, .015];
  const edgeCol = cushion ? [.50, .22, .06] : [.46, .33, .12];
  const midCol = cushion ? [.58, .27, .07] : [.42, .30, .10];
  b.at(p[0], p[1], p[2], R);
  const [t, u] = frame(n);
  const spin = random() * 6.28;
  const lift = (x, y, h) => add3(add3(add3(p, t, x), u, y), n, h);
  const c0 = b.v(lift(0, 0, H * 1.1), n, ridgeCol);
  const steps = [.3, .55, .8, 1];
  const arms = [];
  for (let k = 0; k < 5; k++) {
    const a = spin + k * 1.2566 + (random() - .5) * .12;
    const ca = Math.cos(a), sa = Math.sin(a), len = R * (.9 + .2 * random());
    const rows = steps.map((s, i) => {
      const w = W * (1 - s * .78), h = H * (1 - s * .8) + .003;
      const x = ca * s * len, y = sa * s * len;
      const knob = i % 2 ? ridgeCol : mixc(ridgeCol, midCol, .35);
      return [
        b.v(lift(x - sa * w, y + ca * w, .003), norm(add3(add3(n, t, -sa * .7), u, ca * .7)), edgeCol),
        b.v(lift(x, y, h), n, knob),
        b.v(lift(x + sa * w, y - ca * w, .003), norm(add3(add3(n, t, sa * .7), u, -ca * .7)), edgeCol),
      ];
    });
    // The arm's root at the disc, between its neighbours.
    const rootL = b.v(lift(ca * W * .9 - sa * W, sa * W * .9 + ca * W, .006), n, midCol);
    const rootR = b.v(lift(ca * W * .9 + sa * W, sa * W * .9 - ca * W, .006), n, midCol);
    b.tri(c0, rows[0][1], rootL); b.tri(rootL, rows[0][1], rows[0][0]);
    b.tri(c0, rootR, rows[0][1]); b.tri(rootR, rows[0][2], rows[0][1]);
    for (let i = 1; i < rows.length; i++) {
      const [l0, m0, r0] = rows[i - 1], [l1, m1, r1] = rows[i];
      b.tri(l0, m0, l1); b.tri(l1, m0, m1);
      b.tri(m0, r0, m1); b.tri(m1, r0, r1);
    }
    arms.push([rootL, rootR]);
  }
  for (let k = 0; k < 5; k++) b.tri(c0, arms[k][0], arms[(k + 4) % 5][1]);
}

/** A tuft of feather hydroids: 2 to 6 plumes from one spot, each a stem with saw-toothed pinnae in a flat fan. */
function hydroidTuft(b, p, n, random) {
  const count = 2 + Math.floor(random() * 5);
  const [t, u] = frame(n);
  for (let k = 0; k < count; k++) {
    const L = .07 + .13 * random() ** 1.3;
    const base = add3(add3(p, t, (random() - .5) * .05), u, (random() - .5) * .05);
    b.at(base[0], base[1], base[2], L, .055);
    // Grow outward and upward, leaning a little each.
    const d = norm(add3(add3(add3(n, [0, 1, 0], .8), t, (random() - .5) * 1.1), u, (random() - .5) * 1.1));
    let side = norm(cross(d, [random() - .5, .1, random() - .5]));
    const face = cross(side, d);
    const col = mixc([.36, .35, .31], [.50, .48, .43], random());
    const stem = mixc(col, [.12, .10, .08], .6);
    const N = 6;
    let prev = b.v(base, face, stem);
    for (let i = 1; i <= N; i++) {
      const s = i / N;
      const bend = add3(d, face, .25 * s * s);
      const at = add3(base, bend, L * s);
      const w = L * .32 * Math.sin(Math.PI * Math.min(1, .15 + s * .95)) * (1 - .35 * s);
      const c = mixc(stem, col, Math.min(1, s * 1.6));
      const mid = b.v(at, face, c);
      const left = b.v(add3(add3(at, side, -w), d, L * .07), face, col);
      const right = b.v(add3(add3(at, side, w), d, L * .07), face, col);
      b.tri(prev, mid, left);
      b.tri(prev, right, mid);
      prev = mid;
    }
  }
}

/**
 * Darwin's ledge: urchins in the crevices, hydroid tufts on the upper sides of the boulders, sea stars on the sand
 * and on boulder tops. `theatre` from buildTheatre.
 */
export function darwinBedLife(scene, look, root, theatre, centre) {
  let seed = 4421;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const mat = material(look);
  const near = (list, d) => list.filter((s) => s[6] < d);
  const pick = (list, count, spacing) => {
    const out = [];
    for (let i = 0; i < count * 30 && out.length < count && list.length; i++) {
      const s = list[Math.floor(random() * list.length)];
      if (out.some((o) => Math.hypot(o[0] - s[0], o[2] - s[2]) < spacing)) continue;
      out.push(s);
    }
    return out;
  };
  // Pie slices, as with the boulders, so what is behind you is not drawn.
  const SLICES = 6;
  const parts = Array.from({ length: SLICES }, builder);
  const partAt = (x, z) => parts[Math.floor(((Math.atan2(z - centre.z, x - centre.x) / Math.PI + 1) / 2) * SLICES) % SLICES];
  for (const s of pick(near(theatre.spots.crevice, 11), 80, .25)) {
    const p = [s[0], s[1], s[2]], n = [s[3], s[4], s[5]];
    // Now and then a white urchin among the pencils.
    if (random() < .12) spinyUrchin(partAt(p[0], p[2]), p, n, random, true);
    else pencilUrchin(partAt(p[0], p[2]), p, n, random);
  }
  for (const s of pick(near([...theatre.spots.face, ...theatre.spots.top], 12), 130, .25)) {
    hydroidTuft(partAt(s[0], s[2]), [s[0], s[1] - .01, s[2]], [s[3], s[4], s[5]], random);
  }
  // Sea stars: on the sand pockets near the station and now and then on a boulder top.
  let stars = 0;
  for (let i = 0; i < 400 && stars < 9; i++) {
    const a = random() * 6.28, d = 1.5 + 9 * random();
    const x = centre.x + d * Math.cos(a), z = centre.z + d * Math.sin(a);
    if (!theatre.bare(x, z)) continue;
    const y = theatre.bed(x, z);
    seaStar(partAt(x, z), [x, y + .004, z], [0, 1, 0], random, random() < .6 ? 'cushion' : 'chip');
    stars++;
  }
  for (const s of pick(near(theatre.spots.top, 8), 3, 1)) seaStar(partAt(s[0], s[2]), [s[0], s[1], s[2]], [s[3], s[4], s[5]], random, 'cushion');
  const meshes = parts.map((b, i) => b.mesh(`darwin-bedlife-${i}`, scene, mat, root)).filter(Boolean);
  return { meshes, triangles: parts.reduce((s, b) => s + b.idx.length / 3, 0) };
}

/**
 * Los Túneles: urchins on the lava in the channels (pencil, green and white), sea stars on the rock and the sand.
 * Spots are vertices of the lava meshes under water, near where the tour stops.
 */
export function tunelesBedLife(scene, look, root, ground, centres, bedAt) {
  let seed = 7717;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const mat = material(look);
  const rockSpots = [], sandSpots = [];
  for (const m of ground) {
    const p = m.getVerticesData('position'), n = m.getVerticesData('normal');
    if (!p || !n) continue;
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1];
      if (y > -.7 || y < -4.2) continue;
      const x = p[i], z = p[i + 2];
      if (!centres.some((c) => Math.hypot(x - c.x, z - c.z) < c.r)) continue;
      const s = [x, y, z, n[i], n[i + 1], n[i + 2]];
      if (n[i + 1] > .9 && y < -1.4) sandSpots.push(s);
      else if (n[i + 1] > -.1) rockSpots.push(s);
    }
  }
  const pick = (list, count, spacing) => {
    const out = [];
    for (let i = 0; i < count * 30 && out.length < count && list.length; i++) {
      const s = list[Math.floor(random() * list.length)];
      if (out.some((o) => Math.hypot(o[0] - s[0], o[2] - s[2]) < spacing)) continue;
      out.push(s);
    }
    return out;
  };
  // Patches 20 m across, so only those in front of you are drawn.
  const parts = new Map();
  const partAt = (x, z) => {
    const k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
    if (!parts.has(k)) parts.set(k, builder());
    return parts.get(k);
  };
  for (const s of pick(rockSpots, 150, .35)) {
    const p = [s[0], s[1], s[2]], n = [s[3], s[4], s[5]], b = partAt(p[0], p[2]);
    const r = random();
    if (r < .4) pencilUrchin(b, p, n, random);
    else if (r < .85) spinyUrchin(b, p, n, random, false);
    else spinyUrchin(b, p, n, random, true);
  }
  for (const s of pick(sandSpots, 6, 3)) seaStar(partAt(s[0], s[2]), [s[0], s[1] + .004, s[2]], [s[3], s[4], s[5]], random, random() < .5 ? 'cushion' : 'chip');
  for (const s of pick(rockSpots.filter((s) => s[4] > .6), 8, 3)) seaStar(partAt(s[0], s[2]), [s[0], s[1], s[2]], [s[3], s[4], s[5]], random, 'chip');
  const list = [...parts.values()];
  const meshes = list.map((b, i) => b.mesh(`tuneles-bedlife-${i}`, scene, mat, root)).filter(Boolean);
  return { meshes, triangles: list.reduce((s, b) => s + b.idx.length / 3, 0) };
}

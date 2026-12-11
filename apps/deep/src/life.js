// The animals, built here from measurements and photographs (assets-src/deep/spec.md), at their real sizes. Their swimming,
// breathing and curling is worked out on the GPU. Units: metres.
import { Mesh, Quaternion, Vector3, Matrix, VertexData } from '@babylonjs/core';
import { SCREEN, WATER, seaMaterial } from './water.js';

const PI = Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Reads a list of [t, value...] as a curve. */
const curve = (list, t) => {
  let i = 1;
  while (i < list.length - 1 && list[i][0] < t) i++;
  const a = list[i - 1], b = list[i], k = smooth(0, 1, Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))));
  return a.slice(1).map((v, j) => mix(v, b[j + 1], k));
};
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Collects triangles. A vertex: place, colour (linear rgb + a), aux (what its shader needs). */
function builder() {
  const pos = [], col = [], aux = [], idx = [];
  return {
    pos, idx, col, aux,
    v(p, c, a = [0, 0, 0, 0]) { pos.push(p[0], p[1], p[2]); col.push(c[0], c[1], c[2], c[3] ?? 1); aux.push(...a); return pos.length / 3 - 1; },
    quad(a, b, c, d) { idx.push(a, b, c, a, c, d); },
    tri(a, b, c) { idx.push(a, b, c); },
    /** A skin over rings of points: ring(i) -> list of vertex ids. */
    skin(rings, closed = true) {
      for (let i = 0; i + 1 < rings.length; i++) {
        const A = rings[i], B = rings[i + 1], n = A.length;
        for (let j = 0; j < (closed ? n : n - 1); j++) this.quad(A[j], B[j], B[(j + 1) % n], A[(j + 1) % n]);
      }
    },
    sphere(c, r, color, a, seg = 8, squash = [1, 1, 1]) {
      const rings = [];
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * PI, ring = [];
        for (let j = 0; j < seg * 2; j++) {
          const ph = (j / (seg * 2)) * 2 * PI;
          ring.push(this.v([c[0] + Math.sin(th) * Math.cos(ph) * r * squash[0], c[1] + Math.cos(th) * r * squash[1], c[2] + Math.sin(th) * Math.sin(ph) * r * squash[2]], typeof color === 'function' ? color(th, ph) : color, a));
        }
        rings.push(ring);
      }
      this.skin(rings);
    },
    mesh(scene, name) {
      const m = new Mesh(name, scene), d = new VertexData(), nor = [];
      VertexData.ComputeNormals(pos, idx, nor);
      d.positions = pos; d.indices = idx; d.normals = nor; d.colors = col;
      d.applyToMesh(m);
      m.setVerticesData('aux', new Float32Array(aux), false, 4);
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = true;
      m.hasVertexAlpha = false;
      return m;
    },
  };
}

const vertex = (deform) => `
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec4 aux;
attribute vec4 inst;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
varying vec4 vC;
varying vec4 vA;
varying vec4 vI;
varying vec3 vHaze;
${WATER}
${deform}
void main() {
#include<instancesVertex>
  vec3 p = position, n = normal;
  move(p, n);
  vec4 w = finalWorld * vec4(p, 1.0);
  vP = w.xyz;
  vN = mat3(finalWorld) * n;
  vC = color;
  vA = aux;
  vI = inst;
  vec3 d = w.xyz - eye;
  float D = max(length(d), 0.01);
  vHaze = haze(d / D, D) + daylight(d / D) * (1.0 - exp(-D * 0.06));
  gl_Position = viewProjection * w;
}`;
const fragment = (skin = '', after = '') => `
varying vec3 vP;
varying vec3 vN;
varying vec4 vC;
varying vec4 vA;
varying vec4 vI;
varying vec3 vHaze;
uniform vec4 surface; // gloss, how much light goes through, shine of its own, fade
${WATER}
${SCREEN}
void main() {
  vec3 V = eye - vP;
  float D = length(V);
  V /= D;
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0) N = -N;
  vec3 albedo = vC.rgb;
  float gloss = surface.x, thin = surface.y, alpha = 1.0;
  vec3 own = vec3(0.0);
${skin}
  vec3 light = day[0] * (0.45 + 0.55 * N.y), shine = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    vec3 L;
    vec3 e = lampAt(i, vP, L);
    float nl = dot(N, L);
    light += e * (max(nl, 0.0) * (1.0 - thin * 0.5) + thin * (0.35 + 0.35 * nl * nl));
    vec3 H = normalize(L + V);
    shine += e * pow(max(dot(N, H), 0.0), 40.0) * max(sign(nl), 0.0);
  }
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 c = albedo * light * (1.0 + thin * rim) + shine * gloss;
  c = c * exp(-sigma * D) + own * glow * exp(-sigma * D) + vHaze * alpha;
${after}
  gl_FragColor = screen(c, alpha);
}`;

/** Makes the kind of animal: a mesh drawn many times over. place(i, position, rotation, scale), inst(i, a, b, c, d). */
function kind(scene, mesh, name, count, { deform, skin = '', after = '', surface = [0.1, 0, 0, 0], haze = 3, blend = false, stirs = false }) {
  const mat = seaMaterial(scene, name, { vertex: vertex(deform), fragment: fragment(skin, after), attributes: ['position', 'normal', 'color', 'aux', 'inst', 'world0', 'world1', 'world2', 'world3'], uniforms: ['surface'], haze, blend, stirs });
  mat.setArray4('surface', surface);
  mat.backFaceCulling = false;
  mesh.material = mat;
  const matrices = new Float32Array(count * 16), inst = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) Matrix.IdentityToRef(tmpM), tmpM.copyToArray(matrices, i * 16);
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
  mesh.thinInstanceSetBuffer('inst', inst, 4, false);
  mesh.doNotSyncBoundingInfo = true;
  const s = new Vector3();
  return {
    mesh, mat, count, inst,
    place(i, p, q, scale = 1) {
      s.setAll(scale);
      Matrix.ComposeToRef(s, q, p, tmpM);
      tmpM.copyToArray(matrices, i * 16);
    },
    set(i, a, b, c, d) { inst[i * 4] = a; inst[i * 4 + 1] = b; inst[i * 4 + 2] = c; inst[i * 4 + 3] = d; },
    moved() { mesh.thinInstanceBufferUpdated('matrix'); },
    changed() { mesh.thinInstanceBufferUpdated('inst'); },
    show(on) { mesh.setEnabled(on); },
  };
}
const tmpM = new Matrix();

// ------------------------------------------------------------------------------------------ the pearl octopus, crawling
const CRAWL = `
/** The middle line of arm k, s along it (0 to 1): out from under the head, down to the rock, rippling. */
vec3 line(float k, float s, float t) {
  float a = k * 0.7853982 + 0.39;
  float back = cos(a);                         // 1: an arm ahead, -1: behind
  float ph = t * 0.9 + k * 2.4;
  float reach = 0.27 + 0.05 * sin(t * 0.5 + k * 1.7) + 0.04 * back;
  float bend = (0.55 * sin(ph * 0.6) + 0.5 * (hashk(k) - 0.5)) * s * s + 0.16 * sin(s * 7.0 - ph * 1.6) * s;
  float curl = smoothstep(0.62, 1.0, s) * (1.6 + 0.9 * sin(ph * 0.5)) * (mod(k, 2.0) * 2.0 - 1.0);
  float ang = a + bend + curl * 0.5;
  float r = 0.018 + reach * s * (1.0 - 0.35 * smoothstep(0.65, 1.0, s));
  float lift = max(0.0, sin(ph)) * 0.030 * s * (1.0 - s) * 4.0;
  float y = 0.052 * (1.0 - smoothstep(0.0, 0.42, s)) + 0.010 + lift + 0.02 * smoothstep(0.8, 1.0, s);
  return vec3(sin(ang) * r, y, cos(ang) * r);
}`;
const CRAWL_MOVE = `
float hashk(float k) { return fract(sin(k * 12.9898 + inst.x * 7.0) * 43758.5453); }
${CRAWL}
void move(inout vec3 p, inout vec3 n) {
  float t = time + inst.x * 30.0;
  if (aux.w < 0.5) {
    // aux: along, round, which arm. position.x: the tube's width, position.yz: which way round it is
    float s = aux.x;
    vec3 c = line(aux.z, s, t), c1 = line(aux.z, min(s + 0.02, 1.0), t), c0 = line(aux.z, max(s - 0.02, 0.0), t);
    vec3 f = normalize(c1 - c0), side = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, side);
    vec3 o = side * cos(aux.y) + up * sin(aux.y);
    float flat_ = 1.0 + 0.5 * step(0.0, -sin(aux.y)) * 0.2;
    p = c + o * position.x * flat_;
    n = o;
  } else if (aux.w < 1.5) {
    float breath = pow(0.5 + 0.5 * sin(t * 1.0), 2.0);
    p += n * 0.005 * breath * smoothstep(0.02, -0.09, p.z);
    p.y += 0.004 * sin(t * 0.45);
  } else {
    // the web between the arms
    float s = aux.x, u = fract(aux.z);
    float k0 = floor(aux.z), k1 = mod(k0 + 1.0, 8.0);
    vec3 a = line(k0, s, t), b = line(k1, s, t);
    p = mix(a, b, u);
    float sag = 4.0 * u * (1.0 - u);
    p.xz *= 1.0 - 0.42 * sag * s * 2.2;
    p.y -= 0.004 * sag - 0.006;
    n = vec3(0.0, 1.0, 0.0);
  }
}`;
export function createCrawler(scene) {
  const b = builder(), seg = 8, n = 30;
  const top = [0.085, 0.060, 0.080], low = [0.17, 0.14, 0.16];
  for (let k = 0; k < 8; k++) {
    const rings = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n, r = mix(0.0175, 0.0018, Math.pow(s, 0.8)), ring = [];
      for (let j = 0; j < seg; j++) {
        const g = (j / seg) * 2 * PI, under = smooth(0.1, -0.5, Math.sin(g));
        ring.push(b.v([r, Math.cos(g), Math.sin(g)], [0, 1, 2].map((q) => mix(top[q], low[q], under)), [s, g, k, 0]));
      }
      rings.push(ring);
    }
    b.skin(rings);
    // the web
    const W = [];
    for (let i = 0; i <= 8; i++) {
      const row = [], s = (i / 8) * 0.34;
      for (let j = 0; j <= 4; j++) row.push(b.v([0, 0, 0], [0.115, 0.085, 0.115], [s, 0, k + Math.min(j / 4, 0.999), 2]));
      W.push(row);
    }
    b.skin(W, false);
  }
  // head and mantle: a smooth bag held up behind, with two big dark eyes
  const rings = [], M = 26, seg2 = 18;
  const prof = [[0, 0.006, 0.006], [0.10, 0.026, 0.024], [0.26, 0.036, 0.031], [0.38, 0.033, 0.029], [0.55, 0.050, 0.044], [0.78, 0.058, 0.050], [0.92, 0.042, 0.038], [1, 0.003, 0.003]];
  for (let i = 0; i <= M; i++) {
    const t = i / M, [w, h] = curve(prof, t), z = mix(0.045, -0.150, t), y = 0.060 + 0.052 * smooth(0.15, 0.8, t), ring = [];
    for (let j = 0; j < seg2; j++) {
      const g = (j / seg2) * 2 * PI, m = 0.92 + 0.1 * Math.sin(g * 3 + t * 14) * Math.sin(t * 23 + g) + 0.1 * Math.sin(g);
      ring.push(b.v([Math.cos(g) * w, y + Math.sin(g) * h, z], [0.10 * m * m, 0.07 * m * m, 0.095 * m * m], [t, g, 0, 1]));
    }
    rings.push(ring);
  }
  b.skin(rings);
  for (const s of [-1, 1]) {
    b.sphere([s * 0.029, 0.088, 0.002], 0.0135, [0.11, 0.09, 0.11], [0, 0, 0, 1], 7, [0.9, 1, 1]);
    b.sphere([s * 0.0345, 0.0905, 0.005], 0.0095, [0.008, 0.008, 0.012], [0, 0, 1, 1], 7);
  }
  const mesh = b.mesh(scene, 'crawler');
  return kind(scene, mesh, 'deepCrawl', 1, {
    deform: CRAWL_MOVE, surface: [0.05, 0.06, 0, 0],
    skin: `
  if (vA.w < 0.5) {
    float under = smoothstep(-0.25, -0.6, sin(vA.y));
    vec2 cell = vec2(fract(vA.x * 34.0) - 0.5, abs(sin(vA.y + 1.5708)) - 0.35);
    float cup = smoothstep(0.42, 0.28, length(cell * vec2(1.0, 1.3))) * smoothstep(0.5, 0.15, fwidth(vA.x * 34.0));
    albedo = mix(albedo, vec3(0.36, 0.33, 0.35), under * (0.35 + 0.5 * cup));
  }
  vec3 mq = vA.w > 0.5 ? vec3(vA.x * 9.0, vA.y * 1.5, vA.z) : vec3(vA.x * 14.0, vA.y, vA.z * 3.0);
  float m = sin(mq.x * 2.1 + sin(mq.y * 2.3 + mq.z) * 1.8) * sin(mq.y * 3.1 + sin(mq.x * 1.7) * 2.0) + 0.5 * sin(mq.x * 7.3 + mq.y * 4.0) * sin(mq.y * 8.1 - mq.x * 5.0);
  albedo *= 0.8 + 0.35 * m;
  N = normalize(N + vec3(sin(mq.x * 9.0 + mq.y * 5.0), sin(mq.y * 11.0), sin(mq.x * 13.0 - mq.y * 3.0)) * 0.12);
  if (vA.w > 0.5 && vA.w < 1.5 && vA.z > 0.5) gloss = 0.9;`,
  });
}

// ------------------------------------------------------------------------------------------ fish
const SWIM = `
void move(inout vec3 p, inout vec3 n) {
  // aux.x: along the body, 0 nose to 1 tail. The wave grows towards the tail.
  float s = aux.x, t = time * inst.z + inst.x * 20.0;
  float amp = inst.w * (0.10 * s * s + 0.015);
  float a = s * 6.2 - t;
  p.x += amp * sin(a) + aux.y * sin(t * 0.7 + aux.z) * 0.35;
  float d = amp * 6.2 * cos(a);
  n.z += d * n.x * 0.6;
  n = normalize(n);
}`;
function fish({ L, prof, color, seg = 16, n = 40, eye, fins }) {
  const b = builder(), rings = [];
  const at = (t) => { const [w, up, dn, yc] = curve(prof, t); return { w: w * L, up: up * L, dn: dn * L, yc: yc * L, z: (0.35 - t) * L }; };
  for (let i = 0; i <= n; i++) {
    const t = i / n, f = at(t), ring = [];
    for (let j = 0; j < seg; j++) {
      const g = (j / seg) * 2 * PI, c = Math.cos(g), s = Math.sin(g);
      const x = Math.sign(c) * Math.pow(Math.abs(c), 0.9) * f.w;
      ring.push(b.v([x, f.yc + s * (s > 0 ? f.up : f.dn), f.z], color(t, s, g), [t, 0, 0, 0]));
    }
    rings.push(ring);
  }
  b.skin(rings);
  for (const s of [-1, 1]) {
    const f = at(eye.t);
    const c = [s * f.w * 0.86, f.yc + eye.y * L, f.z];
    b.sphere(c, eye.r * L, eye.rim, [eye.t, 0, 0, 1], 7, [0.55, 1, 1]);
    b.sphere([c[0] + s * eye.r * L * 0.22, c[1], c[2]], eye.r * L * 0.72, eye.color, [eye.t, 0, 1, 1], 7, [0.55, 1, 1]);
  }
  // fins: a run of rays from the body outwards, on the midline or (pectorals) on the sides
  for (const fin of fins) {
    const rows = [], N = fin.n ?? 12;
    for (let i = 0; i <= N; i++) {
      const u = i / N, t = mix(fin.from, fin.to, u), f = at(Math.min(t, 1)), row = [];
      const tall = curve(fin.shape, u)[0] * L, sweep = (fin.sweep ?? 0) * tall;
      for (let j = 0; j <= 3; j++) {
        const v = j / 3;
        const m = fin.color ?? color(t, 0, 0);
        const shade = m.map((x) => x * mix(0.9, 0.6, v) * (0.9 + 0.1 * ((i % 2) * 2 - 1)));
        if (fin.side) row.push(b.v([fin.side * (f.w * 0.95 + v * tall * 0.75), f.yc + (fin.y ?? 0) * L - v * tall * 0.35, f.z - u * 0.02 * L - sweep * v], shade, [t, v * tall * fin.side, fin.phase ?? 0, 0]));
        else if (fin.below) row.push(b.v([0, f.yc - f.dn * 0.9 - v * tall, f.z - sweep * v], shade, [t, v * 0.004, 0, 0]));
        else row.push(b.v([0, f.yc + f.up * 0.9 + v * tall, f.z - sweep * v], shade, [t, v * 0.004, 0, 0]));
      }
      rows.push(row);
    }
    b.skin(rows, false);
  }
  return b;
}
const EYE = `if (vA.w > 0.5) { gloss = 0.8; if (vA.z < 0.5) own = vec3(0.0); }`;

/** Rattails (Coryphaenoides): the common big fish of the deep sea floor, 60 to 90 cm, all head and a tail like a whip. */
export function createRattails(scene, count) {
  const b = fish({
    L: 0.72,
    //      t    half width, above, below, middle
    prof: [[0, 0.006, 0.006, 0.006, 0.0], [0.035, 0.026, 0.020, 0.022, 0.002], [0.10, 0.044, 0.050, 0.044, 0.004], [0.18, 0.052, 0.070, 0.056, 0.0], [0.26, 0.046, 0.068, 0.060, -0.002], [0.38, 0.030, 0.048, 0.044, 0.002], [0.6, 0.014, 0.025, 0.022, 0.008], [0.85, 0.005, 0.009, 0.008, 0.012], [1, 0.0015, 0.002, 0.002, 0.014]],
    color(t, s) {
      const m = 0.85 + 0.15 * Math.sin(t * 190) * Math.sin(s * 14);            // scales, barely
      const base = [0.125, 0.112, 0.105], belly = [0.085, 0.083, 0.10], head = [0.085, 0.075, 0.072];
      const k = smooth(0.2, 0.08, t), l = smooth(0.1, -0.7, s) * smooth(0.45, 0.25, t);
      return base.map((x, i) => mix(mix(x, head[i], k), belly[i], l) * m * mix(1, 0.6, smooth(0.5, 1, t)));
    },
    eye: { t: 0.088, y: 0.022, r: 0.023, rim: [0.16, 0.15, 0.13], color: [0.02, 0.035, 0.05] },
    fins: [
      { from: 0.19, to: 0.255, shape: [[0, 0.02], [0.25, 0.115], [1, 0.03]], sweep: 0.5, color: [0.05, 0.045, 0.045], n: 7 },
      { from: 0.36, to: 1.0, shape: [[0, 0.004], [0.3, 0.016], [1, 0.004]], color: [0.06, 0.055, 0.055], n: 24 },
      { from: 0.29, to: 1.0, shape: [[0, 0.01], [0.12, 0.040], [0.6, 0.02], [1, 0.004]], below: true, sweep: 0.25, color: [0.055, 0.05, 0.055], n: 28 },
      { from: 0.20, to: 0.23, shape: [[0, 0.07], [0.5, 0.12], [1, 0.08]], side: 1, sweep: 0.9, color: [0.06, 0.055, 0.055], n: 5 },
      { from: 0.20, to: 0.23, shape: [[0, 0.07], [0.5, 0.12], [1, 0.08]], side: -1, sweep: 0.9, color: [0.06, 0.055, 0.055], n: 5 },
    ],
  });
  return swimmers(kind(scene, b.mesh(scene, 'rattail'), 'deepFish', count, { deform: SWIM, skin: EYE, surface: [0.07, 0, 0, 0] }), count);
}

/** Sablefish (Anoplopoma fimbria): smooth, dark, 60 cm; common off California where the whale lies. */
export function createSablefish(scene, count) {
  const b = fish({
    L: 0.62,
    prof: [[0, 0.004, 0.005, 0.005, -0.004], [0.05, 0.024, 0.026, 0.026, -0.002], [0.13, 0.044, 0.050, 0.048, 0.0], [0.28, 0.058, 0.074, 0.070, 0.0], [0.45, 0.052, 0.068, 0.064, 0.0], [0.68, 0.028, 0.038, 0.036, 0.0], [0.86, 0.010, 0.018, 0.018, 0.0], [0.93, 0.007, 0.024, 0.024, 0.0], [1, 0.001, 0.004, 0.004, 0.0]],
    color(t, s) {
      const back = [0.030, 0.034, 0.036], belly = [0.17, 0.17, 0.165], k = smooth(0.35, -0.75, s), m = 0.88 + 0.12 * Math.sin(t * 80 + s * 9) * Math.sin(s * 23 + t * 31);
      return back.map((x, i) => mix(x, belly[i], k) * m);
    },
    eye: { t: 0.075, y: 0.018, r: 0.0145, rim: [0.045, 0.045, 0.035], color: [0.008, 0.01, 0.012] },
    fins: [
      { from: 0.33, to: 0.52, shape: [[0, 0.03], [0.2, 0.062], [1, 0.008]], sweep: 0.4, color: [0.03, 0.032, 0.034] },
      { from: 0.63, to: 0.80, shape: [[0, 0.02], [0.2, 0.055], [1, 0.008]], sweep: 0.5, color: [0.03, 0.032, 0.034] },
      { from: 0.63, to: 0.80, shape: [[0, 0.02], [0.2, 0.05], [1, 0.008]], below: true, sweep: 0.5, color: [0.05, 0.05, 0.05] },
      { from: 0.92, to: 0.97, shape: [[0, 0.10], [1, 0.02]], sweep: 1.0, color: [0.03, 0.032, 0.034], n: 6 },
      { from: 0.92, to: 0.97, shape: [[0, 0.10], [1, 0.02]], below: true, sweep: 1.0, color: [0.04, 0.042, 0.044], n: 6 },
      { from: 0.22, to: 0.25, shape: [[0, 0.07], [0.5, 0.11], [1, 0.07]], side: 1, sweep: 1.1, y: -0.02, color: [0.03, 0.032, 0.034], n: 5 },
      { from: 0.22, to: 0.25, shape: [[0, 0.07], [0.5, 0.11], [1, 0.07]], side: -1, sweep: 1.1, y: -0.02, color: [0.03, 0.032, 0.034], n: 5 },
    ],
  });
  return swimmers(kind(scene, b.mesh(scene, 'sablefish'), 'deepFish', count, { deform: SWIM, skin: EYE, surface: [0.16, 0, 0, 0] }), count);
}

/** Lanternfish: 8 cm, with rows of little blue lamps along the belly. */
export function createLanternfish(scene, count) {
  const b = fish({
    L: 0.085, seg: 10, n: 18,
    prof: [[0, 0.02, 0.03, 0.03, 0], [0.12, 0.055, 0.085, 0.085, 0], [0.3, 0.065, 0.105, 0.105, 0], [0.7, 0.03, 0.05, 0.05, 0], [0.9, 0.012, 0.028, 0.028, 0], [1, 0.004, 0.01, 0.01, 0]],
    color(t, s) { const k = smooth(0.4, -0.6, s); return [mix(0.05, 0.30, k), mix(0.06, 0.32, k), mix(0.075, 0.36, k)]; },
    eye: { t: 0.11, y: 0.02, r: 0.048, rim: [0.25, 0.25, 0.22], color: [0.01, 0.01, 0.015] },
    fins: [
      { from: 0.93, to: 0.98, shape: [[0, 0.11], [1, 0.02]], sweep: 0.9, color: [0.05, 0.05, 0.06], n: 3 },
      { from: 0.93, to: 0.98, shape: [[0, 0.11], [1, 0.02]], below: true, sweep: 0.9, color: [0.05, 0.05, 0.06], n: 3 },
    ],
  });
  return swimmers(kind(scene, b.mesh(scene, 'lanternfish'), 'deepLantern', count, {
    deform: SWIM, surface: [0.5, 0, 0, 0],
    skin: `if (vA.w < 0.5) { float dots = smoothstep(0.35, 0.1, abs(fract(vA.x * 11.0) - 0.5)) * smoothstep(-0.55, -0.8, N.y) * step(vA.x, 0.85); own = vec3(0.06, 0.4, 1.0) * dots * 0.5; }`,
  }), count);
}

/** Gives fish somewhere to go: slow rounds, never quite the same. */
function swimmers(k, count) {
  const p = new Vector3(), q = new Quaternion(), ahead = new Vector3();
  let paths = [];
  const point = (s, t, out) => {
    const a = s.phase + t * s.turn;
    const r = s.r * (1 + 0.22 * Math.sin(a * 2.3 + s.phase * 5));
    out.set(s.c[0] + Math.cos(a) * r, s.c[1] + Math.sin(t * 0.13 + s.phase * 9) * (s.rise ?? 0.15), s.c[2] + Math.sin(a) * r * (s.oval ?? 0.75));
    return out;
  };
  return {
    ...k,
    /** paths: [{ c: [x, y, z], r, speed (m/s, + or -), phase, size, rise }] */
    along(list) {
      paths = list.map((s, i) => ({ phase: i * 2.1, size: 1, ...s, turn: s.speed / s.r }));
      paths.forEach((s, i) => k.set(i, hash(i + 2), 0, s.beat ?? 3.2, (s.sway ?? 1) * 0.55));
      k.mesh.thinInstanceCount = Math.min(count, paths.length);
      k.changed();
    },
    update(t) {
      paths.forEach((s, i) => {
        if (i >= count) return;
        point(s, t, p);
        point(s, t + Math.sign(s.turn) * 0 + 0.4, ahead);
        ahead.subtractInPlace(p);
        const yaw = Math.atan2(ahead.x, ahead.z), pitch = -Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z));
        Quaternion.RotationYawPitchRollToRef(yaw, pitch - (s.down ?? 0), 0, q);
        k.place(i, p, q, s.size);
      });
      k.moved();
    },
  };
}

/** Eelpouts (Thermarces): the white fish that lie about among the tubeworms. 35 cm. */
export function createEelpouts(scene, count) {
  const b = fish({
    L: 0.36, n: 34,
    prof: [[0, 0.010, 0.010, 0.010, 0], [0.04, 0.034, 0.026, 0.026, 0], [0.12, 0.048, 0.040, 0.040, 0], [0.22, 0.046, 0.046, 0.048, 0], [0.4, 0.038, 0.044, 0.046, 0], [0.7, 0.022, 0.032, 0.032, 0], [0.92, 0.008, 0.014, 0.014, 0], [1, 0.002, 0.003, 0.003, 0]],
    color(t, s) { const m = 0.9 + 0.1 * Math.sin(t * 37 + s * 5), k = smooth(0.15, 0.4, Math.sin(t * 17 + s * 2)); return [0.23 * m, (0.19 - 0.02 * k) * m, (0.175 - 0.03 * k) * m]; },
    eye: { t: 0.085, y: 0.026, r: 0.012, rim: [0.5, 0.46, 0.44], color: [0.02, 0.02, 0.03] },
    fins: [
      { from: 0.24, to: 1.0, shape: [[0, 0.006], [0.3, 0.024], [1, 0.012]], color: [0.17, 0.13, 0.12], n: 24 },
      { from: 0.40, to: 1.0, shape: [[0, 0.006], [0.3, 0.02], [1, 0.012]], below: true, color: [0.17, 0.13, 0.12], n: 20 },
      { from: 0.19, to: 0.23, shape: [[0, 0.06], [0.5, 0.10], [1, 0.06]], side: 1, sweep: 0.8, y: -0.015, color: [0.17, 0.13, 0.12], n: 5 },
      { from: 0.19, to: 0.23, shape: [[0, 0.06], [0.5, 0.10], [1, 0.06]], side: -1, sweep: 0.8, y: -0.015, color: [0.17, 0.13, 0.12], n: 5 },
    ],
  });
  return swimmers(kind(scene, b.mesh(scene, 'eelpout'), 'deepFish', count, { deform: SWIM, skin: EYE, surface: [0.10, 0.2, 0, 0] }), count);
}

/** Giant tubeworms (Riftia): a white tube, a red plume of gill that pulls in when touched. */
export function createWorms(scene, list) {
  const b = builder(), S = 6, N = 5;
  const rings = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, r = mix(0.0085, 0.0145, t) + (i === N ? 0.002 : 0), dirt = smooth(0.75, 0.05, t), dark = mix(0.16, 1, smooth(0.05, 0.8, t));
    rings.push(Array.from({ length: S }, (_, j) => { const g = (j / S) * 2 * PI; return b.v([Math.cos(g) * r, t, Math.sin(g) * r], [mix(0.27, 0.14, dirt) * dark, mix(0.25, 0.105, dirt) * dark, mix(0.21, 0.065, dirt) * dark], [t, g, 0, 0]); }));
  }
  b.skin(rings);
  // the plume: a thick feather, its two halves pressed together, with a pale tip between them
  const P = [[0, 0.011], [0.10, 0.016], [0.3, 0.025], [0.55, 0.027], [0.78, 0.021], [0.92, 0.012], [1, 0.003]], H = 0.15, sides = 12, rows = 6, pl = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, r = curve(P, t)[0];
    pl.push(Array.from({ length: sides }, (_, j) => {      // folded like a feather: gill leaves standing out all round
      const g = (j / sides) * 2 * PI, out = j % 2 ? 1 : 0.74, lop = 1 + 0.10 * Math.sin(j * 5 + i * 1.7);
      const c = j % 2 ? 1 : 0.35, pale = t > 0.9 ? 0.06 : 0;
      return b.v([Math.cos(g) * r * out * lop, t * H * (1 + 0.04 * Math.sin(j * 3)), Math.sin(g) * r * 0.62 * out], [0.135 * c + pale, 0.006 * c + pale * 0.4, 0.007 * c + pale * 0.3], [t, g, 0, 1]);
    }));
  }
  b.skin(pl);
  const k = kind(scene, b.mesh(scene, 'worms'), 'deepWorm', list.length, {
    deform: `
void move(inout vec3 p, inout vec3 n) {
  float len = inst.z, t = time * 0.5 + inst.x * 40.0;
  float s = aux.w < 0.5 ? aux.x : 1.0;
  if (aux.w < 0.5) p.y *= len;
  else {
    float in_ = inst.y;
    p.xz *= 1.0 - 0.62 * in_;
    float a = sin(t * 1.3 + aux.x * 2.0) * 0.010 * aux.x;
    p.x += a;
    p.y += len - in_ * 0.146 - 0.004;
  }
  // bent by its own growing, and moving a little with the water
  float h = p.y;
  float bend = (fract(inst.x * 17.3) - 0.5) * 0.7;
  p.x += 0.02 * sin(h * 9.0 + inst.x * 60.0) * h;
  p.z += 0.02 * cos(h * 8.0 + inst.x * 90.0) * h;
  p.x += bend * h * h + 0.012 * sin(t) * h;
  p.z += (fract(inst.x * 31.7) - 0.5) * 0.6 * h * h + 0.010 * cos(t * 0.8) * h;
}`,
    skin: `
  if (vA.w > 0.5) {
    float q = vA.x * 17.0 + abs(fract(vA.y * 2.546) - 0.5) * 5.0, px = fwidth(q);
    albedo *= 0.85 + 0.4 * sin(q * 6.2832) * smoothstep(0.5, 0.15, px);
    thin = 0.5; gloss = 0.008;
  } else {
    float px = fwidth(vA.x) * 26.0;
    albedo *= 0.75 + 0.2 * sin(vA.x * 9.0 + vI.x * 50.0) * sin(vA.y * 2.0 + vA.x * 5.0 + vI.x * 90.0) + 0.06 * sin(vA.x * 26.0 * 6.2832) * smoothstep(0.5, 0.15, px);
  }`,
    surface: [0.06, 0.08, 0, 0], haze: 1,
  });
  const up = new Vector3(), q = new Quaternion(), spin = new Quaternion(), p = new Vector3();
  const tips = list.map(([x, y, z, nx, ny, nz, len, seed], i) => {
    up.set(nx, ny, nz).normalize();
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up, q);
    Quaternion.RotationAxisToRef(Vector3.UpReadOnly, seed * 40, spin);
    q.multiplyInPlace(spin);
    k.place(i, p.set(x, y - 0.03, z), q, 0.9 + 0.35 * hash(i));
    k.set(i, seed, 0, len, 0);
    return [x + nx * len, y + ny * len + 0.08, z + nz * len];
  });
  k.moved(); k.changed();
  const want = new Float32Array(list.length);
  return {
    ...k, tips,
    /** Something moving close by makes them pull in. */
    update(dt, hands) {
      let any = false;
      tips.forEach((t, i) => {
        want[i] = Math.max(0, want[i] - dt / 5);
        for (const h of hands) {
          const d = Math.hypot(h.pos.x - t[0], h.pos.y - t[1], h.pos.z - t[2]);
          if (d < 0.3 && (h.stir > 0.12 || d < 0.14)) want[i] = 1;
        }
        const was = k.inst[i * 4 + 1], goal = want[i] > 0.35 ? 1 : 0, now = was + (goal - was) * (1 - Math.exp(-dt * (goal ? 14 : 1.1)));
        if (Math.abs(now - was) > 5e-4) { k.inst[i * 4 + 1] = now; any = true; }
      });
      if (any) k.changed();
    },
  };
}

/** Vent crabs (Bythograea): white, blind, as wide as a hand. */
export function createCrabs(scene, list) {
  const b = builder(), white = [0.22, 0.20, 0.175], joint = [0.16, 0.12, 0.09];
  b.sphere([0, 0.030, 0], 0.030, (th, ph) => { const m = 0.9 + 0.1 * Math.sin(ph * 7) * Math.sin(th * 9); return white.map((x) => x * m); }, [0, 0, 0, 0], 12, [1.42, 0.48, 1]);
  const limb = (pts, r0, r1, a) => {
    const rings = pts.map((p, i) => { const r = mix(r0, r1, i / (pts.length - 1)); return Array.from({ length: 6 }, (_, j) => { const g = (j / 6) * 2 * PI; return b.v([p[0] + Math.cos(g) * r * 0.5, p[1] + Math.sin(g) * r, p[2] + Math.cos(g) * r], i % 2 ? joint : white, a); }); });
    b.skin(rings);
  };
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = 0.018 - k * 0.014, fan = 0.030 - k * 0.026, a = [1, k, s, 1];
      limb([[s * 0.034, 0.026, z], [s * 0.056, 0.044, z + fan * 0.5], [s * 0.078, 0.034, z + fan], [s * 0.094, 0.003, z + fan * 1.3]], 0.0055, 0.0015, a);
    }
    const a = [1, 9, s, 1];
    limb([[s * 0.030, 0.028, 0.022], [s * 0.052, 0.032, 0.044], [s * 0.040, 0.030, 0.066]], 0.007, 0.010, a);
    limb([[s * 0.040, 0.030, 0.064], [s * 0.034, 0.033, 0.080], [s * 0.016, 0.034, 0.092]], 0.011, 0.0025, a);
    limb([[s * 0.036, 0.024, 0.068], [s * 0.026, 0.024, 0.080], [s * 0.014, 0.028, 0.090]], 0.006, 0.002, a);
  }
  const k = kind(scene, b.mesh(scene, 'crab'), 'deepCrab', list.length, {
    deform: `
void move(inout vec3 p, inout vec3 n) {
  float t = time + inst.x * 30.0;
  float go = smoothstep(0.2, 0.6, sin(t * 0.5));
  if (aux.w > 0.5 && aux.y < 8.0) p.y += 0.006 * max(0.0, sin(t * 9.0 + aux.y * 1.7 + aux.z * 1.5)) * go * smoothstep(0.04, 0.08, abs(p.x));
  if (aux.y > 8.0) { p.z -= 0.006 * max(0.0, sin(t * 2.1 + aux.z)); p.y -= 0.010 * max(0.0, sin(t * 2.1 + aux.z)) * smoothstep(0.04, 0.09, p.z); }
  p.x += 0.02 * sin(t * 0.5);
}`,
    surface: [0.10, 0.1, 0, 0],
  });
  const q = new Quaternion(), up = new Vector3(), p = new Vector3(), spin = new Quaternion();
  list.forEach(([x, y, z, nx, ny, nz, size], i) => {
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up.set(nx, ny, nz).normalize(), q);
    Quaternion.RotationAxisToRef(Vector3.UpReadOnly, hash(i + 3) * 6.28, spin);
    k.place(i, p.set(x, y, z), q.multiplyInPlace(spin), size);
    k.set(i, hash(i), 0, 0, 0);
  });
  k.moved(); k.changed();
  return k;
}

// ------------------------------------------------------------------------------------------ in the dark on the way down
/** Atolla, the crown jelly: 15 cm, blood red. Touched, a wheel of blue light runs round its rim. */
export function createAtolla(scene, count) {
  const b = builder(), N = 44;
  const prof = [[0, 0.020], [0.010, 0.0198], [0.024, 0.0185], [0.036, 0.0165], [0.044, 0.0105], [0.048, 0.0065], [0.052, 0.0095], [0.058, 0.0085], [0.066, 0.000], [0.073, -0.012], [0.076, -0.022]];
  const ring = (r, y, color, a) => Array.from({ length: N }, (_, j) => { const g = (j / N) * 2 * PI, lap = r > 0.06 ? 1 + 0.035 * Math.cos(g * 22) : 1; return b.v([Math.cos(g) * r * lap, y, Math.sin(g) * r * lap], color, [r / 0.076, g, 0, a]); });
  b.skin(prof.map(([r, y], i) => ring(Math.max(r, 0.0005), y, i < 4 ? [0.11, 0.012, 0.010] : i < 7 ? [0.07, 0.008, 0.008] : [0.16, 0.020, 0.018], 0)));
  b.skin([[0.074, -0.020], [0.060, -0.006], [0.030, 0.002], [0.010, -0.012], [0.004, -0.020]].map(([r, y]) => ring(r, y, [0.10, 0.008, 0.008], 0)));
  for (let k = 0; k < 22; k++) {                   // tentacles: one far longer than the rest
    const g = ((k + 0.5) / 22) * 2 * PI, long = k === 5 ? 0.55 : 0.12 + 0.07 * hash(k), n = k === 5 ? 34 : 16, rings = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, r = mix(0.0026, 0.0008, t) * (k === 5 ? 1.3 : 1), out = 0.070 + t * long * 0.45 * (k === 5 ? 0.6 : 1), y = -0.012 - t * long * 0.85;
      rings.push(Array.from({ length: 5 }, (_, j) => { const h = (j / 5) * 2 * PI; return b.v([Math.cos(g) * out - Math.sin(g) * Math.cos(h) * r, y + Math.sin(h) * r, Math.sin(g) * out + Math.cos(g) * Math.cos(h) * r], [0.17, 0.03, 0.025], [1 + t, g, k, 1]); }));
    }
    b.skin(rings);
  }
  return kind(scene, b.mesh(scene, 'atolla'), 'deepAtolla', count, {
    deform: `
void move(inout vec3 p, inout vec3 n) {
  float t = time * 0.9 + inst.x * 9.0;
  float beat = pow(0.5 + 0.5 * sin(t), 4.0);
  if (aux.w < 0.5) {
    float k = smoothstep(0.55, 1.0, aux.x);
    p.xz *= 1.0 - 0.22 * k * beat;
    p.y -= 0.010 * k * beat;
  } else {
    float s = aux.x - 1.0;
    float late = pow(0.5 + 0.5 * sin(t - s * 2.2), 3.0);
    p.xz *= 1.0 - 0.3 * late * (1.0 - s * 0.4);
    p += vec3(sin(t * 0.7 + aux.z + s * 5.0), 0.0, cos(t * 0.6 + aux.z * 1.7 + s * 5.0)) * 0.035 * s;
  }
}`,
    skin: `
  float run = fract(vA.y / 6.28318 * 2.0 - time * 1.3 + vI.x);
  own = vec3(0.05, 0.42, 1.0) * (0.3 + pow(run, 4.0) * 3.2) * vI.y * (vA.w < 0.5 ? 0.06 + 0.5 * pow(1.0 - abs(dot(N, V)), 2.0) + smoothstep(0.72, 0.95, vA.x) : 0.5 * smoothstep(1.6, 1.0, vA.x));`,
    surface: [0.35, 0.35, 0, 0],
  });
}

/** A siphonophore: a colony of thousands, strung out like a rope of glass beads, metres long. */
export function createSiphonophore(scene, length = 7) {
  const b = builder();
  const path = (t) => [Math.sin(t * 5.2) * 0.9 * (0.4 + t), (t - 0.5) * -1.5 + Math.sin(t * 8) * 0.16, Math.cos(t * 4.4) * 1.1 + (t - 0.5) * length * 0.45];
  const n = 260, stem = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = path(t);
    stem.push(Array.from({ length: 6 }, (_, j) => { const g = (j / 6) * 2 * PI; return b.v([c[0] + Math.cos(g) * 0.004, c[1] + Math.sin(g) * 0.004, c[2]], [0.45, 0.30, 0.22], [t, 0, 0, 0]); }));
  }
  b.skin(stem);
  for (let i = 0; i < 330; i++) {
    const t = i < 40 ? (i / 40) * 0.06 : 0.06 + ((i - 40) / 290) * 0.94, c = path(t), a = i * 2.4, r = i < 40 ? 0.020 : 0.008 + 0.008 * hash(i);
    const o = [c[0] + Math.cos(a) * r * 1.2, c[1] + Math.sin(a) * r * 1.2, c[2]];
    b.sphere(o, r, [0.50, 0.50, 0.50], [t, 1, i, 1], 5, [0.8, 1.1, 1]);
    if (i % 3 === 0 && i > 40) b.sphere([c[0], c[1] - 0.012, c[2]], 0.005, [0.75, 0.30, 0.08], [t, 2, i, 1], 4);
  }
  return kind(scene, b.mesh(scene, 'siphonophore'), 'deepSiph', 1, {
    deform: `
void move(inout vec3 p, inout vec3 n) {
  float t = time * 0.25 + inst.x;
  p += vec3(sin(t + aux.x * 7.0), 0.6 * sin(t * 0.8 + aux.x * 9.0), cos(t * 0.9 + aux.x * 6.0)) * 0.10;
}`,
    skin: `
  float wave = pow(fract(vA.x * 0.9 - time * 0.16), 5.0);
  own = vec3(0.04, 0.46, 0.95) * (0.2 + 2.0 * wave) * vI.y * (vA.y > 0.5 && vA.y < 1.5 ? 1.0 : 0.15);
  alpha = vA.w > 0.5 && vA.y < 1.5 ? 0.20 + 0.75 * pow(1.0 - abs(dot(N, V)), 1.6) : 0.9;
  alpha = min(1.0, alpha + wave * glow * vI.y * 0.5);`,
    surface: [0.6, 0.7, 0, 0], blend: true,
  });
}
export { hash, smooth };

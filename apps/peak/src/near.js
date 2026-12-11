// What stands near you: prayer flags and scarves on the top, the ropes, the tents and bottles on the South Col, cairns.
// All drawn here. Everything on this mountain moves and is replaced each year, so none of it is a copy of a real one.
import { Mesh, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { AIR } from './air.js';
import { DEPTH, ORDER } from './depth.js';
import { LIGHT, outdoor } from './land.js';

const BLUE = [0.035, 0.12, 0.42], WHITE = [0.74, 0.74, 0.72], RED = [0.50, 0.035, 0.04], GREEN = [0.04, 0.26, 0.10], YELLOW = [0.72, 0.46, 0.05];
const FLAGS = [BLUE, WHITE, RED, GREEN, YELLOW];
const V = (x, y, z) => new Vector3(x, y, z);

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Gathers triangles: position, normal, colour (and how loose it hangs), uv (x < 0: not cloth; y: how rough). */
function pile() {
  const p = [], n = [], c = [], u = [], ix = [];
  const o = {
    get count() { return p.length / 3; },
    v(pos, nor, col, loose, uv) { p.push(pos.x, pos.y, pos.z); n.push(nor.x, nor.y, nor.z); c.push(col[0], col[1], col[2], loose); u.push(uv[0], uv[1]); return p.length / 3 - 1; },
    tri(a, b, d) { ix.push(a, b, d); },
    quad(a, b, d, e) { ix.push(a, b, d, a, d, e); },
    /** A sheet of cloth: at(s, t) gives its points, loose(s, t) how far the wind moves it. */
    cloth(at, loose, col, nx, ny, print = true) {
      const base = o.count, e = 0.01;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const s = i / nx, t = j / ny, q = at(s, t), N = Vector3.Cross(at(s + e, t).subtract(q), at(s, t + e).subtract(q)).normalize();
        o.v(q, N, col, loose(s, t), print ? [s, t] : [s * 0.001 + 2, t]);
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = base + j * (nx + 1) + i; o.quad(k, k + 1, k + nx + 2, k + nx + 1); }
    },
    /** A tube between two points. */
    tube(a, b, ra, rb, col, rough = 0.2, sides = 8, caps = true) {
      const ax = b.subtract(a).normalize(), s = Math.abs(ax.y) < 0.9 ? Vector3.Cross(ax, V(0, 1, 0)).normalize() : V(1, 0, 0), t = Vector3.Cross(ax, s);
      const base = o.count;
      for (let i = 0; i <= sides; i++) {
        const w = (i / sides) * Math.PI * 2, d = s.scale(Math.cos(w)).add(t.scale(Math.sin(w)));
        o.v(a.add(d.scale(ra)), d, col, 0, [-1, rough]);
        o.v(b.add(d.scale(rb)), d, col, 0, [-1, rough]);
      }
      for (let i = 0; i < sides; i++) { const k = base + i * 2; o.quad(k, k + 1, k + 3, k + 2); }
      if (caps) for (const [q, r, nn] of [[a, ra, ax.scale(-1)], [b, rb, ax]]) {
        const m = o.v(q, nn, col, 0, [-1, rough]);
        for (let i = 0; i <= sides; i++) { const w = (i / sides) * Math.PI * 2; o.v(q.add(s.scale(Math.cos(w) * r)).add(t.scale(Math.sin(w) * r)), nn, col, 0, [-1, rough]); }
        for (let i = 0; i < sides; i++) o.tri(m, m + 1 + i, m + 2 + i);
      }
    },
    /** A lump: a ball pushed about. */
    lump(at, r, col, rand, { rough = 1, squash = 0.7, flat = true, bits = 8, half = false } = {}) {
      const rows = half ? 5 : 6, k1 = rand() * 9, k2 = rand() * 9, k3 = rand() * 9, pts = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= bits; i++) {
        const e = half ? (j / rows) * Math.PI / 2 : (j / rows - 0.5) * Math.PI, a = (i / bits) * Math.PI * 2, d = V(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
        const bump = 1 + 0.18 * Math.sin(d.x * 3.1 + k1) * Math.sin(d.z * 3.7 + k2) + 0.16 * Math.sin(d.y * 4.3 + d.x * 2.2 + k3) + 0.07 * Math.sin(d.z * 9 + k1);
        pts.push(at.add(V(d.x * r.x, d.y * r.y * squash, d.z * r.z).scale(bump)));
      }
      const W = bits + 1;
      for (let j = 0; j < rows; j++) for (let i = 0; i < bits; i++) {
        const q = [pts[j * W + i], pts[j * W + i + 1], pts[(j + 1) * W + i + 1], pts[(j + 1) * W + i]];
        let N = Vector3.Cross(q[2].subtract(q[0]), q[1].subtract(q[3]));
        if (N.lengthSquared() < 1e-12) continue;
        N.normalize();
        if (Vector3.Dot(N, q[0].add(q[2]).scale(0.5).subtract(at)) < 0) N = N.scale(-1);
        const soft = (x) => (flat ? N : x.subtract(at).normalize());
        const k = q.map((x) => o.v(x, soft(x), col, 0, [-1, rough]));
        o.quad(...k);
      }
    },
    mesh(name, scene) {
      const m = new Mesh(name, scene), vd = new VertexData();
      Object.assign(vd, { positions: p, normals: n, colors: c, uvs: u, indices: ix });
      vd.applyToMesh(m, false);
      m.isPickable = false;
      m.hasVertexAlpha = false;
      return m;
    },
  };
  return o;
}

/** A string of prayer flags from a to b, sagging, with the wind (blowing toward +x) lifting them. */
function flagLine(o, a, b, { sag = 0.35, size = 0.17, gap = 0.03, rand, limp = 0.4 }) {
  const L = Vector3.Distance(a, b), n = Math.floor(L / (size + gap)), along = b.subtract(a).normalize();
  const at = (t) => Vector3.Lerp(a, b, t).add(V(0.12 * 4 * t * (1 - t), -sag * 4 * t * (1 - t), 0));
  for (let i = 0; i < n; i++) {
    const t0 = (i * (size + gap)) / L, t1 = t0 + size / L, p0 = at(t0), p1 = at(t1), k = Math.floor(rand() * 5) === 0 ? 0.8 : 1;
    const col = ((k) => FLAGS[i % 5].map((v) => v * k))(0.75 + rand() * 0.35), lift = limp + rand() * 0.5, twist = (rand() - 0.5) * 0.3;
    const down = V(0.93 * lift, -1 + lift * 0.5, -0.36 * lift + twist).normalize().scale(size * 1.12 * k);
    o.cloth((s, t) => Vector3.Lerp(p0, p1, s).add(down.scale(t)).add(along.scale(twist * t * 0.05)), (s, t) => t * t, col, 3, 3);
  }
  return Array.from({ length: 13 }, (_, i) => at(i / 12));
}

/** A rope through some points. */
function cord(o, pts, r = 0.007, col = [0.36, 0.05, 0.04]) {
  for (let i = 1; i < pts.length; i++) o.tube(pts[i - 1], pts[i], r, r, col, 0.1, 5, false);
}

export function createNear(scene, look, rock) {
  const material = outdoor(scene, look, 'peakNear', `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
uniform vec3 landAt;
uniform float time;
uniform float wind;
varying vec3 vP;
varying vec3 vQ;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
${DEPTH}
void main() {
  vec4 w = world * vec4(position, 1.0);
  float f = color.a * (0.25 + 0.75 * wind), ph = dot(position, vec3(5.0, 3.0, 7.0));
  float wave = sin(time * 11.0 + ph + uv.x * 4.0) + 0.6 * sin(time * 17.3 + ph * 1.7 + uv.y * 5.0);
  w.xyz += (normal * 0.028 * wave + vec3(0.0, 0.018 * sin(time * 8.1 + ph * 0.6), 0.0)) * f;
  vP = w.xyz - landAt;
  vQ = position;
  vN = normalize(mat3(world) * normal + vec3(0.25, 0.0, 0.25) * f * cos(time * 11.0 + ph + uv.x * 4.0));
  vC = color.rgb;
  vUv = uv;
  gl_Position = nearDepth(viewProjection * w);
}`, `
precision highp float;
precision highp sampler2D;
varying vec3 vP;
varying vec3 vQ;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
uniform sampler2D rockTex;
uniform vec2 need;
uniform float elevation;
${AIR}
${LIGHT}
void main() {
  vec3 n = normalize(vN);
  vec3 look = normalize(vP - eyeAt);
  if (dot(n, look) > 0.0) n = -n;
  vec3 c = vC;
  float cloth = step(0.0, vUv.x);
  if (vUv.x < 0.0) {
    vec3 w = abs(n); w /= w.x + w.y + w.z;
    float g = texture2D(rockTex, vQ.zy * 1.1).b * w.x + texture2D(rockTex, vQ.xy * 1.1).b * w.z + texture2D(rockTex, vQ.xz * 1.1).b * w.y;
    c *= mix(1.0, 0.25 + 1.5 * g, vUv.y);
  } else if (vUv.x <= 1.0) {
    // printed prayers: rows of dark marks, and a figure in the middle
    vec2 q = vUv;
    float edge = fwidth(q.y) * 13.0;
    float rows = smoothstep(0.55 + edge, 0.55 - edge, abs(fract(q.y * 13.0) - 0.5) * 2.0);
    float word = step(0.28, fract(sin(floor(q.x * 24.0) * 12.99 + floor(q.y * 13.0) * 78.2) * 43758.5));
    float inside = step(0.1, q.x) * step(q.x, 0.9) * step(0.1, q.y) * step(q.y, 0.92);
    float mark = mix(0.35, rows * word, smoothstep(0.8, 0.15, edge)) * inside;
    mark = max(mark, 0.8 * smoothstep(0.20, 0.16, length(q - vec2(0.5, 0.48))) * inside);
    c *= 1.0 - 0.42 * mark;
  }
  float sunny = mix(need.x, need.y, evening);
  float lit = smoothstep(sunny - 0.3, sunny + 0.5, elevation);
  vec3 sun = sunlightAt(altitude(vP)) * lit;
  float nl = dot(n, sunDir);
  // cloth glows with the Sun behind it
  float light = max(0.0, nl) + cloth * 0.45 * max(0.0, -nl);
  vec3 col = c * (sun * light + skylight(n, sun) + sun * 0.10);
  gl_FragColor = vec4(developed(withAir(col, vP)), 1.0);
}`, { attributes: ['position', 'normal', 'color', 'uv'], uniforms: ['need', 'elevation'], samplers: ['rockTex'] });
  material.backFaceCulling = false;
  material.setTexture('rockTex', rock);

  const roots = {};
  function finish(name, o) {
    const root = new TransformNode(`near-${name}`, scene), m = o.mesh(`near-${name}`, scene);
    m.material = material;
    m.alphaIndex = ORDER.near;
    m.alwaysSelectAsActiveMesh = true;
    m.parent = root;
    root.setEnabled(false);
    roots[name] = root;
  }

  const make = {
    top(g) {
      const o = pile(), r = rng(91), H = [0.25, 2.9];
      const on = (x, z, up = 0) => V(x, g(x, z) + up, z);
      // the heap: scarves and flags left by thirty years of visitors, half in the snow
      const hump = (x, z) => 0.42 * Math.max(0, 1 - Math.hypot((x - H[0]) / 0.85, (z - H[1]) / 1.25) ** 2);
      const sit = (x, z, up = 0) => V(x, g(x, z) + hump(x, z) + up, z);
      o.cloth((s, t) => { const a = s * Math.PI * 2, d = t * 1.0; return sit(H[0] + Math.sin(a) * d * 0.85, H[1] + Math.cos(a) * d * 1.25, -0.03 - t * 0.05); }, () => 0, [0.80, 0.83, 0.88], 20, 6, false);
      for (let i = 0; i < 210; i++) {
        const a = r() * 7, d = Math.sqrt(r()) * 0.98, x = H[0] + Math.sin(a) * d * 0.95, z = H[1] + Math.cos(a) * d * 1.35, w = 0.10 + r() * 0.10, h = 0.12 + r() * 0.16, tw = r() * 7, curl = 0.02 + r() * 0.07, k = r() * 9;
        const col = ((c, k) => c.map((v) => v * k))(FLAGS[Math.floor(r() * 5)], 0.6 + r() * 0.5);
        o.cloth((s, t) => {
          const p = (s - 0.5) * w * 2, q = (t - 0.5) * h * 2, px = x + Math.cos(tw) * p - Math.sin(tw) * q, pz = z + Math.sin(tw) * p + Math.cos(tw) * q;
          return sit(px, pz, 0.02 + r() * 0.0 + curl * (Math.sin(s * 5 + k) + Math.sin(t * 4 + k * 2)) * 0.6 + curl * 0.8);
        }, (s, t) => (i % 4 === 0 ? t * 0.8 : 0.05), col, 4, 4);
      }
      for (let i = 0; i < 26; i++) {
        const a = r() * 7, d = r() * 0.5, x = H[0] + Math.sin(a) * d, z = H[1] + Math.cos(a) * d, tw = r() * 7, k = r() * 9, L = 0.7 + r() * 0.7, col = [[0.80, 0.72, 0.42], [0.82, 0.82, 0.80], [0.78, 0.50, 0.08], [0.60, 0.68, 0.82]][i % 4];
        o.cloth((s, t) => {
          const along = t * L, wob = 0.12 * Math.sin(t * 6 + k), px = x + Math.sin(tw) * along + Math.cos(tw) * (wob + (s - 0.5) * 0.14), pz = z + Math.cos(tw) * along - Math.sin(tw) * (wob + (s - 0.5) * 0.14);
          return sit(px, pz, 0.09 + 0.03 * Math.sin(s * 9 + t * 11 + k));
        }, (s, t) => t * 0.5, col, 3, 12, false);
      }
      // the pole, and the strings of flags from it
      const foot = on(H[0] + 0.1, H[1] + 0.15), head = foot.add(V(0.06, 1.65, 0.04));
      for (let i = 0; i < 8; i++) o.tube(Vector3.Lerp(foot, head, i / 8), Vector3.Lerp(foot, head, (i + 1) / 8), 0.024, 0.024, i % 2 ? [0.60, 0.05, 0.04] : [0.72, 0.72, 0.70], 0.15, 10, false);
      o.tube(head, head.add(V(0, 0.03, 0)), 0.09, 0.09, [0.55, 0.56, 0.58], 0.1, 16);
      o.tube(head.add(V(0, 0.03, 0)), head.add(V(0, 0.11, 0)), 0.045, 0.03, [0.7, 0.7, 0.72], 0.1, 12);
      for (const [x, z, up, from] of [[-1.5, 5.6, 0.15, 0.96], [0.9, 7.2, 0.25, 0.9], [-2.2, 3.6, 0.1, 0.8], [0.2, 8.8, 0.2, 0.97], [-1.9, 0.9, 0.1, 0.72], [1.0, 4.3, 0.05, 0.6]]) {
        const end = on(x, z, up), start = Vector3.Lerp(foot, head, from);
        o.tube(on(x, z, -0.2), end.add(V(0, 0.06, 0)), 0.012, 0.012, [0.5, 0.5, 0.52], 0.1, 6);
        cord(o, flagLine(o, start, end, { sag: 0.16 + r() * 0.16, rand: r }), 0.005, [0.3, 0.28, 0.26]);
      }
      // the fixed rope, down the ridge toward the Hillary Step
      let last = null;
      for (let z = -6.8; z > -19.5; z -= 4.2) {
        const x = -0.75 + 0.05 * Math.sin(z), p = on(x, z, -0.2), q = on(x - 0.05, z, 0.36);
        o.tube(p, q, 0.014, 0.014, [0.6, 0.6, 0.62], 0.1, 6);
        if (last) cord(o, Array.from({ length: 19 }, (_, i) => { const t = i / 18, m = Vector3.Lerp(last, q, t); m.y = Math.max(g(m.x, m.z) + 0.09, m.y - 0.35 * t * (1 - t)); return m; }));
        last = q;
      }
      finish('top', o);
    },
    south(g) {
      const o = pile(), r = rng(17), on = (x, z, up = 0) => V(x, g(x, z) + up, z);
      for (let i = 0; i < 5; i++) { const x = -1.0 - r() * 0.8, z = -1.6 + i * 0.35 + r() * 0.2, w = r() * 3, a = on(x, z, 0.02); o.tube(a, a.add(V(Math.sin(w) * 0.46, 0.06, Math.cos(w) * 0.46)), 0.055, 0.055, [0.62, 0.22, 0.03], 0.15, 12); o.tube(a.add(V(Math.sin(w) * 0.46, 0.06, Math.cos(w) * 0.46)), a.add(V(Math.sin(w) * 0.54, 0.07, Math.cos(w) * 0.54)), 0.02, 0.015, [0.5, 0.5, 0.5], 0.1, 8); }
      let last = null;
      for (let z = -2; z < 19; z += 4) {
        const x = -0.8, p = on(x, z, -0.2), q = on(x - 0.05, z, 0.36);
        o.tube(p, q, 0.014, 0.014, [0.6, 0.6, 0.62], 0.1, 6);
        if (last) cord(o, Array.from({ length: 19 }, (_, i) => { const t = i / 18, m = Vector3.Lerp(last, q, t); m.y = Math.max(g(m.x, m.z) + 0.09, m.y - 0.35 * t * (1 - t)); return m; }));
        last = q;
      }
      finish('south', o);
    },
    col(g) {
      const o = pile(), r = rng(5), on = (x, z, up = 0) => V(x, g(x, z) + up, z);
      const tint = [[0.72, 0.40, 0.03], [0.72, 0.16, 0.02], [0.70, 0.45, 0.04], [0.62, 0.12, 0.05]];
      [[-7, 8, 0.3], [-11, 3, 1.1], [9, 7, 0.2], [13, 12, 0.9], [2, 14, 0.5], [-15, 13, 0.7], [17, 2, 1.4]].forEach(([x, z, turn], i) => {
        const base = on(x, z, -0.06), col = tint[i % 4], cs = Math.cos(turn), sn = Math.sin(turn);
        // a dome on three crossed poles, ballooning a little between them
        o.cloth((s, t) => {
          const a = s * Math.PI * 2, e = t * Math.PI / 2, rr = (1 + 0.035 * Math.abs(Math.sin(a * 3))) * Math.cos(e) ** 0.8, px = Math.sin(a) * rr * 1.25, pz = Math.cos(a) * rr * 1.6, y = 1.28 * Math.sin(e) ** 0.85 * (1 - 0.06 * Math.abs(Math.sin(a * 3)));
          return base.add(V(px * cs - pz * sn, y, px * sn + pz * cs));
        }, (s, t) => 0.25 * Math.sin(t * 3.1), col, 36, 10, false);
        o.cloth((s, t) => { const a = (s - 0.5) * 0.75, rr = 1.02 * Math.cos(t * 0.95) ** 0.8, px = Math.sin(a) * rr * 1.25, pz = Math.cos(a) * rr * 1.6, y = 1.29 * Math.sin(t * 0.95 + 0.02) ** 0.85; return base.add(V(px * cs - pz * sn, y, px * sn + pz * cs)); }, () => 0, col.map((v) => v * 0.45), 10, 6, false);
        const arc = (a) => Array.from({ length: 15 }, (_, j) => { const t = -1 + (j / 14) * 2, e = (1 - Math.abs(t)) * Math.PI / 2, rr = 1.015 * Math.cos(e) ** 0.8 * Math.sign(t || 1), px = Math.sin(a) * rr * 1.25, pz = Math.cos(a) * rr * 1.6; return base.add(V(px * cs - pz * sn, 1.29 * Math.sin(e) ** 0.85 + 0.005, px * sn + pz * cs)); });
        for (const a of [0.52, 1.57, 2.62]) cord(o, arc(a), 0.016, col.map((v) => v * 0.28));
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.4, R = 2.4, px = Math.sin(a), pz = Math.cos(a), w = V(px * cs - pz * sn, 0, px * sn + pz * cs), end = on(x + w.x * R, z + w.z * R, 0.02); o.lump(end, V(0.2, 0.2, 0.2), [0.12, 0.10, 0.09], r, { bits: 6 }); }
      });
      for (let i = 0; i < 16; i++) { const x = -4 + (r() - 0.5) * 7, z = 5 + (r() - 0.5) * 5, w = r() * 7, a = on(x, z, 0.035); o.tube(a, on(x + Math.sin(w) * 0.48, z + Math.cos(w) * 0.48, 0.035), 0.056, 0.056, i % 3 ? [0.62, 0.22, 0.03] : [0.12, 0.3, 0.5], 0.2, 12); }
      for (let i = 0; i < 330; i++) { const a = r() * 7, d = 1.8 + Math.sqrt(r()) * 26, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 0.04 + 0.26 * r() ** 3; o.lump(on(x, z, s * 0.1), V(s * 1.2, s, s), ((k) => [0.105, 0.092, 0.082].map((v) => v * k))(0.6 + r() * 0.8), r, { bits: 6 }); }
      finish('col', o);
    },
    kala(g) {
      const o = pile(), r = rng(29), on = (x, z, up = 0) => V(x, g(x, z) + up, z);
      const stone = () => ((k) => [0.17, 0.145, 0.12].map((v) => v * k))(0.5 + r() * 0.8);
      for (let i = 0; i < 60; i++) { const a = r() * 7, y = r() * 0.8, d = 0.55 * (1 - y); o.lump(on(5.2 + Math.sin(a) * d, 3.4 + Math.cos(a) * d, y), V(0.2, 0.15, 0.17), stone(), r, { bits: 7 }); }
      const top = on(5.2, 3.4, 2.1);
      o.tube(on(5.2, 3.4, 0), top, 0.03, 0.02, [0.2, 0.15, 0.1], 0.5, 8);
      for (const [x, z] of [[7.5, 9], [3, 9], [9.5, 5], [-1, 7.5], [8.5, -1.4]]) cord(o, flagLine(o, top, on(x, z, 0.4), { sag: 0.5, size: 0.24, rand: r, limp: 0.3 }), 0.005, [0.3, 0.28, 0.26]);
      for (let i = 0; i < 300; i++) { const a = r() * 7, d = 1.4 + Math.sqrt(r()) * 22, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 0.06 + 0.7 * r() ** 4; o.lump(on(x, z, s * 0.12), V(s * 1.3, s, s), stone(), r, { bits: 7 }); }
      finish('kala', o);
    },
    rong(g) {
      const o = pile(), r = rng(41), on = (x, z, up = 0) => V(x, g(x, z) + up, z);
      const stone = () => ((k) => [0.19, 0.165, 0.14].map((v) => v * k))(0.5 + r() * 0.8);
      for (let i = 0; i < 90; i++) { const a = r() * 7, y = r() * 1.3, d = 0.9 * (1 - y * 0.7); o.lump(on(8.6 + Math.sin(a) * d, -2.2 + Math.cos(a) * d, y), V(0.24, 0.18, 0.2), stone(), r, { bits: 7 }); }
      const top = on(8.6, -2.2, 3.2);
      o.tube(on(8.6, -2.2, 0), top, 0.035, 0.025, [0.2, 0.15, 0.1], 0.5, 8);
      for (const [x, z] of [[15, -3], [16, -9], [12, 4], [5, 4], [4.6, -0.6]]) cord(o, flagLine(o, top, on(x, z, 0.5), { sag: 0.8, size: 0.26, rand: r, limp: 0.25 }), 0.005, [0.3, 0.28, 0.26]);
      for (let i = 0; i < 420; i++) { const a = r() * 7, d = 1.6 + Math.sqrt(r()) * 28, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 0.05 + 0.5 * r() ** 4; o.lump(on(x, z, s * 0.12), V(s * 1.3, s, s), stone(), r, { bits: 6 }); }
      finish('rong', o);
    },
  };
  return {
    material, roots,
    show(name, plan) {
      const g = plan.ground[name];
      const at = (x, z) => {
        const u = Math.min(g.n - 1.001, Math.max(0, (x + g.half) / g.c)), w = Math.min(g.n - 1.001, Math.max(0, (z + g.half) / g.c)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * g.n + i;
        return (g.h[k] * (1 - a) + g.h[k + 1] * a) * (1 - b) + (g.h[k + g.n] * (1 - a) + g.h[k + g.n + 1] * a) * b;
      };
      if (!roots[name]) make[name](at);
      for (const [k, r] of Object.entries(roots)) r.setEnabled(k === name);
      material.setVector2('need', { x: plan.lit[name][0], y: plan.lit[name][1] });
    },
  };
}

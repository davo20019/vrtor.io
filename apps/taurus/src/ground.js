// The ground of one stop: heights and baked sunlight made by assets-src/taurus/terrain.py. Near you a square of real
// heights with invented fine detail; round it rings out to 700 m; past that the country to the horizon, painted with a
// panorama of the light on it and drawn far to near, behind everything.
import { Constants, Effect, Mesh, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import './light.js';
import { LIMBS } from './light.js';
import { CELLS, SIDE, SLOTS, TILE, TRACK, TREAD, TURNS, createMarks, loadTreads } from './marks.js';

const HALF = 51.2, CELL = 0.2, N = 512;
const FAR_LO = 700, FAR_HI = 95000, MID_LO = 44;
const FINE = 12.8, STEP = 0.8;
// Driving: how far out there are heights (m either way), and where what was made by hand gives way to what was measured.
const WIDE = 204.8, SEAM = [46, 50.8];

Effect.ShadersStore.groundVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
#include<instancesDeclaration>
uniform mat4 viewProjection;
#ifdef HOLE
uniform vec3 hole;   // the square the finer ground covers: its middle (x, z) and half its side
#endif
varying vec3 vP;
varying vec3 vN;
void main() {
  #include<instancesVertex>
  vec4 p = finalWorld * vec4(position, 1.0);
  #ifdef HOLE
  // It dips under the edge of the finer ground, and goes well below the rest of it.
  float in_ = hole.z - max(abs(p.x - hole.x), abs(p.z - hole.y));
  if (hole.z > 0.0) p.y -= 0.6 * clamp((in_ + 2.8) / 5.0, 0.0, 1.0) + 2.0 * clamp(in_ - 2.5, 0.0, 4.0);
  #endif
  vP = p.xyz;
  vN = normal;
  gl_Position = viewProjection * p;
}`;

Effect.ShadersStore.groundFragmentShader = `
#include<lunarLight>
#ifndef FAR
#include<lunarShadow>
#include<lunarVisitor>
#endif
varying vec3 vP;
varying vec3 vN;
#ifdef FAR
uniform sampler2D pano;
uniform sampler2D t3;
uniform sampler2D grain;
uniform vec4 panoAt;   // which way its middle faces (x, z), and the lowest and highest angle on it
uniform vec3 panoEye;  // the height it's seen from, its width with and without the overlap
#else
uniform sampler2D t0;
uniform sampler2D t1;
uniform sampler2D t2;
uniform sampler2D grain;
#endif
#ifdef SOILMAP
uniform sampler2D soilMap;
uniform vec3 soilAt;
#endif
// How much of a picture a pixel takes in, 'k' of the way to far off. Seen nearly edge on, it's a long thin sliver, which
// picks up every little pit as it passes: widened, at most three times as long as it's wide, they melt together.
void widen(inout vec2 dx, inout vec2 dy, float k) {
  float x = max(length(dx), 1e-7), y = max(length(dy), 1e-7), least = max(x, y) * 0.36 * k;
  dx *= max(1.0, least / x) * (1.0 + 0.5 * k);
  dy *= max(1.0, least / y) * (1.0 + 0.5 * k);
}
vec2 spot(vec2 p, float half_) { return vec2(p.x, -p.y) / (2.0 * half_) + 0.5; }
#ifdef NEAR
precision highp sampler2DArray;
uniform sampler2D marks;         // what's been pressed into each little square of ground (marks.js)
uniform sampler2DArray treads;   // what a boot and a rock press, as this Sun lights it
// How bright boots and rocks have left the soil here (1: as it was), and how much of it they've pressed flat. It is the
// ground's own colour, from pictures with every size of themselves ready made, so it can't shimmer or sink in the ground.
vec2 trodden(vec2 at, vec2 dx, vec2 dy) {
  vec2 r = vec2(1.0, 0.0);
  ivec2 c = ivec2(floor((at + 51.2) / SIDE)) & (CELLS - 1);
  for (int k = 0; k < SLOTS; k++) {
    vec4 m = texelFetch(marks, ivec2(c.x * SLOTS + k, c.y), 0);
    if (m.w == 0.0) break;
    if (m.w >= 256.0) {
      // A wheel's: a band of soil pressed flat between two low banks, with the tread's chevrons across it.
      float s = sin(m.z), o = cos(m.z);
      vec2 d = at - m.xy, p = vec2(d.x * o - d.y * s, d.x * s + d.y * o);
      vec2 q = abs(p) / vec2(0.13, TRACK);
      if (q.x > 1.0 || q.y > 1.0) continue;
      vec2 w = vec2(sunDir.x * o - sunDir.z * s, sunDir.x * s + sunDir.z * o);
      float px = max(length(dx), length(dy));
      float turn = 6.2832 * ((p.y - abs(p.x) * 0.9) / TREAD + m.w);
      // The ground's slopes: the chevrons' (gone where they're finer than a pixel), and the banks'.
      float bars = 0.20 * cos(turn) * smoothstep(TREAD * 0.45, TREAD * 0.12, px) * smoothstep(0.112, 0.095, abs(p.x));
      float bank = 0.42 * sign(p.x) * smoothstep(0.085, 0.105, abs(p.x)) * smoothstep(0.13, 0.112, abs(p.x)) * smoothstep(0.16, 0.04, px);
      vec2 slope = vec2(bank - bars * 0.7 * sign(p.x), bars);
      float lit = clamp((sunDir.y - dot(slope, w)) / sunDir.y, 0.12, 1.9) / sqrt(1.0 + dot(slope, slope));
      float on = smoothstep(1.0, 0.9, q.x);
      r = vec2(mix(r.x, 0.93 * lit, on), max(r.y, on));
      continue;
    }
    bool rock = m.w < 0.0;
    float flip = m.w > 64.0 ? -1.0 : 1.0, size = rock ? -m.w : 1.0;
    float s = sin(m.z), o = cos(m.z);
    mat2 turn = mat2(o * flip, s, -s * flip, o);
    vec2 p = turn * (at - m.xy) / size;
    vec2 uv = vec2(0.5 + p.x / TILE, 0.5 - p.y / (2.0 * TILE));
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
    vec2 k2 = vec2(1.0, -0.5) * SPREAD / (TILE * size);
    float layer = rock ? float(TURNS) : mod(m.w - 1.0, 64.0);
    float t = textureGrad(treads, vec3(uv, layer), turn * dx * k2, turn * dy * k2).r;
    vec2 q = rock ? p / 0.05 : p / vec2(0.074, 0.168);
    q *= q;
    float on = smoothstep(1.35, 0.75, rock ? q.x + q.y : q.x * q.x + q.y * q.y);
    // The last to tread here has wiped out what was there.
    r = vec2(mix(r.x, 1.0, on) * 4.0 * t * t, max(r.y, on));
  }
  return r;
}
#endif
void main() {
  vec3 v = normalize(cameraPosition - vP);
  vec3 n = normalize(vN);
#ifdef FAR
  float a = atan(vP.x * panoAt.y - vP.z * panoAt.x, dot(vP.xz, panoAt.xy));
  float el = degrees(atan(vP.y - panoEye.x, length(vP.xz)));
  vec2 uv = vec2(a / 1.5707963 * (panoEye.y / panoEye.z) + 0.5, (panoAt.w - el) / (panoAt.w - panoAt.z));
  float t = soft(pano, uv).r, u = soft(t3, spot(vP.xz, 3276.8)).r;
  t = mix(u * u, t * t, smoothstep(2300.0, 3000.0, max(abs(vP.x), abs(vP.z))));
  // Humps and hollows too small for the maps, which the hillsides are covered in.
  vec2 q = vP.xz * vec2(1.0, -1.0);
  t *= mix(1.0, tiled(grain, q / 610.0).r * 2.0, 0.28) * mix(1.0, tiled(grain, q / 2870.0 + 0.4).r * 2.0, 0.22);
  vec3 col = ground(t * 0.84, n, v);
#else
  float m = max(abs(vP.x), abs(vP.z));
  float far = length(cameraPosition - vP), off = smoothstep(5.0, 28.0, far);
  vec2 q = vP.xz * vec2(1.0, -1.0), dx = dFdx(q), dy = dFdy(q);
  widen(dx, dy, off);
  vec3 T;
  {
    #ifdef NEAR
    float w0 = smoothstep(50.6, 46.0, m);
    float t = tiled(t0, spot(vP.xz, 51.2), dx / 102.4, dy / 102.4).r;
    t *= t;
    if (w0 < 1.0) { float u = tiled(t1, spot(vP.xz, 204.8), dx / 409.6, dy / 409.6).r; t = mix(u * u, t, w0); }
    #else
    float w1 = smoothstep(203.0, 180.0, m);
    float t = tiled(t2, spot(vP.xz, 819.2), dx / 1638.4, dy / 1638.4).r;
    float u = tiled(t1, spot(vP.xz, 204.8), dx / 409.6, dy / 409.6).r;
    t = mix(t * t, u * u, w1);
    #endif
    T = vec3(t);
  }
  // Finer than the baked light shows: the same kind of ground again, smaller.
  float d = 1.0;
  #ifdef SOILMAP
  {
    vec2 k = vec2(vP.x - soilAt.x, soilAt.y - vP.z) / (2.0 * soilAt.z);
    float w = smoothstep(0.5, 0.47, max(abs(k.x), abs(k.y)));
    if (w > 0.0) {
      vec3 o = tiled(soilMap, k + 0.5, dx / (2.0 * soilAt.z), dy / (2.0 * soilAt.z)).rgb;
      T = mix(T, o * o, w);
    }
  }
  #endif
  #ifdef NEAR
    if (far < 22.0) d *= mix(1.0, tiled(grain, q / 1.63, dx / 1.63, dy / 1.63).r * 2.0, smoothstep(22.0, 5.0, far));
    d *= mix(1.0, tiled(grain, q / 6.7 + 0.37, dx / 6.7, dy / 6.7).r * 2.0, 0.8);
  #endif
  if (far > 16.0) d *= mix(1.0, tiled(grain, q / 27.0 + 0.71, dx / 27.0, dy / 27.0).r * 2.0, 0.65 * smoothstep(16.0, 60.0, far));
  #ifndef NEAR
    if (far > 120.0) d *= mix(1.0, tiled(grain, q / 118.0 + 0.19, dx / 118.0, dy / 118.0).r * 2.0, 0.55 * smoothstep(120.0, 300.0, far));
  #endif
  #ifdef NEAR
    if (far < 30.0) {
      vec2 r = trodden(vP.xz, dx * vec2(1.0, -1.0), dy * vec2(1.0, -1.0));
      d = mix(d, mix(1.0, d, 0.55), r.y) * mix(1.0, r.x, 0.94 * smoothstep(30.0, 22.0, far));
    }
  #endif
  T *= d;
  // Far off, where a pixel takes in more of the ground than its nearest bit of shadow, the edges are averaged along it.
  vec3 low = vP + vec3(0.0, 0.004, 0.0), along = dFdy(vP) * 0.33;
  float lit = sunlit(low, 0.0006);
  if (far > 6.0 && shadowOn > 0.5) lit = (lit + sunlit(low + along, 0.0006) + sunlit(low - along, 0.0006)) / 3.0;
  lit *= visitor(vP);
  T *= lit;
  vec3 col = vec3(ground(T.r, n, v).r, ground(T.g, n, v).g, ground(T.b, n, v).b);
#endif
  gl_FragColor = vec4(show(col), 1.0);
}`;

const COMMON = ['viewProjection', 'world', 'sunDir', 'exposure', 'cameraPosition'];
const LIT = ['roverMatrix', 'roverOn', 'shadowMatrix', 'shadowSize', 'shadowOn', 'limbA', 'limbB', 'visitorOn', 'stray'];

/** Loads a stop's ground. `name`: its folder under public/; `objects`: what stands there (content.js), for those on pads. */
export async function loadGround(scene, name, objects = []) {
  const base = `${import.meta.env.BASE_URL}${name}/`;
  const [site, buffer] = await Promise.all([
    fetch(`${base}site.json`).then((r) => r.json()),
    fetch(`${base}site.bin`).then((r) => r.arrayBuffer()),
  ]);
  const bake = (file, options = {}) => new Promise((resolve, reject) => {
    const t = new Texture(base + file, scene, { invertY: false, format: options.color ? Constants.TEXTUREFORMAT_RGBA : Constants.TEXTUREFORMAT_R, noMipmap: false, onLoad: () => resolve(t), onError: (msg, err) => reject(err ?? new Error(`${file}: ${msg}`)) });
    t.wrapU = t.wrapV = options.wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = options.wrap ? 4 : 8;
  });
  const files = ['t0.webp', 't1.webp', 't2.webp', 'p0.webp', 'p1.webp', 'p2.webp', 'p3.webp', 't3.webp'].map((f) => bake(f));
  const [t0, t1, t2, p0, p1, p2, p3, t3, grain, soilMap, treads] = await Promise.all([...files, bake('grain.webp', { wrap: true }), site.soil ? bake('soil.webp', { color: true }) : null, loadTreads(scene, `${base}prints.webp`)]);
  const marks = createMarks(scene, site);
  const textures = [t0, t1, t2, t3, p0, p1, p2, p3, grain, soilMap, treads, marks.texture].filter(Boolean);

  // ---- heights
  const patch = new Float32Array(N * N);
  {
    const u = new Uint16Array(buffer, 0, N * N);
    for (let i = 0; i < u.length; i++) patch[i] = site.lo + u[i] * 0.005;
  }
  const midS = new Int16Array(buffer, N * N * 2, 360 * 101);
  const farS = new Int16Array(buffer, N * N * 2 + 360 * 101 * 2, 1440 * 101);
  const rMid = (k) => MID_LO * (FAR_LO / MID_LO) ** (k / 100), rFar = (k) => FAR_LO * (FAR_HI / FAR_LO) ** (k / 100);
  const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const clampI = (i) => Math.max(0, Math.min(N - 2, i));
  // For driving on, past the square: heights every 80 cm, made the first time they're needed (roam).
  const wideN = Math.round((2 * WIDE) / STEP) + 1;
  let wide = null;
  /** The ground's height at a place. */
  function height(x, z) {
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m <= SEAM[0]) return patched(x, z);
    const out = outer(x, z);
    return m >= SEAM[1] ? out : patched(x, z) + (out - patched(x, z)) * ease(...SEAM, m);
  }
  function outer(x, z) {
    const r = Math.hypot(x, z);
    if (wide && Math.abs(x) < WIDE && Math.abs(z) < WIDE) {
      const fx = (x + WIDE) / STEP, fz = (z + WIDE) / STEP, i = Math.min(wideN - 2, Math.floor(fx)), j = Math.min(wideN - 2, Math.floor(fz)), f = fx - i, g = fz - j, o = j * wideN + i;
      return (wide[o] * (1 - f) + wide[o + 1] * f) * (1 - g) + (wide[o + wideN] * (1 - f) + wide[o + wideN + 1] * f) * g;
    }
    {
      const k = Math.max(0, Math.min(99.999, (100 * Math.log(r / MID_LO)) / Math.log(FAR_LO / MID_LO)));
      const a = ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * 360;
      const k0 = Math.floor(k), a0 = Math.floor(a) % 360, a1 = (a0 + 1) % 360, f = k - k0, g = a - Math.floor(a);
      const s = (i, j) => midS[i * 360 + j];
      const v = (s(k0, a0) * (1 - g) + s(k0, a1) * g) * (1 - f) + (s(k0 + 1, a0) * (1 - g) + s(k0 + 1, a1) * g) * f;
      return site.eye + (r * v) / 40000;
    }
  }
  function patched(x, z) {
    const cx = (x + HALF) / CELL - 0.5, cy = (HALF - z) / CELL - 0.5;
    const i = clampI(Math.floor(cx)), j = clampI(Math.floor(cy));
    const f = Math.max(0, Math.min(1, cx - i)), g = Math.max(0, Math.min(1, cy - j));
    const o = j * N + i;
    return (patch[o] * (1 - f) + patch[o + 1] * f) * (1 - g) + (patch[o + N] * (1 - f) + patch[o + N + 1] * f) * g;
  }

  /**
   * Stands a thing on its four pads, `o.pads` metres out: it leans with the slope through them, and the soil under each,
   * whose lumps that size are made up anyway, comes up or down those few centimetres to meet it. The pads press in 4 cm.
   */
  function seat(o) {
    const R = o.pads, yaw = (o.yaw * Math.PI) / 180;
    const ways = [0, 1, 2, 3].map((k) => [Math.sin(yaw + (k * Math.PI) / 2), Math.cos(yaw + (k * Math.PI) / 2)]);
    const pads = ways.map(([a, b]) => [o.x + a * R, o.z + b * R]);
    const hs = pads.map(([x, z]) => height(x, z));
    const y = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
    const lean = (i) => ways.reduce((s, w, k) => s + w[i] * hs[k], 0) / (2 * R);
    const gx = lean(0), gz = lean(1), up = new Vector3(-gx, 1, -gz).normalize();
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const dx = (i + 0.5) * CELL - HALF - o.x, dz = HALF - (j + 0.5) * CELL - o.z;
        if (Math.hypot(dx, dz) > R + 4.5) continue;
        for (const [a, b] of ways) {
          // Outward from the pad too, where its feeler lies bent along the ground.
          const out = Math.max(0, Math.min(1.7, dx * a + dz * b - R));
          const w = ease(2.6, 0.75, Math.hypot(dx - a * (R + out), dz - b * (R + out)));
          if (!w) continue;
          const press = 0.04 * ease(1.4, 0.7, Math.hypot(dx - a * R, dz - b * R));
          patch[j * N + i] += (y + gx * dx + gz * dz + press - patch[j * N + i]) * w;
        }
      }
    }
    return { y, up, pads };
  }
  const stands = new Map(objects.filter((o) => o.pads).map((o) => [o, seat(o)]));

  // ---- materials
  const materials = [];
  function material(kind, defines, samplers, uniforms = []) {
    const m = new ShaderMaterial(`${name}-${kind}`, scene, { vertex: 'ground', fragment: 'ground' }, {
      attributes: ['position', 'normal'],
      uniforms: [...COMMON, ...(kind.startsWith('far') ? [] : LIT), ...uniforms],
      samplers: [...Object.keys(samplers), ...(kind.startsWith('far') ? [] : ['shadowMap', 'roverMap'])],
      defines: defines.map((d) => `#define ${d}`),
    });
    for (const [k, t] of Object.entries(samplers)) m.setTexture(k, t);
    m.backFaceCulling = false;
    materials.push(m);
    return m;
  }
  const base4 = { t0, t1, t2, grain };
  const size = [`TRACK ${TRACK.toFixed(3)}`, `TREAD ${TREAD.toFixed(3)}`, `SIDE ${SIDE.toFixed(2)}`, `CELLS ${CELLS}`, `SLOTS ${SLOTS}`, `TILE ${TILE.toFixed(3)}`, `TURNS ${TURNS}`];
  const nearly = (kind, more) => {
    const m = material(kind, ['NEAR', ...size, ...more, ...(site.soil ? ['SOILMAP'] : [])], { ...base4, marks: marks.texture, treads, ...(site.soil ? { soilMap } : {}) }, ['soilAt', 'hole']);
    if (site.soil) m.setVector3('soilAt', new Vector3(...site.soil));
    return m;
  };
  const nearMat = nearly('near', []);
  // The square you start in, seen from outside it.
  const homeMat = nearly('home', ['HOLE']);
  const midMat = material('mid', ['MID', 'HOLE'], base4, ['hole']);
  const hole = new Vector3(0, 0, 0);
  for (const m of [homeMat, midMat]) m.setVector3('hole', hole);

  const meshes = [];
  function mesh(id, positions, normals, indices, mat, group = 1) {
    const m = new Mesh(`${name}-${id}`, scene);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.indices = indices;
    data.applyToMesh(m, false);
    m.material = mat;
    m.isPickable = false;
    m.renderingGroupId = group;
    m.isSky = group === 0;
    m.freezeWorldMatrix();
    m.doNotSyncBoundingInfo = true;
    meshes.push(m);
    return m;
  }

  // ---- the square you walk on: 20 cm squares within 16 m of where you stand, 80 cm past that
  const coarse = (x, z) => {
    const fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
    const i = Math.floor(fx), j = Math.floor(fz), f = fx - i, g = fz - j;
    const at = (a, b) => height(a * STEP - HALF, b * STEP - HALF);
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  };
  const M1 = Math.round((2 * HALF) / STEP), M0 = Math.round((2 * FINE) / CELL), HOLE = Math.round((2 * FINE) / STEP);
  function gridMesh(id, m, cell, mat = nearMat) {
    const side = m + 1;
    const positions = new Float32Array(side * side * 3), normals = new Float32Array(side * side * 3);
    const indices = new Uint32Array(m * m * 6);
    const out = mesh(id, positions, normals, indices, mat);
    return { out, side, m, cell, positions, normals, indices };
  }
  const L1 = gridMesh('wide', M1, STEP), L0 = gridMesh('close', M0, CELL);
  // Where the middle of those is; and the square you start in, for when they've left it.
  const middleAt = [0, 0];
  let home = null;
  function slopes(g, x0, z0, at) {
    const { side, cell, positions, normals } = g;
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const o = (j * side + i) * 3, x = x0 + i * cell, z = z0 + j * cell;
        positions[o] = x;
        positions[o + 2] = z;
        positions[o + 1] = at(x, z, i === 0 || j === 0 || i === side - 1 || j === side - 1);
      }
    }
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const y = (a, b) => positions[(Math.max(0, Math.min(side - 1, b)) * side + Math.max(0, Math.min(side - 1, a))) * 3 + 1];
        const dx = (y(i + 1, j) - y(i - 1, j)) / (2 * cell), dz = (y(i, j + 1) - y(i, j - 1)) / (2 * cell), l = Math.hypot(dx, 1, dz);
        const o = (j * side + i) * 3;
        normals[o] = -dx / l;
        normals[o + 1] = 1 / l;
        normals[o + 2] = -dz / l;
      }
    }
  }
  function squares(g, hole) {
    let n = 0;
    for (let j = 0; j < g.m; j++) {
      for (let i = 0; i < g.m; i++) {
        if (hole && i >= hole[0] && i < hole[0] + HOLE && j >= hole[1] && j < hole[1] + HOLE) continue;
        const a = j * g.side + i, b = a + 1, c = a + g.side, d = c + 1;
        g.indices.set([a, c, b, b, c, d], n);
        n += 6;
      }
    }
    return g.indices.subarray(0, n);
  }
  let middle = null;
  /** Puts the finest ground round a place (x, z). */
  function centre(x, z) {
    const first = !middle;
    // The whole square goes along with a Rover that leaves it.
    let left = false;
    if (wide && Math.max(Math.abs(x - middleAt[0]), Math.abs(z - middleAt[1])) > 24) {
      const snap = (v) => Math.max(HALF - WIDE, Math.min(WIDE - HALF, Math.round(v / 6.4) * 6.4));
      const to = Math.max(Math.abs(x), Math.abs(z)) < 22 ? [0, 0] : [snap(x), snap(z)];
      left = to[0] !== middleAt[0] || to[1] !== middleAt[1];
      [middleAt[0], middleAt[1]] = to;
    }
    const [mx, mz] = middleAt;
    const i = Math.max(0, Math.min(M1 - HOLE, Math.round((x - mx - FINE + HALF) / STEP))), j = Math.max(0, Math.min(M1 - HOLE, Math.round((z - mz - FINE + HALF) / STEP)));
    if (!left && middle && Math.hypot(middle[0] - i, middle[1] - j) * STEP < 7) return;
    middle = [i, j];
    if (left) {
      const away = mx !== 0 || mz !== 0;
      hole.set(mx, mz, away ? HALF : 0);
      home.out.setEnabled(away);
      slopes(L1, mx - HALF, mz - HALF, height);
      L1.out.updateVerticesData('position', L1.positions);
      L1.out.updateVerticesData('normal', L1.normals);
    }
    const x0 = mx + i * STEP - HALF, z0 = mz + j * STEP - HALF;
    slopes(L0, x0, z0, (px, pz, edge) => (edge ? coarse(px, pz) : height(px, pz)));
    if (first) slopes(L1, -HALF, -HALF, (px, pz) => height(px, pz));
    L0.out.updateVerticesData('position', L0.positions);
    L0.out.updateVerticesData('normal', L0.normals);
    if (first) {
      L0.out.setVerticesData('position', L0.positions, true);
      L0.out.setVerticesData('normal', L0.normals, true);
      L0.out.setIndices(squares(L0));
      L1.out.setVerticesData('position', L1.positions, true);
      L1.out.setVerticesData('normal', L1.normals, true);
    }
    L1.out.setIndices(squares(L1, middle).slice(), null, true);
    for (const g of [L0, L1]) g.out.refreshBoundingInfo();
  }

  // ---- the rings
  function rings(id, S, na, r, opts) {
    const P = new Float32Array(na * 101 * 3), nrm = new Float32Array(na * 101 * 3);
    for (let k = 0; k <= 100; k++) {
      const rk = r(k);
      for (let a = 0; a < na; a++) {
        const t = (a / na) * 2 * Math.PI, o = (k * na + a) * 3;
        P[o] = rk * Math.sin(t);
        P[o + 2] = rk * Math.cos(t);
        P[o + 1] = opts.y(k, a, rk, site.eye + (rk * S[k * na + a]) / 40000, P[o], P[o + 2]);
      }
    }
    for (let k = 0; k <= 100; k++) {
      for (let a = 0; a < na; a++) {
        const at = (i, j) => (Math.max(0, Math.min(100, i)) * na + ((j + na) % na)) * 3;
        const e = at(k + 1, a), f = at(k - 1, a), g = at(k, a + 1), h = at(k, a - 1);
        const ux = P[e] - P[f], uy = P[e + 1] - P[f + 1], uz = P[e + 2] - P[f + 2], vx = P[g] - P[h], vy = P[g + 1] - P[h + 1], vz = P[g + 2] - P[h + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1), o = (k * na + a) * 3;
        nrm[o] = nx / l; nrm[o + 1] = ny / l; nrm[o + 2] = nz / l;
      }
    }
    // What's hidden from anywhere you can walk (`cull`: from within so many metres of the middle) is left out.
    const shown = new Uint8Array(na * 101).fill(1);
    if (opts.cull) {
      for (let a = 0; a < na; a++) {
        let top = -1e9;
        for (let k = 0; k <= 100; k++) {
          const s = S[k * na + a] / 40000;
          shown[k * na + a] = s >= top - opts.cull / r(k) - 0.002 ? 1 : 0;
          top = Math.max(top, s);
        }
      }
    }
    const out = [];
    for (let q = 0; q < 4; q++) {
      const span = na / 4, side = span + 1;
      const pos = new Float32Array(side * 101 * 3), nor = new Float32Array(side * 101 * 3), used = new Int32Array(side * 101).fill(-1);
      const idx = [], all = [];
      let count = 0;
      const use = (k, s) => {
        const key = k * side + s;
        if (used[key] < 0) {
          const o = (k * na + ((q * span + s) % na)) * 3;
          pos.set([P[o], P[o + 1], P[o + 2]], count * 3);
          nor.set([nrm[o], nrm[o + 1], nrm[o + 2]], count * 3);
          used[key] = count++;
        }
        return used[key];
      };
      for (let k = 99; k >= 0; k--) {
        for (let s = 0; s < span; s++) {
          const a = q * span + s, b = (a + 1) % na;
          const seen = shown[k * na + a] || shown[k * na + b] || shown[(k + 1) * na + a] || shown[(k + 1) * na + b];
          if (!seen && !opts.whole) continue;
          if (opts.skip?.(k, a, b)) continue;
          const i0 = use(k, s), i1 = use(k, s + 1), i2 = use(k + 1, s), i3 = use(k + 1, s + 1);
          if (seen) idx.push(i0, i2, i1, i1, i2, i3);
          all.push(i0, i2, i1, i1, i2, i3);
        }
      }
      const m = mesh(`${id}${q}`, pos.slice(0, count * 3), nor.slice(0, count * 3), idx, opts.mat(q), opts.group);
      // Nearest first, which is quicker where much of it hides the rest.
      if (opts.whole) m.metadata = { seen: idx, all: new Uint32Array(all.length).map((_, i) => all[all.length - 6 - 6 * Math.floor(i / 6) + (i % 6)]) };
      out.push(m);
    }
    return out;
  }
  const square = (x, z) => Math.max(Math.abs(x), Math.abs(z));
  const mids = rings('mid', midS, 360, rMid, {
    mat: () => midMat, group: 1, cull: 7, whole: true,
    // It dips under the square's edge.
    y: (k, a, r, y, x, z) => y - 0.6 * Math.max(0, Math.min(1, (54 - square(x, z)) / 5)),
    skip: (k, a, b) => [[k, a], [k, b], [k + 1, a], [k + 1, b]].every(([i, j]) => square(rMid(i) * Math.sin((j / 360) * 2 * Math.PI), rMid(i) * Math.cos((j / 360) * 2 * Math.PI)) < HALF - 1.5),
  });
  const { pano } = site;
  const farMats = [p0, p1, p2, p3].map((t, q) => {
    const m = material(`far${q}`, ['FAR'], { pano: t, t3, grain }, ['panoAt', 'panoEye']);
    const mid = ((q + 0.5) * Math.PI) / 2;
    m.setVector4('panoAt', { x: Math.sin(mid), y: Math.cos(mid), z: pano.min, w: pano.max });
    m.setVector3('panoEye', new Vector3(site.eye, pano.w, pano.w + 2 * pano.pad));
    m.depthFunction = Constants.ALWAYS;
    m.disableDepthWrite = true;
    return m;
  });
  const fars = rings('far', farS, 1440, rFar, {
    mat: (q) => farMats[q], group: 0, cull: 45, whole: true,
    // Its first ring joins the one before it, which has a quarter of its corners.
    y: (k, a, r, y) => {
      if (k > 0) return y;
      const f = (a % 4) / 4, j = Math.floor(a / 4);
      return site.eye + (r * (midS[100 * 360 + j] * (1 - f) + midS[100 * 360 + ((j + 1) % 360)] * f)) / 40000;
    },
  });
  for (const m of meshes) if (m.name.includes('-far')) m.alphaIndex = 1;
  centre(0, 0);

  // ---- driving off across it
  /**
   * Heights out to where the Rover can go. The rings' come from a model with a point every 2 m; the craters smaller than
   * that show in the picture of the sunlight on them (t1), so they're had from that: brighter slopes face the Sun.
   */
  async function measure() {
    const n = wideN, w = new Float32Array(n * n), at = (i) => i * STEP - WIDE;
    const picked = (k, a) => midS[Math.max(0, Math.min(100, k)) * 360 + ((a % 360) + 360) % 360];
    const through = (p, f) => p[1] + 0.5 * f * (p[2] - p[0] + f * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + f * (3 * (p[1] - p[2]) + p[3] - p[0])));
    const row = [0, 0, 0, 0], col = [0, 0, 0, 0];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = at(i), z = at(j), r = Math.hypot(x, z);
        if (Math.max(Math.abs(x), Math.abs(z)) < SEAM[0] - 2) continue;
        const k = Math.max(0, Math.min(99.999, (100 * Math.log(r / MID_LO)) / Math.log(FAR_LO / MID_LO))), a = ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * 360;
        const k0 = Math.floor(k), a0 = Math.floor(a);
        for (let p = 0; p < 4; p++) {
          for (let q = 0; q < 4; q++) row[q] = picked(k0 + p - 1, a0 + q - 1);
          col[p] = through(row, a - a0);
        }
        w[j * n + i] = site.eye + (r * through(col, k - k0)) / 40000;
      }
    }
    try {
      const image = await createImageBitmap(await (await fetch(`${base}t1.webp`)).blob(), { resizeWidth: n - 1, resizeHeight: n - 1, resizeQuality: 'high' });
      const g = Object.assign(document.createElement('canvas'), { width: n - 1, height: n - 1 }).getContext('2d', { willReadFrequently: true });
      g.drawImage(image, 0, 0);
      image.close();
      const px = g.getImageData(0, 0, n - 1, n - 1).data, light = new Float32Array(n * n), keep = Math.exp(-STEP / 5);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) light[j * n + i] = (px[(Math.min(n - 2, n - 1 - j) * (n - 1) + Math.min(n - 2, i)) * 4] / 255) ** 2;
      // The Sun stands near the east at every stop: along each row, going uphill where it's darker than it is about there.
      const rise = (site.sun[1] / site.sun[0]) * 0.8 * STEP;
      for (let j = 1; j < n - 1; j++) {
        const l = (i) => (light[(j - 1) * n + i] + 2 * light[j * n + i] + light[(j + 1) * n + i]) / 4;
        const bump = new Float32Array(n);
        for (const way of [1, -1]) {
          let h = 0, mean = l(way > 0 ? 0 : n - 1);
          for (let q = 0; q < n; q++) {
            const i = way > 0 ? q : n - 1 - q;
            mean += (l(i) - mean) * 0.04;
            h = (h - way * rise * Math.max(-1, Math.min(1.2, l(i) / Math.max(0.02, mean) - 1))) * keep;
            bump[i] += h / 2;
          }
        }
        for (let i = 0; i < n; i++) w[j * n + i] += Math.max(-0.5, Math.min(0.5, bump[i]));
      }
    } catch (err) { console.warn('[taurus] smooth ground past 50 m', err); }
    return w;
  }
  let measuring = null;
  /** Gets ready to be driven across, out to 150 m; or (`off`) goes back to the square it starts with. */
  async function roam(off = false) {
    if (off) {
      if (middleAt[0] || middleAt[1]) centre(0, 0);
      for (const m of mids) if (m.metadata.on) { m.metadata.on = false; m.setIndices(m.metadata.seen); }
      return;
    }
    measuring ??= measure();
    const made = await measuring;
    if (!wide) {
      wide = made;
      home = gridMesh('home', M1 / 2, STEP * 2, homeMat);
      slopes(home, -HALF, -HALF, height);
      home.out.setVerticesData('position', home.positions);
      home.out.setVerticesData('normal', home.normals);
      home.out.setIndices(squares(home));
      home.out.refreshBoundingInfo();
      home.out.setEnabled(false);
    }
    for (const m of mids) if (!m.metadata.on) { m.metadata.on = true; m.setIndices(m.metadata.all); }
  }

  /**
   * Seen from high above (`on`), as in Challenger's liftoff: the far country whole, hidden slopes and all, each part in front
   * of what it hides; not only what can be seen from the ground, painted far to near.
   */
  function aloft(on) {
    for (const m of fars) m.setIndices(on ? m.metadata.all : m.metadata.seen);
    for (const m of farMats) { m.depthFunction = on ? Constants.LEQUAL : Constants.ALWAYS; m.disableDepthWrite = !on; }
  }

  return {
    name, site, height, stands, centre, roam, aloft, materials, meshes, marks, textures,
    setEnabled(on) { for (const m of meshes) m.setEnabled(on && (m !== home?.out || hole.z > 0)); },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
export { LIMBS };

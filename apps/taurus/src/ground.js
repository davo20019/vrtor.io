// The ground of one stop: heights and baked sunlight made by assets-src/taurus/terrain.py. Near you a square of real
// heights with invented fine detail; round it rings out to 700 m; past that the country to the horizon, painted with a
// panorama of the light on it and drawn far to near, behind everything.
import { Constants, Effect, Engine, Mesh, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import './light.js';
import { LIMBS } from './light.js';

const HALF = 51.2, CELL = 0.2, N = 512;
const FAR_LO = 700, FAR_HI = 95000, MID_LO = 44;
const FINE = 12.8, STEP = 0.8;

Effect.ShadersStore.groundVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
#ifdef PRINT
varying vec2 vUv;
varying vec4 vAxes;
#endif
void main() {
  #include<instancesVertex>
  vec4 p = finalWorld * vec4(position, 1.0);
  vP = p.xyz;
  #ifdef PRINT
  vUv = position.xz;
  vAxes = vec4(normalize(finalWorld[0].xz), normalize(finalWorld[2].xz));
  vN = vec3(0.0, 1.0, 0.0);
  #else
  vN = normal;
  #endif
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
#ifdef PRINT
varying vec2 vUv;
varying vec4 vAxes;
#endif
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
vec2 spot(vec2 p, float half_) { return vec2(p.x, -p.y) / (2.0 * half_) + 0.5; }
#ifdef DENT
// Where a rock came down: a small round pit with a raised rim, 10 cm across.
float tread(vec2 p) {
  float q = length(p) / 0.05 * (1.0 + 0.05 * sin(p.x * 90.0) + 0.05 * sin(p.y * 70.0 + 1.0));
  return q < 1.0 ? -0.013 + 0.018 * q * q : 0.005 * exp(-(q - 1.0) * 3.5);
}
#elif defined(PRINT)
// A lunar overshoe's print, 34 cm long: the heights of the soil in and round it.
float tread(vec2 p) {
  float wd = 0.072 - 0.016 * clamp(-(p.y + 0.02) / 0.1, 0.0, 1.0) + 0.006 * clamp((p.y - 0.05) / 0.1, 0.0, 1.0);
  vec2 k = vec2(p.x / wd, p.y / 0.168);
  k *= k;
  float q = sqrt(sqrt(k.x * k.x + pow(k.y, 3.2)));
  float bars = smoothstep(-0.35, 0.35, sin(p.y * 6.2832 / 0.041)) * smoothstep(1.0, 0.86, q);
  float floor_ = -0.010 + 0.0045 * bars;
  float rim = 0.005 * exp(-max(q - 1.0, 0.0) * 6.0);
  return mix(floor_, rim, smoothstep(0.88, 1.10, q));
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
  float far = length(cameraPosition - vP);
  vec3 T;
  #ifdef SOILMAP
    T = soft(soilMap, vec2(vP.x - soilAt.x, soilAt.y - vP.z) / (2.0 * soilAt.z) + 0.5).rgb;
    T *= T;
  #else
  {
    #ifdef NEAR
    float w0 = smoothstep(50.6, 46.0, m);
    float t = soft(t0, spot(vP.xz, 51.2)).r;
    t *= t;
    if (w0 < 1.0) { float u = soft(t1, spot(vP.xz, 204.8)).r; t = mix(u * u, t, w0); }
    #else
    float w1 = smoothstep(203.0, 180.0, m);
    float t = soft(t2, spot(vP.xz, 819.2)).r;
    float u = soft(t1, spot(vP.xz, 204.8)).r;
    t = mix(t * t, u * u, w1);
    #endif
    T = vec3(t);
  }
  #endif
  // Finer than the baked light shows: the same kind of ground again, smaller.
  float d = 1.0;
  vec2 q = vP.xz * vec2(1.0, -1.0), dx = dFdx(q), dy = dFdy(q);
  #ifdef NEAR
    if (far < 22.0) d *= mix(1.0, tiled(grain, q / 1.63, dx / 1.63, dy / 1.63).r * 2.0, smoothstep(22.0, 5.0, far));
    d *= mix(1.0, tiled(grain, q / 6.7 + 0.37, dx / 6.7, dy / 6.7).r * 2.0, 0.8);
  #endif
  if (far > 16.0) d *= mix(1.0, tiled(grain, q / 27.0 + 0.71, dx / 27.0, dy / 27.0).r * 2.0, 0.65 * smoothstep(16.0, 60.0, far));
  #ifndef NEAR
    if (far > 120.0) d *= mix(1.0, tiled(grain, q / 118.0 + 0.19, dx / 118.0, dy / 118.0).r * 2.0, 0.55 * smoothstep(120.0, 300.0, far));
  #endif
  #ifdef PRINT
    float e = 0.004, h = tread(vUv);
    float hx = (tread(vUv + vec2(e, 0.0)) - h) / e, hz = (tread(vUv + vec2(0.0, e)) - h) / e;
    vec2 g = vAxes.xy * hx + vAxes.zw * hz;
    float s = (sunDir.y - dot(g, sunDir.xz)) / sqrt(1.0 + dot(g, g));
    vec2 k = abs(vUv) / vec2(0.14, 0.24);
    float inside = smoothstep(1.0, 0.75, max(k.x, k.y));
    d = mix(d, mix(1.0, d, 0.6) * mix(1.0, clamp(s / sunDir.y, 0.0, 1.9), 0.75), inside);
  #endif
  T *= d;
  float lit = sunlit(vP + vec3(0.0, 0.004, 0.0), 0.0006) * visitor(vP);
  T *= lit;
  vec3 col = vec3(ground(T.r, n, v).r, ground(T.g, n, v).g, ground(T.b, n, v).b);
#endif
  gl_FragColor = vec4(show(col), 1.0);
#ifdef PRINT
  gl_FragColor.a = inside;
#endif
}`;

const COMMON = ['viewProjection', 'world', 'sunDir', 'exposure', 'cameraPosition'];
const LIT = ['shadowMatrix', 'shadowSize', 'shadowOn', 'limbA', 'limbB', 'visitorOn', 'stray'];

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
  const [t0, t1, t2, p0, p1, p2, p3, t3, grain, soilMap] = await Promise.all([...files, bake('grain.webp', { wrap: true }), site.soil ? bake('soil.webp', { color: true }) : null]);
  const textures = [t0, t1, t2, t3, p0, p1, p2, p3, grain, soilMap].filter(Boolean);

  // ---- heights
  const patch = new Float32Array(N * N);
  {
    const u = new Uint16Array(buffer, 0, N * N);
    for (let i = 0; i < u.length; i++) patch[i] = site.lo + u[i] * 0.005;
  }
  const midS = new Int16Array(buffer, N * N * 2, 360 * 101);
  const farS = new Int16Array(buffer, N * N * 2 + 360 * 101 * 2, 1440 * 101);
  const rMid = (k) => MID_LO * (FAR_LO / MID_LO) ** (k / 100), rFar = (k) => FAR_LO * (FAR_HI / FAR_LO) ** (k / 100);
  const clampI = (i) => Math.max(0, Math.min(N - 2, i));
  /** The ground's height at a place. */
  function height(x, z) {
    const cx = (x + HALF) / CELL - 0.5, cy = (HALF - z) / CELL - 0.5;
    const r = Math.hypot(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 0.2 && r > MID_LO) {
      const k = Math.max(0, Math.min(99.999, (100 * Math.log(r / MID_LO)) / Math.log(FAR_LO / MID_LO)));
      const a = ((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * 360;
      const k0 = Math.floor(k), a0 = Math.floor(a) % 360, a1 = (a0 + 1) % 360, f = k - k0, g = a - Math.floor(a);
      const s = (i, j) => midS[i * 360 + j];
      const v = (s(k0, a0) * (1 - g) + s(k0, a1) * g) * (1 - f) + (s(k0 + 1, a0) * (1 - g) + s(k0 + 1, a1) * g) * f;
      return site.eye + (r * v) / 40000;
    }
    const i = clampI(Math.floor(cx)), j = clampI(Math.floor(cy));
    const f = Math.max(0, Math.min(1, cx - i)), g = Math.max(0, Math.min(1, cy - j));
    const o = j * N + i;
    return (patch[o] * (1 - f) + patch[o + 1] * f) * (1 - g) + (patch[o + N] * (1 - f) + patch[o + N + 1] * f) * g;
  }

  /**
   * Stands a thing on its four pads, `o.pads` metres out: it leans with the slope through them, and the soil under each,
   * whose lumps that size are made up anyway, comes up or down those few centimetres to meet it. The pads press in 4 cm.
   */
  const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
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
      samplers: [...Object.keys(samplers), ...(kind.startsWith('far') ? [] : ['shadowMap'])],
      defines: defines.map((d) => `#define ${d}`),
      needAlphaBlending: kind === 'print' || kind === 'dent',
    });
    for (const [k, t] of Object.entries(samplers)) m.setTexture(k, t);
    m.backFaceCulling = false;
    materials.push(m);
    return m;
  }
  const base4 = { t0, t1, t2, grain };
  const nearMat = material('near', ['NEAR'], base4);
  const midMat = material('mid', ['MID'], base4);
  const printMat = material('print', ['NEAR', 'PRINT'], base4);
  printMat.zOffset = -2;
  printMat.zOffsetUnits = -2;
  const dentMat = material('dent', ['NEAR', 'PRINT', 'DENT'], base4);
  dentMat.zOffset = -2;
  dentMat.zOffsetUnits = -2;
  const soilMat = site.soil ? material('soil', ['NEAR', 'SOILMAP'], { ...base4, soilMap }, ['soilAt']) : null;
  if (soilMat) {
    soilMat.setVector3('soilAt', new Vector3(...site.soil));
    soilMat.zOffset = -2;
    soilMat.zOffsetUnits = -2;
  }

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
  function gridMesh(id, m, cell, x0, z0, dynamic) {
    const side = m + 1;
    const positions = new Float32Array(side * side * 3), normals = new Float32Array(side * side * 3);
    const indices = new Uint32Array(m * m * 6);
    const out = mesh(id, positions, normals, indices, nearMat);
    return { out, side, m, cell, positions, normals, indices };
  }
  const L1 = gridMesh('wide', M1, STEP), L0 = gridMesh('close', M0, CELL);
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
    const i = Math.max(0, Math.min(M1 - HOLE, Math.round((x - FINE + HALF) / STEP))), j = Math.max(0, Math.min(M1 - HOLE, Math.round((z - FINE + HALF) / STEP)));
    if (middle && Math.hypot(middle[0] - i, middle[1] - j) * STEP < 7) return;
    const first = !middle;
    middle = [i, j];
    const x0 = i * STEP - HALF, z0 = j * STEP - HALF;
    slopes(L0, x0, z0, (px, pz, edge) => (edge ? coarse(px, pz) : height(px, pz)));
    if (first) slopes(L1, -HALF, -HALF, (px, pz) => height(px, pz));
    L0.out.updateVerticesData('position', L0.positions);
    L0.out.updateVerticesData('normal', L0.normals);
    if (first) {
      L0.out.setVerticesData('position', L0.positions, true);
      L0.out.setVerticesData('normal', L0.normals, true);
      L0.out.setIndices(squares(L0));
      L1.out.setVerticesData('position', L1.positions);
      L1.out.setVerticesData('normal', L1.normals);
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
    // What's hidden from anywhere you can walk is left out.
    const shown = new Uint8Array(na * 101).fill(1);
    if (opts.cull) {
      for (let a = 0; a < na; a++) {
        let top = -1e9;
        for (let k = 0; k <= 100; k++) {
          const s = S[k * na + a] / 40000;
          shown[k * na + a] = s >= top - 7 / r(k) - 0.002 ? 1 : 0;
          top = Math.max(top, s);
        }
      }
    }
    const out = [];
    for (let q = 0; q < 4; q++) {
      const span = na / 4, side = span + 1;
      const pos = new Float32Array(side * 101 * 3), nor = new Float32Array(side * 101 * 3), used = new Int32Array(side * 101).fill(-1);
      const idx = [];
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
          if (!(shown[k * na + a] || shown[k * na + b] || shown[(k + 1) * na + a] || shown[(k + 1) * na + b])) continue;
          if (opts.skip?.(k, a, b)) continue;
          const i0 = use(k, s), i1 = use(k, s + 1), i2 = use(k + 1, s), i3 = use(k + 1, s + 1);
          idx.push(i0, i2, i1, i1, i2, i3);
        }
      }
      out.push(mesh(`${id}${q}`, pos.slice(0, count * 3), nor.slice(0, count * 3), idx, opts.mat(q), opts.group));
    }
    return out;
  }
  const square = (x, z) => Math.max(Math.abs(x), Math.abs(z));
  rings('mid', midS, 360, rMid, {
    mat: () => midMat, group: 1, cull: true,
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
  rings('far', farS, 1440, rFar, {
    mat: (q) => farMats[q], group: 0, cull: true,
    // Its first ring joins the one before it, which has a quarter of its corners.
    y: (k, a, r, y) => {
      if (k > 0) return y;
      const f = (a % 4) / 4, j = Math.floor(a / 4);
      return site.eye + (r * (midS[100 * 360 + j] * (1 - f) + midS[100 * 360 + ((j + 1) % 360)] * f)) / 40000;
    },
  });
  for (const m of meshes) if (m.name.includes('-far')) m.alphaIndex = 1;
  centre(0, 0);

  // ---- the orange soil, laid over the ground
  if (site.soil) {
    const [cx, cz, half] = site.soil, n = Math.round((2 * half) / 0.2), side = n + 1;
    const pos = [], nor = [], idx = [];
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const x = cx - half + (i / n) * 2 * half, z = cz - half + (j / n) * 2 * half;
        pos.push(x, height(x, z) + 0.012, z);
        nor.push((height(x - 0.2, z) - height(x + 0.2, z)) / 0.4, 1, (height(x, z - 0.2) - height(x, z + 0.2)) / 0.4);
        if (i < n && j < n) {
          const a = j * side + i;
          idx.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
        }
      }
    }
    mesh('soil', pos, nor, idx, soilMat);
  }

  return {
    name, site, height, stands, centre, materials, meshes, printMat, dentMat, textures,
    setEnabled(on) { for (const m of meshes) m.setEnabled(on); },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
export { LIMBS };

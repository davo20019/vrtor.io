// A place on the sea floor: one of MBARI's scans, the bare floor beyond its edge, and the unseen floor feet stand on.
import { Constants, KhronosTextureContainer2, Mesh, RawTexture, Texture, VertexBuffer, Buffer, VertexData } from '@babylonjs/core';
import '@babylonjs/core/Materials/Textures/Loaders/ktxTextureLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { SCREEN, WATER, seaMaterial } from './water.js';

const BASE = import.meta.env.BASE_URL;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
  wasmUASTCToASTC: null, wasmUASTCToBC7: null, wasmUASTCToRGBA_UNORM: null, wasmUASTCToRGBA_SRGB: null, wasmUASTCToR8_UNORM: null, wasmUASTCToRG8_UNORM: null,
};
KhronosTextureContainer2.DefaultNumWorkers = 2;

/** Tiling noise: r soft mottling, g and b a slope, a fine grit. */
let noise = null;
export function noiseTexture(scene) {
  if (noise) return noise;
  const n = 256, layer = (cells, seed) => {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const g = Float32Array.from({ length: cells * cells }, rnd);
    return (x, y) => {
      const fx = (x / n) * cells, fy = (y / n) * cells, i = Math.floor(fx), j = Math.floor(fy);
      let u = fx - i, v = fy - j;
      u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const at = (a, b) => g[((b + cells) % cells) * cells + ((a + cells) % cells)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };
  const L = [[5, 0.5], [11, 0.3], [23, 0.2], [47, 0.14], [97, 0.09]].map(([c, a], i) => [layer(c, 11 + i * 97), a]);
  const tot = L.reduce((a, [, w]) => a + w, 0);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = L.reduce((a, [f, w]) => a + f(x, y) * w, 0) / tot;
  const grit = layer(128, 991);
  const d = new Uint8Array(n * n * 4);
  const c = (x) => Math.max(0, Math.min(255, Math.round(x)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, at = (a, b) => h[((y + b + n) % n) * n + ((x + a + n) % n)];
    d[i * 4] = c((h[i] - 0.5) * 420 + 128);
    d[i * 4 + 1] = c((at(1, 0) - at(-1, 0)) * 1500 + 128);
    d[i * 4 + 2] = c((at(0, 1) - at(0, -1)) * 1500 + 128);
    d[i * 4 + 3] = c(grit(x, y) * 255);
  }
  noise = RawTexture.CreateRGBATexture(d, n, n, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  noise.wrapU = noise.wrapV = Texture.WRAP_ADDRESSMODE;
  noise.anisotropicFilteringLevel = 8;
  return noise;
}

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
attribute vec4 lit;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vC;
varying vec2 vL;
varying vec3 vHaze;
varying vec2 vLife;
uniform vec4 stir[2];
${WATER}
void main() {
  vec3 at = position * 32.767;
  vLife = vec2(0.0);
#ifdef ALIVE
  if (lit.z > 0.02) {
    // A mother breathing, one slow swell at a time; a hand close by, and she draws herself in.
    float t = time * 0.85 + lit.w * 40.0;
    float tense = 0.0;
    for (int i = 0; i < 2; i++) tense = max(tense, smoothstep(0.42, 0.14, distance(at, stir[i].xyz)));
    float breath = pow(0.5 + 0.5 * sin(t), 2.0);
    at += normal * lit.z * (0.013 * breath - 0.004 - 0.026 * tense);
    vLife = vec2(lit.z, lit.w);
  }
#endif
  vec4 w = world * vec4(at, 1.0);
  vP = w.xyz;
  vN = mat3(world) * normal;
  vUv = uv;
  vC = color;
  vL = lit.xy;
  vec3 d = w.xyz - eye;
  float D = length(d);
  vHaze = haze(d / max(D, 0.01), D) + daylight(d / max(D, 0.01)) * (1.0 - exp(-D * 0.06));
  gl_Position = viewProjection * w;
}`;
const FRAGMENT = `
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
varying vec4 vC;
varying vec2 vL;
varying vec3 vHaze;
varying vec2 vLife;
#ifdef SCAN
uniform sampler2D map;
uniform sampler2D bump;
#endif
uniform sampler2D noise;
uniform vec4 spring[8];
uniform float springs;
uniform float coarse;
${WATER}
${SCREEN}
vec4 tiled(vec2 q) { return textureGrad(noise, q, dFdx(q) * ${TEXTURE_SPREAD.toFixed(3)}, dFdy(q) * ${TEXTURE_SPREAD.toFixed(3)}); }
void main() {
  vec3 V = eye - vP;
  float D = length(V);
  vec3 N = normalize(vN);
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec2 q = vP.xz + vP.yy * vec2(0.43, 0.31);
#ifdef SCAN
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec2 uv = vUv;
  // Warm water coming out of the rock: things seen through it swim.
  for (int i = 0; i < 8; i++) {
    if (float(i) >= springs) break;
    float k = smoothstep(spring[i].w, 0.0, distance(vP, spring[i].xyz));
    if (k > 0.0) uv += k * 0.0009 * vec2(sin(vP.y * 90.0 - time * 7.0 + vP.x * 60.0) + sin(vP.y * 41.0 - time * 4.3), sin(vP.y * 77.0 - time * 5.5 + vP.z * 70.0));
  }
#ifdef ALIVE
  // Her arms stir.
  if (vLife.x > 0.02) uv += vLife.x * 0.0003 * vec2(sin(vP.x * 62.0 + vP.z * 31.0 + time * 0.8 + vLife.y * 30.0), sin(vP.z * 66.0 - vP.x * 27.0 - time * 0.63 + vLife.y * 50.0));
#endif
  vec3 albedo = pow(texture2D(map, uv).rgb, vec3(2.2)) * vC.rgb * 8.0;
  // The scan's finest bumps, in a frame made from how the picture lies on the surface.
  vec3 t = texture2D(bump, uv).xyz * 2.0 - 1.0;
  vec3 r1 = cross(dy, N), r2 = cross(N, dx);
  vec3 T = r1 * ux.x + r2 * uy.x, B = r1 * ux.y + r2 * uy.y;
  float s = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  N = normalize(T * s * t.x * 1.15 - B * s * t.y * 1.15 + N * t.z);
  // Closer than the picture can show: grit.
  vec4 g = tiled(q * 3.7);
  float fine = smoothstep(2.6, 0.5, D);
  albedo *= 1.0 + (g.a - 0.5) * 0.5 * fine;
  N = normalize(N + vec3(g.g - 0.5, 0.0, g.b - 0.5) * 0.5 * fine);
  float ao = vC.a * vC.a;
#else
  vec4 g = tiled(q * 0.31), g2 = tiled(q * 1.7 + 0.37), g3 = tiled(q * 6.1 + 0.71);
  vec3 albedo = vC.rgb * vC.rgb;
  albedo *= 1.0 + coarse * ((g.r - 0.5) * 1.3 + (g2.r - 0.5) * 0.9 + (g3.a - 0.5) * 0.6);
  N = normalize(N + vec3(g.g + g2.g - 1.0, 0.0, g.b + g2.b - 1.0) * 1.5 * coarse + vec3(g3.g - 0.5, 0.0, g3.b - 0.5) * 0.7);
  float ao = 1.0 - 0.5 * smoothstep(0.55, 0.2, g2.r) * coarse;
#endif
  vec3 light = day[0] * (0.5 + 0.5 * N.y) * 0.8;
  vec3 W = V / D;
  for (int i = 0; i < LAMPS; i++) {
    vec3 L;
    vec3 e = lampAt(i, vP, L) * (i == 1 ? vL.x : 1.0);
    float nl = dot(N, L);
    light += e * (max(nl, 0.0) * 0.94 + 0.06 * max(dot(normalize(vN), L) + 0.3, 0.0)) ;
#ifdef SCAN
    vec3 H = normalize(L + W);
    light += e * 0.10 * pow(max(dot(N, H), 0.0), 24.0) * step(0.0, nl);
#endif
  }
  vec3 c = min(albedo, vec3(0.9)) * light * ao * exp(-sigma * D) + vHaze;
#ifndef SCAN
  // Past the lamps' reach the floor hands over to the water.
  vec3 w = -W;
  c = mix(daylight(w) + vHaze, c, smoothstep(0.0, 0.6, vC.a));
#endif
  gl_FragColor = screen(c, 1.0);
}`;

function mesh(scene, name, bin, part, decode = true) {
  const engine = scene.getEngine();
  const vb = new Uint8Array(part.v * 24), ib = new Uint8Array(part.i * 4);
  MeshoptDecoder.decodeVertexBuffer(vb, part.v, 24, bin.subarray(part.vb[0], part.vb[0] + part.vb[1]));
  MeshoptDecoder.decodeIndexBuffer(ib, part.i, 4, bin.subarray(part.ib[0], part.ib[0] + part.ib[1]));
  const m = new Mesh(name, scene);
  const indices = new Uint32Array(ib.buffer);
  if (!decode) {                                  // the floor for feet: plain numbers, so it can be picked
    const s16 = new Int16Array(vb.buffer), pos = new Float32Array(part.v * 3);
    for (let i = 0; i < part.v; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = s16[i * 12 + k] / 1000;
    const nor = [];
    VertexData.ComputeNormals(pos, indices, nor);
    const d = new VertexData();
    d.positions = pos; d.indices = indices; d.normals = nor;
    d.applyToMesh(m);
    return m;
  }
  const buf = new Buffer(engine, vb, false, 24, false, false, true);
  const add = (kind, offset, size, type, normalized) => m.setVerticesBuffer(new VertexBuffer(engine, buf, kind, { updatable: false, postponeInternalCreation: false, stride: 24, instanced: false, offset, size, type, normalized, useBytes: true, takeBufferOwnership: false }));
  add(VertexBuffer.PositionKind, 0, 3, Constants.SHORT ?? 5122, true);
  add(VertexBuffer.NormalKind, 8, 3, 5120, true);
  add(VertexBuffer.UVKind, 12, 2, 5123, true);
  add(VertexBuffer.ColorKind, 16, 4, 5121, true);
  add('lit', 20, 4, 5121, true);
  m.setIndices(indices, part.v);
  m.raw = vb;
  m.alwaysSelectAsActiveMesh = true;
  m.isPickable = false;
  m.doNotSyncBoundingInfo = true;
  return m;
}

const ATTRS = ['position', 'normal', 'uv', 'color', 'lit'];
const OPTS = () => ({ vertex: VERTEX, fragment: FRAGMENT, attributes: ATTRS, uniforms: ['spring', 'springs', 'coarse'], haze: 4 });
/** The scans' material, for anything else that comes as a shape and a picture (the robot). */
export function scanMaterial(scene, map, bump, coarse = 1, alive = false) {
  const m = seaMaterial(scene, 'deepSite', { ...OPTS(), samplers: ['map', 'bump', 'noise'], defines: ['#define SCAN', ...(alive ? ['#define ALIVE'] : [])], stirs: alive });
  m.setTexture('map', map); m.setTexture('bump', bump); m.setTexture('noise', noiseTexture(scene));
  m.setArray4('spring', Array(8).fill([0, -99, 0, 0.01]).flat());
  m.setFloat('springs', 0); m.setFloat('coarse', coarse);
  m.backFaceCulling = false;
  return m;
}
export const createScanMesh = (scene, name, bin, part) => mesh(scene, name, bin, part);

/** Loads a place. Resolves to { id, meta, floor, show(on), dispose() }. */
export async function loadSite(scene, id, { onProgress, coarse = 1, springs = [] } = {}) {
  await MeshoptDecoder.ready;
  const meta = await fetch(`${BASE}sites/${id}.json`).then((r) => r.json());
  const tex = (file, opts) => new Promise((done, fail) => {
    const t = new Texture(`${BASE}sites/${file}`, scene, { invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, ...opts, onLoad: () => done(t), onError: (msg, err) => fail(err ?? new Error(msg)) });
    t.anisotropicFilteringLevel = 8;
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  });
  let got = 0;
  const step = (p) => p.then((x) => { onProgress?.(++got / 3); return x; });
  const [bin, map, bump] = await Promise.all([
    step(fetch(`${BASE}sites/${id}.bin`).then((r) => { if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.arrayBuffer(); }).then((b) => new Uint8Array(b))),
    step(tex(`${id}_c.ktx2`)), step(tex(`${id}_n.webp`)),
  ]);
  const opts = OPTS();
  const scanMat = scanMaterial(scene, map, bump, coarse, id === 'garden');
  const bare = seaMaterial(scene, 'deepSite', { ...opts, samplers: ['noise'] });
  const flat = [];
  for (let i = 0; i < 8; i++) flat.push(...(springs[i] ?? [0, -99, 0, 0.01]));
  for (const m of [scanMat, bare]) {
    m.setTexture('noise', noiseTexture(scene));
    m.setArray4('spring', flat);
    m.setFloat('springs', springs.length);
    m.setFloat('coarse', coarse);
    m.backFaceCulling = false;
  }
  const scan = mesh(scene, `${id}-scan`, bin, meta.parts.scan), apron = mesh(scene, `${id}-apron`, bin, meta.parts.apron);
  scan.material = scanMat;
  apron.material = bare;
  const floor = mesh(scene, `${id}-floor`, bin, meta.parts.floor, false);
  floor.isVisible = false;
  floor.isPickable = true;
  for (const m of [scan, apron, floor]) { m.freezeWorldMatrix(); m.setEnabled(false); }
  // how high the ground is, for putting animals on it: the highest thing in each 4 cm
  const heights = new Map(), key = (x, z) => Math.round(x * 25) * 4096 + Math.round(z * 25);
  const s16 = new Int16Array(scan.raw.buffer);
  for (let i = 0; i < meta.parts.scan.v; i++) {
    const k = key(s16[i * 12] / 1000, s16[i * 12 + 2] / 1000), y = s16[i * 12 + 1] / 1000;
    if (!(heights.get(k) > y)) heights.set(k, y);
  }
  scan.raw = apron.raw = null;
  /** The top of whatever is at x, z. */
  const top = (x, z) => {
    for (let r = 0; r < 12; r++) {
      let best = null;
      for (let a = 0; a < (r ? 10 : 1); a++) {
        const y = heights.get(key(x + Math.cos(a * 0.63) * r * 0.04, z + Math.sin(a * 0.63) * r * 0.04));
        if (y !== undefined && (best === null || y > best)) best = y;
      }
      if (best !== null) return best;
    }
    return 0;
  };
  return {
    id, meta, floor, scan, apron, scanMat, top,
    show(on) { for (const m of [scan, apron, floor]) m.setEnabled(on); },
  };
}

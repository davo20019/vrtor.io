// The sky as a black hole bends it: one shader over the whole view, and the bright stars as points.
//
// Each pixel looks along a ray. Its angle from straight out gives (schwarzschild.js's view table, two reads) how far
// round the hole it goes to reach the sky, which is one read of the Milky Way; and where it cuts the disk's plane
// first and second gives (the curve table, a read each) how far out it cuts it: the disk, and its image bent up over
// the top. The images after those make the thin ring, drawn as a line.
import {
  Constants, CubeTexture, Effect, FromHalfFloat, Mesh, RawTexture, ShaderMaterial, Texture, ToHalfFloat, Vector2, Vector3, Vector4, VertexData,
} from '@babylonjs/core';
import { CURVES, CURVE_LOGS, EDGE, R_ISCO, curveTable, inverseTable, viewTable } from './schwarzschild.js';

const BASE = import.meta.env.BASE_URL;
/** Entries in the view's table, worked out afresh each frame you move: about half a millisecond on a desktop. */
const N = 640;
/** The disk's edges (rs): inside the last stable orbit its gas falls straight in. */
export const DISK = { inner: R_ISCO, outer: 12 };

const COMMON = `
precision highp float;
precision highp sampler2D;
const float PI = 3.14159265;
uniform sampler2D uView;
uniform sampler2D uCurve;
uniform vec3 uEr;       // straight out from the hole
uniform vec3 uN;        // the disk's axis
uniform vec4 uObs;      // r, beta (falling), energy of a ray seen side on, the shadow's edge
uniform vec2 uLogs;     // the view table's two scales
uniform vec4 uBoost;    // an orbit's motion: direction, speed
/** How far round the hole this ray goes before the sky (x), and how far round it has come on its way in (y). */
vec2 sweep(float del) {
  float x = min(log(1.0 + abs(del) * ${(1 / EDGE).toFixed(1)}) * (del > 0.0 ? uLogs.x : uLogs.y), ${N - 1 - 0.001});
  int i = int(x);
  int row = del > 0.0 ? 0 : 1;
  vec4 t = vec4(texelFetch(uView, ivec2(i, row), 0).r, texelFetch(uView, ivec2(i + 1, row), 0).r, texelFetch(uView, ivec2(i, row + 3), 0).r, texelFetch(uView, ivec2(i + 1, row + 3), 0).r);
  return mix(t.xz, t.yw, fract(x));
}
float curveRow(float b) {
  float d = b - 2.5980762;
  float l = log(1.0 + abs(d) * ${(1 / CURVES.fine).toFixed(1)});
  return d < 0.0 ? 0.5 - l * ${(0.5 / CURVE_LOGS[0]).toFixed(7)} : 0.5 + l * ${(0.5 / CURVE_LOGS[1]).toFixed(7)};
}
float curve(float theta, float row) {
  vec2 t = textureLod(uCurve, vec2(theta * ${((CURVES.width - 1) / CURVES.thetaMax / CURVES.width).toFixed(8)} + ${(0.5 / CURVES.width).toFixed(8)}, row), 0.0).rg;
  return t.x + t.y * ${(1 / 2048).toFixed(10)};
}
`;

Effect.ShadersStore.holeVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 view;
uniform mat4 projection;
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projection * vec4(mat3(view) * position, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
}`;

Effect.ShadersStore.holeFragmentShader = `${COMMON}
precision highp samplerCube;
varying vec3 vDir;
uniform samplerCube uSky;
uniform sampler2D uNoise;
uniform mat4 uToSky;
uniform vec3 uDX;
uniform vec3 uDY;
uniform vec4 uDisk;     // shown, peak temperature (K), brightness, 1 = with Doppler and gravity's shift
uniform vec4 uGain;     // sky, disk, fade, rings marked
uniform vec4 uTime;     // seconds (disk's own), vignette, sky shift on, unused
uniform vec3 uForward;
const vec3 K = vec3(23590.0, 26160.0, 30940.0);          // hc/(k λ) at 610, 550 and 465 nm
const vec3 WHITE = vec3(36.69, 54.97, 115.8);            // exp(K / 6500) - 1
const vec3 SKYT = vec3(71.96, 115.3, 276.6);             // exp(K / 5500) - 1
vec3 heat(float t) { return WHITE / (exp(K / t) - 1.0); }

/** The disk where a ray cuts it at 1/r = u: its light (premultiplied) and how much it hides. */
vec4 gas(float u, float f, vec3 at, float b, float lz, float energy) {
  float cover = clamp((min(u + f * 0.5, ${(1 / DISK.inner).toFixed(6)}) - max(u - f * 0.5, ${(1 / DISK.outer).toFixed(6)})) / max(f, 1e-5), 0.0, 1.0);
  if (cover <= 0.0) return vec4(0.0);
  float r = 1.0 / clamp(u, ${(1 / DISK.outer).toFixed(6)}, ${(1 / DISK.inner - 0.0008).toFixed(6)});
  float omega = 0.70710678 * inversesqrt(r * r * r);
  // Streaks sheared round by the orbits: two copies, each wound from fresh and faded out before it winds too far.
  float turn = atan(dot(at, uDY), dot(at, uDX));
  float p = uTime.x * 0.04;
  float p1 = fract(p), p2 = fract(p + 0.5);
  float lod = log2(max(f * r * r * 100.0, 1.0));
  float a1 = (turn - omega * (p1 - 0.5) * 25.0) * 0.3183099;
  float a2 = (turn - omega * (p2 - 0.5) * 25.0) * 0.3183099;
  float n1 = textureLod(uNoise, vec2(a1 + floor(p) * 0.37, r * 0.28), lod).r;
  float n2 = textureLod(uNoise, vec2(a2 + floor(p + 0.5) * 0.37 + 0.5, r * 0.28), lod).g;
  float n = mix(n2, n1, 1.0 - abs(2.0 * p1 - 1.0));
  float edge = smoothstep(${DISK.outer.toFixed(1)}, ${(DISK.outer * 0.62).toFixed(1)}, r);
  float t = uDisk.y * sqrt(sqrt(max(0.004, 1.0 - sqrt(${DISK.inner.toFixed(1)} / r)) / (r * r * r))) * 4.671;
  t *= 0.86 + 0.28 * n;
  // Seen from here: the gas's own speed and its climb out of the hole (and yours) shift its light.
  float g = sqrt(1.0 - 1.5 / r) / (energy * (1.0 - omega * lz));
  t *= mix(1.0, g, uDisk.w);
  float alpha = cover * edge * clamp(0.62 + 0.6 * n, 0.0, 0.98);
  return vec4(min(heat(t) * uDisk.z * (0.35 + 1.3 * n * n), vec3(60.0)) * alpha, alpha);
}

vec3 film(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec3 d = normalize(vDir);
  float energy = 1.0;
  vec3 look = d;
  if (uBoost.w > 0.0) {
    float q = dot(d, uBoost.xyz);
    float gam = inversesqrt(1.0 - uBoost.w * uBoost.w);
    float den = 1.0 / (1.0 - uBoost.w * q);
    look = den * ((d - q * uBoost.xyz) / gam + (q - uBoost.w) * uBoost.xyz);
    energy = gam / den;
  }
  float c = dot(look, uEr);
  vec3 side = look - c * uEr;
  float s = length(side);
  vec3 et = side / max(s, 1e-6);
  float e = uObs.z + uObs.y * c;
  float b = e > 1e-4 ? uObs.x * s / e : 1e4;
  energy *= max(e, 1e-3);
  float a = atan(s, c);
  float del = uObs.w - a;
  vec2 sw = sweep(del);
  float S = sw.x;
  float pixel = fwidth(a), px = pixel * 0.75;
  float open = smoothstep(-px, px, del);

  // The sky. Its shift in brightness is halved (as a logarithm): the true one takes it past black and past white.
  vec3 dir = cos(S) * uEr + sin(S) * et;
  vec3 sky = textureCube(uSky, mat3(uToSky) * dir).rgb;
  sky *= sky * uGain.x;
  if (uTime.z > 0.5) sky *= min(sqrt(SKYT / (exp(K * energy / 5500.0) - 1.0)), vec3(5.0));
  vec3 col = sky * open;

  // The disk's plane, and the rings marked on it.
  if (b < 14.0 && (uDisk.x > 0.0 || uGain.w > 0.0)) {
    float na = dot(uEr, uN), nt = dot(et, uN);
    na = abs(na) < 1e-3 ? (na < 0.0 ? -1e-3 : 1e-3) : na;
    float ih = inversesqrt(na * na + nt * nt);
    float sp = abs(na) * ih, cp = -nt * sign(na) * ih;
    float phi = atan(sp, cp);
    vec3 at = cp * uEr + sp * et;
    float lz = -b * dot(cross(uEr, et), uN);
    float row = curveRow(b);
    vec2 swept = vec2(phi, phi + PI);
    vec2 th = min(abs(S - swept), sw.y + swept);
    vec2 u = vec2(curve(th.x, row), curve(th.y, row));
    // Past where the ray reaches the sky there is nothing to cut.
    if (del > 0.0) u *= step(swept, vec2(S));
    if (S < -50.0) u = vec2(0.0);   // a ray from the horizon itself: no light, and no disk on the way
    // How much u changes across this pixel. The second image crowds up to the shadow's edge faster than the
    // neighbouring pixels can tell, so there it comes from the logarithm it follows.
    vec2 f = max(fwidth(u), vec2(2e-4));
    f.y = max(f.y, 0.3 * pixel / (abs(del) + 0.25 * pixel));
    vec4 sum = vec4(0.0);
    if (uDisk.x > 0.0) {
      sum = gas(u.x, f.x, at, b, lz, energy);
      vec4 g2 = gas(u.y, f.y, -at, b, lz, energy);
      sum += g2 * (1.0 - sum.a);
      // The third image and all the rest are a line about 1/450 of the shadow's radius wide, thinner than a pixel
      // from most places: drawn as a soft line of that much light.
      float line = exp(-2.0 * del * del / (pixel * pixel)) * min(0.0022 * (PI - uObs.w) / pixel, 1.0);
      if (line > 0.01) sum += gas(0.22, 2e-4, at, b, lz, energy) * line * (1.0 - sum.a);
      sum *= uDisk.x;
    }
    col = col * (1.0 - sum.a) + sum.rgb * uGain.y;
    if (uGain.w > 0.0) {
      for (int k = 0; k < 2; k++) {
        float uu = k == 0 ? u.x : u.y, w = max((k == 0 ? f.x : f.y) * 1.4, 8e-4);
        float fine = clamp(0.03 / w, 0.0, 1.0);
        float i = 1.0 - smoothstep(0.4, 1.0, abs(uu - 0.33333) / w);
        float o = 1.0 - smoothstep(0.4, 1.0, abs(uu - 0.66667) / w);
        col += fine * uGain.w * (i * vec3(0.05, 0.7, 1.0) + o * vec3(1.0, 0.55, 0.05));
      }
    }
  }
  // Round the edge of what you see while you fall, if you want it: less rushing past the corner of the eye.
  col *= mix(1.0, smoothstep(0.62, 0.86, dot(d, uForward)), uTime.y);
  col = film(col * uGain.z);
  col = pow(col, vec3(0.4545)) + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

Effect.ShadersStore.holeStarsVertexShader = `${COMMON}
attribute vec3 position;
attribute vec3 star;     // magnitude, temperature (K), which image (0 the near way round, 1 the far way)
uniform mat4 view;
uniform mat4 projection;
uniform mat4 uFromSky;
uniform vec4 uPoint;     // pixel scale, fade, disk shown, sky gain
varying vec4 vStar;
float inv(float t) {
  float x = clamp(t / (2.0 * PI), 0.0, 1.0) * ${(N - 1).toFixed(1)};
  int i = min(int(x), ${N - 2});
  return mix(texelFetch(uView, ivec2(i, 2), 0).r, texelFetch(uView, ivec2(i + 1, 2), 0).r, x - float(i));
}
void main() {
  vec3 dir = mat3(uFromSky) * position;
  float c = clamp(dot(dir, uEr), -1.0, 1.0);
  vec3 side = dir - c * uEr;
  float s = max(length(side), 1e-5);
  vec3 et = side / s;
  float T = atan(s, c);
  if (star.z > 0.5) { T = 2.0 * PI - T; et = -et; }
  float a = inv(T);
  // Gravity's lens spreads or squeezes the sky: a star is brightened by as much as its patch of sky is enlarged.
  float da = (inv(T + 0.012) - inv(max(0.0, T - 0.012))) / (T < 0.012 ? T + 0.012 : 0.024);
  float mu = abs(sin(a) * da) / s;
  vec3 look = cos(a) * uEr + sin(a) * et;
  float e = uObs.z + uObs.y * cos(a);
  vec3 d = look;
  float energy = max(e, 1e-3);
  if (uBoost.w > 0.0) {
    float q = dot(look, uBoost.xyz);
    float gam = inversesqrt(1.0 - uBoost.w * uBoost.w);
    d = ((look - q * uBoost.xyz) / gam + (q + uBoost.w) * uBoost.xyz) / (1.0 + uBoost.w * q);
    energy *= gam * (1.0 - uBoost.w * dot(d, uBoost.xyz));
  }
  float t = star.y / energy;
  float shift = sqrt((exp(26160.0 / star.y) - 1.0) / (exp(26160.0 / t) - 1.0));
  float mag = star.x - 1.0857 * log(max(min(mu, 60.0) * min(shift, 60.0) * uPoint.w, 1e-9));
  // Hidden by the disk in front of it.
  float hide = 1.0;
  if (uPoint.z > 0.0) {
    float b = uObs.x * sin(a) / max(e, 1e-4);
    float na = dot(uEr, uN), nt = dot(et, uN);
    float phi = atan(abs(na), -nt * (na < 0.0 ? -1.0 : 1.0));
    float S = T, row = curveRow(b);
    for (int k = 0; k < 2; k++) {
      float p = phi + float(k) * PI;
      if (p > S) break;
      float u = curve(S - p, row);
      if (u > ${(1 / DISK.outer).toFixed(5)} && u < 0.33333) hide *= 1.0 - 0.85 * smoothstep(${(1 / DISK.outer).toFixed(5)}, ${(1 / DISK.outer * 1.3).toFixed(5)}, u);
    }
  }
  float bright = clamp(pow(10.0, -0.15 * (mag - 1.5)), 0.2, 1.0) * smoothstep(7.3, 6.0, mag) * hide * uPoint.y;
  vec3 tint = 1.0 / (exp(vec3(23590.0, 26160.0, 30940.0) / t) - 1.0) * vec3(36.69, 54.97, 115.8);
  tint /= max(tint.r, max(tint.g, tint.b));
  vStar = vec4(mix(vec3(1.0), tint, 0.6) * bright, 1.0);
  vec4 p = projection * vec4(mat3(view) * d, 1.0);
  gl_Position = bright < 0.02 || a >= uObs.w - 1e-5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p.xy, p.w * 0.9999, p.w);
  gl_PointSize = clamp(2.0 + (3.5 - mag) * 0.95, 2.0, 9.0) * uPoint.x;
}`;

Effect.ShadersStore.holeStarsFragmentShader = `
precision highp float;
varying vec4 vStar;
void main() {
  float k = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vStar.rgb * smoothstep(0.5, 0.15, k), 1.0);
}`;

/** A star's temperature from its B-V colour (Ballesteros 2012). */
const temperature = (bv) => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

/** Tiling noise, stretched round the disk into streaks; two different patterns in red and green. */
function noiseTexture(scene) {
  const W = 256, H = 256;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const data = new Uint8Array(W * H * 4);
  for (let ch = 0; ch < 2; ch++) {
    const sum = new Float32Array(W * H);
    let amp = 1;
    for (const [nx, ny] of [[3, 10], [5, 24], [9, 52], [16, 100], [32, 128]]) {
      const g = Float32Array.from({ length: nx * ny }, rnd);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const fx = (x / W) * nx, fy = (y / H) * ny;
          const x0 = Math.floor(fx), y0 = Math.floor(fy);
          const sx = fx - x0, sy = fy - y0;
          const tx = sx * sx * (3 - 2 * sx), ty = sy * sy * (3 - 2 * sy);
          const v = (i, j) => g[((y0 + j) % ny) * nx + ((x0 + i) % nx)];
          sum[y * W + x] += amp * ((v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - ty) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * ty);
        }
      }
      amp *= 0.62;
    }
    const sorted = Float32Array.from(sum).sort();
    const lo = sorted[Math.floor(W * H * 0.02)], hi = sorted[Math.floor(W * H * 0.98)];
    for (let i = 0; i < W * H; i++) data[i * 4 + ch] = Math.max(0, Math.min(255, (255 * (sum[i] - lo)) / (hi - lo)));
  }
  const t = RawTexture.CreateRGBATexture(data, W, H, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

export function createSky(scene, engine) {
  const table = new Float32Array(N * 5);
  const viewTex = new RawTexture(table, N, 5, Constants.TEXTUREFORMAT_R, scene, false, false, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  const curves = curveTable();
  // Half floats filter everywhere but hold only 11 bits: what they drop goes in a second channel.
  const half = new Uint16Array(curves.length * 2);
  for (let i = 0; i < curves.length; i++) {
    half[2 * i] = ToHalfFloat(curves[i]);
    half[2 * i + 1] = ToHalfFloat((curves[i] - FromHalfFloat(half[2 * i])) * 2048);
  }
  const curveTex = new RawTexture(half, CURVES.width, CURVES.height, Constants.TEXTUREFORMAT_RG, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
  for (const t of [viewTex, curveTex]) t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const cube = CubeTexture.CreateFromImages(['px', 'py', 'pz', 'nx', 'ny', 'nz'].map((f) => `${BASE}sky/${f}.jpg`), scene);
  const shared = ['view', 'projection', 'uEr', 'uN', 'uObs', 'uLogs', 'uBoost'];

  const box = new Mesh('sky', scene);
  const bd = new VertexData();
  bd.positions = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1];
  bd.indices = [0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0];
  bd.applyToMesh(box);
  const mat = new ShaderMaterial('hole', scene, { vertex: 'hole', fragment: 'hole' }, {
    attributes: ['position'],
    uniforms: [...shared, 'uToSky', 'uDX', 'uDY', 'uDisk', 'uGain', 'uTime', 'uForward'],
    samplers: ['uView', 'uCurve', 'uSky', 'uNoise'],
  });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setTexture('uSky', cube);
  mat.setTexture('uNoise', noiseTexture(scene));
  box.material = mat;

  const stars = new Mesh('stars', scene);
  const smat = new ShaderMaterial('stars', scene, { vertex: 'holeStars', fragment: 'holeStars' }, {
    attributes: ['position', 'star'],
    uniforms: [...shared, 'uFromSky', 'uPoint'],
    samplers: ['uView', 'uCurve'],
    needAlphaBlending: true,
  });
  smat.pointsCloud = true;
  smat.alphaMode = Constants.ALPHA_ONEONE;
  smat.disableDepthWrite = true;
  smat.backFaceCulling = false;
  stars.material = smat;
  stars.setEnabled(false);
  for (const m of [mat, smat]) {
    m.setTexture('uView', viewTex);
    m.setTexture('uCurve', curveTex);
  }
  for (const m of [box, stars]) {
    m.alwaysSelectAsActiveMesh = true;
    m.isPickable = false;
    m.renderingGroupId = 0;
    m.doNotSyncBoundingInfo = true;
  }
  const forward = new Vector3();
  mat.onBindObservable.add(() => {
    const cam = scene.activeCamera;
    if (!cam) return;
    cam.getDirectionToRef(Vector3.Forward(), forward);
    mat.getEffect()?.setVector3('uForward', forward);
  });

  const ready = fetch(`${BASE}sky/stars.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`stars.bin: ${r.status}`))))
    .then((buf) => {
      const v = new DataView(buf);
      const n = Math.floor(buf.byteLength / 10);
      const pos = new Float32Array(n * 2 * 3), star = new Float32Array(n * 2 * 3);
      for (let i = 0; i < n; i++) {
        const o = i * 10;
        const d = new Vector3(v.getInt16(o, true), v.getInt16(o + 2, true), v.getInt16(o + 4, true)).normalize();
        const mag = v.getInt16(o + 6, true) / 100, t = temperature(Math.max(-0.35, v.getInt16(o + 8, true) / 1000));
        for (let k = 0; k < 2; k++) {
          d.toArray(pos, (i * 2 + k) * 3);
          star.set([mag, t, k], (i * 2 + k) * 3);
        }
      }
      stars.setVerticesData('position', pos, false, 3);
      stars.setVerticesData('star', star, false, 3);
      stars.setIndices(Array.from({ length: n * 2 }, (_, i) => i));
      stars.setEnabled(true);
    })
    .catch((err) => console.warn('[hole] no stars', err));

  let was = '';
  const set4 = (m, name, x, y, z, w) => m.setVector4(name, new Vector4(x, y, z, w));
  return {
    ready,
    mesh: box,
    stars,
    /**
     * Puts the view at r in a frame ('hover' or 'fall'); `er`, `n`, `dx`, `dy` are world directions (straight out from
     * the hole, the disk's axis and two across it), toSky/fromSky turn the world into the star map's frame and back.
     */
    update({ r, frame, er, n, dx, dy, toSky, fromSky, boost, disk, peak, bright, shift, skyGain, diskGain, fade, marks, time, vignette }) {
      const key = `${frame}${r.toFixed(6)}`;
      if (key !== was) {
        was = key;
        const t = viewTable(r, frame, N, table);
        inverseTable(t, N, N, table.subarray(N * 2, N * 3));
        viewTex.update(table);
        for (const m of [mat, smat]) {
          const energy = frame === 'hover' ? Math.sqrt(1 - 1 / r) : 1;
          set4(m, 'uObs', r, frame === 'fall' ? 1 / Math.sqrt(r) : 0, energy, t.edge);
          m.setVector2('uLogs', new Vector2((N - 1) / t.k[0], (N - 1) / t.k[1]));
        }
      }
      for (const m of [mat, smat]) {
        m.setVector3('uEr', er);
        m.setVector3('uN', n);
        set4(m, 'uBoost', boost.dir.x, boost.dir.y, boost.dir.z, boost.speed);
      }
      mat.setMatrix('uToSky', toSky);
      smat.setMatrix('uFromSky', fromSky);
      mat.setVector3('uDX', dx);
      mat.setVector3('uDY', dy);
      set4(mat, 'uDisk', disk, peak, bright, shift ? 1 : 0);
      set4(mat, 'uGain', skyGain, diskGain, fade, marks);
      set4(mat, 'uTime', time, vignette, 1, 0);
      const px = scene.activeCamera && engine.getRenderHeight() / 1000;
      set4(smat, 'uPoint', Math.max(1, px || 1), fade, disk, Math.max(0.02, skyGain / 0.32));
    },
  };
}

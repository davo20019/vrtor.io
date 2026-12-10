// The worlds' surfaces, rings, air, the Sun and the sky. Everything about one world is worked out in its own frame:
// its axis is +Y, its radius at the equator is 1, and `sun` and `eye` come in already turned into that frame, so the
// rings' shadow on the planet and the planet's on the rings are plain geometry.
import { Constants, Effect, RawTexture, ShaderMaterial, Texture } from '@babylonjs/core';

Effect.ShadersStore.solVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}`;

const COMMON = `
precision highp float;
varying vec3 vP;
uniform vec3 sun;
uniform vec3 eye;
uniform float f;
const float PI = 3.14159265;
vec3 srgb(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

const RINGS = `
uniform sampler2D ringMap;
vec4 ringAt(float r) {
  float u = (r * 60268.0 - 74000.0) / 67000.0;
  float w = max(fwidth(u), 1e-5);
  return texture2D(ringMap, vec2(u, 0.5)) * smoothstep(0.0, w, u) * smoothstep(1.0, 1.0 - w, u);
}
float ringTau(float a) { return -log(1.0 - min(a, 0.988)); }
`;

Effect.ShadersStore.solBodyFragmentShader = `
#extension GL_OES_standard_derivatives : enable
${COMMON}
uniform sampler2D map;
uniform sampler2D slopeMap;
uniform sampler2D extraMap;
uniform vec3 tint;
uniform vec3 air;
uniform float airAmount;
uniform float spin;
uniform float drift;
uniform float slopeGain;
uniform float hasMap;
uniform float ambient;
${RINGS}
vec4 sphereTex(sampler2D t, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(t, uv, dx, dy); }
void main() {
  vec3 p = normalize(vP);
  vec3 P = vec3(p.x, p.y * f, p.z);
  vec3 n = normalize(vec3(p.x, p.y / f, p.z));
  vec3 n0 = n;
  float lon = atan(p.z, p.x);
  float lat = asin(clamp(p.y, -1.0, 1.0));
  vec2 uv = vec2((lon - spin) / (2.0 * PI) + 0.5, 0.5 - lat / PI);
  // The map wraps: the jump in longitude on the far side must not pick a blurred mip.
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= floor(dx.x + 0.5);
  dy.x -= floor(dy.x + 0.5);
  uv.x = fract(uv.x);
  vec3 alb = tint;
  if (hasMap > 0.5) alb *= pow(sphereTex(map, uv, dx, dy).rgb, vec3(2.2));
  vec3 V = normalize(eye - P);
  #ifdef SLOPE
  vec2 s = (sphereTex(slopeMap, uv, dx, dy).rg - 0.5) * 2.0 * slopeGain;
  float cl = cos(lat);
  vec3 east = vec3(-sin(lon), 0.0, cos(lon));
  vec3 north = vec3(-sin(lat) * cos(lon), cl, -sin(lat) * sin(lon));
  n = normalize(n - (s.x * east + s.y * north) * smoothstep(0.0, 0.1, cl));
  #endif
  float g0 = dot(n0, sun);
  float ci = max(dot(n, sun), 0.0);
  float ce = max(dot(n0, V), 0.0);
  float lit;
  #if defined(ROCK)
    // Airless ground throws light back the way it came (Lommel-Seeliger), which keeps the edge of the disc bright.
    lit = mix(2.0 * ci / (ci + max(ce, 0.03)) * 0.62, ci, 0.45) * smoothstep(-0.02, 0.05, g0);
  #elif defined(GAS)
    lit = pow(max(g0, 0.0), 1.1) * mix(0.62, 1.0, pow(ce, 0.5));
  #elif defined(CLOUD)
    lit = pow(max(g0 * 0.92 + 0.08, 0.0), 0.9) * mix(0.75, 1.0, pow(ce, 0.5));
  #elif defined(ICE)
    lit = ci * 1.02;
  #else
    lit = ci;
  #endif
  #ifdef RINGED
    // Sampled on every pixel, shaded or not: a texture read inside a branch has no mip to go by.
    float t = -P.y / (abs(sun.y) < 0.01 ? 0.01 : sun.y);
    float a = ringAt(length((P + t * sun).xz)).a * step(0.0, t);
    lit *= mix(0.07, 1.0, exp(-ringTau(a) / max(abs(sun.y), 0.12)));
  #endif
  vec3 col;
  #ifdef EARTH
    vec2 cuv = vec2(uv.x + drift, uv.y);
    float cloud = smoothstep(0.1, 0.92, sphereTex(extraMap, cuv, dx, dy).g);
    float lamps = sphereTex(extraMap, uv, dx, dy).r;
    float sea = smoothstep(0.004, 0.03, alb.b - alb.r * 1.15);
    vec3 H = normalize(sun + V);
    float glint = sea * pow(max(dot(n, H), 0.0), 60.0) * 0.55 * (1.0 - cloud);
    vec3 ground = alb * 1.15 + sea * vec3(0.0, 0.006, 0.016);
    col = mix(ground, vec3(0.92), cloud * 0.95) * lit * 1.3 + glint * smoothstep(0.0, 0.2, g0);
    float night = smoothstep(0.08, -0.16, g0);
    col += lamps * lamps * vec3(1.0, 0.72, 0.36) * night * (1.0 - cloud * 0.75) * 1.5;
    col += mix(ground, vec3(0.5), cloud) * night * 0.012;
  #else
    col = alb * lit * 1.08;
    col += alb * ambient;
  #endif
  // Air: a veil that thickens towards the edge of the disc, on the lit side.
  float rim = pow(1.0 - ce, 3.0);
  float day = smoothstep(-0.18, 0.4, g0);
  col = mix(col, air * day, clamp(rim * airAmount * 0.75, 0.0, 1.0));
  gl_FragColor = vec4(srgb(col), 1.0);
}`;

Effect.ShadersStore.solRingFragmentShader = `
#extension GL_OES_standard_derivatives : enable
${COMMON}
${RINGS}
void main() {
  float r = length(vP.xz);
  vec4 c = ringAt(r);
  vec3 V = normalize(eye - vP);
  float tau = ringTau(c.a);
  float mu = max(abs(V.y), 0.03);
  float mu0 = max(abs(sun.y), 0.2);
  float I;
  if (V.y * sun.y > 0.0) I = 2.3 * mu0 / (mu + mu0) * (1.0 - exp(-tau * (1.0 / mu + 1.0 / mu0)));
  else {
    // The far side: light that has come through. Thin rings glow, the thick B ring goes dark.
    float d = mu0 - mu;
    d = abs(d) < 0.01 ? 0.01 : d;
    I = 3.4 * mu0 / d * (exp(-tau / mu0) - exp(-tau / mu)) + 0.02 * c.a;
  }
  // The planet's shadow.
  vec3 q = vP * vec3(1.0, 1.0 / f, 1.0);
  vec3 s = sun * vec3(1.0, 1.0 / f, 1.0);
  float b = dot(q, s), a = dot(s, s);
  float near = sqrt(max(dot(q, q) - b * b / a, 0.0));
  float shade = b < 0.0 ? smoothstep(0.985, 1.005, near) : 1.0;
  float alpha = 1.0 - exp(-tau / mu);
  vec3 col = pow(c.rgb, vec3(2.2)) * I * (0.025 + 0.975 * shade);
  gl_FragColor = vec4(srgb(col) * alpha, alpha);
}`;

Effect.ShadersStore.solAirFragmentShader = `
${COMMON}
uniform vec3 air;
uniform float airAmount;
uniform float top;
void main() {
  // How close the line of sight passes to the world's middle: a glow just above its edge, on the sunlit side.
  vec3 P = vP * top;
  vec3 d = normalize(P - eye);
  float t = -dot(eye, d);
  vec3 c = eye + d * t;
  float h = length(c);
  float glow = smoothstep(0.975, 1.0, h) * exp(-max(h - 1.0, 0.0) * 60.0) * smoothstep(top, 1.0 + (top - 1.0) * 0.4, h);
  glow *= smoothstep(-0.25, 0.35, dot(c / h, sun));
  // Blended onto the eye's scale directly, so it fades out smoothly.
  gl_FragColor = vec4(pow(air, vec3(1.0 / 2.2)) * glow * airAmount * 0.8, 1.0);
}`;

Effect.ShadersStore.solSunFragmentShader = `
${COMMON}
uniform sampler2D grain;
uniform float time;
uniform float fine;
float g3(vec3 p, vec3 w, float s, vec2 o) {
  return texture2D(grain, p.yz * s + o).r * w.x + texture2D(grain, p.zx * s + o).r * w.y + texture2D(grain, p.xy * s + o).r * w.z;
}
float b3(vec3 p, vec3 w, float s, vec2 o) {
  return texture2D(grain, p.yz * s + o).g * w.x + texture2D(grain, p.zx * s + o).g * w.y + texture2D(grain, p.xy * s + o).g * w.z;
}
void main() {
  vec3 p = normalize(vP);
  vec3 w = pow(abs(p), vec3(6.0));
  w /= w.x + w.y + w.z;
  float mu = max(dot(p, normalize(eye - p)), 0.0);
  // Two sheets of cells, one swelling as the other sinks, at unlike scales so no pattern repeats.
  float k = 0.5 + 0.5 * sin(time * 0.4);
  float cells = mix(g3(p, w, fine, vec2(0.0, time * 0.001)), g3(p, w, fine * 0.83, vec2(0.37, -time * 0.001)), k);
  float mottle = b3(p, w, fine > 8.0 ? 3.1 : 0.55, vec2(0.13, 0.4));
  // Up close there are more, smaller spots.
  float near = fine > 8.0 ? 7.0 : 1.0;
  float few = fine > 8.0 ? 0.06 : 0.0;
  // Spots keep to two belts either side of the equator.
  float belt = smoothstep(0.24, 0.08, abs(abs(p.y) - 0.3));
  float field = b3(p + 0.16 * vec3(mottle, b3(p.zxy, w.zxy, 1.3, vec2(0.3)), b3(p.yzx, w.yzx, 1.1, vec2(0.6))), w, 0.75 * near, vec2(0.71, 0.29)) + (cells - 0.5) * 0.02;
  float pen = smoothstep(0.31 - few, 0.295 - few, field) * belt;
  float umb = smoothstep(0.275 - few, 0.255 - few, field) * belt;
  // The bright network round the spots and towards the edge.
  float fac = smoothstep(0.34 - few, 0.31 - few, field) * belt * (1.0 - mu) * 0.6;
  // The edge is dimmer and redder: there you see only the cooler gas higher up.
  vec3 limb = vec3(1.0) - vec3(0.34, 0.58, 0.82) * (1.0 - pow(mu, 0.75));
  vec3 col = vec3(1.0, 0.80, 0.46) * limb;
  col *= 0.78 + 0.26 * cells + 0.24 * (mottle - 0.5) + fac;
  col *= mix(vec3(1.0), vec3(0.66, 0.56, 0.44), pen);
  col *= mix(vec3(1.0), vec3(0.3, 0.2, 0.12), umb);
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

Effect.ShadersStore.solUvVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

Effect.ShadersStore.solGlowFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform float strength;
void main() {
  float r = length(vUv - 0.5) * 2.0 * 3.0;
  float g = exp(-max(r - 1.0, 0.0) * 3.4) * 0.5 + exp(-max(r - 1.0, 0.0) * 11.0) * 0.35;
  g *= smoothstep(3.0, 1.6, r);
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * g * strength, 1.0);
}`;

Effect.ShadersStore.solSkyFragmentShader = `
precision highp float;
varying vec3 vP;
uniform sampler2D map;
void main() {
  vec3 p = normalize(vP);
  vec2 uv = vec2(atan(p.z, p.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(p.y, -1.0, 1.0)) / 3.14159265);
  gl_FragColor = vec4(textureLod(map, uv, 0.0).rgb * 0.34, 1.0);
}`;

Effect.ShadersStore.solPointsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec4 vColor;
void main() {
  vColor = color;
  gl_Position = worldViewProjection * vec4(position, 1.0);
  gl_PointSize = 8.0 * color.a;
}`;

Effect.ShadersStore.solPointsFragmentShader = `
precision highp float;
varying vec4 vColor;
void main() {
  float a = smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vColor.rgb * a, 1.0);
}`;

Effect.ShadersStore.solFloorFragmentShader = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec3 vP;
uniform float reach;
uniform float cell;
void main() {
  vec2 q = vP.xz / cell;
  vec2 w = fwidth(q) * 1.2;
  vec2 l = smoothstep(w, vec2(0.0), abs(fract(q - 0.5) - 0.5));
  float g = max(l.x, l.y) * smoothstep(0.5, 0.05, max(w.x, w.y));
  float d = length(vP.xz);
  gl_FragColor = vec4(vec3(0.25, 0.4, 0.62) * g * 0.22 * smoothstep(reach, reach * 0.15, d), 1.0);
}`;

const WORLD = ['world', 'viewProjection', 'sun', 'eye', 'f'];

export function bodyMaterial(scene, name, defines) {
  return new ShaderMaterial(name, scene, { vertex: 'sol', fragment: 'solBody' }, {
    attributes: ['position'],
    uniforms: [...WORLD, 'tint', 'air', 'airAmount', 'spin', 'drift', 'slopeGain', 'hasMap', 'ambient'],
    samplers: ['map', 'slopeMap', 'extraMap', 'ringMap'],
    defines,
  });
}

export function ringMaterial(scene) {
  const m = new ShaderMaterial('rings', scene, { vertex: 'sol', fragment: 'solRing' }, { attributes: ['position'], uniforms: WORLD, samplers: ['ringMap'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  m.backFaceCulling = false;
  return m;
}

export function airMaterial(scene, name) {
  const m = new ShaderMaterial(`${name}-air`, scene, { vertex: 'sol', fragment: 'solAir' }, { attributes: ['position'], uniforms: [...WORLD, 'air', 'airAmount', 'top'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.disableDepthWrite = true;
  return m;
}

export function sunMaterial(scene) {
  const m = new ShaderMaterial('sun', scene, { vertex: 'sol', fragment: 'solSun' }, { attributes: ['position'], uniforms: [...WORLD, 'time', 'fine'], samplers: ['grain'] });
  m.setTexture('grain', grainTexture(scene));
  return m;
}

export function glowMaterial(scene) {
  const m = new ShaderMaterial('glow', scene, { vertex: 'solUv', fragment: 'solGlow' }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'strength'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.disableDepthWrite = true;
  m.backFaceCulling = false;
  m.setFloat('strength', 1);
  return m;
}

export function skyMaterial(scene, url) {
  const m = new ShaderMaterial('sky', scene, { vertex: 'sol', fragment: 'solSky' }, { attributes: ['position'], uniforms: ['world', 'viewProjection'], samplers: ['map'] });
  const t = new Texture(url, scene, true, false);
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  m.setTexture('map', t);
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  return m;
}

export function pointsMaterial(scene, name) {
  const m = new ShaderMaterial(name, scene, { vertex: 'solPoints', fragment: 'solPoints' }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.pointsCloud = true;
  m.disableDepthWrite = true;
  return m;
}

export function floorMaterial(scene, reach, cell) {
  const m = new ShaderMaterial('floor', scene, { vertex: 'sol', fragment: 'solFloor' }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'reach', 'cell'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.disableDepthWrite = true;
  m.setFloat('reach', reach);
  m.setFloat('cell', cell);
  return m;
}

/** A tile: red, bright cells with dark lanes between, like the Sun's granules; green, smooth blotches (for its spots). */
function grainTexture(scene) {
  const N = 256, cells = 22;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pts = Array.from({ length: cells * cells }, () => [rnd(), rnd(), rnd()]);
  const octaves = [4, 8, 16].map((n) => ({ n, v: Array.from({ length: n * n }, rnd) }));
  const ease = (t) => t * t * (3 - 2 * t);
  const blotch = (x, y) => octaves.reduce((sum, { n, v }, o) => {
    const fx = (x / N) * n, fy = (y / N) * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = ease(fx - ix), ty = ease(fy - iy);
    const at = (i, j) => v[((iy + j) % n) * n + ((ix + i) % n)];
    return sum + ((at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty) * [0.55, 0.3, 0.15][o];
  }, 0);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * cells, fy = (y / N) * cells, cx = Math.floor(fx), cy = Math.floor(fy);
      let d1 = 9, d2 = 9, v = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const q = pts[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
          const d = Math.hypot(cx + i + q[0] - fx, cy + j + q[1] - fy);
          if (d < d1) { d2 = d1; d1 = d; v = q[2]; } else if (d < d2) d2 = d;
        }
      }
      const o = (y * N + x) * 4;
      data[o] = 255 * Math.min(1, Math.max(0, 0.1 + Math.min(1, (d2 - d1) * 2.6) * (0.55 + 0.35 * v)));
      data[o + 1] = 255 * blotch(x, y);
      data[o + 3] = 255;
    }
  }
  const t = RawTexture.CreateRGBATexture(data, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 4;
  return t;
}

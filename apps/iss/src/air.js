// The air round the Earth, by the sums that make its colours: small molecules scatter blue most (Rayleigh), dust and
// haze scatter all colours forward (Mie), ozone takes out orange. Sunlight grazing the edge loses its blue, so the
// edge glows red and orange below blue at each sunrise and sunset: nothing here is painted.
import { Engine, RawTexture, Texture } from '@babylonjs/core';
import { RE } from './orbit.js';

export const TOP = 100;                                         // km: air above this is too thin to see
const RAY = [5.802e-3, 13.558e-3, 33.1e-3], MIE = 2.2e-3, MIE_OUT = 2.6e-3, OZONE = [0.5e-3, 0.9e-3, 0.085e-3];   // per km at the ground
const HR = 8, HM = 1.2;
const density = (h) => [Math.exp(-h / HR), Math.exp(-h / HM), Math.max(0, 1 - Math.abs(h - 25) / 15)];

/** How much sunlight of each colour reaches a place `h` km up where the Sun's height is `mu` (the sine of it). */
export function sunThrough(h, mu) {
  const r = RE + h, b = r * mu, c = r * r - (RE + TOP) ** 2;
  if (mu < 0 && r * Math.sqrt(1 - mu * mu) < RE - 1) return [0, 0, 0];
  let from = 0;
  const D = b * b - c;
  if (D <= 0) return [1, 1, 1];
  const to = -b + Math.sqrt(D);
  if (to <= 0) return [1, 1, 1];
  if (c > 0) from = Math.max(0, -b - Math.sqrt(D));
  const n = 80, step = (to - from) / n, sum = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const s = from + (i + 0.5) * step;
    const at = Math.max(0, Math.sqrt(r * r + s * s + 2 * s * b) - RE);
    density(at).forEach((d, k) => { sum[k] += d * step; });
  }
  return [0, 1, 2].map((k) => Math.exp(-(RAY[k] * sum[0] + MIE_OUT * sum[1] + OZONE[k] * sum[2])));
}

/** sunThrough as a picture for the shaders: across, the Sun's height; up, how high the place is. */
export function sunTable(scene) {
  const W = 256, H = 64, data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const s = (i / (W - 1)) * 1.55 - 0.55, mu = Math.sign(s) * s * s, h = (j / (H - 1)) ** 2 * TOP;
    const t = sunThrough(h, mu);
    for (let k = 0; k < 3; k++) data[(j * W + i) * 4 + k] = Math.round(Math.sqrt(t[k]) * 255);
    data[(j * W + i) * 4 + 3] = 255;
  }
  const t = new RawTexture(data, W, H, Engine.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

/** For the shaders: sunAt(height, sun's height), and air(): what the air along a line of sight adds and lets through. Places are km from the Earth's middle. */
export const AIR = `
uniform sampler2D sunTable;
vec3 sunAt(float h, float mu) {
  float s = sign(mu) * sqrt(abs(mu));
  vec3 t = textureLod(sunTable, vec2((s + 0.55) / 1.55 * (255.0 / 256.0) + 0.5 / 256.0, sqrt(clamp(h / ${TOP.toFixed(1)}, 0.0, 1.0)) * (63.0 / 64.0) + 0.5 / 64.0), 0.0).rgb;
  return t * t;
}
const vec3 RAY = vec3(5.802e-3, 13.558e-3, 33.1e-3);
const vec3 OZONE = vec3(0.5e-3, 0.9e-3, 0.085e-3);
void air(vec3 eye, vec3 dir, vec3 sun, float end, out vec3 adds, out vec3 lets) {
  float b = dot(eye, dir);
  float c = dot(eye, eye) - ${((RE + TOP) ** 2).toFixed(1)};
  float D = b * b - c;
  adds = vec3(0.0);
  lets = vec3(1.0);
  if (D <= 0.0) return;
  float from = max(0.0, -b - sqrt(D));
  float to = min(end, -b + sqrt(D));
  if (to <= from) return;
  float nearest = clamp(-b, from, to);
  float cosSun = dot(dir, sun);
  float pr = 0.0597 * (1.0 + cosSun * cosSun);
  float pm = 0.0796 * 0.4224 / pow(1.5776 - 1.52 * cosSun, 1.5);
  vec3 depth = vec3(0.0);
  float was = from;
  for (int i = 0; i < STEPS; i++) {
    // Finer steps where the line comes nearest the ground.
    float q = (float(i) + 1.0) / float(STEPS);
    float at = to < end ? from + (to - from) * q : to - (to - from) * (1.0 - q) * (1.0 - q);
    float mid = (was + at) * 0.5, len = at - was;
    was = at;
    vec3 p = eye + dir * mid;
    float r = length(p), h = max(0.0, r - ${RE.toFixed(1)});
    vec3 d = vec3(exp(-h / ${HR.toFixed(1)}), exp(-h / ${HM.toFixed(1)}), max(0.0, 1.0 - abs(h - 25.0) / 15.0)) * len;
    vec3 out1 = RAY * d.x + vec3(${MIE_OUT} * d.y) + OZONE * d.z;
    vec3 half1 = lets * exp(-0.5 * out1);
    float mu = dot(p, sun) / r;
    vec3 lit = sunAt(h, mu);
    // Light that has already been scattered once lights the air too: a soft blue, into the dusk.
    vec3 soft = vec3(0.26, 0.36, 0.46) * smoothstep(-0.16, 0.35, mu);
    adds += half1 * 3.14159 * (lit * (RAY * d.x * pr + ${MIE} * d.y * pm) + soft * (RAY * d.x * 0.0796 + ${MIE} * d.y * 0.05));
    lets *= exp(-out1);
  }
}
`;

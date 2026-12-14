// One light, one sky and one haze for everything in the valley, written once and shared by every shader here:
// the ground, the water, the buildings and the people. Depth is logarithmic (worked out per vertex, so the GPU's early
// depth test still works): the view runs from your feet to Popocatepetl, 70 km off, and an ordinary depth buffer
// can't tell a house 5 km away from the one behind it.
import { Color3, Effect, Matrix, RawTexture, ShaderMaterial, Vector3 } from '@babylonjs/core';

/** The camera's far plane (m): the valley's far side and the volcanoes are inside it. */
export const FAR = 200000;
export const NEAR = 0.05;
const LOGC = (2 / Math.log2(FAR + 1)).toFixed(8);

/** What every material reads each frame. */
export const light = {
  sunDir: new Vector3(0.6, 0.1, -0.2),     // towards the sun
  sun: new Color3(1, 0.8, 0.6),
  sky: new Color3(0.4, 0.5, 0.65),         // light from the sky above
  ground: new Color3(0.25, 0.22, 0.17),    // light from the ground below
  zenith: new Color3(0.2, 0.35, 0.6),
  horizon: new Color3(0.8, 0.7, 0.6),
  glow: new Color3(1, 0.6, 0.3),
  haze: 0.000032,                          // extinction per metre near the lake
  mist: 0,                                 // extra extinction per metre in the low layer over the water at dawn
  eye: new Vector3(),
  time: 0,
};

Effect.IncludesShadersStore.tenoDepth = `
gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w)) * ${LOGC} - 1.0) * gl_Position.w;`;

Effect.IncludesShadersStore.tenoLight = `
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 skyLight;
uniform vec3 groundLight;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 glow;
uniform float haze;
uniform float mist;
uniform vec3 eye;
uniform float time;
// How much of the sun reaches the point being shaded (set from the shadow map before lit(), where there is one).
float sunVis = 1.0;

// The sky's colour looking along dir (unit): blue overhead, paler and warmer at the horizon, glowing round the sun.
vec3 skyColour(vec3 dir) {
  float up = max(dir.y, 0.0);
  float toward = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5), normalize(vec3(sunDir.x, 0.0, sunDir.z) + 1e-5)), 0.0);
  vec3 c = mix(horizon, zenith, pow(up, 0.38));
  float cs = max(dot(dir, sunDir), 0.0);
  c += glow * (pow(cs, 6.0) * 0.55 + pow(toward, 3.0) * 0.35 * (1.0 - up)) * (1.0 - up * 0.6);
  c += vec3(1.0, 0.95, 0.85) * (pow(cs, 4000.0) * 40.0 + pow(cs, 400.0) * 0.6) * smoothstep(-0.02, 0.01, sunDir.y);
  return c;
}

// Air between the eye and a point p: Mie-like haze that takes on the sky's colour behind it, thinner with height.
vec3 aerial(vec3 col, vec3 p) {
  vec3 v = p - eye;
  float d = length(v);
  vec3 dir = v / max(d, 1e-3);
  // Thinner air above the lake: integrated exponential falloff (scale height 1.6 km).
  float hy = max(abs(v.y), 1.0);
  float fall = (1.0 - exp(-hy / 1600.0)) * 1600.0 / hy;
  float tau = haze * d * mix(1.0, fall, clamp(hy / 200.0, 0.0, 1.0)) * exp(-max(eye.y, 0.0) / 1600.0);
  // Mist lying on the lake in the first hours: a layer some 25 m deep, the part of the ray inside it.
  float lo = min(eye.y, p.y), hi = max(eye.y, p.y);
  float inside = hi - lo < 1.0 ? exp(-max(lo, 0.0) / 25.0) : 25.0 * (exp(-max(lo, 0.0) / 25.0) - exp(-max(hi, 0.0) / 25.0)) / (hi - lo);
  tau += mist * d * inside;
  float t = 1.0 - exp(-tau);
  vec3 air = skyColour(normalize(vec3(dir.x, max(dir.y, 0.0) * 0.5 + 0.015, dir.z)));
  return mix(col, air, t);
}

// Diffuse light on a surface with normal n (unit) and albedo a; ao darkens what the sky can't reach.
vec3 lit(vec3 a, vec3 n, float ao) {
  float sunUp = smoothstep(-0.03, 0.06, sunDir.y);
  vec3 d = sunColor * max(dot(n, sunDir), 0.0) * sunUp * sunVis;
  vec3 amb = mix(groundLight, skyLight, n.y * 0.5 + 0.5) * ao;
  return a * (d + amb);
}

// Filmic tone curve and sRGB, as the picture is shown.
vec3 finish(vec3 c) {
  // Exposure: lime plaster in full sun sits below the curve's shoulder, so it keeps its texture instead of going flat.
  c = max(c, 0.0) * 0.72;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

// The sun's shadows, from a depth map drawn round the eye (shadow.js): 3 x 3 samples, fading out at its edges.
Effect.IncludesShadersStore.tenoShadow = `
uniform mat4 shadowMatrix;
uniform sampler2D shadowMap;
uniform vec3 shadowParams;   // texel size, bias, on
float unpackDepth(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
float sunShadow(vec3 p, vec3 n) {
  if (shadowParams.z < 0.5) return 1.0;
  vec4 q = shadowMatrix * vec4(p + n * 0.32, 1.0);
  vec3 s = q.xyz / q.w;
  vec2 uv = s.xy * 0.5 + 0.5;
  vec2 e = min(uv, 1.0 - uv);
  if (min(e.x, e.y) < 0.0) return 1.0;
  // A box filter two texels wide, on texel centres, weighted by where the point falls between them: nine taps, and
  // edges that slide smoothly instead of stepping texel by texel.
  float z = s.z * 0.5 + 0.5 - shadowParams.y, t = shadowParams.x, sum = 0.0;
  vec2 f = uv / t - 1.0, b = floor(f), fr = f - b;
  vec3 wx = vec3(1.0 - fr.x, 1.0, fr.x), wy = vec3(1.0 - fr.y, 1.0, fr.y);
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {
    vec2 c = (b + vec2(float(i), float(j)) + 0.5) * t;
    sum += wx[i] * wy[j] * step(z, unpackDepth(texture2D(shadowMap, c)));
  }
  return mix(1.0, sum / 4.0, smoothstep(0.0, 0.06, min(e.x, e.y)));
}`;

const LIGHT_UNIFORMS = ['sunDir', 'sunColor', 'skyLight', 'groundLight', 'zenith', 'horizon', 'glow', 'haze', 'mist', 'eye', 'time'];
const mats = new Set();

/** The sun's shadow map and its matrix, once shadow.js has made them; a white texel until then. */
export const sunShadow = { map: null, matrix: Matrix.Identity(), params: new Vector3(0, 0, 0) };
const shadowed = new Set();
let blank = null;

/** A ShaderMaterial that is lit and hazed by `light`; with `shadow`, it also takes the sun's shadows. */
export function shaderMaterial(scene, name, shader, { attributes = ['position', 'normal'], uniforms = [], samplers = [], defines = [], needAlphaBlending = false, shadow = false } = {}) {
  const m = new ShaderMaterial(name, scene, shader, {
    attributes,
    uniforms: ['world', 'viewProjection', ...LIGHT_UNIFORMS, ...uniforms, ...(shadow ? ['shadowMatrix', 'shadowParams'] : [])],
    samplers: [...samplers, ...(shadow ? ['shadowMap'] : [])],
    defines: [...defines, ...(shadow ? ['#define SUN_SHADOW'] : [])],
    needAlphaBlending,
  });
  mats.add(m);
  if (shadow) {
    blank ??= new RawTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 5, scene, false);
    m.setTexture('shadowMap', blank);
    shadowed.add(m);
    m.onDisposeObservable.add(() => shadowed.delete(m));
  }
  m.onDisposeObservable.add(() => mats.delete(m));
  return m;
}

/** Hands this frame's light to every material. */
export function updateLight(eye) {
  light.eye.copyFrom(eye);
  for (const m of mats) {
    m.setVector3('sunDir', light.sunDir);
    m.setColor3('sunColor', light.sun);
    m.setColor3('skyLight', light.sky);
    m.setColor3('groundLight', light.ground);
    m.setColor3('zenith', light.zenith);
    m.setColor3('horizon', light.horizon);
    m.setColor3('glow', light.glow);
    m.setFloat('haze', light.haze);
    m.setFloat('mist', light.mist);
    m.setVector3('eye', light.eye);
    m.setFloat('time', light.time);
  }
  for (const m of shadowed) {
    if (sunShadow.map) m.setTexture('shadowMap', sunShadow.map);
    m.setMatrix('shadowMatrix', sunShadow.matrix);
    m.setVector3('shadowParams', sunShadow.params);
  }
}

// --- Things built of coloured parts: buildings, causeways, boats, people. ---
// Vertex colour rgb is the albedo; alpha is how much sky reaches it (baked occlusion). Instances may tint the parts
// whose albedo is pure white-ish (paint) with `tint`.
Effect.ShadersStore.tenoSolidVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
#ifdef TINTED
attribute vec4 tint;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
#ifdef FRAG_DEPTH
varying float vDepth;
#endif
void main() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#else
  mat4 w = world;
#endif
#ifdef TINTED
  vec4 c = color;
  // Parts painted with the "cloth" key colour (pure magenta) take the instance's tint.
  float key = step(0.9, c.r) * step(c.g, 0.1) * step(0.9, c.b);
  c.rgb = mix(c.rgb, tint.rgb, key);
  vColor = c;
#else
  vColor = color;
#endif
  vec4 p = w * vec4(position, 1.0);
  vPos = p.xyz;
  vNormal = normalize(mat3(w) * normal);
  gl_Position = viewProjection * p;
#ifdef FRAG_DEPTH
  vDepth = 1.0 + gl_Position.w;
#else
  #include<tenoDepth>
#endif
}`;

Effect.ShadersStore.tenoSolidFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<tenoLight>
#ifdef SUN_SHADOW
#include<tenoShadow>
#endif
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
#ifdef FRAG_DEPTH
varying float vDepth;
#endif
#ifdef DETAIL
float dh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float dn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dh(i), dh(i + vec2(1, 0)), f.x), mix(dh(i + vec2(0, 1)), dh(i + vec2(1, 1)), f.x), f.y);
}
// Lime plaster, stone and packed earth: grain, trowel marks and stains, worked out from where the surface is.
// Fine grain fades out with distance so nothing shimmers in the headset.
vec3 detail(vec3 a, vec3 n, float ao) {
  float dist = length(vPos - eye);
  float fine = 1.0 - smoothstep(6.0, 40.0, dist), mid = 1.0 - smoothstep(40.0, 600.0, dist);
  vec3 p = mod(vPos, 2048.0);
  bool up = abs(n.y) > 0.7;
  vec2 q = up ? p.xz : vec2(p.x * abs(n.z) + p.z * abs(n.x), p.y);
  float lum = dot(a, vec3(0.3, 0.55, 0.15));
  float g = (dn(q * 9.0) - 0.5) * 0.10 * fine + (dn(q * 2.1 + 7.0) - 0.5) * 0.10 * fine;
  float blot = (dn(q * 0.45) - 0.5) * 0.16 * mid + (dn(q * 0.06 + 3.0) - 0.5) * 0.12;
  vec3 c = a * (1.0 + g + blot);
  if (!up) {
    // Walls: rain streaks down from the parapet, splash and damp along the foot, worn where people pass.
    // (Stronger high on the wall, where the water spills over the parapet and from the spouts.)
    float streak = smoothstep(0.55, 0.9, dn(vec2(q.x * 1.7, q.y * 0.12 + dn(vec2(q.x * 0.5, 1.0)) * 3.0))) * mid * (0.7 + 0.9 * smoothstep(0.8, 0.97, ao));
    float foot = (1.0 - smoothstep(0.62, 0.95, ao)) * (0.75 + 0.5 * dn(q * vec2(0.8, 3.0)));
    c *= 1.0 - 0.13 * streak * lum - 0.22 * foot;
    c = mix(c, c * vec3(0.93, 0.88, 0.8), foot * 0.6);
    // Near the ground (the lowest half metre of a wall, from its ao) the plaster has chipped and spalled off in
    // patches, showing the adobe or the reddish tezontle under it; only on plastered (light) walls.
    float low = 1.0 - smoothstep(0.66, 0.74, ao);
    float chip = smoothstep(0.52, 0.6, dn(q * vec2(1.6, 2.4) + 13.0) * 0.7 + dn(q * 6.0) * 0.3 * fine + low * 0.35 - 0.3) * low * step(0.5, lum) * mid;
    vec3 under = mix(vec3(0.42, 0.33, 0.24), vec3(0.3, 0.16, 0.12), step(0.6, dn(q * 0.3 + 2.0)));
    c = mix(c, under, chip * 0.85);
    // Contact shadow where the wall meets the ground: the sky is half hidden there.
    c *= 0.78 + 0.22 * smoothstep(0.66, 0.7, ao);
  } else {
    // Floors: swept dust and wear, darker in the joints of the stucco; patches of lime and of bare earth some metres
    // across, so the ground holds texture at a distance; damp patches.
    float wear = dn(q * 0.25 + 11.0);
    c = mix(c, c * vec3(0.96, 0.93, 0.87), smoothstep(0.4, 0.8, wear) * 0.5);
    float lime = smoothstep(0.5, 0.58, dn(q * 0.07 + 5.0) * 0.65 + dn(q * 0.23) * 0.35);
    c = mix(c, c * vec3(1.06, 1.05, 1.03), lime * 0.6 * mid);
    float earth = smoothstep(0.6, 0.7, dn(q * 0.05 + 17.0));
    c = mix(c, c * vec3(0.84, 0.8, 0.74), earth * 0.6);
    float damp = smoothstep(0.8, 0.86, dn(q * 0.11 + 29.0) * 0.7 + dn(q * 0.6 + 3.0) * 0.3) * mid;
    c = mix(c, c * vec3(0.74, 0.74, 0.76), damp * 0.5);
  }
  return c;
}
#endif
void main() {
  vec3 n = normalize(vNormal);
  vec3 a = vColor.rgb;
#ifdef DETAIL
  a = detail(a, n, vColor.a);
#endif
#ifdef SUN_SHADOW
  sunVis = sunShadow(vPos, n);
#endif
  vec3 c = lit(a, n, vColor.a);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
#ifdef FRAG_DEPTH
  // Large flat ground near the eye: depth exact per pixel, so feet and walls meet it where they should.
  gl_FragDepthEXT = log2(vDepth) * ${LOGC} * 0.5;
#endif
}`;

/** The material for coloured-part geometry; `instanced` for thin-instanced meshes (with a per-instance `tint`). */
export function solidMaterial(scene, name, { instanced = false, ground = false, detail = false, shadow = true } = {}) {
  const m = shaderMaterial(scene, name, { vertex: 'tenoSolid', fragment: 'tenoSolid' }, {
    attributes: ['position', 'normal', 'color', ...(instanced ? ['tint'] : [])],
    defines: [...(instanced ? ['#define TINTED'] : []), ...(ground ? ['#define FRAG_DEPTH'] : []), ...(detail ? ['#define DETAIL'] : [])],
    shadow,
  });
  m.backFaceCulling = true;
  return m;
}

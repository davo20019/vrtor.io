// One light, one sky and one haze for everything in the valley, written once and shared by every shader here:
// the ground, the water, the buildings and the people. Depth is logarithmic (worked out per vertex, so the GPU's early
// depth test still works): the view runs from your feet to Popocatepetl, 70 km off, and an ordinary depth buffer
// can't tell a house 5 km away from the one behind it.
import { Color3, Effect, ShaderMaterial, Vector3 } from '@babylonjs/core';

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
  vec3 d = sunColor * max(dot(n, sunDir), 0.0) * sunUp;
  vec3 amb = mix(groundLight, skyLight, n.y * 0.5 + 0.5) * ao;
  return a * (d + amb);
}

// Filmic tone curve and sRGB, as the picture is shown.
vec3 finish(vec3 c) {
  c = max(c, 0.0);
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

const LIGHT_UNIFORMS = ['sunDir', 'sunColor', 'skyLight', 'groundLight', 'zenith', 'horizon', 'glow', 'haze', 'mist', 'eye', 'time'];
const mats = new Set();

/** A ShaderMaterial that is lit and hazed by `light`. */
export function shaderMaterial(scene, name, shader, { attributes = ['position', 'normal'], uniforms = [], samplers = [], defines = [], needAlphaBlending = false } = {}) {
  const m = new ShaderMaterial(name, scene, shader, {
    attributes,
    uniforms: ['world', 'viewProjection', ...LIGHT_UNIFORMS, ...uniforms],
    samplers,
    defines,
    needAlphaBlending,
  });
  mats.add(m);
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
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
#ifdef FRAG_DEPTH
varying float vDepth;
#endif
void main() {
  vec3 n = normalize(vNormal);
  vec3 c = lit(vColor.rgb, n, vColor.a);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
#ifdef FRAG_DEPTH
  // Large flat ground near the eye: depth exact per pixel, so feet and walls meet it where they should.
  gl_FragDepthEXT = log2(vDepth) * ${LOGC} * 0.5;
#endif
}`;

/** The material for coloured-part geometry; `instanced` for thin-instanced meshes (with a per-instance `tint`). */
export function solidMaterial(scene, name, { instanced = false, ground = false } = {}) {
  const m = shaderMaterial(scene, name, { vertex: 'tenoSolid', fragment: 'tenoSolid' }, {
    attributes: ['position', 'normal', 'color', ...(instanced ? ['tint'] : [])],
    defines: [...(instanced ? ['#define TINTED'] : []), ...(ground ? ['#define FRAG_DEPTH'] : [])],
  });
  m.backFaceCulling = true;
  return m;
}

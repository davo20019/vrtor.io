// The light on the Moon, shared by everything drawn. Sunlight only: no air, so no sky light and no haze.
// Lengths in metres, x east, y up, z north.
import { Effect } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

/** Capsules in the visitor's shadow. */
export const LIMBS = 9;
/** Thrown rocks with a shadow. */
export const STRAYS = 4;

Effect.IncludesShadersStore.lunarLight = `
precision highp float;
precision highp sampler2D;
uniform vec3 sunDir;
uniform float exposure;
uniform vec3 cameraPosition;
const float SPREAD = ${TEXTURE_SPREAD.toFixed(3)};
vec3 show(vec3 c) {
  c = max(c, 0.0) * exposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec4 tiled(sampler2D s, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(s, uv, dx * SPREAD, dy * SPREAD); }
vec4 soft(sampler2D s, vec2 uv) { return texture2D(s, uv, ${Math.log2(TEXTURE_SPREAD).toFixed(2)}); }
vec4 tiled(sampler2D s, vec2 uv) { return tiled(s, uv, dFdx(uv), dFdy(uv)); }
// How bright the soil looks by the angle between the Sun and your eye, seen from the ground: brightest straight down-sun,
// with a sharp peak round your own shadow, where every grain hides the shadow it casts.
float phase(float g) { return 0.32 * exp(-g / 0.07) + 0.86 * exp(-1.15 * g) + 0.07; }
const vec3 SOIL = vec3(1.06, 1.0, 0.915);
// t: sunlight on the ground (cosine, shadow and how light the soil is).
vec3 ground(float t, vec3 n, vec3 v) {
  float mu = clamp(dot(n, v), 0.0, 1.0);
  float g = acos(clamp(dot(v, sunDir), -1.0, 1.0));
  float l = t / (mix(sunDir.y, mu, 0.32) + 0.10);
  // In shadow: a little light off the sunlit ground round about.
  return SOIL * (0.17 * l * phase(g) + 0.0016);
}
`;

Effect.IncludesShadersStore.lunarShadow = `
uniform sampler2D shadowMap;
uniform mat4 shadowMatrix;
uniform vec2 shadowSize;
uniform float shadowOn;
float depthAt(ivec2 i) { return dot(texelFetch(shadowMap, i, 0).rgb, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)); }
float sunlit(vec3 p, float bias) {
  vec3 q = (shadowMatrix * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  vec2 t = q.xy * shadowSize - 0.5;
  if (shadowOn < 0.5 || t.x < 1.0 || t.y < 1.0 || t.x > shadowSize.x - 3.0 || t.y > shadowSize.y - 3.0) return 1.0;
  ivec2 i = ivec2(floor(t));
  vec2 f = fract(t);
  float z = q.z - bias;
  vec4 d = vec4(depthAt(i), depthAt(i + ivec2(1, 0)), depthAt(i + ivec2(0, 1)), depthAt(i + ivec2(1, 1)));
  d = step(vec4(z), d);
  return mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y);
}
`;

// The visitor's own shadow: a suited figure made of capsules, and how near the Sun's ray passes to each.
Effect.IncludesShadersStore.lunarVisitor = `
uniform vec4 limbA[${LIMBS}];
uniform vec4 limbB[${LIMBS}];
uniform float visitorOn;
uniform vec4 stray[${STRAYS}];
// What you hold isn't shaded by the hand that holds it.
#ifndef VISITOR_NEAR
#define VISITOR_NEAR 0.0
#endif
float body(vec3 p) {
  if (visitorOn < 0.5) return 1.0;
  vec3 mid = limbA[0].xyz;
  vec3 w = mid - p;
  float along = dot(w, sunDir);
  if (along < -2.0 || along > 12.0) return 1.0;
  vec3 off = w - sunDir * along;
  if (dot(off, off) > 5.5) return 1.0;
  float open = 1.0;
  for (int k = 0; k < ${LIMBS}; k++) {
    vec3 a = limbA[k].xyz, d2 = limbB[k].xyz - a, r = p - a;
    float e = dot(d2, d2) + 1e-5, f = dot(d2, r), c = dot(sunDir, r), b = dot(sunDir, d2);
    float t = max(0.0, (b * f - c * e) / max(1e-5, e - b * b));
    float u = clamp((b * t + f) / e, 0.0, 1.0);
    t = max(0.0, b * u - c);
    float far = length(r + sunDir * t - d2 * u);
    float soft = 0.004 + 0.0047 * t;
    if (t > VISITOR_NEAR) open = min(open, smoothstep(limbA[k].w - soft, limbA[k].w + soft, far));
  }
  return open;
}
float visitor(vec3 p) {
  float open = body(p);
  for (int k = 0; k < ${STRAYS}; k++) {
    vec3 r = stray[k].xyz - p;
    float t = dot(r, sunDir);
    if (t < 0.01 || stray[k].w == 0.0) continue;
    float soft = 0.004 + 0.0047 * t;
    open = min(open, smoothstep(stray[k].w - soft, stray[k].w + soft, length(r - sunDir * t)));
  }
  return open;
}
`;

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
// A soft shoulder: bright light rolls off instead of clipping flat.
vec3 film(vec3 c) { return c / (1.0 + max(c - 0.75, 0.0) * 0.8); }
`;

// Air, as single scattering: 'tau' its optical depth straight down (red, green, blue), 'airColor' what a grain of it
// sends back, 'hug' how strongly it throws light forward (0 gas, 0.7 haze).
const AIR = `
uniform vec3 tau;
uniform vec3 airColor;
uniform float hug;
/** How much air a slanting ray meets, times that straight up. */
float airmass(float mu) { mu = max(mu, 0.0); return 1.0 / (mu + 0.025 * exp(-11.0 * mu)); }
float phase(float c) {
  float g = 0.72;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
  return mix(0.75 * (1.0 + c * c), 0.55 + hg * 0.45, hug);
}
/** Adds the air to ground of colour 'col', seen at 'mv' (cosine) with the Sun at 'ms', 'c' the turn from Sun to eye. */
vec3 throughAir(vec3 col, float ms, float mv, float c) {
  float a = airmass(ms), b = airmass(mv);
  vec3 I = airColor * phase(c) * 0.42 * (b / (a + b)) * (1.0 - exp(-tau * (a + b)));
  // Past the terminator the Sun still lights the air overhead for a little.
  float dusk = smoothstep(-0.13, 0.06, ms);
  return col * exp(-tau * b) + I * dusk * dusk;
}
vec3 sunThrough(float ms) { return exp(-tau * max(airmass(ms) - 1.0, 0.0) * 0.5); }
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
${AIR}
uniform sampler2D map;
uniform sampler2D slopeMap;
uniform sampler2D extraMap;
uniform vec3 tint;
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
  #ifdef GAS
    // Closer than its picture is sharp: wisps too fine for it, drawn out along the winds and folded by what is there.
    float folds = dot(alb, vec3(0.6, 0.3, 0.1));
    vec2 wisp = vec2(uv.x * 22.0, uv.y * 46.0) + vec2(folds * 1.3, folds * 0.5);
    float fine = textureLod(extraMap, wisp, 0.0).g * 0.6 + textureLod(extraMap, wisp * 2.7 + 0.31, 0.0).g * 0.4 - 0.5;
    float close = smoothstep(2.0, 0.35, length(dx) * 4096.0 + length(dy) * 2048.0);
    alb *= 1.0 + fine * close * WISPS;
  #endif
  vec3 V = normalize(eye - P);
  float cl = cos(lat);
  vec3 east = vec3(-sin(lon), 0.0, cos(lon));
  vec3 north = vec3(-sin(lat) * cos(lon), cl, -sin(lat) * sin(lon));
  #ifdef SLOPE
  vec2 s = (sphereTex(slopeMap, uv, dx, dy).rg - 0.5) * 2.0 * slopeGain;
  n = normalize(n - (s.x * east + s.y * north) * smoothstep(0.0, 0.1, cl));
  #endif
  float g0 = dot(n0, sun);
  float ci = max(dot(n, sun), 0.0);
  float ce = max(dot(n0, V), 0.0);
  float turn = -dot(sun, V);
  float lit;
  #if defined(ROCK)
    // Airless ground throws light back the way it came (Lommel-Seeliger), so a full disc has a bright edge, not a
    // dark one; and it surges a little when the Sun is right behind you.
    lit = mix(2.0 * ci / (ci + max(ce, 0.05)) * 0.6, ci, 0.4) * smoothstep(-0.03, 0.03, g0);
    lit *= 1.0 + 0.25 * exp(-(1.0 + turn) * 14.0);
  #elif defined(GAS)
    // Cloud deep enough to have no surface darkens to its edge (Minnaert, k about 0.95).
    lit = pow(max(g0, 0.0) * max(ce, 0.02), 0.95) / max(ce, 0.02);
    lit = mix(lit * pow(ce, EDGE), g0, 0.12) * smoothstep(-0.02, 0.12, g0);
  #elif defined(CLOUD)
    // Bright through and through: an even disc, soft at the terminator.
    float wrap = max((g0 + 0.1) / 1.1, 0.0);
    lit = pow(wrap, 1.15) * mix(0.8, 1.0, pow(ce, 0.6));
  #elif defined(ICE)
    lit = ci * mix(0.9, 1.06, pow(1.0 - ce, 2.0));
  #else
    lit = ci;
  #endif
  #ifdef RINGED
    // Sampled on every pixel, shaded or not: a texture read inside a branch has no mip to go by.
    float t = -P.y / (abs(sun.y) < 0.01 ? 0.01 : sun.y);
    float a = ringAt(length((P + t * sun).xz)).a * step(0.0, t);
    lit *= mix(0.05, 1.0, exp(-ringTau(a) / max(abs(sun.y), 0.12)));
    // By night, the sunlit face of the rings lights the globe.
    float glow = max(p.y * sign(sun.y), 0.0) * smoothstep(0.1, -0.3, g0) * abs(sun.y);
    lit += 0.07 * glow * (1.0 - glow);
  #endif
  vec3 col;
  #ifdef EARTH
    vec2 cuv = vec2(uv.x + drift, uv.y);
    float se = dot(sun, east), sn = dot(sun, north);
    vec2 toSun = vec2(se / (2.0 * PI * max(cl, 0.15)), -sn / PI) * 0.0028 / max(g0, 0.22);
    float c0 = sphereTex(extraMap, cuv, dx, dy).g;
    float c1 = sphereTex(extraMap, cuv + toSun, dx, dy).g;
    float c2 = sphereTex(extraMap, cuv + toSun * 2.2, dx, dy).g;
    float cloud = smoothstep(0.07, 0.8, c0);
    // Clouds stand up: lit on the side to the Sun, shaded on the other, and they shade the ground.
    float puff = clamp(1.0 + (c0 - c1) * 1.5 + (c0 - c2) * 0.5, 0.5, 1.35);
    float shade = 1.0 - 0.6 * smoothstep(0.15, 0.85, max(c1, c2 * 0.8));
    float lamps = smoothstep(0.11, 0.8, sphereTex(extraMap, uv, dx, dy).r);
    float sea = smoothstep(0.003, 0.02, alb.b - alb.r * 1.12);
    vec3 ground = mix(alb * vec3(1.12, 1.06, 0.95), vec3(0.004, 0.013, 0.034) + alb * 0.35, sea);
    vec3 H = normalize(sun + V);
    float ndh = max(dot(n, H), 0.0);
    float fres = 0.025 + 0.975 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float glint = sea * (pow(ndh, 260.0) * 26.0 + pow(ndh, 60.0) * 6.0 + pow(ndh, 14.0) * 0.5) * fres * ci;
    vec3 sunlight = sunThrough(g0) * smoothstep(-0.02, 0.06, g0);
    col = ground * ci * sunlight * shade * 1.55 + glint * sunlight * shade;
    col = mix(col, vec3(1.22, 1.24, 1.26) * (ci * 0.92 + 0.08 * smoothstep(-0.1, 0.3, g0)) * sunlight * puff, cloud * 0.97);
    col = throughAir(col, g0, ce, turn);
    float night = smoothstep(0.02, -0.14, g0);
    col += lamps * (0.5 + lamps) * vec3(1.0, 0.72, 0.38) * night * (1.0 - cloud * 0.8) * 2.0;
    col += (ground * 0.6 + cloud * vec3(0.2, 0.24, 0.32)) * night * 0.006;
  #else
    col = alb * lit * 1.08;
    #ifdef HAZY
      col = alb * lit * 1.08 * sunThrough(g0);
      col = throughAir(col, g0, ce, turn);
    #endif
    col += alb * ambient;
  #endif
  gl_FragColor = vec4(srgb(film(col)), 1.0);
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
${AIR}
uniform float top;
uniform float scaleHeight;
uniform float lift;
uniform vec4 layer;
void main() {
  // The air beyond the edge of the disc: how thick depends on how close the line of sight comes to the ground.
  vec3 P = vP * top;
  vec3 d = normalize(P - eye);
  vec3 c = eye - d * dot(eye, d);
  float h = length(c * vec3(1.0, 1.0 / f, 1.0));
  float x = max(h - 1.0, 0.0);
  float ms = dot(normalize(c), sun);
  float fade = smoothstep(top, 1.0 + (top - 1.0) * 0.6, h) * smoothstep(0.992, 1.0, h);
  vec3 deep = tau * lift * exp(-x / scaleHeight);
  float cosT = dot(d, sun);
  vec3 lightIn = exp(-tau * max(airmass(ms + 0.12) - 1.0, 0.0)) * smoothstep(-0.2, 0.14, ms + x * 1.5);
  // Backlit, the Sun shines along the whole edge through it.
  lightIn = max(lightIn, exp(-tau * 5.0) * smoothstep(0.55, 0.98, cosT));
  vec3 col = airColor * (1.0 - exp(-deep)) * lightIn * phase(cosT) * 0.5;
  // A layer floating clear of the rest (Titan's).
  col += layer.rgb * exp(-pow((x - layer.w) / 0.006, 2.0)) * smoothstep(-0.2, 0.2, ms) * phase(cosT) * 0.4 * step(0.001, layer.w);
  gl_FragColor = vec4(srgb(film(col)) * fade, 1.0);
}`;

Effect.ShadersStore.solSunFragmentShader = `
#extension GL_OES_standard_derivatives : enable
${COMMON}
uniform sampler2D grain;
uniform float time;
uniform float fine;
/** Groups of spots: where (longitude, latitude), and how big. */
const vec3 SPOTS[7] = vec3[7](vec3(-1.95, 0.27, 0.052), vec3(-1.80, 0.24, 0.034), vec3(-1.1, -0.21, 0.066), vec3(-0.93, -0.25, 0.03), vec3(-0.3, 0.2, 0.028), vec3(1.5, -0.3, 0.045), vec3(2.7, 0.2, 0.06));
float tri(vec3 p, vec3 w, float s, vec2 o, float ch) {
  vec4 t = texture2D(grain, p.yz * s + o) * w.x + texture2D(grain, p.zx * s + o) * w.y + texture2D(grain, p.xy * s + o) * w.z;
  return mix(t.r, t.g, ch);
}
void main() {
  vec3 p = normalize(vP);
  vec3 w = pow(abs(p), vec3(6.0));
  w /= w.x + w.y + w.z;
  float mu = max(dot(p, normalize(eye - p)), 0.0);
  // Two sheets of cells, one swelling as the other sinks, at unlike scales so no pattern repeats.
  float k = 0.5 + 0.5 * sin(time * 0.4);
  float cells = mix(tri(p, w, fine, vec2(0.0, time * 0.001), 0.0), tri(p, w, fine * 0.83, vec2(0.37, -time * 0.001), 0.0), k);
  float net = tri(p, w, 1.9, vec2(0.13, 0.4), 1.0);
  float wide = tri(p, w, 0.55, vec2(0.6, 0.2), 1.0);
  float pen = 0.0, umb = 0.0, plage = 0.0;
  for (int i = 0; i < 7; i++) {
    vec3 q = vec3(cos(SPOTS[i].y) * cos(SPOTS[i].x), sin(SPOTS[i].y), cos(SPOTS[i].y) * sin(SPOTS[i].x));
    vec3 d = p - q;
    float r = length(d) / SPOTS[i].z;
    if (r > 6.0) continue;
    vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), q)), no = cross(q, e);
    vec2 v = vec2(dot(d, e), dot(d, no));
    float ang = atan(v.y, v.x);
    float rag = textureLod(grain, v / SPOTS[i].z * 0.09 + float(i) * 0.17, 0.0).g - 0.5;
    float rr = r * (1.0 + rag * 0.55);
    // Threads run out from the dark middle through the paler fringe.
    float thread = textureLod(grain, vec2(ang * 1.4 + float(i), r * 0.06), 0.0).r - 0.5;
    float inFringe = smoothstep(1.08, 0.86, rr + thread * 0.09);
    pen = max(pen, inFringe * (0.85 + 0.45 * thread));
    umb = max(umb, smoothstep(0.54, 0.38, rr + thread * 0.1));
    // Pores trailing behind.
    vec2 m = v - vec2(SPOTS[i].z * 1.9, -SPOTS[i].z * 0.35);
    float pore = length(m) / SPOTS[i].z * (1.0 + rag * 2.2);
    umb = max(umb, smoothstep(0.3, 0.2, pore) * 0.85);
    pen = max(pen, smoothstep(0.55, 0.36, pore) * 0.8);
    plage = max(plage, smoothstep(4.0, 1.2, r * (1.0 + rag * 1.4)));
  }
  // The edge is dimmer and redder: there you see only the cooler gas higher up.
  float inv = 1.0 - mu;
  vec3 limb = vec3(1.0) - vec3(0.50, 0.66, 0.84) * inv - vec3(0.10, 0.12, 0.10) * inv * inv;
  vec3 col = vec3(1.0, 0.74, 0.39) * max(limb, 0.0);
  float soft = 1.0 - smoothstep(0.1, 0.9, fwidth(p.x * fine * 22.0) + fwidth(p.y * fine * 22.0));
  col *= 0.8 + 0.3 * (cells - 0.5) * soft + 0.24 * (net - 0.5) + 0.2 * (wide - 0.5);
  // Bright veins show round the spots, best near the edge.
  col *= 1.0 + plage * (0.1 + 0.55 * inv) * smoothstep(0.42, 0.62, net);
  col *= mix(vec3(1.0), vec3(0.6, 0.48, 0.36), pen);
  col *= mix(vec3(1.0), vec3(0.12, 0.07, 0.04), umb);
  gl_FragColor = vec4(pow(clamp(film(col * 1.06), 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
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
uniform sampler2D grain;
uniform float strength;
uniform float time;
const float PI = 3.14159265;
float n1(float a, float s, float o) { return textureLod(grain, vec2(a / (2.0 * PI) * s, o), 0.0).g; }
void main() {
  // The plane spans four of the Sun's radii each way; r counts them.
  vec2 v = (vUv - 0.5) * 8.0;
  float r = length(v);
  float a = atan(v.y, v.x);
  float x = max(r - 1.0, 0.0);
  // The corona as an eclipse shows it: pearl, brightest low down, drawn out into streamers.
  float swirl = a + 0.12 * (n1(a, 3.0, 0.3) - 0.5) * x;
  float big = n1(swirl, 1.0, 0.11) * 0.6 + n1(swirl, 2.0, 0.53) * 0.4;
  float threads = n1(swirl, 6.0, 0.77);
  float reach = 0.16 + 0.75 * pow(smoothstep(0.3, 0.75, big), 1.6);
  float streamers = exp(-x / reach) * (0.5 + 0.5 * mix(1.0, threads * 2.0, smoothstep(0.02, 0.5, x)));
  float corona = streamers * 0.34 + exp(-x / 0.09) * 0.3;
  corona *= smoothstep(4.0, 2.0, r);
  vec3 col = mix(vec3(1.0, 0.82, 0.58), vec3(0.95, 0.93, 0.9), smoothstep(0.0, 0.5, x)) * corona;
  // Flames of hot gas standing at the edge, rose red.
  float stand = pow(smoothstep(0.6, 0.78, n1(a + time * 0.002, 4.0, 0.9)), 1.5) * 0.11;
  float wisp = n1(a, 22.0, 0.2 + x * 1.6);
  float flame = smoothstep(stand, stand * 0.35, x) * step(0.004, stand) * smoothstep(0.25, 0.6, wisp);
  float rimline = exp(-x / 0.008);
  col += vec3(1.0, 0.24, 0.16) * (flame * 0.75 + rimline * 0.35);
  // Under the disc's edge it is hidden anyway; keep it from doubling there.
  col *= smoothstep(0.95, 1.0, r);
  gl_FragColor = vec4(col * strength, 1.0);
}`;

Effect.ShadersStore.solSkyFragmentShader = `
precision highp float;
varying vec3 vP;
uniform sampler2D map;
void main() {
  vec3 p = normalize(vP);
  vec2 uv = vec2(atan(p.z, p.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(p.y, -1.0, 1.0)) / 3.14159265);
  vec3 c = textureLod(map, uv, 0.0).rgb;
  gl_FragColor = vec4(c * (0.16 + 0.5 * c), 1.0);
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
    uniforms: [...WORLD, 'tint', 'tau', 'airColor', 'hug', 'spin', 'drift', 'slopeGain', 'hasMap', 'ambient'],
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
  const m = new ShaderMaterial(`${name}-air`, scene, { vertex: 'sol', fragment: 'solAir' }, { attributes: ['position'], uniforms: [...WORLD, 'tau', 'airColor', 'hug', 'top', 'scaleHeight', 'lift', 'layer'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.disableDepthWrite = true;
  return m;
}

export function sunMaterial(scene) {
  const m = new ShaderMaterial('sun', scene, { vertex: 'sol', fragment: 'solSun' }, { attributes: ['position'], uniforms: [...WORLD, 'time', 'fine'], samplers: ['grain'] });
  m.setTexture('grain', grain(scene));
  return m;
}

export function glowMaterial(scene) {
  const m = new ShaderMaterial('glow', scene, { vertex: 'solUv', fragment: 'solGlow' }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'strength', 'time'], samplers: ['grain'], needAlphaBlending: true });
  m.setTexture('grain', grain(scene));
  m.setFloat('time', 0);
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

let shared = null;
export const grain = (scene) => (shared ??= grainTexture(scene));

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

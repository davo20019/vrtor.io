// The mountains: heights from satellites (assets-src/peak), cut into triangles only as fine as you can see from each
// place; a satellite's colours; and the hour's light and shadow, one picture for the whole day.
import { Constants, Effect, KhronosTextureContainer2, Mesh, RawTexture, ShaderMaterial, Texture, ToHalfFloat, TransformNode, Vector3, Vector4, VertexData } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { AIR } from './air.js';
import { DEPTH, ORDER } from './depth.js';
import { SHADE } from './shade.js';

/** A headset of its own (not one on a PC) draws the same picture with fewer looks at each texture. `?lite` tries it anywhere. */
export const LITE = /OculusBrowser|Quest|Pico|Wolvic/i.test(navigator.userAgent) || new URLSearchParams(location.search).has('lite');
const LITE_ON = LITE ? ['#define LITE'] : [];
const BASE = import.meta.env.BASE_URL;
const DATA = `${BASE}data/`;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
};

/** Each ring's square on the map, metres from the summit: south-west corner and side. */
const RING = { 0: [-11264, -8192, 16384], 1: [-32768, -32768, 65536], 2: [-131072, -131072, 262144], 3: [-262144, -262144, 524288] };
/** The patches of close ground: square, the ring whose colours they wear, and how much detail. */
const PATCH = { top: [-204, -404, 512, 0], col: [420, -1740, 256, 0], kala: [-9668, 804, 256, 0], rong: [-7360, 16896, 256, 1] };

/** Light shared by everything outdoors. */
export const LIGHT = `
uniform vec3 sunHigh;
uniform vec3 sunLow;
uniform vec3 skyUp;
uniform vec3 skySide;
uniform float sunS;
uniform float evening;
vec3 sunlightAt(float h) { return mix(sunLow, sunHigh, smoothstep(4200.0, 8600.0, h)); }
vec3 skylight(vec3 n, vec3 sun) {
  vec3 bounce = sun * (0.10 + 0.55 * max(sunDir.y, 0.0)) * vec3(0.92, 0.96, 1.0) * 0.55 + skyUp * 0.55;
  float up = n.y * 0.5 + 0.5;
  return skyUp * up * 1.1 + bounce * (1.0 - up) + skySide * 0.10;
}
`;

const VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
uniform vec3 landAt;
varying vec3 vP;
#ifdef CREST
attribute float sky;
varying float vSky;
#endif
${DEPTH}
void main() {
  vec4 w = world * vec4(position, 1.0);
  vP = w.xyz - landAt;
#ifdef CREST
  vSky = sky;
#endif
#ifdef NEARLAND
  gl_Position = nearDepth(viewProjection * w);
#else
  gl_Position = farDepth(viewProjection * w);
#endif
}`;

const FRAGMENT = `
precision highp float;
precision highp sampler2D;
varying vec3 vP;
uniform sampler2D cTex;
uniform sampler2D nTex;
#ifdef SHADOWS
uniform sampler2D sTex;
uniform vec3 sBox;
#endif
#if DETAIL > 0
uniform sampler2D rockTex;
#endif
#if DETAIL > 1 || defined(CREST)
uniform sampler2D snowTex;
uniform float time;
uniform float wind;
uniform float blown;
#endif
#ifdef CREST
uniform sampler2D crestTex;
uniform vec4 crestBox;
varying float vSky;
#endif
uniform vec3 cBox;
uniform vec3 nBox;
uniform float shine;
${AIR}
${LIGHT}
#include<peakCloud>
#ifdef NEARLAND
uniform vec3 landAt;
${SHADE}
#endif
#define SPREAD ${TEXTURE_SPREAD.toFixed(3)}
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  // back from the curved Earth to the flat map the pictures lie on
  vec2 m = vP.xz / (1.0 + vP.y / 7153000.0 + dot(vP.xz, vP.xz) / 1.535e14);
  vec3 c = texture2D(cTex, (m - cBox.xy) * cBox.z).rgb;
  c *= c;
  vec3 t3 = texture2D(nTex, (m - nBox.xy) * nBox.z).rgb;
  vec2 t = t3.rg * 2.0 - 1.0;
#if DETAIL == 2
  // close to, the satellite's own graininess would show as pits
  t = mix(t, textureLod(nTex, (m - nBox.xy) * nBox.z, 2.0).rg * 2.0 - 1.0, 0.6 * smoothstep(5000.0, 800.0, length(vP - eyeAt)));
#endif
  vec3 n = vec3(t.x, sqrt(max(0.03, 1.0 - dot(t, t))), t.y);
  vec3 flatN = n;
  float lum = dot(c, vec3(0.3, 0.5, 0.2));
  c *= mix(0.74, 1.0, smoothstep(0.22, 0.5, lum));
  vec3 toP = vP - eyeAt;
  float dist = length(toP);
  float h8 = altitude(vP);
  float snowy = smoothstep(0.30, 0.55, lum);
#if DETAIL > 0
  vec3 dx = dFdx(vP) * SPREAD, dy = dFdy(vP) * SPREAD;
  vec3 w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z;
  // a big rock picture on whichever way the face looks most, for the shape of the snow's edges
  vec2 big, bx, by;
  if (w.x > w.z && w.x > w.y * 0.6) { big = vP.zy; bx = dx.zy; by = dy.zy; }
  else if (w.z > w.y * 0.6) { big = vP.xy; bx = dx.xy; by = dy.xy; }
  else { big = vP.xz; bx = dx.xz; by = dy.xz; }
#if DETAIL > 1
  const float S1 = 1.0 / 170.0;
#else
  const float S1 = 1.0 / 420.0;
#endif
  float fade = 1.0 - smoothstep(DETAIL_NEAR, DETAIL_FAR, dist);
  vec3 macro = vec3(0.5);
  if (fade > 0.01) macro = textureGrad(rockTex, big * S1, bx * S1, by * S1).rgb;
  vec3 own = c / max(lum, 0.02);
  vec3 rockTint = mix(vec3(0.200, 0.178, 0.158), mix(vec3(1.0), clamp(own, 0.75, 1.35), 0.55) * 0.185, 0.5);
#if DETAIL > 1
  const float S2 = 1.0 / 21.0;
  vec3 rx = vec3(0.5), ry = vec3(0.5), rz = vec3(0.5);
#ifdef LITE
  if (fade > 0.01) rx = ry = rz = textureGrad(rockTex, big * S2, bx * S2, by * S2).rgb;
#else
  if (fade > 0.01) {
    rx = textureGrad(rockTex, vP.zy * S2, dx.zy * S2, dy.zy * S2).rgb;
    rz = textureGrad(rockTex, vP.xy * S2, dx.xy * S2, dy.xy * S2).rgb;
    ry = textureGrad(rockTex, vP.xz * S2, dx.xz * S2, dy.xz * S2).rgb;
  }
#endif
  float fine = rx.b * w.x + rz.b * w.z + ry.b * w.y;
  float edge = (macro.b * 0.55 + fine * 0.45 - 0.5) * 0.62 + (n.y - 0.6) * 0.20;
#else
  float fine = macro.b;
  float edge = (macro.b - 0.5) * 0.45 + (n.y - 0.7) * 0.10;
#endif
  // the snow's edge never sharper than about a pixel and a half: a harder one far off sparkles as the head moves
  float snowAt = lum + edge * fade, snowSoft = max(0.08, 0.75 * fwidth(snowAt));
  snowy = smoothstep(0.42 - snowSoft, 0.42 + snowSoft, snowAt);
  vec3 rock = rockTint * (0.60 + 0.80 * fine) * (0.80 + 0.40 * macro.b);
#if DETAIL > 1 && !defined(STONY)
  // the limestone's beds, tipped gently north; and the Yellow Band through Everest, a little above 8,200 m
  float bed = h8 + 0.16 * m.y + 11.0 * (macro.r - 0.5);
  float beds = smoothstep(7900.0, 8350.0, h8) * smoothstep(0.35, 0.65, macro.b);
  rock *= 1.0 + beds * (0.13 * sin(bed * 0.62 + 5.0 * macro.g) * (1.0 - smoothstep(1.0, 4.0, fwidth(bed))) + 0.13 * sin(bed * 0.17 + 1.3 + 3.0 * macro.b));
  rock *= mix(vec3(1.0), vec3(1.30, 1.08, 0.74), 0.75 * smoothstep(8185.0, 8235.0, h8 + 22.0 * (macro.g - 0.5)) * (1.0 - smoothstep(8460.0, 8530.0, h8 + 22.0 * (macro.g - 0.5))) * (1.0 - smoothstep(2600.0, 3400.0, length(m))));
#endif
#ifdef FOOT
  // all snow where people stand
  snowy = max(snowy, (1.0 - smoothstep(22.0, 60.0, dist)) * smoothstep(0.45, 0.70, flatN.y));
#endif
#ifdef COLGROUND
  // the South Col is swept by the wind: bare stones, with old snow between
  if (dist < 115.0) {
    float bare = textureGrad(rockTex, vP.xz / 61.0, dx.xz / 61.0, dy.xz / 61.0).b * 0.6 + textureGrad(rockTex, vP.zx / 13.0, dx.zx / 13.0, dy.zx / 13.0).b * 0.4;
    snowy *= 1.0 - 0.96 * smoothstep(0.42, 0.56, bare) * (1.0 - smoothstep(50.0, 115.0, dist));
  }
#endif
#if DETAIL > 2 && defined(STONY)
  // moraine and scree underfoot
  float stony = 1.0 - smoothstep(60.0, 340.0, dist);
  snowy *= 1.0 - stony;
#endif
  vec3 snow = mix(vec3(0.80, 0.835, 0.885), c, 0.35) * (0.90 + 0.20 * macro.b);
  c = mix(c, mix(rock, snow, snowy), fade * 0.92);
  // the rock's own bumps
  float bump = (1.0 - snowy) * fade;
  vec2 q = (macro.rg * 2.0 - 1.0) * 0.9;
  vec3 tilt = w.x > w.z && w.x > w.y * 0.6 ? vec3(0.0, q.y, q.x) : w.z > w.y * 0.6 ? vec3(q.x, q.y, 0.0) : vec3(q.x, 0.0, q.y);
  n += tilt * (0.25 + 0.75 * bump) * fade * 0.8;
#if DETAIL > 1
  vec2 qx = rx.rg * 2.0 - 1.0, qz = rz.rg * 2.0 - 1.0, qy = ry.rg * 2.0 - 1.0;
  n += (vec3(0.0, qx.y, qx.x) * w.x + vec3(qz.x, qz.y, 0.0) * w.z + vec3(qy.x, 0.0, qy.y) * w.y) * bump * 1.1;
  // the wind's work on snow farther off: ridges and ripples tens of metres long
  float worn = snowy * (1.0 - smoothstep(900.0, 3000.0, dist)) * smoothstep(6.0, 60.0, dist);
  if (worn > 0.01) {
    vec2 su = vec2(vP.x * 0.36 + vP.z * 0.06, vP.z * 0.85 - vP.x * 0.1) / 17.0, sx = vec2(dx.x * 0.36 + dx.z * 0.06, dx.z * 0.85 - dx.x * 0.1) / 17.0, sy = vec2(dy.x * 0.36 + dy.z * 0.06, dy.z * 0.85 - dy.x * 0.1) / 17.0;
    vec3 sg = textureGrad(snowTex, su, sx, sy).rgb;
#ifndef LITE
    sg = mix(sg, textureGrad(snowTex, su.yx * 0.27 + 0.4, sx.yx * 0.27, sy.yx * 0.27).rgb, 0.5);
#endif
    n += vec3(sg.r - 0.5, 0.0, sg.g - 0.5) * 1.5 * worn;
    c *= mix(1.0, 0.84 + 0.30 * sg.b, worn);
  }
#endif
#if DETAIL > 2
#ifdef STONY
  // underfoot: stones, big and small
  vec3 s1 = textureGrad(snowTex, vP.xz / 2.3, dx.xz / 2.3, dy.xz / 2.3).rgb, s2 = textureGrad(snowTex, vP.zx / 9.7 + 0.4, dx.zx / 9.7, dy.zx / 9.7).rgb;
  n = mix(n, flatN, stony * 0.8);
  n += vec3(s1.r - 0.5, 0.0, s1.g - 0.5) * 1.9 * stony + vec3(s2.g - 0.5, 0.0, s2.r - 0.5) * 1.2 * stony;
#ifdef LITE
  float patchy = macro.b;
#else
  float patchy = textureGrad(rockTex, vP.xz / 47.0, dx.xz / 47.0, dy.xz / 47.0).b;
#endif
  c = mix(c, rockTint * 1.12 * (0.35 + 0.95 * s1.b) * (0.45 + 0.85 * s2.b) * (0.75 + 0.5 * patchy), stony);
#else
  // underfoot: wind-packed snow, ridged across the wind
  float near = (1.0 - smoothstep(30.0, 160.0, dist)) * snowy;
  if (near > 0.01) {
    vec2 su = vec2(vP.x * 0.36 + vP.z * 0.06, vP.z * 0.85 - vP.x * 0.1) / 2.6;
    vec2 sx = vec2(dx.x * 0.36 + dx.z * 0.06, dx.z * 0.85 - dx.x * 0.1) / 2.6, sy = vec2(dy.x * 0.36 + dy.z * 0.06, dy.z * 0.85 - dy.x * 0.1) / 2.6;
    vec3 s1 = textureGrad(snowTex, su, sx, sy).rgb, s3 = textureGrad(snowTex, su * 0.13 + 0.7, sx * 0.13, sy * 0.13).rgb;
    vec2 sn = (s1.rg * 2.0 - 1.0) * 1.0 + (s3.rg * 2.0 - 1.0) * 0.9;
#ifndef LITE
    sn += (textureGrad(snowTex, su.yx * 4.1 + 0.3, sx.yx * 4.1, sy.yx * 4.1).rg * 2.0 - 1.0) * 0.55;
#endif
    n += vec3(sn.x, 0.0, sn.y) * near * 1.1;
    c *= mix(1.0, 0.78 + 0.22 * s1.b + 0.18 * s3.b, near);
  }
#ifdef FOOT
  // boots have been here
  float step_ = (1.0 - smoothstep(9.0, 16.0, dist)) * t3.b;
  if (step_ > 0.03) {
    vec2 g = vec2(m.x * 2.6, m.y * 2.0);
    g.y += 0.5 * mod(floor(g.x), 2.0) + 0.4 * hash2(vec2(floor(g.x), 3.0));
    vec2 gi = floor(g);
    float turn = (hash2(gi + 5.3) - 0.5) * 0.7, r0 = hash2(gi + 9.1);
    vec2 q = (fract(g) - 0.5 - (vec2(hash2(gi + 3.1), hash2(gi + 7.7)) - 0.5) * vec2(0.16, 0.26)) / vec2(2.6, 2.0);
    q = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
    vec2 sole = q / vec2(0.052 + 0.012 * smoothstep(-0.1, 0.12, q.y), 0.155);
    vec2 sq = abs(sole); sq *= sq * sq;
    float e = pow(sq.x + sq.y + 1e-6, 0.3333), w2 = fwidth(e) + 0.12, on = step(r0, step_ * 1.1) * smoothstep(0.0, 0.25, step_);
    float dent = smoothstep(1.0 + w2, 1.0 - w2, e) * on, rim = smoothstep(0.55, 0.95, e) * smoothstep(1.35, 1.0, e) * on;
    float cleat = smoothstep(-0.2, 0.2, sin(q.y * 190.0)) * dent * smoothstep(0.35, 0.1, w2);
    n.xz -= normalize(sole + 1e-4) * rim * 0.6;
    c *= 1.0 - 0.14 * dent - 0.06 * cleat;
  }
#endif
#endif
#endif
  n = normalize(n);
#endif
#ifdef CREST
  // the very top: its own bumps, trodden and wind-cut (assets-src/peak/summit.py)
  vec2 cu = (vP.xz - crestBox.xy) * crestBox.zw;
  vec3 k = texture2D(crestTex, cu, -0.4).rgb;
  vec2 lean = k.rg * 2.0 - 1.0;
  lean /= sqrt(max(0.06, 1.0 - dot(lean, lean)));
  vec2 gx_ = dFdx(vP.xz) * SPREAD, gy_ = dFdy(vP.xz) * SPREAD;
  vec3 crust = textureGrad(snowTex, vP.xz / 0.62, gx_ / 0.62, gy_ / 0.62).rgb;
  float close = 1.0 - smoothstep(2.0, 7.0, dist);
  n = normalize(vec3(flatN.x / flatN.y + lean.x + (crust.r - 0.5) * 0.55 * close, 1.0, flatN.z / flatN.y + lean.y + (crust.g - 0.5) * 0.55 * close));
  float hollow = k.b * 2.0 - 1.0;
  snowy = 1.0;
  c = vec3(0.905, 0.920, 0.940) * (1.0 - 0.22 * max(0.0, hollow) + 0.05 * max(0.0, -hollow)) * mix(1.0, 0.90 + 0.20 * crust.b, close);
  // hollows are bluer: light goes farther through the snow to leave them
  c *= mix(vec3(1.0), vec3(0.93, 0.975, 1.03), max(0.0, hollow));
#endif
  // sunlight: is the Sun over this spot's skyline yet?
#ifdef SHADOWS
#ifdef LITE
  vec2 s = texture2D(sTex, (m - sBox.xy) * sBox.z, 1.0).ra;
#else
  vec2 s = texture2D(sTex, (m - sBox.xy) * sBox.z, 0.8).ra * 0.6 + textureLod(sTex, (m - sBox.xy) * sBox.z, 1.5).ra * 0.4;
#endif
  float need = mix(s.r, s.g, evening);
  float lit = smoothstep(need - 0.018, need + 0.018, sunS);
#else
  float lit = smoothstep(-0.02, 0.03, sunDir.y);
#endif
  vec3 sun = sunlightAt(h8);
  float nl = dot(n, sunDir);
  // snow lets light in and out again: its shaded side is never hard
  float soft = 0.22 * snowy;
  nl = max(0.0, (nl + soft) / (1.0 + soft)) * smoothstep(-0.24, 0.14, dot(flatN, sunDir));
  float open = 1.0, shaded = 1.0;
#ifdef CREST
  open = vSky;
#endif
#ifdef NEARLAND
  if (dist < 70.0) shaded = mix(0.06, 1.0, nearShade(vP + landAt, flatN));
#endif
  vec3 day = sun * nl * lit * shaded;
  // with the Sun low, shade is lit by the whole bright sky and the peaks still in the Sun
  vec3 amb = skylight(n, sun * (0.35 + 0.65 * lit)) * (1.0 + 1.7 * (1.0 - lit) * (1.0 - smoothstep(0.0, 0.35, sunDir.y)));
#ifdef CREST
  // snow all round throws the Sun into its own hollows
  amb += sun * lit * (0.085 + 0.06 * max(0.0, sunDir.y));
#endif
  vec3 col = c * (day + amb * open * mix(vec3(1.0), vec3(0.90, 0.98, 1.08), snowy));
  lit *= shaded;
  // toward the Sun, snow throws light forward
  vec3 look = toP / dist;
  float ahead = max(0.0, dot(look, sunDir));
  col += sun * lit * snowy * pow(ahead, 5.0) * 0.16 * smoothstep(-0.05, 0.25, dot(n, sunDir));
#if DETAIL > 2 || defined(CREST)
  // glints: facets big enough to hold still, only near your feet
  float by_ = (1.0 - smoothstep(1.8, 5.0, dist)) * snowy * lit;
  if (by_ > 0.01) {
    vec2 g = vP.xz * 52.0, gi = floor(g), gf = fract(g) - 0.5;
    float r1 = hash2(gi), r2 = hash2(gi + 17.3), r3 = hash2(gi + 41.7);
    vec3 facet = normalize(vec3(r1 - 0.5, 0.55, r2 - 0.5) + n * 0.5);
    float wide = max(0.10, length(fwidth(g)) * 0.9);
    float spark = pow(max(0.0, dot(facet, normalize(sunDir - look))), 160.0) * step(0.72, r3) * smoothstep(wide, wide * 0.3, length(gf)) * min(1.0, 0.10 / wide * 2.0);
    col += sun * spark * by_ * 1.6;
  }
  // spindrift: snow running low over the ground
#ifndef STONY
  if (wind > 0.01 && dist < 90.0) {
    // in long soft sheets that twist as they go
    vec2 f = vec2(vP.x * 0.030 - blown * 0.034, vP.z * 0.13 + vP.x * 0.02 + 0.06 * sin(vP.x * 0.5 - blown * 0.3));
    float a = texture2D(puffTex, f).r;
#ifndef LITE
    a = a * 0.6 + 0.4 * texture2D(puffTex, f * vec2(2.3, 2.9) - vec2(blown * 0.03, 0.2)).r;
#endif
    float run = smoothstep(0.50, 0.78, a) * wind * (1.0 - smoothstep(12.0, 90.0, dist)) * smoothstep(0.35, 0.8, flatN.y);
    col = mix(col, (sun * (0.35 + 0.45 * lit) + amb) * 0.92, run * 0.40 * smoothstep(1.0, 5.0, dist));
  }
#endif
#endif
  col = cloudOver(col, vP, sun);
  col = withAir(col, vP);
  gl_FragColor = vec4(developed(col * shine), 1.0);
}`;

/** The sea of cloud, when there is one: where its top is, and how what it reaches fades into it. */
Effect.IncludesShadersStore.peakCloudTop = `
float cloudTop(vec2 p, float dist) {
  vec2 q = p + cloudDrift;
  float l = log2(max(1.0, dist * 0.00008));
#ifdef LITE
  float a = textureLod(puffTex, q / 61000.0, l).r, b = textureLod(puffTex, q.yx / 19000.0 + 0.37, l + 0.6).g, d = textureLod(puffTex, q / 6300.0, l + 1.6).g, e = 0.6;
#else
  float a = textureLod(puffTex, q / 61000.0, l).r, b = textureLod(puffTex, q.yx / 19000.0 + 0.37, l + 0.6).g, d = textureLod(puffTex, q / 6300.0, l + 1.6).g, e = textureLod(puffTex, q.yx / 2100.0 + 0.11, l + 3.0).g;
#endif
  float lump = (a - 0.5) * 900.0 + ((b - 0.6) * 760.0 + (d - 0.6) * 300.0 + (e - 0.6) * 110.0) * smoothstep(160000.0, 30000.0, dist);
  return 5480.0 + lump - smoothstep(2000.0, 26000.0, p.y) * 3000.0;
}
`;
Effect.IncludesShadersStore.peakCloud = `
uniform float cloudOn;
uniform sampler2D puffTex;
uniform vec2 cloudDrift;
${Effect.IncludesShadersStore.peakCloudTop}
vec3 cloudLight(vec3 sun) { return (sun * (0.28 + 0.5 * max(sunDir.y, 0.0)) + skyUp * 1.1 + skySide * 0.2) * 0.9; }
vec3 cloudOver(vec3 col, vec3 p, vec3 sun) {
  if (cloudOn < 0.01) return col;
  float depth = cloudTop(p.xz, length(p - eyeAt)) - (p.y + 8848.86 + dot(p.xz, p.xz) / 14300000.0);
  float k = smoothstep(-110.0, 130.0, depth) * cloudOn;
  return mix(col, cloudLight(sun * (1.0 - 0.92 * shadowAt(p))), k);
}
`;

const PLAIN = ['world', 'viewProjection', 'landAt', 'cBox', 'nBox', 'sBox', 'shine', 'time', 'wind', 'blown', 'shadeAt', 'shadeR', 'crestBox', 'sunDir', 'sunSide', 'sunUp', 'shadeOn', 'eyeAt', 'exposure', 'sunHigh', 'sunLow', 'skyUp', 'skySide', 'sunS', 'evening', 'cloudOn', 'cloudDrift'];
export const SHARED = ['sunDir', 'sunSide', 'sunUp', 'shadeOn', 'eyeAt', 'exposure', 'sunHigh', 'sunLow', 'skyUp', 'skySide', 'sunS', 'evening', 'cloudOn', 'cloudDrift', 'landAt', 'time', 'wind', 'shine', 'blown', 'shadeAt', 'shadeR'];

const SAMPLERS = ['skyTex', 'veilTex', 'shadeTex', 'puffTex', 'sunTex'];
export const SHADE_SIZE = `#define SHADE_SIZE ${LITE ? '1024.0' : '2048.0'}`;
/** A material for anything outdoors that isn't the land. */
export function outdoor(scene, look, name, vertex, fragment, { attributes = ['position'], uniforms = [], samplers = [], defines = [] } = {}) {
  Effect.ShadersStore[`${name}VertexShader`] = vertex;
  Effect.ShadersStore[`${name}FragmentShader`] = fragment;
  return look.look(new ShaderMaterial(name, scene, { vertex: name, fragment: name }, { attributes, uniforms: ['world', 'viewProjection', 'view', 'projection', ...SHARED, ...uniforms], samplers: [...SAMPLERS, ...samplers], defines: [...LITE_ON, SHADE_SIZE, ...defines] }));
}

/** What every outdoor shader is told: `look(material)` signs one up. */
export function createLook(scene, air) {
  const mats = [];
  const v = {
    sunDir: new Vector3(0, 1, 0), sunSide: new Vector3(1, 0, 0), sunUp: new Vector3(0, 1, 0), landAt: new Vector3(), eyeAt: new Vector3(),
    sunHigh: new Vector3(1, 1, 1), sunLow: new Vector3(1, 1, 1), skyUp: new Vector3(), skySide: new Vector3(),
    shadeOn: 0, exposure: 1, sunS: 1, evening: 0, cloudOn: 0, time: 0, wind: 0.5, shine: 1, blown: 0, shadeAt: new Vector3(), shadeR: 8,
  };
  const drift = { x: 0, y: 0 };
  // cloud and snow noise, made here: it tiles
  const N = 256, puff = new Uint8Array(N * N * 4);
  const octave = (n, seed) => {
    const g = new Float32Array(n * n);
    let s = seed;
    for (let i = 0; i < g.length; i++) { s = (s + 0x6d2b79f5) | 0; let q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; g[i] = ((q ^ (q >>> 14)) >>> 0) / 4294967296; }
    return (x, y) => {
      const u = (x / N) * n, w = (y / N) * n, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
      const at = (k, l) => g[((l + n) % n) * n + ((k + n) % n)];
      return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q;
    };
  };
  const o = [octave(4, 11), octave(8, 23), octave(16, 37), octave(32, 41), octave(64, 59)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4, e = o.map((f) => f(x, y));
    const fbm = e[0] * 0.40 + e[1] * 0.27 + e[2] * 0.17 + e[3] * 0.1 + e[4] * 0.06;
    const billow = 1 - (Math.abs(e[1] * 2 - 1) * 0.45 + Math.abs(e[2] * 2 - 1) * 0.3 + Math.abs(e[3] * 2 - 1) * 0.16 + Math.abs(e[4] * 2 - 1) * 0.09);
    puff[k] = fbm * 255; puff[k + 1] = billow * 255; puff[k + 2] = e[3] * 127 + e[4] * 127; puff[k + 3] = 255;
  }
  const puffTex = RawTexture.CreateRGBATexture(puff, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  puffTex.wrapU = puffTex.wrapV = Texture.WRAP_ADDRESSMODE;
  puffTex.anisotropicFilteringLevel = 4;
  // the mountain's outline as the Sun sees it, for its shadow on the air
  const SH = 512, shadeData = new Uint16Array(SH * 4);
  const shadeTex = new RawTexture(shadeData, SH, 1, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
  shadeTex.wrapU = shadeTex.wrapV = Texture.CLAMP_ADDRESSMODE;

  return {
    v, drift, puffTex,
    look(m) {
      m.setTexture('skyTex', air.sky);
      m.setTexture('veilTex', air.veil);
      m.setTexture('shadeTex', shadeTex);
      m.setTexture('puffTex', puffTex);
      if (this.shade) m.setTexture('sunTex', this.shade.rtt);
      mats.push(m);
      return m;
    },
    /** The outline: `points` is x, y, z, x, y, z... from the summit, `far` how many metres out to count. */
    outline(points) {
      const best = new Float32Array(SH).fill(-1e9), { sunSide: a, sunUp: b } = v;
      for (let i = 0; i < points.length; i += 3) {
        const x = points[i], y = points[i + 1], z = points[i + 2], u = ((x * a.x + y * a.y + z * a.z) / 40000 + 0.5) * SH | 0;
        if (u < 0 || u >= SH) continue;
        const h = x * b.x + y * b.y + z * b.z;
        if (h > best[u]) best[u] = h;
      }
      let last = -1;
      for (let i = 0; i < SH; i++) {
        if (best[i] < -9e8) continue;
        if (last < 0) for (let k = 0; k < i; k++) best[k] = best[i] - (i - k) * 32;
        else for (let k = last + 1; k < i; k++) best[k] = best[last] + ((best[i] - best[last]) * (k - last)) / (i - last);
        last = i;
      }
      for (let k = last + 1; k < SH; k++) best[k] = best[Math.max(0, last)] - (k - last) * 32;
      for (let i = 0; i < SH; i++) shadeData[i * 4] = ToHalfFloat(Math.max(-8000, best[i]));
      shadeTex.update(shadeData);
    },
    push() {
      for (const m of mats) {
        for (const k of ['sunDir', 'sunSide', 'sunUp', 'landAt', 'eyeAt', 'sunHigh', 'sunLow', 'skyUp', 'skySide', 'shadeAt']) m.setVector3(k, v[k]);
        for (const k of ['shadeOn', 'exposure', 'sunS', 'evening', 'cloudOn', 'time', 'wind', 'shine', 'blown', 'shadeR']) m.setFloat(k, v[k]);
        m.setVector2('cloudDrift', drift);
      }
    },
  };
}

Effect.ShadersStore.peakLandVertexShader = VERTEX;
Effect.ShadersStore.peakLandFragmentShader = FRAGMENT;

/** The very top's own file: numbers relative to where its visitors stand; `box` in the land's. */
async function loadCrest(at) {
  const packed = await fetch(`${DATA}summit.bin`);
  const b = await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
  const part = (key, T) => new T(b.slice(o + head[key][0], o + head[key][0] + head[key][1] * T.BYTES_PER_ELEMENT));
  const points = (key) => { const q = part(key, Uint16Array), h = head[`${key}Box`], p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = h[i % 3] + (q[i] / 65535) * h[3 + (i % 3)]; return p; };
  const unit = (key) => Float32Array.from(part(key, Uint8Array), (v) => v / 255);
  const g = head.ground, hs = part('heights', Int16Array);
  return {
    box: [g.box[0] + at[0], g.box[1] + at[0], g.box[2] + at[2], g.box[3] + at[2]],
    snow: points('snow'), snowIx: part('snowIx', Uint16Array), snowSky: unit('snowSky'),
    cloth: points('cloth'), clothIx: part('clothIx', Uint16Array), clothNor: Float32Array.from(part('clothNor', Int8Array), (v) => v / 127),
    clothCol: Float32Array.from(unit('clothCol'), (v) => v * v), clothUv: part('clothUv', Uint8Array), clothSky: unit('clothSky'), clothFrost: unit('clothFrost'),
    pole: head.pole, tie: head.tie,
    /** The snow's height at a place (metres east and north of where you stand), or null off the edge of it. */
    height(x, z) {
      const u = (x - g.box[0]) / g.c, w = (z - g.box[2]) / g.c, i = Math.floor(u), j = Math.floor(w), rows = hs.length / g.w;
      if (i < 0 || j < 0 || i >= g.w - 1 || j >= rows - 1) return null;
      const a = u - i, c = w - j, k = j * g.w + i;
      return ((hs[k] * (1 - a) + hs[k + 1] * a) * (1 - c) + (hs[k + g.w] * (1 - a) + hs[k + g.w + 1] * a) * c) / 2000;
    },
  };
}

/** Takes a box out of the ground, for the very top's own snow to fill. */
function cutOut(pos, index, mid, [x0, x1, z0, z1]) {
  const p = Array.from(pos), ix = [], at = (i) => [p[i * 3] + mid[0], p[i * 3 + 1] + mid[1], p[i * 3 + 2] + mid[2]], lap = 0.02;
  x0 += lap; x1 -= lap; z0 += lap; z1 -= lap;
  const keep = (poly, axis, v, s) => {          // the part of it with s * (its coordinate - v) >= 0
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = s * (a[axis] - v), db = s * (b[axis] - v);
      if (da >= 0) out.push(a);
      if (da * db < 0) { const t = da / (da - db); out.push(a.map((q, k) => q + (b[k] - q) * t)); }
    }
    return out;
  };
  for (let t = 0; t < index.length; t += 3) {
    const tri = [at(index[t]), at(index[t + 1]), at(index[t + 2])], xs = tri.map((q) => q[0]), zs = tri.map((q) => q[2]);
    if (Math.max(...xs) <= x0 || Math.min(...xs) >= x1 || Math.max(...zs) <= z0 || Math.min(...zs) >= z1) { ix.push(index[t], index[t + 1], index[t + 2]); continue; }
    const between = keep(keep(tri, 0, x0, 1), 0, x1, -1);
    for (const poly of [keep(tri, 0, x0, -1), keep(tri, 0, x1, 1), keep(between, 2, z0, -1), keep(between, 2, z1, 1)]) {
      if (poly.length < 3) continue;
      const first = p.length / 3;
      for (const q of poly) p.push(q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]);
      for (let i = 1; i + 1 < poly.length; i++) ix.push(first, first + i, first + i + 1);
    }
  }
  return [new Float32Array(p), new Uint32Array(ix)];
}

/** Hangs a curtain from a patch's edges, so no light shows where it meets the coarser land round it. */
function skirt(pos, index, [x0, z0, side], mid) {
  const p = Array.from(pos), ix = Array.from(index);
  for (const [axis, at] of [[0, x0], [0, x0 + side], [2, z0], [2, z0 + side]]) {
    const edge = [];
    for (let i = 0; i < pos.length; i += 3) {
      const X = pos[i] + mid[0], Y = pos[i + 1] + mid[1], Z = pos[i + 2] + mid[2], k = 1 + Y / 7153000 + (X * X + Z * Z) / 1.535e14;
      if (Math.abs((axis ? Z : X) / k - at) < 0.12) edge.push(i / 3);
    }
    edge.sort((a, b) => pos[a * 3 + 2 - axis] - pos[b * 3 + 2 - axis]);
    let was = -1;
    for (const a of edge) {
      const low = p.length / 3;
      p.push(pos[a * 3], pos[a * 3 + 1] - 4, pos[a * 3 + 2]);
      if (was >= 0) { const [b, c] = [was, low - 1]; ix.push(b, a, low, b, low, c, b, low, a, b, c, low); }
      was = a;
    }
  }
  return [new Float32Array(p), new Uint32Array(ix)];
}

export function createLand(scene, look) {
  const root = new TransformNode('land', scene);
  const materials = {}, sets = {}, textures = {};
  let plan = null, outline = null, crest = null;

  const picture = (file, { wrap = false, aniso = 8 } = {}) => (textures[file] ??= new Promise((done) => {
    const t = new Texture(`${DATA}${file}`, scene, { invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, onLoad: () => done(t), onError: (m) => { console.warn('[peak]', file, m); done(t); } });
    t.wrapU = t.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = LITE ? Math.min(4, aniso) : aniso;
  }));

  async function material(id, near) {
    const key = near ? `${id}+` : id, crest = id === 'crest';
    if (materials[key]) return materials[key];
    const patch = PATCH[crest ? 'top' : id], ring = patch ? patch[3] : Number(id), [x, y, side] = RING[ring];
    const detail = crest ? 0 : patch ? 3 : ring === 0 ? 2 : ring === 1 ? 1 : 0, stony = id === 'kala' || id === 'rong', shadows = ring < 3;
    const defines = [...LITE_ON, SHADE_SIZE, ...(crest ? ['#define CREST'] : []), `#define DETAIL ${detail}`, ...(near ? ['#define NEARLAND'] : []), ...(near && id === 'top' ? ['#define FOOT'] : []), ...(near && id === 'col' ? ['#define COLGROUND'] : []), ...(stony ? ['#define STONY'] : []), ...(shadows ? ['#define SHADOWS'] : []), ...(ring === 0 || patch ? ['#define DETAIL_NEAR 700.0', '#define DETAIL_FAR 6000.0'] : ['#define DETAIL_NEAR 9000.0', '#define DETAIL_FAR 26000.0'])];
    const m = new ShaderMaterial(`land-${key}`, scene, { vertex: 'peakLand', fragment: 'peakLand' }, {
      attributes: crest ? ['position', 'sky'] : ['position'], uniforms: PLAIN, samplers: ['cTex', 'nTex', 'sTex', 'rockTex', 'snowTex', 'skyTex', 'veilTex', 'shadeTex', 'puffTex', ...(near || crest ? ['sunTex'] : []), ...(crest ? ['crestTex'] : [])], defines,
    });
    m.backFaceCulling = true;
    look.look(m);
    const [c, n, s, rock, snow, bumps] = await Promise.all([
      picture(`c${ring}.ktx2`), picture(patch ? `p_${crest ? 'top' : id}.webp` : `n${ring}.ktx2`), shadows ? picture(`s${ring}.ktx2`, { aniso: 1 }) : null,
      detail ? picture('rock.webp', { wrap: true }) : null, detail > 1 || crest ? picture(stony ? 'stones.webp' : 'snow.webp', { wrap: true }) : null, crest ? picture('crest.webp') : null,
    ]);
    m.setTexture('cTex', c);
    m.setTexture('nTex', n);
    m.setVector3('cBox', new Vector3(x, y, 1 / side));
    m.setVector3('nBox', patch ? new Vector3(patch[0], patch[1], 1 / patch[2]) : new Vector3(x, y, 1 / side));
    if (s) { m.setTexture('sTex', s); m.setVector3('sBox', new Vector3(x, y, 1 / side)); }
    if (rock) m.setTexture('rockTex', rock);
    if (snow) m.setTexture('snowTex', snow);
    if (bumps) m.setTexture('crestTex', bumps);
    return (materials[key] = m);
  }

  async function build(name) {
    const chunks = plan.sets[name];
    const packed = await fetch(`${DATA}${name === 'top' ? 'terrain.bin' : `terrain-${name}.bin`}`);
    const data = await new Response(packed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const ids = [...new Set(chunks.map((c) => c[0]))];
    if (name === 'top') crest = await loadCrest(plan.stops.top.at);
    await Promise.all(ids.map((id) => material(id, id === name)));
    const at = plan.stops[name].at;
    const group = new TransformNode(`set-${name}`, scene);
    group.parent = root;
    const points = [];
    const order = { top: ORDER.ring0, col: ORDER.ring0, kala: ORDER.ring0, rong: ORDER.ring0, 0: ORDER.ring0, 1: ORDER.ring1, 2: ORDER.ring2, 3: ORDER.ring3, [name]: ORDER.patch };
    for (const [id, lo, size, verts, vAt, tris, iAt, big] of [...chunks].sort((a, b) => order[a[0]] - order[b[0]])) {
      // numbers come as differences from the one before (assets-src/peak/pack.py)
      const q = new Uint16Array(data, vAt, verts * 3);
      let pos = new Float32Array(verts * 3);
      const mid = [0, 1, 2].map((k) => lo[k] + size[k] / 2);
      for (let k = 0; k < 3; k++) for (let i = 0, at = 0; i < verts; i++) { at = (at + q[k * verts + i]) & 65535; pos[i * 3 + k] = (at / 65535 - 0.5) * size[k]; }
      if (name === 'top' && (id === '0' || id === 'top')) for (let i = 0; i < verts; i += 3) points.push(pos[i * 3] + mid[0], pos[i * 3 + 1] + mid[1], pos[i * 3 + 2] + mid[2]);
      let index = big ? new Uint32Array(data, iAt, tris * 3) : new Uint16Array(data, iAt, tris * 3);
      for (let i = 0, next = 0; i < index.length; i++) { const v = next - index[i]; index[i] = v; if (v === next) next++; }
      if (id === 'top') [pos, index] = cutOut(pos, index, mid, crest.box);
      if (id === name) [pos, index] = skirt(pos, index, PATCH[id], mid);
      const mesh = new Mesh(`${name}-${id}`, scene), vd = new VertexData();
      vd.positions = pos;
      vd.indices = index;
      vd.applyToMesh(mesh);
      mesh.position.set(...mid);
      mesh.parent = group;
      mesh.material = materials[id === name ? `${id}+` : id];
      mesh.isPickable = false;
      mesh.alphaIndex = order[id] + Math.min(0.9, Math.hypot(mid[0] - at[0], mid[2] - at[2]) / 600000);
      mesh.freezeWorldMatrix();
    }
    if (name === 'top') {
      const at0 = plan.stops.top.at, mesh = new Mesh('crest', scene), vd = new VertexData(), m = await material('crest', true);
      vd.positions = crest.snow;
      vd.indices = crest.snowIx;
      vd.applyToMesh(mesh);
      mesh.setVerticesData('sky', crest.snowSky, false, 1);
      mesh.position.set(...at0);
      mesh.parent = group;
      m.setVector4('crestBox', new Vector4(crest.box[0], crest.box[2], 1 / (crest.box[1] - crest.box[0]), 1 / (crest.box[3] - crest.box[2])));
      mesh.material = m;
      mesh.isPickable = false;
      mesh.alphaIndex = ORDER.patch - 0.5;
      look.shade?.add?.(mesh);
      crest.mesh = mesh;
    }
    if (points.length) outline = new Float32Array(points);
    group.setEnabled(false);
    return group;
  }

  const load = (name) => (sets[name] ??= build(name));
  return {
    root,
    get plan() { return plan; },
    get outline() { return outline; },
    /** The very top (assets-src/peak/cloth.py): its snow, its cloth, its heights. */
    get crest() { return crest; },
    async open() { plan = await (await fetch(`${DATA}terrain.json`)).json(); },
    load,
    picture,
    /** Shows a place's land with the place itself at the middle of the scene. */
    async show(name, at) {
      const group = await load(name);
      for (const p of Object.values(sets)) p.then((g) => g.setEnabled(g === group));
      root.position.set(-at[0], -at[1], -at[2]);
      root.computeWorldMatrix(true);
      group.setEnabled(true);
      for (const m of group.getChildMeshes()) { m.unfreezeWorldMatrix(); m.computeWorldMatrix(true); m.freezeWorldMatrix(); }
      look.v.landAt.copyFrom(root.position);
    },
  };
}

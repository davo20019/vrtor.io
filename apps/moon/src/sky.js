// The sky Orion's crew saw: the Moon, Earth, the Sun and its glow, the stars and planets, each in its true
// direction and at its true size in the sky. Everything hangs hundreds of metres off (so both eyes see it at
// infinity) on a node that follows the head; stretching that node across the line of sight is a lens (zoom).
import { Constants, DynamicTexture, Effect, Engine, KhronosTextureContainer2, Mesh, MeshBuilder, Quaternion, ShaderMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { FEATURES } from './content.js';
import { EARTH_R, MOON_R, PLANETS } from './flight.js';

const BASE = import.meta.env.BASE_URL;
const MAPS = `${BASE}maps/`;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
};

/** How far off things are drawn (m): enough to look infinitely far, in their real order. */
const MOON_AT = 400, EARTH_AT = 800, SUN_AT = 1200, STARS_AT = 1400;
/** The area of the sharp maps: longitudes from LON0 east over SPAN degrees (prepare_maps.py). */
const LON0 = 200, SPAN = 200;
/** How much larger than the Earth its ball is drawn, to hold its air. */
const AIR = 1.018;
/** Half-width of the Sun's glow, degrees. */
const GLOW_DEG = 42;

const mat3 = (rows) => new Float32Array([rows[0][0], rows[1][0], rows[2][0], rows[0][1], rows[1][1], rows[2][1], rows[0][2], rows[1][2], rows[2][2]]);
const transpose = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);
const V3 = (a) => new Vector3(a[0], a[1], a[2]);

const COMMON = `
precision highp float;
const float PI = 3.14159265;
vec3 show(vec3 c) { return pow(clamp(1.0 - exp(-c), 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

// ---------------------------------------------------------------- Moon

// The Moon is the part of it you can see: rings round the point below you (position.x: 0..1 of the way to the rings
// near the edge; position.y: past there, radians; position.z: round), shaped by its real heights, so that the edge
// is the Moon's own mountains.
Effect.ShadersStore.moonVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat3 toBody;
uniform float dist;
uniform float edge;
uniform sampler2D height;
varying vec3 vBody;
void main() {
  float a = position.x * (edge - 0.2) + position.y;
  vec3 p = vec3(sin(a) * cos(position.z), sin(a) * sin(position.z), -cos(a));
  vec3 b = toBody * p;
  vec2 uv = vec2(atan(b.y, b.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(b.z, -1.0, 1.0)) / 3.14159265);
  float h = texture2D(height, uv).r * 20.5 - 9.5;
  vBody = b;
  vec3 at = vec3(0.0, 0.0, 1.0) + p * (1.0 + h / ${MOON_R.toFixed(1)}) / dist;
  gl_Position = viewProjection * (world * vec4(at * ${MOON_AT.toFixed(1)}, 1.0));
}`;

Effect.ShadersStore.moonFragmentShader = `${COMMON}
varying vec3 vBody;
uniform vec3 sun;
uniform vec3 eye;
uniform vec3 earth;
uniform float sharp;
uniform float sharper;
uniform float dark;
uniform float depth;
uniform float exposure;
uniform sampler2D baseMap;
uniform sampler2D slopeMap;
uniform sampler2D shadeMap;
uniform sampler2D edgeMap;
uniform sampler2D edgeSunMap;
void main() {
  vec3 p = normalize(vBody);
  float lat = asin(clamp(p.z, -1.0, 1.0));
  float lon = atan(p.y, p.x);
  float v = 0.5 - lat / PI;
  // Longitude jumps at the far side's middle: pick whichever of two unwrappings is smooth here.
  float ua = lon / (2.0 * PI) + 0.5;
  float ub = fract(ua + 0.5) - 0.5;
  float u = fwidth(ua) < fwidth(ub) + 1e-4 ? ua : ub;
  vec3 base = texture2D(baseMap, vec2(u, v)).rgb;
  vec3 albedo = vec3(base.r);
  vec2 slope = (base.gb - 0.5) * 1.2;
  float rise = dot(p, sun);
  float sunAt = degrees(asin(clamp(rise, -1.0, 1.0)));
  float lit = smoothstep(-0.7, 0.7, sunAt);
  if (sharp > 0.0) {
    float lonD = mod(degrees(lon) - 120.0 + 360.0, 360.0) + 120.0;
    vec2 uv = vec2((lonD - ${LON0.toFixed(1)}) / ${SPAN.toFixed(1)}, v);
    float w = sharp * smoothstep(0.0, 0.03, min(uv.x, 1.0 - uv.x));
    if (w > 0.0) {
      vec4 s = texture2D(slopeMap, uv);
      vec4 c = texture2D(shadeMap, uv);
      slope = mix(slope, (vec2(s.g, s.a) - 0.5) * 1.2, w);
      albedo = mix(albedo, c.rgb, w);
      // In shadow while the ground toward the Sun stands higher than the Sun does (which is half a degree wide).
      float ground = c.a * 32.0 - 4.0;
      vec2 near = vec2((lonD - 205.0) / 48.0, (56.0 - degrees(lat)) / 112.0);
      vec2 e = min(near, 1.0 - near);
      float k = sharper * smoothstep(0.0, 0.04, e.x) * smoothstep(0.0, 0.04, e.y);
      if (k > 0.0) {
        vec4 f = texture2D(edgeMap, near);
        slope = mix(slope, (vec2(f.g, f.a) - 0.5) * 1.6, k);
        ground = mix(ground, texture2D(edgeSunMap, near).g * 32.0 - 4.0, k);
      }
      float open = smoothstep(ground - 0.3, ground + 0.3, sunAt);
      lit = mix(lit, mix(open, lit, smoothstep(0.95, 0.99, abs(p.z))), w);
    }
  }
  vec3 east = normalize(vec3(-p.y, p.x, 1e-5));
  vec3 north = cross(p, east);
  vec3 n = normalize(p - slope.x * east - slope.y * north);
  vec3 view = normalize(eye - p);
  float ci = max(dot(n, sun), 0.0);
  float ce = max(dot(n, view), 0.05);
  // Lunar soil throws light back the way it came (Lommel-Seeliger), and slopes shade it (Lambert).
  float shade = (ci / (ci + ce) + 0.75 * ci) * lit;
  // Nearly grey, as it is to the eye and in the crew's photographs; the tone curve is theirs too.
  vec3 soil = pow(mix(vec3(dot(albedo, vec3(0.3, 0.6, 0.1))), albedo, 0.4), vec3(2.2));
  vec3 col = soil * shade;
  col += soil * vec3(0.8, 0.9, 1.0) * max(dot(n, earth), 0.0) * (0.0004 + 0.02 * dark + 0.24 * dark * depth);
  col = exposure * 1.04 * pow(col, vec3(0.62));
  vec3 over = max(col - 0.8, 0.0);
  gl_FragColor = vec4(min(col, vec3(0.8)) + 0.2 * (1.0 - exp(-over / 0.2)), 1.0);
}`;

function moonMesh(scene) {
  const mesh = new Mesh('moon', scene);
  const rings = [];
  for (let i = 0; i <= 26; i++) rings.push([i / 26, 0]);
  for (let i = 1; i <= 34; i++) rings.push([1, i * 0.0095]);
  const segs = 540;
  const positions = [], indices = [];
  rings.forEach(([k, a]) => {
    for (let s = 0; s <= segs; s++) positions.push(k, a, (s / segs) * Math.PI * 2);
  });
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const i = r * (segs + 1) + s;
      indices.push(i, i + segs + 1, i + 1, i + 1, i + segs + 1, i + segs + 2);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.applyToMesh(mesh);
  return mesh;
}

// ---------------------------------------------------------------- Earth

Effect.ShadersStore.earthVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vN;
void main() {
  vN = position;
  gl_Position = viewProjection * (world * vec4(position, 1.0));
}`;
Effect.ShadersStore.earthFragmentShader = `${COMMON}
varying vec3 vN;
uniform mat3 toBody;
uniform vec3 sun;
uniform vec3 toEye;
uniform sampler2D dayMap;
uniform sampler2D night;
uniform float dark;
void main() {
  // The ball is drawn ${AIR} times its size: what is past the ground's edge is air.
  vec3 m = normalize(vN);
  vec3 aside = (m - dot(m, toEye) * toEye) * ${AIR};
  float r = length(aside);
  vec3 n = r < 1.0 ? aside + toEye * sqrt(1.0 - r * r) : aside / r;
  float s = dot(n, sun);
  vec3 col = vec3(0.0);
  float ground = smoothstep(1.0015, 0.9985, r);
  if (ground > 0.0) {
    vec3 b = toBody * n;
    float ua = atan(b.y, b.x) / (2.0 * PI) + 0.5;
    float ub = fract(ua + 0.5) - 0.5;
    vec2 uv = vec2(fwidth(ua) < fwidth(ub) + 1e-4 ? ua : ub, 0.5 - asin(clamp(b.z, -1.0, 1.0)) / PI);
    vec3 ray = texture2D(dayMap, uv).rgb;
    vec3 land = pow(ray, vec3(2.0));
    land = mix(vec3(dot(land, vec3(0.3, 0.6, 0.1))), land, 0.75);
    float lit = max(s, 0.0) * smoothstep(-0.02, 0.10, s);
    // Low sun comes through more air: warmer, then gone.
    vec3 light = mix(vec3(1.0, 0.72, 0.5), vec3(1.0), smoothstep(0.0, 0.25, s)) * lit;
    col = land * light * 5.5;
    // The Sun's glint on open water.
    float sea = smoothstep(0.02, 0.10, ray.b - ray.r) * smoothstep(0.55, 0.25, ray.g);
    vec3 h = normalize(sun + toEye);
    col += vec3(1.0, 0.95, 0.85) * sea * pow(max(dot(n, h), 0.0), 60.0) * 0.6 * lit;
    col += pow(texture2D(night, uv).rgb, vec3(3.2)) * vec3(1.0, 0.8, 0.5) * (0.02 + 0.6 * dark) * smoothstep(0.0, -0.18, s);
    // Air over it: bluer toward the edge, where you look through more of it.
    float path = 1.0 / (max(dot(n, toEye), 0.0) + 0.10);
    float day = smoothstep(-0.10, 0.35, s);
    col = mix(col, vec3(0.34, 0.55, 1.0) * 1.25 * day * (0.35 + 0.65 * max(s, 0.0)), clamp(0.085 * path, 0.0, 0.6) * smoothstep(-0.12, 0.2, s));
    col *= ground;
  }
  // The thread of air past the edge, thinning upward.
  col += vec3(0.22, 0.50, 1.0) * exp(-max(r - 1.0, 0.0) / 0.0032) * smoothstep(0.985, 1.0, r) * smoothstep(-0.16, 0.25, s) * 0.8;
  gl_FragColor = vec4(show(col), 1.0);
}`;

// ---------------------------------------------------------------- Sun

Effect.ShadersStore.sunVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
uniform vec3 dir;
uniform vec3 along;
uniform vec3 across;
varying vec2 vDeg;
void main() {
  float t = tan(radians(${GLOW_DEG.toFixed(1)}));
  vDeg = position.xy;
  vec3 at = normalize(dir) + (along * position.x + across * position.y) * t;
  gl_Position = viewProjection * (world * vec4(at * ${SUN_AT.toFixed(1)}, 1.0));
}`;
// The Sun's disc, and the glow round it that shows once the Moon covers it: the corona close in, with its
// streamers, and beyond it the dust between the planets (zodiacal light), lying along the planets' plane. It
// falls off as the crew's photographs show it (to the power of about -2.6 in light).
Effect.ShadersStore.sunFragmentShader = `${COMMON}
varying vec2 vDeg;
uniform float dark;
uniform float depth;
uniform float sunRadius;
float ray(float a, float at, float width) {
  float d = abs(mod(a - at + PI, 2.0 * PI) - PI);
  return exp(-d * d / (width * width));
}
void main() {
  float t = tan(radians(${GLOW_DEG.toFixed(1)}));
  float len = length(vDeg);
  float r = degrees(atan(len * t));
  float disc = smoothstep(sunRadius * 1.04, sunRadius * 0.96, r);
  // Longer along the planets' plane, more so farther out.
  float flat1 = mix(1.1, 1.45, smoothstep(3.0, 20.0, r));
  float e = degrees(atan(length(vDeg * vec2(1.0 / sqrt(flat1), sqrt(flat1))) * t));
  float a = atan(vDeg.y, vDeg.x);
  // Streamers, mostly near the Sun's equator, narrowing outward and fading into the glow by about 9 degrees.
  float thin = mix(1.0, 0.6, smoothstep(0.5, 8.0, r));
  float st = 0.85 * ray(a, 0.12, 0.34 * thin) + 0.6 * ray(a, -0.46, 0.22 * thin) + 0.5 * ray(a, 0.68, 0.2 * thin) + 0.3 * ray(a, 1.35, 0.12 * thin)
    + 0.8 * ray(a, 3.02, 0.36 * thin) + 0.55 * ray(a, 2.5, 0.2 * thin) + 0.6 * ray(a, -2.6, 0.24 * thin) + 0.25 * ray(a, -1.75, 0.10 * thin) + 0.25 * ray(a, 1.85, 0.10 * thin);
  // and fine threads all round.
  float threads = sin(a * 23.0 + 2.0 * sin(a * 5.0)) * sin(a * 37.0 + 1.0) * 0.03;
  float corona = 1.0 + (st * 0.62 - 0.2 + threads) * smoothstep(9.0, 0.5, r);
  // Eye and camera open up as the Sun goes deeper behind the Moon.
  float g = mix(0.45, 1.5, depth) * pow(5.6 / max(e, 0.35), 2.15) * corona;
  g *= smoothstep(1.0, 0.45, len) * smoothstep(34.0, 10.0, e * 0.8);
  g = 1.0 - exp(-g * 1.15);
  // Finer than a screen's steps, so the fade doesn't band.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  vec3 col = mix(vec3(1.0, 0.95, 0.90), vec3(1.0), g) * g * mix(0.86, 1.0, smoothstep(0.7, 1.0, g)) * dark;
  gl_FragColor = vec4(max(col + grain / 255.0 * step(0.004, g * dark), 0.0) + vec3(1.0, 0.98, 0.95) * disc, 1.0);
}`;
// What so bright a thing does in the eye or a lens, over whatever is in front: gone the moment the Sun is.
Effect.ShadersStore.glareFragmentShader = `${COMMON}
varying vec2 vDeg;
uniform float shows;
void main() {
  float t = tan(radians(${GLOW_DEG.toFixed(1)}));
  float r = degrees(atan(length(vDeg) * t));
  float g = 1.6 * exp(-r * r / 0.5) + 0.75 * exp(-r * 1.1) + 0.20 * exp(-r * 0.33) + 0.035 * exp(-r * 0.10);
  float a = atan(vDeg.y, vDeg.x);
  g += exp(-r * 0.75) * (0.22 * pow(abs(cos(a * 4.0 + 0.35)), 80.0) + 0.10 * pow(abs(cos(a * 7.0 + 1.1)), 60.0));
  gl_FragColor = vec4(mix(vec3(1.0, 0.96, 0.90), vec3(1.0), g) * g * shows * smoothstep(1.0, 0.5, length(vDeg)), 1.0);
}`;

// ---------------------------------------------------------------- stars, the Milky Way

Effect.ShadersStore.starsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat3 toView;
uniform float scale;
uniform float light;
varying vec4 vColor;
varying vec2 vSoft;
void main() {
  vColor = vec4(color.rgb * light, color.a);
  gl_Position = viewProjection * (world * vec4(toView * position * ${STARS_AT.toFixed(1)}, 1.0));
  gl_Position.z = gl_Position.w * 0.99999;
  // A star smaller than a pixel would blink from pixel to pixel as your head moves: it is drawn over a few, and fainter.
  float px = 8.0 * color.a * scale;
  gl_PointSize = max(px, 3.2);
  vSoft = vec2(0.5 - min(0.5, 1.6 / gl_PointSize), pow(px / gl_PointSize, 0.65));
}`;
Effect.ShadersStore.starsFragmentShader = `
precision highp float;
varying vec4 vColor;
varying vec2 vSoft;
void main() {
  float a = smoothstep(0.5, vSoft.x, length(gl_PointCoord - 0.5)) * vSoft.y;
  gl_FragColor = vec4(vColor.rgb * a, 1.0);
}`;
Effect.ShadersStore.milkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = viewProjection * (world * vec4(position, 1.0));
  gl_Position.z = gl_Position.w * 0.999995;
}`;
Effect.ShadersStore.milkyFragmentShader = `
precision highp float;
varying vec3 vDir;
uniform mat3 toIcrf;
uniform float light;
uniform sampler2D map;
void main() {
  vec3 d = normalize(toIcrf * vDir);
  float ua = 0.5 - atan(d.y, d.x) / 6.2831853;
  float ub = fract(ua + 0.5) - 0.5;
  vec2 uv = vec2(fwidth(ua) < fwidth(ub) + 1e-4 ? ua : ub, 0.5 - asin(clamp(d.z, -1.0, 1.0)) / 3.14159265);
  vec3 c = texture2D(map, uv).rgb;
  gl_FragColor = vec4(c * c * light, 1.0);
}`;

const TINT = { Mercury: [1, 0.92, 0.84], Venus: [1, 0.98, 0.92], Mars: [1, 0.64, 0.45], Jupiter: [1, 0.95, 0.86], Saturn: [1, 0.9, 0.72] };
/** A star's colour from its B-V index (Ballesteros 2012 temperature, as a blackbody), softened as the eye sees it. */
function starTint(bv) {
  const t = (4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))) / 100;
  const c = (x) => Math.min(255, Math.max(0, x));
  const r = t <= 66 ? 255 : c(329.7 * Math.pow(t - 60, -0.1332));
  const g = c(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : c(138.52 * Math.log(t - 10) - 305.04);
  const m = Math.max(r, g, b);
  return [r, g, b].map((x) => 0.45 + 0.55 * (x / m));
}

function starField(scene) {
  const mesh = new Mesh('stars', scene);
  const pos = [], col = [];
  const add = (p, mag, tint) => {
    const b = Math.min(1, Math.max(0.2, Math.pow(10, -0.15 * (mag - 1.5))));
    pos.push(...p);
    col.push(tint[0] * b, tint[1] * b, tint[2] * b, Math.min(8, Math.max(1.4, 1.4 + (3.5 - mag) * 0.85)) / 8);
  };
  const build = () => {
    const d = new VertexData();
    d.positions = new Float32Array(pos);
    d.colors = new Float32Array(col);
    d.applyToMesh(mesh, true);
  };
  for (const p of PLANETS) add(p.dir, p.mag, TINT[p.name]);
  build();
  // stars.bin is in left-handed J2000 ecliptic axes (apps/apo's): here they become ICRF.
  const ce = Math.cos(0.40909280422), se = Math.sin(0.40909280422);
  const loaded = fetch(`${MAPS}stars.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((buf) => {
    const v = new DataView(buf);
    for (let o = 0; o + 10 <= buf.byteLength; o += 10) {
      const x = v.getInt16(o, true) / 32767, ez = v.getInt16(o + 2, true) / 32767, ey = v.getInt16(o + 4, true) / 32767;
      add([x, ey * ce - ez * se, ey * se + ez * ce], v.getInt16(o + 6, true) / 100, starTint(v.getInt16(o + 8, true) / 1000));
    }
    build();
  }).catch((err) => console.warn('[moon] no stars', err));
  return { mesh, loaded };
}

// ---------------------------------------------------------------- names on the Moon

Effect.ShadersStore.namesVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat3 toView;
uniform float dist;
uniform vec3 sun;
uniform float size;
varying vec2 vUv;
varying float vShow;
void main() {
  vec3 p = toView * position;
  // Facing you, and not too near the edge; dimmer where it is night there.
  float facing = dot(normalize(vec3(0.0, 0.0, -dist) - p), p);
  vShow = smoothstep(0.06, 0.22, facing) * mix(0.0, 1.0, smoothstep(-0.10, 0.02, dot(position, sun)));
  vec3 at = (vec3(0.0, 0.0, 1.0) + p * 1.004 / dist) * ${MOON_AT.toFixed(1)};
  at.xy += uv2 * size * at.z;
  vUv = uv;
  gl_Position = viewProjection * (world * vec4(at, 1.0));
  gl_Position.z -= 0.0002 * gl_Position.w;
}`;
Effect.ShadersStore.namesFragmentShader = `
precision highp float;
varying vec2 vUv;
varying float vShow;
uniform sampler2D map;
uniform float alpha;
void main() {
  vec4 c = texture2D(map, vUv);
  float a = c.a * vShow * alpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c.rgb, a);
}`;

function nameMesh(scene) {
  const W = 1024, ROW = 64, COLS = 2, H = Math.ceil(FEATURES.length / COLS) * ROW;
  const size = 2 ** Math.ceil(Math.log2(H));
  const tex = new DynamicTexture('names', { width: W, height: size }, scene, true);
  tex.hasAlpha = true;
  const g = tex.getContext();
  g.clearRect(0, 0, W, size);
  g.font = '600 36px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  g.textBaseline = 'middle';
  const pos = [], uv = [], uv2 = [], idx = [];
  FEATURES.forEach((ft, i) => {
    const x = (i % COLS) * (W / COLS), y = Math.floor(i / COLS) * ROW;
    g.fillStyle = '#ffb020';
    g.beginPath();
    g.arc(x + 20, y + ROW / 2, 8, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(0,0,0,0.8)';
    g.lineJoin = 'round';
    g.strokeText(ft.name, x + 40, y + ROW / 2 + 1);
    g.fillStyle = '#fff6e4';
    g.fillText(ft.name, x + 40, y + ROW / 2 + 1);
    const w = Math.min(W / COLS, 56 + g.measureText(ft.name).width);
    const lo = (ft.lon * Math.PI) / 180, la = (ft.lat * Math.PI) / 180;
    const p = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    const b = pos.length / 3;
    // The dot (20 px in) sits on the place.
    for (const [cx, cy] of [[0, 0], [w, 0], [w, ROW], [0, ROW]]) {
      pos.push(...p);
      uv.push((x + cx) / W, (y + cy) / size);
      uv2.push((cx - 20) / ROW, (ROW / 2 - cy) / ROW);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  tex.update(false);
  const mesh = new Mesh('names', scene);
  const d = new VertexData();
  d.positions = pos;
  d.uvs = uv;
  d.uvs2 = uv2;
  d.indices = idx;
  d.applyToMesh(mesh, true);
  /** Shows the names that don't run into one already shown (the list is in order of importance). */
  const full = Float32Array.from(uv2), shown = new Float32Array(full.length);
  const tidy = (toView, dist, size) => {
    const taken = [];
    // As many as the Moon has room for.
    const most = Math.max(3, Math.min(8, Math.floor(2 / dist / (size * 2.3))));
    FEATURES.forEach((_, i) => {
      const k = i * 12, o = i * 8;
      const q = [pos[k], pos[k + 1], pos[k + 2]];
      const p = toView.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]);
      const z = 1 + p[2] / dist;
      const x = p[0] / dist / z, y = p[1] / dist / z;
      const x0 = x + full[o] * size, x1 = x + full[o + 2] * size;
      const front = -p[2] - 1 / dist > 0.06;
      const ok = front && taken.length < most && !taken.some((t) => x0 < t[1] && x1 > t[0] && Math.abs(y - t[2]) < size * 1.15);
      if (ok) taken.push([x0, x1, y]);
      for (let j = 0; j < 8; j++) shown[o + j] = ok ? full[o + j] : 0;
    });
    mesh.updateVerticesData('uv2', shown);
  };
  return { mesh, tex, tidy };
}

// ---------------------------------------------------------------- all of it

export function createSky(scene) {
  const engine = scene.getEngine();
  const root = new TransformNode('sky', scene);
  const turn = new TransformNode('sky-turn', scene);
  turn.parent = root;
  turn.rotationQuaternion = Quaternion.Identity();
  const aniso = Math.min(8, engine.getCaps().maxAnisotropy || 4);
  const use = (mesh, mat, alphaIndex = 0) => {
    mesh.material = mat;
    mesh.parent = turn;
    mesh.isPickable = false;
    mesh.renderingGroupId = 0;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.alphaIndex = alphaIndex;
    mat.backFaceCulling = false;
    return mesh;
  };
  const texture = (name, { mips = true, srgb = false } = {}) => new Promise((resolve, reject) => {
    const t = new Texture(`${MAPS}${name}`, scene, { noMipmap: !mips, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, onLoad: () => resolve(t), onError: (m) => reject(new Error(`${name}: ${m}`)), useSRGBBuffer: srgb });
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = aniso;
  });
  const shader = (name, fragment, uniforms, samplers = [], extra = {}) => new ShaderMaterial(name, scene, { vertex: name === 'glare' ? 'sun' : name, fragment }, {
    attributes: ['position', 'uv', 'uv2', 'color'], uniforms: ['world', 'viewProjection', ...uniforms], samplers, ...extra,
  });

  const milkyMat = shader('milky', 'milky', ['toIcrf', 'light'], ['map']);
  milkyMat.disableDepthWrite = true;
  const milky = use(MeshBuilder.CreateSphere('milky', { diameter: 2 * STARS_AT, segments: 12 }, scene), milkyMat);
  milky.setEnabled(false);

  const stars = starField(scene);
  const starMat = shader('stars', 'stars', ['toView', 'scale', 'light']);
  starMat.pointsCloud = true;
  starMat.disableDepthWrite = true;
  starMat.alphaMode = Constants.ALPHA_ADD;
  starMat.needAlphaBlending = () => true;
  use(stars.mesh, starMat, 1);

  const sunUniforms = ['dir', 'along', 'across', 'dark', 'depth', 'sunRadius', 'shows'];
  const sunMat = shader('sun', 'sun', sunUniforms, [], { needAlphaBlending: true });
  const glareMat = shader('glare', 'glare', sunUniforms, [], { needAlphaBlending: true });
  const quad = (name) => {
    const m = new Mesh(name, scene);
    const d = new VertexData();
    d.positions = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
    d.indices = [0, 1, 2, 0, 2, 3];
    d.applyToMesh(m);
    return m;
  };
  for (const m of [sunMat, glareMat]) {
    m.alphaMode = Constants.ALPHA_ADD;
    m.disableDepthWrite = true;
  }
  glareMat.depthFunction = Engine.ALWAYS;
  use(quad('sun'), sunMat, 2);
  const glare = use(quad('glare'), glareMat, 5);

  const earthMat = shader('earth', 'earth', ['toBody', 'sun', 'toEye', 'dark'], ['dayMap', 'night']);
  const earth = use(MeshBuilder.CreateSphere('earth', { diameter: 2, segments: 48 }, scene), earthMat);

  const moonMat = shader('moon', 'moon', ['toBody', 'dist', 'edge', 'sun', 'eye', 'earth', 'sharp', 'sharper', 'dark', 'depth', 'exposure'], ['height', 'baseMap', 'slopeMap', 'shadeMap', 'edgeMap', 'edgeSunMap']);
  use(moonMesh(scene), moonMat);

  const { mesh: names, tex, tidy } = nameMesh(scene);
  let tidied = 0;
  const nameMat = shader('names', 'names', ['toView', 'dist', 'sun', 'size', 'alpha'], ['map'], { needAlphaBlending: true });
  nameMat.setTexture('map', tex);
  nameMat.disableDepthWrite = true;
  use(names, nameMat, 4);
  names.setEnabled(false);

  let sharp = 0, sharpTo = 0, sharper = 0, sharperTo = 0;
  async function load(progress) {
    const [base, height, day, night] = await Promise.all([
      texture('moon-base.jpg'), texture('moon-height.png', { mips: false }), texture('earth.jpg'), texture('night.jpg'), stars.loaded,
    ]);
    progress?.();
    moonMat.setTexture('baseMap', base);
    moonMat.setTexture('slopeMap', base);
    moonMat.setTexture('shadeMap', base);
    moonMat.setTexture('edgeMap', base);
    moonMat.setTexture('edgeSunMap', base);
    moonMat.setFloat('sharper', 0);
    moonMat.setTexture('height', height);
    earthMat.setTexture('dayMap', day);
    earthMat.setTexture('night', night);
    moonMat.setFloat('sharp', 0);
    texture('sky.jpg').then((t) => milkyMat.setTexture('map', t)).catch((err) => console.warn('[moon] no Milky Way', err));
  }
  /** The 4K maps of the sunlit side, once everything else is up. */
  async function loadSharp() {
    const [slope, shade] = await Promise.all([texture('moon-slope.ktx2'), texture('moon-shade.ktx2')]);
    for (const t of [slope, shade]) t.wrapU = Texture.CLAMP_ADDRESSMODE;
    moonMat.setTexture('slopeMap', slope);
    moonMat.setTexture('shadeMap', shade);
    sharpTo = 1;
  }
  /** The band where the Sun is low, sharper still: 11 MB that only a lens can show, so fetched when one is used. */
  let closer = null;
  async function loadCloser() {
    const [edge, edgeSun] = await Promise.all([texture('moon-edge.ktx2'), texture('moon-edge-sun.ktx2')]);
    for (const t of [edge, edgeSun]) t.wrapU = Texture.CLAMP_ADDRESSMODE;
    moonMat.setTexture('edgeMap', edge);
    moonMat.setTexture('edgeSunMap', edgeSun);
    sharperTo = 1;
  }

  /** The planets' plane's north in ICRF: the zodiacal light lies along that plane. */
  const ECL_N = [0, -0.3977771559, 0.9174820621];
  let dark = 0, exposed = 1;
  return {
    root, load, loadSharp, names,
    /** Once, when a lens is first put on the Moon. */
    loadCloser() { closer ??= loadCloser().catch((err) => console.warn('[moon] no closer maps', err)); },
    get dark() { return dark; },
    get isSharp() { return sharpTo > 0 && (!closer || sharperTo > 0); },
    /**
     * Puts the sky as it was (flight()); `dt` seconds since the last; `zoom` a lens on the direction `aim` (which is
     * then dead ahead); `label` how tall a name is (a tangent); `points` the size of a star's point.
     */
    update(f, { dt, head, zoom = 1, aim = null, label, jump = false, points = 1, exposure = 1 }) {
      root.position.copyFrom(head);
      root.scaling.set(zoom, zoom, 1);
      if (aim) Quaternion.FromUnitVectorsToRef(aim, Vector3.Forward(), turn.rotationQuaternion);
      else turn.rotationQuaternion.set(0, 0, 0, 1);
      // Eyes used to sunlight see few stars; once the Sun is gone they come out over a second or two.
      const want = 1 - Math.min(1, f.sunShows * 2);
      dark = jump ? want : dark + (want - dark) * (1 - Math.exp(-dt * (want ? 1.1 : 4)));
      sharp += (sharpTo - sharp) * (1 - Math.exp(-dt * 2));

      const toView = mat3(f.V);
      const body = f.moonToBody;
      const b = (v) => [0, 1, 2].map((i) => body[i][0] * v[0] + body[i][1] * v[1] + body[i][2] * v[2]);
      const dist = f.d / MOON_R;
      const sunB = b(f.sunFromMoon);
      moonMat.setMatrix3x3('toBody', mat3(body));
      moonMat.setFloat('dist', dist);
      moonMat.setFloat('edge', Math.acos(1 / dist));
      moonMat.setVector3('sun', V3(sunB));
      moonMat.setVector3('earth', V3(b(f.earthFromMoon)));
      moonMat.setVector3('eye', V3(b([0, 0, -dist])));
      moonMat.setFloat('sharp', sharp);
      moonMat.setFloat('dark', dark);
      const depth = Math.min(1, Math.max(0, (f.limb - f.sAng) / f.limb) / 0.65);
      moonMat.setFloat('depth', depth);
      exposed = jump ? exposure : exposed + (exposure - exposed) * (1 - Math.exp(-dt * 3));
      moonMat.setFloat('exposure', exposed);
      sharper += (sharperTo - sharper) * (1 - Math.exp(-dt * 2));
      moonMat.setFloat('sharper', sharper);

      earth.position.set(...f.eDir).scaleInPlace(EARTH_AT);
      earth.scaling.setAll((EARTH_AT * EARTH_R * AIR) / f.eDist);
      earthMat.setMatrix3x3('toBody', mat3(f.earthToBody));
      earthMat.setVector3('sun', V3(f.sDir));
      earthMat.setVector3('toEye', V3(f.eDir).scale(-1));
      earthMat.setFloat('dark', dark);

      const dir = V3(f.sDir);
      const ecl = new Vector3(...f.V.map((row) => row[0] * ECL_N[0] + row[1] * ECL_N[1] + row[2] * ECL_N[2]));
      const along = Vector3.Cross(ecl, dir).normalize();
      const across = Vector3.Cross(dir, along).normalize();
      for (const m of [sunMat, glareMat]) {
        m.setVector3('dir', dir);
        m.setVector3('along', along);
        m.setVector3('across', across);
        m.setFloat('dark', dark);
        m.setFloat('depth', depth);
        m.setFloat('sunRadius', (f.sRad * 180) / Math.PI);
        m.setFloat('shows', Math.sqrt(f.sunShows));
      }
      glare.setEnabled(f.sunShows > 0 && zoom === 1);

      starMat.setMatrix3x3('toView', toView);
      starMat.setFloat('scale', points);
      starMat.setFloat('light', 0.05 + 0.95 * dark);
      milky.setEnabled(dark > 0.03);
      milkyMat.setMatrix3x3('toIcrf', mat3(transpose(f.V)));
      milkyMat.setFloat('light', 0.5 * dark);

      if (names.isEnabled()) {
        nameMat.setMatrix3x3('toView', mat3(transpose(body)));
        nameMat.setFloat('dist', dist);
        nameMat.setVector3('sun', V3(sunB));
        nameMat.setFloat('size', label / zoom);
        if (performance.now() - tidied > 250) {
          tidied = performance.now();
          tidy(transpose(body), dist, label / zoom);
        }
        nameMat.setFloat('alpha', 1);
      }
    },
  };
}

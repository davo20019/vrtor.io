// The ship at sea: by night as she was on 14 April 1912 (no moon, no wind, every star out), or by day to see her well.
// The lamps' light and the sky's are baked on the vertices (assets-src/rms/ship.py); the sun's shadow is drawn once.
import {
  Color3, Color4, DirectionalLight, Effect, HemisphericLight, Mesh, MeshBuilder, MirrorTexture, Plane, ReflectionProbe, ShaderMaterial, ShadowGenerator, Texture, Vector2, Vector3, VertexBuffer, VertexData,
} from '@babylonjs/core';
import { evenLight, loadModel, material } from './load.js';

/** A phone, or a headset: the sea there does without the mirror. */
const MIRROR = Math.min(innerWidth, innerHeight) >= 600 && !/OculusBrowser|Quest|Mobile/i.test(navigator.userAgent);
const BASE = import.meta.env.BASE_URL;
const PLATE = { tex: 'plate', bump: 'plate_n', size: 1, rough: 0.5 };
const PAINT = { tex: 'paint', size: 2.2, bump: 'paint_n', level: 0.6 };
const MATS = {
  white: { color: '#f4f1e9', ...PAINT, rough: 0.42 },
  deck: { tex: 'deck', size: 1, bump: 'deck_n', level: 0.6, rough: 0.8 },
  roof: { color: '#b9b3a4', ...PAINT, rough: 0.85 },
  black: { color: '#17181b', ...PLATE, level: 1.4, rough: 0.36 },
  red: { color: '#6d2c22', ...PLATE, rough: 0.75 },
  gold: { color: '#d8ab4a', rough: 0.45 },
  buff: { color: '#c4975c', ...PLATE, rough: 0.55 },
  funnelblack: { color: '#191919', ...PLATE, rough: 0.6 },
  mast: { color: '#b8935f', ...PAINT, rough: 0.6 },
  teak: { tex: 'oak', size: 0.8, color: '#a98d72', bump: 'oak_n', level: 0.4, rough: 0.5 },
  boat: { color: '#efeae0', ...PAINT, rough: 0.5 },
  canvas: { color: '#cfc8b6', rough: 0.95 },
  rope: { color: '#a08a62', rough: 1 },
  wire: { color: '#2a2a2a', rough: 0.7 },
  brass: { color: '#b98d45', rough: 0.35, metal: 0.5 },
  bronze: { color: '#a77a40', rough: 0.3, metal: 0.7 },
  dark: { color: '#050505', rough: 1 },
  cowlred: { color: '#b9b2a2', rough: 0.6, two: true },
  shade: { color: '#1c1d20', rough: 0.9 },
  buoy: { color: '#efeae0', rough: 0.6 },
  dial: { color: '#f2eee2', rough: 0.4 },
  glass: { color: '#3a4046', tex: 'cabin', rough: 0.08 },
  lit: { color: '#3a4046', tex: 'cabin', emitTex: 'cabin', rough: 0.08, glow: ['#ffd79a', 2.0] },
  promglass: { color: '#1a2026', rough: 0.10, glow: ['#ff9d4a', 0.22] },
  skyglass: { color: '#20262a', rough: 0.15, glow: ['#ffc488', 0.42] },
  domeglass: { color: '#9fa7a8', rough: 0.2, glow: ['#ffd69a', 1.0] },
  lampglow: { color: '#f4efe0', rough: 0.4, glow: ['#ffd9a0', 6] },
  greenlight: { color: '#0c3a22', rough: 0.2, glow: ['#26ff86', 3] },
  redlight: { color: '#3a0c0c', rough: 0.2, glow: ['#ff2a1c', 3] },
};

// ---------- the sky: one dome, day or night

Effect.ShadersStore.rmsSkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main() { vDir = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
// What the sky is in a direction, already as the screen shows it: by day a photographed sky (Poly Haven), by night
// the dark of a moonless sea with a little airglow low down.
const SKY = `
uniform sampler2D skyTex;
vec3 rmsSky(vec3 d, float day) {
  float h = max(d.y, 0.0);
  vec3 night = mix(vec3(0.075, 0.098, 0.140), vec3(0.022, 0.031, 0.056), pow(h, 0.35));
  if (day < 0.5) return night;
  float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  float az = atan(d.x, d.z) / 6.2831853;
  return textureLod(skyTex, vec2(az + 0.4165, 1.0 - el * 0.994), 0.0).rgb;
}`;
Effect.ShadersStore.rmsSkyFragmentShader = `
precision highp float;
varying vec3 vDir;
uniform float day;
${SKY}
void main() { gl_FragColor = vec4(rmsSky(normalize(vDir), day), 1.0); }`;

Effect.ShadersStore.rmsStarsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec4 vColor;
varying vec2 vSoft;
void main() {
  vColor = color;
  gl_Position = worldViewProjection * vec4(position, 1.0);
  // A star smaller than a pixel would blink from pixel to pixel as your head moves: it is drawn over a few, and fainter.
  float px = 8.0 * color.a;
  gl_PointSize = max(px, 3.2);
  vSoft = vec2(0.5 - min(0.5, 1.6 / gl_PointSize), pow(px / gl_PointSize, 0.65));
}`;

// ---------- the glow round each lit port and lamp: soft points, added on

Effect.ShadersStore.rmsGlowVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform float height;
varying float vA;
void main() {
  gl_Position = worldViewProjection * vec4(position, 1.0);
  float px = color.r * height / max(gl_Position.w, 0.1);
  gl_PointSize = clamp(px, 2.5, 64.0);
  // what is too small to draw at its size is drawn fainter; close to, the haze goes
  vA = min(1.0, px / 2.5) * smoothstep(2.0, 14.0, gl_Position.w) * 0.55;
}`;
Effect.ShadersStore.rmsGlowFragmentShader = `
precision highp float;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(vec3(1.0, 0.70, 0.36) * a * vA, 1.0);
}`;
Effect.ShadersStore.rmsStarsFragmentShader = `
precision highp float;
varying vec4 vColor;
varying vec2 vSoft;
void main() {
  float a = smoothstep(0.5, min(0.2, vSoft.x), length(gl_PointCoord - 0.5)) * vSoft.y;
  gl_FragColor = vec4(vColor.rgb * a, 1.0);
}`;

// ---------- the sea: flat calm, the long slow swell there always is, and (by night) her lights lying on it

Effect.ShadersStore.rmsSeaVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vW;
void main() { vec4 w = world * vec4(position, 1.0); vW = w.xyz; gl_Position = viewProjection * w; }`;
Effect.ShadersStore.rmsSeaFragmentShader = `
precision highp float;
varying vec3 vW;
uniform vec3 eye;
uniform vec3 sun;
uniform float day;
uniform float time;
uniform vec2 size;
uniform float mirrored;
uniform sampler2D waves;
uniform sampler2D mirror;
${SKY}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
// The ripples, seen nearly edge on, are long thin slivers of the picture under a pixel. Sampled along them they stay
// sharp across them, and her lights glitter in them as the head moves: widened to a third as wide as long, they melt.
vec2 ripple(vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float x = max(length(dx), 1e-7), y = max(length(dy), 1e-7), least = max(x, y) * 0.36;
  return textureGrad(waves, uv, dx * max(1.0, least / x) * 1.5, dy * max(1.0, least / y) * 1.5).xy;
}
// Without a mirror (in a headset): how far out her side is, narrowing to the stem and the stern, and where a mirrored ray meets it.
float halfBeam(float z) { return 13.6 * cos(1.5708 * clamp((abs(z) - 35.0) / 99.5, 0.0, 1.0)); }
float sideHit(vec3 p, vec3 r) {
  float s = sign(p.x), rx = abs(r.x) < 1e-4 ? -s * 1e-4 : r.x;
  float t = (s * 13.6 - p.x) / rx;
  for (int i = 0; i < 5; i++) t = mix(t, (s * halfBeam(p.z + r.z * t) - p.x) / rx, 0.7);
  return t;
}
// A row of lights, as wide as it is or as the pixel's share of her side, whichever is more: the ripples throw each
// pixel's ray up and down her side by more than a row is tall, and a row sharper than that glitters as the head moves.
float lightRow(float y, float c, float s, float spread) {
  float w2 = s * s + spread * spread;
  return s * inversesqrt(w2) * exp(-(y - c) * (y - c) / w2);
}
// Her lit rows of ports and decks, where the ray meets her side.
vec3 hullLights(vec3 p, vec3 r) {
  float t = sideHit(p, r);
  vec3 h = p + r * max(t, 0.0);
  float sh = h.z > 0.0 ? 2.6 * h.z * h.z / 18098.0 : 1.2 * abs(h.z * h.z * h.z) / 2434700.0;
  float y = h.y - sh;
  // (Taken before anything is left out: derivatives need every pixel around.)
  float spread = min(0.6 * fwidth(y), 6.0);
  float on = step(0.0, t) * step(0.0, h.y) * step(h.y, 42.0) * step(abs(h.z), 134.0);
  float row = 0.55 * lightRow(y, 6.3, 0.8, spread) + 0.8 * lightRow(y, 9.2, 0.8, spread) + 0.9 * lightRow(y, 12.3, 0.8, spread);
  float mid = smoothstep(-96.0, -70.0, h.z) * smoothstep(90.0, 62.0, h.z);
  row += mid * (1.5 * lightRow(y, 14.9, 0.9, spread) + 2.4 * lightRow(y, 17.9, 0.8, spread) + 1.0 * lightRow(y, 20.6, 0.9, spread));
  return on * vec3(1.0, 0.72, 0.42) * row * smoothstep(130.0, 88.0, abs(h.z)) * smoothstep(-0.4, 0.4, abs(p.x) - halfBeam(p.z)) * 0.30;
}
void main() {
  vec3 v = vW - eye;
  float dist = length(v);
  v /= dist;
  vec2 p = vW.xz;
  // wind ripples from their spectrum, at two sizes; and a long slow swell. Nearly nothing on the night she sank.
  vec2 w = (ripple(p / 24.0 + vec2(time * 0.020, time * 0.011)) - 0.5) * 2.0;
  w += (ripple(p.yx / 9.7 - vec2(time * 0.032, time * 0.017)) - 0.5) * 1.3;
  w += (ripple(p / 131.0 + vec2(-time * 0.004, time * 0.003)) - 0.5) * 2.0;
  float far = 1.0 / (1.0 + dist * 0.0032);
  vec2 sl = w * mix(0.055, 0.22, day) * far;
  sl.x += 0.010 * cos(p.x * 0.07 + p.y * 0.04 + time * 0.3) * far;
  sl.y += 0.012 * cos(p.y * 0.06 - p.x * 0.03 + time * 0.33) * far;
  vec3 n = normalize(vec3(sl.x, 1.0, sl.y));
  vec3 r = reflect(v, n);
  r.y = abs(r.y) + 0.004;
  r = normalize(r);
  float c = max(dot(-v, n), 0.0);
  float fr = 0.02 + 0.98 * pow(1.0 - c, 5.0);
  fr = min(fr, mix(0.9, 0.62, day));
  vec3 sky = rmsSky(r, day);
  vec3 deep = mix(vec3(0.012, 0.018, 0.027), vec3(0.055, 0.155, 0.225), day);
  // light coming back up through the wave faces
  deep += day * vec3(0.02, 0.07, 0.075) * clamp(0.5 + 2.0 * dot(sl, normalize(v.xz)), 0.0, 1.5);
  vec3 col = mix(deep, sky, fr);
  if (mirrored > 0.5) {
    vec2 uv = gl_FragCoord.xy / size;
    float k = clamp(26.0 / dist, 0.05, 0.6);
    vec4 m = vec4(0.0);
    float wt = 0.0;
    // a wave's face smears what it mirrors up and down far more than sideways
    for (int i = 0; i < 9; i++) {
      float q = (float(i) - 3.0) / 4.0;
      float g = exp(-q * q * 1.6);
      m += g * texture2D(mirror, clamp(uv + vec2(sl.x * 0.30, sl.y * 0.45 - q * mix(0.020, 0.055, day)) * k * 1.6, 0.001, 0.999));
      wt += g;
    }
    m /= wt;
    float b = mix(0.16 + 0.75 * fr, fr * 1.15 + 0.04, day);
    col = mix(col, mix(deep, m.rgb / max(m.a, 0.02), clamp(b, 0.0, 1.0)), m.a);
  } else {
    float t = sideHit(vW, r);
    vec3 h = vW + r * t;
    float hi = mix(17.0, 23.0, smoothstep(90.0, 70.0, abs(h.z)));
    float ship = t > 0.0 && abs(vW.x) > halfBeam(vW.z) - 0.4 ? smoothstep(136.0, 128.0, abs(h.z)) * smoothstep(hi, hi - 1.5, h.y) : 0.0;
    vec3 hull = mix(vec3(0.02), h.y > 11.0 ? vec3(0.66) : vec3(0.10), day);
    col = mix(col, mix(deep, hull, fr), ship);
    col += (1.0 - day) * hullLights(vW, r) * (0.25 + fr * 0.8);
  }
  float g = max(dot(r, sun), 0.0);
  col += vec3(1.0, 0.95, 0.85) * day * (pow(g, 1600.0) * 1.6 + pow(g, 90.0) * 0.10);
  // light spilling on the water close alongside
  col += (1.0 - day) * vec3(0.055, 0.036, 0.018) * exp(-max(abs(p.x) - 14.0, 0.0) / 8.0) * smoothstep(110.0, 70.0, abs(p.y));
  // out to the horizon it becomes the sky
  vec3 hor = rmsSky(normalize(vec3(v.x, 0.012, v.z)), day);
  col = mix(col, hor, 1.0 - exp(-dist * mix(0.00022, 0.00009, day)));
  gl_FragColor = vec4(col, 1.0);
}`;

function buildGlow(scene) {
  const mesh = new Mesh('glow', scene);
  mesh.isPickable = false;
  mesh.alphaIndex = 10;
  const mat = new ShaderMaterial('glow', scene, { vertex: 'rmsGlow', fragment: 'rmsGlow' }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection', 'height'], needAlphaBlending: true });
  mat.alphaMode = 1;
  mat.pointsCloud = true;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  mesh.setEnabled(false);
  const ready = fetch(`${BASE}models/ship-lights.json`).then((r) => r.json()).then((a) => {
    const n = a.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = a[i * 4 + k] / 100;
      col[i * 4] = a[i * 4 + 3] / 100;
    }
    const data = new VertexData();
    data.positions = pos;
    data.colors = col;
    data.applyToMesh(mesh);
    mesh.refreshBoundingInfo();
  }).catch((err) => console.warn('[rms] no glow', err));
  return { mesh, ready, mat };
}

function starTint(bv) {
  const t = (4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))) / 100;
  const clamp = (x) => Math.min(255, Math.max(0, x));
  const r = t <= 66 ? 255 : clamp(329.7 * Math.pow(t - 60, -0.1332));
  const g = clamp(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : clamp(138.52 * Math.log(t - 10) - 305.04);
  const m = Math.max(r, g, b);
  return [r, g, b].map((c) => 0.5 + 0.5 * (c / m));
}

// The stars over 41 deg 46 min N, 50 deg 14 min W at 11:40 pm ship's time, 14 April 1912 (about 03:15 GMT on the 15th).
// The ship heads a little south of west (266 degrees true), so +z is the west.
const LAT = (41.77 * Math.PI) / 180;
const LST = (() => {
  // Greenwich sidereal time at 1912-04-15 03:15 UT, then west to 50.23
  const d = 2419507.5 + 3.25 / 24 + 0.0 - 2451545.0 + 0.0;
  const gmst = 280.46061837 + 360.98564736629 * d;
  return (((gmst - 50.23) % 360) + 360) % 360 * (Math.PI / 180);
})();
const HEADING = (266 * Math.PI) / 180;
const OBL = (23.4393 * Math.PI) / 180;

/** An ecliptic direction (J2000) to the ship's frame: x starboard, y up, z the bow. */
function toShip(x, y, z) {
  // to the equator
  const ex = x, ey = y * Math.cos(OBL) - z * Math.sin(OBL), ez = y * Math.sin(OBL) + z * Math.cos(OBL);
  // to the local sky: hour angle
  const c = Math.cos(LST), s = Math.sin(LST);
  const mx = ex * c + ey * s, my = -ex * s + ey * c;      // mx toward the meridian on the equator, my east
  const up = mx * Math.cos(LAT) + ez * Math.sin(LAT);
  const north = -mx * Math.sin(LAT) + ez * Math.cos(LAT);
  const east = my;
  const fwd = north * Math.cos(HEADING) + east * Math.sin(HEADING);
  const stb = -north * Math.sin(HEADING) + east * Math.cos(HEADING);
  return new Vector3(stb, up, fwd);
}

function buildStars(scene) {
  const mesh = new Mesh('stars', scene);
  mesh.isPickable = false;
  mesh.infiniteDistance = true;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.alphaIndex = 1;
  const mat = new ShaderMaterial('stars', scene, { vertex: 'rmsStars', fragment: 'rmsStars' }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection'], needAlphaBlending: true });
  mat.alphaMode = 1; // add
  mat.pointsCloud = true;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  mesh.setEnabled(false);
  const ready = fetch(`${BASE}sky/stars.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`stars.bin: ${r.status}`)))).then((buf) => {
    const v = new DataView(buf);
    const pos = [], col = [];
    for (let o = 0; o + 10 <= buf.byteLength; o += 10) {
      const d = toShip(v.getInt16(o, true) / 32767, v.getInt16(o + 2, true) / 32767, v.getInt16(o + 4, true) / 32767);
      if (d.y < -0.01) continue;
      const mag = v.getInt16(o + 6, true) / 100;
      const t = starTint(v.getInt16(o + 8, true) / 1000);
      // the air dims them low down
      const b = Math.min(1, Math.max(0.24, Math.pow(10, -0.15 * (mag - 1.6)))) * Math.min(1, 0.25 + d.y * 5);
      pos.push(d.x * 4000, d.y * 4000, d.z * 4000);
      col.push(t[0] * b, t[1] * b, t[2] * b, Math.min(8, Math.max(1.6, 1.8 + (3.4 - mag) * 0.95)) / 8);
    }
    const data = new VertexData();
    data.positions = pos;
    data.colors = col;
    data.applyToMesh(mesh);
  }).catch((err) => console.warn('[rms] no stars', err));
  return { mesh, ready };
}

/** Which way the photographed sky's sun lies: its place across the picture, and its height in degrees. */
function sunFrom(u, deg) {
  const az = (u - 0.4165) * 2 * Math.PI, el = (deg * Math.PI) / 180;
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

export function createShip(scene, { inXr = () => false } = {}) {
  const sunDir = sunFrom(0.595, 47.9);
  const place = {
    id: 'ship', root: null, floors: [], loaded: null, day: false, dry: false,
    load(onProgress) {
      place.loaded ??= (async () => {
        const stars = buildStars(scene), glow = buildGlow(scene);
        place.glow = glow;
        const { root, meshes, walk } = await loadModel(scene, 'ship', onProgress);
        const mats = {};
        place.meshes = meshes;
        place.mats = mats;
        for (const m of meshes) {
          const n = m.metadata.mat;
          const def = MATS[n] ?? { color: '#ff00ff' };
          m.material = mats[n] ??= material(scene, `ship-${n}`, def);
          const c = m.getVerticesData(VertexBuffer.ColorKind);
          if (def.glow || !c) m.useVertexColors = false;
          else {
            const k = c.length / m.getTotalVertices();
            const night = new Float32Array(m.getTotalVertices() * 4).fill(1), day = new Float32Array(night);
            for (let i = 0, j = 0; i < c.length; i += k, j += 4) {
              for (let q = 0; q < 3; q++) night[j + q] = c[i + q] * c[i + q];
              // a little starlight on what the lamps don't reach
              const ao = k > 3 ? c[i + 3] : 1;
              night[j] += 0.030 * ao; night[j + 1] += 0.039 * ao; night[j + 2] += 0.056 * ao;
              day[j] = day[j + 1] = day[j + 2] = 0.25 + 0.75 * ao;
            }
            m.metadata.night = night;
            m.metadata.daylight = day;
            m.setVerticesData(VertexBuffer.ColorKind, night, true);
          }
          m.isPickable = false;   // the headset tests its pointers on every triangle that can be picked, every frame
          m.freezeWorldMatrix();
        }
        place.root = root;
        place.floors = walk;

        // sky and sea
        const sky = MeshBuilder.CreateSphere('sky', { diameter: 8400, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
        sky.infiniteDistance = true;
        sky.isPickable = false;
        sky.alwaysSelectAsActiveMesh = true;
        const skyMat = new ShaderMaterial('sky', scene, { vertex: 'rmsSky', fragment: 'rmsSky' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'day'], samplers: ['skyTex'] });
        const skyTex = new Texture(`${BASE}tex/sky.webp`, scene, true, false);
        skyTex.wrapV = Texture.CLAMP_ADDRESSMODE;
        skyMat.setTexture('skyTex', skyTex);
        skyMat.disableDepthWrite = true;
        sky.material = skyMat;
        // drawn first, under everything
        sky.alphaIndex = 0;
        const sea = MeshBuilder.CreateDisc('sea', { radius: 8000, tessellation: 64 }, scene);
        sea.rotation.x = Math.PI / 2;
        sea.isPickable = false;
        const seaMat = new ShaderMaterial('sea', scene, { vertex: 'rmsSea', fragment: 'rmsSea' }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'eye', 'sun', 'day', 'time', 'size', 'mirrored'], samplers: ['skyTex', 'waves', 'mirror'] });
        seaMat.setTexture('skyTex', skyTex);
        const waves = new Texture(`${BASE}tex/waves_n.webp`, scene, false, false);
        waves.anisotropicFilteringLevel = 8;
        seaMat.setTexture('waves', waves);
        // A true mirror for the ship in the water, on a desk's screen only.
        const mirror = new MirrorTexture('sea-mirror', MIRROR ? { ratio: 0.6 } : 4, scene, false);
        mirror.mirrorPlane = new Plane(0, -1, 0, 0);
        mirror.renderList = MIRROR ? meshes.filter((m) => !['wire', 'rope', 'dial', 'bronze'].includes(m.metadata.mat)) : [];
        mirror.clearColor = new Color4(0, 0, 0, 0);
        mirror.ignoreCameraViewport = true;
        seaMat.setTexture('mirror', mirror);
        place.mirror = mirror;
        mirror.refreshRate = 1;
        sky.renderingGroupId = 0;
        seaMat.setVector3('sun', sunDir);
        sea.material = seaMat;
        Object.assign(place, { sky, sea, skyMat, seaMat, stars: stars.mesh });

        // daylight: the sun and the open sky; its shadow is drawn once
        const sun = new DirectionalLight('sun', sunDir.scale(-1), scene);
        sun.position = sunDir.scale(200);
        sun.diffuse = Color3.FromHexString('#fff2dd');
        sun.intensity = 4.6;
        sun.autoCalcShadowZBounds = true;
        const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), scene);
        fill.diffuse = Color3.FromHexString('#a9c4e6');
        fill.groundColor = Color3.FromHexString('#4a5f70');
        fill.specular = Color3.Black();
        fill.intensity = 0.75;
        Object.assign(place, { sun, fill });

        // by night nothing lights her but her lamps: an even light for the baked colours to shape
        const probe = new ReflectionProbe('ship-sky', 64, scene, true, true, true);
        probe.position = new Vector3(0, 40, 0);
        probe.renderList.push(sky);
        probe.cubeTexture._shouldRender = () => false;
        place.probe = probe;
        for (const m of Object.values(mats)) m.reflectionTexture = probe.cubeTexture;
        await Promise.all([stars.ready, glow.ready]);
        if (MIRROR) mirror.renderList.push(glow.mesh);
        show(false);
      })();
      return place.loaded;
    },
    enter() {
      show(true);
      apply();
      scene.fogMode = 0;
    },
    leave() {
      show(false);
      const at = scene.customRenderTargets.indexOf(place.mirror);
      if (at >= 0) scene.customRenderTargets.splice(at, 1);
    },
    setDay(on) {
      place.day = on;
      apply();
    },
    setDry(on) {
      place.dry = on;
      place.sea.setEnabled(!on);
    },
    update(dt, eye) {
      place.time = (place.time ?? 0) + dt;
      place.seaMat.setFloat('time', place.time);
      place.seaMat.setVector3('eye', eye);
      const e = scene.getEngine();
      place.seaMat.setVector2('size', new Vector2(e.getRenderWidth(), e.getRenderHeight()));
      place.glow.mat.setFloat('height', e.getRenderHeight() * 0.9);
      // from out on the water the eye has only the dark to go by: it opens wider
      if (!place.day) {
        const out = Math.max(Math.abs(eye.x) - 16, Math.abs(eye.z) - 138, eye.y - 60) / 60;
        const ex = 1.5 + 1.3 * Math.max(0, Math.min(1, out));
        if (Math.abs(ex - scene.imageProcessingConfiguration.exposure) > 0.01) scene.imageProcessingConfiguration.exposure = ex;
      }
      const use = MIRROR && !inXr() && eye.y < 400;
      place.seaMat.setFloat('mirrored', use ? 1 : 0);
      const at = scene.customRenderTargets.indexOf(place.mirror);
      if (use && at < 0) scene.customRenderTargets.push(place.mirror);
      else if (!use && at >= 0) scene.customRenderTargets.splice(at, 1);
    },
  };

  function show(on) {
    place.root.setEnabled(on);
    place.sky.setEnabled(on);
    place.sea.setEnabled(on && !place.dry);
    place.stars.setEnabled(on && !place.day);
    place.glow.mesh.setEnabled(on && !place.day);
    place.sun.setEnabled(on && place.day);
    place.fill.setEnabled(on && place.day);
  }

  async function apply() {
    const day = place.day;
    place.skyMat.setFloat('day', day ? 1 : 0);
    place.seaMat.setFloat('day', day ? 1 : 0);
    place.stars.setEnabled(!day);
    place.glow.mesh.setEnabled(!day);
    place.sun.setEnabled(day);
    place.fill.setEnabled(day);
    scene.clearColor = day ? new Color4(0.6, 0.7, 0.8, 1) : new Color4(0.005, 0.007, 0.012, 1);
    scene.imageProcessingConfiguration.exposure = day ? 1.15 : 1.5;
    for (const m of place.meshes) {
      const c = day ? m.metadata.daylight : m.metadata.night;
      if (c) m.updateVerticesData(VertexBuffer.ColorKind, c);
    }
    for (const [n, m] of Object.entries(place.mats)) {
      const g = MATS[n]?.glow;
      m.unfreeze();
      if (g) m.emissiveColor = day ? Color3.Black() : Color3.FromHexString(g[0]).toLinearSpace().scale(g[1]);
      m.environmentIntensity = 1;
      m.specularIntensity = day ? 1 : 0.35;
    }
    if (day && !place.shadows) {
      const sg = (place.shadows = new ShadowGenerator(4096, place.sun));
      sg.usePercentageCloserFiltering = true;
      sg.bias = 0.0012;
      sg.normalBias = 0.02;
      for (const m of place.meshes) {
        if (!['wire', 'rope', 'glass', 'lit', 'gold', 'dial'].includes(m.metadata.mat)) sg.addShadowCaster(m, false);
        m.receiveShadows = true;
      }
      sg.getShadowMap().refreshRate = 0;
    }
    // the sky as the glass and the paint see it
    place.sky.setEnabled(true);
    await new Promise((r) => scene.onAfterRenderObservable.addOnce(() => setTimeout(r)));
    if (!place.root.isEnabled()) return;
    place.probe.cubeTexture.render();
    evenLight(place.probe.cubeTexture, day ? 0.42 : 1);
  }
  return place;
}

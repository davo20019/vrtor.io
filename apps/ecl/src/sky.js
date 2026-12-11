// The sky: the air's own light, the Sun with the Moon over it, the corona, the glare, and the planets and stars.
import { Constants, DynamicTexture, Effect, Matrix, Mesh, MeshBuilder, RawTexture, ShaderMaterial, StandardMaterial, Texture, Vector2, Vector3, Vector4, VertexData } from '@babylonjs/core';
import { AIR, airAlong, knots } from './air.js';
import { LIGHTS, N_LIMB, SUN_DEG, SUN_POLE, clamp, limbBytes, smooth } from './eclipse.js';

const BASE = import.meta.env.BASE_URL;
const DEG = Math.PI / 180;
const FAR = 100;
const STILL = `
uniform mat4 view;
uniform mat4 projection;
vec4 farOff(vec3 p) { vec4 q = projection * vec4(mat3(view) * p * ${FAR.toFixed(1)}, 1.0); q.z = q.w * 0.99999; return q; }`;

Effect.ShadersStore.skyVertexShader = `
precision highp float;
attribute vec3 position;
uniform vec3 sunShown;
varying vec3 vDir;
varying vec3 vAir;
${STILL}
${AIR}
void main() {
  vDir = position;
  vAir = air(position, sunShown);
  gl_Position = farOff(position);
}`;

Effect.ShadersStore.skyFragmentShader = `
precision highp float;
varying vec3 vDir;
varying vec3 vAir;
uniform vec3 sunShown;
uniform vec3 east;
uniform vec3 north;
uniform vec4 moon;      // the Moon's middle (Sun's radii, east and north), its size, how big a radius is drawn (radians)
uniform vec4 eye;       // exposure, glasses, the share of the Sun's light left, how much larger than life
uniform vec4 beads[6];  // where what's left of the Sun shines from, and how much
uniform vec2 pole;
uniform sampler2D corona;
uniform sampler2D flames;
uniform sampler2D limb;
uniform vec4 own;
const float PI = 3.14159265;
void main() {
  vec3 d = normalize(vDir);
  float side = dot(d, sunShown);
  vec2 p = vec2(dot(d, east), dot(d, north)) / moon.w;
  float r = length(p);
  vec2 dx = dFdx(p), dy = dFdy(p);
  float px = max(length(dx), length(dy));
  vec3 c = vAir;
  // Brought down, the Sun brings its own patch of sky with it.
  if (side > 0.0) c = mix(c, own.rgb, own.a * 0.9 * exp(-r * r / 110.0));
  // Glare: light from the Sun spread by the air and by your own eye.
  float glare = 0.0;
  if (side > 0.0) for (int i = 0; i < 6; i++) {
    vec2 b = p - beads[i].xy;
    float t2 = dot(b, b) * ${(SUN_DEG * SUN_DEG).toFixed(5)};
    float f = beads[i].z;
    if (f <= 0.0) break;
    float a = atan(b.y, b.x);
    float ray = 0.7 + (1.0 * pow(abs(cos(a * 2.0 + 0.6)), 28.0) + 0.6 * pow(abs(cos(a * 3.0 - 0.5)), 36.0)) * exp(-t2 * 2.2);
    glare += f * 1.3 * ray / (t2 + 0.02) + f * 1800.0 * exp(-t2 / (0.0021 + 0.02 * sqrt(f)));
  }
  c += glare * vec3(1.0, 0.965, 0.90);
  vec2 q = p - moon.xy;
  float qr = length(q);
  float pa = atan(q.x, q.y) / (2.0 * PI);
  float edge = moon.z, rough = 0.0;
  if (side > 0.0 && qr < moon.z * 1.05 && qr > moon.z * 0.95) rough = texture2DLodEXT(limb, vec2(pa, 0.5), 0.0).r * 0.006 - 0.0025;
  edge *= 1.0 + rough;
  float open = clamp(0.5 + (qr - edge) / max(px, 1e-5), 0.0, 1.0);          // not behind the Moon
  float disc = side > 0.0 ? clamp(0.5 - (r - 1.0) / max(px, 1e-5), 0.0, 1.0) : 0.0;
  float bright = disc * open;
  if (eye.y > 0.5) {
    float mu = sqrt(max(0.0, 1.0 - r * r));
    vec3 s = vec3(1.0, 0.50, 0.10) * (0.45 + 0.55 * mu) * bright * 1.1;
    gl_FragColor = vec4(s, 1.0);
    return;
  }
  vec3 col = 1.0 - exp(-c * eye.x);
  col = pow(col, vec3(0.4545));
  float seenDark = smoothstep(0.02, 0.0005, eye.z);
  if (side > 0.0 && r < 6.2) {
    vec2 k = vec2(dot(p, vec2(pole.y, -pole.x)), dot(p, pole));       // the Sun's own east and north
    vec2 uv = 0.5 + vec2(-k.x, -k.y) / 12.0;
    vec4 g = vec4(vec2(-dx.x * pole.y + dx.y * pole.x, -dot(dx, pole)), vec2(-dy.x * pole.y + dy.y * pole.x, -dot(dy, pole))) / 12.0;
    float v = textureGrad(corona, uv, g.xy, g.zw).r;
    float real = 1.3 * pow(v, 4.5);                    // its true brightness, on the sky's scale
    float back = dot(c, vec3(0.333)) + 1e-7;
    float seen = real / (real + back * 1.3);
    float shown = pow(v, mix(1.5, 1.0, smoothstep(0.01, 0.16, px))) * mix(1.12, 1.45, smoothstep(0.01, 0.09, px)) * smoothstep(0.015, 0.09, v);
    // The inmost corona, and flames at the edge.
    float h = (1.11 - r) / 0.12;
    vec3 add = vec3(0.93, 0.965, 1.0) * shown;
    float fl = 0.0;
    if (r < 1.11 && r > 0.99) fl = texture2DLodEXT(flames, vec2(atan(-k.x, k.y) / (2.0 * PI), h), clamp(log2(px * 326.0), 0.0, 5.0)).r;
    add = mix(add, vec3(1.0, 0.22, 0.36) * 1.08, min(1.0, fl * 1.2));
    float over = seen * open;
    col = col + (vec3(1.0) - col) * clamp(add * over, 0.0, 1.0);
  }
  // The Moon's own face: black, next to all that.
  if (side > 0.0) col *= 1.0 - 0.62 * (1.0 - open) * seenDark * exp(-glare * eye.x * 2.0);
  col = mix(col, vec3(1.0, 0.995, 0.97), clamp(bright * 30.0, 0.0, 1.0));
  // Bands are broken up by a little grain.
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

Effect.ShadersStore.lightsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat3 turn;
uniform float scale;
uniform vec3 sun;
uniform float hide;
uniform float limit;    // the faintest you could see now
varying vec4 vColor;
varying vec2 vSoft;
${STILL}
void main() {
  vec3 d = turn * position;
  gl_Position = farOff(d);
  float over = limit - color.a - 1.2 * exp(-max(d.y, 0.0) * 7.0);
  float px = (3.0 + 1.0 * clamp(1.8 - color.a, 0.0, 6.0)) * scale;
  gl_PointSize = max(px, 3.2);
  float a = clamp(over * 0.42, 0.0, 1.0);
  vColor = vec4(color.rgb * a, a);
  vSoft = vec2(0.5 - min(0.5, 1.6 / gl_PointSize), pow(min(1.0, px / gl_PointSize), 0.65));
  // With the Sun drawn larger than life, nothing is drawn over it.
  if (hide > 0.0 && acos(clamp(dot(d, sun), -1.0, 1.0)) < hide) a = 0.0;
  if (a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
Effect.ShadersStore.lightsFragmentShader = `
precision highp float;
varying vec4 vColor;
varying vec2 vSoft;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.25, r) * exp(-r * r * 14.0) * 1.15 * vSoft.y;
  gl_FragColor = vec4(vColor.rgb * a, 1.0);
}`;

/** A star's colour by its B-V index. */
function tint(bv) {
  const t = clamp((bv + 0.2) / 1.8, 0, 1);
  return [0.72 + 0.28 * Math.min(1, t * 2), 0.84 + 0.12 * Math.sin(t * 2.4), 1 - 0.42 * t];
}

export function createSky(scene) {
  // Fine steps near the horizon, where the colours change fastest.
  const AZ = 96, ROWS = 46, P = [], I = [];
  for (let i = 0; i <= ROWS; i++) {
    const el = i === 0 ? -8 : 90 * ((i - 1) / (ROWS - 1)) ** 1.6;
    for (let j = 0; j <= AZ; j++) {
      const a = (j / AZ) * Math.PI * 2;
      P.push(Math.cos(el * DEG) * Math.sin(a), Math.sin(el * DEG), Math.cos(el * DEG) * Math.cos(a));
      if (i < ROWS && j < AZ) { const q = i * (AZ + 1) + j; I.push(q, q + 1, q + AZ + 1, q + 1, q + AZ + 2, q + AZ + 1); }
    }
  }
  const dome = new Mesh('sky', scene);
  Object.assign(new VertexData(), { positions: P, indices: I }).applyToMesh(dome);
  const mat = new ShaderMaterial('sky', scene, 'sky', {
    attributes: ['position'],
    uniforms: ['view', 'projection', 'sunShown', 'sunTrue', 'axis', 'knots', 'deep', 'east', 'north', 'moon', 'eye', 'beads', 'pole', 'own'], samplers: ['corona', 'flames', 'limb'],
  });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  const tex = (f, wrapU) => {
    const t = new Texture(`${BASE}sky/${f}.webp`, scene, { invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
    t.wrapU = wrapU ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    return t;
  };
  mat.setTexture('corona', tex('corona', false));
  mat.setTexture('flames', tex('flames', true));
  const limb = RawTexture.CreateLuminanceTexture(limbBytes, N_LIMB, 1, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  limb.wrapU = Texture.WRAP_ADDRESSMODE;
  mat.setTexture('limb', limb);
  mat.setArray4('knots', Array.from(knots));
  mat.setVector2('pole', new Vector2(Math.sin(SUN_POLE), Math.cos(SUN_POLE)));
  dome.material = mat;
  dome.isPickable = false;
  dome.alwaysSelectAsActiveMesh = true;
  dome.freezeWorldMatrix();

  // ---- planets and stars
  const stars = new Mesh('stars', scene);
  {
    const p = [], c = [], ix = [];
    LIGHTS.forEach(([, e, n, u, mag, bv], i) => { p.push(e, u, n); c.push(...tint(bv), mag); ix.push(i); });
    const d = new VertexData();
    Object.assign(d, { positions: p, colors: c, indices: ix }).applyToMesh(stars);
  }
  const starMat = new ShaderMaterial('stars', scene, 'lights', { attributes: ['position', 'color'], uniforms: ['view', 'projection', 'turn', 'scale', 'limit', 'sun', 'hide'], needAlphaBlending: true });
  starMat.pointsCloud = true;
  starMat.alphaMode = Constants.ALPHA_ADD;
  starMat.disableDepthWrite = true;
  stars.material = starMat;
  stars.isPickable = false;
  stars.alwaysSelectAsActiveMesh = true;
  stars.freezeWorldMatrix();

  // ---- names
  const names = [];
  const NAMED = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Regulus', 'Sirius', 'Procyon', 'Capella', 'Aldebaran', 'Betelgeuse', 'Rigel', 'Arcturus', 'Spica', 'Pollux', 'Canopus'];
  for (const [n, e, no, u, mag] of LIGHTS) {
    if (!NAMED.includes(n)) continue;
    const t = new DynamicTexture(`name-${n}`, { width: 256, height: 64 }, scene, true);
    const g = t.getContext();
    g.font = '600 34px system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.9)';
    g.shadowBlur = 8;
    g.fillStyle = '#ffe2a8';
    g.fillText(n, 34, 32);
    t.hasAlpha = true;
    t.update();
    const m = new StandardMaterial(`name-${n}`, scene);
    m.disableLighting = true;
    m.emissiveTexture = t;
    m.opacityTexture = t;
    m.disableDepthWrite = true;
    const q = MeshBuilder.CreatePlane(`name-${n}`, { width: 4, height: 1 }, scene);
    q.material = m;
    q.isPickable = false;
    q.renderingGroupId = 1;
    q.billboardMode = Mesh.BILLBOARDMODE_ALL;
    q.setEnabled(false);
    names.push({ q, m, d: new Vector3(e, u, no), mag, w: new Vector3() });
  }

  const turn = Matrix.Identity(), v = new Vector3(), a = new Vector3(), b = new Vector3();
  const shown = { sun: new Vector3(), east: new Vector3(), north: new Vector3(), down: 0 };
  const m3 = new Float32Array(9), beads = new Array(24).fill(0);
  const moon = new Vector4(), eye = new Vector4(), sunTrue = new Vector3(), axis = new Vector2();
  const right = new Vector3(), patch = new Vector4(), above = [0, 0, 0];
  let lowered = -1;
  /** The turn that brings the Sun down: `k` of the way to 22 degrees up over the statues. */
  function lower(sun, k, azimuth, altitude) {
    const key = k;
    lowered = key;
    if (k <= 0) { Matrix.IdentityToRef(turn); return; }
    a.set(...sun);
    b.set(Math.sin(azimuth) * Math.cos(altitude), Math.sin(altitude), Math.cos(azimuth) * Math.cos(altitude));
    const ang = Math.acos(clamp(Vector3.Dot(a, b), -1, 1)) * k;
    Vector3.CrossToRef(a, b, v);
    v.normalize();
    Matrix.RotationAxisToRef(v, ang, turn);
  }
  const apply = (arr, out) => Vector3.TransformNormalFromFloatsToRef(arr[0], arr[1], arr[2], turn, out);
  return {
    dome, stars, shown,
    /** `o`: { exposure, glasses, big (times life size), low (0..1), azimuth, altitude, bright, head, names, scale } */
    update(e, o) {
      lower(e.sun, o.low, o.azimuth, o.altitude);
      apply(e.sun, shown.sun); apply(e.east, shown.east); apply(e.north, shown.north);
      sunTrue.set(...e.sun);
      mat.setVector3('sunTrue', sunTrue);
      mat.setVector3('sunShown', shown.sun);
      mat.setVector3('east', shown.east);
      mat.setVector3('north', shown.north);
      mat.setVector2('axis', axis.set(e.axis[0], e.axis[1]));
      mat.setVector4('moon', moon.set(e.moon[0], e.moon[1], e.ratio, Math.sin(SUN_DEG * DEG * o.big)));
      mat.setVector4('eye', eye.set(o.exposure, o.glasses, e.flux, o.big));
      airAlong(e.sun, e, above);
      mat.setVector4('own', patch.set(above[0], above[1], above[2], o.low));
      beads.fill(0);
      e.beads.forEach((q, i) => { beads[i * 4] = q[0]; beads[i * 4 + 1] = q[1]; beads[i * 4 + 2] = q[2]; });
      mat.setArray4('beads', beads);
      // Row vectors in Babylon: its rotation, as the shader's columns.
      const M = turn.m;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m3[j + i * 3] = M[i * 4 + j];
      starMat.setMatrix3x3('turn', m3);
      starMat.setFloat('scale', o.scale);
      starMat.setVector3('sun', shown.sun);
      starMat.setFloat('hide', o.big > 1.5 ? SUN_DEG * DEG * o.big * 3.6 : 0);
      const limit = o.glasses ? -9 : -3.9 - 1.78 * Math.log10(clamp(o.bright, 1e-5, 2));
      starMat.setFloat('limit', limit);
      stars.setEnabled(limit > -4);
      for (const n of names) {
        const on = o.names && limit > n.mag;
        n.q.setEnabled(on);
        if (!on) continue;
        Vector3.TransformNormalToRef(n.d, turn, n.w);
        if (n.w.y < 0.02) { n.q.setEnabled(false); continue; }
        // Facing you, just right of the light.
        const R = 60, h = R * o.label;
        n.q.scaling.set(h, h, 1);
        o.cam.getDirectionToRef(Vector3.RightReadOnly, right);
        n.q.position.copyFrom(o.head).addInPlace(n.w.scaleInPlace(R)).addInPlace(right.scaleInPlace(h * 1.9));
        n.m.alpha = smooth(0, 0.8, limit - n.mag);
      }
    },
  };
}

// What stands on the ground: Challenger, the Rover, the flag, the experiments, the boulders and the stones, lit by the
// Sun alone and by what the ground throws back. Models are made by assets-src/taurus (lm.py, rover.py, props.py).
import { Constants, DynamicTexture, Effect, FreeCamera, Camera, Matrix, Mesh, Quaternion, RawTexture2DArray, RenderTargetTexture, ShaderMaterial, Texture, Vector3, VertexData, Color4 } from '@babylonjs/core';
import './light.js';
import { createAfar } from './afar.js';
import { createLrv } from './lrv.js';
import { createHard, createSwing } from './physics.js';

const BASE = import.meta.env.BASE_URL;
const DEG = Math.PI / 180;

Effect.ShadersStore.thingVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
#ifdef SKIN
attribute vec4 tangent;   // place on its skin, which skin, how thin
varying vec3 vT;
#endif
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
#ifdef PARTS
attribute float part;
uniform mat4 parts[PARTS];   // where each of the Rover's has got to
#endif
#ifdef CLOTH
uniform vec2 sway;   // how far the hem swings about the rod, and the rod's end about the pole (m)
#endif
varying vec3 vP;
varying vec3 vN;
varying vec3 vO;
varying vec3 vM;
varying vec4 vC;
varying vec2 vUv;
varying float vS;
void main() {
  #include<instancesVertex>
  #ifdef PARTS
  mat4 at = parts[int(part + 0.5)];
  vec4 p = finalWorld * (at * vec4(position, 1.0));
  vec3 turned = mat3(at) * normal;
  #else
  vec4 p = finalWorld * vec4(position, 1.0);
  vec3 turned = normal;
  #endif
  #ifdef PEBBLE
  // A stone sinks into the ground as it gets too small to draw: less than a few pixels, it would only sparkle.
  p.xyz = mix(finalWorld[3].xyz, p.xyz, smoothstep(0.0022, 0.0060, length(finalWorld[0].xyz) / distance(cameraPosition, finalWorld[3].xyz)));
  #endif
  vP = p.xyz;
  vN = normalize(mat3(finalWorld) * turned);
  vS = length(finalWorld[0].xyz);
  #ifdef PARTS
  vO = position;
  #else
  vO = position * vS + finalWorld[3].xyz * 1.7;
  #endif
  vM = normal;
  vC = color;
  vUv = uv;
  #ifdef SKIN
  vT = tangent.xyz;
  // A rod is never drawn thinner than a pixel, or it would break up and flicker.
  if (tangent.w > 0.0) p.xyz += vN * max(0.0, 0.00055 * distance(cameraPosition, vP) - tangent.w);
  #endif
  #ifdef CLOTH
  // (Its shadows are drawn once, for where it hangs at rest: vP stays there.)
  p.xyz += finalWorld[2].xyz * (sway.x * uv.y * (0.35 + 0.65 * uv.x) + sway.y * uv.x);
  #endif
  gl_Position = viewProjection * p;
}`;

Effect.ShadersStore.thingFragmentShader = `
#include<lunarLight>
#include<lunarShadow>
#ifdef ROCK
#include<lunarVisitor>
#endif
varying vec3 vP;
varying vec3 vN;
varying vec3 vO;
varying vec3 vM;
varying vec4 vC;
varying vec2 vUv;
varying float vS;
#ifdef ROCK
uniform sampler2D rock;
vec3 rough(vec3 p, vec3 w, out float tone) {
  // (Softer than most: low Sun makes the most of every bump.)
  vec3 x_ = dFdx(p) * 1.35, y_ = dFdy(p) * 1.35;
  vec4 a = tiled(rock, p.zy, x_.zy, y_.zy), b = tiled(rock, p.xz, x_.xz, y_.xz), c = tiled(rock, p.xy, x_.xy, y_.xy);
  tone = a.b * w.x + b.b * w.y + c.b * w.z;
  vec2 x = a.rg - 0.5, y = b.rg - 0.5, z = c.rg - 0.5;
  return vec3(0.0, x.y, x.x) * w.x + vec3(y.x, 0.0, y.y) * w.y + vec3(z.x, z.y, 0.0) * w.z;
}
#endif
#if defined(CLOTH) || defined(DASH)
uniform sampler2D cloth;
#endif
#ifdef PARTS
uniform mat4 world;
#endif
#ifndef ROCK
#ifndef CLOTH
#ifndef DASH
uniform sampler2D foil;
uniform highp sampler2DArray skins;
varying vec3 vT;
// Crumpled foil's slopes (foil.py) at a place on a face, and how much they vary within a pixel.
vec3 crumple(vec2 p, vec2 dx, vec2 dy, float size) {
  vec3 t = tiled(foil, p / size, dx / size, dy / size).rgb;
  vec2 s = (t.rg * 2.0 - 1.0) * 1.28;
  return vec3(s, max(0.0, t.b * 3.2768 - dot(s, s)));
}
vec3 foiled(vec3 n, out float rough) {
  // (The Rover's goes with it.)
  #ifdef PARTS
  vec3 vP = vO, a = abs(vM);
  #else
  vec3 a = abs(n);
  #endif
  vec3 dx = dFdx(vP), dy = dFdy(vP), q, across, up;
  if (a.y > 0.7) {
    q = crumple(vP.xz, dx.xz, dy.xz, 0.83);
    vec3 f = crumple(vP.zx + 0.37, dx.zx, dy.zx, 0.29) * vec3(0.6, 0.6, 0.36);
    q += vec3(f.yx, f.z);
    across = vec3(1.0, 0.0, 0.0); up = vec3(0.0, 0.0, 1.0);
  } else {
    // Along the face and up it.
    bool ew = a.z > a.x;
    vec2 p = ew ? vP.xy : vP.zy, x = ew ? dx.xy : dx.zy, y = ew ? dy.xy : dy.zy;
    q = crumple(p, x, y, 0.83) + crumple(p.yx + 0.37, x.yx, y.yx, 0.29).yxz * vec3(0.6, 0.6, 0.36);
    across = ew ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0); up = vec3(0.0, 1.0, 0.0);
  }
  #ifdef PARTS
  across = mat3(world) * across; up = mat3(world) * up;
  #endif
  rough = q.z;
  return normalize(n - across * q.x - up * q.y);
}
// A highlight, as wide as the surface is rough (r2: the roughness to the fourth, GGX's alpha squared).
float shine(vec3 n, vec3 v, float r2) {
  vec3 h = normalize(v + sunDir);
  float c = max(dot(n, h), 0.0), k = c * c * (r2 - 1.0) + 1.0;
  float l = max(dot(n, sunDir), 0.0);
  return r2 / (k * k) * 0.25 * l / (max(l, max(dot(n, v), 0.0)) + 0.08);
}
// How much a normal turns within a pixel: that much rougher, so edges and curves gleam steadily.
float spread(vec3 n) {
  vec3 x = dFdx(n), y = dFdy(n);
  return min(0.5 * (dot(x, x) + dot(y, y)), 0.16);
}
#endif
#endif
#endif
// What a mirror would show: black sky, and the sunlit ground.
vec3 around(vec3 r, float blur) {
  float down = smoothstep(0.16 + blur, -0.30 - blur, r.y);
  float back = 0.5 - 0.5 * dot(normalize(r.xz + 1e-4), normalize(sunDir.xz));
  return SOIL * down * (0.022 + 0.075 * back * back);
}
void main() {
  vec3 v = normalize(cameraPosition - vP);
  vec3 n = normalize(vN);
  #ifdef CLOTH
  if (dot(n, v) < 0.0) n = -n;
  vec3 col = tiled(cloth, vUv).rgb;
  col *= col;
  float ao = 1.0, kind = 0.1;
  #elif defined(DASH)
  vec3 col = tiled(cloth, vUv).rgb;
  col *= col;
  vec3 print_ = col;
  float ao = 0.8, kind = 0.1;
  #else
  vec3 col = vC.rgb;
  float ao = vUv.x, kind = vC.a;
  #ifdef SKIN
  {
    vec2 dx = dFdx(vT.xy) * SPREAD, dy = dFdy(vT.xy) * SPREAD;
    if (vT.z > 0.5) { vec3 s = textureGrad(skins, vec3(vT.xy, vT.z), dx, dy).rgb; col *= s * s; }
  }
  #ifdef VEIL
  if (dot(n, v) < 0.0) n = -n;
  #endif
  #endif
  #endif
  vec3 flat_ = n;
  #ifdef ROCK
  {
    vec3 w = pow(abs(normalize(vM)), vec3(4.0));
    w /= w.x + w.y + w.z;
    float ta, tb;
    // Where dust lies (kind), it's smooth.
    vec3 g = rough(vO / 0.71, w, ta) * 0.9 + rough(vO / 3.1, w, tb) * 1.6;
    n = normalize(n - g * ROCK * mix(0.1, 1.0, smoothstep(0.31, 0.9, vC.a)));
    col *= vec3(1.03, 1.0, 0.96) * (0.5 + 1.0 * ta) * (0.6 + 0.8 * tb);
  }
  #endif
  float ndl = dot(n, sunDir);
  float lit = ndl > 0.0 || dot(flat_, sunDir) > 0.0 ? sunlit(vP + flat_ * (0.012 + 0.022 * (1.0 - max(dot(flat_, sunDir), 0.0))), 0.00012) * smoothstep(0.0, 0.10, dot(flat_, sunDir)) : 0.0;
  #ifdef ROCK
  if (lit > 0.0) lit *= visitor(vP);
  #endif
  // Light off the ground: most of it from down-sun, where the ground is brightest.
  vec2 sh = normalize(sunDir.xz);
  float back = 0.5 - 0.5 * dot(n.xz, sh);
  vec3 bounce = SOIL * (0.55 - 0.45 * n.y) * (0.014 + 0.060 * back) * ao;
  vec3 c;
  #ifdef ROCK
    float g_ = acos(clamp(dot(v, sunDir), -1.0, 1.0));
    c = col * (max(ndl, 0.0) * lit * (0.62 + 0.55 * exp(-g_ * 1.1)) + bounce * 0.8);
  #else
  #if !defined(CLOTH) && !defined(DASH)
  if (kind > 0.95) {
    float f = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    c = col * 0.05 * (max(ndl, 0.0) * lit + bounce) + around(reflect(-v, n), 0.0) * f * ao;
  }
  else if (kind > 0.4) {
    bool foil_ = kind > 0.7;
    vec3 m;
    float r2 = spread(n);
    if (foil_) {
      float var;
      m = foiled(n, var);
      r2 = min(r2 + 0.045 + 0.8 * var, 0.6);
    } else {
      // Thin sheet metal is never quite flat.
      m = normalize(n + 0.05 * sin(vO.yzx * 5.3 + 1.7 * sin(vO.zxy * 3.1)));
      r2 = min(r2 + 0.10, 0.6);
    }
    vec3 r = reflect(-v, m);
    float s = shine(m, v, r2), d = max(dot(m, sunDir), 0.0);
    if (foil_) {
      // Film over bright metal: hardly any light of its own, all glints and reflections, the deeper for being seen in its own folds.
      vec3 deepen = col * (0.45 + 0.55 * col / max(col.r, 0.01));
      c = col * s * lit * 1.1 + deepen * (0.20 * d * lit + (around(r, 0.7 + r2) * 1.1 + bounce * 0.75) * ao);
    } else {
      c = col * ((s * 0.5 + 0.45 * d) * lit + (around(r, 0.5 * r2) * 0.9 + bounce * 0.5) * ao);
    }
  } else
  #endif
  {
    #ifdef CLOTH
    float thru = max(-ndl, 0.0);
    c = col * max(ndl, 0.0) * lit + col * col * thru * 0.30 + col * bounce * 1.2;
    #else
    #ifdef VEIL
    // Wire netting: lit from either side.
    c = col * (0.6 * abs(ndl) * lit + bounce * 1.5);
    gl_FragColor = vec4(show(c * GAIN), 0.66);
    return;
    #endif
    // Cloth is creased.
    #ifndef DASH
    if (kind > 0.25) { float q; n = normalize(mix(n, foiled(n, q), 0.22)); ndl = dot(n, sunDir); }
    #endif
    c = col * (max(ndl, 0.0) * lit + bounce);
    #endif
  }
  #ifdef DASH
  // Its markings were painted to glow.
  c += print_ * 0.026;
  #endif
  #endif
  gl_FragColor = vec4(show(c * GAIN), 1.0);
}`;

Effect.ShadersStore.castVertexShader = `
precision highp float;
attribute vec3 position;
#ifdef PARTS
attribute float part;
uniform mat4 parts[PARTS];
#endif
#include<instancesDeclaration>
uniform mat4 viewProjection;
void main() {
  #include<instancesVertex>
  vec4 p = vec4(position, 1.0);
  #ifdef PARTS
  p = parts[int(part + 0.5)] * p;
  #endif
  gl_Position = viewProjection * (finalWorld * p);
}`;
Effect.ShadersStore.castFragmentShader = `
void main() { gl_FragColor = vec4(1.0); }`;

const models = new Map();
/** A model's shape (kit.py's format). */
export function model(name) {
  if (!models.has(name)) models.set(name, fetch(`${BASE}models/${name}.bin`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); }).then(read));
  return models.get(name);
}
function read(buffer) {
  const view = new DataView(buffer), len = view.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)));
  const n = head.v, at = 4 + len;
  const each = head.each ?? 14;
  const tangents = new Float32Array(n * 4);
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), colors = new Float32Array(n * 4), uvs = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = at + i * each;
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = head.lo[k] + (view.getUint16(o + k * 2, true) / 65535) * head.size[k];
      normals[i * 3 + k] = view.getInt8(o + 6 + k) / 127;
      colors[i * 4 + k] = (view.getUint8(o + 10 + k) / 255) ** 2;
    }
    uvs[i * 2] = view.getUint8(o + 9) / 255;
    colors[i * 4 + 3] = view.getUint8(o + 13) / 255;
    if (each > 14) {
      tangents[i * 4] = view.getInt16(o + 14, true) / 512;
      tangents[i * 4 + 1] = view.getInt16(o + 16, true) / 512;
      tangents[i * 4 + 2] = view.getUint8(o + 18);
      tangents[i * 4 + 3] = view.getUint8(o + 19) / 4000;
    }
  }
  let o = at + n * each;
  o += (4 - (o % 4)) % 4;
  const indices = head.big ? new Uint32Array(buffer, o, head.i) : new Uint16Array(buffer, o, head.i);
  const data = new VertexData();
  Object.assign(data, { positions, normals, colors, uvs, indices, tangents });
  // The Rover's sizes, and how many corners each of its parts has.
  if (head.rover) data.rover = { ...head.rover, counts: head.parts };
  return data;
}

/** What things wear (skins.py): pictures one above another. */
async function loadSkins(scene) {
  const W = 512, r = await fetch(`${BASE}skins.webp`);
  if (!r.ok) throw new Error(`skins: ${r.status}`);
  const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
  const n = image.height / W, canvas = Object.assign(document.createElement('canvas'), { width: W, height: image.height });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  image.close();
  const t = new RawTexture2DArray(new Uint8Array(g.getImageData(0, 0, W, n * W).data.buffer), W, W, n, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 8;
  return t;
}

/** Stars and stripes, 1.52 m by 0.91 m: drawn, and rippled as Apollo 17's hung on its crossbar. */
function flagTexture(scene) {
  const w = 1024, h = 620, t = new DynamicTexture('flag', { width: w, height: h }, scene, true);
  const g = t.getContext();
  const red = '#a3222f', white = '#e9e6df', blue = '#22345f';
  for (let i = 0; i < 13; i++) {
    g.fillStyle = i % 2 ? white : red;
    g.fillRect(0, (i * h) / 13, w, h / 13 + 1);
  }
  const cw = w * 0.4, ch = (h * 7) / 13;
  g.fillStyle = blue;
  g.fillRect(0, 0, cw, ch);
  g.fillStyle = white;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < (r % 2 ? 5 : 6); c++) {
      const x = ((c * 2 + 1 + (r % 2)) * cw) / 12, y = ((r + 1) * ch) / 10;
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5 - Math.PI / 2, q = k % 2 ? 7.2 : 18.5;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.fill();
    }
  }
  t.update(false);
  t.anisotropicFilteringLevel = 8;
  return t;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function flagCloth() {
  // As it hangs in AS17-134-20384 and 20466: gathered on its rod, falling in deep folds that lean away from the pole, its free corner
  // swung out and low, and creased all over from being packed.
  const nx = 110, ny = 64, W = 1.52, H = 0.91;
  const positions = [], uvs = [], indices = [], normals = [];
  const tri = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 4 - 1, bend = (x) => Math.sin(x) + 0.28 * Math.sin(2 * x + 0.9);
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny;
      const hang = Math.sqrt(v), hoist = smooth(0, 0.16, u), hem = Math.exp(-v * 9);
      const fold = 6.2832 * (2.7 * u - 0.55 * v * (0.4 + u) + 0.12) + 0.7 * Math.sin(u * 5);
      let z = (0.012 + 0.066 * hang * (0.55 + 0.45 * Math.sin(u * 4.4 + 0.6))) * bend(fold) * (0.25 + 0.75 * hoist);
      z += 0.026 * Math.sin(6.2832 * (1.9 * u + 1.5 * v) + 1.0) * v * hoist;
      z += 0.011 * hem * Math.sin(6.2832 * 17 * u + 2 * Math.sin(u * 23));
      z += 0.0050 * tri(u * 6.0 + v * 2.6 + 0.3 * Math.sin(v * 7)) + 0.0045 * tri(u * 3.1 - v * 4.7 + 0.2 * Math.sin(u * 9)) + 0.0024 * tri(u * 13 + v * 8.3) + 0.0022 * tri(v * 13 - u * 7.7);
      z += 0.11 * u * u * v;
      const x = 0.015 + u * W * (1 - 0.075 * v * hoist) + 0.012 * v * Math.cos(fold);
      const y = 2.14 - v * H * (1 - 0.02 * (1 - u)) - 0.045 * u * v * v - 0.022 * v * hoist * Math.cos(fold + 0.6) + 0.004 * hem * Math.sin(6.2832 * 17 * u);
      positions.push(x, y, z);
      uvs.push(u, v);
      if (i < nx && j < ny) {
        const q = j * (nx + 1) + i;
        indices.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2);
      }
    }
  }
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  Object.assign(data, { positions, uvs, indices, normals, colors: new Array(((nx + 1) * (ny + 1)) * 4).fill(1) });
  return data;
}

/** Everything standing at one stop. `ground`: loadGround's. */
export async function loadThings(scene, ground, { objects, shadow: extent, from = [0, 0] }) {
  const { site, height, stands, name } = ground;
  const materials = [], meshes = [], casters = [], solids = [], parts = [], balls = [];
  const rockTex = new Texture(`${BASE}rock.webp`, scene, { invertY: false });
  rockTex.anisotropicFilteringLevel = 8;
  function material(kind, defines, samplers = {}) {
    const m = new ShaderMaterial(`${name}-${kind}`, scene, { vertex: 'thing', fragment: 'thing' }, {
      attributes: ['position', 'normal', 'color', 'uv', 'part', ...(defines.includes('SKIN') ? ['tangent'] : [])],
      needAlphaBlending: defines.includes('VEIL'),
      uniforms: ['viewProjection', 'world', 'sunDir', 'exposure', 'cameraPosition', 'shadowMatrix', 'shadowSize', 'shadowOn', 'limbA', 'limbB', 'visitorOn', 'stray', 'sway', 'parts', 'roverMatrix', 'roverOn'],
      samplers: ['shadowMap', 'roverMap', ...Object.keys(samplers)],
      defines: defines.map((d) => `#define ${d}`),
    });
    for (const [k, t] of Object.entries(samplers)) m.setTexture(k, t);
    m.backFaceCulling = kind !== 'cloth' && kind !== 'veil';
    materials.push(m);
    return m;
  }
  const foilTex = new Texture(`${BASE}foil.webp`, scene, { invertY: false });
  foilTex.anisotropicFilteringLevel = 8;
  const skins = await loadSkins(scene);
  const made = material('made', ['GAIN 0.62', 'SKIN'], { foil: foilTex, skins });
  const rock = material('rock', ['ROCK 1.6', 'GAIN 1.12', 'VISITOR_NEAR 0.2'], { rock: rockTex });
  const pebble = material('pebble', ['ROCK 1.5', 'GAIN 1.2', 'VISITOR_NEAR 0.2', 'PEBBLE'], { rock: rockTex });
  let clothMat = null, clothTex = null, flag = null, lrv = null;

  function put(data, id, mat, { x = 0, z = 0, y = null, yaw = 0, pitch = 0, roll = 0, scale = 1, cast = true, turn = null }) {
    const m = new Mesh(`${name}-${id}`, scene);
    if (mat === made && !data.tangents) data.tangents = new Float32Array((data.positions.length / 3) * 4);
    data.applyToMesh(m, false);
    m.material = mat;
    m.isPickable = false;
    m.position.set(x, y ?? height(x, z), z);
    m.rotationQuaternion = turn ?? Quaternion.RotationYawPitchRoll(yaw * DEG, pitch * DEG, roll * DEG);
    m.scaling.setAll(scale);
    m.computeWorldMatrix(true);
    m.freezeWorldMatrix();
    meshes.push(m);
    if (cast) casters.push(m);
    // What rocks can hit, if one could be thrown that far.
    if (cast && Math.hypot(x, z) < 130) parts.push({ positions: data.positions, indices: data.indices, world: m.getWorldMatrix().m, stone: mat === rock, cloth: mat === clothMat });
    return m;
  }
  await Promise.all(objects.map(async (o) => {
    if (o.kind === 'flag') {
      const pole = await model('pole');
      put(pole, 'pole', made, o);
      clothTex = flagTexture(scene);
      clothMat = material('cloth', ['CLOTH', 'GAIN 0.72'], { cloth: clothTex });
      const c = put(flagCloth(), 'cloth', clothMat, o);
      c.material.backFaceCulling = false;
      // Touched, it swings like a pendulum: slowly, at the Moon's pull, and for a long time, with no air to stop it.
      const hem = createSwing(1.63, 0.025, 0.3), rod = createSwing(8, 0.02, 0.05), n = [Math.sin(o.yaw * DEG), Math.cos(o.yaw * DEG)];
      const set = () => clothMat.setVector2('sway', { x: hem.x, y: rod.x });
      set();
      flag = {
        /** Something going at vx, vz (m/s) brushes it; `k`: how hard. */
        push(vx, vz, k) { const v = (vx * n[0] + vz * n[1]) * k; hem.push(v); rod.push(v * 0.35); },
        step(dt) { hem.step(dt); rod.step(dt); set(); },
        get sway() { return [hem.x, rod.x]; },
      };
      return;
    }
    if (o.kind === 'cables') {
      const lines = await fetch(`${BASE}models/cables.json`).then((r) => r.json());
      const data = new VertexData(), P = [], Nn = [], I = [], C = [], U = [];
      for (const line of lines) {
        const pts = [];
        for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < 4; k++) pts.push([line[i][0] + ((line[i + 1][0] - line[i][0]) * k) / 4, line[i][1] + ((line[i + 1][1] - line[i][1]) * k) / 4]);
        pts.forEach(([x, z], i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const ox = ((b[1] - a[1]) / l) * 0.032, oz = (-(b[0] - a[0]) / l) * 0.032;
          for (const s of [-1, 1]) {
            P.push(x + ox * s, height(x + ox * s, z + oz * s) + 0.035, z + oz * s);
            Nn.push(0, 1, 0);
            C.push(0.40, 0.33, 0.21, 0.15);
            U.push(1, 0);
          }
          if (i) { const n = P.length / 3; I.push(n - 4, n - 2, n - 3, n - 3, n - 2, n - 1); }
        });
      }
      Object.assign(data, { positions: P, normals: Nn, colors: C, uvs: U, indices: I });
      put(data, 'cables', made, { y: 0, cast: false });
      return;
    }
    const data = await model(o.model);
    if (o.model === 'rover') {
      lrv = createLrv(scene, name, { data, dish: await model('dish'), veil: await model('veil'), geo: data.rover, ground, o, to: from, sun: site.sun, earth: site.earth, material, foil: foilTex, skins });
      meshes.push(...lrv.meshes);
      solids.push(lrv.solid);
      return;
    }
    const stand = stands.get(o);
    let turn = null;
    const y = stand?.y ?? height(o.x, o.z);
    // Square to the slope its four pads stand on.
    if (stand) turn = Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, stand.up, new Quaternion()).multiply(Quaternion.RotationYawPitchRoll(o.yaw * DEG, 0, 0));
    put(data, o.model, o.rock ? rock : made, { ...o, turn, y: y + (o.lift ?? 0) });
    // Kept out of whole, until its own faces can be walked up to (`core`: what's certainly inside it).
    if (o.round) solids.push([o.x, o.z, o.round, o.core ?? (o.rock ? o.round * 0.5 : o.round * 0.6)]);
    // Its feet, where they stand out past the rest.
    for (const [px, pz] of stand?.pads ?? []) solids.push([px, pz, 0.5, 0.15]);
  }));

  // ---- the stones strewn about: their shadows are baked into the ground
  const loose = [];
  {
    const sizes = { a: [], b: [], c: [] };
    const near = (e, n, d) => { const r = Math.hypot(e, n); return d / Math.max(2, r - 14); };
    const rng = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
    site.stones.forEach(([e, n, d], i) => {
      const look = near(e, n, d);
      const ball = d > 0.1 ? balls.push([e, height(e, n) + d * 0.12, n, d * 0.43]) - 1 : -1;
      if (look < 0.0075 && d < 0.2) return;
      const lod = look > 0.2 && d > 0.3 ? 'a' : look > 0.04 ? 'b' : 'c';
      (sizes[lod][i % 6] ??= []).push([e, n, d, i, ball]);
      if (d > 0.75) solids.push([e, n, d * 0.5, d * 0.3]);
    });
    await Promise.all(Object.entries(sizes).flatMap(([lod, kinds]) => kinds.map(async (list, k) => {
      if (!list?.length) return;
      const data = await model(`stone${k}${lod}`);
      const m = new Mesh(`${name}-stones-${k}${lod}`, scene);
      data.applyToMesh(m, false);
      m.material = pebble;
      m.isPickable = false;
      const mats = new Float32Array(list.length * 16);
      list.forEach(([e, n, d, i, ball], q) => {
        const turn = Quaternion.RotationYawPitchRoll(rng(i, 1) * 6.28, (rng(i, 2) - 0.5) * 0.7, (rng(i, 3) - 0.5) * 0.7);
        const s = d * 1.12;
        const scale = new Vector3(s * (0.9 + 0.3 * rng(i, 4)), s * (0.62 + 0.3 * rng(i, 5)), s), at = new Vector3(e, height(e, n) + d * 0.12, n);
        Matrix.Compose(scale, turn, at).copyToArray(mats, q * 16);
        if (d < 0.19) loose.push({ data, at, scale, turn, r: d * 0.43, ball, hide() { mats.fill(0, q * 16, q * 16 + 15); m.thinInstanceSetBuffer('matrix', mats, 16, true); } });
      });
      m.thinInstanceSetBuffer('matrix', mats, 16, true);
      m.alwaysSelectAsActiveMesh = true;
      m.freezeWorldMatrix();
      meshes.push(m);
    })));
  }

  // ---- shadows: the Sun stands still, so they are drawn once
  const sun = new Vector3(...site.sun);
  const { x, z, half, size = [4096, 2048] } = extent;
  const cam = new FreeCamera(`${name}-sun`, new Vector3(x, height(x, z) + 1, z).add(sun.scale(60)), scene, false);
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.setTarget(new Vector3(x, height(x, z) + 1, z));
  cam.orthoLeft = -half;
  cam.orthoRight = half;
  cam.orthoTop = (half * size[1]) / size[0];
  cam.orthoBottom = (-half * size[1]) / size[0];
  cam.minZ = 1;
  cam.maxZ = 130;
  cam.inputs.clear();
  const map = new RenderTargetTexture(`${name}-shadow`, { width: size[0], height: size[1] }, scene, { generateMipMaps: false, samplingMode: Texture.NEAREST_SAMPLINGMODE, type: Constants.TEXTURETYPE_UNSIGNED_BYTE, generateStencilBuffer: false });
  // Kept as depths, which the graphics card compares and smooths for itself.
  map.createDepthStencilTexture(Constants.LEQUAL, true, false, 1, Constants.TEXTUREFORMAT_DEPTH32_FLOAT);
  map.activeCamera = cam;
  map.clearColor = new Color4(1, 1, 1, 1);
  map.renderList = casters;
  map.noPrePassRenderer = true;
  const cast = new ShaderMaterial(`${name}-cast`, scene, { vertex: 'cast', fragment: 'cast' }, { attributes: ['position'], uniforms: ['viewProjection', 'world'] });
  cast.backFaceCulling = false;
  map.setMaterialForRendering(casters, cast);
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  // Drawn the first time you are here, once the shader is ready: a place loaded ahead of you is hidden, and so throws none.
  let drawn = false;
  const draw = scene.onBeforeRenderObservable.add(() => {
    if (drawn || !casters[0].isEnabled() || !casters.every((m) => cast.isReady(m))) return;
    drawn = true;
    map.resetRefreshCounter();
    scene.customRenderTargets.push(map);
  });
  const matrix = cam.getViewMatrix(true).multiply(cam.getProjectionMatrix(true));
  /** Gives a material this place's shadows. */
  function shade(m) {
    m.onBindObservable.add(() => m.getEffect()?.setDepthStencilTexture('shadowMap', map));
    m.setMatrix('shadowMatrix', matrix);
    m.setVector2('shadowSize', { x: size[0], y: size[1] });
    m.setFloat('shadowOn', 1);
    m.onBindObservable.add(() => m.getEffect()?.setDepthStencilTexture('roverMap', lrv.map));
    m.setMatrix('roverMatrix', lrv.matrix);
    m.setFloat('roverOn', 1);
  }
  for (const m of [...materials, ...ground.materials]) if (!m.name.includes('-far')) shade(m);

  const rest = createHard(parts, balls);
  // What's hit: whatever stands here, and the Rover wherever it's got to.
  const hit = {};
  const hard = {
    get ready() { return rest.ready && lrv.hard.ready; },
    more(n) { if (!lrv.hard.ready) lrv.hard.more(n); else rest.more(n); },
    lift: (i) => rest.lift(i),
    touch(x, y, z, r, firm) {
      const a = rest.touch(x, y, z, r, firm), b = lrv.hard.touch(x, y, z, r, firm);
      return Object.assign(hit, a && b ? (a.depth > b.depth ? a : b) : a ?? b) && (a || b) ? hit : null;
    },
  };
  lrv.ready(solids, height);

  // ---- what's too fine to draw as it is from a way off
  const eyes = { exposure: 2.2 }, exposure = () => eyes.exposure;
  const afar = [createAfar(scene, `${name}-rover`, { meshes: lrv.meshes, centre: (ref) => ref.set(lrv.s.x, lrv.s.y + 1.2, lrv.s.z), half: 2.3, pull: 1.9, near: 9, far: 12, exposure })];
  const lm = meshes.find((m) => m.name === `${name}-lm`);
  if (lm) afar.push(createAfar(scene, `${name}-lm`, { meshes: [lm], centre: (ref) => ref.copyFrom(lm.getBoundingInfo().boundingSphere.centerWorld), half: 6.9, pull: 5.5, near: 28, far: 36, exposure }));
  const cloth = meshes.find((m) => m.name === `${name}-cloth`);
  if (cloth) {
    const middle = new Vector3(0.76, 1.1, 0).applyRotationQuaternion(cloth.rotationQuaternion).addInPlace(cloth.position);
    afar.push(createAfar(scene, `${name}-flag`, { meshes: [cloth, meshes.find((m) => m.name === `${name}-pole`)], centre: (ref) => ref.copyFrom(middle), half: 1.3, pull: 0.7, near: 6, far: 8, exposure, stirred: () => { const [a, b] = flag.sway; return a * 31 + b * 17; } }));
  }
  for (const a of afar) meshes.push(a.quad);
  return {
    meshes, materials, solids, lrv, afar, eyes, rock, pebble, map, cam, shade, hard, loose,
    get flag() { return flag; },
    /** The stone lying within `reach` of a place that's small enough to pick up; it's taken from where it lay. */
    lift(x, y, z, reach) {
      let best = -1, near = reach;
      loose.forEach((s, i) => { const d = Math.hypot(s.at.x - x, s.at.y - y, s.at.z - z) - s.r; if (d < near) { near = d; best = i; } });
      if (best < 0) return null;
      const [stone] = loose.splice(best, 1);
      stone.hide();
      if (stone.ball >= 0) hard.lift(stone.ball);
      return stone;
    },
    add(mesh) { meshes.push(mesh); },
    setEnabled(on) { for (const m of meshes) m.setEnabled(on); },
    dispose() {
      scene.onBeforeRenderObservable.remove(draw);
      const i = scene.customRenderTargets.indexOf(map);
      if (i >= 0) scene.customRenderTargets.splice(i, 1);
      for (const m of meshes) m.dispose();
      for (const m of [...materials, cast]) m.dispose();
      for (const a of afar) a.dispose();
      lrv.dispose();
      for (const t of [map, rockTex, foilTex, skins, clothTex]) t?.dispose();
      cam.dispose();
    },
  };
}

// Real bodies for the people of 1519: MakeHuman bodies (CC0) dressed from the codices and moved by motion capture
// (assets-src/teno/prepare_people.py). Each kind is one mesh at four levels of detail, drawn as thin instances; every
// instance walks, stands or paddles on its own from a texture of skinning matrices (one per body), so thousands of
// people cost a few draw calls and no bones on the CPU.
import { Constants, Effect, Mesh, RawTexture, Texture, VertexBuffer, VertexData } from '@babylonjs/core';
import { light, shaderMaterial } from './shade.js';
import { fetchBuffer, fetchImage } from './net.js';

const BASE = import.meta.env.BASE_URL;
/** Where each level of detail stops (m from the eye). */
export const LOD_AT = [4, 11, 28, 75, Infinity];
const CULL = 1600;
/**
 * Where the eye looks, flat on the ground: people more than `cos` off it (and more than 3 m away) are not drawn. The
 * margin is wide enough for the head to turn `TURN` before the crowds are laid again (`dirty`).
 */
export const view = { fx: 0, fz: 1, cos: -2, dirty: false, at: null };
const TURN = 0.3;
export function setView(fx, fz) {
  const h = Math.hypot(fx, fz);
  // Looking almost straight up or down: draw everyone.
  if (h < 0.35) { if (view.cos > -2) { view.cos = -2; view.dirty = true; } return; }
  fx /= h; fz /= h;
  if (view.cos < -1 || !view.at || view.at[0] * fx + view.at[1] * fz < Math.cos(TURN)) { view.at = [fx, fz]; view.fx = fx; view.fz = fz; view.dirty = true; }
  // The Quest's field is about 110 degrees across both eyes; half of it, the turn allowed, and a margin.
  view.cos = Math.cos((55 + TURN * 57.3 + 10) * Math.PI / 180);
}

Effect.ShadersStore.tenoBodyVertexShader = `
precision highp float;
precision highp sampler2D;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 flag;
attribute vec4 joints;
attribute vec4 weights;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
attribute vec4 tint;
attribute vec4 anim;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;
uniform sampler2D vat;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying vec4 vFlag;
varying vec4 vTint;
varying float vSeed;
mat4 bone(float j, float f) {
  int x = int(j) * 3, y = int(f);
  vec4 a = texelFetch(vat, ivec2(x, y), 0), b = texelFetch(vat, ivec2(x + 1, y), 0), c = texelFetch(vat, ivec2(x + 2, y), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
mat4 skin(float f) {
  mat4 m = bone(joints.x, f) * weights.x;
  if (weights.y > 0.0) m += bone(joints.y, f) * weights.y;
  if (weights.z > 0.0) m += bone(joints.z, f) * weights.z;
  if (weights.w > 0.0) m += bone(joints.w, f) * weights.w;
  return m;
}
void main() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#else
  mat4 w = world;
#endif
  // anim: first frame of the clip, its length in frames, this one's offset into it, frames per second.
  float fr = mod(anim.z + time * anim.w, anim.y);
  float f0 = floor(fr);
#ifdef LERP
  mat4 m = skin(anim.x + f0) * (1.0 - (fr - f0)) + skin(anim.x + mod(f0 + 1.0, anim.y)) * (fr - f0);
#else
  mat4 m = skin(anim.x + f0);
#endif
  vec4 p = w * (m * vec4(position, 1.0));
  vPos = p.xyz;
  vNormal = normalize(mat3(w) * (mat3(m) * normal));
  vUv = uv;
  vFlag = flag;
  vTint = tint;
  vSeed = fract(anim.z / anim.y * 13.7 + tint.r * 3.1);
  gl_Position = viewProjection * p;
  #include<tenoDepth>
}`;

Effect.ShadersStore.tenoBodyFragmentShader = `
precision highp float;
#include<tenoLight>
uniform sampler2D atlas;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying vec4 vFlag;
varying vec4 vTint;
varying float vSeed;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
// Hand-woven cloth, m in metres along it and up from its hem. No thread is drawn finer than the pixels can hold.
vec3 woven(vec2 m, float kind, vec3 dye) {
  vec2 px = fwidth(m); float w = max(max(px.x, px.y), 1e-6);
  vec2 q = m + vSeed * 17.0;
  float maguey = step(0.9, kind), quilt = step(0.5, kind) * step(kind, 0.7), broad = step(0.72, kind) * step(kind, 0.77), skirt = step(kind, 0.5), fine = 1.0 - smoothstep(0.002, 0.007, w);
  // Yarn spun by hand: thicker and thinner along its run, both ways.
  float slub = (soft(q * vec2(14.0, 420.0)) + soft(q * vec2(420.0, 14.0)) - 1.0) * fine;
  float worn = soft(q * 2.3) * 0.6 + soft(q * 7.0) * 0.4;
  vec3 c = mix(vec3(0.66, 0.62, 0.53), vec3(0.50, 0.43, 0.31), maguey) * dye;
  c = mix(c, vec3(0.62) * dye, broad);
  c *= 0.84 + 0.3 * worn + slub * mix(0.16, 0.34, maguey) * (1.0 - 0.7 * broad);
  // Dust and mud, up from the hem.
  c = mix(c, vec3(0.16, 0.125, 0.09), (1.0 - quilt) * 0.55 * (1.0 - smoothstep(0.0, 0.16 + 0.14 * worn, m.y)) * (0.4 + 0.6 * worn));
  // A dyed border (cochineal, indigo or brown), on some; bands across a skirt.
  float pick = fract(vSeed * 7.13);
  vec3 dyed = pick < 0.35 ? vec3(0.24, 0.035, 0.03) : pick < 0.6 ? vec3(0.04, 0.075, 0.15) : vec3(0.13, 0.07, 0.035);
  float e = max(w, 0.0015), y = m.y;
  float band = smoothstep(0.022, 0.022 + e, y) - smoothstep(0.05, 0.05 + e, y) + smoothstep(0.06, 0.06 + e, y) - smoothstep(0.068, 0.068 + e, y);
  float yy = mod(y, 0.17); band += skirt * (smoothstep(0.11, 0.11 + e, yy) - smoothstep(0.128, 0.128 + e, yy)) * (1.0 - smoothstep(0.02, 0.06, w));
  c = mix(c, dyed * (0.8 + 0.4 * worn), clamp(band, 0.0, 1.0) * (1.0 - maguey) * (1.0 - quilt) * (1.0 - broad) * step(0.3, fract(vSeed * 3.7)) * 0.85);
  // Quilting: rows of stitches 4 cm apart, sunk in the padding.
  vec2 d = abs(fract(vec2(m.x + m.y, m.x - m.y) / 0.056) - 0.5) * 0.056;
  float seam = 1.0 - smoothstep(0.0, 0.009 + w, 0.028 - max(d.x, d.y));
  c *= 1.0 - quilt * 0.5 * seam * (1.0 - smoothstep(0.008, 0.02, w));
  return c;
}
void main() {
  float cloth = step(0.3, vFlag.b);
  vec4 t = texture2D(atlas, vUv);
  vec3 a;
  float skin = 0.0, hair = 0.0;
  if (cloth > 0.5) a = woven(vUv * 4.0, vFlag.b, vFlag.r > 0.5 ? vTint.rgb * 1.08 : vec3(1.0));
  else {
    if (t.a < 0.5) discard;
    a = pow(t.rgb, vec3(2.2));
#ifdef HORSE
    // Díaz names every horse by its coat (ch. 23): bays, chestnuts, dark ones and greys. White socks and blazes stay.
    float red = clamp((a.r - a.b) / max(a.r, 0.01) * 2.0 - 0.35, 0.0, 1.0), l = dot(a, vec3(0.4, 0.4, 0.2)), k = fract(vSeed * 5.3);
    vec3 coat = k < 0.42 ? vec3(0.150, 0.072, 0.034) : k < 0.72 ? vec3(0.235, 0.108, 0.045) : k < 0.88 ? vec3(0.048, 0.034, 0.026) : vec3(0.36, 0.34, 0.31);
    a = mix(a, coat * clamp(pow(l / 0.035, 0.45), 0.35, 1.7), red);
#else
    if (vFlag.r > 0.5) a *= vTint.rgb * 1.08;
#endif
    skin = 1.0 - step(0.1, abs(vFlag.g - 0.502));
    hair = 1.0 - step(0.0015, abs(vFlag.g - 0.9961));
  }
  a *= mix(1.0, vTint.a, skin);
  float open = vFlag.a;
#ifdef HORSE
  open = 1.0;
#endif
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) { n = -n; open *= mix(1.0, 0.5, cloth); }
  // Skin and cloth let a little light round the edge of the shadow (wrap), as flesh and cotton do.
  float sunUp = smoothstep(-0.03, 0.06, sunDir.y);
  float wrap = mix(0.12, 0.25, max(skin, cloth)), d = max((dot(n, sunDir) + wrap) / (1.0 + wrap), 0.0);
  vec3 amb = mix(groundLight, skyLight, n.y * 0.5 + 0.5), v = normalize(eye - vPos), hv = normalize(v + sunDir);
  // In the folds and under the arms less of the sky gets in, and what does is warmed by the cloth or skin round it.
  vec3 shut = pow(vec3(max(open, 0.03)), mix(vec3(1.25), vec3(0.85, 1.05, 1.2), skin));
  float lit = d * smoothstep(0.05, 0.5, open);
  vec3 c = a * (sunColor * lit * sunUp + amb * 0.95 * shut);
  c += a * sunColor * sunUp * skin * pow(max(dot(-n, sunDir), 0.0), 2.0) * 0.08 * vec3(1.0, 0.45, 0.3);
  // The sheen of skin; of hair, along its strands; of a horse's coat.
  float gloss = skin * 0.045 * pow(max(dot(n, hv), 0.0), 22.0);
#ifdef HORSE
  gloss = 0.05 * pow(max(dot(n, hv), 0.0), 16.0);
#endif
  float rim = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  c += (sunColor * lit * sunUp * gloss * 4.0 + amb * shut * rim * 0.05 * skin);
  vec3 along = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + vec3(1e-4)); float th = dot(along, hv);
  c += hair * sunUp * sunColor * lit * pow(max(1.0 - th * th, 0.0), 40.0) * (0.02 + 1.2 * a.g) + hair * amb * shut * rim * 0.05;
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

function decode(buf) {
  const dv = new DataView(buf);
  const n = dv.getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let off = 4 + n;
  const take = (Type, count) => { const a = new Type(buf, off, count); off += a.byteLength; off += (4 - (off % 4)) % 4; return a; };
  const lods = meta.lods.map((l) => {
    const pos = take(Int16Array, l.vertices * 3), nrm = take(Int8Array, l.vertices * 4), uv = take(Uint16Array, l.vertices * 2);
    const flag = take(Uint8Array, l.vertices * 4), jo = take(Uint8Array, l.vertices * 4), wt = take(Uint8Array, l.vertices * 4);
    const idx = take(l.big ? Uint32Array : Uint16Array, l.indices);
    const P = new Float32Array(l.vertices * 3), N = new Float32Array(l.vertices * 3), U = new Float32Array(l.vertices * 2);
    const F = new Float32Array(l.vertices * 4), J = new Float32Array(l.vertices * 4), W = new Float32Array(l.vertices * 4);
    for (let i = 0; i < l.vertices; i++) {
      for (let k = 0; k < 3; k++) { P[i * 3 + k] = pos[i * 3 + k] / 4000; N[i * 3 + k] = nrm[i * 4 + k] / 127; }
      U[i * 2] = uv[i * 2] / 65535; U[i * 2 + 1] = uv[i * 2 + 1] / 65535;
      for (let k = 0; k < 4; k++) { F[i * 4 + k] = flag[i * 4 + k] / 255; J[i * 4 + k] = jo[i * 4 + k]; W[i * 4 + k] = wt[i * 4 + k] / 255; }
    }
    return { P, N, U, F, J, W, I: idx };
  });
  return lods;
}

/** Half floats from the .vat file into a texture: three texels (rows of a 3x4 matrix) per bone, one line per frame. */
function vatTexture(scene, buf, bones, frames) {
  const t = new RawTexture(new Uint16Array(buf), bones * 3, frames, Constants.TEXTUREFORMAT_RGBA, scene, false, false,
    Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

/** Loads every kind of person, counted on track. */
export async function loadBodies(scene, track) {
  const manifest = await (await fetch(`${BASE}people/people.json`)).json();
  const kinds = Object.keys(manifest.types);
  const bodies = Object.keys(manifest.bodies);
  const atlases = [...new Set(kinds.map((k) => manifest.types[k].atlas))];
  const [bins, vats, images] = await Promise.all([
    Promise.all(kinds.map((k) => fetchBuffer(`${BASE}people/${k}.bin.gz`, track))),
    Promise.all(bodies.map((b) => fetchBuffer(`${BASE}people/${b}.vat.gz`, track))),
    Promise.all(atlases.map((a) => fetchImage(`${BASE}people/${a}.webp`, track))),
  ]);
  const vat = Object.fromEntries(bodies.map((b, i) => [b, vatTexture(scene, vats[i], manifest.bodies[b].bones, manifest.bodies[b].frames)]));
  const tex = Object.fromEntries(atlases.map((a, i) => {
    const t = new Texture(images[i], scene, false, false, Texture.TRILINEAR_SAMPLINGMODE, null, null, null, false, '.webp');
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 4;
    return [a, t];
  }));
  const mats = {};
  const material = (kind, lod) => {
    const { atlas, body } = manifest.types[kind];
    const key = `${atlas}|${body}|${lod === 0}`;
    if (!mats[key]) {
      const m = shaderMaterial(scene, `body-${key}`, { vertex: 'tenoBody', fragment: 'tenoBody' }, {
        attributes: ['position', 'normal', 'uv', 'flag', 'joints', 'weights', 'tint', 'anim'],
        samplers: ['atlas', 'vat'],
        defines: [...(lod === 0 ? ['#define LERP'] : []), ...(kind === 'horse' ? ['#define HORSE'] : [])],
      });
      m.setTexture('atlas', tex[atlas]); m.setTexture('vat', vat[body]);
      m.backFaceCulling = false;
      mats[key] = m;
    }
    return mats[key];
  };
  const geo = Object.fromEntries(kinds.map((k, i) => [k, decode(bins[i])]));
  return {
    manifest,
    kinds,
    /** A crowd of one kind with room for n, its LODs chosen by distance from the eye. */
    crowd(name, kind, n) {
      const one = (k) => new BodyCrowd(scene, `${name}-${k}`, k, n, geo[k], (l) => material(k, l), manifest.bodies[manifest.types[k].body].clips);
      return manifest.types[`${kind}2`] ? new Mixed([one(kind), one(`${kind}2`)]) : one(kind);
    },
  };
}

function lodMesh(scene, name, g, mat) {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.P; vd.normals = g.N; vd.uvs = g.U; vd.indices = g.I;
  vd.applyToMesh(m);
  m.setVerticesData('flag', g.F, false, 4);
  m.setVerticesData('joints', g.J, false, 4);
  m.setVerticesData('weights', g.W, false, 4);
  m.material = mat;
  m.isPickable = false;
  m.renderingGroupId = 1;
  m.alwaysSelectAsActiveMesh = true;
  return m;
}

export class BodyCrowd {
  constructor(scene, name, kind, n, geo, mat, clips) {
    this.kind = kind; this.clips = clips;
    this.levels = geo.map((g, l) => {
      const mesh = lodMesh(scene, `${name}-lod${l}`, g, mat(l));
      const m = new Float32Array(n * 16), tint = new Float32Array(n * 4).fill(1), anim = new Float32Array(n * 4);
      mesh.thinInstanceSetBuffer('matrix', m, 16, false);
      mesh.thinInstanceSetBuffer('tint', tint, 4, false);
      mesh.thinInstanceSetBuffer('anim', anim, 4, false);
      mesh.thinInstanceCount = 0;
      return { mesh, m, tint, anim, count: 0 };
    });
    this.n = n;
    this.meshes = this.levels.map((l) => l.mesh);
    this.mesh = this.meshes[0];
    this.far = 1;
  }
  begin() { for (const l of this.levels) l.count = 0; }
  /**
   * One person at (x, y, z) facing yaw; cloth colour tint [r, g, b] (linear) and skin tone; doing clip ('walk', 'idle'
   * or 'paddle') at `pace` times its own speed, from `phase` (0..1) into it.
   */
  add(x, y, z, yaw, tint, { clip = 'idle', pace = 1, phase = 0, tone = 1, scale = 1, lod = null, maxD = Infinity } = {}) {
    const e = light.eye;
    const d = Math.hypot(x - e.x, y - e.y, z - e.z) * this.far;
    // (Past maxD, cards stand in for them: cards.js.)
    if (d > maxD) return;
    // Past about 1.6 km a person is less than a pixel tall, in the headset as on a screen.
    if (d > CULL && lod === null) return;
    if (d > 3 && lod === null && view.cos > -1) {
      const dx = x - e.x, dz = z - e.z, h = Math.hypot(dx, dz);
      if ((dx * view.fx + dz * view.fz) / h < view.cos) return;
    }
    let L = lod ?? 0;
    if (lod === null) while (L < LOD_AT.length - 1 && d >= LOD_AT[L]) L++;
    const lv = this.levels[Math.min(L, this.levels.length - 1)];
    if (lv.count >= this.n) return;
    const k = lv.count++;
    const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    lv.m.set([c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, x, y, z, 1], k * 16);
    lv.tint.set([tint[0], tint[1], tint[2], tone], k * 4);
    const cl = this.clips[clip] ?? this.clips.idle ?? Object.values(this.clips)[0];
    lv.anim.set([cl.start, cl.frames, phase * cl.frames, cl.fps * pace], k * 4);
  }
  end() {
    for (const l of this.levels) {
      l.mesh.thinInstanceCount = l.count;
      l.mesh.thinInstanceBufferUpdated('matrix');
      l.mesh.thinInstanceBufferUpdated('tint');
      l.mesh.thinInstanceBufferUpdated('anim');
      l.mesh.setEnabled(l.count > 0);
    }
  }
  setEnabled(on) { for (const l of this.levels) l.mesh.setEnabled(on && l.count > 0); }
}

/** A crowd of people who aren't all the same two: each keeps the face, height and build their phase deals them. */
class Mixed {
  constructor(kinds) { this.kinds = kinds; this.kind = kinds[0].kind; this.clips = kinds[0].clips; this.meshes = kinds.flatMap((k) => k.meshes); this.mesh = this.meshes[0]; }
  set far(v) { for (const k of this.kinds) k.far = v; }
  get far() { return this.kinds[0].far; }
  begin() { for (const k of this.kinds) k.begin(); }
  add(x, y, z, yaw, tint, opts = {}) {
    const a = ((opts.phase ?? 0) * 97.31) % 1, b = ((opts.phase ?? 0) * 41.77) % 1;
    this.kinds[a < 0.56 ? 0 : 1].add(x, y, z, yaw, tint, { ...opts, scale: (opts.scale ?? 1) * (0.95 + 0.1 * b) });
  }
  end() { for (const k of this.kinds) k.end(); }
  setEnabled(on) { for (const k of this.kinds) k.setEnabled(on); }
}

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
void main() {
  vec4 t = texture2D(atlas, vUv);
  if (t.a < 0.5) discard;
  vec3 a = pow(t.rgb, vec3(2.2));
  // Cloth that varies from one person to the next takes the instance's colour; skin its tone.
  if (vFlag.r > 0.5) a *= vTint.rgb * 1.08;
  float skin = 1.0 - step(0.1, abs(vFlag.g - 0.502));
  a *= mix(1.0, vTint.a, skin);
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  // Skin and cloth let a little light round the edge of the shadow (wrap), as flesh and cotton do.
  float sunUp = smoothstep(-0.03, 0.06, sunDir.y);
  float d = max((dot(n, sunDir) + 0.25) / 1.25, 0.0);
  vec3 amb = mix(groundLight, skyLight, n.y * 0.5 + 0.5);
  vec3 c = a * (sunColor * d * sunUp + amb * 0.95);
  c += a * sunColor * sunUp * skin * pow(max(dot(-n, sunDir), 0.0), 2.0) * 0.08 * vec3(1.0, 0.45, 0.3);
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
        defines: lod === 0 ? ['#define LERP'] : [],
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
    crowd(name, kind, n) { return new BodyCrowd(scene, name, kind, n, geo[kind], (l) => material(kind, l), manifest.bodies[manifest.types[kind].body].clips); },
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

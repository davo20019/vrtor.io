// Challenger's cabin: its walls and panels, and every switch, breaker, knob and needle on them. Made by
// assets-src/taurus/cabin. Axes: x right, y up, z out of the windows; metres from the middle of the cabin.
import { Constants, DynamicTexture, Effect, KhronosTextureContainer2, Matrix, Mesh, Quaternion, RawTexture, ShaderMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import './light.js';

const BASE = import.meta.env.BASE_URL;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = { ...KhronosTextureContainer2.URLConfig, jsDecoderModule: ktx2('babylon.ktx2Decoder.js'), jsMSCTranscoder: ktx2('msc_basis_transcoder.js'), wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'), wasmZSTDDecoder: ktx2('zstddec.wasm') };

/** The cabin's middle in Challenger's own frame, and its floor. */
export const MIDDLE = new Vector3(0, 4.33, 0.445), FLOOR = -0.98;

// Four texels a control: where it's hinged; how it's turned; where it's moved, and how brightly it glows; what colour.
Effect.ShadersStore.cabinVertexShader = `
precision highp float;
precision highp sampler2D;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
attribute vec2 extra;
uniform mat4 world;
uniform mat4 viewProjection;
uniform sampler2D table;
varying vec3 vN;
varying vec3 vP;
varying vec2 vUv;
varying vec3 vL;
varying vec3 vTint;
varying vec4 vGlow;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position, n = normal;
  vGlow = vec4(0.0);
  int id = int(extra.x + 0.5);
  if (id > 0) {
    vec4 at = texelFetch(table, ivec2(0, id), 0), q = texelFetch(table, ivec2(1, id), 0), t = texelFetch(table, ivec2(2, id), 0);
    p = turn(q, p - at.xyz) + at.xyz + t.xyz;
    n = turn(q, n);
    vGlow = vec4(texelFetch(table, ivec2(3, id), 0).rgb, t.w);
  }
  vec4 w = world * vec4(p, 1.0);
  vN = mat3(world) * n;
  vP = w.xyz;
  vUv = uv;
  vL = color.rgb * color.rgb;
  vTint = vec3(floor(extra.y / 2048.0) / 31.0, mod(floor(extra.y / 32.0), 64.0) / 63.0, mod(extra.y, 32.0) / 31.0);
  gl_Position = viewProjection * w;
}`;
Effect.ShadersStore.cabinFragmentShader = `
precision highp float;
precision highp sampler2D;
uniform sampler2D sheet;
uniform vec3 lamps;      // the day through the windows, through the hatch, the floodlights
uniform float lettering;
uniform vec3 cameraPosition;
varying vec3 vN;
varying vec3 vP;
varying vec2 vUv;
varying vec3 vL;
varying vec3 vTint;
varying vec4 vGlow;
vec3 show(vec3 c) {
  c = max(c, 0.0);
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
void main() {
  vec4 t = textureGrad(sheet, vUv, dFdx(vUv) * SPREAD, dFdy(vUv) * SPREAD);
  #ifdef NET
  if (t.a < 0.5) discard;
  #endif
  vec3 a = pow(t.rgb, vec3(2.2)) * vTint;
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  if (dot(n, v) < 0.0) n = -n;
  // The floods are lamps on the ceiling; the day comes up off the ground outside.
  float up = 0.5 + 0.5 * n.y;
  // (What's right by a window or the hatch, held back, as your eye would.)
  float day = vL.x * lamps.x + vL.y * lamps.y;
  vec3 e = day / (1.0 + 0.4 * day) * vec3(1.0, 0.97, 0.92) + vL.z * lamps.z * vec3(1.0, 0.93, 0.80);
  e += (0.02 * lamps.x + 0.03 * lamps.z) * (0.6 + 0.4 * up);
  vec3 c = a * e;
  // Paint and metal shine a little where you look along them.
  float f = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  c += e * 0.035 * f;
  #ifdef PANEL
  // Lettering lit from behind.
  float lum = max(t.r, max(t.g, t.b));
  c += lettering * smoothstep(0.45, 0.75, lum) * vec3(0.10, 0.17, 0.13);
  #endif
  c += vGlow.rgb * vGlow.w * (0.35 + 0.65 * max(t.r, max(t.g, t.b)));
  gl_FragColor = vec4(show(c), 1.0);
}`;

const unzip = async (r) => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

export async function loadCabin(scene, spread) {
  const get = async (f) => { const r = await fetch(`${BASE}cabin/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  const sheet = (k) => new Promise((done, fail) => {
    const t = new Texture(`${BASE}cabin/sheet${k}.ktx2`, scene, { invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, onLoad: () => done(t), onError: (m, e) => fail(new Error(m ?? `sheet${k}`, { cause: e })) });
    t.anisotropicFilteringLevel = 8;
    t.wrapU = t.wrapV = k === 2 ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
  });
  const [head, raw, ...sheets] = await Promise.all([get('cabin.json').then((r) => r.json()), get('cabin.dat').then(unzip), sheet(0), sheet(1), sheet(2)]);
  const { controls, displays, vertices: V, counts } = head, view = new DataView(raw.buffer, raw.byteOffset), EACH = 28;
  const indices = new Uint32Array(raw.buffer.slice(raw.byteOffset + V * EACH, raw.byteOffset + V * EACH + (counts[0] + counts[1] + counts[2]) * 4));
  const root = new TransformNode('cabin', scene);
  root.rotationQuaternion = new Quaternion();

  // ---- what moves
  const table = new Float32Array((controls.length + 1) * 16);
  for (let i = 0; i <= controls.length; i++) {
    table[i * 16 + 7] = 1;
    if (i) table.set(controls[i - 1].at, i * 16);
  }
  const tex = RawTexture.CreateRGBATexture(table, 4, controls.length + 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  let dirty = false;
  /** Turns control `i` (0 up) by `angle` about `axis`, moved by `to`. */
  const q = new Quaternion(), ax = new Vector3();
  function pose(i, axis, angle, to = null) {
    const o = (i + 1) * 16;
    if (axis) {
      ax.set(...axis).normalize();
      Quaternion.RotationAxisToRef(ax, angle, q);
      table.set([q.x, q.y, q.z, q.w], o + 4);
    }
    if (to) table.set(to, o + 8);
    dirty = true;
  }
  function poseQ(i, at, quat) {
    const o = (i + 1) * 16;
    if (at) table.set(at, o);
    table.set([quat.x, quat.y, quat.z, quat.w], o + 4);
    dirty = true;
  }
  function glow(i, level, rgb = null) {
    const o = (i + 1) * 16;
    if (table[o + 11] === level && !rgb) return;
    table[o + 11] = level;
    if (rgb) table.set(rgb, o + 12);
    dirty = true;
  }

  const meshes = [], materials = [];
  let from = 0, at = 0;
  for (let k = 0; k < 3; k++) {
    const n = counts[k], own = indices.subarray(at, at + n);
    at += n;
    let lo = Infinity, hi = 0;
    for (const i of own) { if (i < lo) lo = i; if (i > hi) hi = i; }
    const c = hi - lo + 1, P = new Float32Array(c * 3), N = new Float32Array(c * 3), U = new Float32Array(c * 2), C = new Float32Array(c * 4), X = new Float32Array(c * 2);
    for (let i = 0; i < c; i++) {
      const o = (lo + i) * EACH;
      for (let j = 0; j < 3; j++) {
        P[i * 3 + j] = view.getFloat32(o + j * 4, true);
        N[i * 3 + j] = view.getInt8(o + 12 + j) / 127;
        C[i * 4 + j] = view.getUint8(o + 20 + j) / 255;
      }
      C[i * 4 + 3] = 1;
      U[i * 2] = view.getUint16(o + 16, true) / 65535;
      U[i * 2 + 1] = view.getUint16(o + 18, true) / 65535;
      X[i * 2] = view.getUint16(o + 24, true);
      X[i * 2 + 1] = view.getUint16(o + 26, true);
    }
    const m = new Mesh(`cabin-${k}`, scene), data = new VertexData();
    Object.assign(data, { positions: P, normals: N, uvs: U, colors: C, indices: own.map((i) => i - lo) });
    data.applyToMesh(m, false);
    m.setVerticesData('extra', X, false, 2);
    const mat = new ShaderMaterial(`cabin-${k}`, scene, { vertex: 'cabin', fragment: 'cabin' }, {
      attributes: ['position', 'normal', 'uv', 'color', 'extra'], uniforms: ['world', 'viewProjection', 'lamps', 'lettering', 'cameraPosition'], samplers: ['sheet', 'table'],
      defines: [k < 2 ? '#define PANEL' : '#define NET', `#define SPREAD ${spread.toFixed(3)}`],
    });
    mat.backFaceCulling = false;
    mat.setTexture('sheet', sheets[k]);
    mat.setTexture('table', tex);
    m.material = mat;
    m.parent = root;
    m.isPickable = false;
    m.renderingGroupId = 1;
    m.alwaysSelectAsActiveMesh = true;
    meshes.push(m);
    materials.push(mat);
    from = hi + 1;
  }

  // ---- the lit numbers
  const W = 1024, H = 512;
  const numbers = new DynamicTexture('cabin-numbers', { width: W, height: H }, scene, true);
  numbers.anisotropicFilteringLevel = 8;
  Effect.ShadersStore.cabinNumbersVertexShader = 'attribute vec3 position; attribute vec2 uv; uniform mat4 worldViewProjection; varying vec2 vUv; void main() { vUv = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }';
  Effect.ShadersStore.cabinNumbersFragmentShader = `precision highp float; uniform sampler2D sheet; varying vec2 vUv; void main() { gl_FragColor = vec4(textureGrad(sheet, vUv, dFdx(vUv) * ${spread.toFixed(3)}, dFdy(vUv) * ${spread.toFixed(3)}).rgb, 1.0); }`;
  const nm = new ShaderMaterial('cabin-numbers', scene, { vertex: 'cabinNumbers', fragment: 'cabinNumbers' }, { attributes: ['position', 'uv'], uniforms: ['worldViewProjection'], samplers: ['sheet'] });
  nm.setTexture('sheet', numbers);
  nm.backFaceCulling = false;
  // Each one's place on the picture (px).
  const AREA = { dsky: [0, 0, 300, 503], mission: [320, 0, 560, 82], event: [320, 100, 308, 82], dedaValue: [320, 200, 470, 82], dedaAddress: [320, 300, 234, 86] };
  {
    const P = [], U = [], I = [];
    for (const [k, c] of Object.entries(displays)) {
      const [x, y, w, h] = AREA[k], b = P.length / 3;
      for (const p of c) P.push(...p);
      // (The texture is drawn upside up: v counts from the bottom.)
      const u0 = x / W, u1 = (x + w) / W, v0 = 1 - y / H, v1 = 1 - (y + h) / H;
      U.push(u0, v0, u1, v0, u1, v1, u0, v1);
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const m = new Mesh('cabin-numbers', scene), data = new VertexData();
    Object.assign(data, { positions: P, uvs: U, indices: I });
    data.applyToMesh(m);
    m.material = nm;
    m.parent = root;
    m.isPickable = false;
    m.renderingGroupId = 1;
    meshes.push(m);
  }

  const byName = new Map(controls.map((c, i) => [c.name, i]));
  const inverse = new Matrix(), o = new Vector3(), d = new Vector3(), m3 = new Vector3();
  const TOUCH = new Set(['toggle2', 'toggle3', 'rotary', 'knob', 'wheel', 'breaker', 'push', 'guard', 'stick', 'lever', 'hatch', 'hatchhandle', 'dump', 'upperpart']);
  return {
    root, controls, meshes, materials, numbers, AREA, pose, poseQ, glow,
    index: (name) => byName.get(name) ?? -1,
    set enabled(v) { root.setEnabled(v); },
    lamps(day, door, flood, letters) { for (const m of materials) { m.setVector3('lamps', new Vector3(day, door, flood)); m.setFloat('lettering', letters); } },
    /** Into the cabin's own frame. */
    local(p, out = new Vector3()) { root.computeWorldMatrix(true).invertToRef(inverse); return Vector3.TransformCoordinatesToRef(p, inverse, out); },
    world(p, out = new Vector3()) { return Vector3.TransformCoordinatesToRef(p, root.computeWorldMatrix(true), out); },
    /** The control a ray (in the room) points at, or -1. `slack`: how many radians off still counts. */
    aimed(origin, dir, slack = 0.012, far = 3) {
      root.computeWorldMatrix(true).invertToRef(inverse);
      Vector3.TransformCoordinatesToRef(origin, inverse, o);
      Vector3.TransformNormalToRef(dir, inverse, d).normalize();
      let best = -1, score = 1;
      controls.forEach((c, i) => {
        if (!TOUCH.has(c.kind)) return;
        m3.set(...c.mid).subtractInPlace(o);
        const t = Vector3.Dot(m3, d);
        if (t < 0.08 || t > far) return;
        const miss = Math.sqrt(Math.max(0, m3.lengthSquared() - t * t)), s = miss / (Math.min(c.kind === 'hatch' ? 0.32 : 0.035, c.r) + t * slack) + t * 0.02;
        if (s < score) { score = s; best = i; }
      });
      return best;
    },
    /** The control nearest a fingertip, or -1. */
    near(p, reach = 0.035) {
      this.local(p, o);
      let best = -1, score = reach;
      controls.forEach((c, i) => {
        if (!TOUCH.has(c.kind) || c.kind === 'hatch') return;
        const s = Math.hypot(c.mid[0] - o.x, c.mid[1] - o.y, c.mid[2] - o.z) - Math.min(0.05, c.r) * 0.6;
        if (s < score) { score = s; best = i; }
      });
      return best;
    },
    step() { if (dirty) { dirty = false; tex.update(table); } },
    dispose() { for (const m of meshes) m.dispose(); for (const m of [...materials, nm]) m.dispose(); for (const t of [...sheets, tex, numbers]) t.dispose(); root.dispose(); },
  };
}

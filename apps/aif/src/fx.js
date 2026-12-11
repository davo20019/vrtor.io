// What's made of light: signs (text), threads (curved beams with light running along them), orbs and
// cells (hundreds of small solids in one draw call), word stars, and soft glows. All unlit and all
// cheap: a headset draws each of these once, however many there are.
import { Constants, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, ShaderMaterial, Vector3, VertexData } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { BODY, rgb } from './theme.js';

const uniforms = ['world', 'view', 'projection', 'viewProjection'];

// ---------------------------------------------------------------- signs

const SIGN_V = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world, viewProjection; varying vec2 vUv;
void main() { vUv = uv; gl_Position = viewProjection * world * vec4(position, 1.); }`;
const SIGN_F = `precision highp float; varying vec2 vUv; uniform sampler2D tex; uniform float fade;
void main() { vec4 c = texture2D(tex, vUv) * fade; if (c.a < .004 && c.r + c.g + c.b < .004) discard; gl_FragColor = c; }`;

/**
 * A flat sign `w` by `h` metres, its front to -z. `draw(ctx, W, H)` paints it, in pixels. Returns
 * { mesh, draw(fn), fade(0..1) }. Painted with premultiplied alpha, so its edges stay clean.
 */
export function makeSign(scene, name, { w, h, px = 512, pickable = false }) {
  const W = px;
  const H = Math.max(8, Math.round((px * h) / w));
  const tex = new DynamicTexture(name, { width: W, height: H }, scene, true);
  tex.hasAlpha = true;
  tex.anisotropicFilteringLevel = 8;
  const m = new ShaderMaterial(name, scene, { vertexSource: SIGN_V, fragmentSource: SIGN_F }, { attributes: ['position', 'uv'], uniforms: [...uniforms, 'fade'], samplers: ['tex'], needAlphaBlending: true });
  m.setTexture('tex', tex);
  m.setFloat('fade', 1);
  m.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  const mesh = MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
  mesh.material = m;
  mesh.isPickable = pickable;
  return {
    mesh,
    size: [W, H],
    draw(fn) {
      const ctx = tex.getContext();
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      fn(ctx, W, H);
      tex.update(true, true);
    },
    fade(v) {
      m.setFloat('fade', v);
    },
    dispose() {
      mesh.dispose(false, true);
      tex.dispose();
    },
  };
}

/** A sign that is just text. `set(text, color)` changes it. */
export function makeLabel(scene, text, { w = 0.4, h = 0.1, size = 0.5, color = '#eef3fb', font = BODY, weight = 700, align = 'center', px = 512, glow = null } = {}) {
  const s = makeSign(scene, `label-${text}`, { w, h, px });
  let shown = null;
  const set = (t, c = color) => {
    if (shown === t + c) return;
    shown = t + c;
    s.draw((ctx, W, H) => {
      const lines = String(t).split('\n');
      let f = (H / lines.length) * size;
      ctx.font = `${weight} ${f}px ${font}`;
      const wide = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (wide > W * 0.96) {
        f *= (W * 0.96) / wide;
        ctx.font = `${weight} ${f}px ${font}`;
      }
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = f * 0.35;
      }
      ctx.fillStyle = c;
      lines.forEach((l, i) => ctx.fillText(l, align === 'left' ? W * 0.02 : align === 'right' ? W * 0.98 : W / 2, (H * (i + 0.5)) / lines.length + f * 0.04));
      ctx.shadowBlur = 0;
    });
  };
  set(text);
  return { ...s, set };
}

// ---------------------------------------------------------------- threads

const SEG = 40;
const THREAD_V = `precision highp float; attribute vec3 position; attribute vec3 from, ctrl, to; attribute vec4 tint, shape; uniform mat4 view, projection; varying vec2 vAt; varying vec4 vTint; varying vec4 vShape;
void main() { float u = position.x, k = 1. - u;
  vec3 p = k * k * from + 2. * k * u * ctrl + u * u * to;
  vec3 t = 2. * k * (ctrl - from) + 2. * u * (to - ctrl);
  vec3 pv = (view * vec4(p, 1.)).xyz, tv = mat3(view) * t;
  vec3 side = cross(tv, pv); float l = length(side); side = l > 1e-6 ? side / l : vec3(0., 1., 0.);
  pv += side * position.y * shape.x;
  vAt = vec2(u, position.y); vTint = tint; vShape = shape; gl_Position = projection * vec4(pv, 1.); }`;
const THREAD_F = `precision highp float; varying vec2 vAt; varying vec4 vTint; varying vec4 vShape; uniform float time;
void main() { float x = abs(vAt.y); float core = smoothstep(.42, .0, x), halo = pow(max(0., 1. - x), 2.6) * .38;
  float beat = fract(vAt.x * 1.6 - time * vShape.y + vShape.z); float pulse = smoothstep(.0, .16, beat) * smoothstep(.46, .16, beat);
  float ends = smoothstep(0., .04, vAt.x) * smoothstep(1., .96, vAt.x);
  float drawn = smoothstep(vAt.x - .02, vAt.x + .02, vShape.w * 1.04);
  vec3 c = vTint.rgb * (core * (.55 + .75 * pulse) + halo) + vec3(1.) * core * pulse * .35;
  gl_FragColor = vec4(c * vTint.a * mix(.6, 1., ends) * drawn, 1.); }`;

/**
 * Up to `max` glowing threads, each bent like a drawn bow, with beads of light running along it. Set
 * them all at once: set([{ from, to, ctrl?, color: [r,g,b], power 0..1, width m, speed, phase }]).
 * draw(0..1) makes them grow from their start to their end.
 */
export function createThreads(scene, name, max = 64) {
  const mesh = new Mesh(name, scene);
  const pos = [];
  const idx = [];
  for (let i = 0; i <= SEG; i++) pos.push(i / SEG, -1, 0, i / SEG, 1, 0);
  for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.applyToMesh(mesh);
  const m = new ShaderMaterial(name, scene, { vertexSource: THREAD_V, fragmentSource: THREAD_F }, { attributes: ['position', 'from', 'ctrl', 'to', 'tint', 'shape'], uniforms: [...uniforms, 'time'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  m.setFloat('time', 0);
  mesh.material = m;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const buf = { from: new Float32Array(max * 3), ctrl: new Float32Array(max * 3), to: new Float32Array(max * 3), tint: new Float32Array(max * 4), shape: new Float32Array(max * 4) };
  const mats = new Float32Array(max * 16);
  for (let i = 0; i < max; i++) Matrix.IdentityReadOnly.copyToArray(mats, i * 16);
  mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
  for (const [k, b] of Object.entries(buf)) mesh.thinInstanceSetBuffer(k, b, k === 'tint' || k === 'shape' ? 4 : 3, false);
  mesh.thinInstanceCount = 0;
  let t = 0;
  let count = 0;
  return {
    mesh,
    set(list) {
      count = Math.min(max, list.length);
      for (let i = 0; i < count; i++) {
        const a = list[i];
        const ctrl = a.ctrl ?? Vector3.Center(a.from, a.to);
        a.from.toArray(buf.from, i * 3);
        ctrl.toArray(buf.ctrl, i * 3);
        a.to.toArray(buf.to, i * 3);
        buf.tint.set([...a.color, a.power ?? 1], i * 4);
        buf.shape.set([a.width ?? 0.02, a.speed ?? 0.5, a.phase ?? i * 0.37, a.drawn ?? 1], i * 4);
      }
      mesh.thinInstanceCount = count;
      if (count) for (const k of Object.keys(buf)) mesh.thinInstanceBufferUpdated(k);
    },
    draw(v) {
      for (let i = 0; i < count; i++) buf.shape[i * 4 + 3] = v;
      if (count) mesh.thinInstanceBufferUpdated('shape');
    },
    tick(dt) {
      t = (t + dt) % 1000;
      m.setFloat('time', t);
    },
    setEnabled: (on) => mesh.setEnabled(on),
  };
}

// ---------------------------------------------------------------- orbs and cells

const SOLID_V = `precision highp float; attribute vec3 position, normal; attribute vec4 tint;
#include<instancesDeclaration>
uniform mat4 view, projection; varying vec3 vN; varying vec3 vV; varying vec4 vTint; varying vec3 vNw;
void main() {
#include<instancesVertex>
  vec4 p = view * finalWorld * vec4(position, 1.); vNw = normalize(mat3(finalWorld) * normal); vN = mat3(view) * vNw; vV = -p.xyz; vTint = tint; gl_Position = projection * p; }`;
const SOLID_F = `precision highp float; varying vec3 vN; varying vec3 vV; varying vec4 vTint; varying vec3 vNw;
void main() { vec3 n = normalize(vN), v = normalize(vV); float f = pow(1. - abs(dot(n, v)), 2.2); float top = .5 + .5 * vNw.y;
  float spec = pow(max(0., dot(n, normalize(v + vec3(-.35, .8, .45)))), 40.) * .5;
  vec3 c = vTint.rgb * (.42 + .30 * top + .75 * f) * (.35 + .65 * vTint.a) + vTint.rgb * vTint.a * .42 + vec3(spec) * (.35 + .4 * vTint.a);
  gl_FragColor = vec4(c, 1.); }`;

/**
 * Up to `max` copies of `source` (a mesh, hidden away) in one draw call, each with its place, size and
 * colour. color's fourth number is how lit it is. place(i, pos, size [x,y,z] or number), paint(i, [r,g,b], lit), then flush().
 */
export function createSolids(scene, name, source, max) {
  const m = new ShaderMaterial(name, scene, { vertexSource: SOLID_V, fragmentSource: SOLID_F }, { attributes: ['position', 'normal', 'tint'], uniforms });
  source.material = m;
  source.isPickable = false;
  source.alwaysSelectAsActiveMesh = true;
  const mats = new Float32Array(max * 16);
  const tint = new Float32Array(max * 4);
  source.thinInstanceSetBuffer('matrix', mats, 16, false);
  source.thinInstanceSetBuffer('tint', tint, 4, false);
  const M = new Matrix();
  const S = new Vector3();
  const Q = Quaternion.Identity();
  return {
    mesh: source,
    count(n) {
      source.thinInstanceCount = n;
    },
    place(i, pos, size, rot = Q) {
      if (typeof size === 'number') S.setAll(size);
      else S.set(size[0], size[1], size[2]);
      Matrix.ComposeToRef(S, rot, pos, M);
      M.copyToArray(mats, i * 16);
    },
    paint(i, c, lit = 0.5) {
      tint[i * 4] = c[0];
      tint[i * 4 + 1] = c[1];
      tint[i * 4 + 2] = c[2];
      tint[i * 4 + 3] = lit;
    },
    flush() {
      source.thinInstanceBufferUpdated('matrix');
      source.thinInstanceBufferUpdated('tint');
    },
    setEnabled: (on) => source.setEnabled(on),
  };
}
export const orbSource = (scene, name, segments = 12) => MeshBuilder.CreateSphere(name, { diameter: 1, segments }, scene);
export const cellSource = (scene, name) => MeshBuilder.CreateBox(name, { size: 1 }, scene);

// ---------------------------------------------------------------- word stars and soft glows

/**
 * Read a word's letters this much softer (a scale on their footprint, a mipmap level in all in a headset): strokes
 * thinner than a pixel sparkle as the head moves (0.93% of the start view to 0.15%). The 1.3 in the shader gives back
 * the brightness the softer letters lose.
 */
const WORD_SPREAD = 2 ** 0.5;

const STAR_V = `precision highp float; attribute vec3 position; attribute vec2 uv; attribute vec4 spot, cell, tint; uniform mat4 view, projection; uniform vec2 shape; varying vec2 vUv; varying vec4 vTint;
void main() { vec4 p = view * vec4(spot.xyz, 1.); p.xy += position.xy * shape * spot.w; vUv = cell.xy + uv * cell.zw; vTint = tint; gl_Position = projection * p; }`;
const STAR_F = `precision highp float; varying vec2 vUv; varying vec4 vTint; uniform sampler2D tex;
void main() {
#ifdef WORDS
  float a = min(1., 1.3 * textureGrad(tex, vUv, dFdx(vUv) * ${(TEXTURE_SPREAD * WORD_SPREAD).toFixed(3)}, dFdy(vUv) * ${(TEXTURE_SPREAD * WORD_SPREAD).toFixed(3)}).r);
#else
  float a = texture2D(tex, vUv).r;
#endif
  gl_FragColor = vec4(vTint.rgb * a * vTint.a, a * vTint.a); }`;

/** Up to `max` pictures that always face you, each a cell of `tex`. at(i, pos, size), paint(i, rgb, alpha), cell(i, [u, v, w, h]). */
export function createSprites(scene, name, tex, max, { aspect = 1, add = true, words = false } = {}) {
  const mesh = MeshBuilder.CreatePlane(name, { size: 1 }, scene);
  const m = new ShaderMaterial(name, scene, { vertexSource: STAR_V, fragmentSource: STAR_F }, { attributes: ['position', 'uv', 'spot', 'cell', 'tint'], uniforms: [...uniforms, 'shape'], samplers: ['tex'], needAlphaBlending: true, defines: words ? ['#define WORDS'] : [] });
  m.setTexture('tex', tex);
  m.setVector2('shape', { x: aspect, y: 1 });
  m.alphaMode = add ? Constants.ALPHA_ADD : Constants.ALPHA_PREMULTIPLIED;
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  mesh.material = m;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const spot = new Float32Array(max * 4);
  const cell = new Float32Array(max * 4);
  const tint = new Float32Array(max * 4);
  for (let i = 0; i < max; i++) cell.set([0, 0, 1, 1], i * 4);
  const mats = new Float32Array(max * 16);
  for (let i = 0; i < max; i++) Matrix.IdentityReadOnly.copyToArray(mats, i * 16);
  mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
  mesh.thinInstanceSetBuffer('spot', spot, 4, false);
  mesh.thinInstanceSetBuffer('cell', cell, 4, false);
  mesh.thinInstanceSetBuffer('tint', tint, 4, false);
  return {
    mesh,
    spot,
    at(i, p, size) {
      spot[i * 4] = p.x;
      spot[i * 4 + 1] = p.y;
      spot[i * 4 + 2] = p.z;
      spot[i * 4 + 3] = size;
    },
    paint(i, c, a) {
      tint[i * 4] = c[0];
      tint[i * 4 + 1] = c[1];
      tint[i * 4 + 2] = c[2];
      tint[i * 4 + 3] = a;
    },
    cell(i, uv) {
      cell.set(uv, i * 4);
    },
    flush() {
      for (const k of ['spot', 'cell', 'tint']) mesh.thinInstanceBufferUpdated(k);
    },
    setEnabled: (on) => mesh.setEnabled(on),
  };
}

/** A soft round glow. */
export function glowTexture(scene) {
  const tex = new DynamicTexture('glow', { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, v] of [[0, 1], [0.08, 0.85], [0.2, 0.36], [0.45, 0.11], [0.75, 0.025], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${v})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  tex.update();
  return tex;
}

/** Every word in one picture: returns { tex, cell(i), aspect }. */
export function wordAtlas(scene, words) {
  const COLS = 8;
  const ROWS = Math.ceil(words.length / COLS);
  const W = 2048;
  const CH = 64;
  const H = 2048;
  const tex = new DynamicTexture('words', { width: W, height: H }, scene, true);
  tex.anisotropicFilteringLevel = 4;
  const ctx = tex.getContext();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 42px ${BODY}`;
  const CW = W / COLS;
  words.forEach((w, i) => ctx.fillText(w, ((i % COLS) + 0.5) * CW, (Math.floor(i / COLS) + 0.5) * CH));
  tex.update();
  if (ROWS * CH > H) console.warn('[aif] too many words for the atlas');
  return { tex, aspect: CW / CH, cell: (i) => [(i % COLS) / COLS, 1 - ((Math.floor(i / COLS) + 1) * CH) / H, 1 / COLS, CH / H] };
}

export const color = rgb;

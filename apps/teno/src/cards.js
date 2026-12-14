// Crowds too far off to need bodies: cards a person high, each painted with a row of people side by side, turned to
// face you. At the distance they are used (past `near` metres) a person is a few pixels tall, and what reads is the
// mass, the colour of cloth and skin and the gaps between people; a body there would cost hundreds of triangles a
// head. Close to, the real bodies (bodies.js) take over and the cards fade out.
import { DynamicTexture, Effect, Mesh, Texture, VertexData } from '@babylonjs/core';
import { shaderMaterial } from './shade.js';
import { seeded } from './geo.js';

const ROWS = 8, TW = 1024, TH = 64 * ROWS, PX = 34; // texels per metre in the painted strips

Effect.ShadersStore.tenoCardVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 corner;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 eye;
varying vec3 vPos;
varying vec2 vUv;
varying float vFace;
void main() {
  // Turned about the upright to face the eye.
  vec3 to = eye - position; to.y = 0.0;
  vec3 f = normalize(to + vec3(1e-4, 0.0, 0.0)), r = vec3(f.z, 0.0, -f.x);
  vec3 p = position + r * corner.x * corner.z * 0.5 + vec3(0.0, corner.y * corner.w, 0.0);
  vPos = p; vUv = uv; vFace = corner.y;
  gl_Position = viewProjection * vec4(p, 1.0);
  #include<tenoDepth>
}`;
Effect.ShadersStore.tenoCardFragmentShader = `
precision highp float;
#include<tenoLight>
uniform float near;
uniform sampler2D people;
varying vec3 vPos;
varying vec2 vUv;
varying float vFace;
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec4 t = texture2D(people, vUv);
  if (t.a < 0.5) discard;
  // Fade in past where the bodies stop, dithered.
  float d = length(vPos - eye);
  if (hh(gl_FragCoord.xy) > smoothstep(near, near * 1.25, d)) discard;
  vec3 a = pow(t.rgb, vec3(2.2));
  // Lit as round things: facing the eye, turned a little up, darker towards the feet.
  // (A crowd seen from above and afar shows heads and shoulders lit from the sky as much as its sides.)
  vec3 te = normalize(eye - vPos);
  vec3 n = normalize(vec3(te.x * 0.6, 0.8, te.z * 0.6));
  vec3 c = lit(a, n, 0.75 + 0.25 * vFace);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

/** The strips: ROWS rows of people, each row a different mix. */
function paint(scene) {
  const tex = new DynamicTexture('crowd-cards', { width: TW, height: TH }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const g = tex.getContext();
  g.clearRect(0, 0, TW, TH);
  const r = seeded(60000);
  const pick = (a) => a[(r() * a.length) | 0];
  const SKIN = ['#9a6444', '#a8714c', '#8c5a3c', '#b07a52', '#83533a'];
  const CLOTH = ['#ece6d8', '#e4dccb', '#d9cfba', '#cfc3a8', '#e8e2d4', '#c9b48a', '#b9a57c', '#a8462f', '#3d5d86', '#d2a64a', '#6d7f4a', '#f0ece2'];
  const LOAD = ['#7a5a36', '#8a6a42', '#a0703e', '#5e4a32', '#b9a060'];
  for (let row = 0; row < ROWS; row++) {
    const y0 = row * 64, base = y0 + 63;
    // Two ranks: the back one drawn first, smaller and a little higher.
    for (const rank of [1, 0]) {
      for (let x = r() * 10; x < TW - 8; x += (rank ? 10 : 13) + r() * 14) {
        const H = (1.48 + r() * 0.2) * PX * (rank ? 0.94 : 1), w = H * (0.25 + r() * 0.05), cx = x + w / 2, foot = base - rank * 3;
        const skin = pick(SKIN), cloth = pick(CLOTH), woman = r() < 0.45;
        // Legs (men; women's skirts reach the ankle), body in cloth, arms, head and black hair.
        g.fillStyle = skin;
        if (!woman) { g.fillRect(cx - w * 0.3, foot - H * 0.45, w * 0.22, H * 0.45); g.fillRect(cx + w * 0.08, foot - H * 0.45, w * 0.22, H * 0.45); }
        g.fillStyle = cloth;
        if (woman) g.fillRect(cx - w * 0.46, foot - H * 0.5, w * 0.92, H * 0.48);
        g.fillRect(cx - w * 0.5, foot - H * 0.82, w, H * (woman ? 0.36 : 0.42));
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(cx + w * 0.15, foot - H * 0.82, w * 0.35, H * (woman ? 0.8 : 0.42));
        g.fillStyle = skin;
        g.fillRect(cx - w * 0.62, foot - H * 0.78, w * 0.14, H * 0.34); g.fillRect(cx + w * 0.48, foot - H * 0.78, w * 0.14, H * 0.34);
        g.beginPath(); g.ellipse(cx, foot - H * 0.9, w * 0.3, H * 0.075, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#14110e';
        g.beginPath(); g.ellipse(cx, foot - H * 0.935, w * 0.32, H * 0.05, 0, 0, Math.PI * 2); g.fill();
        if (woman) g.fillRect(cx - w * 0.32, foot - H * 0.93, w * 0.64, H * 0.1);
        // Some carry: a load on the back on a tumpline, a jar or a basket on the head.
        const q = r();
        if (q < 0.18) { g.fillStyle = pick(LOAD); g.fillRect(cx - w * 0.95, foot - H * 0.86, w * 0.5, H * 0.42); }
        else if (q < 0.26 && woman) { g.fillStyle = r() < 0.5 ? '#9a5634' : '#b8955a'; g.beginPath(); g.ellipse(cx, foot - H * 1.02, w * 0.36, H * 0.07, 0, 0, Math.PI * 2); g.fill(); }
      }
    }
  }
  tex.update(true);
  tex.hasAlpha = true;
  tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

/** Cards at `spots` [x, y, z, width] (people about 0.7 m apart along each); drawn from `near` m off. */
export function crowdCards(scene, name, spots, near = 55) {
  const pos = [], cor = [], uv = [], ind = [];
  const r = seeded(spots.length * 7 + 1);
  for (const [x, y, z, w] of spots) {
    const row = (r() * ROWS) | 0, u0 = r() * (1 - (w * PX) / TW), u1 = u0 + (w * PX) / TW;
    const v0 = (row * 64) / TH, v1 = ((row + 1) * 64 - 1) / TH;
    const o = pos.length / 3;
    for (const [cx, cy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      pos.push(x, y, z); cor.push(cx, cy, w, 1.86);
      // (canvas rows run down the texture; v is flipped)
      uv.push(cx < 0 ? u0 : u1, cy ? 1 - v0 : 1 - v1);
    }
    ind.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const m = new Mesh(name, scene), vd = new VertexData();
  Object.assign(vd, { positions: pos, indices: ind, uvs: uv }); vd.applyToMesh(m);
  m.setVerticesData('corner', cor, false, 4);
  const mat = shaderMaterial(scene, name, { vertex: 'tenoCard', fragment: 'tenoCard' }, { attributes: ['position', 'corner', 'uv'], uniforms: ['near'], samplers: ['people'] });
  mat.setTexture('people', paint(scene));
  mat.setFloat('near', near);
  mat.backFaceCulling = false;
  m.material = mat; m.isPickable = false; m.renderingGroupId = 1; m.alwaysSelectAsActiveMesh = true;
  m.freezeWorldMatrix();
  return m;
}

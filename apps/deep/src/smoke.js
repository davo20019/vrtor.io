// The black smoke of a vent: hot water full of metal, turning to dust as it meets the cold.
import { Mesh, VertexData } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { noiseTexture } from './site.js';
import { SCREEN, WATER, seaMaterial } from './water.js';

/** sources: [[x, y, z, strength], ...] */
export function createSmoke(scene, sources, puffs = 34) {
  const pos = [], uv = [], col = [], idx = [];
  sources.forEach(([x, y, z, strong], s) => {
    for (let i = 0; i < puffs; i++) {
      const v = pos.length / 3, ph = i / puffs, r = Math.abs(Math.sin(s * 91.7 + i * 12.9898) * 43758.5) % 1;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); uv.push(a, b); col.push(ph, r, strong, 1); }
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
  });
  const d = new VertexData();
  d.positions = pos; d.uvs = uv; d.colors = col; d.indices = idx;
  const mesh = new Mesh('smoke', scene);
  d.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  const mat = seaMaterial(scene, 'deepSmoke', {
    attributes: ['position', 'uv', 'color'], samplers: ['noise'], blend: true, haze: 2,
    vertex: `
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 view;
uniform mat4 viewProjection;
varying vec3 vP;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vX;
varying vec3 vY;
varying vec3 vHaze;
${WATER}
void main() {
  float k = color.b;
  float age = fract(time * 0.16 / k + color.r);
  float up = k * (3.4 * pow(age, 0.72));
  float wide = k * (0.07 + 0.62 * pow(age, 0.9));
  float a = color.g * 40.0;
  vec3 p = position;
  p.y += up;
  // it wanders more the higher it gets, all of it leaning with the current
  float s = up * 1.5 - time * 0.5;
  p.x += (0.16 * sin(s + position.x * 7.0) + 0.35 * up * 0.35 + 0.22 * sin(a) * age) * min(1.0, up * 0.8);
  p.z += (0.15 * cos(s * 1.3 + position.z * 5.0) + 0.22 * cos(a * 1.7) * age) * min(1.0, up * 0.8);
  vec3 X = vec3(view[0][0], view[1][0], view[2][0]), Y = vec3(view[0][1], view[1][1], view[2][1]);
  float r = a + time * (color.g - 0.5) * 0.9;
  vec2 q = vec2(uv.x * cos(r) - uv.y * sin(r), uv.x * sin(r) + uv.y * cos(r));
  p += (X * q.x + Y * q.y) * wide;
  vP = p;
  vX = X * cos(r) + Y * sin(r);
  vY = Y * cos(r) - X * sin(r);
  vUv = uv;
  vC = vec4(age, color.g, k, wide);
  vec3 d = p - eye;
  float D = max(length(d), 0.01);
  vHaze = haze(d / D, D);
  gl_Position = viewProjection * vec4(p, 1.0);
}`,
    fragment: `
varying vec3 vP;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vX;
varying vec3 vY;
varying vec3 vHaze;
uniform sampler2D noise;
${WATER}
${SCREEN}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  vec2 q = vUv * 0.16 + vec2(vC.y * 7.3, vC.y * 3.1);
  vec4 n = textureGrad(noise, q, dFdx(q) * ${TEXTURE_SPREAD.toFixed(3)}, dFdy(q) * ${TEXTURE_SPREAD.toFixed(3)});
  float body = 1.0 - r * r;
  float a = smoothstep(0.28, 0.85, body * 0.9 + (n.r - 0.5) * 0.9);
  a *= smoothstep(0.0, 0.05, vC.x) * (1.0 - smoothstep(0.45, 1.0, vC.x)) * mix(0.75, 0.34, vC.x);
  if (a < 0.004) discard;
  vec3 V = eye - vP;
  float D = length(V);
  V /= D;
  vec3 N = normalize(vX * (vUv.x + (n.g - 0.5) * 1.6) + vY * (vUv.y + (n.b - 0.5) * 1.6) + V * sqrt(max(0.05, body)));
  vec3 light = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    vec3 L;
    vec3 e = lampAt(i, vP, L);
    light += e * (0.22 + 0.78 * max(0.0, dot(N, L) * 0.75 + 0.25));
  }
  vec3 c = vec3(0.030, 0.029, 0.028) * light * (0.55 + 0.9 * n.r) * exp(-sigma * D) + vHaze;
  gl_FragColor = screen(c, a);
}`,
  });
  mat.setTexture('noise', noiseTexture(scene));
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  return { mesh, show(on) { mesh.setEnabled(on); } };
}

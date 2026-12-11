// Marine snow: flakes of dead life sinking for weeks from the sunlit water, seen only where a lamp falls on them.
// And the other lights: animals that flash blue in the dark, more when something stirs the water.
import { Mesh, VertexData } from '@babylonjs/core';
import { SCREEN, WATER, seaMaterial } from './water.js';

function points(scene, name, n, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const d = new VertexData();
  d.positions = Float32Array.from({ length: n * 3 }, rnd);
  d.colors = Float32Array.from({ length: n * 4 }, rnd);
  d.indices = [0, 1, 2];
  const m = new Mesh(name, scene);
  d.applyToMesh(m);
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true;
  return m;
}
const BOX = (size) => `
  const float B = ${size.toFixed(1)};
  vec3 p = position * B + drift;
  p += vec3(sin(time * 0.13 + color.r * 6.3) * 0.25, 0.0, cos(time * 0.11 + color.b * 6.3) * 0.25);
  p = mod(p - eye + B * 0.5, B) - B * 0.5;
  float d = length(p);
  vec3 at = eye + p;`;

export function createSnow(scene) {
  const mesh = points(scene, 'snow', 5200, 4711);
  const mat = seaMaterial(scene, 'deepSnow', {
    attributes: ['position', 'color'], uniforms: ['drift', 'height'], blend: true, haze: 1,
    vertex: `
attribute vec3 position;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 drift;
uniform float height;
varying vec3 vC;
varying vec4 vS;
${WATER}
void main() {
${BOX(11)}
  at.y += 0.0;
  gl_Position = viewProjection * vec4(at, 1.0);
  float big = color.g * color.g * color.g * color.g;
  float px = (0.0016 + 0.0075 * big) * height / max(gl_Position.w, 0.1);
  float show = 1.0;
  if (px < 3.2) { show = (px / 3.2) * (px / 3.2); px = 3.2; }
  gl_PointSize = min(px, 26.0);
  vec3 light = day[0] * 0.35;
  for (int i = 0; i < LAMPS; i++) { vec3 L; light += lampAt(i, at, L); }
  vC = light * exp(-sigma * d) * show * (0.25 + 0.55 * color.r) * smoothstep(5.5, 3.2, d) * smoothstep(0.25, 0.8, d) * 4.5;
  vS = vec4(color.rgb * 6.28, big);
}`,
    fragment: `
varying vec3 vC;
varying vec4 vS;
${WATER}
${SCREEN}
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = atan(q.y, q.x);
  float edge = 0.72 + 0.16 * sin(a * 2.0 + vS.x) + 0.10 * sin(a * 3.0 + vS.y) + 0.06 * sin(a * 5.0 + vS.z);
  float k = smoothstep(edge, edge * 0.25, length(q));
  gl_FragColor = vec4(screen(vC * k, 1.0).rgb * smoothstep(0.0, 0.1, k), 1.0);
}`,
  });
  mat.pointsCloud = true;
  mat.alphaMode = 1;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  return { mesh, mat };
}

export function createFlashes(scene) {
  const mesh = points(scene, 'flashes', 2600, 9931);
  const mat = seaMaterial(scene, 'deepFlash', {
    attributes: ['position', 'color'], uniforms: ['drift', 'height'], blend: true, haze: 1, stirs: true,
    vertex: `
attribute vec3 position;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 drift;
uniform float height;
uniform vec4 stir[2];
varying vec3 vC;
${WATER}
void main() {
${BOX(13)}
  gl_Position = viewProjection * vec4(at, 1.0);
  // Each one flashes now and then, and fades over a second or so; near something moving, at once.
  float every = 6.0 + 20.0 * color.g;
  float x = fract(time / every + color.r) * every;
  float f = exp(-x * (0.7 + 1.4 * color.b)) * smoothstep(0.0, 0.08, x);
  if (color.g > 0.75) f = exp(-x * 0.5) * (0.5 + 0.5 * sin(x * 9.0)) * smoothstep(0.0, 0.1, x);
  float poke = 0.0;
  for (int i = 0; i < 2; i++) poke += stir[i].w * smoothstep(0.75, 0.1, distance(at, stir[i].xyz));
  f = max(f * 0.8, poke * (0.4 + 0.6 * sin(time * 8.0 + color.r * 40.0)));
  float size = 0.008 + 0.022 * color.b * color.b;
  float px = size * 3.0 * height / max(gl_Position.w, 0.15);
  float show = 1.0;
  if (px < 5.0) { show = px / 5.0; px = 5.0; }
  gl_PointSize = min(px, 60.0);
  vC = mix(vec3(0.02, 0.30, 1.0), vec3(0.05, 0.75, 0.75), step(0.85, color.r)) * f * show * glow * 2.2 * smoothstep(6.5, 4.5, d) * smoothstep(0.2, 0.5, d) * exp(-sigma * d);
}`,
    fragment: `
varying vec3 vC;
${WATER}
${SCREEN}
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float k = exp(-r * r * 9.0) + 0.16 * exp(-r * r * 2.5) * smoothstep(1.0, 0.6, r);
  gl_FragColor = vec4(screen(vC * k * smoothstep(1.0, 0.8, r), 1.0).rgb * smoothstep(1.0, 0.8, r), 1.0);
}`,
  });
  mat.pointsCloud = true;
  mat.alphaMode = 1;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  return { mesh, mat };
}

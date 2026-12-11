// Moon dust, knocked up by a rock or a boot. With no air nothing hangs or billows: every grain flies its own clean arc,
// the big and the fine alike, and all are down again within a second or two.
import { Effect, Mesh, ShaderMaterial, VertexData } from '@babylonjs/core';
import './light.js';
import { G } from './physics.js';

const GRAINS = 2400;

Effect.ShadersStore.dustVertexShader = `
precision highp float;
attribute vec3 position;   // where it left the ground
attribute vec3 normal;     // how fast (m/s)
attribute vec4 color;      // when, for how long, its size, how thick
attribute vec2 uv;
uniform mat4 view;
uniform mat4 viewProjection;
uniform float now;
varying vec3 vP;
varying vec2 vUv;
varying float vA;
void main() {
  float t = now - color.x;
  if (t < 0.0 || t > color.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = position + normal * t;
  p.y -= ${(G / 2).toFixed(3)} * t * t;
  vec4 c = view * vec4(p, 1.0);
  // Each is a wisp of many grains, spreading as they part.
  float s = color.z * (0.6 + 1.5 * t / color.y);
  vec3 x = vec3(view[0][0], view[1][0], view[2][0]), y = vec3(view[0][1], view[1][1], view[2][1]);
  p += (x * uv.x + y * uv.y) * max(s, abs(c.z) * 0.004);
  vP = p;
  vUv = uv;
  vA = color.w * min(1.0, abs(c.z) * 2.5) * (1.0 - smoothstep(0.75, 1.0, t / color.y)) * s / max(s, abs(c.z) * 0.004);
  gl_Position = viewProjection * vec4(p, 1.0);
}`;
Effect.ShadersStore.dustFragmentShader = `
#include<lunarLight>
#include<lunarShadow>
varying vec3 vP;
varying vec2 vUv;
varying float vA;
void main() {
  float a = vA * smoothstep(1.0, 0.15, length(vUv));
  if (a < 0.004) discard;
  float g = acos(clamp(dot(normalize(cameraPosition - vP), sunDir), -1.0, 1.0));
  float lit = sunlit(vP, 0.0004);
  gl_FragColor = vec4(show(SOIL * (0.36 * phase(g) * lit + 0.002)), a);
}`;

/** `shade(material)` for each place gives the dust that place's shadows. */
export function createDust(scene) {
  const mesh = new Mesh('dust', scene), data = new VertexData(), n = GRAINS * 4;
  const from = new Float32Array(n * 3), speed = new Float32Array(n * 3), life = new Float32Array(n * 4), uvs = [], indices = [];
  for (let i = 0; i < GRAINS; i++) {
    uvs.push(-1, -1, 1, -1, 1, 1, -1, 1);
    indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  Object.assign(data, { positions: from, normals: speed, colors: life, uvs, indices });
  data.applyToMesh(mesh, true);
  const mat = new ShaderMaterial('dust', scene, { vertex: 'dust', fragment: 'dust' }, {
    attributes: ['position', 'normal', 'color', 'uv'],
    uniforms: ['view', 'viewProjection', 'now', 'sunDir', 'exposure', 'cameraPosition', 'shadowMatrix', 'shadowSize', 'shadowOn', 'roverMatrix', 'roverOn'],
    samplers: ['shadowMap', 'roverMap'],
    needAlphaBlending: true,
  });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  let clock = 0, next = 0, until = 0, dirty = false;
  return {
    mesh, material: mat,
    /** Knocks up dust at x, y, z. `speed`: how hard (m/s); `way`: the way the knock was going, across the ground [x, z]. */
    puff(x, y, z, hard, way = [0, 0], count = 40) {
      count = Math.round(count * 1.8);
      const k = Math.min(1, hard / 6), far = Math.hypot(...way) || 1;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 6.283, q = Math.random(), s = hard * (0.04 + 0.26 * q * q);
        const up = s * (0.35 + 0.75 * Math.random()), out = s * (0.4 + 0.6 * Math.random());
        const on = s * 0.8 * Math.min(1, far / 2);
        const vx = Math.cos(a) * out + (way[0] / far) * on, vz = Math.sin(a) * out + (way[1] / far) * on;
        // Back down where it left, at the Moon's pull.
        const last = Math.min(3, (2 * up) / G), size = 0.006 + (0.012 + 0.03 * k) * Math.random() ** 2;
        for (let c = 0; c < 4; c++) {
          const o = next * 4 + c;
          from[o * 3] = x + Math.cos(a) * 0.04; from[o * 3 + 1] = y; from[o * 3 + 2] = z + Math.sin(a) * 0.04;
          speed[o * 3] = vx; speed[o * 3 + 1] = up; speed[o * 3 + 2] = vz;
          life[o * 4] = clock; life[o * 4 + 1] = Math.max(0.12, last); life[o * 4 + 2] = size; life[o * 4 + 3] = 0.35 + 0.45 * Math.random();
        }
        next = (next + 1) % GRAINS;
        until = Math.max(until, clock + last);
      }
      dirty = true;
    },
    /** Dust thrown off a wheel at x, y, z, at about `v` [x, y, z] (m/s); `big`: how many times the usual wisp. */
    spray(x, y, z, v, count = 4, big = 1) {
      for (let i = 0; i < count; i++) {
        const k = 0.35 + 0.75 * Math.random(), vy = Math.max(0.15, v[1] * k + 0.3 * (Math.random() - 0.5));
        const vx = v[0] * k + 0.35 * (Math.random() - 0.5), vz = v[2] * k + 0.35 * (Math.random() - 0.5), last = Math.min(3, (vy + Math.sqrt(vy * vy + 2 * G * 0.15)) / G);
        const px = x + 0.18 * (Math.random() - 0.5), pz = z + 0.18 * (Math.random() - 0.5), size = (0.008 + 0.03 * Math.random() ** 2) * big;
        for (let c = 0; c < 4; c++) {
          const o = next * 4 + c;
          from[o * 3] = px; from[o * 3 + 1] = y; from[o * 3 + 2] = pz;
          speed[o * 3] = vx; speed[o * 3 + 1] = vy; speed[o * 3 + 2] = vz;
          life[o * 4] = clock; life[o * 4 + 1] = last; life[o * 4 + 2] = size; life[o * 4 + 3] = 0.3 + 0.4 * Math.random();
        }
        next = (next + 1) % GRAINS;
        until = Math.max(until, clock + last);
      }
      dirty = true;
    },
    step(dt, exposure) {
      clock += dt;
      const on = clock < until;
      if (on !== mesh.isEnabled()) mesh.setEnabled(on);
      if (!on) {
        // Nothing in flight: start the clock again, while it's still exact.
        clock = until = 0;
        life.fill(0);
        return;
      }
      if (dirty) {
        dirty = false;
        mesh.updateVerticesData('position', from);
        mesh.updateVerticesData('normal', speed);
        mesh.updateVerticesData('color', life);
      }
      mat.setFloat('now', clock);
      mat.setFloat('exposure', exposure);
    },
  };
}

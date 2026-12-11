// Small clouds that come and go: snow bursting where it lands, breath on the cold air.
import { Mesh, Vector3, VertexData } from '@babylonjs/core';
import { AIR } from './air.js';
import { DEPTH, soft } from './depth.js';
import { LIGHT, outdoor } from './land.js';
import { WIND_DIR } from './wind.js';

export function createPuffs(scene, look, wind) {
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = [];
  function make(many) {
    const p = [], uv = [], ix = [];
    for (let i = 0; i < many; i++) { const s = [rnd(), rnd(), rnd()]; for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(...s); uv.push(...c); } ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
    const mesh = new Mesh('puff', scene), vd = new VertexData();
    Object.assign(vd, { positions: p, uvs: uv, indices: ix });
    vd.applyToMesh(mesh);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.material = outdoor(scene, look, 'peakPuff', `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view;
uniform mat4 viewProjection;
uniform vec3 at;
uniform vec3 go;
uniform vec3 blow;
uniform vec4 how;   // age 0..1, seconds, spread, how solid
uniform vec2 big;
varying vec2 vUv;
varying float vA;
varying vec2 vSeed;
${DEPTH}
void main() {
  float t = how.x * how.y, slow = (1.0 - exp(-4.0 * t)) / 4.0, catch_ = t - (1.0 - exp(-3.0 * t)) / 3.0;
  vec3 s = position * 2.0 - 1.0;
  vec3 p = at + go * slow * (0.4 + 0.8 * position.y) + s * how.z * (0.25 + slow * 4.0) + blow * catch_ * (0.7 + 0.5 * position.x);
  float size = mix(big.x, big.y, sqrt(how.x)) * (0.6 + 0.8 * position.z);
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]), up = vec3(view[0][1], view[1][1], view[2][1]);
  vUv = uv;
  vSeed = position.xy * 5.0;
  vA = how.w * smoothstep(0.0, 0.10, how.x) * (1.0 - how.x) * (1.0 - how.x);
  gl_Position = nearDepth(viewProjection * vec4(p + (right * uv.x + up * uv.y) * size, 1.0));
}`, `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
varying float vA;
varying vec2 vSeed;
uniform sampler2D puffTex;
${AIR}
${LIGHT}
void main() {
  float a = smoothstep(1.0, 0.0, length(vUv)) * (0.45 + 0.9 * texture2D(puffTex, vUv * 0.07 + vSeed).g) * vA;
  gl_FragColor = vec4(developed(sunlightAt(8800.0) * smoothstep(-0.045, 0.01, sunDir.y) * 0.7 + skyUp * 1.1 + skySide * 0.2), clamp(a, 0.0, 1.0));
}`, { attributes: ['position', 'uv'], uniforms: ['at', 'go', 'blow', 'how', 'big'] });
    mesh.material.backFaceCulling = false;
    mesh.material.disableDepthWrite = true;
    soft(mesh);
    mesh.setEnabled(false);
    const o = { mesh, age: 9, life: 1, how: [1, 0], go: new Vector3() };
    pool.push(o);
    return o;
  }
  const snow = [make(16), make(16), make(16)], breaths = [make(7), make(7)];
  let s = 0, b = 0;
  const blow = new Vector3();
  function set(o, at, go, life, spread, solid, from, to, drag) {
    o.age = 0; o.life = life; o.spread = spread; o.solid = solid; o.drag = drag;
    const m = o.mesh.material;
    m.setVector3('at', at.clone());
    m.setVector3('go', o.go.copyFrom(go).clone());
    m.setVector2('big', { x: from, y: to });
    o.mesh.setEnabled(true);
  }
  return {
    burst(at, v, k) { set(snow[s++ % 3], at.add(new Vector3(0, 0.03, 0)), new Vector3(v.x * 0.35, Math.abs(v.y) * 0.22 + 0.6, v.z * 0.35), 0.9 + 0.5 * k, 0.10, 0.30 + 0.3 * k, 0.03, 0.16 + 0.14 * k, 0.5); },
    breath(at, f, k) { set(breaths[b++ % 2], at, f.scale(1.1), 1.1, 0.03, 0.10 * k, 0.03, 0.17, 0.75); },
    step(dt) {
      for (const o of pool) {
        if (o.age >= o.life) { if (o.mesh.isEnabled()) o.mesh.setEnabled(false); continue; }
        o.age += dt;
        const m = o.mesh.material;
        blow.set(WIND_DIR[0], 0.02, WIND_DIR[2]).scaleInPlace(wind.speed * o.drag);
        m.setVector3('blow', blow);
        m.setVector4('how', { x: Math.min(1, o.age / o.life), y: o.life, z: o.spread, w: o.solid });
      }
    },
  };
}

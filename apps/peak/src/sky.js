// The sky dome, the sea of cloud, the snow blowing off the top, and the snow blowing past you.
import { Mesh, Vector3, VertexData } from '@babylonjs/core';
import { AIR } from './air.js';
import { DEPTH, ORDER, soft } from './depth.js';
import { LIGHT, LITE, outdoor } from './land.js';

const meshOf = (scene, name, data) => {
  const m = new Mesh(name, scene), vd = new VertexData();
  Object.assign(vd, data);
  vd.applyToMesh(m);
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true;
  return m;
};

export function createSky(scene, look) {
  // ---- the dome
  const pos = [], idx = [], A = 40, E = 24;
  for (let j = 0; j <= E; j++) for (let i = 0; i <= A; i++) {
    const e = (j / E - 0.5) * Math.PI, a = (i / A) * Math.PI * 2;
    pos.push(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    if (j < E && i < A) { const k = j * (A + 1) + i; idx.push(k, k + 1, k + A + 2, k, k + A + 2, k + A + 1); }
  }
  const dome = meshOf(scene, 'sky', { positions: pos, indices: idx });
  dome.alphaIndex = ORDER.sky;
  dome.material = outdoor(scene, look, 'peakSky', `
precision highp float;
attribute vec3 position;
uniform mat4 view;
uniform mat4 projection;
varying vec3 vD;
void main() {
  vD = position;
  vec4 p = projection * vec4(mat3(view) * position * 1000.0, 1.0);
  gl_Position = vec4(p.xy, p.w * 0.9999999, p.w);
}`, `
precision highp float;
precision highp sampler2D;
varying vec3 vD;
${AIR}
${LIGHT}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec3 d = normalize(vD);
  vec3 c = textureLod(skyTex, skyUv(d), 0.0).rgb;
  c *= 1.0 - 0.5 * inShadow(d, 330000.0) * smoothstep(0.07, -0.01, d.y);
  float away = acos(clamp(dot(d, sunDir), -1.0, 1.0));
  vec3 sun = mix(sunHigh, sunLow, 0.35);
  c += sun * (60.0 * smoothstep(0.0052, 0.0044, away) * smoothstep(-0.048, -0.040, d.y) + 0.9 * exp(-away * 34.0) + 0.16 * exp(-away * 9.0));
  gl_FragColor = vec4(developed(c) + (grain(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`);
  dome.material.backFaceCulling = false;

  // ---- the sea of cloud
  const cp = [], ci = [], CA = 168, CR = 90;
  for (let j = 0; j <= CR; j++) {
    const r = 900 * (300000 / 900) ** (j / CR);
    for (let i = 0; i <= CA; i++) {
      const a = (i / CA) * Math.PI * 2;
      cp.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      if (j < CR && i < CA) { const k = j * (CA + 1) + i; ci.push(k, k + CA + 1, k + CA + 2, k, k + CA + 2, k + 1); }
    }
  }
  const sea = meshOf(scene, 'clouds', { positions: cp, indices: ci });
  sea.alphaIndex = ORDER.cloud;
  sea.material = outdoor(scene, look, 'peakSea', `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 landAt;
varying vec3 vP;
varying float vOut;
uniform float cloudOn;
uniform sampler2D puffTex;
uniform vec2 cloudDrift;
uniform vec3 eyeAt;
uniform vec3 sunDir;
uniform vec3 skyUp;
uniform vec3 skySide;
#include<peakCloudTop>
${DEPTH}
void main() {
  float r = length(position.xz);
  vec2 m = position.xz - landAt.xz;
  float h = cloudTop(m, r) - 8848.86 - dot(m, m) / 14300000.0;
  vP = vec3(m.x, h, m.y);
  vOut = r;
  gl_Position = farDepth(viewProjection * vec4(vP + landAt, 1.0));
}`, `
precision highp float;
precision highp sampler2D;
varying vec3 vP;
varying float vOut;
uniform vec3 landAt;
${AIR}
${LIGHT}
#include<peakCloud>
void main() {
  float dist = length(vP - eyeAt), s = 50.0 + dist * 0.010;
  float h = cloudTop(vP.xz, dist);
  vec3 n = normalize(vec3(h - cloudTop(vP.xz + vec2(s, 0.0), dist), s * 0.75, h - cloudTop(vP.xz + vec2(0.0, s), dist)));
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), smoothstep(30000.0, 150000.0, dist)));
  vec3 sun = sunlightAt(6400.0);
  sun = mix(vec3(dot(sun, vec3(0.3, 0.5, 0.2))), sun, 0.72);
  float nl = dot(n, sunDir), lit = smoothstep(-0.03, 0.04, sunDir.y) * (1.0 - 0.92 * shadowAt(vP));
  vec3 look = normalize(vP - eyeAt);
  float ahead = pow(max(0.0, dot(look, sunDir)), 6.0);
  vec3 c = sun * lit * (0.16 + 0.70 * max(0.0, nl * 0.7 + 0.3)) + skyUp * (0.95 + 0.45 * n.y) + skySide * 0.16 + sun * lit * ahead * 0.30;
  // hollows lie in their own shade
#ifdef LITE
  c *= 0.62 + 0.38 * smoothstep(-260.0, 320.0, h - 5480.0 + smoothstep(2000.0, 26000.0, vP.z) * 3000.0);
#else
  c *= 0.62 + 0.38 * smoothstep(-260.0, 320.0, h - cloudTop(vP.xz, 900000.0));
#endif
  gl_FragColor = vec4(developed(withAir(c, vP)), 1.0);
}`);
  sea.material.backFaceCulling = false;
  sea.setEnabled(false);

  // ---- snow torn off the top, streaming away downwind (real wind: the jet stream, from the west)
  const quads = (n, extra) => {
    const p = [], uv = [], nn = [], id = [];
    for (let i = 0; i < n; i++) {
      const e = extra(i);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(...e.slice(0, 3)); nn.push(...e.slice(3, 6)); uv.push(x, y); }
      id.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    return { positions: p, uvs: uv, normals: nn, indices: id };
  };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const plume = meshOf(scene, 'plume', quads(LITE ? 110 : 150, () => [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()]));
  plume.material = outdoor(scene, look, 'peakPlume', `
precision highp float;
precision highp sampler2D;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform mat4 view;
uniform vec3 landAt;
uniform float time;
varying vec2 vUv;
varying float vA;
varying vec3 vC;
varying vec2 vSeed;
${AIR}
${LIGHT}
${DEPTH}
void main() {
  float t = fract(position.x + time * (0.010 + 0.004 * normal.x));
  // from along the crest, out to the east and a little south, rising then sinking
  vec3 from = mix(vec3(14.0, -16.0, -60.0), vec3(40.0, -30.0, 50.0), position.y) + vec3(0.0, -8.0, 0.0);
  if (position.y > 0.62) from = vec3(50.0 + 14.0 * position.z, -90.0 * position.z - 40.0, -120.0 - 200.0 * position.z);
  float far = 900.0 * t;
  vec3 p = from + vec3(0.93, 0.0, -0.36) * far + vec3(0.0, 0.05 * far - 0.00016 * far * far, 0.0) + (normal - 0.5) * vec3(40.0, 60.0, 90.0) * t;
  float size = 7.0 + 110.0 * sqrt(t) * t + 40.0 * t;
  vec4 w = vec4(p + landAt, 1.0);
  vec4 v = view * w;
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]), up = vec3(view[0][1], view[1][1], view[2][1]);
  w.xyz += (right * uv.x * 1.5 + up * uv.y) * size;
  vUv = uv;
  vSeed = normal.xy * 7.0 - vec2(time * 0.004, 0.0);
  // each puff lit all over alike
  vec3 sun = sunlightAt(8800.0) * smoothstep(-0.045, 0.01, sunDir.y);
  vC = developed(withAir(sun * 0.72 + skyUp * 0.9 + skySide * 0.1 + sun * pow(max(0.0, dot(normalize(p - eyeAt), sunDir)), 8.0) * 0.8, p));
  vA = smoothstep(0.0, 0.06, t) * (1.0 - t) * (1.0 - t);
  gl_Position = farDepth(viewProjection * w);
}`, `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
varying float vA;
varying vec3 vC;
varying vec2 vSeed;
uniform float wind;
uniform sampler2D puffTex;
void main() {
  float n = texture2D(puffTex, vUv * 0.10 + vSeed).r;
  gl_FragColor = vec4(vC, smoothstep(1.0, 0.1, length(vUv)) * smoothstep(0.28, 0.72, n) * vA * wind * 0.26);
}`, { attributes: ['position', 'normal', 'uv'] });
  plume.material.backFaceCulling = false;
  plume.material.disableDepthWrite = true;
  soft(plume);

  // ---- snow on the wind, all round you
  const drift = meshOf(scene, 'spindrift', quads(420, () => [rnd(), rnd(), rnd(), rnd(), rnd(), rnd()]));
  drift.material = outdoor(scene, look, 'peakDrift', `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 landAt;
uniform vec3 eyeAt;
uniform float time;
uniform float wind;
uniform float blown;
varying vec2 vUv;
varying float vA;
${DEPTH}
void main() {
  vec3 dir = normalize(vec3(0.93, 0.02, -0.36));
  vec3 eye = eyeAt + landAt, box = vec3(12.0, 1.6, 12.0);
  eye.y -= 0.75;
  vec3 drift = dir * blown * (0.62 + 0.45 * normal.x) + vec3(0.0, sin(time * 1.3 + normal.y * 30.0) * 0.25 - time * 0.25, sin(time * 1.9 + normal.z * 40.0) * 0.3);
  vec3 rel = mod(position * box * 2.0 + drift - eye, box * 2.0) - box;
  float d = length(rel);
  vec3 side = normalize(cross(rel, dir) + vec3(0.0, 1e-4, 0.0));
  // never thinner than a few pixels: fainter instead
  float wide = max(0.0035 + 0.005 * normal.z, d * 0.0021), dim = (0.0035 + 0.005 * normal.z) / wide;
  vec3 p = eye + rel + dir * uv.x * (0.012 + 0.035 * normal.y) + side * uv.y * wide;
  vUv = uv;
  vA = dim * smoothstep(0.7, 1.8, d) * smoothstep(12.0, 6.0, d) * smoothstep(0.22, -0.15, rel.y / d) * wind;
  gl_Position = nearDepth(viewProjection * vec4(p, 1.0));
}`, `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
varying float vA;
${AIR}
${LIGHT}
void main() {
  float a = smoothstep(1.0, 0.0, abs(vUv.x)) * smoothstep(1.0, 0.2, abs(vUv.y)) * vA * 0.34;
  gl_FragColor = vec4(developed(sunlightAt(8800.0) * smoothstep(-0.045, 0.01, sunDir.y) * 0.8 + skyUp * 1.2 + skySide * 0.2), a);
}`, { attributes: ['position', 'normal', 'uv'] });
  drift.material.backFaceCulling = false;
  drift.material.disableDepthWrite = true;
  soft(drift);

  return { dome, sea, plume, drift };
}

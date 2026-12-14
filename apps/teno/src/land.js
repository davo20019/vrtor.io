// The valley: the ground (near and far grids from assets-src/teno/prepare_terrain.py), the lakes over it and the sky.
import { Effect, Mesh, MeshBuilder, Texture, VertexData, Vector3, Vector4 } from '@babylonjs/core';
import { shaderMaterial } from './shade.js';
import { fetchBuffer, fetchImage } from './net.js';

const BASE = import.meta.env.BASE_URL;

Effect.ShadersStore.tenoLandVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 viewProjection;
uniform vec4 uvMap;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vPos = position;
  vNormal = normal;
  vUv = vec2((position.x - uvMap.x) * uvMap.z, 1.0 - (position.z - uvMap.y) * uvMap.w);
  gl_Position = viewProjection * vec4(position, 1.0);
  #include<tenoDepth>
}`;

Effect.ShadersStore.tenoLandFragmentShader = `
precision highp float;
#include<tenoLight>
uniform sampler2D colours;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vec3 n = normalize(vNormal);
  vec3 a = pow(texture2D(colours, vUv).rgb, vec3(2.2));
  // Snow is brighter than the photo-free colour map can say, and shines a little.
  float snow = smoothstep(0.55, 0.75, a.r) * smoothstep(0.55, 0.75, a.b);
  // The volcanoes' snow and ice in 1519, at the end of the wet season and in the Little Ice Age: down to about
  // 4,300 m (2,050 m over the lake), less on steep rock. Their glaciers have since shrunk to almost nothing.
  float hN = fract(sin(dot(floor(vPos.xz / 90.0), vec2(12.9898, 78.233))) * 43758.5453);
  float iceLine = 2050.0 + (hN - 0.5) * 220.0;
  float ice = smoothstep(iceLine, iceLine + 140.0, vPos.y) * smoothstep(0.35, 0.6, n.y);
  snow = max(snow, ice);
  a = mix(a, vec3(0.82, 0.84, 0.88), ice);
  a *= 0.92;
  vec3 c = lit(a, n, 1.0);
  c += snow * sunColor * pow(max(dot(reflect(normalize(vPos - eye), n), sunDir), 0.0), 12.0) * 0.15;
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

/** Heights (m above the Laguna de Mexico) of a grid from site.json, as a sampler f(x, z). */
function sampler(info, h) {
  const n = info.n + 1, cell = info.size / info.n;
  return (x, z) => {
    const u = Math.max(0, Math.min(n - 1.001, (x - info.x0) / cell)), v = Math.max(0, Math.min(n - 1.001, (z - info.z0) / cell));
    const i = Math.floor(u), j = Math.floor(v), tu = u - i, tv = v - j, H = (r, c) => h[r * n + c];
    return (H(j, i) * (1 - tu) + H(j, i + 1) * tu) * (1 - tv) + (H(j + 1, i) * (1 - tu) + H(j + 1, i + 1) * tu) * tv;
  };
}

/**
 * The ground as chunks of grid, each its own mesh so the ones behind you aren't drawn. Triangles wholly under the
 * water are left out (the water is opaque); `skip(x, z)` leaves out triangles another grid draws.
 */
function grid(scene, name, info, h, levelAt, skip, chunks = 8, image = null, dy = 0) {
  const n = info.n, N = n + 1, cell = info.size / n;
  const at = (i, j) => h[j * N + i];
  const nrm = (i, j) => {
    const l = at(Math.max(0, i - 1), j), r = at(Math.min(n, i + 1), j), d = at(i, Math.max(0, j - 1)), u = at(i, Math.min(n, j + 1));
    const nx = -(r - l) / (2 * cell), nz = -(u - d) / (2 * cell), L = Math.hypot(nx, 1, nz);
    return [nx / L, 1 / L, nz / L];
  };
  const mat = shaderMaterial(scene, `land-${name}`, { vertex: 'tenoLand', fragment: 'tenoLand' }, { uniforms: ['uvMap'], samplers: ['colours'] });
  const tex = new Texture(image, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE, null, null, null, false, '.webp');
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  mat.setTexture('colours', tex);
  mat.setVector4('uvMap', new Vector4(info.x0, info.z0, 1 / info.size, 1 / info.size));
  const meshes = [];
  const per = Math.ceil(n / chunks);
  // One chunk at `step` cells to a triangle pair; coarser ones get a skirt hanging down round their edge, so no gap
  // opens where they meet a finer neighbour.
  const chunk = (ci, cj, step) => {
    const i0 = ci * per, j0 = cj * per, i1 = Math.min(n, i0 + per), j1 = Math.min(n, j0 + per);
    const pos = [], nor = [], ind = [], map = new Map();
    const vert = (i, j, drop = 0) => {
      const k = (j * N + i) * 2 + (drop ? 1 : 0);
      let v = map.get(k);
      if (v === undefined) {
        v = pos.length / 3; map.set(k, v);
        pos.push(info.x0 + i * cell, at(i, j) + dy - drop, info.z0 + j * cell); nor.push(...nrm(i, j));
      }
      return v;
    };
    const kept = new Set();
    for (let j = j0; j < j1; j += step) for (let i = i0; i < i1; i += step) {
      const ib = Math.min(i1, i + step), jb = Math.min(j1, j + step);
      const x = info.x0 + ((i + ib) / 2) * cell, z = info.z0 + ((j + jb) / 2) * cell;
      if (skip?.(x, z)) continue;
      const lv = levelAt(x, z);
      const wet = (a, b) => at(a, b) < lv - 0.25;
      if (wet(i, j) && wet(ib, j) && wet(i, jb) && wet(ib, jb)) continue;
      const a = vert(i, j), b = vert(ib, j), c = vert(ib, jb), d = vert(i, jb);
      // Counter-clockwise seen from above (Babylon's front, left-handed).
      ind.push(a, b, c, a, c, d);
      kept.add(`${i},${j}`);
    }
    if (step > 1) {
      const S = 40 * step;
      for (let j = j0; j < j1; j += step) for (let i = i0; i < i1; i += step) {
        if (!kept.has(`${i},${j}`)) continue;
        const ib = Math.min(i1, i + step), jb = Math.min(j1, j + step);
        const edge = (p, q) => { const a = vert(...p), b = vert(...q), c = vert(...q, S), d = vert(...p, S); ind.push(a, d, c, a, c, b, a, b, c, a, c, d); };
        if (j === j0) edge([i, j], [ib, j]);
        if (jb === j1) edge([i, jb], [ib, jb]);
        if (i === i0) edge([i, j], [i, jb]);
        if (ib === i1) edge([ib, j], [ib, jb]);
      }
    }
    if (!ind.length) return null;
    const m = new Mesh(`land-${name}-${ci}-${cj}${step > 1 ? `-s${step}` : ''}`, scene), vd = new VertexData();
    Object.assign(vd, { positions: pos, normals: nor, indices: ind }); vd.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.renderingGroupId = 1; m.freezeWorldMatrix();
    m.alwaysSelectAsActiveMesh = false;
    return m;
  };
  const span = per * cell;
  for (let cj = 0; cj < chunks; cj++) for (let ci = 0; ci < chunks; ci++) {
    const m = chunk(ci, cj, 1);
    if (!m) continue;
    // Farther than a chunk and a half: every other node; farther than three: every fourth.
    const m2 = chunk(ci, cj, 2), m4 = chunk(ci, cj, 4);
    if (m2) m.addLODLevel(span * 1.5, m2);
    if (m4) m.addLODLevel(span * 3, m4);
    meshes.push(m);
  }
  return meshes;
}

export async function buildLand(scene, track) {
  const info = await (await fetch(`${BASE}site/site.json`)).json();
  const [farBuf, nearBuf, farImg, nearImg] = await Promise.all([
    fetchBuffer(`${BASE}site/far.bin.gz`, track), fetchBuffer(`${BASE}site/near.bin.gz`, track),
    fetchImage(`${BASE}site/far.webp`, track), fetchImage(`${BASE}site/near.webp`, track),
  ]);
  // Heights in decimetres, each row stored as differences from the node before.
  const dm = (buf) => {
    const d = new Int16Array(buf), n = Math.round(Math.sqrt(d.length)), out = new Float32Array(d.length);
    for (let j = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++) { v += d[j * n + i]; out[j * n + i] = v / 10; } }
    return out;
  };
  const far = dm(farBuf), near = dm(nearBuf);
  const farAt = sampler(info.far, far), nearAt = sampler(info.near, near);
  const nf = info.near, margin = 2 * (nf.size / nf.n);
  const inNear = (x, z) => x > nf.x0 + margin && x < nf.x0 + nf.size - margin && z > nf.z0 + margin && z < nf.z0 + nf.size - margin;
  const heightAt = (x, z) => (inNear(x, z) ? nearAt(x, z) : farAt(x, z));
  // Lakes: read the lake map so the ground knows which water is over it.
  const lakes = await Promise.all([loadMask('lakes-near.png'), loadMask('lakes-far.png')]);
  const LEVELS = [0, info.levels['1'], info.levels['2'], info.levels['3'], info.levels['4']];
  const maskAt = (m, g, x, z) => {
    const u = Math.max(0, Math.min(m.w - 1, Math.floor(((x - g.x0) / g.size) * m.w))), v = Math.max(0, Math.min(m.h - 1, Math.floor((1 - (z - g.z0) / g.size) * m.h)));
    return m.data[(v * m.w + u) * 4];
  };
  const lakeAt = (x, z) => Math.round((inNear(x, z) ? maskAt(lakes[0], info.near, x, z) : maskAt(lakes[1], info.far, x, z)) / 50);
  const levelAt = (x, z) => LEVELS[lakeAt(x, z)] ?? 0;
  const ground = [
    ...grid(scene, 'near', info.near, near, levelAt, null, 8, nearImg),
    // The far grid's edge overlaps the near one by a cell, under it, so no seam shows.
    ...grid(scene, 'far', info.far, far, levelAt, (x, z) => inNear(x, z), 8, farImg, -0.4),
  ];
  // (Where the near grid ends, its edge sits a hair above the far one's: the far one is laid 0.4 m lower.)
  const water = buildWater(scene, info, LEVELS);
  const sky = buildSky(scene);
  return { info, heightAt, levelAt, lakeAt, ground, water, sky, levels: LEVELS };
}

async function loadMask(file) {
  const img = new Image();
  img.src = `${BASE}site/${file}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return { w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
}

// --- The lakes: a disc of rings round the eye, out to the horizon, each vertex at its lake's level. ---
Effect.ShadersStore.tenoWaterVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 centre;
uniform sampler2D nearMask;
uniform sampler2D farMask;
uniform vec4 nearMap;
uniform vec4 farMap;
uniform float levels[5];
varying vec3 vPos;
varying vec2 vLake;
float levelOf(float id) {
  float l = levels[0];
  if (id > 0.5) l = levels[1];
  if (id > 1.5) l = levels[2];
  if (id > 2.5) l = levels[3];
  if (id > 3.5) l = levels[4];
  return l;
}
void main() {
  vec3 p = vec3(position.x + centre.x, 0.0, position.z + centre.z);
  vec2 un = vec2((p.x - nearMap.x) / nearMap.z, 1.0 - (p.z - nearMap.y) / nearMap.z);
  vec2 uf = vec2((p.x - farMap.x) / farMap.z, 1.0 - (p.z - farMap.y) / farMap.z);
  bool inNear = un.x > 0.002 && un.x < 0.998 && un.y > 0.002 && un.y < 0.998;
  vec4 m = inNear ? texture2D(nearMask, un) : texture2D(farMask, uf);
  // Nearest-texel lake id, so a vertex takes one lake's level, not a blend of two.
  vec4 mn = inNear ? texture2D(nearMask, (floor(un * 1024.0) + 0.5) / 1024.0) : texture2D(farMask, (floor(uf * 512.0) + 0.5) / 512.0);
  float id = floor(mn.r * 255.0 / 50.0 + 0.5);
  p.y = levelOf(id);
  vPos = p;
  vLake = vec2(id, m.g * 255.0 * 4.0);
  gl_Position = viewProjection * vec4(p, 1.0);
  #include<tenoDepth>
}`;

Effect.ShadersStore.tenoWaterFragmentShader = `
precision highp float;
#include<tenoLight>
varying vec3 vPos;
varying vec2 vLake;
float wave(vec2 p, vec2 d, float k, float s) { return sin(dot(p, d) * k + time * s); }
void main() {
  vec3 v = vPos - eye;
  float dist = length(v);
  vec3 view = v / max(dist, 1e-3);
  // Ripples: a few small wind waves, faded out with distance before they're finer than a pixel (they'd sparkle).
  vec2 p = vPos.xz;
  float near = 1.0 - smoothstep(25.0, 260.0, dist);
  float mid = 1.0 - smoothstep(200.0, 2500.0, dist);
  vec2 g = vec2(0.0);
  // A calm dawn: catspaws of wind, not a swell.
  float gust = 0.55 + 0.45 * sin(p.x * 0.013 + time * 0.11) * sin(p.y * 0.017 - time * 0.07);
  g += vec2(0.81, 0.59) * cos(dot(p, vec2(0.81, 0.59)) * 1.9 + time * 1.7) * 0.018 * near * gust;
  g += vec2(-0.35, 0.94) * cos(dot(p, vec2(-0.35, 0.94)) * 2.9 + time * 2.1) * 0.013 * near * gust;
  g += vec2(0.97, -0.24) * cos(dot(p, vec2(0.97, -0.24)) * 4.7 + time * 2.6) * 0.009 * near;
  g += vec2(0.28, -0.96) * cos(dot(p, vec2(0.28, -0.96)) * 3.6 + time * 2.3) * 0.010 * near * (1.0 - gust);
  g += vec2(0.6, 0.8) * cos(dot(p, vec2(0.6, 0.8)) * 0.37 + time * 0.7) * 0.012 * mid;
  g += vec2(-0.8, 0.6) * cos(dot(p, vec2(-0.8, 0.6)) * 0.53 + time * 0.9) * 0.009 * mid;
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 r = reflect(view, n);
  r.y = abs(r.y);
  float cosi = max(dot(-view, n), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  // The lakes' own colour: the fresh Laguna de Mexico greener, salt Texcoco greyer and browner, shallows muddier.
  float id = vLake.x;
  vec3 body = id > 1.5 && id < 2.5 ? vec3(0.085, 0.085, 0.06) : vec3(0.05, 0.08, 0.065);
  float shallow = 1.0 - smoothstep(10.0, 400.0, vLake.y);
  body = mix(body, vec3(0.11, 0.1, 0.065), shallow * 0.6);
  vec3 lightOnBody = body * (skyLight + sunColor * max(sunDir.y, 0.0) * 0.6);
  vec3 c = mix(lightOnBody, skyColour(r), fres);
  float spec = pow(max(dot(r, sunDir), 0.0), mix(60.0, 600.0, near)) * smoothstep(-0.02, 0.04, sunDir.y);
  c += sunColor * spec * mix(1.5, 6.0, near);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

function buildWater(scene, info, LEVELS) {
  const pos = [], ind = [], SEG = 72;
  const rings = [0];
  for (let r = 0.5; r < 90000; r *= 1.13) rings.push(r);
  rings.forEach((r) => { for (let k = 0; k < SEG; k++) { const a = (2 * Math.PI * k) / SEG; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < SEG; k++) {
    const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG), c = (i + 1) * SEG + ((k + 1) % SEG), d = (i + 1) * SEG + k;
    // Seen from above, counter-clockwise: angle grows anticlockwise in x-z, rings outward.
    ind.push(a, d, c, a, c, b);
  }
  const m = new Mesh('lakes', scene), vd = new VertexData();
  Object.assign(vd, { positions: pos, indices: ind }); vd.applyToMesh(m);
  const mat = shaderMaterial(scene, 'lakes', { vertex: 'tenoWater', fragment: 'tenoWater' }, {
    attributes: ['position'], uniforms: ['centre', 'nearMap', 'farMap', 'levels'], samplers: ['nearMask', 'farMask'],
  });
  const load = (f) => { const t = new Texture(`${BASE}site/${f}`, scene, true, true, Texture.BILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t; };
  mat.setTexture('nearMask', load('lakes-near.png'));
  mat.setTexture('farMask', load('lakes-far.png'));
  mat.setVector4('nearMap', new Vector4(info.near.x0, info.near.z0, info.near.size, 0));
  mat.setVector4('farMap', new Vector4(info.far.x0, info.far.z0, info.far.size, 0));
  mat.setFloats('levels', LEVELS);
  mat.backFaceCulling = false;
  m.material = mat; m.isPickable = false; m.renderingGroupId = 1;
  m.alwaysSelectAsActiveMesh = true;
  const centre = new Vector3();
  scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera;
    if (!cam) return;
    const e = cam.globalPosition;
    centre.set(e.x, 0, e.z);
    mat.setVector3('centre', centre);
  });
  return m;
}

// --- The sky: a dome drawn first, behind everything, with the same colours the haze and the water use. ---
Effect.ShadersStore.tenoSkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}`;
Effect.ShadersStore.tenoSkyFragmentShader = `
precision highp float;
#include<tenoLight>
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyColour(vec3(d.x, max(d.y, 0.0), d.z));
  gl_FragColor = vec4(finish(c), 1.0);
}`;

function buildSky(scene) {
  const dome = MeshBuilder.CreateSphere('sky', { diameter: 2, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = shaderMaterial(scene, 'sky', { vertex: 'tenoSky', fragment: 'tenoSky' }, { attributes: ['position'] });
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  dome.material = mat; dome.infiniteDistance = true; dome.isPickable = false; dome.renderingGroupId = 0;
  dome.scaling.setAll(150000);
  dome.alwaysSelectAsActiveMesh = true;
  return dome;
}

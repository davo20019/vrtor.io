// Every building within 1.2 km of the landing, from swisstopo's swissBUILDINGS3D
// (scripts/prepare-jump-buildings.py). Roofs take the aerial photo straight above them, so tiles,
// skylights and solar panels show; walls are plaster, lit by the sun.
// The survey has no windows, so the walls are given them, worked out as they're drawn: each flat stretch of wall is found
// (walls.js), and filled with as many windows as fit, a floor every three metres, with shutters on the houses, timber
// upper floors on some, shopfronts below, and shade under the eaves. Their number and place are a guess; the walls,
// heights and roofs are not.
// Drawn with the terrain (logarithmic depth, the same air), so hills and houses hide each other correctly.
import { Effect, Mesh, ShaderMaterial, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, SOFT, bindAir } from './air.js';
import { SHADE_EXTENT } from './clouds.js';
import { findWalls } from './walls.js';

const BASE = import.meta.env.BASE_URL;

Effect.ShadersStore.buildingsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec4 wall;   // along it in windows, height above its foot (m), its own height, how many windows
attribute vec2 house;  // a number of its own 0..1, its footprint (m)
uniform mat4 viewProjection;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec4 vWall;
varying vec2 vHouse;
varying float vFragmentDepth;
void main() {
  vPos = position;
  vNormal = normal;
  vColor = color.rgb;
  vWall = wall;
  vHouse = house;
  gl_Position = viewProjection * vec4(position, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;

Effect.ShadersStore.buildingsFragmentShader = `
#extension GL_OES_standard_derivatives : enable
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec4 vWall;
varying vec2 vHouse;
varying float vFragmentDepth;
uniform float logDepth;
uniform float nearExtent;
uniform float farExtent;
uniform sampler2D nearPhoto;
uniform sampler2D farPhoto;
uniform sampler2D shade;
// 1 inside [a, b], its edges a pixel (w) soft.
float span(float x, float a, float b, float w) {
  return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x);
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 color;
  vec2 xz = vPos.xz;
  if (n.y > 0.35) {
    // Roof: the photo above it (it already holds the day's light and shade).
    bool near = abs(xz.x) < nearExtent * 0.5 && abs(xz.y) < nearExtent * 0.5;
    vec2 uv = near ? vec2(xz.x / nearExtent + 0.5, 0.5 - xz.y / nearExtent) : vec2(xz.x / farExtent + 0.5, 0.5 - xz.y / farExtent);
    vec3 a = texture2D(nearPhoto, uv, ${SOFT}).rgb, b = texture2D(farPhoto, uv, ${SOFT}).rgb;
    color = near ? a : b;
    color = mix(color, sqrt(color), 0.1);
  } else {
    float h = vWall.y;
    float tall = vWall.z;
    float seed = vHouse.x;
    bool house = vHouse.y < 22.0;
    vec3 plaster = vColor * mix(vec3(1.0), vec3(1.04, 1.0, 0.93), fract(seed * 7.3));
    color = plaster;
    // Timber from the first floor up, on some of the houses.
    float timber = house ? step(fract(seed * 13.7), 0.42) * smoothstep(2.75, 2.85, h) : 0.0;
    float d = length(eye - vPos);
    float board = 0.9 + 0.1 * step(0.12, fract(h * 5.5)) * (1.0 - smoothstep(15.0, 60.0, d));
    color = mix(color, mix(vec3(0.36, 0.23, 0.14), vec3(0.47, 0.33, 0.21), fract(seed * 31.0)) * board, timber);
    vec2 px = vec2(fwidth(vWall.x), fwidth(h / 3.0));
    float seen = 1.0 - smoothstep(0.35, 0.75, max(px.x, px.y));
    // (Church towers and the like are left plain.)
    if (vWall.w > 0.5 && tall > 2.6 && tall < vHouse.y * 1.4 + 7.0) {
      float col = fract(vWall.x), id = floor(vWall.x);
      float floorAt = h / 3.0, row = fract(floorAt), level = floor(floorAt);
      float fits = step((level + 0.88) * 3.0, tall);
      float lot = fract(sin(id * 12.99 + level * 78.2 + seed * 437.0) * 43758.5);
      bool shop = level < 0.5 && !house;
      float w = shop ? 0.40 : 0.21, lo = shop ? 0.06 : 0.31, hi = shop ? 0.86 : 0.80;
      // A door now and then.
      if (house && level < 0.5 && lot < 0.12) lo = 0.02;
      float frame = span(col, 0.5 - w - 0.035, 0.5 + w + 0.035, px.x * 0.7) * span(row, lo - 0.03, hi + 0.03, px.y * 0.7);
      float glass = span(col, 0.5 - w, 0.5 + w, px.x * 0.7) * span(row, lo, hi, px.y * 0.7);
      // The bar down the middle.
      glass *= 1.0 - 0.9 * span(col, 0.485, 0.515, px.x * 0.7) * (1.0 - smoothstep(0.03, 0.12, px.x));
      float shut = house ? step(fract(seed * 5.1), 0.6) * (span(col, 0.5 - w * 1.95, 0.5 - w - 0.04, px.x * 0.7) + span(col, 0.5 + w + 0.04, 0.5 + w * 1.95, px.x * 0.7)) * span(row, lo, hi, px.y * 0.7) : 0.0;
      // Shutters are green, or brown, or red.
      vec3 paint = fract(seed * 3.3) < 0.45 ? vec3(0.17, 0.30, 0.20) : fract(seed * 3.3) < 0.75 ? vec3(0.31, 0.20, 0.13) : vec3(0.42, 0.15, 0.12);
      if (shop) shut = 0.0;
      // Glass mirrors what is opposite: sky from above, dark rooms and trees from the street.
      vec3 look = reflect(normalize(vPos - eye), n);
      vec3 pane = mix(vec3(0.10, 0.12, 0.14), vec3(0.46, 0.56, 0.68), smoothstep(-0.15, 0.5, look.y) * 0.65 + 0.12 * lot);
      vec3 with = color;
      with = mix(with, paint, shut * fits);
      with = mix(with, vec3(0.86, 0.85, 0.82), frame * fits);
      with = mix(with, pane, glass * fits);
      // Balconies: a rail along the upper floors of some.
      float rail = (fract(seed * 9.1) < (house ? 0.4 : 0.55) && level > 0.5) ? span(row, 0.0, 0.30, px.y * 0.7) * fits : 0.0;
      vec3 railing = house ? vec3(0.30, 0.19, 0.11) : vec3(0.60, 0.60, 0.58);
      with = mix(with, railing * (0.85 + 0.15 * step(0.5, fract(col * 9.0))), rail * 0.85);
      // Too far off to make out, they're a darker wall.
      color = mix(mix(color, color * 0.84 + vec3(0.01, 0.015, 0.02), fits), with, seen);
    }
    // Grubby at the foot, shaded under the eaves.
    color *= 0.80 + 0.20 * smoothstep(0.0, 1.6, h);
    color *= 0.70 + 0.30 * smoothstep(0.1, 1.3, tall - h);
    float lit = max(dot(n, sunDir), 0.0);
    vec3 light = vec3(0.60, 0.645, 0.70) + vec3(0.62, 0.57, 0.48) * lit + 0.06 * n.y;
    color *= light;
  }
  vec2 cu = vec2(xz.x / ${SHADE_EXTENT}.0 + 0.5, xz.y / ${SHADE_EXTENT}.0 + 0.5);
  color *= mix(vec3(1.0), vec3(0.60, 0.64, 0.71), min(texture2D(shade, cu).r, 1.0));
  gl_FragColor = vec4(throughAir(color, vPos), 1.0);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

export async function buildBuildings(scene, terrain) {
  const [meta, buffer] = await Promise.all([
    fetch(`${BASE}terrain/buildings.json`).then((r) => r.json()),
    fetch(`${BASE}terrain/buildings.bin`).then((r) => {
      if (!r.ok) throw new Error('The buildings could not load.');
      return r.arrayBuffer();
    }),
  ]);
  const v = meta.vertices;
  const raw = new Int16Array(buffer, 0, v * 4);
  const positions = new Float32Array(v * 3);
  for (let i = 0; i < v; i++) {
    positions[i * 3] = raw[i * 4] / 10;
    positions[i * 3 + 1] = raw[i * 4 + 1] / 10;
    positions[i * 3 + 2] = raw[i * 4 + 2] / 10;
  }
  const rgba = new Uint8Array(buffer, v * 8, v * 4);
  const parts = findWalls(positions, rgba, new Uint32Array(buffer, v * 12, meta.triangles * 3), terrain.groundAt);
  const near = terrain.meta.levels.find((l) => l.name === 'l0');
  const far = terrain.meta.levels.find((l) => l.name === 'l1');
  const mat = new ShaderMaterial('buildings', scene, { vertex: 'buildings', fragment: 'buildings' }, {
    attributes: ['position', 'normal', 'color', 'wall', 'house'],
    uniforms: ['viewProjection', 'nearExtent', 'farExtent', ...AIR_UNIFORMS],
    samplers: ['nearPhoto', 'farPhoto', 'shade'],
  });
  mat.backFaceCulling = false;
  mat.setTexture('nearPhoto', terrain.textures.l0);
  mat.setTexture('farPhoto', terrain.textures.l1);
  mat.setFloat('nearExtent', near.extent);
  mat.setFloat('farExtent', far.extent);
  bindAir(mat, scene);
  const meshes = parts.map((part, i) => {
    const mesh = new Mesh(`terrain-buildings-${i}`, scene);
    const data = new VertexData();
    data.positions = part.positions;
    data.normals = part.normals;
    data.colors = part.colors;
    data.indices = part.indices;
    data.applyToMesh(mesh);
    mesh.setVerticesData('wall', part.wall, false, 4);
    mesh.setVerticesData('house', part.house, false, 2);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    mesh.freezeWorldMatrix();
    return mesh;
  });
  return { meshes, count: meta.buildings, setShade: (texture) => mat.setTexture('shade', texture) };
}

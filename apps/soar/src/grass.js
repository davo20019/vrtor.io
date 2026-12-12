// Blades of grass round your feet when you stand on a meadow or come in low to land: each takes its colour from the aerial
// photo under it, so they grow out of the picture, and only where it is green. An alpine meadow in summer, ankle high.
// Drawn in small squares, each lying on the ground's heights at its corners.
import { Effect, Matrix, Mesh, ShaderMaterial, Vector4, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, bindAir } from './air.js';

const REACH = 3;          // squares out from yours
const SQUARE = 1.8;       // metres a side
const BLADES = 1450;      // a square
const SHOW_BELOW = 9;    // metres up

Effect.ShadersStore.soarGrassVertexShader = `
precision highp float;
attribute vec3 position;   // in the square: 0..1 across, and the blade's height
attribute vec4 bend;       // which way it leans (x, z), its breadth's way (x, z)
attribute vec4 tile;       // the square's corner (x, z), its size, unused
attribute vec4 corners;    // the ground's height at the four corners
uniform mat4 viewProjection;
uniform vec3 eyeAt;
uniform float time;
uniform vec4 uvMap;
uniform sampler2D photo;
varying vec3 vColor;
varying float vFragmentDepth;
void main() {
  vec2 at = tile.xy + position.xz * tile.z;
  float y = mix(mix(corners.x, corners.y, position.x), mix(corners.z, corners.w, position.x), position.z);
  vec3 ground = textureLod(photo, clamp(vec2((at.x - uvMap.x) * uvMap.z, 1.0 - (at.y - uvMap.y) * uvMap.w), 0.0, 1.0), 1.0).rgb;
  ground = mix(ground, sqrt(max(ground, 0.0)), 0.16);
  float green = smoothstep(0.0, 0.04, ground.g - max(ground.r, ground.b));
  float d = distance(eyeAt, vec3(at.x, y, at.y));
  // Broad tufts with a few taller seed stalks and shorter grass in between.
  float tuft = 0.84 + 0.25*sin(dot(at, vec2(3.2, 4.1))) * sin(dot(at, vec2(6.4, -2.7)));
  float grow = green * tuft * (1.0 - smoothstep(4.5, 8.0, d));
  float tip = step(0.001, position.y);
  float sway = tip * 0.012 * sin(time * 2.1 + at.x * 1.3 + at.y * 0.9);
  vec3 p = vec3(at.x, y - 0.004, at.y);
  p.xz += bend.zw * (1.0 - tip) * mix(1.0, 2.4, smoothstep(2.0, 7.0, d)) * grow;
  p += vec3(bend.x + sway, position.y, bend.y + sway * 0.6) * grow * tip;
  vColor = mix(ground * 0.8, ground * vec3(1.68, 1.78, 1.14), tip * (0.6 + 0.4 * fract(bend.x * 91.0)));
  gl_Position = viewProjection * vec4(p, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.soarGrassFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
uniform float logDepth;
varying vec3 vColor;
varying float vFragmentDepth;
void main() {
  gl_FragColor = vec4(mix(vColor, sqrt(max(vColor, 0.0)), 0.16), 1.0);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

export function createGrass(scene, terrain) {
  const cell = SQUARE;
  const positions = new Float32Array(BLADES * 9), bend = new Float32Array(BLADES * 12), index = new Uint16Array(BLADES * 3);
  for (let i = 0; i < BLADES; i++) {
    const x = Math.random(), z = Math.random(), h = 0.07 + 0.16 * Math.random() ** 1.6;
    const a = Math.random() * 6.283, b = Math.random() * 6.283, lean = h * (0.2 + 0.5 * Math.random()), w = 0.005 + 0.005 * Math.random();
    for (let k = 0; k < 3; k++) {
      positions.set([x, k === 2 ? h : 0, z], i * 9 + k * 3);
      const s = k === 0 ? -w : k === 1 ? w : 0;
      bend.set([Math.cos(a) * lean, Math.sin(a) * lean, Math.cos(b) * s, Math.sin(b) * s], i * 12 + k * 4);
      index[i * 3 + k] = i * 3 + k;
    }
  }
  const mesh = new Mesh('terrain-grass', scene);
  const data = new VertexData();
  data.positions = positions;
  data.indices = index;
  data.applyToMesh(mesh);
  mesh.setVerticesData('bend', bend, false, 4);
  const side = REACH * 2 + 1, count = side * side;
  const matrices = new Float32Array(count * 16), tile = new Float32Array(count * 4), corners = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) Matrix.IdentityReadOnly.copyToArray(matrices, i * 16);
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
  mesh.thinInstanceSetBuffer('tile', tile, 4, false);
  mesh.thinInstanceSetBuffer('corners', corners, 4, false);
  const mat = new ShaderMaterial('grass', scene, { vertex: 'soarGrass', fragment: 'soarGrass' }, {
    attributes: ['position', 'bend', 'tile', 'corners'], uniforms: ['viewProjection', 'eyeAt', 'time', 'uvMap', ...AIR_UNIFORMS], samplers: ['photo'],
  });
  mat.backFaceCulling = false;
  let at = null;
  bindAir(mat, scene, (effect) => {
    if (at) effect.setVector3('eyeAt', at);
    effect.setFloat('time', terrain.clock.time);
  });
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.renderingGroupId = 1;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  let placed = '';
  let bound = null;
  return {
    mesh,
    update(eye, agl) {
      // The photo of the tile you're over (only near tiles have one fine enough).
      const t = agl < SHOW_BELOW ? terrain.tileAt(eye.x, eye.z) : null;
      const on = !!t?.own;
      if (mesh.isEnabled() !== on) mesh.setEnabled(on);
      if (!on) return;
      at = eye;
      if (bound !== t.own.photo) {
        bound = t.own.photo;
        mat.setTexture('photo', t.own.photo);
        mat.setVector4('uvMap', new Vector4(t.x0, t.z0, 1 / t.size, 1 / t.size));
      }
      const cx = Math.floor(eye.x / cell), cz = Math.floor(eye.z / cell);
      if (placed === `${cx}:${cz}`) return;
      placed = `${cx}:${cz}`;
      for (let i = 0; i < count; i++) {
        const x = (cx + (i % side) - REACH) * cell, z = (cz + Math.floor(i / side) - REACH) * cell;
        tile.set([x, z, cell, 0], i * 4);
        corners.set([terrain.groundAt(x, z), terrain.groundAt(x + cell, z), terrain.groundAt(x, z + cell), terrain.groundAt(x + cell, z + cell)], i * 4);
      }
      mesh.thinInstanceBufferUpdated('tile');
      mesh.thinInstanceBufferUpdated('corners');
    },
  };
}

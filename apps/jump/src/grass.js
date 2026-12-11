// Blades of grass round your feet, for the last metres and after: each takes its colour from the aerial photo under it, so
// they grow out of the picture, and only where it is green. Drawn in squares the size of the terrain's own cells, so they
// stand on it.
import { Effect, Matrix, Mesh, ShaderMaterial, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, bindAir } from './air.js';

const REACH = 2;          // squares out from yours
const BLADES = 2200;      // a square
const SHOW_BELOW = 14;    // metres up

Effect.ShadersStore.jumpGrassVertexShader = `
precision highp float;
attribute vec3 position;   // in the square: 0..1 across, and the blade's height
attribute vec4 bend;       // which way it leans (x, z), its breadth's way (x, z)
attribute vec4 tile;       // the square's corner (x, z), its size, unused
attribute vec4 corners;    // the ground's height at the four corners
uniform mat4 viewProjection;
uniform vec3 eyeAt;
uniform float time;
uniform float extent;
uniform sampler2D photo;
varying vec3 vColor;
varying float vFragmentDepth;
void main() {
  vec2 at = tile.xy + position.xz * tile.z;
  float y = mix(mix(corners.x, corners.y, position.x), mix(corners.z, corners.w, position.x), position.z);
  vec3 ground = textureLod(photo, vec2(at.x / extent + 0.5, 0.5 - at.y / extent), 1.0).rgb;
  float green = smoothstep(0.02, 0.07, ground.g - max(ground.r, ground.b));
  float d = distance(eyeAt, vec3(at.x, y, at.y));
  float grow = green * (1.0 - smoothstep(4.5, 8.0, d));
  float tip = step(0.001, position.y);
  float sway = tip * 0.012 * sin(time * 2.1 + at.x * 1.3 + at.y * 0.9);
  vec3 p = vec3(at.x, y - 0.004, at.y);
  p.xz += bend.zw * (1.0 - tip) * mix(1.0, 2.4, smoothstep(2.0, 7.0, d)) * grow;
  p += vec3(bend.x + sway, position.y, bend.y + sway * 0.6) * grow * tip;
  vColor = mix(ground * 0.8, ground * vec3(1.75, 1.6, 1.2), tip * (0.6 + 0.4 * fract(bend.x * 91.0)));
  gl_Position = viewProjection * vec4(p, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.jumpGrassFragmentShader = `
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
  const level = terrain.meta.levels.find((l) => l.name === 'l0');
  const cell = level.extent / (level.size - 1);
  const positions = new Float32Array(BLADES * 9), bend = new Float32Array(BLADES * 12), index = new Uint16Array(BLADES * 3);
  for (let i = 0; i < BLADES; i++) {
    const x = Math.random(), z = Math.random(), h = 0.045 + 0.06 * Math.random() ** 1.5;
    const a = Math.random() * 6.283, b = Math.random() * 6.283, lean = h * (0.2 + 0.5 * Math.random()), w = 0.0035 + 0.0035 * Math.random();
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
  const mat = new ShaderMaterial('grass', scene, { vertex: 'jumpGrass', fragment: 'jumpGrass' }, {
    attributes: ['position', 'bend', 'tile', 'corners'], uniforms: ['viewProjection', 'eyeAt', 'time', 'extent', ...AIR_UNIFORMS], samplers: ['photo'],
  });
  mat.backFaceCulling = false;
  mat.setTexture('photo', terrain.textures.l0);
  mat.setFloat('extent', level.extent);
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
  return {
    mesh,
    update(eye, agl) {
      const on = agl < SHOW_BELOW && Math.abs(eye.x) < level.extent / 2 - 20 && Math.abs(eye.z) < level.extent / 2 - 20;
      if (mesh.isEnabled() !== on) mesh.setEnabled(on);
      if (!on) return;
      at = eye;
      const cx = Math.floor((eye.x + level.extent / 2) / cell), cz = Math.floor((eye.z + level.extent / 2) / cell);
      if (placed === `${cx}:${cz}`) return;
      placed = `${cx}:${cz}`;
      for (let i = 0; i < count; i++) {
        const x = (cx + (i % side) - REACH) * cell - level.extent / 2, z = (cz + Math.floor(i / side) - REACH) * cell - level.extent / 2;
        tile.set([x, z, cell, 0], i * 4);
        corners.set([terrain.groundAt(x, z), terrain.groundAt(x + cell, z), terrain.groundAt(x, z + cell), terrain.groundAt(x + cell, z + cell)], i * 4);
      }
      mesh.thinInstanceBufferUpdated('tile');
      mesh.thinInstanceBufferUpdated('corners');
    },
  };
}

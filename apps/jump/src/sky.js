// The sky, worked out for each pixel (a painted sphere showed bands): deep blue overhead, as it is from 4,000 m, paling
// to the air at the horizon, and the sun with its glow.
import { Effect, Mesh, MeshBuilder, ShaderMaterial } from '@babylonjs/core';
import { bindAir } from './air.js';

Effect.ShadersStore.jumpSkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;
Effect.ShadersStore.jumpSkyFragmentShader = `
precision highp float;
#include<jumpAir>
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  float up = clamp(dir.y, 0.0, 1.0);
  float high = clamp(eye.y / 4000.0, 0.0, 1.0);
  vec3 top = mix(vec3(0.20, 0.42, 0.74), vec3(0.135, 0.32, 0.645), high);
  vec3 color = mix(airGlow(dir), top, 1.0 - exp(-up * 4.2));
  float g = max(dot(dir, sunDir), 0.0);
  color += vec3(1.0, 0.95, 0.84) * (0.09 * pow(g, 6.0) + 0.16 * pow(g, 40.0) + 0.4 * pow(g, 420.0));
  color += vec3(1.0, 0.98, 0.94) * smoothstep(0.99986, 0.99994, g);
  // A grain finer than a screen's steps of colour, so the fade never shows as bands.
  color += (airHash(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(color, 1.0);
}`;

export function createSky(scene) {
  const mesh = MeshBuilder.CreateSphere('sky', { diameter: 1000, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = new ShaderMaterial('sky', scene, { vertex: 'jumpSky', fragment: 'jumpSky' }, {
    attributes: ['position'], uniforms: ['worldViewProjection', 'eye', 'sunDir'],
  });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  bindAir(mat, scene);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.infiniteDistance = true;
  mesh.applyFog = false;
  mesh.renderingGroupId = 0;
  return mesh;
}

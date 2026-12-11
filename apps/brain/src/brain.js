// The whole brain, life size, and the speck on it.
import { Color3, Effect, Mesh, MeshBuilder, Quaternion, ShaderMaterial, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { createSoftLines } from '@vrtor/xr-shell';
import { loadPack, tileMesh, unpack } from './load.js';
import { DARK } from './shaders.js';

Effect.ShadersStore.cortexVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute float along;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vAt;
varying vec3 vNormal;
varying float vOpen;
varying vec3 vSeat;
void main() {
  vec4 p = world * vec4(position, 1.0);
  vAt = p.xyz; vNormal = mat3(world) * normal; vOpen = along; vSeat = position;
  gl_Position = viewProjection * p;
}`;
Effect.ShadersStore.cortexFragmentShader = `
precision highp float;
varying vec3 vAt;
varying vec3 vNormal;
varying float vOpen;
varying vec3 vSeat;
uniform vec3 eye;
uniform vec3 low;
uniform vec3 high;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 n = normalize(vNormal), v = normalize(eye - vAt);
  float open = smoothstep(-0.12, 0.75, vOpen);
  float blotch = noise(vSeat * 22.0) * 0.6 + noise(vSeat * 60.0) * 0.4;
  vec3 flesh = mix(vec3(0.74, 0.53, 0.45), vec3(0.86, 0.70, 0.61), blotch);
  flesh = mix(vec3(0.42, 0.15, 0.12), flesh, open);
  vec3 k = normalize(vec3(-0.55, 0.75, -0.25)), l2 = normalize(vec3(0.5, 0.15, -0.85));
  vec3 wrap = clamp((vec3(dot(n, k)) + vec3(0.55, 0.28, 0.22)) / vec3(1.55, 1.28, 1.22), 0.0, 1.0);
  float ao = 0.16 + 0.84 * open;
  vec3 c = flesh * (wrap * wrap * 0.92 + clamp(dot(n, v), 0.0, 1.0) * vec3(0.30, 0.25, 0.24) + vec3(0.12, 0.16, 0.28) * (0.5 + 0.5 * dot(n, l2))) * ao;
  float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.5);
  float up = clamp(reflect(-v, n).y * 0.5 + 0.5, 0.0, 1.0);
  c += (vec3(0.50, 0.55, 0.72) * f * 0.55 * up + vec3(1.0, 0.95, 0.9) * (pow(clamp(dot(n, normalize(k + v)), 0.0, 1.0), 34.0) * 0.20)) * ao;
  gl_FragColor = vec4(c, 1.0);
}`;

export async function createBrain(scene, parent) {
  const root = new TransformNode('brain', scene);
  root.parent = parent;
  root.rotationQuaternion = new Quaternion();
  const inside = new TransformNode('mm', scene);
  inside.parent = root;
  inside.scaling.setAll(0.001);
  const pack = await loadPack('brain/brain.bin'), t = pack.head;
  const mat = new ShaderMaterial('cortex', scene, 'cortex', { attributes: ['position', 'normal', 'along'], uniforms: ['world', 'viewProjection', 'eye', 'low', 'high'] });
  mat.setVector3('low', DARK.low).setVector3('high', DARK.high);
  mat.backFaceCulling = true;
  mat.sideOrientation = 0;
  mat.onBindObservable.add(() => mat.getEffect()?.setVector3('eye', scene.activeCamera.globalPosition));
  tileMesh(scene, 'cortex', t, unpack(pack, t), mat, inside);
  // The speck, at its true size, lying on the fold it might have come from.
  const spot = new Vector3(...t.spot), out = new Vector3(...t.out);
  const seat = new TransformNode('seat', scene);
  seat.parent = inside;
  seat.position = spot.add(out.scale(0.6));
  seat.rotationQuaternion = Quaternion.FromUnitVectorsToRef(new Vector3(0, 0, -1), out, new Quaternion());
  const gold = new StandardMaterial('gold', scene);
  gold.emissiveColor = new Color3(1, 0.78, 0.36);
  gold.disableLighting = true;
  const speck = MeshBuilder.CreateBox('speck', { width: 2, height: 3, depth: 0.4 }, scene);
  speck.parent = seat;
  speck.material = gold;
  speck.isPickable = false;
  const ring = Array.from({ length: 49 }, (_, i) => new Vector3(Math.cos((i / 48) * 2 * Math.PI) * 6, Math.sin((i / 48) * 2 * Math.PI) * 6, -1.5));
  const line = createSoftLines(scene, 'ring', [ring], { color: new Color3(1, 0.82, 0.45), alpha: 0.95, width: 1.1 });
  line.mesh.parent = seat;
  return { root, radius: 0.085, spot: spot.scale(0.001), out, mesh: Mesh };
}

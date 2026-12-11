// One picture from your boots to 260 km. A headset's depth buffer can't tell 100 km from 101 with its near edge at your
// hands, so everything outdoors writes its own depth: what's at hand in the front half, the mountains in the back half.
// They are drawn in a set order, then a wipe clears the depth, so hands and cards drawn after are always in front.
import { Constants, Effect, Mesh, ShaderMaterial, VertexData } from '@babylonjs/core';

export const ORDER = { patch: 0, near: 1, ring0: 2, ring1: 3, ring2: 4, ring3: 5, cloud: 6, sky: 7, soft: 8, wipe: 9 };

export const DEPTH = `
vec4 nearDepth(vec4 p) { float z = (p.w * 2000.05 - 200.0) / 1999.95; return vec4(p.xy, 0.5 * z - 0.5 * p.w, p.w); }
vec4 farDepth(vec4 p) { float z = (p.w * 900030.0 - 54000000.0) / 899970.0; return vec4(p.xy, 0.5 * z + 0.5 * p.w, p.w); }
`;

export function orderLand(scene) {
  scene.setRenderingOrder(0, (a, b) => a.getMesh().alphaIndex - b.getMesh().alphaIndex);
  Effect.ShadersStore.peakWipeVertexShader = 'precision highp float; attribute vec3 position; void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }';
  Effect.ShadersStore.peakWipeFragmentShader = 'precision mediump float; void main() { gl_FragColor = vec4(0.0); }';
  const m = new Mesh('wipe', scene), vd = new VertexData();
  vd.positions = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
  vd.indices = [0, 1, 2];
  vd.applyToMesh(m);
  const mat = new ShaderMaterial('wipe', scene, { vertex: 'peakWipe', fragment: 'peakWipe' }, { attributes: ['position'], uniforms: [] });
  mat.disableColorWrite = true;
  mat.depthFunction = Constants.ALWAYS;
  mat.backFaceCulling = false;
  m.material = mat;
  m.alphaIndex = ORDER.wipe;
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true;
  return m;
}

/** A see-through thing of the land's: drawn with it (before the wipe), so mountains can hide it. */
export function soft(mesh, add = false) {
  const engine = mesh.getEngine();
  mesh.alphaIndex = ORDER.soft;
  mesh.isPickable = false;
  mesh.onBeforeDrawObservable.add(() => engine.setAlphaMode(add ? Constants.ALPHA_ONEONE : Constants.ALPHA_COMBINE));
  mesh.onAfterRenderObservable.add(() => engine.setAlphaMode(Constants.ALPHA_DISABLE));
}

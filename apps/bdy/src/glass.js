// The body's outline in glass: the skin as a faint rim of light round whatever is showing, so an organ shown alone is
// seen where it lies, and the muscles in the figure they make. It adds light and hides nothing, so nothing has to be
// drawn in order.
import { Constants, Mesh, ShaderMaterial } from '@babylonjs/core';

const VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
void main() {
  vec4 p = world * vec4(position, 1.0);
  vP = p.xyz;
  vN = mat3(world) * normal;
  gl_Position = viewProjection * p;
}`;
const FRAGMENT = `
precision highp float;
uniform vec3 eye;
uniform float strength;
varying vec3 vP;
varying vec3 vN;
void main() {
  float slant = 1.0 - abs(dot(normalize(vN), normalize(eye - vP)));
  float rim = 0.035 + 0.6 * pow(slant, 3.0);
  gl_FragColor = vec4(vec3(0.42, 0.62, 0.85) * rim * strength, 1.0);
}`;

/** `batches`: the body's (batch.js), of which the skin's are copied. Returns { set(on), on }. */
export function createGlass(scene, batches, levels) {
  const mat = new ShaderMaterial('glass', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'normal'],
    uniforms: ['world', 'viewProjection', 'eye', 'strength'],
    needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = true;
  mat.onBindObservable.add(() => {
    const e = mat.getEffect();
    e?.setVector3('eye', scene.activeCamera.globalPosition);
    e?.setFloat('strength', 1);
  });
  const size = new Map(levels.map(([name, , counts]) => [name, counts]));
  const shells = batches.filter((b) => b.name.startsWith('batch-tissue-skin')).map((b) => {
    const m = new Mesh('glass', scene);
    b.geometry.applyToMesh(m);
    m.sideOrientation = b.sideOrientation;
    m.parent = b.parent;
    m.material = mat;
    m.isPickable = false;
    m.computeWorldMatrix(true);
    m.freezeWorldMatrix();
    // Its second version (batch.js): the triangles of all three are one list.
    const counts = size.get(b.name);
    const sub = m.subMeshes[0];
    sub.indexStart = counts[0];
    sub.indexCount = counts[1];
    m.setEnabled(false);
    return m;
  });
  let on = false;
  return {
    get on() {
      return on;
    },
    set(next) {
      on = next;
      for (const m of shells) m.setEnabled(on);
    },
  };
}

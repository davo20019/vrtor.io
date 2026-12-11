// Eclipse glasses you can pick up in a headset: hold them to your face and only the Sun is left; take them away to look
// about you. A pinch or a trigger picks them up and lets them go.
import { Mesh, Quaternion, Vector3, VertexData, ShaderMaterial, Effect } from '@babylonjs/core';

Effect.ShadersStore.specsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec4 vC;
void main() { vC = color; gl_Position = viewProjection * world * vec4(position, 1.0); }`;
Effect.ShadersStore.specsFragmentShader = `
precision highp float;
varying vec4 vC;
uniform float dim;
void main() { gl_FragColor = vec4(vC.rgb * dim, 1.0); }`;

export function createGlasses(scene, { wear }) {
  const P = [], C = [], I = [];
  const rect = (x0, x1, y0, y1, z, c, zx1 = z) => {
    const n = P.length / 3;
    P.push(x0, y0, z, x1, y0, zx1, x1, y1, zx1, x0, y1, z);
    for (let i = 0; i < 4; i++) C.push(...c, 1);
    I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const paper = [0.92, 0.55, 0.14], film = [0.05, 0.05, 0.055], inside = [0.78, 0.76, 0.72];
  // The front, round its two windows, and the ears.
  rect(-0.07, 0.07, 0.016, 0.026, 0, paper); rect(-0.07, 0.07, -0.026, -0.016, 0, paper);
  rect(-0.07, -0.058, -0.016, 0.016, 0, paper); rect(0.058, 0.07, -0.016, 0.016, 0, paper); rect(-0.012, 0.012, -0.016, 0.016, 0, paper);
  rect(-0.058, -0.012, -0.016, 0.016, 0, film); rect(0.012, 0.058, -0.016, 0.016, 0, film);
  rect(-0.07, -0.074, 0, 0.018, 0, inside, -0.12); rect(0.07, 0.074, 0, 0.018, 0, inside, -0.12);
  const mesh = new Mesh('glasses', scene);
  Object.assign(new VertexData(), { positions: P, colors: C, indices: I }).applyToMesh(mesh);
  const mat = new ShaderMaterial('glasses', scene, 'specs', { attributes: ['position', 'color'], uniforms: ['world', 'viewProjection', 'dim'] });
  mat.backFaceCulling = false;
  mat.setFloat('dim', 0.9);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.renderingGroupId = 1;
  mesh.rotationQuaternion = Quaternion.Identity();
  mesh.setEnabled(false);
  const home = new Vector3(), q0 = new Quaternion();
  let held = null, worn = false, session = null;
  const gap = new Vector3(), v = new Vector3();
  const nodeOf = (c) => c.grip ?? c.pointer;
  function bind(rig) {
    const s = rig.xr.baseExperience.sessionManager.session;
    if (!s || s === session) return;
    session = s;
    const find = (src) => rig.xr.input.controllers.find((c) => c.inputSource === src);
    const take = (ev) => {
      const c = find(ev.inputSource);
      if (!c || held) return;
      if (Vector3.Distance(nodeOf(c).absolutePosition ?? nodeOf(c).position, mesh.position) < 0.16) held = c;
    };
    const drop = (ev) => {
      if (!held || held.inputSource !== ev.inputSource) return;
      held = null;
      mesh.position.copyFrom(home);
      mesh.rotationQuaternion.copyFrom(q0);
      if (worn) { worn = false; wear(false); }
    };
    for (const [n, f] of [['selectstart', take], ['squeezestart', take], ['selectend', drop], ['squeezeend', drop]]) s.addEventListener(n, f);
  }
  return {
    mesh,
    place(head, yaw) {
      home.set(head.x + Math.sin(yaw + 0.62) * 0.56, head.y - 0.42, head.z + Math.cos(yaw + 0.62) * 0.56);
      Quaternion.RotationYawPitchRollToRef(yaw + 0.62, 0.5, 0, q0);
      mesh.position.copyFrom(home);
      mesh.rotationQuaternion.copyFrom(q0);
      mesh.setEnabled(true);
    },
    hide() { mesh.setEnabled(false); held = null; session = null; worn = false; },
    update(rig) {
      bind(rig);
      if (!mesh.isEnabled()) return;
      const head = rig.camera.globalPosition;
      if (held) {
        const n = nodeOf(held);
        mesh.position.copyFrom(n.absolutePosition ?? n.position);
        Quaternion.FromRotationMatrixToRef(rig.camera.getWorldMatrix().getRotationMatrix(), mesh.rotationQuaternion);
        const d = Vector3.Distance(mesh.position, head);
        const on = worn ? d < 0.30 : d < 0.22;
        if (on !== worn) { worn = on; wear(on); }
      }
      mesh.isVisible = !worn;
    },
  };
}

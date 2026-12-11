// Your body: the A7LB suit Gene Cernan wore, with the commander's red bands (assets-src/taurus/suit). Look down and it's there.
// The headset knows only where your head and hands are. From those (pose.js): the chest hangs from the neck, each arm reaches
// from its shoulder to its glove, and the boots stay planted until you've moved far enough to need a step.
// Every corner of the model hangs on a frame of its limb's middle line (suit.bin), and bending a limb moves its frames.
import { Effect, Mesh, Quaternion, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import { LIMBS } from './light.js';
import { FRAMES, add, createPose } from './pose.js';

Effect.ShadersStore.suitVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
attribute vec2 rig;
uniform mat4 viewProjection;
uniform vec4 framePos[${FRAMES}];
uniform vec4 frameTurn[${FRAMES}];
uniform float size;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying vec4 vC;
varying float vOpen;
flat varying int vLimb;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int i = int(rig.x);
  float t = rig.x - float(i);
  int j = min(i + 1, ${FRAMES - 1});
  vec4 q = normalize(mix(frameTurn[i], frameTurn[j], t));
  vP = mix(framePos[i].xyz, framePos[j].xyz, t) + turn(q, position * size);
  vN = turn(q, normal);
  vUV = uv;
  vC = color;
  vOpen = rig.y;
  vLimb = int(framePos[i].w);
  gl_Position = viewProjection * vec4(vP, 1.0);
}`;
Effect.ShadersStore.suitFragmentShader = `
#include<lunarLight>
#include<lunarShadow>
uniform vec4 limbA[${LIMBS}];
uniform vec4 limbB[${LIMBS}];
uniform sampler2D cloth;
uniform sampler2D relief;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying vec4 vC;
varying float vOpen;
flat varying int vLimb;
// What the rest of you keeps the Sun off: every capsule of your shadow but this limb's own.
float others(vec3 p) {
  float open = 1.0;
  for (int k = 0; k < ${LIMBS}; k++) {
    int g = k < 5 ? 0 : (k - 5) / 2 + 1;
    if (g == vLimb && k != 1) continue;
    vec3 a = limbA[k].xyz, d2 = limbB[k].xyz - a, r = p - a;
    float e = dot(d2, d2) + 1e-5, f = dot(d2, r), c = dot(sunDir, r), b = dot(sunDir, d2);
    float t = max(0.0, (b * f - c * e) / max(1e-5, e - b * b));
    float u = clamp((b * t + f) / e, 0.0, 1.0);
    t = max(0.0, b * u - c);
    float far = length(r + sunDir * t - d2 * u), soft = 0.006 + 0.0047 * t, wide = limbA[k].w * (k == 0 ? 0.72 : 0.9);
    if (t > 0.07) open = min(open, smoothstep(wide - soft, wide + soft, far));
  }
  return open;
}
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  if (!gl_FrontFacing) n = -n;
  vec2 dx = dFdx(vUV), dy = dFdy(vUV);
  vec3 col = pow(tiled(cloth, vUV, dx, dy).rgb, vec3(2.2)) * vC.rgb;
  float kind = vC.a * 2.0;
  if (kind < 0.5) {
    vec2 s = (tiled(relief, vUV, dx, dy).rg - 0.5) * 3.2;
    vec3 px = dFdx(vP), py = dFdy(vP);
    float way = dx.x * dy.y - dy.x * dx.y < 0.0 ? -1.0 : 1.0;
    vec3 tx = (px * dy.y - py * dx.y) * way, ty = (py * dx.x - px * dy.x) * way;
    n = normalize(n - s.x * tx / max(length(tx), 1e-9) - s.y * ty / max(length(ty), 1e-9));
  }
  float ndl = dot(n, sunDir), face = dot(vN, sunDir) * (gl_FrontFacing ? 1.0 : -1.0);
  float lit = ndl > 0.0 && face > -0.25 ? smoothstep(-0.25, 0.05, face) * sunlit(vP + n * 0.03, 0.0004) * others(vP + n * 0.01) : 0.0;
  lit *= smoothstep(0.02, 0.30, vOpen);
  float back = 0.5 - 0.5 * dot(n.xz, normalize(sunDir.xz));
  vec3 bounce = SOIL * (0.55 - 0.45 * n.y) * (0.014 + 0.060 * back) * (0.15 + 0.85 * vOpen);
  // Cloth lit all round you lights its own folds.
  bounce += col * 0.035 * vOpen * smoothstep(-0.6, 0.6, face);
  // White cloth a step from bright ground: in the crew's photographs its shaded side is far from black.
  vec3 c = col * (max(ndl, 0.0) * lit + bounce * 2.1);
  if (kind > 0.5) {
    vec3 h = normalize(sunDir + v);
    // Wider where it turns a lot within a pixel, or its edges would glint on and off.
    vec3 nx = dFdx(n), ny = dFdy(n);
    float m = kind > 1.5 ? 1.0 : 0.0, gloss = mix(60.0, 40.0, m), vary = min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.2);
    c += mix(vec3(0.9), col * 1.6, m) * lit * max(ndl, 0.0) * pow(max(dot(n, h), 0.0), gloss / (1.0 + gloss * vary)) * mix(0.35, 1.4, m);
    // Bare metal shows the ground below it and the black sky above.
    vec3 r = reflect(-v, n);
    c += col * m * SOIL * 0.10 * smoothstep(0.15, -0.3, r.y) * vOpen;
  }
  gl_FragColor = vec4(show(c * 0.62), 1.0);
}`;

export async function createSuit(scene, base) {
  const buffer = await fetch(`${base}models/suit.bin`).then((r) => { if (!r.ok) throw new Error(`suit: ${r.status}`); return r.arrayBuffer(); });
  const view = new DataView(buffer), l = view.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, l)));
  const n = head.v, o0 = 4 + l, f3 = () => new Float32Array(n * 3);
  const positions = f3(), normals = f3(), colors = new Float32Array(n * 4), uvs = new Float32Array(n * 2), rig = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = o0 + i * 20;
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = (view.getInt16(o + k * 2, true) / 32767) * head.span;
      normals[i * 3 + k] = view.getInt8(o + 8 + k) / 127;
      colors[i * 4 + k] = (view.getUint8(o + 16 + k) / 255) ** 2;
    }
    rig[i * 2] = view.getUint16(o + 6, true) / 512;
    rig[i * 2 + 1] = view.getUint8(o + 11) / 255;
    uvs[i * 2] = view.getUint16(o + 12, true) / 65535;
    uvs[i * 2 + 1] = view.getUint16(o + 14, true) / 65535;
    colors[i * 4 + 3] = view.getUint8(o + 19) / 2;
  }
  const indices = n < 65536 ? new Uint16Array(buffer, o0 + n * 20, head.i) : new Uint32Array(buffer, o0 + n * 20, head.i);
  const mesh = new Mesh('suit', scene), data = new VertexData();
  Object.assign(data, { positions, normals, colors, uvs, indices });
  data.applyToMesh(mesh, false);
  mesh.setVerticesData('rig', rig, false, 2);
  const material = new ShaderMaterial('suit', scene, { vertex: 'suit', fragment: 'suit' }, {
    attributes: ['position', 'normal', 'uv', 'color', 'rig'],
    uniforms: ['viewProjection', 'framePos', 'frameTurn', 'size', 'sunDir', 'exposure', 'cameraPosition', 'shadowMatrix', 'shadowSize', 'shadowOn', 'roverMatrix', 'roverOn', 'limbA', 'limbB'],
    samplers: ['shadowMap', 'roverMap', 'cloth', 'relief'],
  });
  material.backFaceCulling = false;
  for (const [k, file] of [['cloth', 'suit-color.webp'], ['relief', 'suit-normal.webp']]) {
    const t = new Texture(`${base}models/${file}`, scene, { invertY: false });
    t.anisotropicFilteringLevel = 8;
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    material.setTexture(k, t);
  }
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.renderingGroupId = 1;
  mesh.setEnabled(false);
  const pose = createPose(head.frames);
  const carried = [null, null];
  const v = (a) => [a.x, a.y, a.z], at = new Vector3(), q = new Quaternion(), axis = new Vector3();
  return {
    mesh, material, pose,
    /** Stands you up (createPose's `stand`). */
    stand(how) { pose.stand(how); },
    /** Where a glove goes with no hand in it, eased there from where it was. */
    rest(side, glove, swing, dt) {
      const i = side === 'left' ? 0 : 1, r = pose.rest(i, swing), to = new Vector3(...r.at), tq = new Quaternion(...r.q), k = glove?.node.isEnabled() ? 1 - Math.exp(-dt * 12) : 1;
      at.copyFrom(glove ? glove.node.position : to);
      // It goes along with the rest of you, and eases only from where it hung.
      const was = carried[i];
      if (was) at.addInPlaceFromFloats(pose.hips[0] - was[0], pose.hips[1] - was[1], pose.hips[2] - was[2]);
      const far = Vector3.Distance(at, to) > 1.2 ? 1 : k;
      return { at: Vector3.Lerp(at, to, far), q: glove ? Quaternion.Slerp(glove.node.rotationQuaternion, tq, far) : tq };
    },
    /** An arm to its glove (gloves.js's hands[side]). */
    reach(side, glove) {
      const i = side === 'left' ? 0 : 1, node = glove.node;
      q.copyFrom(node.rotationQuaternion);
      glove.holder.position.rotateByQuaternionToRef(q, at);
      at.addInPlace(node.position);
      const fingers = v(Vector3.Forward().rotateByQuaternionToRef(q, axis)), back = v(Vector3.Up().rotateByQuaternionToRef(q, axis));
      pose.arm(i, v(at), fingers, back);
      pose.arms[i].hand = add(v(at), fingers, 0.06);
    },
    /** Draws it, in the light it stands in. `a`, `b`: your shadow's capsules, filled in. */
    show(a, b, exposure) {
      carried[0] = carried[1] = [...pose.hips];
      pose.cast(a, b);
      material.setArray4('framePos', pose.pos);
      material.setArray4('frameTurn', pose.turn);
      material.setFloat('size', pose.size);
      material.setFloat('exposure', exposure);
      material.setArray4('limbA', a);
      material.setArray4('limbB', b);
      mesh.setEnabled(true);
    },
    hide() { mesh.setEnabled(false); },
  };
}

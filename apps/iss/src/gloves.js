// Your gloves: NASA's model of a spacesuit glove, over each controller, closing as you squeeze. On the left cuff, as
// on the real suit, a checklist: here it says where you are.
import { Color3, DynamicTexture, LoadAssetContainerAsync, MeshBuilder, Quaternion, ShaderMaterial, StandardMaterial, TransformNode, Vector3, Effect, Constants } from '@babylonjs/core';
import { TONE } from './tone.js';

// Lit as the station is, but by hand: the Sun, the Earth's light from below, the lamps.
Effect.ShadersStore.gloveVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
#include<morphTargetsVertexGlobalDeclaration>
#include<morphTargetsVertexDeclaration>[0..maxSimultaneousMorphTargets]
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vN;
varying vec3 vP;
varying vec3 vO;
varying vec3 vM;
void main() {
  vec3 positionUpdated = position;
  vec3 normalUpdated = normal;
#include<morphTargetsVertexGlobal>
#include<morphTargetsVertex>[0..maxSimultaneousMorphTargets]
  vec4 w = world * vec4(positionUpdated, 1.0);
  vN = mat3(world) * normalUpdated;
  vP = w.xyz;
  vO = position;
  vM = normalUpdated;
  gl_Position = viewProjection * w;
}`;
Effect.ShadersStore.gloveFragmentShader = `
precision highp float;
varying vec3 vN;
varying vec3 vP;
varying vec3 vO;
varying vec3 vM;
uniform vec3 sunRoom;
uniform vec3 downRoom;
uniform vec3 sunColor;
uniform vec3 earthColor;
uniform vec3 head;
uniform float lamp;
uniform float exposure;
uniform float shade;
uniform float reach;
${TONE}
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float soft(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(head - vP);
  // Down the open end of the sleeve: dark.
  bool inside = vO.z * reach < -0.085 && dot(vM.xy, vO.xy) < 0.25 * length(vO.xy) + 0.006;
  if (dot(N, V) < 0.0) N = -N;
  // White woven cloth, creased; grey rubber on the palm side of the fingers; a red stripe and a metal ring at the wrist.
  float crease = soft(vO * vec3(90.0, 120.0, 260.0)) * 0.6 + soft(vO * 420.0) * 0.4;
  vec3 albedo = vec3(0.80, 0.79, 0.76) * (0.80 + 0.22 * crease);
  float along = vO.z * reach;
  float finger = smoothstep(0.094, 0.100, along);
  float palm = smoothstep(0.050, 0.058, along) * smoothstep(-0.028, -0.036, vO.y);
  vec3 rubber = vec3(0.20, 0.215, 0.235) * (0.8 + 0.3 * soft(vO * 900.0));
  albedo = mix(albedo, rubber, max(palm, smoothstep(-0.070, -0.076, vO.y)));
  float ring = smoothstep(0.004, 0.002, abs(along + 0.012)) ;
  albedo = mix(albedo, vec3(0.42, 0.43, 0.45), ring);
  albedo = mix(albedo, vec3(0.50, 0.055, 0.045), smoothstep(0.0075, 0.0065, abs(along + 0.105)));
  if (inside) albedo = vec3(0.03);
  float nl = max(dot(N, sunRoom), 0.0);
  float below = 0.5 + 0.5 * dot(N, downRoom);
  vec3 c = albedo * (sunColor * nl * shade + earthColor * below * below * 0.9 + (sunColor * 0.02 + earthColor * 0.03));
  vec3 H = normalize(sunRoom + V);
  c += sunColor * shade * nl * pow(max(dot(N, H), 0.0), 18.0) * (0.06 + ring * 0.5);
  c += albedo * lamp * 0.8 * max(dot(N, V), 0.0) * vec3(0.95, 0.98, 1.0);
  gl_FragColor = vec4(show(c, exposure), 1.0);
}`;

export async function createGloves(scene, url) {
  const hands = {};
  const mat = new ShaderMaterial('glove', scene, { vertex: 'glove', fragment: 'glove' }, {
    attributes: ['position', 'normal'], uniforms: ['world', 'viewProjection', 'sunRoom', 'downRoom', 'sunColor', 'earthColor', 'head', 'lamp', 'exposure', 'shade', 'reach'],
  });
  mat.backFaceCulling = false;
  mat.setFloat('reach', -1);   // the model's fingers point along its -z
  const container = await LoadAssetContainerAsync(url, scene);
  for (const side of ['left', 'right']) {
    const node = new TransformNode(`glove-${side}`, scene);
    node.rotationQuaternion = Quaternion.Identity();
    const made = container.instantiateModelsToScene((n) => `${n}-${side}`, false, { doNotInstantiate: true });
    const holder = new TransformNode(`glove-${side}-fit`, scene);
    holder.parent = node;
    for (const r of made.rootNodes) r.parent = holder;
    holder.rotation.y = Math.PI;
    if (side === 'right') holder.scaling.x = -1;
    const meshes = holder.getChildMeshes();
    for (const m of meshes) {
      m.material = mat;
      m.isPickable = false;
      m.renderingGroupId = 1;
      m.alwaysSelectAsActiveMesh = true;
    }
    node.setEnabled(false);
    hands[side] = { node, holder, meshes, closed: 0, morphs: meshes.map((m) => m.morphTargetManager).filter(Boolean) };
  }

  // ---- the cuff checklist
  const W = 768, H = 512;
  const tex = new DynamicTexture('cuff', { width: W, height: H }, scene, true);
  tex.anisotropicFilteringLevel = 8;
  const page = new StandardMaterial('cuff', scene);
  page.disableLighting = true;
  page.diffuseTexture = tex;
  page.emissiveColor = Color3.White();
  page.backFaceCulling = false;
  const plane = MeshBuilder.CreatePlane('cuff', { width: 0.12, height: 0.08, sideOrientation: 2 }, scene);
  plane.material = page;
  plane.parent = hands.left.node;
  plane.isPickable = false;
  plane.renderingGroupId = 1;
  // Along the back of the forearm, read as a watch is.
  plane.position.set(0, 0.079, -0.145);
  plane.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(new Vector3(0, -0.2, 0.98), new Vector3(-1, 0, 0), new Vector3(0, -0.98, -0.2));

  const pos = new Vector3(), rot = new Quaternion();
  // Palms turned in, as hands holding controllers are.
  const ROLL = { left: Quaternion.RotationAxis(Vector3.Forward(), 1.1), right: Quaternion.RotationAxis(Vector3.Forward(), -1.1) };
  return {
    hands, mat,
    /**
     * Puts a glove where a hand is: round a controller (`grip` its node, `pointer` the way it points), or over a bare
     * hand (`at` its wrist, `q` the way its fingers point, the back of the hand up); `closed`: 0 to 1. null takes it off.
     */
    wear(side, hand, closed = 0, dt = 0) {
      const h = hands[side];
      if (!hand) {
        h.node.setEnabled(false);
        return;
      }
      h.node.setEnabled(true);
      if (hand.grip) {
        h.node.position.copyFrom(hand.grip.getAbsolutePosition());
        hand.pointer.getWorldMatrix().decompose(undefined, rot, pos);
        h.node.rotationQuaternion.copyFrom(rot.multiply(ROLL[side]));
        h.holder.position.set(0, 0.02, -0.075);
      } else {
        h.node.position.copyFrom(hand.at);
        h.node.rotationQuaternion.copyFrom(hand.q);
        h.holder.position.set(0, -0.008, 0.005);
      }
      if (side === 'left') plane.position.copyFrom(h.holder.position).addInPlaceFromFloats(0, 0.059, -0.07);
      h.closed += (closed - h.closed) * (1 - Math.exp(-dt * 16));
      for (const mm of h.morphs) for (let i = 0; i < mm.numTargets; i++) mm.getTarget(i).influence = h.closed;
    },
    hide() { for (const s of ['left', 'right']) hands[s].node.setEnabled(false); },
    light(set) {
      mat.setVector3('sunRoom', set.sunRoom);
      mat.setVector3('downRoom', set.downRoom);
      mat.setVector3('sunColor', set.sunColor);
      mat.setVector3('earthColor', set.earthColor);
      mat.setVector3('head', set.head);
      mat.setFloat('lamp', set.lamp);
      mat.setFloat('exposure', set.exposure);
      mat.setFloat('shade', set.shade);
      const k = 0.35 + 0.65 * set.pageLight;
      page.emissiveColor.set(k, k, k);
    },
    cuff(lines) {
      const g = tex.getContext();
      g.fillStyle = '#e9e6dd';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#23211d';
      g.fillRect(0, 0, W, 74);
      g.font = '700 40px system-ui, sans-serif';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.fillStyle = '#fff';
      g.fillText(lines.title, 32, 39);
      let y = 122;
      for (const [k, v] of lines.rows) {
        g.font = '500 36px system-ui, sans-serif';
        g.textAlign = 'left';
        g.fillStyle = '#5b574e';
        g.fillText(k, 32, y);
        g.font = '700 40px system-ui, sans-serif';
        g.textAlign = 'right';
        g.fillStyle = '#17150f';
        g.fillText(v, W - 32, y);
        y += 68;
      }
      tex.update(true);
    },
  };
}

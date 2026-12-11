// Your hands: an astronaut's glove over each controller, or over your own bare hand, closing as you squeeze. Dressed as
// Apollo's were: woven metal cloth, blue rubber fingertips, and the dust that got into everything. The gauntlet over the
// wrist is the suit's (suit.js). On the left one, as on theirs, a page to read.
import { Color3, DynamicTexture, Effect, LoadAssetContainerAsync, MeshBuilder, Quaternion, ShaderMaterial, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import './light.js';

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
#include<lunarLight>
#include<lunarShadow>
// (Not by the arm it's on the end of.)
#define VISITOR_NEAR 0.16
#include<lunarVisitor>
varying vec3 vN;
varying vec3 vP;
varying vec3 vO;
varying vec3 vM;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float soft(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// The same at so many to the metre, fading to its middle where they'd be finer than a pixel.
float weave(vec3 many) {
  vec3 p = vO * many, w = fwidth(p);
  return mix(soft(p), 0.5, smoothstep(0.4, 1.1, max(w.x, max(w.y, w.z))));
}
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  // The fingers point along the model's -z.
  float along = -vO.z;
  // Its sleeve ends inside the suit's gauntlet.
  if (along < -0.075) discard;
  bool inside = along < -0.085 && dot(vM.xy, vO.xy) < 0.25 * length(vO.xy) + 0.006;
  if (dot(n, v) < 0.0) n = -n;
  float crease = weave(vec3(90.0, 120.0, 260.0)) * 0.6 + weave(vec3(420.0)) * 0.4;
  float hand = smoothstep(-0.014, -0.004, along), tips = smoothstep(0.112, 0.118, along);
  vec3 col = mix(vec3(0.70, 0.69, 0.66), vec3(0.27, 0.26, 0.235), hand) * (0.80 + 0.24 * crease);
  col = mix(col, vec3(0.085, 0.125, 0.20) * (0.85 + 0.3 * weave(vec3(900.0))), tips);
  // Dust: most where you handle things.
  float dirt = smoothstep(0.35, 0.75, weave(vec3(46.0)) * 0.6 + weave(vec3(130.0)) * 0.4) * (0.25 + 0.55 * (1.0 - smoothstep(-0.04, 0.02, vO.y))) * smoothstep(-0.12, 0.06, along);
  col = mix(col, vec3(0.19, 0.182, 0.17), dirt);
  if (inside) col = vec3(0.02);
  float ndl = dot(n, sunDir);
  float lit = ndl > 0.0 ? sunlit(vP + n * 0.02, 0.0004) * body(vP) : 0.0;
  float back = 0.5 - 0.5 * dot(n.xz, normalize(sunDir.xz));
  vec3 bounce = SOIL * (0.55 - 0.45 * n.y) * (0.014 + 0.060 * back);
  vec3 h = normalize(sunDir + v);
  vec3 c = col * (max(ndl, 0.0) * lit + bounce * 1.2);
  // Metal threads catch the Sun; so, softly, does rubber.
  c += vec3(1.0, 0.98, 0.93) * lit * max(ndl, 0.0) * pow(max(dot(n, h), 0.0), 22.0) * (0.10 * hand * (0.4 + weave(vec3(1500.0))) + 0.06 * tips);
  gl_FragColor = vec4(show(c * 0.62), 1.0);
}`;

export async function createGloves(scene, url) {
  const hands = {};
  const mat = new ShaderMaterial('glove', scene, { vertex: 'glove', fragment: 'glove' }, {
    attributes: ['position', 'normal'],
    uniforms: ['world', 'viewProjection', 'sunDir', 'exposure', 'cameraPosition', 'shadowMatrix', 'shadowSize', 'shadowOn', 'limbA', 'limbB', 'visitorOn', 'stray', 'roverMatrix', 'roverOn'],
    samplers: ['shadowMap', 'roverMap'],
  });
  mat.backFaceCulling = false;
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
    hands[side] = { node, holder, closed: 0, morphs: meshes.map((m) => m.morphTargetManager).filter(Boolean) };
  }

  // ---- the page on the sleeve
  const W = 768, H = 512;
  const tex = new DynamicTexture('cuff', { width: W, height: H }, scene, true);
  tex.anisotropicFilteringLevel = 8;
  const page = new StandardMaterial('cuff', scene);
  page.disableLighting = true;
  page.emissiveTexture = tex;
  page.backFaceCulling = false;
  const plane = MeshBuilder.CreatePlane('cuff', { width: 0.12, height: 0.08, sideOrientation: 2 }, scene);
  plane.material = page;
  plane.parent = hands.left.node;
  plane.isPickable = false;
  plane.renderingGroupId = 1;
  // Along the back of the forearm, read as a watch is.
  plane.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(new Vector3(0, -0.2, 0.98), new Vector3(-1, 0, 0), new Vector3(0, -0.98, -0.2));

  const pos = new Vector3(), rot = new Quaternion();
  // Palms turned in, as hands holding controllers are.
  const ROLL = { left: Quaternion.RotationAxis(Vector3.Forward(), 1.1), right: Quaternion.RotationAxis(Vector3.Forward(), -1.1) };
  return {
    hands, material: mat,
    /**
     * Puts a glove where a hand is: round a controller (`grip` its node, `pointer` the way it points), or over a bare
     * hand (`at` its wrist, `q` the way its fingers point, the back of the hand up). `off`: how far what it touches
     * holds it from there; `closed`: 0 to 1. null takes it off.
     */
    wear(side, hand, closed = 0, dt = 0) {
      const h = hands[side];
      h.node.setEnabled(!!hand);
      if (!hand) return;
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
      if (hand.off) h.node.position.addInPlace(hand.off);
      if (side === 'left') plane.position.copyFrom(h.holder.position).addInPlaceFromFloats(0, 0.084, -0.098);
      h.closed += (closed - h.closed) * (1 - Math.exp(-dt * 16));
      for (const mm of h.morphs) for (let i = 0; i < mm.numTargets; i++) mm.getTarget(i).influence = h.closed;
    },
    /** Your shadow's capsules, which keep the Sun off your hands too. */
    shade(a, b) { mat.setArray4('limbA', a); mat.setArray4('limbB', b); mat.setFloat('visitorOn', 1); },
    hide() { for (const s of ['left', 'right']) hands[s].node.setEnabled(false); },
    cuff({ title, rows }) {
      const g = tex.getContext();
      g.fillStyle = '#dedbd1';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#23211d';
      g.fillRect(0, 0, W, 78);
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      g.font = '700 42px system-ui, sans-serif';
      g.fillStyle = '#fff';
      g.fillText(title, 32, 41);
      let y = 138;
      for (const [k, t] of rows) {
        g.font = '500 38px system-ui, sans-serif';
        g.textAlign = 'left';
        g.fillStyle = '#5b574e';
        g.fillText(k, 32, y);
        g.font = '700 42px system-ui, sans-serif';
        g.textAlign = 'right';
        g.fillStyle = '#17150f';
        g.fillText(t, W - 32, y);
        y += 82;
      }
      tex.update(true);
    },
    /** How brightly the page shows. */
    dim(k) { page.emissiveColor = new Color3(0, 0, 0); tex.level = k; },
  };
}

// Birds you fly with: flocks of alpine choughs (black, 80 cm across the wings) wheeling in the thermals, as they do over
// every Alpine village, and a pair of golden eagles (2 m across) circling higher. Follow them up: they show you where the
// rising air is. Choughs flap in short bursts between glides; eagles hardly ever beat their wings.
//
// Far off a bird is a speck; it's never drawn smaller than a few pixels (a dot smaller than a pixel flickers as the head
// moves), it's dimmed into the air instead.
import { BoundingInfo, Effect, Matrix, Mesh, ShaderMaterial, Vector3, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, bindAir } from './air.js';

Effect.ShadersStore.soarBirdVertexShader = `
precision highp float;
attribute vec3 position;   // a bird 1 m across, flying along +z
attribute vec2 uv;         // how far out on the wing (0 body, 1 tip), unused
attribute vec4 place;      // x, y, z, heading
attribute vec4 pose;       // flap phase (radians), how hard it's flapping 0..1, bank, wingspan (m)
attribute vec4 tint;       // colour
uniform mat4 viewProjection;
uniform vec3 eyeAt;
varying vec3 vPos;
varying vec3 vTint;
varying float vFragmentDepth;
void main() {
  vec3 p = position;
  float span = uv.x;
  // The wing beats: tips up and down; even gliding they flex a little.
  float beat = sin(pose.x) * pose.y * 0.42 + 0.05 * sin(pose.x * 0.31);
  p.y += span * span * beat;
  p.x *= 1.0 - 0.18 * span * max(0.0, -sin(pose.x)) * pose.y;
  // Never under about 3 pixels wide, far off.
  float d = distance(eyeAt, place.xyz);
  float size = max(pose.w, d * 0.0042);
  p *= size;
  // Banked into its circle, then turned to its heading.
  float cb = cos(pose.z), sb = sin(pose.z);
  p = vec3(cb * p.x - sb * p.y, sb * p.x + cb * p.y, p.z);
  float c = cos(place.w), s = sin(place.w);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vPos = place.xyz + p;
  vTint = tint.rgb * (0.75 + 0.25 * (1.0 - span));
  gl_Position = viewProjection * vec4(vPos, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.soarBirdFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
varying vec3 vPos;
varying vec3 vTint;
varying float vFragmentDepth;
void main() {
  gl_FragColor = vec4(throughAir(vTint * (0.6 + 0.5 * max(sunDir.y, 0.0)), vPos), 1.0);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

/** A bird 1 m across along x, nose to +z: body, tail, and two wings in a shallow V, each in three panels so it can bend. */
function birdShape() {
  const positions = [], uvs = [], indices = [];
  const v = (x, y, z, out) => { positions.push(x, y, z); uvs.push(out, 0); return positions.length / 3 - 1; };
  // Body: a long diamond.
  const head = v(0, 0, 0.26, 0), tailRoot = v(0, 0.01, -0.12, 0), top = v(0, 0.035, 0.05, 0), bot = v(0, -0.03, 0.05, 0);
  const l = v(-0.04, 0, 0.05, 0.05), r = v(0.04, 0, 0.05, 0.05);
  indices.push(head, l, top, head, top, r, head, bot, l, head, r, bot, l, tailRoot, top, top, tailRoot, r, l, bot, tailRoot, bot, r, tailRoot);
  // Tail: a fan.
  const t1 = v(-0.07, 0.01, -0.3, 0), t2 = v(0.07, 0.01, -0.3, 0);
  indices.push(tailRoot, t1, t2);
  // Wings: root, elbow, wrist, tip; leading and trailing edges.
  for (const s of [-1, 1]) {
    const edge = [[0.04, 0.08, -0.04, 0.05], [0.2, 0.085, -0.07, 0.4], [0.36, 0.07, -0.05, 0.72], [0.5, 0.02, -0.02, 1]];
    let prev = null;
    for (const [x, front, back, out] of edge) {
      const a = v(s * x, 0.012 * out, front, out), b = v(s * x, 0.012 * out, back, out);
      if (prev) indices.push(prev[0], prev[1], a, a, prev[1], b);
      prev = [a, b];
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  return data;
}

export function createBirds(scene, thermals, terrain) {
  const birds = [];
  thermals.forEach((th, i) => {
    // Choughs: a flock of 6 to 14 in most thermals.
    if (i % 3 !== 2) {
      const n = 6 + ((i * 5) % 9);
      for (let k = 0; k < n; k++) {
        birds.push({
          th, kind: 'chough', span: 0.8, radius: 22 + Math.random() * 45, height: 60 + Math.random() * 380, speed: 9 + Math.random() * 3,
          way: i % 2 ? 1 : -1, phase: Math.random() * 6.28, flap: 0, burst: Math.random() * 5, wobble: Math.random() * 6.28, tint: [0.05, 0.05, 0.06],
        });
      }
    }
  });
  // Golden eagles: a pair, high over the Wengen side.
  const eagleHome = thermals[5] ?? thermals[0];
  for (let k = 0; k < 2; k++) {
    birds.push({ th: eagleHome, kind: 'eagle', span: 2.1, radius: 90 + k * 30, height: 700 + k * 60, speed: 13, way: 1, phase: k * 3.1, flap: 0, burst: 99, wobble: k, tint: [0.22, 0.15, 0.09] });
  }
  const n = birds.length;
  const mesh = new Mesh('terrain-birds', scene);
  birdShape().applyToMesh(mesh);
  const matrices = new Float32Array(n * 16);
  const identity = Matrix.Identity();
  for (let k = 0; k < n; k++) identity.copyToArray(matrices, k * 16);
  const place = new Float32Array(n * 4), pose = new Float32Array(n * 4), tint = new Float32Array(n * 4);
  birds.forEach((b, k) => tint.set([...b.tint, 1], k * 4));
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
  mesh.thinInstanceSetBuffer('place', place, 4, false);
  mesh.thinInstanceSetBuffer('pose', pose, 4, false);
  mesh.thinInstanceSetBuffer('tint', tint, 4, true);
  const mat = new ShaderMaterial('birds', scene, { vertex: 'soarBird', fragment: 'soarBird' }, {
    attributes: ['position', 'uv', 'place', 'pose', 'tint'], uniforms: ['viewProjection', 'eyeAt', ...AIR_UNIFORMS],
  });
  mat.backFaceCulling = false;
  const eyeAt = new Vector3();
  bindAir(mat, scene, (effect) => effect.setVector3('eyeAt', eyeAt));
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.renderingGroupId = 1;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.setBoundingInfo(new BoundingInfo(new Vector3(-1e5, -1e4, -1e5), new Vector3(1e5, 1e4, 1e5)));

  const at = birds.map(() => new Vector3());
  return {
    update(time, dt, eye) {
      eyeAt.copyFrom(eye);
      birds.forEach((b, k) => {
        // Round the thermal's middle, leaning downwind with height as it does.
        const lean = b.height * 0.18;
        const a = b.phase + (b.way * time * b.speed) / b.radius;
        const cx = b.th.x + 0.94 * lean * 0.33 + Math.sin(time * 0.05 + b.wobble) * 15, cz = b.th.z + 0.34 * lean * 0.33;
        const climb = b.kind === 'chough' ? 40 * Math.sin(time * 0.04 + b.wobble) : 30 * Math.sin(time * 0.02 + b.wobble);
        const x = cx + Math.cos(a) * b.radius, z = cz + Math.sin(a) * b.radius;
        const y = Math.max(b.th.ground + b.height + climb, terrain.groundAt(x, z) + 25);
        at[k].set(x, y, z);
        // Choughs: a burst of beats every few seconds.
        b.burst -= dt;
        if (b.burst < 0) { b.flap = 1; b.burst = 3 + Math.random() * 6; }
        b.flap = Math.max(0, b.flap - dt * 0.9);
        const heading = Math.atan2(-Math.sin(a) * b.way, Math.cos(a) * b.way);
        place.set([x, y, z, heading], k * 4);
        const rate = b.kind === 'chough' ? 6.5 : 2.6;
        pose.set([time * rate * 6.28 + b.wobble, b.flap, b.way * Math.atan((b.speed * b.speed) / (9.81 * b.radius)), b.span], k * 4);
      });
      mesh.thinInstanceBufferUpdated('place');
      mesh.thinInstanceBufferUpdated('pose');
    },
    /** The nearest bird to p, for its call. */
    nearest(p) {
      let best = null, bd = Infinity;
      at.forEach((q, k) => {
        if (birds[k].kind !== 'chough') return;
        const d = Vector3.DistanceSquared(p, q);
        if (d < bd) { bd = d; best = q; }
      });
      return best;
    },
  };
}

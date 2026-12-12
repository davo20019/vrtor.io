// The valley's waterfalls (scripts/prepare-soar-falls.py): each on its real stream, from its lip to its foot.
//
// A fall is a curtain of water turned to face you, as wide as the stream at the lip, and, for the tall free falls,
// spreading into spray as it goes down, the way Staubbach comes apart into the "dust" it is named for before it lands.
// The water in it speeds up as it falls (v = sqrt(2gh)), so its streaks stretch and race lower down; the breeze sways the
// long ones. At the foot there's a cloud of mist. Nothing in it is finer than the eye can hold steady: streaks are wide,
// and everything is soft-edged and blended, never cut out, so it doesn't shimmer in a headset.
import { Constants, Effect, Mesh, ShaderMaterial, VertexBuffer, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, bindAir } from './air.js';

const BASE = import.meta.env.BASE_URL;

Effect.ShadersStore.soarFallVertexShader = `
precision highp float;
attribute vec3 position;   // the middle of the water here
attribute vec3 normal;     // which way the water is going here
attribute vec4 uv2;        // across (-1..1), when the water gets here (s after the lip), half-width (m), fraction of the drop
attribute vec4 color;      // kind (1 spray, 0 cascade), how much water, sway (m), the fall's own number
uniform mat4 viewProjection;
uniform vec3 eyeAt;
uniform float time;
varying vec3 vPos;
varying vec4 vData;
varying vec4 vKind;
varying float vFragmentDepth;
void main() {
  vec3 p = position;
  // The breeze swings a long free fall back and forth.
  float sway = color.z * uv2.w * uv2.w;
  p.x += sway * sin(time * 0.37 + color.w * 3.1 + uv2.w * 1.7);
  p.z += sway * 0.6 * sin(time * 0.29 + color.w * 1.3 + uv2.w * 2.3);
  vec3 to = eyeAt - p;
  vec3 side = cross(normalize(normal), to);
  float l = length(side);
  side = l > 1e-4 ? side / l : vec3(1.0, 0.0, 0.0);
  p += side * uv2.x * uv2.z;
  vPos = p;
  vData = uv2;
  vKind = color;
  gl_Position = viewProjection * vec4(p, 1.0);
  // In front of the ground by a little, as seen from far off, where the ground is drawn coarser than the cliff is.
  float d = length(to);
  vec4 q = viewProjection * vec4(p + normalize(to) * min(40.0, 0.02 * d), 1.0);
  vFragmentDepth = 1.0 + q.w;
}`;

Effect.ShadersStore.soarFallFragmentShader = `
#extension GL_EXT_frag_depth : enable
#extension GL_OES_standard_derivatives : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
uniform float time;
varying vec3 vPos;
varying vec4 vData;
varying vec4 vKind;
varying float vFragmentDepth;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float across = vData.x, arrive = vData.y, down = vData.w;
  float spray = vKind.x;
  float d = length(eye - vPos);
  // Streaks: columns of water across the curtain, each a run of lumps going down as fast as the water does. Their size
  // never gets below a few pixels: the finer columns fade out with distance rather than shimmer.
  float cols = mix(9.0, 4.0, smoothstep(150.0, 900.0, d));
  float flow = arrive * 2.2 - time * 2.2;
  float n1 = noise(vec2(across * cols + vKind.w * 7.0, flow));
  float n2 = noise(vec2(across * cols * 2.1 + 3.0, flow * 1.7 + 11.0)) * (1.0 - smoothstep(60.0, 300.0, d));
  float streak = 0.55 * n1 + 0.45 * n2;
  // Thick in the middle, ragged at the sides; the spray thins and widens lower down.
  float edge = 1.0 - smoothstep(0.35 + 0.25 * n1, 1.0, abs(across));
  float body = mix(0.9, 0.55, spray * smoothstep(0.15, 0.9, down));
  float a = edge * body * (0.45 + 0.75 * streak);
  // A thin trickle of a cascade lets the rock show through; a big fall doesn't.
  a *= mix(0.55, 1.0, vKind.y);
  // Fades in from the lip, and into the mist at the foot.
  a *= smoothstep(0.0, 0.04, down) * (1.0 - smoothstep(0.92, 1.0, down) * 0.6);
  // White water: lit by the sun, with a little of the sky's blue in its shade.
  vec3 c = mix(vec3(0.74, 0.79, 0.84), vec3(0.97, 0.98, 0.99), 0.4 + 0.6 * streak);
  c *= 0.82 + 0.25 * max(sunDir.y, 0.0);
  gl_FragColor = vec4(throughAir(c, vPos), clamp(a, 0.0, 0.92));
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

Effect.ShadersStore.soarMistVertexShader = `
precision highp float;
attribute vec3 position;   // the middle of the puff
attribute vec4 uv2;        // corner (-1..1), size (m), its own number
uniform mat4 viewProjection;
uniform vec3 eyeAt;
uniform float time;
varying vec2 vCorner;
varying vec3 vPos;
varying float vSeed;
varying float vFragmentDepth;
void main() {
  vec3 to = position - eyeAt;
  vec3 f = normalize(to);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0001), f));
  vec3 u = cross(f, r);
  // Billowing: each puff swells and drifts a little.
  float size = uv2.z * (0.85 + 0.15 * sin(time * 0.6 + uv2.w * 5.0));
  vec3 c = position + vec3(sin(time * 0.21 + uv2.w * 2.0), 0.4 * sin(time * 0.33 + uv2.w), cos(time * 0.17 + uv2.w * 3.0)) * uv2.z * 0.12;
  vec3 p = c + (r * uv2.x + u * uv2.y) * size;
  vCorner = uv2.xy;
  vPos = p;
  vSeed = uv2.w;
  gl_Position = viewProjection * vec4(p, 1.0);
  float d = length(to);
  vec4 q = viewProjection * vec4(p - f * min(40.0, 0.02 * d), 1.0);
  vFragmentDepth = 1.0 + q.w;
}`;
Effect.ShadersStore.soarMistFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
varying vec2 vCorner;
varying vec3 vPos;
varying float vSeed;
varying float vFragmentDepth;
void main() {
  float r = length(vCorner);
  float a = exp(-r * r * 3.2) * 0.3;
  if (a < 0.003) discard;
  vec3 c = vec3(0.9, 0.93, 0.95) * (0.88 + 0.12 * vCorner.y);
  gl_FragColor = vec4(throughAir(c, vPos), a);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

export async function buildFalls(scene) {
  const r = await fetch(`${BASE}terrain/falls.json`);
  if (!r.ok) throw new Error('The waterfalls could not load.');
  const { falls } = await r.json();
  const positions = [], normals = [], corner = [], kind = [], indices = [];
  const mist = { positions: [], corner: [], indices: [] };
  falls.forEach((fall, n) => {
    const path = fall.path;
    const top = path[0][1], drop = Math.max(1, top - path[path.length - 1][1]);
    const spray = fall.kind === 'spray' ? 1 : 0;
    // When the water gets to each point: free fall from the lip, slowed by the air to at most about 25 m/s.
    let t = 0;
    const at0 = positions.length / 3;
    for (let i = 0; i < path.length; i++) {
      const [x, y, z] = path[i];
      if (i) {
        const [px, py, pz] = path[i - 1];
        const ds = Math.hypot(x - px, y - py, z - pz);
        const v = Math.min(25, Math.sqrt(2 * 9.81 * Math.max(1, top - (y + py) / 2)) * (spray ? 1 : 0.55)) + 1.5;
        t += ds / v;
      }
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const down = (top - y) / drop;
      const half = (fall.width + (fall.spray - fall.width) * Math.pow(down, spray ? 1.4 : 1)) / 2;
      for (const side of [-1, 1]) {
        positions.push(x, y, z);
        normals.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        corner.push(side, t, half, down);
        kind.push(spray, fall.water, spray ? Math.min(8, drop / 45) : 0, n);
      }
      if (i) {
        const k = at0 + (i - 1) * 2;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    // Mist where it lands: more and bigger for the big ones.
    const foot = path[path.length - 1];
    const puffs = spray ? 7 : fall.water > 0.5 ? 3 : 1;
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * Math.PI * 2, rr = fall.spray * 0.35 * (i ? 1 : 0);
      const size = fall.spray * (spray ? 0.9 : 0.6) * (0.7 + 0.5 * ((i * 37) % 10) / 10);
      const c = [foot[0] + Math.cos(a) * rr + fall.out[0] * 3, foot[1] + size * 0.45, foot[2] + Math.sin(a) * rr + fall.out[1] * 3];
      const k = mist.positions.length / 3;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        mist.positions.push(...c);
        mist.corner.push(cx, cy, size, n * 7 + i);
      }
      mist.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  });

  const clock = { time: 0, eye: null };
  const fallMat = new ShaderMaterial('falls', scene, { vertex: 'soarFall', fragment: 'soarFall' }, {
    attributes: ['position', 'normal', 'uv2', 'color'], uniforms: ['viewProjection', 'eyeAt', 'time', ...AIR_UNIFORMS], needAlphaBlending: true,
  });
  const mistMat = new ShaderMaterial('fall-mist', scene, { vertex: 'soarMist', fragment: 'soarMist' }, {
    attributes: ['position', 'uv2'], uniforms: ['viewProjection', 'eyeAt', 'time', ...AIR_UNIFORMS], needAlphaBlending: true,
  });
  for (const mat of [fallMat, mistMat]) {
    mat.alphaMode = Constants.ALPHA_COMBINE;
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    // Both eyes see the curtain turned the same way (to the middle of the head), so it fuses.
    bindAir(mat, scene, (effect, eye) => {
      effect.setVector3('eyeAt', clock.eye ?? eye);
      effect.setFloat('time', clock.time);
    });
  }
  const make = (name, data, attrs, mat) => {
    const mesh = new Mesh(name, scene);
    const v = new VertexData();
    v.positions = data.positions;
    v.indices = data.indices;
    if (data.normals) v.normals = data.normals;
    v.applyToMesh(mesh);
    const engine = scene.getEngine();
    for (const [kindName, values] of attrs) mesh.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(values), kindName, false, false, 4));
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.hasVertexAlpha = false;
    mesh.freezeWorldMatrix();
    return mesh;
  };
  make('terrain-falls', { positions, normals, indices }, [[VertexBuffer.UV2Kind, corner], [VertexBuffer.ColorKind, kind]], fallMat);
  // Mist after the falls, so it's drawn over their feet.
  const mistMesh = make('terrain-fall-mist', mist, [[VertexBuffer.UV2Kind, mist.corner]], mistMat);
  mistMesh.alphaIndex = 10;

  return {
    falls,
    /** Where the water lands, for the sounds: { x, y, z, kind, size }. */
    sounds: falls.map((f) => {
      const foot = f.path[f.path.length - 1];
      return { x: foot[0], y: foot[1] + 5, z: foot[2], kind: f.kind, size: f.drop * f.water };
    }),
    update(time, eye) {
      clock.time = time;
      clock.eye = eye;
    },
  };
}

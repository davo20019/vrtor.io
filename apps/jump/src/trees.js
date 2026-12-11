// The trees round the landing, each where the aerial photo shows one and in its colour there (scripts/prepare-jump-trees.py):
// leafy heaps, and cones for the dark conifers. From high up the photo is enough, so they appear below 1,200 m or so, where
// they'd begin to look flat. In squares of 150 m: those near you are drawn finer and with trunks, those behind you not at all.
import { BoundingInfo, Effect, Matrix, Mesh, ShaderMaterial, Vector3, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, bindAir } from './air.js';

const BASE = import.meta.env.BASE_URL;
const SQUARE = 150;
/** Finer trees this near (m); none at all beyond FAR. */
const NEAR = 190;
const FAR = 2600;
const SWITCH_ON = 1500;

Effect.ShadersStore.jumpTreeVertexShader = `
precision highp float;
attribute vec3 position;   // a crown 1 high and 1 in radius, from its foot
attribute vec3 normal;
attribute vec4 place;      // x, y, z, height
attribute vec4 leaf;       // colour, radius
uniform mat4 viewProjection;
uniform float time;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vTint;
varying vec3 vIn;
varying float vFragmentDepth;
void main() {
  // Each turned its own way.
  float a = fract(place.x * 0.137 + place.z * 0.291) * 6.283;
  float c = cos(a), s = sin(a);
  vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z);
  vNormal = vec3(c * normal.x - s * normal.z, normal.y * leaf.w / place.w, s * normal.x + c * normal.z);
  vPos = place.xyz + p * vec3(leaf.w, place.w, leaf.w);
  vIn = position * vec3(leaf.w, place.w, leaf.w) + place.xyz * 0.37;
  vTint = leaf.rgb;
  // The trunk, under the leaves.
  if (position.y < 0.2 && length(position.xz) < 0.14) vTint = vec3(0.20, 0.17, 0.14);
  // Darker underneath and inside.
  vTint *= 0.62 + 0.46 * smoothstep(0.1, 0.95, position.y);
  gl_Position = viewProjection * vec4(vPos, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.jumpTreeFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vTint;
varying vec3 vIn;
varying float vFragmentDepth;
float leaves(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  vec4 a = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0)) * 43758.5453);
  vec4 b = fract(sin(vec4(n + 113.0, n + 114.0, n + 170.0, n + 171.0)) * 43758.5453);
  vec4 m = mix(a, b, f.z);
  vec2 k = mix(m.xz, m.yw, f.x);
  return mix(k.x, k.y, f.y);
}
void main() {
  vec3 n = normalize(vNormal);
  float d = length(eye - vPos);
  // Clumps of leaves, as far as a pixel can show them.
  float l = (leaves(vIn * 1.6) - 0.5) * (1.0 - smoothstep(150.0, 600.0, d)) + (leaves(vIn * 5.0) - 0.5) * (1.0 - smoothstep(25.0, 110.0, d));
  float sun = max(dot(n, sunDir) + 0.25 * l, 0.0);
  vec3 color = vTint * (0.60 + 0.62 * sun + 0.14 * n.y) * (1.0 + 0.6 * l);
  // Light comes through leaves with the sun behind them.
  color += vTint * vec3(0.35, 0.4, 0.05) * pow(max(dot(normalize(vPos - eye), sunDir), 0.0), 3.0) * 0.6;
  gl_FragColor = vec4(throughAir(color, vPos), 1.0);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/** A crown 1 high, 1 in radius, its foot at the origin. */
function crown(conifer, fine) {
  const positions = [], indices = [];
  const add = (data, place) => {
    const at = positions.length / 3;
    for (let i = 0; i < data.positions.length; i += 3) positions.push(...place(data.positions[i], data.positions[i + 1], data.positions[i + 2]));
    for (const i of data.indices) indices.push(i + at);
  };
  if (conifer) {
    // Tiers of drooping branches.
    const tiers = fine ? 5 : 2, sides = fine ? 11 : 6;
    for (let t = 0; t < tiers; t++) {
      const y0 = 0.1 + (0.72 * t) / tiers, y1 = Math.min(1, y0 + (fine ? 0.34 : 0.62)), r = 1 - (0.82 * t) / tiers;
      const at = positions.length / 3;
      positions.push(0, y1, 0);
      for (let i = 0; i < sides; i++) {
        const a = ((i + t * 0.5) / sides) * Math.PI * 2, k = r * (fine ? 0.8 + 0.4 * hash(i, t, 1) : 1);
        positions.push(Math.cos(a) * k, y0 - (fine ? 0.04 * hash(i, t, 2) : 0), Math.sin(a) * k);
      }
      for (let i = 0; i < sides; i++) indices.push(at, at + 1 + ((i + 1) % sides), at + 1 + i);
    }
  } else {
    // A lumpy ball of leaves, or near you a heap of them.
    const lobes = fine ? [[0, 0.62, 0, 0.72, 0.38], [0.42, 0.5, 0.12, 0.56, 0.3], [-0.34, 0.52, 0.3, 0.56, 0.3], [-0.12, 0.5, -0.44, 0.55, 0.3], [0.22, 0.76, -0.14, 0.5, 0.24], [-0.2, 0.74, 0.1, 0.5, 0.24]]
      : [[0, 0.57, 0, 1, 0.45]];
    for (const [x, y, z, r, h] of lobes) {
      const ball = VertexData.CreateIcoSphere({ radius: 1, subdivisions: fine ? 3 : 2, flat: false });
      add(ball, (a, b, c) => {
        const k = (fine ? 0.82 : 0.86) + (fine ? 0.34 : 0.26) * hash(Math.round(a * 50), Math.round(b * 50), Math.round(c * 50) + x * 9);
        return [x + a * r * k, y + b * h * k, z + c * r * k];
      });
    }
  }
  if (fine) {
    const trunk = VertexData.CreateCylinder({ height: 0.5, diameterTop: 0.1, diameterBottom: 0.16, tessellation: 6 });
    add(trunk, (a, b, c) => [a, b * 0.9 + 0.2, c]);
  }
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  // Outward, whichever way the triangles are wound.
  let out = 0;
  for (let i = 0; i < positions.length; i += 3) out += positions[i] * normals[i] + positions[i + 2] * normals[i + 2];
  if (out < 0) for (let i = 0; i < normals.length; i++) normals[i] = -normals[i];
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  return data;
}

export async function buildTrees(scene, terrain) {
  const r = await fetch(`${BASE}terrain/trees.bin`);
  if (!r.ok) throw new Error('The trees could not load.');
  const view = new DataView(await r.arrayBuffer());
  const squares = new Map();
  const count = view.byteLength / 10;
  for (let i = 0; i < count; i++) {
    const o = i * 10;
    const x = view.getInt16(o, true) / 10, z = view.getInt16(o + 2, true) / 10;
    const kind = view.getUint8(o + 9);
    const key = `${kind}:${Math.floor(x / SQUARE)}:${Math.floor(z / SQUARE)}`;
    if (!squares.has(key)) squares.set(key, { kind, place: [], leaf: [], min: new Vector3(1e9, 1e9, 1e9), max: new Vector3(-1e9, -1e9, -1e9) });
    const q = squares.get(key);
    const y = terrain.groundAt(x, z) - 0.2, h = view.getUint8(o + 4) / 4, w = view.getUint8(o + 5) / 10;
    q.place.push(x, y, z, h);
    // A leaf lit from above is what the photo shows; round the crown it's shaded again.
    q.leaf.push((view.getUint8(o + 6) / 255) * 1.12, (view.getUint8(o + 7) / 255) * 1.12, (view.getUint8(o + 8) / 255) * 1.02, w);
    q.min.minimizeInPlaceFromFloats(x - w, y, z - w);
    q.max.maximizeInPlaceFromFloats(x + w, y + h, z + w);
  }
  const mat = new ShaderMaterial('trees', scene, { vertex: 'jumpTree', fragment: 'jumpTree' }, {
    attributes: ['position', 'normal', 'place', 'leaf'], uniforms: ['viewProjection', ...AIR_UNIFORMS],
  });
  mat.backFaceCulling = false;
  bindAir(mat, scene);
  const shapes = [0, 1].map((kind) => [crown(kind, false), crown(kind, true)]);
  const identity = Matrix.Identity();
  const parts = [...squares.values()].map((q, i) => {
    const n = q.place.length / 4;
    const matrices = new Float32Array(n * 16);
    for (let k = 0; k < n; k++) identity.copyToArray(matrices, k * 16);
    const place = new Float32Array(q.place), leaf = new Float32Array(q.leaf);
    const [coarse, fine] = [0, 1].map((lod) => {
      const mesh = new Mesh(`terrain-trees-${i}-${lod}`, scene);
      shapes[q.kind][lod].applyToMesh(mesh);
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
      mesh.thinInstanceSetBuffer('place', place, 4, true);
      mesh.thinInstanceSetBuffer('leaf', leaf, 4, true);
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.renderingGroupId = 1;
      mesh.doNotSyncBoundingInfo = true;
      mesh.setBoundingInfo(new BoundingInfo(q.min, q.max));
      mesh.freezeWorldMatrix();
      mesh.doNotSyncBoundingInfo = true;
      mesh.setEnabled(false);
      return mesh;
    });
    return { coarse, fine, middle: q.min.add(q.max).scaleInPlace(0.5), half: SQUARE * 0.6 };
  });
  let last = -1;
  return {
    count,
    update(eye, agl, time) {
      if (time - last < 0.25 && time >= last) return;
      last = time;
      for (const p of parts) {
        const d = Vector3.Distance(eye, p.middle);
        const on = agl < SWITCH_ON && d < FAR;
        const near = on && d - p.half < NEAR;
        if (p.fine.isEnabled() !== near) p.fine.setEnabled(near);
        if (p.coarse.isEnabled() !== (on && !near)) p.coarse.setEnabled(on && !near);
      }
    },
  };
}

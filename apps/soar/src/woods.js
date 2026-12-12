// From above, the trees are already in the photos. On the approach, raise the crowns from
// their own patches of shadow. Only the squares around the viewer need instance buffers.
import { BoundingInfo, Effect, Matrix, Mesh, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, bindAir } from './air.js';
import { SHADE_EXTENT } from './clouds.js';

const SIDE = 96, CELL = 125, HALF = SIDE * CELL / 2;
const REACH = 570;

Effect.ShadersStore.soarWoodVertexShader = `
precision highp float;
#include<jumpAir>
attribute vec3 position;
attribute vec2 uv;
uniform vec3 launch;
attribute vec4 tree; // root and signed radius, positive for spruce
attribute vec4 tint; // colour and height
uniform mat4 viewProjection;
uniform float logDepth;
uniform sampler2D shade;
varying vec3 vColor;
varying vec2 vUv;
void main() {
  float pine = step(0.0, tree.w);
  float radius = abs(tree.w);
  float d = length(eye - tree.xyz);
  // Settle back into the photo at distance. Leave room around the eyes when landing in woods.
  float grow = (1.0 - smoothstep(325.0, ${REACH}.0, d)) *
               smoothstep(radius + 1.0, radius + 6.0, length(eye.xz - tree.xz) + max(0.0, eye.y-tree.y-tint.w));
  // Keep a clearing at the launch site.
  grow *= smoothstep(26.0, 52.0, distance(tree.xyz, launch));
  float a = fract(dot(tree.xz, vec2(0.131, 0.379))) * 6.283;
  vec2 radial = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xz;
  // Narrow the top projection when level with a tree. The branch profiles carry that view.
  if (uv.y >= 2.0 && position.y > 0.0) {
    radial *= smoothstep(0.08, 0.65, (eye.y-tree.y-tint.w*0.5)/max(d, 1.0));
  }
  float y = position.y;
  vec3 p = tree.xyz + vec3(radial.x * radius, y * tint.w, radial.y * radius) * grow;
  vec3 n = normalize(vec3(radial.x, y - 0.32 + 0.22 * pine, radial.y));
  float light = max(dot(n, sunDir), 0.0);
  float shadow = textureLod(shade, tree.xz / ${SHADE_EXTENT}.0 + 0.5, 0.0).r;
  vColor = tint.rgb * (0.70 + 0.40*y + 0.55*light) * mix(vec3(1.0), vec3(0.56, 0.60, 0.68), shadow);
  vUv = vec2((uv.x + 1.0 - pine)*0.5, uv.y/3.0);
  gl_Position = viewProjection * vec4(p, 1.0);
  gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w)) * logDepth - 1.0) * gl_Position.w;
}`;

Effect.ShadersStore.soarWoodFragmentShader = `
precision highp float;
uniform sampler2D foliage;
varying vec3 vColor;
varying vec2 vUv;
void main() {
  vec4 leaf = texture2D(foliage, vUv);
  if (leaf.a < 0.47) discard;
  vec3 color = leaf.rgb * vColor * 1.32;
  if (leaf.r > leaf.g + 0.06) color = leaf.rgb * 0.6;
  gl_FragColor = vec4(color, 1.0);
}`;

// Intersecting silhouettes at different bearings, plus a crown seen from above.
// The crown slopes down from the centre, so low passes also see the side branches.
function crown() {
  const positions = [], indices = [], uvs = [];
  for (let i = 0; i < 3; i++) {
    const x = Math.cos(i*Math.PI/3)*1.16, z = Math.sin(i*Math.PI/3)*1.16;
    const k = i*4;
    positions.push(-x, -.06, -z, x, -.06, z, x, 1, z, -x, 1, -z);
    uvs.push(0, 2, 1, 2, 1, 0, 0, 0);
    indices.push(k, k+1, k+2, k, k+2, k+3);
  }
  positions.push(0, .94, 0);
  uvs.push(.5, 2.5);
  for (const [x, z] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
    const k = positions.length/3;
    positions.push(x*1.16, .45, z*1.16);
    uvs.push(.5+.5*x, 2.5+.5*z);
    indices.push(12, k, k === 16 ? 13 : k+1);
  }
  const data = new VertexData();
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  return data;
}

export function createWoods(scene, terrain, shade) {
  let offsets, records;
  // This detail is optional, so a failed fetch doesn't block flight.
  fetch(`${import.meta.env.BASE_URL}terrain/woods.bin`).then(async (r) => {
    if (!r.ok) throw new Error('Could not load the valley trees.');
    const data = await r.arrayBuffer();
    offsets = new Uint32Array(data, 0, SIDE*SIDE + 1);
    records = new Uint8Array(data, offsets.byteLength);
  }).catch(console.warn);

  const mat = new ShaderMaterial('woods', scene, { vertex: 'soarWood', fragment: 'soarWood' }, {
    attributes: ['position', 'uv', 'tree', 'tint'], uniforms: ['viewProjection', 'launch', ...AIR_UNIFORMS], samplers: ['shade', 'foliage'],
  });
  mat.backFaceCulling = false;
  mat.setTexture('shade', shade);
  const foliage = new Texture(`${import.meta.env.BASE_URL}terrain/foliage.webp`, scene, false, false);
  foliage.wrapU = foliage.wrapV = Texture.CLAMP_ADDRESSMODE;
  mat.setTexture('foliage', foliage);
  bindAir(mat, scene);
  const shape = crown();
  const squares = new Map();
  function plant(id, x0, z0) {
    const count = offsets[id+1] - offsets[id];
    const matrices = new Float32Array(count*16), trees = new Float32Array(count*4), colors = new Float32Array(count*4);
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < count; i++) {
      const at = (offsets[id]+i)*4;
      const x = x0 + records[at] + .5, z = z0 + records[at+1] + .5;
      const y = terrain.groundAt(x, z) - .4;
      const pine = records[at+3] >= 128, r = (records[at+3] & 127)/25;
      const h = r * (pine ? 4.3 : 2.9) * (1 + .19*Math.sin(x*37 + z*51));
      const g = records[at+2]/255 * 1.14 + .057;
      trees.set([x, y, z, pine ? r : -r], i*4);
      colors.set([g*(pine ? .74 : .84), g, g*(pine ? .68 : .51), h], i*4);
      Matrix.IdentityReadOnly.copyToArray(matrices, i*16);
      low = Math.min(low, y);
      high = Math.max(high, y+h);
    }
    const mesh = new Mesh(`terrain-wood-${id}`, scene);
    shape.applyToMesh(mesh);
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    mesh.thinInstanceSetBuffer('tree', trees, 4, true);
    mesh.thinInstanceSetBuffer('tint', colors, 4, true);
    mesh.material = mat;
    mesh.renderingGroupId = 1;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
    mesh.setBoundingInfo(new BoundingInfo(new Vector3(x0-8, low-2, z0-8), new Vector3(x0+CELL+8, high+2, z0+CELL+8)));
    squares.set(id, mesh);
  }

  let last = -1;
  return {
    clearAt(pos) { mat.setVector3('launch', new Vector3(pos.x, pos.y, pos.z)); },
    update(eye) {
      if (!records || terrain.clock.time - last < .25) return;
      last = terrain.clock.time;
      const keep = new Set();
      const ix = Math.floor((eye.x+HALF)/CELL), iz = Math.floor((eye.z+HALF)/CELL);
      const reach = Math.ceil(REACH/CELL);
      for (let j = Math.max(0, iz-reach); j <= Math.min(SIDE-1, iz+reach); j++) {
        for (let i = Math.max(0, ix-reach); i <= Math.min(SIDE-1, ix+reach); i++) {
          const id = j*SIDE+i;
          if (offsets[id] === offsets[id+1]) continue;
          const x = i*CELL-HALF, z = j*CELL-HALF;
          const cx = x+CELL/2, cz = z+CELL/2;
          if (!terrain.tileAt(cx, cz)?.own) continue;
          const d = Math.hypot(cx-eye.x, terrain.groundAt(cx, cz)-eye.y, cz-eye.z);
          if (d > REACH+175) continue;
          keep.add(id);
          if (!squares.has(id)) plant(id, x, z);
        }
      }
      for (const [id, mesh] of squares) if (!keep.has(id)) {
        mesh.dispose();
        squares.delete(id);
      }
    },
  };
}

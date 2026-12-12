// Outside the high-resolution swim area, use the same shore classification
// at progressively wider spacing. The extra vertex channel stores canopy cover or negative surf exposure.
import { Mesh } from '@babylonjs/core';
import { COMMON, REFRACTION, shader } from './water.js';

// Both resolutions use this material above the reef, in world coordinates.
// Large folds in weathered lava survive at distances where pores no longer do.
export const COASTAL_LIGHT = `
vec3 coastalLight(vec3 p, vec3 n, float canopy) {
  float r = length(eye - p);
  vec2 q = p.xz + p.y * vec2(.37, -.52);
  float wide = noise(q * .055);
  float lobes = noise(q * .27 + wide * 3.);
  float pixel = length(fwidth(q));
  float coarse = (noise(q * 1.2) - .5) * (1. - smoothstep(.22, .68, pixel));
  float grit = (noise(q * 4.7) - .5) * (1. - smoothstep(.045, .21, pixel));
  float field = .39 * wide + .61 * lobes + coarse * .43 + grit * .58;
  vec3 c;
  if (p.y >= 0.) {
    float ridges = abs(noise(q * .61 + lobes + grit * .12) - .48);
    float seam = 1. - smoothstep(.0, .055 + pixel * .28, ridges);
    vec3 basalt = mix(vec3(.025,.024,.023), vec3(.171,.146,.118), clamp(field,0.,1.));
    basalt *= 1. - .26 * seam * (1. - smoothstep(.15,.56,pixel));
    basalt *= mix(.125, 1., smoothstep(.05, .91, p.y + coarse * .28));
    vec3 leaves = mix(vec3(.014,.038,.011), vec3(.128,.20,.038), clamp(field,0.,1.));
    vec3 base = mix(basalt, leaves, smoothstep(.20, .62, canopy + coarse * .26));
    c = base * (skyColor * .32 + sunColor * max(dot(n, sunDir), 0.) * .70);
    c *= .62 + .38 * n.y;
    c *= .88 + .22 * noise(q * .84 + wide);
    // At grazing angles a distant above-water triangle can cover a
    // fraction of a pixel below the surface edge. Match the water fog.
    if (eye.y < surface) c = through_(c,p);
  } else {
    float depth = -p.y;
    vec3 sand = mix(vec3(.08,.10,.06), vec3(.39,.41,.25), clamp(field,0.,1.));
    vec3 bottom = mix(vec3(.013,.026,.013), sand, smoothstep(1.55, 3.1, depth) * smoothstep(.35,.94,n.y));
    vec3 sea = mix(vec3(.013,.119,.112), vec3(.004,.033,.065), smoothstep(3.5, 14., depth));
    sea *= .74 + .54 * noise(p.xz * .034);
    c = mix(sea, bottom * exp(-absorb * depth) * (1. + n.y * .62), exp(-absorb * wetLength(p)));
    if (canopy < 0. && eye.y > 0.) {
      float crest = sin(.65 * p.z - .19 * p.x + lobes * 2.3 - time * .74);
      float foam = smoothstep(.17, .86, -canopy + .24 * crest + .35 * (field - .5));
      c = mix(c, vec3(.78,.94,.91), foam * .87);
    }
    if (eye.y < .078) c = mix(through_(bottom * .65, p), c, smoothstep(0., .078, eye.y));
  }
  float haze = 1. - exp(-max(0., r - 88.) * .00052);
  return mix(c, skyColor * .68, haze * smoothstep(0., .078, eye.y));
}
`;

export function buildShore(scene, look, pack, root) {
  shader('galShore', `
attribute vec3 position, normal;
attribute float cover;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform float time;
${REFRACTION}
varying vec3 vP, vN;
varying float canopy;
void main() {
  vP = position;
  vN = normal;
  canopy = cover * .01;
  gl_Position = viewProjection * apparent(vec4(position, 1.));
}`, `
varying vec3 vP, vN;
varying float canopy;
${COMMON}
${COASTAL_LIGHT}
void main() {
  gl_FragColor = screen(coastalLight(vP, normalize(vN), canopy), 1.);
}`);
  const material = look.make('galShore', { attributes: ['position', 'normal', 'cover'] });
  material.backFaceCulling = false;
  const meshes = {};
  for (const name of pack.names) {
    const mesh = new Mesh(`coast-${name}`, scene);
    const { data, part } = pack.get(name);
    data.applyToMesh(mesh);
    mesh.setVerticesData('cover', part, false, 1);
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
    meshes[name] = mesh;
  }
  return {
    update(eye) {
      // At snorkel depth the distant water is opaque. Keep the inner
      // banks around the islets, even when looking straight down.
      const radius = Math.max(Math.abs(eye.x), Math.abs(eye.z));
      meshes.shelf.isVisible = eye.y >= -.10 || radius > 60;
      meshes.reef.isVisible = eye.y >= -.10 || radius > 250;
    },
  };
}

// The original swim mesh is open at its survey boundary. Continue just the
// exposed edges out under the neighbouring terrain, including vertical walls.
// Sharing the original endpoints keeps even a grazing view watertight.
export function joinShore(data) {
  const { positions: p, normals: n, indices } = data;
  const edge = i => Math.max(Math.abs(p[3*i]) - 60, Math.abs(p[3*i+2] + 40) - 56);
  const edges = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j], b = indices[i + (j + 1) % 3];
      if (edge(a) < -.35 || edge(b) < -.35) continue;
      const key = Math.min(a,b) * 65536 + Math.max(a,b);
      if (edges.has(key)) edges.delete(key);
      else edges.set(key, [a,b]);
    }
  }
  if (!edges.size) return;
  const pos = Array.from(p), normals = Array.from(n), faces = Array.from(indices);
  const added = new Map();
  function extend(i) {
    if (added.has(i)) return added.get(i);
    const x = p[3*i], y = p[3*i+1], z = p[3*i+2];
    const dx = Math.abs(x) > 59.65 ? Math.sign(x) : 0;
    const dz = Math.abs(z+40) > 55.65 ? Math.sign(z+40) : 0;
    const first = pos.length / 3;
    const reach = 1.25 + .24 * Math.sin(2.5 * (x + z));
    pos.push(x + dx * reach, y - .24, z + dz * reach, x + dx * (reach+.4), -5.2, z + dz * (reach+.4));
    normals.push(n[3*i], n[3*i+1], n[3*i+2], dx, .08, dz);
    added.set(i,first);
    return first;
  }
  for (const [a,b] of edges.values()) {
    const c = extend(a), d = extend(b);
    faces.push(b,a,c, b,c,d, d,c,c+1, d,c+1,d+1);
  }
  data.positions = new Float32Array(pos);
  data.normals = new Float32Array(normals);
  data.indices = new Uint16Array(faces);
}

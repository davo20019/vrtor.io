// Thirty-three centuries of dust, and the rubbing of the men who carried the things in. Burton's photographs show both:
// a fine pale dust lying thickest on top surfaces and in the hollows of the carving, gold rubbed through to the white
// gesso on the edges, paint worn off the corners.
//
// A material plugin adds them to any PBR material: dust by how much a surface faces up and by how hollow it is there,
// wear by how much it stands out, both broken up by noise in world space so no two places match. How hollow or
// proud each point is comes from the mesh itself (cavities below), worked out once when a model loads.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import { VertexBuffer } from '@babylonjs/core';

class DustPlugin extends MaterialPluginBase {
  constructor(material, o) {
    super(material, 'Dust', 210, { DUSTY: false, DUSTDIRT: false });
    this.top = o.top ?? 0.5;         // dust on surfaces facing up
    this.hollow = o.hollow ?? 0.5;   // dust in the hollows
    this.wear = o.wear ?? 0;         // worn edges
    this.metal = o.metal ?? 0;       // 1: wear takes the metal off (gold leaf rubbed to the ground below)
    this.wearColor = o.wearColor ?? [0.6, 0.5, 0.38];
    this._enable(true);
  }
  isCompatible() { return true; }
  prepareDefines(defines, scene, mesh) {
    defines.DUSTY = true;
    defines.DUSTDIRT = !!mesh?.isVerticesDataPresent?.('dirt');
  }
  getClassName() { return 'DustPlugin'; }
  getAttributes(attributes, scene, mesh) { if (mesh?.isVerticesDataPresent?.('dirt')) attributes.push('dirt'); }
  getUniforms() {
    return { ubo: [{ name: 'dustP', size: 4, type: 'vec4' }, { name: 'wearC', size: 3, type: 'vec3' }], fragment: '#ifdef DUSTY\nuniform vec4 dustP;\nuniform vec3 wearC;\n#endif' };
  }
  bindForSubMesh(ubo) {
    ubo.updateFloat4('dustP', this.top, this.hollow, this.wear, this.metal);
    ubo.updateFloat3('wearC', ...this.wearColor);
  }
  getCustomCode(type) {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: '#ifdef DUSTDIRT\nattribute vec2 dirt;\nvarying vec2 vDirt;\n#endif',
      CUSTOM_VERTEX_MAIN_END: '#ifdef DUSTDIRT\nvDirt = dirt;\n#endif',
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef DUSTDIRT
varying vec2 vDirt;
#endif
float dustK = 0.0, wearK = 0.0;
float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1, 0, 0)), f.x), mix(dHash(i + vec3(0, 1, 0)), dHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0, 0, 1)), dHash(i + vec3(1, 0, 1)), f.x), mix(dHash(i + vec3(0, 1, 1)), dHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void dustSet(vec4 P) {
  vec2 cv = vec2(0.0);
#ifdef DUSTDIRT
  cv = vDirt;
#endif
  float n1 = dNoise(vPositionW * 7.0), n2 = dNoise(vPositionW * 41.0);
  float up = smoothstep(0.25, 0.95, normalize(vNormalW).y);
  dustK = clamp((up * P.x + cv.x * P.y) * (0.35 + 0.8 * n1 + 0.5 * n2), 0.0, 0.92);
  float rub = smoothstep(0.3, 0.75, cv.y * (0.6 + n1) + 0.3 * n2);
  wearK = clamp(P.z * (rub + 0.5 * smoothstep(0.66, 0.9, n1 * 0.7 + n2 * 0.3)), 0.0, 1.0);
}
`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
#ifdef DUSTY
dustSet(dustP);
surfaceAlbedo = mix(surfaceAlbedo, wearC, wearK);
surfaceAlbedo = mix(surfaceAlbedo, vec3(0.55, 0.52, 0.47), dustK);
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
#ifdef DUSTY
metallicRoughness.r *= (1.0 - dustK) * (1.0 - wearK * dustP.w);
metallicRoughness.g = mix(metallicRoughness.g, 0.95, max(dustK, wearK * dustP.w * 0.8));
#endif
`,
    };
  }
}

/** Dust (and wear) on `material`. Options: top, hollow, wear (0..1), metal (wear strips metal), wearColor (linear rgb). */
export function dusty(material, o = {}) {
  if (material.pluginManager?.getPlugin('Dust')) return material;
  new DustPlugin(material, o);
  return material;
}

/**
 * How hollow (x) or proud (y) the surface is at each vertex, from its neighbours: welded by position, so a hard edge
 * between two faces counts as an edge. Stored as the vertex attribute `dirt` (0..1 each).
 */
export function cavities(mesh) {
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind), idx = mesh.getIndices();
  if (!pos || !idx || mesh.isVerticesDataPresent('dirt')) return;
  const n = pos.length / 3, weld = new Int32Array(n), key = new Map();
  let m = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[3 * i] * 2000)},${Math.round(pos[3 * i + 1] * 2000)},${Math.round(pos[3 * i + 2] * 2000)}`;
    let w = key.get(k); if (w === undefined) { w = m++; key.set(k, w); } weld[i] = w;
  }
  const P = new Float32Array(3 * m), N = new Float32Array(3 * m), S = new Float32Array(m), C = new Float32Array(m);
  for (let i = 0; i < n; i++) { const w = weld[i]; P[3 * w] = pos[3 * i]; P[3 * w + 1] = pos[3 * i + 1]; P[3 * w + 2] = pos[3 * i + 2]; }
  // Area-weighted normals per welded point.
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
    const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[3 * q] += nx; N[3 * q + 1] += ny; N[3 * q + 2] += nz; }
  }
  // The sign of the normals doesn't matter for the winding used here as long as it is the mesh's own: compare with
  // the mesh's normals to orient them.
  const nrm = mesh.getVerticesData(VertexBuffer.NormalKind);
  if (nrm) {
    let agree = 0;
    for (let i = 0; i < n; i += 7) { const w = weld[i]; agree += N[3 * w] * nrm[3 * i] + N[3 * w + 1] * nrm[3 * i + 1] + N[3 * w + 2] * nrm[3 * i + 2] > 0 ? 1 : -1; }
    if (agree < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];
  }
  for (let w = 0; w < m; w++) { const l = Math.hypot(N[3 * w], N[3 * w + 1], N[3 * w + 2]) || 1; N[3 * w] /= l; N[3 * w + 1] /= l; N[3 * w + 2] /= l; }
  // Each edge's direction against each end's normal: positive, the neighbour rises above the tangent plane (a hollow).
  const edge = (a, b) => {
    const dx = P[3 * b] - P[3 * a], dy = P[3 * b + 1] - P[3 * a + 1], dz = P[3 * b + 2] - P[3 * a + 2];
    const l = Math.hypot(dx, dy, dz); if (!l) return;
    S[a] += (dx * N[3 * a] + dy * N[3 * a + 1] + dz * N[3 * a + 2]) / l; C[a]++;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    edge(a, b); edge(b, a); edge(b, c); edge(c, b); edge(c, a); edge(a, c);
  }
  const out = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const w = weld[i], s = C[w] ? S[w] / C[w] : 0;
    out[2 * i] = Math.min(1, Math.max(0, s * 2.5));
    out[2 * i + 1] = Math.min(1, Math.max(0, -s * 2.5));
  }
  mesh.setVerticesData('dirt', out, false, 2);
}

// The plateau's ground: satellite colour on the real relief, with photographed grit and stones laid over it close to.
// Data: assets-src/giza/plateau.py; sources and licences: assets-src/giza/refs/plateau.md.
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { MaterialPluginBase, Mesh, PBRMaterial, Texture, VertexData } from '@babylonjs/core';

const BASE = import.meta.env.BASE_URL;

/** Reads site.bin: the near and far ground, the city's buildings, and what stands on the plateau. */
export function readSite(buffer) {
  const n = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  let at = 4 + n;
  const take = (Type, count) => {
    const a = new Type(buffer, at, count);
    at += Math.ceil((count * Type.BYTES_PER_ELEMENT) / 4) * 4;
    return a;
  };
  const tin = ([v, t], kxz, ky) => {
    const raw = take(Int16Array, v * 3), index = take(Uint16Array, t * 3), p = new Float32Array(v * 3);
    for (let i = 0; i < p.length; i++) p[i] = raw[i] / (i % 3 === 1 ? ky : kxz);
    return { positions: p, indices: index };
  };
  const near = tin(head.near, 10, 100), far = tin(head.far, 2, 10);
  const city = take(Int16Array, head.city * 6);
  return { ...head, near, far, city };
}

/** The ground's height at (x, z) from a mesh of triangles seen from above: the triangles sorted into 32 m squares. */
export function heightOf({ positions: p, indices: t }, cell = 32) {
  const bins = new Map();
  const key = (a, b) => a * 100003 + b;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3];
    const x0 = Math.floor(Math.min(p[a], p[b], p[c]) / cell), x1 = Math.floor(Math.max(p[a], p[b], p[c]) / cell);
    const z0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) / cell), z1 = Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) / cell);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const k = key(x, z);
        const l = bins.get(k);
        if (l) l.push(i);
        else bins.set(k, [i]);
      }
    }
  }
  return (x, z) => {
    const l = bins.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    if (!l) return null;
    for (const i of l) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d;
      const v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) return u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1];
    }
    return null;
  };
}

// Grit at two sizes and patches of stones, turned against each other so no repeat lines up, over whatever colour the
// ground already has; on steep rock, beds of stone instead. The scans' mean is mid grey, so far off they fade to nothing.
class GroundDetail extends MaterialPluginBase {
  constructor(material, textures, macro, masonry) {
    super(material, 'GizaGround', 200, { GIZA_GROUND: false, GIZA_MACRO: false, GIZA_MASONRY: false }, true, true);
    this.textures = textures;
    this.macro = macro;
    this.masonry = masonry;
  }
  getClassName() { return 'GizaGroundDetail'; }
  prepareDefines(defines) {
    defines.GIZA_GROUND = true;
    defines.GIZA_MACRO = !!this.macro;
    defines.GIZA_MASONRY = !!this.masonry;
  }
  getSamplers(list) { list.push('gritTex', 'gritBump', 'stonesTex', 'stonesBump'); list.push('macroTex', 'masonryTex', 'masonryBump'); }
  getUniforms() { return { ubo: [{ name: 'macroAt', size: 4, type: 'vec4' }], fragment: 'uniform vec4 macroAt;' }; }
  bindForSubMesh(ubo) {
    const { grit, gritBump, stones, stonesBump } = this.textures;
    ubo.setTexture('gritTex', grit);
    ubo.setTexture('gritBump', gritBump);
    ubo.setTexture('stonesTex', stones);
    ubo.setTexture('stonesBump', stonesBump);
    if (this.macro) ubo.setTexture('macroTex', this.macro.texture);
    if (this.masonry) {
      ubo.setTexture('masonryTex', this.masonry.albedo);
      ubo.setTexture('masonryBump', this.masonry.normal);
    }
    const m = this.macro;
    ubo.updateFloat4('macroAt', m?.cx ?? 0, m?.cz ?? 0, m?.extent ?? 1, this.masonry?.below ?? 0);
  }
  isReadyForSubMesh() {
    return Object.values(this.textures).every((t) => t.isReady()) && (!this.macro || this.macro.texture.isReady());
  }
  getActiveTextures(list) { list.push(...Object.values(this.textures)); }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
uniform sampler2D gritTex;
uniform sampler2D gritBump;
uniform sampler2D stonesTex;
uniform sampler2D stonesBump;
#ifdef GIZA_MACRO
uniform sampler2D macroTex;
#endif
#ifdef GIZA_MASONRY
uniform sampler2D masonryTex;
uniform sampler2D masonryBump;
#endif
vec2 gTurn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 gGrain(sampler2D t, vec2 uv) { vec3 c = texture2D(t, uv, ${Math.log2(TEXTURE_SPREAD).toFixed(2)}).rgb; return c * c * 3.97; }
vec2 gTilt(sampler2D t, vec2 uv) { return texture2D(t, uv, ${Math.log2(TEXTURE_SPREAD).toFixed(2)}).xy * 2.0 - 1.0; }
float gPatch; float gSteep; float gLaid;`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
{
  vec2 p = vPositionW.xz;
#ifdef GIZA_MACRO
  vec3 seen = toLinearSpace(texture2D(macroTex, (p - macroAt.xy) / macroAt.z + 0.5).rgb);
  // Drawn towards the colour of the sand: the satellite's purples are the air's.
  surfaceAlbedo *= mix(seen, dot(seen, vec3(0.3, 0.6, 0.1)) * vec3(1.2, 0.98, 0.7), 0.4);
#endif
  float n = texture2D(stonesTex, p / 47.0).g + 0.6 * texture2D(gritTex, gTurn(p, 0.7) / 19.0).g;
  gPatch = smoothstep(0.74, 0.98, n);
  gSteep = 1.0 - smoothstep(0.62, 0.82, normalize(vNormalW).y);
  vec3 fine = gGrain(gritTex, p / 2.3) * mix(vec3(1.0), gGrain(gritTex, gTurn(p, 1.1) / 9.7), 0.55);
  vec3 stony = gGrain(stonesTex, gTurn(p, 0.35) / 3.4);
  vec3 grain = mix(fine, stony, gPatch);
  if (gSteep > 0.0) {
    vec2 q = vec2(vPositionW.x + vPositionW.z, vPositionW.y * 1.6);
    vec3 beds = mix(vec3(1.0), gGrain(stonesTex, q / 14.0), 0.45) * gGrain(gritTex, vec2(q.x / 60.0, q.y / 5.0));
    beds = vec3(dot(beds, vec3(0.33)));
    grain = mix(grain, beds, gSteep);
#ifdef GIZA_MASONRY
    vec3 laid = texture2D(masonryTex, vec2(q.x, vPositionW.y) / 2.9).rgb;
    gLaid = 1.0 - smoothstep(-0.6, 1.2, vPositionW.y - macroAt.w - 3.0 * (n - 0.8));
    grain = mix(grain, vec3(dot(laid, laid) * 0.95), gLaid);
#endif
  }
  // Dust lies pale in the hollows of the near ground; the satellite, seen through haze, is a touch flat.
  surfaceAlbedo *= clamp(grain, 0.25, 2.0);
}`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
{
  vec2 p = vPositionW.xz;
  vec2 q = gTurn(p, 0.35);
  vec2 a = gTilt(gritBump, p / 2.3);
  vec2 b = gTurn(gTilt(stonesBump, q / 3.4), -0.35) * 1.3;
  vec2 tilt = mix(a, b, gPatch) * (1.0 - gSteep);
  normalW = normalize(normalW + vec3(tilt.x, 0.0, tilt.y) * 0.85);
  // On steep rock the same scans stand on edge, along the face.
  if (gSteep > 0.0) {
    vec3 side = normalize(vec3(normalW.z, 0.0, -normalW.x) + 1e-4);
    vec2 w = vec2(vPositionW.x + vPositionW.z, vPositionW.y * 1.6);
    vec2 r = gTilt(stonesBump, w / 14.0) + gTilt(gritBump, vec2(w.x / 9.0, w.y / 3.0)) * 0.8;
#ifdef GIZA_MASONRY
    r = mix(r, gTilt(masonryBump, vec2(w.x, vPositionW.y) / 2.9), gLaid);
#endif
    // The scans' x runs along x + z.
    side *= sign(side.x + side.z);
    normalW = normalize(normalW + (side * r.x + vec3(0.0, r.y, 0.0)) * gSteep * 0.7);
  }
}`,
    };
  }
}

/** The grit and stone scans, shared by every ground material. */
export function groundTextures(scene) {
  const tex = (file, gamma) => {
    const t = new Texture(`${BASE}tex/${file}`, scene, { gammaSpace: gamma });
    t.anisotropicFilteringLevel = 4;
    return t;
  };
  return { grit: tex('site_grit_albedo.jpg', true), gritBump: tex('site_grit_normal.jpg', false), stones: tex('site_stones_albedo.jpg', true), stonesBump: tex('site_stones_normal.jpg', false) };
}

/**
 * A ground material. macro: { texture, cx, cz, extent } colours it from above by the satellite picture; without it,
 * by the mesh's vertex colours. masonry: { albedo, normal, below }, scans of blocks laid over steep faces up to that height.
 */
export function groundMaterial(scene, name, textures, { macro = null, masonry = null } = {}) {
  const m = new PBRMaterial(name, scene);
  m.metallic = 0;
  m.roughness = 1;
  m.specularIntensity = 0.35;
  m.environmentIntensity = 0.6;
  m.maxSimultaneousLights = 2;
  new GroundDetail(m, textures, macro, masonry);
  return m;
}

export function groundMesh(scene, name, { positions, indices }, picture, material) {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  if (normals.reduce((s, v, i) => s + (i % 3 === 1 ? v : 0), 0) < 0) for (let i = 0; i < normals.length; i++) normals[i] *= -1;
  vd.normals = normals;
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let i = 0, k = 0; i < positions.length; i += 3) {
    uv[k++] = (positions[i] - picture.cx) / picture.extent + 0.5;
    uv[k++] = (positions[i + 2] - picture.cz) / picture.extent + 0.5;
  }
  vd.uvs = uv;
  vd.applyToMesh(m);
  m.material = material;
  m.isPickable = false;
  m.receiveShadows = true;
  m.freezeWorldMatrix();
  return m;
}

/** The same triangles less those under the pyramid: within `half` m of its middle, where the passages run. */
export function cutSquare({ positions: p, indices: t }, half) {
  const pos = [...p], out = [];
  const put = (poly) => {
    const base = pos.length / 3;
    for (const v of poly) pos.push(...v);
    for (let i = 2; i < poly.length; i++) out.push(base, base + i - 1, base + i);
  };
  // Keeps the side of the line where d(v) > 0.
  const clip = (poly, d) => {
    const r = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], da = d(a), db = d(b);
      if (da > 0) r.push(a);
      if (da > 0 !== db > 0) r.push(a.map((v, k) => v + ((b[k] - v) * da) / (da - db)));
    });
    return r;
  };
  const sides = [(v) => v[0] - half, (v) => -half - v[0], (v) => v[2] - half, (v) => -half - v[2]];
  for (let i = 0; i < t.length; i += 3) {
    let poly = [0, 1, 2].map((k) => [p[t[i + k] * 3], p[t[i + k] * 3 + 1], p[t[i + k] * 3 + 2]]);
    if (sides.some((d) => poly.every((v) => d(v) >= 0))) {
      out.push(t[i], t[i + 1], t[i + 2]);
      continue;
    }
    for (const d of sides) {
      const part = clip(poly, d);
      if (part.length > 2) put(part);
      poly = clip(poly, (v) => -d(v));
      if (poly.length < 3) break;
    }
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(out) };
}

/** Unseen meshes to stand and teleport on: the near ground's triangles in 256 m squares, out to `reach` m. */
export function walkingFloors(scene, { positions: p, indices: t }, reach) {
  const cells = new Map();
  for (let i = 0; i < t.length; i += 3) {
    const x = (p[t[i] * 3] + p[t[i + 1] * 3] + p[t[i + 2] * 3]) / 3, z = (p[t[i] * 3 + 2] + p[t[i + 1] * 3 + 2] + p[t[i + 2] * 3 + 2]) / 3;
    if (Math.hypot(x, z) > reach) continue;
    const k = `${Math.floor(x / 256)},${Math.floor(z / 256)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(t[i], t[i + 1], t[i + 2]);
  }
  return [...cells.values()].map((idx, n) => {
    const map = new Map(), pos = [], out = idx.map((v) => {
      if (!map.has(v)) {
        map.set(v, pos.length / 3);
        pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
      }
      return map.get(v);
    });
    const m = new Mesh(`plateau-floor-${n}`, scene);
    const vd = new VertexData();
    vd.positions = pos;
    vd.indices = out;
    vd.applyToMesh(m);
    // Not drawn, but hit by the rays that find the floor.
    m.visibility = 0;
    m.freezeWorldMatrix();
    return m;
  });
}

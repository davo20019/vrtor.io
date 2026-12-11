// The real heart: a donor's, scanned whole at the ESRF synchrotron (assets-src/heart/real). Two meshes, what shows
// from outside and what shows once it is cut, coloured per vertex from the scan; the shader adds what is finer than a
// triangle (0.5 mm): fat's lobules, the muscle's grain, the wet film over both.
import {
  Constants, LoadAssetContainerAsync, MaterialPluginBase, Matrix, Mesh, MeshBuilder, PBRMaterial, Plane, RawTexture, RawTexture3D, Texture, TransformNode,
  Vector3, VertexBuffer,
} from '@babylonjs/core';

const SIZE = 256, GRAD = 64;
let noiseTex = null;
/** R: height. G, B: its slopes along u and v (per tile, / GRAD, + 0.5). A: a slow blotch. Tiles. */
function noiseTexture(scene) {
  if (noiseTex) return noiseTex;
  let seed = 20261210;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (cells) => {
    const grid = Float32Array.from({ length: cells * cells }, rand), out = new Float32Array(SIZE * SIZE);
    const s = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * cells, fy = (y / SIZE) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells, tx = s(fx - x0), ty = s(fy - y0);
      const a = grid[y0 * cells + x0], b = grid[y0 * cells + x1], c = grid[y1 * cells + x0], d = grid[y1 * cells + x1];
      out[y * SIZE + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
    return out;
  };
  const fine = layer(64), mid = layer(20), big = layer(5);
  const h = fine.map((v, i) => 0.45 * v + 0.55 * mid[i]);
  const at = (x, y) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    data[i] = byte(at(x, y));
    data[i + 1] = byte((((at(x + 1, y) - at(x - 1, y)) / 2) * SIZE) / GRAD + 0.5);
    data[i + 2] = byte((((at(x, y + 1) - at(x, y - 1)) / 2) * SIZE) / GRAD + 0.5);
    data[i + 3] = byte(big[y * SIZE + x]);
  }
  noiseTex = RawTexture.CreateRGBATexture(data, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  noiseTex.wrapU = noiseTex.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  noiseTex.anisotropicFilteringLevel = 4;
  return noiseTex;
}

/** A repeat of the noise over the surface (m): its coarse cells come out as fat's 2 mm lobules. */
const TILE = 0.04;
const f = (x) => { const s = String(Number(x.toPrecision(8))); return /[.e]/.test(s) ? s : `${s}.0`; };

/** What the beat is doing now, and how far the cut's face shows the scan itself (0: flesh, 1: the scan's greys). */
const state = { relax: 0, fill: 0, scan: 0 };

class RealPlugin extends MaterialPluginBase {
  constructor(material, beat) {
    super(material, 'RealHeart', 210, { REALHEART: false }, false, false);
    this.beat = beat;
    this.registerForExtraEvents = true;
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }
  getClassName() { return 'RealHeart'; }
  prepareDefines(defines) { defines.REALHEART = true; }
  getAttributes(attributes) { if (!attributes.includes('uv')) attributes.push('uv'); }
  getSamplers(s) { s.push('realNoise', 'realBeatV', 'realBeatA'); }
  getUniforms() { return { ubo: [{ name: 'realState', size: 4, type: 'vec4' }], vertex: 'uniform vec4 realState;' }; }
  bindForSubMesh(ubo, scene) { ubo.setTexture('realNoise', noiseTexture(scene)); }
  hardBindForSubMesh(ubo) {
    ubo.updateFloat4('realState', state.relax, state.fill, 0, 0);
    ubo.setTexture('realBeatV', this.beat.relax);
    ubo.setTexture('realBeatA', this.beat.fill);
  }
  getCustomCode(type) {
    if (type === 'vertex') {
      const h = this.beat.half;
      return {
        CUSTOM_VERTEX_DEFINITIONS: `varying vec3 vRP; varying vec3 vRN; varying vec2 vRA;
uniform highp sampler3D realBeatV; uniform highp sampler3D realBeatA;
#ifndef UV1
attribute vec2 uv;
#endif`,
        CUSTOM_VERTEX_UPDATE_POSITION: `{
  vec3 bq = positionUpdated / vec3(${f(h[0] * 2)}, ${f(h[1] * 2)}, ${f(h[2] * 2)}) + 0.5;
  positionUpdated += texture(realBeatV, bq).xyz * realState.x + texture(realBeatA, bq).xyz * realState.y;
}`,
        CUSTOM_VERTEX_MAIN_END: 'vRP = position; vRN = normal; vRA = uv;',
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying vec3 vRP; varying vec3 vRN; varying vec2 vRA; uniform sampler2D realNoise; float realOpen = 1.0;
vec4 realTap(vec2 p) { vec4 t = texture2D(realNoise, p); return vec4(t.r, (t.gb - 0.5) * ${GRAD.toFixed(1)}, t.a); }`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{
  vec3 bp = vRP * ${f(1 / TILE)}, w = vRN * vRN; w /= (w.x + w.y + w.z + 1e-5);
  vec4 tx = realTap(bp.zy), ty = realTap(bp.xz + 0.37), tz = realTap(bp.xy + 0.71);
  float h = tx.x * w.x + ty.x * w.y + tz.x * w.z, blotch = tx.w * w.x + ty.w * w.y + tz.w * w.z;
  vec3 g = ${f(1 / TILE)} * (w.x * vec3(0.0, tx.z, tx.y) + w.y * vec3(ty.y, 0.0, ty.z) + w.z * vec3(tz.y, tz.z, 0.0));
  float fat = vRA.y;
  // fat: lobules, deeper yellow between them; muscle: a fine grain, mottled where blood pools
  surfaceAlbedo *= mix(vec3(1.0 + 0.3 * (h - 0.5)) * mix(vec3(1.08, 1.02, 1.0), vec3(0.88, 0.8, 0.83), smoothstep(0.3, 0.75, blotch)),
                       mix(vec3(0.93, 0.85, 0.72), vec3(1.05, 1.05, 1.04), smoothstep(0.2, 0.75, h * 0.6 + blotch * 0.4)), fat);
  realOpen = 0.2 + 0.8 * vRA.x;
  surfaceAlbedo *= pow(vec3(realOpen), vec3(0.55, 1.0, 1.05));
  float amp = mix(0.00007, 0.00016, fat);
  vec3 dBx = dFdx(vRP), dBy = dFdy(vRP), dWx = dFdx(vPositionW), dWy = dFdy(vPositionW);
  float sc = length(dWx) / max(length(dBx), 1e-9);              // how big it is being shown
  float dhx = dot(g, dBx) * amp * sc, dhy = dot(g, dBy) * amp * sc;
  vec3 r1 = cross(dWy, normalW), r2 = cross(normalW, dWx);
  float det = dot(dWx, r1);
  normalW = normalize(abs(det) * normalW - sign(det) * (dhx * r1 + dhy * r2));
}`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef REFLECTION
finalRadianceScaled *= realOpen;
#endif
#ifdef CLEARCOAT
clearcoatOut.finalClearCoatRadianceScaled *= realOpen;
#endif`,
    };
  }
}

/** The face of a cut: a plane that shows the scan where it passes through tissue and nothing where it doesn't. */
class FacePlugin extends MaterialPluginBase {
  constructor(material, meta) {
    super(material, 'RealFace', 211, { REALFACE: false }, false, false);
    this.meta = meta;
    this.volume = null;
    this.registerForExtraEvents = true;
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }
  getClassName() { return 'RealFace'; }
  prepareDefines(defines) { defines.REALFACE = true; }
  isReadyForSubMesh() { return !!this.volume; }
  getSamplers(s) { s.push('realVol'); }
  getUniforms() { return { ubo: [{ name: 'realFace', size: 4, type: 'vec4' }], fragment: 'uniform vec4 realFace;' }; }
  hardBindForSubMesh(ubo) {
    ubo.updateFloat4('realFace', state.scan, 0, 0, 0);
    ubo.setTexture('realVol', this.volume);
  }
  getCustomCode(type) {
    if (type === 'vertex') return { CUSTOM_VERTEX_DEFINITIONS: 'varying vec3 vHP;', CUSTOM_VERTEX_MAIN_END: 'vHP = position;' };
    // model (m) -> scan (mm): the transpose of M; then to the grid's 0..1
    const { M, centre_mm: c, volume: v } = this.meta;
    const span = v.dims.map((d) => d * v.step_mm);
    const row = (k) => `(${f(M[0][k])} * mm.x + ${f(M[1][k])} * mm.y + ${f(M[2][k])} * mm.z - ${f(v.origin_mm[k])}) / ${f(span[k])} + ${f(0.5 / v.dims[k])}`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying vec3 vHP; uniform highp sampler3D realVol; vec2 realHere; vec3 realQ;
vec3 realLin(vec3 c) { return pow(c, vec3(2.2)); }`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `vec3 mm = vHP * 1000.0 + vec3(${c.map(f).join(', ')});
realQ = vec3(${[0, 1, 2].map(row).join(', ')});
if (any(lessThan(realQ, vec3(0.0))) || any(greaterThan(realQ, vec3(1.0)))) discard;
realHere = texture(realVol, realQ).rg;
if (realHere.r < 0.5) discard;`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `{
  float v = realHere.g * ${f(v.grey[1] - v.grey[0])} + ${f(v.grey[0])};
  vec3 fatC = realLin(vec3(0.90, 0.76, 0.47)), gap = realLin(vec3(0.26, 0.07, 0.06)), mus = realLin(vec3(0.42, 0.125, 0.11)), musHi = realLin(vec3(0.52, 0.2, 0.165)), col = realLin(vec3(0.92, 0.84, 0.73));
  vec3 c = mix(fatC, gap, smoothstep(500.0, 1300.0, v));
  c = mix(c, mus, smoothstep(1500.0, 2700.0, v));
  c = mix(c, musHi, smoothstep(2900.0, 3700.0, v));
  c = mix(c, col, smoothstep(4000.0, 5800.0, v));
  float g = clamp((v + 200.0) / 5200.0, 0.0, 1.0);
  surfaceAlbedo = mix(c, vec3(g * g * 0.5), realFace.x);
  // sheets of muscle stand a little proud of the gaps between them
  float dx = dFdx(realHere.g), dy = dFdy(realHere.g);
  vec3 wx = dFdx(vPositionW), wy = dFdy(vPositionW);
  normalW = normalize(normalW - (normalize(wx) * dx + normalize(wy) * dy) * 2.2 * (1.0 - realFace.x));
}`,
    };
  }
}

const gunzip = async (url) => new Uint8Array(await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

/**
 * The real heart under a node `root` (life size, its middle at the origin, standing as a heart stands in the chest).
 * `models`: the models' folder, with a trailing slash; `v`: their version.
 */
export async function createReal(scene, models, v, onProgress) {
  const root = new TransformNode('real', scene);
  const meta = await (await fetch(`${models}real.json?v=${v}`)).json();
  const [container, beatBytes] = await Promise.all([
    LoadAssetContainerAsync(`${models}real.glb?v=${v}`, scene, { pluginOptions: { gltf: { onProgress } } }),
    gunzip(`${models}real-beat.bin?v=${v}`),
  ]);
  container.addAllToScene();
  for (const r of container.rootNodes) r.parent = root;
  const find = (n) => container.meshes.find((m) => m.name === n || m.name.startsWith(`${n}_`));
  const out = find('real_out'), inside = find('real_in');
  const meshes = [out, inside];
  // the file's positions are packed into a unit box with the box's size on the node: unpack, so a vertex is in metres
  for (const m of meshes) {
    m.rotationQuaternion ??= m.rotation.toQuaternion();
    m.bakeTransformIntoVertices(Matrix.Compose(m.scaling, m.rotationQuaternion, m.position));
    m.position.setAll(0); m.scaling.setAll(1); m.rotationQuaternion.set(0, 0, 0, 1);
    m.refreshBoundingInfo();

  }
  const local = out.parent;                         // glTF's own frame: x the patient's left, y up, z front
  noiseTexture(scene);
  const [bx, by, bz] = meta.beat.dims;
  const grid = new Uint16Array(beatBytes.buffer), half = bx * by * bz * 4;
  const field = (k) => {
    const t = new RawTexture3D(grid.subarray(k * half, (k + 1) * half), bx, by, bz, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
    t.wrapU = t.wrapV = t.wrapR = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    return t;
  };
  const half2float = (h) => {
    const e = (h >> 10) & 31, m = (h & 1023) / 1024;
    return (h & 32768 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m) : 2 ** -14 * m);
  };
  /** How the beat moves a place in the model's frame: { relax, fill }, each a vector for a whole unit of it. */
  function sway(p) {
    const g = [bx, by, bz], x = [p.x, p.y, p.z].map((c, k) => Math.max(0, Math.min(g[k] - 1.001, (c / (2 * meta.beat.half[k]) + 0.5) * g[k] - 0.5)));
    const i0 = x.map(Math.floor);
    const read = (k) => {
      const o = [0, 0, 0];
      for (let c = 0; c < 8; c++) {
        const at = [0, 1, 2].map((j) => i0[j] + ((c >> j) & 1)), w = [0, 1, 2].reduce((q, j) => q * ((c >> j) & 1 ? x[j] - i0[j] : 1 - x[j] + i0[j]), 1);
        const base = k * half + (at[2] * by * bx + at[1] * bx + at[0]) * 4;
        for (let j = 0; j < 3; j++) o[j] += w * half2float(grid[base + j]);
      }
      return new Vector3(...o);
    };
    return { relax: read(0), fill: read(1) };
  }
  const beat = { relax: field(0), fill: field(1), half: meta.beat.half };
  const wet = (mat) => {
    mat.backFaceCulling = false;
    mat.metallic = 0;
    mat.roughness = 0.44;
    mat.clearCoat.isEnabled = true;
    mat.clearCoat.intensity = 0.9;
    mat.clearCoat.roughness = 0.16;
  };
  const mats = [];
  for (const m of meshes) {
    if (mats.includes(m.material)) m.material = new PBRMaterial(`${m.name}-mat`, scene);
    mats.push(m.material);
    m.isPickable = false;        // a headset's pointers would test every triangle, every frame: hit() asks when it matters
    wet(m.material);
    new RealPlugin(m.material, beat);
    m.useVertexColors = true;
    m.hasVertexAlpha = false;
  }



  // ---- the cut
  const face = MeshBuilder.CreatePlane('real-face', { size: 1, updatable: true }, scene);
  face.parent = local;
  face.isPickable = false;
  face.alwaysSelectAsActiveMesh = true;
  const faceMat = new PBRMaterial('real-face', scene);
  wet(faceMat);
  faceMat.roughness = 0.6;
  faceMat.clearCoat.intensity = 0.3;
  faceMat.clearCoat.roughness = 0.3;
  const faceLook = new FacePlugin(faceMat, meta);
  face.material = faceMat;
  face.setEnabled(false);
  let loading = null, solid = null;
  const loadVolume = () => loading ??= (async () => {
    const b = await gunzip(`${models}real-volume.bin?v=${v}`);
    const [x, y, z] = meta.volume.dims, n = x * y * z, rg = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) { rg[i * 2] = b[i]; rg[i * 2 + 1] = b[n + i]; }
    const t = new RawTexture3D(rg, x, y, z, Constants.TEXTUREFORMAT_RG, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_UNSIGNED_BYTE);
    t.wrapU = t.wrapV = t.wrapR = Constants.TEXTURE_CLAMP_ADDRESSMODE;
    faceLook.volume = t;
    solid = b.subarray(0, n);
  })().catch((err) => { loading = null; throw err; });
  let cut = null;                                   // { point, normal } in the model's frame; the normal's side goes
  const world = new Plane(0, 0, 0, 0);
  function place() {
    if (!cut) return;
    const n = cut.normal, u = Vector3.Cross(Math.abs(n.y) < 0.9 ? Vector3.Up() : Vector3.Right(), n).normalize(), w = Vector3.Cross(n, u), S = 0.11;
    const pos = [], nor = [];
    // the plane passes through the point nearest the heart's middle, so its square covers the heart
    const p = n.scale(Vector3.Dot(n, cut.point));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = p.add(u.scale(a * S)).addInPlace(w.scale(b * S)); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); }
    face.updateVerticesData(VertexBuffer.PositionKind, pos);
    face.updateVerticesData(VertexBuffer.NormalKind, nor);
    face.refreshBoundingInfo();
  }
  scene.onBeforeRenderObservable.add(() => {
    if (!cut || !root.isEnabled()) return;
    const wm = local.computeWorldMatrix(true);
    const p = Vector3.TransformCoordinates(cut.point, wm), n = Vector3.TransformNormal(cut.normal, wm).normalize();
    world.normal.copyFrom(n);
    world.d = -Vector3.Dot(n, p);
  });

  const api = {
    root, meta, meshes, local, size: meta.size_mm.map((s) => s / 1000),
    /** A place in the scan (voxels, z y x in its box) as a point in the model's frame (m). */
    at([z, y, x]) {
      const q = [x, y, z].map((k) => k * meta.vox_mm);
      return new Vector3(...[0, 1, 2].map((r) => (meta.M[r][0] * q[0] + meta.M[r][1] * q[1] + meta.M[r][2] * q[2] - meta.centre_mm[r]) / 1000));
    },
    get cut() { return cut; },
    /** Cuts it: everything on the normal's side of the plane goes. null: whole again. */
    async setCut(c) {
      if (c && !faceLook.volume) await loadVolume();
      cut = c;
      place();
      face.setEnabled(!!c);
      for (const m of mats) m.clipPlane = c ? world : null;
    },
    set scan(k) { state.scan = k; },
    get scan() { return state.scan; },
    /** squeeze: 0 relaxed, 1 squeezed (as the scan is); fill: how full the atria are, 0 to 1. */
    beat(squeeze, fill) {
      state.relax = 1 - squeeze;
      state.fill = fill - 0.5;
    },
    preload: loadVolume,
    sway,
    /** Where the beat puts a place now. */
    moved: (p, sw) => p.add(sw.relax.scale(state.relax)).addInPlace(sw.fill.scale(state.fill)),
    /** The nearest point of the outer surface to a place: { point, normal }. */
    surface(p) {
      const pos = out.getVerticesData(VertexBuffer.PositionKind), nor = out.getVerticesData(VertexBuffer.NormalKind);
      let best = 0, bd = Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const d = (pos[i] - p.x) ** 2 + (pos[i + 1] - p.y) ** 2 + (pos[i + 2] - p.z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return { point: new Vector3(pos[best], pos[best + 1], pos[best + 2]), normal: new Vector3(nor[best], nor[best + 1], nor[best + 2]) };
    },
    /** Whether a place (the model's frame) is in tissue; only once the solid is loaded. */
    solidAt(p) {
      if (!solid) return false;
      const { M, centre_mm: c, volume: q } = meta, mm = [p.x * 1000 + c[0], p.y * 1000 + c[1], p.z * 1000 + c[2]];
      const i = [0, 1, 2].map((k) => Math.round((M[0][k] * mm[0] + M[1][k] * mm[1] + M[2][k] * mm[2] - q.origin_mm[k]) / q.step_mm));
      if (i.some((v2, k) => v2 < 0 || v2 >= q.dims[k])) return false;
      return solid[(i[2] * q.dims[1] + i[1]) * q.dims[0] + i[0]] > 127;
    },
    /** What a ray (world) meets first, as it is cut now: a point in the model's frame, or null. */
    hit(ray) {
      const inv = Matrix.Invert(local.computeWorldMatrix(true));
      const o = Vector3.TransformCoordinates(ray.origin, inv), d = Vector3.TransformNormal(ray.direction, inv).normalize();
      const found = [];
      const side = (p) => (cut ? Vector3.Dot(p.subtract(cut.point), cut.normal) : -1);
      if (cut) {
        const t = Vector3.Dot(cut.point.subtract(o), cut.normal) / Vector3.Dot(d, cut.normal);
        const p = o.add(d.scale(t));
        if (t > 0 && this.solidAt(p)) found.push({ t, p });
      }
      for (const h of scene.multiPickWithRay(ray, (m) => meshes.includes(m)) ?? []) {
        const p = Vector3.TransformCoordinates(h.pickedPoint, inv);
        if (side(p) <= 0) found.push({ t: Vector3.Dot(p.subtract(o), d), p });
      }
      found.sort((a, b) => a.t - b.t);
      return found[0]?.p ?? null;
    },
  };
  return api;
}

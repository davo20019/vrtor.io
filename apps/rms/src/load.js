// Loads a place's model (Draco GLB from assets-src/rms) and gives its meshes materials by name.
import { DracoDecoder, LoadAssetContainerAsync, MaterialPluginBase, PBRMaterial, Color3, SphericalPolynomial, Texture, VertexBuffer, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

const BASE = import.meta.env.BASE_URL;
// The Draco decoder is served from this app, not a third-party CDN.
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};

/** Resolves to { root, meshes, walk }: `walk` are the unseen surfaces feet stand on. */
export async function loadModel(scene, name, onProgress) {
  const c = await LoadAssetContainerAsync(`${BASE}models/${name}.glb`, scene, {
    onProgress: (e) => e.lengthComputable && onProgress?.(e.loaded / e.total),
  });
  c.addAllToScene();
  const root = c.meshes[0];
  root.name = name;
  const meshes = [], walk = [];
  for (const m of c.meshes) {
    if (!m.getTotalVertices()) continue;
    const mat = m.material?.name ?? '';
    m.metadata = { mat };
    m.hasVertexAlpha = false;
    m.computeWorldMatrix(true);
    if (mat === 'walk') {
      m.isVisible = false;
      walk.push(m);
    } else meshes.push(m);
  }
  for (const m of c.materials) m.dispose();
  return { root, meshes, walk };
}

/** The baked light is stored as square roots (so the dark keeps its steps); this puts it back. */
export function decodeColors(m, f = (r, g, b) => [r * r, g * g, b * b, 1]) {
  const c = m.getVerticesData(VertexBuffer.ColorKind);
  if (!c) return null;
  const n = m.getTotalVertices(), k = c.length / n;
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) out.set(f(c[i * k], c[i * k + 1], c[i * k + 2], k > 3 ? c[i * k + 3] : 1), i * 4);
  return out;
}

const textures = new Map();
/** A texture from public/tex; `size`: metres one repeat covers (the models' UVs are in metres), or [u, v]. */
export function tex(scene, name, size = 1) {
  const key = `${name}:${size}`;
  if (textures.has(key)) return textures.get(key);
  const t = new Texture(`${BASE}tex/${name}.webp`, scene, false, false);
  const [u, v] = Array.isArray(size) ? size : [size, size];
  t.uScale = 1 / u;
  t.vScale = 1 / v;
  t.anisotropicFilteringLevel = 8;
  textures.set(key, t);
  return t;
}

/** Where the baked light is low, the polish is low too: without this, dark corners shine with the room's reflection. */
class BakedGloss extends MaterialPluginBase {
  constructor(m) {
    super(m, 'BakedGloss', 200, { BAKEDGLOSS: false });
    this._enable(true);
  }
  prepareDefines(defines) { defines.BAKEDGLOSS = true; }
  getClassName() { return 'BakedGloss'; }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#if defined(BAKEDGLOSS) && defined(VERTEXCOLOR) && defined(REFLECTION)
  finalRadianceScaled *= min(1.0, 1.3 * dot(vColor.rgb, vec3(0.333)));
#endif
`,
    };
  }
}

const col = (h) => (typeof h === 'string' ? Color3.FromHexString(h).toLinearSpace() : new Color3(...h));
/** A PBR material from a few words: { color, tex, size, bump, level, rough, metal, emit, emitTex, alpha, two }. */
export function material(scene, name, o) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = col(o.color ?? '#ffffff');
  m.metallic = o.metal ?? 0;
  m.roughness = o.rough ?? 0.7;
  if (o.tex) m.albedoTexture = tex(scene, o.tex, o.size);
  if (o.bump) {
    m.bumpTexture = tex(scene, o.bump, o.bumpSize ?? o.size);
    m.bumpTexture.level = o.level ?? 1;
    m.invertNormalMapX = true;
  }
  if (o.emit) m.emissiveColor = col(o.emit).scale(o.power ?? 1);
  if (o.emitTex) m.emissiveTexture = tex(scene, o.emitTex, o.size);
  if (o.alpha) m.alpha = o.alpha;
  m.backFaceCulling = !o.two;
  if (o.two) m.twoSidedLighting = true;
  m.environmentIntensity = o.env ?? 1;
  m.maxSimultaneousLights = o.lights ?? 2;
  if (o.spec !== undefined) m.specularIntensity = o.spec;
  new BakedGloss(m);
  return m;
}

/** Gives a cube texture the same light from every side, so baked light alone shapes a room. */
export function evenLight(texture, level) {
  const p = new SphericalPolynomial();
  p.xx = new Vector3(level, level, level);
  p.yy = p.xx.clone();
  p.zz = p.xx.clone();
  texture.sphericalPolynomial = p;
}

// How the cells' surfaces look: wet, soft and a little see-through, as living membranes are, with a fine grain so
// that close up nothing is plain plastic. Everything is in one small shader add-on:
//
//   grain   relief and mottling from one tiling noise, in the part's own space (it stays on a part you take out)
//   film    a paler, milky edge where a surface turns away from you
//   jelly   the further a thing is behind the animal cell's cut face, the more of the cytosol is in front of it
//
// A headset can't afford the full lighting at two big eyes (25 frames a second on a Quest 3): there, setLite(true) swaps
// it for a few lines that come close to it (the UNLIT half below), with one look at the noise in place of three.
//
// How much light gets into each crease comes with the mesh, as its vertex colours.
import { Color3, Constants, MaterialPluginBase, PBRMaterial, RawTexture, Texture } from '@babylonjs/core';

const SIZE = 256;
let noise = null;

function valueNoise(cells, rand) {
  const grid = Float32Array.from({ length: cells * cells }, rand);
  const out = new Float32Array(SIZE * SIZE);
  const s = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y = 0; y < SIZE; y++) {
    const fy = (y / SIZE) * cells, y0 = Math.floor(fy), ty = s(fy - y0), y1 = (y0 + 1) % cells;
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * cells, x0 = Math.floor(fx), tx = s(fx - x0), x1 = (x0 + 1) % cells;
      const a = grid[y0 * cells + x0], b = grid[y0 * cells + x1], c = grid[y1 * cells + x0], d = grid[y1 * cells + x1];
      out[y * SIZE + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

/** R: height. G, B: its slopes (x 1/64, + 0.5). A: slow blotches. */
function noiseTexture(scene) {
  if (noise) return noise;
  let seed = 20261210;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const fine = valueNoise(64, rand), mid = valueNoise(24, rand), big = valueNoise(5, rand), big2 = valueNoise(11, rand);
  const h = fine.map((v, i) => 0.6 * v + 0.4 * mid[i]);
  const at = (x, y) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const px = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      px[i * 4] = byte(h[i]);
      px[i * 4 + 1] = byte((((at(x + 1, y) - at(x - 1, y)) / 2) * SIZE) / 64 + 0.5);
      px[i * 4 + 2] = byte((((at(x, y + 1) - at(x, y - 1)) / 2) * SIZE) / 64 + 0.5);
      px[i * 4 + 3] = byte(0.6 * big[i] + 0.4 * big2[i]);
    }
  }
  noise = RawTexture.CreateRGBATexture(px, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  noise.wrapU = noise.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
  noise.anisotropicFilteringLevel = 4;
  return noise;
}

/** The animal cell's cytosol: what's behind its cut face (the plane z = `z`, on the side x > `x`) fades into `color`. */
export const JELLY = { x: 0.9, z: 0, density: 0, color: Color3.FromHexString('#22343f').toLinearSpace() };

/** The way to the main lamp (main.js's key light). */
const KEY = 'vec3(-0.3304, 0.7553, 0.5665)';

/**
 * The milky edge fades where the surface turns faster than the pixels can follow: on the scan's small, crinkled parts it
 * lit up a different sliver of each silhouette every frame as the head moved, the main sparkle close to the animal cell
 * (4.6% of the view to 3.1%). Broad surfaces keep it.
 */
const FILM_STEADY = 'clamp(1.0 - 6.0 * length(fwidth(normalW)), 0.0, 1.0)';

const LITE = `
{
  vec2 uv = (vCellP.xy + vCellP.z * vec2(0.61, 0.37)) / cellLook.x;
  vec4 t = texture2D(cellNoise, uv);
  vec3 alb = surfaceAlbedo * (1.0 + cellLook.z * (t.r - 0.5) * 2.0) * (1.0 + cellLook.w * (t.a - 0.5) * 2.0);
  vec3 V = normalize(vEyePosition.xyz - vPositionW);
  vec3 N = normalW * (dot(normalW, V) < 0.0 ? -1.0 : 1.0);
  vec2 slope = (t.gb - 0.5) * (64.0 * cellLook.y / cellLook.x);
  vec3 g = vec3(slope, dot(slope, vec2(0.61, 0.37)));
  N = normalize(N - g + N * dot(N, g));
  float slant = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  alb = mix(alb, cellFilm.rgb, cellFilm.a * slant * slant * FILM_STEADY);
  float open = 1.0;
#ifdef VERTEXCOLOR
  open = vColor.r;
#endif
  vec3 light = mix(vec3(0.15, 0.15, 0.16), vec3(0.42, 0.40, 0.38), N.y * 0.5 + 0.5) + vec3(0.10) * max(N.z, 0.0);
  light += vec3(1.5, 1.39, 1.28) * max(dot(N, ${KEY}), 0.0) + vec3(0.28, 0.34, 0.42) * max(dot(N, vec3(-0.276, 0.276, -0.92)), 0.0);
  float shine = max(dot(N, normalize(${KEY} + V)), 0.0);
  shine *= shine; shine *= shine; shine *= shine; shine *= shine; shine *= shine;
  float edge = slant * slant;
  surfaceAlbedo = alb * light * LITE_LEVEL + open * (0.16 * shine + 0.10 * edge * edge);
  float deep = (1.0 - exp(-max(0.0, cellJelly.y - vPositionW.z) * cellJelly.z)) * step(cellJelly.x, vPositionW.x);
  surfaceAlbedo = mix(surfaceAlbedo, cellJellyColor.rgb, deep);
}`.replaceAll('LITE_LEVEL', '0.8').replaceAll('FILM_STEADY', FILM_STEADY);

const FRAGMENT = `
#ifdef CELL_LOOK
#ifdef UNLIT
${LITE}
#else
{
  vec3 p = vCellP;
  vec3 dPx = dFdx(p), dPy = dFdy(p);
  vec3 nP = normalize(cross(dPx, dPy) + vec3(1e-12));
  vec3 w = nP * nP;
  float inv = 1.0 / cellLook.x;
  vec4 tx = texture2D(cellNoise, p.zy * inv), ty = texture2D(cellNoise, p.xz * inv + 0.37), tz = texture2D(cellNoise, p.xy * inv + 0.71);
  float h = tx.r * w.x + ty.r * w.y + tz.r * w.z;
  float blotch = tx.a * w.x + ty.a * w.y + tz.a * w.z;
  vec3 g = inv * 64.0 * (w.x * vec3(0.0, tx.b - 0.5, tx.g - 0.5) + w.y * vec3(ty.g - 0.5, 0.0, ty.b - 0.5) + w.z * vec3(tz.g - 0.5, tz.b - 0.5, 0.0));
  surfaceAlbedo *= (1.0 + cellLook.z * (h - 0.5) * 2.0) * (1.0 + cellLook.w * (blotch - 0.5) * 2.0);
  float slant = 1.0 - abs(dot(normalize(vEyePosition.xyz - vPositionW), normalW));
  surfaceAlbedo = mix(surfaceAlbedo, cellFilm.rgb, cellFilm.a * slant * slant * FILM_STEADY);
#ifdef NORMAL
  vec3 dWx = dFdx(vPositionW), dWy = dFdy(vPositionW);
  float hx = dot(g, dPx) * cellLook.y, hy = dot(g, dPy) * cellLook.y;
  vec3 r1 = cross(dWy, normalW), r2 = cross(normalW, dWx);
  float det = dot(dWx, r1);
  vec3 bent = abs(det) * normalW - sign(det) * (hx * r1 + hy * r2);
  float len2 = dot(bent, bent);
  if (len2 > 1e-26) normalW = bent / sqrt(len2);
#endif
}
#endif
#endif`.replaceAll('FILM_STEADY', FILM_STEADY);

const FRAGMENT_END = `
#if defined(CELL_LOOK) && !defined(UNLIT)
{
#ifdef VERTEXCOLOR
#ifdef REFLECTION
  finalRadianceScaled *= vColor.r;
#endif
#ifdef SPECULARTERM
  finalSpecularScaled *= vColor.r;
#endif
#endif
  float deep = (1.0 - exp(-max(0.0, cellJelly.y - vPositionW.z) * cellJelly.z)) * step(cellJelly.x, vPositionW.x);
  finalDiffuse *= 1.0 - deep;
  finalIrradiance *= 1.0 - deep;
#ifdef REFLECTION
  finalRadianceScaled *= 1.0 - deep;
#endif
#ifdef SPECULARTERM
  finalSpecularScaled *= 1.0 - deep;
#endif
  finalEmissive = mix(finalEmissive, cellJellyColor.rgb, deep);
}
#endif`;

class CellLook extends MaterialPluginBase {
  constructor(material, look) {
    super(material, 'CellLook', 220, { CELL_LOOK: false }, true, true);
    this.look = look;
  }
  getClassName() {
    return 'CellLook';
  }
  prepareDefines(defines) {
    defines.CELL_LOOK = true;
  }
  getSamplers(samplers) {
    samplers.push('cellNoise');
  }
  getUniforms() {
    const names = ['cellLook', 'cellFilm', 'cellJelly', 'cellJellyColor'];
    return { ubo: names.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: `#ifdef CELL_LOOK\n${names.map((n) => `uniform vec4 ${n};`).join('\n')}\n#endif` };
  }
  bindForSubMesh(ubo, scene) {
    const l = this.look;
    ubo.updateFloat4('cellLook', l.tile, l.amp, l.tone, l.blotch);
    ubo.updateFloat4('cellFilm', l.film.r, l.film.g, l.film.b, l.filmK);
    ubo.updateFloat4('cellJelly', JELLY.x, JELLY.z, JELLY.density, 0);
    ubo.updateFloat4('cellJellyColor', JELLY.color.r, JELLY.color.g, JELLY.color.b, 0);
    ubo.setTexture('cellNoise', noiseTexture(scene));
  }
  getCustomCode(type) {
    if (type === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: '#ifdef CELL_LOOK\nvarying vec3 vCellP;\n#endif',
        CUSTOM_VERTEX_MAIN_BEGIN: '#ifdef CELL_LOOK\nvCellP = position;\n#endif',
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: '#ifdef CELL_LOOK\nvarying vec3 vCellP;\nuniform sampler2D cellNoise;\n#endif',
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: FRAGMENT,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: FRAGMENT_END,
    };
  }
}

const materials = new Map();
/**
 * A living surface. Colours sRGB hex. `alpha` < 1 is seen through; `glow` is the light scattered about inside it;
 * `grain` { tile, amp, tone, blotch } its texture (metres; false for none); `film` the colour at its edge and `filmK` how strong.
 */
export function mat(scene, key, { color, rough = 0.42, alpha = 1, glow = 0.06, sheen = 0, grain = {}, film = null, filmK = 0.28, cull = false }) {
  if (materials.has(key)) return materials.get(key);
  const m = new PBRMaterial(`m-${key}`, scene);
  const c = Color3.FromHexString(color).toLinearSpace();
  m.albedoColor = c;
  m.metallic = 0;
  m.roughness = rough;
  m.indexOfRefraction = 1.42;
  m.enableSpecularAntiAliasing = true;
  m.emissiveColor = c.scale(glow);
  m.backFaceCulling = cull;
  m.twoSidedLighting = !cull;
  if (sheen) {
    m.sheen.isEnabled = true;
    m.sheen.intensity = sheen;
  }
  if (alpha < 1) {
    m.alpha = alpha;
    m.transparencyMode = PBRMaterial.MATERIAL_ALPHABLEND;
  }
  if (grain) {
    const f = film ? Color3.FromHexString(film).toLinearSpace() : Color3.Lerp(c, new Color3(0.9, 0.86, 0.8), 0.6);
    new CellLook(m, { tile: 0.12, amp: 0.00022, tone: 0.16, blotch: 0.16, ...grain, film: f, filmK });
  }
  materials.set(key, m);
  return m;
}

/** The cheap lighting, for a headset (true), or the full (false). */
export function setLite(on) {
  for (const m of materials.values()) {
    m.unfreeze();
    m.unlit = on;
  }
  if (on) setTimeout(() => { for (const m of materials.values()) if (m.unlit) m.freeze(); }, 4000);
}

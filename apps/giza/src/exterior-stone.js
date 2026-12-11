// The materials of the pyramid's outside: the weathered core limestone, near and far, and the white casing as built.
import { Color3, MaterialPluginBase, PBRMaterial, Texture, Vector3 } from '@babylonjs/core';

import { ENTRANCE } from './survey.js';

const BASE = import.meta.env.BASE_URL;

/**
 * The core's limestone in the shader.
 * - Dust: the vertex colour's alpha, 0 to 1, how much pale sand lies there, smoothing the stone and lightening it.
 * - A broad mottle from the same photograph read at a much larger scale, so no tile repeats.
 * - FAR (the shell): its vertices slip in behind the blocks round you as those are made, and come back as they go,
 *   so there is no jump between the two; and with distance its steps flatten to the face's own slope, in shading,
 *   so courses a pixel or two high don't shimmer in a headset.
 */
class CoreStone extends MaterialPluginBase {
  constructor(material, far, state, gable = null) {
    super(material, 'GizaCoreStone', 200, { GIZA_FAR: false, GIZA_GABLE: false }, true, true);
    this.gable = gable;
    this.far = far;
    this.state = state;
  }
  getClassName() { return 'GizaCoreStone'; }
  isCompatible() { return true; }
  prepareDefines(defines) {
    defines.GIZA_FAR = !!this.far;
    defines.GIZA_GABLE = !!this.gable;
  }
  getSamplers(samplers) { samplers.push('gizaGable'); }
  getAttributes(attributes) { if (this.far) attributes.push('inward'); }
  getUniforms() {
    return {
      ubo: [{ name: 'gizaNear', size: 4, type: 'vec4' }, { name: 'gizaSun', size: 4, type: 'vec4' }],
      vertex: 'uniform vec4 gizaNear; uniform vec4 gizaSun;',
      fragment: 'uniform vec4 gizaNear; uniform vec4 gizaSun;',
    };
  }
  bindForSubMesh(ubo) {
    const s = this.state;
    if (!s) return;
    ubo.updateFloat4('gizaNear', s.eye.x, s.eye.y, s.eye.z, s.radius);
    if (this.gable) ubo.setTexture('gizaGable', this.gable);
    ubo.updateFloat4('gizaSun', s.toSun.x, s.toSun.y, s.toSun.z, 0);
  }
  getCustomCode(type) {
    if (type === 'vertex') {
      return {
        // Babylon passes a vertex colour's alpha on only for see-through meshes, so it goes by its own way.
        CUSTOM_VERTEX_DEFINITIONS: `
varying float vGizaA;
#ifdef GIZA_FAR
attribute vec2 inward;
varying vec3 vInward;
#endif`,
        CUSTOM_VERTEX_UPDATE_POSITION: `
#ifdef GIZA_FAR
float gzSink = 1.0 - smoothstep(gizaNear.w - 7.0, gizaNear.w - 1.0, distance(positionUpdated, gizaNear.xyz));
positionUpdated += gzSink * vec3(inward.x * 0.5, -0.35, inward.y * 0.5);
vInward = vec3(inward, gzSink);
#endif`,
        CUSTOM_VERTEX_MAIN_END: `
#ifdef VERTEXCOLOR
vGizaA = color.a;
#else
vGizaA = 0.0;
#endif`,
      };
    }
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
varying float vGizaA;
#ifdef GIZA_GABLE
uniform sampler2D gizaGable;
#endif
#ifdef GIZA_FAR
varying vec3 vInward;
#endif`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
float gzDist = distance(vPositionW, vEyePosition.xyz);
#ifdef GIZA_FAR
// Where it has slipped behind the near blocks it is seen only down their joints: dark.
float gzAo = mix(vGizaA, 0.86, smoothstep(90.0, 420.0, gzDist)) * (1.0 - 0.6 * vInward.z);
#else
float gzDust = clamp(vGizaA, 0.0, 1.0);
float gzAo = 1.0;
#endif
#ifdef GIZA_FAR
// Far off, where a block is a pixel or two, blocks nearer one another in colour.
surfaceAlbedo *= mix(vec3(1.0), vec3(0.90, 0.88, 0.85) / max(vColor.rgb, vec3(0.2)), 0.55 * smoothstep(140.0, 520.0, gzDist));
#endif
#ifdef ALBEDO
// The photograph's mean in linear light is about 0.31 in green.
vec3 gzPos = vPositionW;
float gzBroad = texture2D(albedoSampler, vec2(gzPos.x + gzPos.z * 0.83, gzPos.y * 1.37 + gzPos.z * 0.31) * 0.029).g / 0.31;
surfaceAlbedo *= mix(1.0, gzBroad, 0.45) * gzAo;
#ifdef GIZA_GABLE
// The photograph of the gable on what faces north, with the stone's own grain over it.
vec3 gzPhoto = texture2D(gizaGable, vec2((${(ENTRANCE.x + 4.6).toFixed(3)} - gzPos.x) / 9.2, (gzPos.y - 17.2) / 9.2)).rgb;
gzPhoto *= gzPhoto;
surfaceAlbedo = mix(surfaceAlbedo, gzPhoto * 1.05 * vColor.rgb * (0.45 + 0.55 * dot(surfaceAlbedo, vec3(0.333)) / (0.31 * max(dot(vColor.rgb, vec3(0.333)), 0.01))), smoothstep(0.35, 0.75, vNormalW.z));
#endif
#ifndef GIZA_FAR
float gzGrain = dot(surfaceAlbedo, vec3(0.333));
surfaceAlbedo = mix(surfaceAlbedo, vec3(0.60, 0.485, 0.355) * (0.55 + 1.1 * gzGrain), gzDust * 0.75);
#endif
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef GIZA_FAR
float gzDist = distance(vPositionW, vEyePosition.xyz);
// The face's own slope (51 degrees 52 minutes) as the normal of everything on it.
vec3 gzSlope = vec3(-vInward.x * 0.787, 0.617, -vInward.y * 0.787);
// With the sun behind a face, its treads lie in the shadow of the steps behind them, all of each if the sun is
// lower than the face is steep; and so do its blocks' ends. A normal square to the sun takes the sun's light off.
float gzBack = dot(gizaSun.xz, vInward.xy);
float gzLit = gzBack > 0.0 ? clamp(1.0 - 1.274 * gzBack / max(gizaSun.y, 0.01), 0.0, 1.0) : 1.0;
float gzFront = max(dot(vNormalW.xz, -vInward.xy), 0.0);
if (vNormalW.y < 0.5) gzLit *= 0.6;
vec3 gzShade = normalize(normalW - gizaSun.xyz * max(dot(normalW, gizaSun.xyz), 0.0) + vec3(0.0, 0.001, 0.0));
normalW = normalize(mix(normalW, gzShade, (1.0 - gzFront) * (1.0 - gzLit)));
normalW = normalize(mix(normalW, gzSlope, 0.7 * smoothstep(120.0, 500.0, gzDist)));
#else
// Sand smooths what it lies on.
normalW = normalize(mix(normalW, normalize(vNormalW), 0.7 * clamp(vGizaA, 0.0, 1.0)));
#endif`,
    };
  }
}

/** Where the blocks near you reach to, and the sun: shared by the materials and the blocks (exterior.js). */
export const state = { eye: new Vector3(0, -1e4, 0), radius: 0, toSun: new Vector3(0, 1, 0) };

/**
 * The core's limestone (textures: assets-src/giza/exterior_textures.py). `far`: the shell's version, seen from afar;
 * `gable`: with the photograph of the gable over the entrance on it.
 */
export function coreStone(scene, far = false, gable = false) {
  const m = new PBRMaterial(far ? 'core-far' : gable ? 'gable' : 'core', scene);
  const tex = (file, gamma) => {
    const t = new Texture(`${BASE}tex/${file}`, scene, { noMipmap: false, gammaSpace: gamma });
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  m.albedoTexture = tex('out_stone_albedo.jpg', true);
  m.bumpTexture = tex('out_stone_normal.jpg', false);
  m.bumpTexture.level = 1.1;
  m.albedoColor = new Color3(0.86, 0.82, 0.755);
  m.metallic = 0;
  m.roughness = 0.93;
  m.specularIntensity = 0.5;
  m.environmentIntensity = 0.6;
  m.maxSimultaneousLights = 2;
  m.giza = new CoreStone(m, far, state, gable ? tex('out_gable.jpg', true) : null);
  return m;
}

/**
 * The casing as it was finished (as built): fine white Tura limestone, smoothed. The joints between courses and
 * between stones are hairlines that show only close to, as they were cut (half a millimetre, P §26); each stone is a
 * shade off its neighbours. uv2: the course's number, and how far up it; the colour's alpha: half the course's height.
 */
class Casing extends MaterialPluginBase {
  constructor(material) {
    super(material, 'GizaCasing', 200, { GIZA_CASING: true }, true, true);
  }
  getClassName() { return 'GizaCasing'; }
  getAttributes(attributes) { attributes.push('courses'); }
  getCustomCode(type) {
    if (type === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: 'attribute vec4 courses; varying vec4 vCourses;',
        CUSTOM_VERTEX_MAIN_END: 'vCourses = courses;',
      };
    }
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
varying vec4 vCourses;
float gzHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
if (vCourses.w < -0.5) surfaceAlbedo *= mix(0.7, 0.02, clamp(vCourses.y * 1.6, 0.0, 1.0));
else {
  // vCourses: along the face (m), up the course (m), the course's height (m), its number.
  float k = floor(vCourses.w + 0.5);
  float len = max(1.0, vCourses.z * (1.35 + 0.5 * gzHash(vec2(k, 3.0))));
  float at = vCourses.x / len + gzHash(vec2(k, 7.0));
  float i = floor(at);
  float e0 = i + 0.25 * gzHash(vec2(i, k)), e1 = i + 1.0 + 0.25 * gzHash(vec2(i + 1.0, k));
  if (at < e0) { i -= 1.0; e1 = e0; }
  else { e0 = e0; }
  float id = gzHash(vec2(i + 17.0, k * 1.7));
  float dx = min(abs(at - e0), abs(e1 - at)) * len;
  float dy = min(vCourses.y, vCourses.z - vCourses.y);
  float px = max(fwidth(vCourses.x), 0.0004), py = max(fwidth(vCourses.y), 0.0004);
  float w = 0.0025;
  float joint = max(clamp(w / px, 0.0, 1.0) * (1.0 - smoothstep(0.5 * px, w + px, dx)), clamp(w / py, 0.0, 1.0) * (1.0 - smoothstep(0.5 * py, w + py, dy)));
  // Stones a shade apart, less so far off, where the eye runs them together.
  float far = smoothstep(40.0, 260.0, distance(vPositionW, vEyePosition.xyz));
  float tone = mix(0.93 + 0.09 * id, 0.975, far * 0.8) * (0.985 + 0.03 * gzHash(vec2(k, 11.0)) * (1.0 - far));
  float warm = gzHash(vec2(id, 5.0));
  surfaceAlbedo *= tone * vec3(1.0, 0.985 + 0.015 * warm, 0.94 + 0.06 * warm);
  surfaceAlbedo *= 1.0 - 0.5 * joint;
}`,
    };
  }
}

export function casingStone(scene) {
  const m = new PBRMaterial('casing', scene);
  const t = new Texture(`${BASE}tex/fine_normal.jpg`, scene, { noMipmap: false, gammaSpace: false });
  t.anisotropicFilteringLevel = 8;
  m.bumpTexture = t;
  m.bumpTexture.level = 0.12;
  // Fresh Tura limestone: near white, barely warm (estimated; refs/exterior.md).
  m.albedoColor = new Color3(0.87, 0.83, 0.755);
  m.metallic = 0;
  m.roughness = 0.52;
  m.environmentIntensity = 0.8;
  m.maxSimultaneousLights = 2;
  m.giza = new Casing(m);
  return m;
}

/** A thin skin of electrum, the gold and silver alloy, for the capstone: conjecture. */
export function electrum(scene) {
  const m = new PBRMaterial('electrum', scene);
  m.albedoColor = new Color3(0.93, 0.80, 0.50);
  m.metallic = 1;
  m.roughness = 0.28;
  return m;
}

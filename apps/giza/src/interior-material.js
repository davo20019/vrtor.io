// The stone inside the pyramid. The electric lamps' light is worked out ahead, with its shadows and bounces, and kept
// in the mesh (assets-src/giza/interior/bake.mjs); this puts the stone's grain and relief under it, and under a torch
// carried through the dark. One small shader for all of it: turning the lamps off and the torch on only changes a
// few numbers, so nothing has to be compiled in the middle of a visit, and a headset draws it fast.
import { Effect } from '@babylonjs/core/Materials/effect.js';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js';

const NAME = 'pyramidStone';

Effect.ShadersStore[`${NAME}VertexShader`] = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 tangent;
attribute vec2 uv;
attribute vec4 tint;
attribute vec4 bake;
attribute vec4 dom;
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
varying vec4 vT;
varying vec2 vUV;
varying vec4 vTint;
varying vec4 vBake;
varying vec4 vDom;
void main(void) {
  vP = position;
  vN = normal;
  vT = tangent;
  vUV = uv;
  vTint = vec4(tint.rgb * tint.rgb, tint.a);
  vBake = vec4(bake.rgb * bake.rgb * E_MAX, bake.a);
  vDom = dom;
  gl_Position = viewProjection * vec4(position, 1.0);
}`;

Effect.ShadersStore[`${NAME}FragmentShader`] = `
precision highp float;
varying vec3 vP;
varying vec3 vN;
varying vec4 vT;
varying vec2 vUV;
varying vec4 vTint;
varying vec4 vBake;
varying vec4 vDom;
uniform sampler2D albedo;
uniform vec3 eye;
uniform float exposure;
uniform float linearOut;
uniform float lampsOn;
uniform vec3 faint;
uniform vec4 torchAt;   // xyz, and how far it reaches
uniform vec3 torchLight;
#ifndef MARKS
uniform sampler2D relief; // rg: normal, b: roughness
uniform sampler2D macro;  // r: flaked patches, g: broad tone, b: streaks
uniform float bump;
uniform float gloss;
#endif

// Babylon's ACES curve, so this stone and the rest of the page are developed alike.
vec3 aces(vec3 c) {
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
  return clamp(c, 0.0, 1.0);
}

void main(void) {
  vec4 tex = texture2D(albedo, vUV);
  vec3 toEye = eye - vP;
  float far = length(toEye);
  vec3 V = toEye / far;
  vec3 N = normalize(vN);
#if ROUGH == 1
  // Broken rock: its faces are flat and its edges sharp, more so than the mesh can carry.
  vec3 Nf = normalize(cross(dFdx(vP), dFdy(vP)));
  N = normalize(mix(N, dot(Nf, N) < 0.0 ? -Nf : Nf, 0.35));
#endif
  vec3 toTorch = torchAt.xyz - vP;
  float td2 = dot(toTorch, toTorch);
  vec3 TL = toTorch * inversesqrt(td2 + 1e-4);
  float reach = td2 / (torchAt.w * torchAt.w);
  float win = clamp(1.0 - reach * reach, 0.0, 1.0);
  // A flame near the eye would burn out the stone beside it; the eye settles, so it falls off a little gently close to.
  vec3 torch = torchLight * (win * win / (0.4 + 0.3 * sqrt(td2) + 0.6 * td2));
#ifdef MARKS
  vec3 light = vBake.rgb * lampsOn + torch * max(dot(N, TL), 0.0) + faint;
  vec3 col = pow(tex.rgb, vec3(2.2)) * light;
#else
  float worked = PAINTED == 1 ? 1.0 - vTint.a : 1.0;
  // Stone from a photograph, its mean at half grey, dyed to the colour measured for this place.
  vec3 base = tex.rgb * tex.rgb * 1.85;
  vec3 alb = mix(vTint.rgb, base * vTint.rgb, worked);
  // Broad stains and flaked patches across the joints.
  vec2 q = abs(N.y) > 0.7 ? vP.xz : abs(N.x) > abs(N.z) ? vP.zy : vP.xy;
  vec3 m = texture2D(macro, q * 0.21).rgb;
  alb *= 1.0 + (m.g - 0.5) * 0.5 * worked;
#if PAINTED == 0
  float flake = smoothstep(0.58, 0.68, m.r) * vTint.a;
  float grime = smoothstep(0.5, 0.15, m.b) * vTint.a;
  alb = mix(alb, (0.55 + 0.45 * base) * vec3(0.60, 0.50, 0.39), flake * 0.4);
  alb *= 1.0 - 0.35 * grime;
#endif
  vec3 nm = texture2D(relief, vUV).rgb;
  vec2 b = (nm.rg * 2.0 - 1.0) * bump * worked;
  vec3 T = normalize(vT.xyz - N * dot(N, vT.xyz));
  vec3 B = cross(N, T) * vT.w;
  vec3 Nb = normalize(N + T * b.x + B * b.y);
  float shine = gloss * (1.3 - nm.b) * 1.2;
  // The lamps: how much brighter or darker this grain is than the flat stone, for light from where it mostly comes.
  vec3 L = normalize(vDom.xyz + 1e-4);
  float flatL = max(dot(N, L), 0.28);
  float grain = clamp(max(dot(Nb, L), 0.0) / flatL, 0.0, 1.9);
  vec3 light = vBake.rgb * mix(1.0, grain, vDom.w * 0.85) * lampsOn;
  float s1 = pow(max(dot(Nb, normalize(L + V)), 0.0), 24.0) * shine * vDom.w;
  // The torch in the hand: shaded by nothing, so the corners' own darkness stands in.
  float open = mix(vBake.a, 1.0, 0.25);
  float s2 = pow(max(dot(Nb, normalize(TL + V)), 0.0), 24.0) * shine;
  vec3 hand = torch * (max(dot(Nb, TL), 0.0) * open + 0.035 * vBake.a);
  vec3 col = alb * (light + hand + faint * vBake.a) + (vBake.rgb * lampsOn * s1 + torch * s2 * open) * 0.6;
  // Dust in the lamplit air.
  col = mix(col, vec3(0.030, 0.023, 0.015), (1.0 - exp(-far * 0.012)) * lampsOn);
#endif
  if (linearOut < 0.5) {
    col = pow(aces(col * exposure), vec3(0.4545));
    // A breath of noise, so the dark falls away without bands.
    col += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }
#ifdef MARKS
  gl_FragColor = vec4(col, tex.a * 0.82);
#else
  gl_FragColor = vec4(col, 1.0);
#endif
}`;

const tex = (scene, name, alpha = false) => {
  const t = new Texture(`./tex/${name}`, scene, { invertY: true });
  t.anisotropicFilteringLevel = 8;
  t.hasAlpha = alpha;
  return t;
};

/**
 * The materials, one for each kind of stone: { lime, rough, granite, wood, marks }, and `state`, the light they share:
 * lamps (0 or 1), torch (a light whose position and colour are followed, or null).
 */
export function interiorMaterials(scene) {
  const state = { lamps: 1, torch: null, faint: [0, 0, 0] };
  const macro = tex(scene, 'in_macro.jpg');
  const ip = scene.imageProcessingConfiguration;
  function make(name, { bump = 1, gloss = 0.15, painted = false, broken = false, marks = false } = {}) {
    const m = new ShaderMaterial(`in-${name}`, scene, NAME, {
      attributes: ['position', 'normal', 'tangent', 'uv', 'tint', 'bake', 'dom'],
      uniforms: ['viewProjection', 'eye', 'exposure', 'linearOut', 'lampsOn', 'faint', 'torchAt', 'torchLight', 'bump', 'gloss'],
      samplers: marks ? ['albedo'] : ['albedo', 'relief', 'macro'],
      defines: ['#define E_MAX 8.0', `#define PAINTED ${painted ? 1 : 0}`, `#define ROUGH ${broken ? 1 : 0}`, ...(marks ? ['#define MARKS'] : [])],
      needAlphaBlending: marks,
    });
    if (marks) m.setTexture('albedo', tex(scene, 'in_marks.png', true));
    else {
      m.setTexture('albedo', tex(scene, `in_${name}_a.jpg`));
      m.setTexture('relief', tex(scene, `in_${name}_n.jpg`));
      m.setTexture('macro', macro);
      m.setFloat('bump', bump);
      m.setFloat('gloss', gloss);
    }
    m.backFaceCulling = !broken; // rock's overhangs can show their backs
    m.onBindObservable.add(() => {
      const fx = m.getEffect();
      if (!fx) return;
      fx.setVector3('eye', scene.activeCamera.globalPosition);
      fx.setFloat('exposure', ip.exposure);
      fx.setFloat('linearOut', ip.applyByPostProcess ? 1 : 0);
      fx.setFloat('lampsOn', state.lamps);
      fx.setFloat3('faint', ...state.faint);
      const t = state.torch;
      const on = t?.isEnabled();
      const p = on ? t.getAbsolutePosition() : null;
      fx.setFloat4('torchAt', p?.x ?? 0, p?.y ?? -1e4, p?.z ?? 0, t?.range ?? 1);
      const k = on ? t.intensity : 0;
      fx.setFloat3('torchLight', (t?.diffuse.r ?? 0) * k, (t?.diffuse.g ?? 0) * k, (t?.diffuse.b ?? 0) * k);
    });
    return m;
  }
  return {
    state,
    lime: make('lime', { bump: 0.65, gloss: 0.16 }),
    rough: make('rough', { bump: 1.3, gloss: 0.06, broken: true }),
    granite: make('granite', { bump: 0.8, gloss: 0.45 }),
    wood: make('wood', { bump: 0.8, gloss: 0.4, painted: true }),
    marks: make('marks', { marks: true }),
  };
}

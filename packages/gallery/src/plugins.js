// What the galleries change in Babylon's PBR shader.
import { MaterialPluginBase } from '@babylonjs/core';

/**
 * For surfaces whose light is baked: the surroundings still mirror in them, but don't light them a second time.
 * (The reflection probe would otherwise add its own diffuse light.)
 */
export class MirrorOnly extends MaterialPluginBase {
  constructor(material) {
    super(material, 'MirrorOnly', 200, { MIRRORONLY: false });
    this._enable(true);
  }
  getClassName() { return 'MirrorOnly'; }
  prepareDefines(defines) { defines.MIRRORONLY = true; }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#if defined(REFLECTION) && !defined(UNLIT)
finalIrradiance = vec3(0.);
#endif
`,
    };
  }
}

/**
 * Marble with its light baked into its vertices (rgb: the square root of the light over `scale`). The stone's clouding,
 * grey veins and the dirt of its hollows come from noise in space, so it needs no unwrapping.
 */
export class Marble extends MaterialPluginBase {
  constructor(material) {
    super(material, 'Marble', 200, { MARBLE: false });
    this.light = 1;
    this._enable(true);
  }
  getClassName() { return 'Marble'; }
  prepareDefines(defines) { defines.MARBLE = true; }
  getUniforms() {
    return { ubo: [{ name: 'marbleInfo', size: 4, type: 'vec4' }], fragment: '#ifdef MARBLE\nuniform vec4 marbleInfo;\n#endif\n' };
  }
  bindForSubMesh(ubo) { ubo.updateFloat4('marbleInfo', this.light, 0, 0, 0); }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef MARBLE
float mHash(vec3 p) { p = fract(p * 0.3183099 + vec3(.1, .2, .3)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(mHash(i), mHash(i + vec3(1,0,0)), f.x), mix(mHash(i + vec3(0,1,0)), mHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mHash(i + vec3(0,0,1)), mHash(i + vec3(1,0,1)), f.x), mix(mHash(i + vec3(0,1,1)), mHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float mFbm(vec3 p) { return .55 * mNoise(p) + .28 * mNoise(p * 2.1 + 4.) + .17 * mNoise(p * 4.3 + 9.); }
#endif
`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
#ifdef MARBLE
{
  vec3 mp = vPositionW;
  float cloud = mFbm(mp * 1.7);
  float warp = mFbm(mp * vec3(1.1, .7, 1.1) + 3.) * 2.4;
  float vein = abs(sin((mp.y * 1.6 + mp.x * 1.1 - mp.z * .6 + warp) * 2.2));
  float veins = smoothstep(.10, .0, vein) * smoothstep(.35, .7, cloud);
  float grain = mNoise(mp * 170.) * .6 + mNoise(mp * 420.) * .4;
  vec3 stone = mix(vec3(.665, .605, .525), vec3(.755, .705, .63), cloud);
  stone = mix(stone, vec3(.52, .505, .49), veins * .28);
  // Dirt where little light reaches, and grey runs down from the hair and shoulders, where the rain once ran.
  float dark = 1. - smoothstep(.0, .42, dot(vColor.rgb, vec3(.3333)));
  stone *= mix(1., .80, dark * (.55 + .45 * mNoise(mp * 11.)));
  float runs = mNoise(vec3(mp.x * 13., mp.y * 1.3, mp.z * 13.));
  stone *= 1. - .07 * smoothstep(.55, .85, runs);
  surfaceAlbedo = stone * (.975 + .05 * grain);
}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef MARBLE
{
  // The tool's and time's unevenness, a fraction of a millimetre: it fades out before it can shimmer.
  float far = length(vEyePosition.xyz - vPositionW);
  float k = .10 * smoothstep(5., .8, far);
  if (k > .001) {
    vec3 q = vPositionW * 95.;
    float n0 = mNoise(q) + .5 * mNoise(q * 2.7);
    vec3 g = vec3(mNoise(q + vec3(.35,0,0)) + .5 * mNoise((q + vec3(.35,0,0)) * 2.7), mNoise(q + vec3(0,.35,0)) + .5 * mNoise((q + vec3(0,.35,0)) * 2.7), mNoise(q + vec3(0,0,.35)) + .5 * mNoise((q + vec3(0,0,.35)) * 2.7)) - n0;
    normalW = normalize(normalW - k * g);
  }
}
#endif
`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef MARBLE
{
  vec3 baked = vColor.rgb * vColor.rgb;
  float lum = dot(baked, vec3(.3333));
  // Light that has wandered through the stone comes out a little warmer in its hollows.
  baked *= mix(vec3(1.07, .99, .90), vec3(1.), smoothstep(.0, .35, lum));
  finalEmissive += surfaceAlbedo * baked * marbleInfo.x;
#if defined(REFLECTION)
  finalIrradiance = vec3(0.);
  finalRadianceScaled *= smoothstep(.0, .3, lum);
#endif
}
#endif
`,
    };
  }
}

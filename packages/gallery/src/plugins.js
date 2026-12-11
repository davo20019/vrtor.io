// What the galleries change in Babylon's PBR shader.
import { Constants, MaterialPluginBase, RawTexture3D, Texture } from '@babylonjs/core';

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

const NOISE = 64;
const noises = new WeakMap();
/**
 * Noise in space, drawn once into a small block that repeats: red, blue and alpha are three plain noises (16 cells
 * across the block), green a cloudy one (8, 16 and 32 cells). Looked up, not worked out at every pixel: up close, with
 * the statue filling both eyes, working it out took more of a headset's time than everything else together.
 */
function noiseBlock(scene) {
  if (noises.has(scene)) return noises.get(scene);
  const N = NOISE, data = new Uint8Array(N * N * N * 4);
  const layer = (cells, seed) => {
    let h = seed;
    const lattice = Float32Array.from({ length: cells ** 3 }, () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
    const at = (x, y, z) => lattice[(x % cells) + cells * ((y % cells) + cells * (z % cells))];
    const lerp = (a, b, t) => a + (b - a) * t;
    const i0 = [], f0 = [];
    for (let k = 0; k < N; k++) {
      const p = (k * cells) / N, i = Math.floor(p), f = p - i;
      i0.push(i); f0.push(f * f * (3 - 2 * f));
    }
    const out = new Float32Array(N * N * N);
    for (let z = 0, n = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, n++) {
      const X = i0[x], Y = i0[y], Z = i0[z], u = f0[x], v = f0[y];
      const plane = (k) => lerp(lerp(at(X, Y, k), at(X + 1, Y, k), u), lerp(at(X, Y + 1, k), at(X + 1, Y + 1, k), u), v);
      out[n] = lerp(plane(Z), plane(Z + 1), f0[z]);
    }
    return out;
  };
  const a = layer(16, 1), b = layer(16, 2), c = layer(16, 3), l = layer(8, 4), m = layer(16, 5), h = layer(32, 6);
  for (let n = 0; n < a.length; n++) {
    data[4 * n] = a[n] * 255;
    data[4 * n + 1] = (0.55 * l[n] + 0.28 * m[n] + 0.17 * h[n]) * 255;
    data[4 * n + 2] = b[n] * 255;
    data[4 * n + 3] = c[n] * 255;
  }
  // (Not trilinear: xr-shell's steady.js would then have it sampled eight times over along its slant.)
  const t = new RawTexture3D(data, N, N, N, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = t.wrapR = Texture.WRAP_ADDRESSMODE;
  t.gammaSpace = false;
  noises.set(scene, t);
  return t;
}

/**
 * Marble with its light baked into its vertices (rgb: the square root of the light over `scale`). The stone's clouding,
 * grey veins and the dirt of its hollows come from noise in space (noiseBlock), so it needs no unwrapping.
 */
export class Marble extends MaterialPluginBase {
  constructor(material) {
    super(material, 'Marble', 200, { MARBLE: false });
    this.light = 1;
    this.noise = noiseBlock(material.getScene());
    this._enable(true);
  }
  getClassName() { return 'Marble'; }
  prepareDefines(defines) { defines.MARBLE = true; }
  getUniforms() {
    return { ubo: [{ name: 'marbleInfo', size: 4, type: 'vec4' }], fragment: '#ifdef MARBLE\nuniform vec4 marbleInfo;\n#endif\n' };
  }
  getSamplers(samplers) { samplers.push('marbleNoise'); }
  bindForSubMesh(ubo) {
    ubo.updateFloat4('marbleInfo', this.light, 0, 0, 0);
    ubo.setTexture('marbleNoise', this.noise);
  }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef MARBLE
uniform highp sampler3D marbleNoise;
float mNoise(vec3 p) { return texture(marbleNoise, p * .0625).r; }
float mFbm(vec3 p) { return texture(marbleNoise, p * .125).g; }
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
  float grain = mNoise(mp * 210.);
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
  vec3 q = vPositionW * 5.9;
  vec3 g = texture(marbleNoise, q).rba - .5 + .5 * (texture(marbleNoise, q * 2.7).bar - .5);
  normalW = normalize(normalW - k * g);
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

// Weather on what people build: stains that wander over metres, dark runs where rain comes down a wall, a grain close to,
// and plaster fallen off in patches. Read from a photograph (wear.webp) at several sizes rather than worked out, so it is
// filtered like any texture and never sparkles.
import { MaterialDefines, MaterialPluginBase, Texture } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import wear from './wear.webp?url';

class WeatherDefines extends MaterialDefines {
  WEATHER = false;
  WEATHERCALM = false;
  WEATHERFALLEN = false;
}
const photo = new WeakMap(), MEAN = 0.5;

class WeatherPlugin extends MaterialPluginBase {
  constructor(material, o) {
    super(material, 'Weather', 195, new WeatherDefines(), false);
    this.o = o;
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }
  prepareDefines(defines) { defines.WEATHER = true; defines.WEATHERCALM = this.o.calm > 0; defines.WEATHERFALLEN = this.o.fallen > 0; }
  getClassName() { return 'WeatherPlugin'; }
  isReadyForSubMesh() { return this.o.map.isReady(); }
  getSamplers(list) { list.push('weatherMap'); }
  getActiveTextures(list) { list.push(this.o.map); }
  hasTexture(t) { return t === this.o.map; }
  getUniforms() {
    const names = ['weatherSet', 'weatherStain', 'weatherUnder', 'weatherWhole'];
    return { ubo: names.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: names.map((n) => `uniform vec4 ${n};`).join('\n') };
  }
  bindForSubMesh(buffer) {
    const { stains, runs, grain, fallen, calm, stain, under, whole, map } = this.o;
    buffer.updateFloat4('weatherSet', stains, runs, grain, fallen);
    buffer.updateFloat4('weatherStain', ...stain, calm); buffer.updateFloat4('weatherUnder', ...under, 0); buffer.updateFloat4('weatherWhole', ...whole, 0);
    buffer.setTexture('weatherMap', map);
  }
  getCustomCode(type) {
    if (type === 'vertex') return null;
    const soft = Math.log2(TEXTURE_SPREAD).toFixed(2);
    const code = (c, lin) => `{
        vec3 wn = normalize(cross(dFdx(vPositionW), dFdy(vPositionW))), wa = abs(wn);
        bool level = wa.y > 0.7;
        vec2 w = level ? vPositionW.xz : vec2(wa.x > wa.z ? vPositionW.z : vPositionW.x, vPositionW.y);
        float wide = wRead(w * 0.013 + 0.31, 4.0) * 0.6 + wRead(mat2(0.8, -0.6, 0.6, 0.8) * w * 0.047, 3.5) * 0.4;
        float close1 = wRead(mat2(0.6, 0.8, -0.8, 0.6) * w * 0.55, 0.0);
        #if defined(WEATHERCALM) && defined(DIFFUSE)
        ${c} = mix(${c}, texture2D(diffuseSampler, vDiffuseUV, 7.0).rgb, weatherStain.w);
        #endif
        vec3 stain = ${lin ? 'weatherStain.rgb * weatherStain.rgb' : 'weatherStain.rgb'}, under = ${lin ? 'weatherUnder.rgb * weatherUnder.rgb' : 'weatherUnder.rgb'};
        ${c} = mix(${c}, ${c} * stain, clamp(weatherSet.x * (0.5 + wide * 1.1), 0.0, 1.0));
        ${c} *= 1.0 + weatherSet.z * close1;
        if (!level) {
          float run = wRead(vec2(w.x * 0.19, w.y * 0.011), 2.6) * 0.8 + wide * 0.5;
          ${c} = mix(${c}, ${c} * stain * 0.86, clamp(weatherSet.y * smoothstep(0.0, 0.9, run), 0.0, 1.0));
        }
        #ifdef WEATHERFALLEN
        float gone = smoothstep(0.0, 0.05, wide * 0.9 + close1 * 0.22 - weatherSet.w), rim = smoothstep(-0.05, 0.0, wide * 0.9 + close1 * 0.22 - weatherSet.w) * (1.0 - gone);
        if (distance(vPositionW.xz, weatherWhole.xy) < weatherWhole.z) gone = rim = 0.0;
        ${c} = mix(${c}, under * (1.0 + close1 * 0.7), level ? 0.0 : gone) * (1.0 - 0.22 * (level ? 0.0 : rim));
        #endif
      }`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        uniform sampler2D weatherMap;
        // -1 to 1 about the photograph's mean, wider the further into its mipmaps (which flatten it).
        float wRead(vec2 uv, float blur) { return clamp((dot(texture2D(weatherMap, uv, blur + ${soft}).rgb, vec3(0.333)) - ${MEAN.toFixed(3)}) * (3.2 + blur * 1.6), -1.0, 1.0); }`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: code('baseColor.rgb', false),
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: code('surfaceAlbedo', true),
    };
  }
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/**
 * Ages `material` (standard or PBR) by where it is in the world. `stains` 0 to 1 for the blotches, `runs` for the rain's
 * streaks down walls, `grain` for the surface close to, `calm` 0 to 1 to quiet a picture that shouts, `fallen` a level (0.3
 * a lot, 0.6 a little, 0 none) past which plaster has come off and `under` shows,
 * except in `whole`, a disc [x, z, radius].
 */
export function weather(material, { stains = 0.35, runs = 0.35, grain = 0.12, fallen = 0, calm = 0, stain = '#c2b296', under = '#8d7a62', whole = [0, 0, 0] } = {}) {
  const scene = material.getScene();
  let map = photo.get(scene);
  if (!map) { map = new Texture(wear, scene); map.anisotropicFilteringLevel = 4; photo.set(scene, map); }
  return new WeatherPlugin(material, { stains, runs, grain, fallen, calm: material.diffuseTexture ? calm : 0, stain: rgb(stain), under: rgb(under), whole, map });
}

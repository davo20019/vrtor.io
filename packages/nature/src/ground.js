// Ground that isn't one picture repeated: photographed turf and earth, each read at two sizes and turns, in colours that
// wander over metres and tens of metres as real ground's do.
import { MaterialDefines, MaterialPluginBase, Texture } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import turf from './turf.webp?url';
import earth from './earth.webp?url';

class GroundDefines extends MaterialDefines {
  GROUND = false;
}
const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

class GroundPlugin extends MaterialPluginBase {
  constructor(material, o) {
    super(material, 'Ground', 190, new GroundDefines());
    this.o = o;
    this._enable(true);
  }
  prepareDefines(defines) { defines.GROUND = true; }
  getClassName() { return 'GroundPlugin'; }
  isReadyForSubMesh() { return this.o.turf.isReady() && this.o.earth.isReady(); }
  getSamplers(list) { list.push('groundTurf', 'groundEarth'); }
  getActiveTextures(list) { list.push(this.o.turf, this.o.earth); }
  hasTexture(t) { return t === this.o.turf || t === this.o.earth; }
  getUniforms() {
    const names = ['groundLush', 'groundDry', 'groundBare', 'groundSet'];
    return { ubo: names.map((name) => ({ name, size: 4, type: 'vec4' })), fragment: names.map((n) => `uniform vec4 ${n};`).join('\n') };
  }
  bindForSubMesh(buffer) {
    const { lush, dry, bare, amount, size, strength } = this.o;
    buffer.updateFloat4('groundLush', ...lush, 0); buffer.updateFloat4('groundDry', ...dry, 0); buffer.updateFloat4('groundBare', ...bare, 0);
    buffer.updateFloat4('groundSet', amount, 1 / size, strength, this.o.gamma);
    buffer.setTexture('groundTurf', this.o.turf); buffer.setTexture('groundEarth', this.o.earth);
  }
  getCustomCode(type) {
    if (type === 'vertex') return null;
    const soft = Math.log2(TEXTURE_SPREAD).toFixed(2);
    const code = (into) => `{
        vec2 gp = vPositionW.xz;
        float wide = gNoise(gp * 0.021) * 0.6 + gNoise(gp * 0.09 + 7.3) * 0.4, near = gNoise(gp * 0.47 + 3.1);
        vec2 q1 = gp * groundSet.y, q2 = mat2(0.8, -0.6, 0.6, 0.8) * gp * groundSet.y * 0.23;
        vec3 t = gRead(groundTurf, q1) * mix(vec3(1.0), gRead(groundTurf, q2), 0.55), e = gRead(groundEarth, q1 * 0.8) * mix(vec3(1.0), gRead(groundEarth, q2), 0.55);
        t = mix(vec3(dot(t, vec3(0.333))), t, 0.45); e = mix(vec3(dot(e, vec3(0.333))), e, 0.5);
        vec3 grass = mix(groundLush.rgb, groundDry.rgb, smoothstep(0.25, 0.8, wide * 0.7 + near * 0.3)) * mix(vec3(1.0), t, groundSet.z);
        // Bare earth shows where the grass is thin, blade by blade rather than along a line.
        float open = smoothstep(-0.12, 0.12, groundSet.x - 0.5 + (wide - 0.5) * 1.1 + (near - 0.5) * 0.5 - (dot(t, vec3(0.333)) - 1.0) * 0.12);
        vec3 g = mix(grass, groundBare.rgb * mix(vec3(1.0), e, groundSet.z), open);
        ${into}
      }`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        uniform sampler2D groundTurf; uniform sampler2D groundEarth;
        float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y); }
        vec3 gRead(sampler2D s, vec2 uv) { vec3 c = texture2D(s, uv, ${soft}).rgb; return c * c * (0.7 + 0.3 * c) * 4.0; }`,
      // A standard material's colours are gamma ones, a PBR material's linear.
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: code('baseColor.rgb = pow(g, vec3(0.4545)); '),
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: code('surfaceAlbedo = g;'),
    };
  }
}

/**
 * Lays turf and earth over `material` (standard or PBR) by where it is in the world, in place of its own picture.
 * `lush` and `dry` are the grass's two colours, `bare` the earth's; `amount` 0 is all grass and 1 all earth; `size` is
 * how many metres a picture covers.
 */
export function layGround(material, { lush = '#4c5f2a', dry = '#75773f', bare = '#8c7a5c', amount = 0.3, size = 1.8, strength = 1 } = {}) {
  const scene = material.getScene(), t = [turf, earth].map((u) => new Texture(u, scene));
  return new GroundPlugin(material, { turf: t[0], earth: t[1], lush: linear(lush), dry: linear(dry), bare: linear(bare), amount, size, strength, gamma: 1 });
}

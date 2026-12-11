// The Sun's shadows on what's near: cloth, stones and tents on the snow, boot prints in it. One picture taken from the Sun, of the
// few metres round the place you stand; the mountains' own shadows are worked out beforehand (land.js).
import { Color4, Constants, Effect, RenderTargetTexture, ShaderMaterial, Vector3 } from '@babylonjs/core';

/** How a flag or scarf moves: shared, so its shadow moves with it. `loose`: 0 held, 1 free. */
export const WAVE = `
vec3 waved(vec3 p, vec3 n, vec2 uv, float loose) {
  if (loose < 0.004) return vec3(0.0);
  float go = blown * 2.4, ph = dot(floor(p * 3.0), vec3(1.7, 2.9, 4.1));
  float far = uv.y * 4.2, across = uv.x * 2.6;
  float a = sin(far + across - go + ph) + 0.50 * sin(far * 1.9 - across * 2.0 - go * 1.71 + ph * 1.7) + 0.28 * sin(far * 3.7 + across * 2.4 - go * 3.1 + ph * 2.3);
  float b = sin(go * 0.83 + ph * 0.6) + 0.4 * sin(go * 2.2 + ph);
  return (n * 0.040 * a + vec3(0.93, 0.35, -0.36) * 0.016 * b) * loose * (0.35 + 0.65 * wind);
}
`;
/** For the shaders: nearShade(place, facing), 1 in the Sun, 0 out of it. Wants landAt, sunDir, sunSide and sunUp. */
export const SHADE = `
uniform sampler2D sunTex;
uniform vec3 shadeAt;
uniform float shadeR;
float sunDepth(vec2 uv) { return texture2D(sunTex, uv).r; }
float nearShade(vec3 w, vec3 n) {
  vec3 p = w + n * 0.012 - shadeAt;
  vec2 uv = vec2(dot(p, sunSide), dot(p, sunUp)) / shadeR * 0.5 + 0.5;
  vec2 q = abs(uv - 0.5);
  if (max(q.x, q.y) > 0.495) return 1.0;
  float z = 0.5 - 0.25 * dot(p, sunDir) / shadeR, e = 0.0022 * 6.0 / shadeR, t = 1.0 / SHADE_SIZE, s = 0.0;
  if (abs(z - 0.5) > 0.49) return 1.0;
#ifdef LITE
  s = step(z - e, sunDepth(uv + vec2(t, 0.3 * t))) + step(z - e, sunDepth(uv + vec2(-0.3 * t, t))) + step(z - e, sunDepth(uv + vec2(-t, -0.3 * t))) + step(z - e, sunDepth(uv + vec2(0.3 * t, -t)));
  s *= 0.25;
#else
  // smooth between the picture's points, over a 3 by 3 patch
  vec2 g = uv / t - 0.5, f = fract(g), c = (floor(g) + 0.5) * t;
  float m[16];
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) m[j * 4 + i] = step(z - e, sunDepth(c + vec2(float(i - 1), float(j - 1)) * t));
  for (int j = 0; j < 4; j++) {
    float wy = j == 0 ? 1.0 - f.y : j == 3 ? f.y : 1.0;
    s += wy * (m[j * 4] * (1.0 - f.x) + m[j * 4 + 1] + m[j * 4 + 2] + m[j * 4 + 3] * f.x);
  }
  s /= 9.0;
#endif
  return mix(s, 1.0, smoothstep(0.42, 0.495, max(q.x, q.y)));
}
`;

export function createShade(scene, look, lite) {
  const size = lite ? 1024 : 2048, at = new Vector3();
  let R = 8, stale = 2, tick = 0;
  const rtt = new RenderTargetTexture('sun', size, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_FLOAT, format: Constants.TEXTUREFORMAT_R, samplingMode: Constants.TEXTURE_NEAREST_SAMPLINGMODE, generateDepthBuffer: true, doNotChangeAspectRatio: true });
  rtt.wrapU = rtt.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  rtt.clearColor = new Color4(1, 1, 1, 1);
  rtt.renderList = [];
  rtt.ignoreCameraViewport = true;
  Effect.ShadersStore.peakShadeVertexShader = `
precision highp float;
attribute vec3 position;
#ifdef CLOTH
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
#endif
uniform mat4 world;
uniform vec3 sunDir;
uniform vec3 sunSide;
uniform vec3 sunUp;
uniform vec3 shadeAt;
uniform float shadeR;
uniform float blown;
uniform float wind;
varying float vZ;
#ifdef CLOTH
${WAVE}
#endif
void main() {
  vec4 w = world * vec4(position, 1.0);
#ifdef CLOTH
  w.xyz += waved(position, normal, uv, color.a);
#endif
  vec3 p = w.xyz - shadeAt;
  vZ = 0.5 - 0.25 * dot(p, sunDir) / shadeR;
  gl_Position = vec4(dot(p, sunSide) / shadeR, dot(p, sunUp) / shadeR, vZ * 2.0 - 1.0, 1.0);
}`;
  Effect.ShadersStore.peakShadeFragmentShader = 'precision highp float; varying float vZ; void main() { gl_FragColor = vec4(vZ, 0.0, 0.0, 1.0); }';
  const make = (cloth) => {
    const m = new ShaderMaterial(`shade${cloth ? '-cloth' : ''}`, scene, { vertex: 'peakShade', fragment: 'peakShade' }, { attributes: cloth ? ['position', 'normal', 'color', 'uv'] : ['position'], uniforms: ['world', 'sunDir', 'sunSide', 'sunUp', 'shadeAt', 'shadeR', 'blown', 'wind'], defines: cloth ? ['#define CLOTH'] : [] });
    m.backFaceCulling = false;
    return m;
  };
  const plain = make(false), cloth = make(true);
  rtt.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  scene.customRenderTargets.push(rtt);
  const lastSun = new Vector3();
  const o = {
    rtt,
    /** The middle of it and how far it reaches (m). */
    place(x, y, z, reach) { at.set(x, y, z); R = reach; look.v.shadeAt.copyFrom(at); look.v.shadeR = reach; stale = 3; },
    add(mesh, isCloth = false) { if (rtt.renderList.includes(mesh)) return; rtt.renderList.push(mesh); rtt.setMaterialForRendering(mesh, isCloth ? cloth : plain); stale = 3; },
    /** Each frame: takes the picture again if the Sun has moved, and now and then for the flags. */
    step(moving) {
      const v = look.v;
      if (Vector3.DistanceSquared(lastSun, v.sunDir) > 1e-7) { lastSun.copyFrom(v.sunDir); stale = 2; }
      tick++;
      if (!(stale > 0 || (moving && tick % (lite ? 4 : 2) === 0)) || v.sunDir.y < -0.08) return;
      stale--;
      for (const m of [plain, cloth]) {
        for (const k of ['sunDir', 'sunSide', 'sunUp', 'shadeAt']) m.setVector3(k, v[k]);
        for (const k of ['shadeR', 'blown', 'wind']) m.setFloat(k, v[k]);
      }
      rtt.resetRefreshCounter();
    },
    touch() { stale = 2; },
  };
  look.shade = o;
  return o;
}

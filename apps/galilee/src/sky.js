// The sky over the lake on a spring evening, and the light it gives. One set of numbers (`air`) is shared by the sky,
// the land and the water, so the haze on the Golan is the sky's own colour in that direction.
//
// Sun: computed for latitude 32.85 N on 10 April (declination +7.9 deg; the year is unknown, so the day is a choice:
// spring after the rains). Each stop sets the sun's height; its direction follows. Colours are estimates from
// photographs of the lake at sunset and in twilight (spec.md), not measured.
import { Color3, Effect, Mesh, MeshBuilder, ShaderMaterial, Vector3 } from '@babylonjs/core';

const LAT = (32.85 * Math.PI) / 180, DEC = (7.9 * Math.PI) / 180;
const rad = (d) => (d * Math.PI) / 180;

/** Direction toward the sun (x east, y up, z north) for a sun `deg` above the horizon in the evening. */
export function sunAt(deg) {
  const e = rad(deg);
  const cosH = (Math.sin(e) - Math.sin(LAT) * Math.sin(DEC)) / (Math.cos(LAT) * Math.cos(DEC));
  const H = Math.acos(Math.max(-1, Math.min(1, cosH)));          // afternoon: positive hour angle, sun in the west
  // Azimuth from north, clockwise.
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DEC) * Math.cos(LAT)) + Math.PI;
  const dir = new Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
  return { dir, azimuth: (az * 180) / Math.PI, elevation: deg };
}

// Keyframes by the sun's height (deg): zenith, horizon, glow round the sun, the pink band opposite (the Belt of
// Venus), direct sunlight, and sky light. Linear colour.
const KEYS = [
  { e: 10, zenith: [0.16, 0.32, 0.62], horizon: [0.70, 0.72, 0.70], glow: [1.0, 0.80, 0.55], belt: [0.0, 0.0, 0.0], sun: [2.4, 2.0, 1.55], amb: [0.38, 0.44, 0.56] },
  { e: 4, zenith: [0.14, 0.27, 0.55], horizon: [0.82, 0.66, 0.50], glow: [1.0, 0.58, 0.28], belt: [0.10, 0.06, 0.08], sun: [2.0, 1.25, 0.70], amb: [0.32, 0.34, 0.44] },
  { e: 0.5, zenith: [0.10, 0.20, 0.44], horizon: [0.85, 0.52, 0.34], glow: [1.0, 0.42, 0.15], belt: [0.30, 0.18, 0.22], sun: [1.1, 0.48, 0.20], amb: [0.24, 0.24, 0.32] },
  { e: -2, zenith: [0.07, 0.14, 0.34], horizon: [0.62, 0.40, 0.32], glow: [0.90, 0.36, 0.12], belt: [0.32, 0.20, 0.25], sun: [0, 0, 0], amb: [0.16, 0.17, 0.25] },
  { e: -5, zenith: [0.035, 0.075, 0.20], horizon: [0.30, 0.22, 0.24], glow: [0.62, 0.24, 0.10], belt: [0.10, 0.08, 0.14], sun: [0, 0, 0], amb: [0.085, 0.095, 0.15] },
  { e: -8, zenith: [0.018, 0.035, 0.10], horizon: [0.12, 0.10, 0.14], glow: [0.28, 0.12, 0.07], belt: [0.03, 0.03, 0.06], sun: [0, 0, 0], amb: [0.045, 0.05, 0.085] },
];
function keyAt(e) {
  if (e >= KEYS[0].e) return KEYS[0];
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i], b = KEYS[i + 1];
    if (e <= a.e && e >= b.e) {
      const t = (a.e - e) / (a.e - b.e), out = {};
      for (const k of Object.keys(a)) out[k] = k === 'e' ? e : a[k].map((v, j) => v + (b[k][j] - v) * t);
      return out;
    }
  }
  return KEYS[KEYS.length - 1];
}

/** GLSL shared by every shader that sees the air: the sky's colour in a direction, and haze over a distance. */
export const AIR_GLSL = /* glsl */ `
uniform vec3 uSunDir, uZenith, uHorizon, uGlow, uBelt, uSunCol, uAmb;
uniform float uHaze, uFog, uExpo, uCloud;
uniform vec2 uCloudOff;
vec3 skyColor(vec3 d) {
  d = normalize(d);
  float e = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(e, 0.42));
  float g = max(dot(d, uSunDir), 0.0);
  float low = pow(1.0 - e, 3.0);
  c += uGlow * (0.18 * pow(g, 4.0) + 0.55 * pow(g, 24.0) + 0.9 * pow(g, 300.0)) * (0.35 + 0.65 * low);
  vec3 anti = normalize(vec3(-uSunDir.x, 0.0, -uSunDir.z));
  float a = max(dot(d, anti), 0.0);
  c += uBelt * a * a * smoothstep(0.02, 0.10, e) * (1.0 - smoothstep(0.12, 0.30, e));
  // dust in the storm: a pale, warm, flat haze over everything low, thickest toward the Golan it blows off (east)
  float east = 0.55 + 0.45 * clamp(d.x / max(length(d.xz), 0.01), 0.0, 1.0);
  c = mix(c, (uHorizon * 0.9 + uGlow * 0.06) * vec3(1.06, 1.0, 0.86), uHaze * east * (1.0 - smoothstep(0.0, 0.55 + 0.3 * east, e)));
  if (d.y < 0.0) c = mix(uHorizon, uHorizon * 0.6, min(1.0, -d.y * 4.0));
  return c;
}
float cHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1, 0)), f.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), f.x), f.y); }
// Mid-level cloud (storm.md: in the most violent easterlies, bands of it; otherwise a clear sky). A layer about
// 3 km up, stretched along the wind and carried west with it; each octave fades to its mean as it nears a pixel.
vec3 cloudsOver(vec3 d, vec3 c) {
  vec2 p = d.xz / max(d.y, 0.012) * 3.0 + uCloudOff;               // km on the layer
  p *= vec2(0.55, 1.4);                                // bands across the wind
  float fw = fwidth(p.x) + fwidth(p.y), n = 0.0, amp = 0.5, fr = 0.35;
  for (int i = 0; i < 4; i++) { n += amp * mix(cNoise(p * fr), 0.5, smoothstep(0.25, 0.9, fw * fr)); fr *= 2.1; amp *= 0.5; }
  float cov = smoothstep(1.0 - uCloud - 0.12, 1.0 - uCloud + 0.22, n) * smoothstep(0.012, 0.12, d.y) * step(0.01, uCloud);
  // underside lit by what is left of the day: the west side warm, the rest the colour of the dusk, dark
  float west = clamp(dot(normalize(d.xz), normalize(uSunDir.xz)), 0.0, 1.0);
  vec3 under = uAmb * 0.38 + uGlow * 0.08 * west * west + uHorizon * 0.06;
  return mix(c, under, cov * 0.92);
}
vec3 toScreen(vec3 c) { return pow(max(c, 0.0) * uExpo, vec3(1.0 / 2.2)); }
vec3 airOver(vec3 lit, vec3 eyeDir, float dist) {
  // aerial perspective: the colour of the sky just above the horizon that way
  vec3 h = skyColor(vec3(eyeDir.x, max(eyeDir.y, 0.015), eyeDir.z));
  float f = 1.0 - exp(-dist * uFog * (1.0 + uHaze * 2.5 * max(eyeDir.x / max(length(eyeDir.xz), 0.01), 0.0)));
  return mix(lit, h, clamp(f, 0.0, 1.0));
}
`;
Effect.IncludesShadersStore.galileeAir = AIR_GLSL;
export const AIR_UNIFORMS = ['uSunDir', 'uZenith', 'uHorizon', 'uGlow', 'uBelt', 'uSunCol', 'uAmb', 'uHaze', 'uFog', 'uExpo', 'uCloud', 'uCloudOff'];

/** The air's current numbers; `set(deg, haze)` moves them, `bind(effect)` hands them to a shader. */
export function createAir() {
  const air = {
    sun: sunAt(5), haze: 0, fog: 0.00006, k: keyAt(5), expo: 1, eye: new Vector3(), cloud: 0, cloudOff: [0, 0],
    set(deg, haze = 0, fog = 0.00006) {
      air.sun = sunAt(deg); air.haze = haze; air.fog = fog; air.k = keyAt(deg);
      // A sun under the horizon still lights the sky; the direction used for glow stays at its true place.
    },
    bind(effect, rot = null) {
      const k = air.k, d = rot ? Vector3.TransformNormal(air.sun.dir, rot) : air.sun.dir;
      effect.setVector3('uSunDir', d);
      const haze = air.haze;
      const mixc = (c, to, t) => c.map((v, i) => v * (1 - t) + to[i] * t);
      const dust = [0.34, 0.30, 0.26].map((v, i) => v * Math.max(0.25, k.amb[i] * 2.2));
      effect.setFloat3('uZenith', ...mixc(k.zenith, dust, haze * 0.45));
      effect.setFloat3('uHorizon', ...mixc(k.horizon, dust, haze * 0.6));
      effect.setFloat3('uGlow', ...k.glow.map((v) => v * (1 - haze * 0.5)));
      effect.setFloat3('uBelt', ...k.belt.map((v) => v * (1 - haze)));
      effect.setFloat3('uSunCol', ...k.sun.map((v) => v * (1 - haze * 0.6)));
      effect.setFloat3('uAmb', ...k.amb);
      effect.setFloat('uHaze', haze);
      effect.setFloat('uFog', air.fog);
      effect.setFloat('uExpo', air.expo);
      effect.setFloat('uCloud', air.cloud);
      effect.setFloat2('uCloudOff', air.cloudOff[0], air.cloudOff[1]);
    },
    /** For Babylon's own materials: light colours. */
    /** For Babylon's own materials, which light in screen space: the same light, brought to the screen's curve. */
    sunColor() { return new Color3(...air.k.sun.map((v) => Math.pow(v * (1 - air.haze * 0.6) * air.expo, 1 / 2.2))); },
    /** The horizon's colour on screen, for Babylon's fog on its own materials (houses, boats, people far off). */
    horizonScreen() {
      const dust = [0.34, 0.30, 0.26].map((v, i) => v * Math.max(0.25, air.k.amb[i] * 2.2));
      return new Color3(...air.k.horizon.map((v, i) => Math.pow((v * (1 - air.haze * 0.6) + dust[i] * air.haze * 0.6) * air.expo, 1 / 2.2)));
    },
    ambient() { return new Color3(...air.k.amb.map((v) => Math.pow(v * air.expo, 1 / 2.2))); },
  };
  return air;
}

export function createSky(scene, air) {
  const mesh = MeshBuilder.CreateSphere('sky', { diameter: 400000, segments: 32, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = new ShaderMaterial('sky', scene, {
    vertexSource: /* glsl */ `precision highp float;
      attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 vDir;
      void main() { vDir = position; vec4 p = worldViewProjection * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentSource: /* glsl */ `precision highp float;
      varying vec3 vDir;
      #include<galileeAir>
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = cloudsOver(d, skyColor(d));
        // the sun's disc while it is up, about 1 deg so it never shrinks under a pixel
        float s = smoothstep(0.99980, 0.99992, dot(d, uSunDir)) * step(-0.01, uSunDir.y) * (1.0 - uHaze * 0.7);
        c += vec3(1.0, 0.78, 0.5) * s * 6.0 * smoothstep(-0.02, 0.0, d.y);
        gl_FragColor = vec4(toScreen(c), 1.0);
      }`,
  }, { attributes: ['position'], uniforms: ['worldViewProjection', ...AIR_UNIFORMS] });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.onBindObservable.add(() => air.bind(mat.getEffect(), air.rot));
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.infiniteDistance = true;
  mesh.renderingGroupId = 0;
  mesh.alwaysSelectAsActiveMesh = true;
  return mesh;
}

// The light and the water, shared by everything drawn in both places. There is no post-processing (it costs too much
// in a headset): each surface works out for itself how the water between it and your eye dims and tints it, and how
// much daylight reaches it through the waves.
//
// The water is a set of numbers per place (WATER_LOOKS): how fast each colour fades with distance (red first, then
// green), the colour of the water itself looking down, level and up, and how deep the bottom is. Above the surface the
// air is clear and the sun shines; below, only what gets through.
import { Effect, RawTexture, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core';

// Apparent depth when looking down through the water. Use the same
// displacement on swimmers, roots and terrain so they stay in contact.
// Keep lighting and attenuation in the original world coordinates.
export const REFRACTION = `
uniform float surface;
vec4 apparent(vec4 p) {
  float above = eye.y - surface;
  float depth = surface - p.y;
  if (above > 0.0 && depth > 0.0) {
    vec2 at = mix(eye.xz, p.xz, above / (above + depth));
    float wave = sin(dot(at, vec2(1.2, 4.1)) + time * 5.8)
               + sin(dot(at, vec2(-3.7, 2.8)) + time * 6.1);
    p.y += min(depth, 4.0) * (0.25 + 0.018 * wave) * smoothstep(0.0, 0.15, above);
  }
  return p;
}
`;

export const COMMON = `
uniform vec3 eye;
uniform float time;
uniform float surface;
uniform vec3 absorb;
uniform vec3 waterDown;
uniform vec3 waterLevel;
uniform vec3 waterUp;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform float caustic;
uniform float chop;
uniform float exposure;
uniform float adapt;
uniform sampler2D causticMap;
uniform float causticGain;
#if defined(LAGOON) || defined(COAST)
uniform sampler2D coast;
vec4 columnAt(vec2 p) {
  return texture2D(coast, (p + vec2(64.0, 100.0)) / 128.0);
}
#endif

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { return 0.5 * noise3(p) + 0.25 * noise3(p * 2.03) + 0.125 * noise3(p * 4.01) + 0.0625 * noise3(p * 8.05); }

/** What the water's own glow is, looking along w from a depth d under the surface. */
vec3 water(vec3 w, float d) {
  float u = w.y;
  vec3 c = mix(waterLevel, waterDown, 1.0 - smoothstep(-0.75, 0.0, u));
  c = mix(c, waterUp, smoothstep(0.05, 0.85, u));
  // Deeper down, less light comes in from above: the water darkens as you go.
  return c * exp(-absorb * 0.55 * max(d, 0.0)) + waterUp * 0.4 * pow(max(dot(w, sunDir), 0.0), 6.0) * exp(-absorb * max(d, 0.0));
}

/** How far a line from the eye to p runs under water, and where it leaves or enters it. */
float wetLength(vec3 p) {
  vec3 d = p - eye;
  float r = length(d);
  float a = eye.y - surface, b = p.y - surface;
  if (a <= 0.0 && b <= 0.0) return r;
  if (a > 0.0 && b > 0.0) return 0.0;
  float t = a / (a - b);
  return a <= 0.0 ? r * t : r * (1.0 - t);
}

vec3 scattered(vec3 seen, vec3 w, vec3 mid) {
  vec2 q = mid.xz - mid.y * sunDir.xz * 0.85;
  float beam = sin(q.x * 2.1 + sin(q.y * 1.4 + time * 0.32)) + sin(q.y * 2.8 - q.x + time * 0.37);
  seen *= 1.0 + beam * 0.055 * smoothstep(-0.45, 0.65, dot(w, sunDir));
  return seen;
}

// Transition over a few centimetres of head movement. A sign test here
// switches the whole horizon on and off with millimetres of tracking noise.
float emerged() { return smoothstep(-.078, .078, eye.y - surface); }

/** A thing of colour c at p, seen from the eye: through water, air or both. */
vec3 through_(vec3 c, vec3 p) {
  vec3 d = p - eye;
  float r = max(length(d), 1e-4);
  vec3 w = d / r;
  float wet = wetLength(p);
  if (eye.y < surface && p.y > surface) {
    // From under the water, what's above it shows only through the round window overhead (Snell's window); past
    // 48.6 degrees from straight up the surface is a mirror of the water below.
    float window = smoothstep(0.62, 0.72, w.y);
    vec3 reflected = water(reflect(w, vec3(0., 1., 0.)), surface-eye.y);
    c = mix(c, mix(reflected*.9, c*.95, window), smoothstep(0., .078, surface-eye.y));
  }
  if (wet <= 0.0) {
    // Air: a little haze far off.
#ifdef LAGOON
    return mix(c, skyColor * .68, 1. - exp(-max(0., r - 65.) * .00052));
#else
    return mix(c, skyColor * 0.9, 1.0 - exp(-r * 0.0012));
#endif
  }

  float above = smoothstep(0., .078, eye.y-surface);
  float depth = mix(max(surface-eye.y,0.), max(surface-p.y,0.), above);
  vec3 seen = water(w, depth);
  vec3 k = exp(-absorb * wet);
  // Broad shafts along the refracted sunlight. Integrate approximately at
  // the middle of the visible water, so nearby objects keep their contrast.
  vec3 mid = mix(eye + w * min(wet * .5, 6.), p - w * wet * .5, above);
  seen = scattered(seen, w, mid);
  return mix(seen, c, k);
}

/**
 * Light thrown down by the waves (snorkel footage at Los Túneles: whitetips-shallow-caustics-algae-rock-03,
 * turtle-over-white-sand-ripples-03): a net of bright, wavy lines round darker cells 20 to 40 cm across that slide and
 * re-form. Two layers of one tiling net (causticNet below) drift past each other at different scales; where both are
 * bright the light gathers. Mipmapped, so the net greys out to its average before its lines get thinner than a pixel.
 * Averages about 0.47, so the light it adds and takes away cancels.
 */
float web(vec2 p) {
  float t = time;
  float a = texture2D(causticMap, p * 0.66 + vec2(0.035, 0.021) * t).r;
  float b = texture2D(causticMap, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.57 + vec2(-0.024, 0.031) * t + 0.37).r;
  return min(a, b) * causticGain;
}

/** Daylight on a surface of colour base at p with normal n: through the water if it's under. */
vec3 lit(vec3 base, vec3 n, vec3 p) {
  float sun = max(dot(n, sunDir), 0.0);
  float up = 0.5 + 0.5 * n.y;
  if (p.y >= surface) {
    vec3 amb = mix(skyColor * 0.18, skyColor * 0.48, up);
    return base * (amb + sunColor * sun);
  }
  float d = surface - p.y;
  // A diver's eye keeps more of the colour of what is lit from above than the water leaves in it (as divers' cameras
  // do with their white balance): adapt under 1 eases how fast the sunlight loses its red with depth.
  vec3 down = exp(-absorb * adapt * d);
  // Light from all round in the water: from above mostly, and a little bounced up from below.
  vec3 amb = mix(waterLevel * 1.4, waterUp * 1.15, up * up) * exp(-absorb * 0.5 * d) + waterDown * 0.5 * (1.0 - up);
  // The same adaptation greys the blue-green light from all round a little.
  amb = mix(amb, vec3(dot(amb, vec3(0.3333))), (1.0 - adapt) * 0.6);
  // The dappled sun: sharp near the top, washed out deeper.
  float sharp = exp(-d * 0.24 - length(eye - p) * 0.045) * caustic;
  // Deep down (Darwin's ledge) the web has faded to under 2 %: skip it, it costs every pixel.
  float dapple = sharp > 0.02 ? 1.0 + sharp * (web(p.xz - p.y * sunDir.xz * 0.85) * 1.6 - 0.75) : 1.0;
#ifdef LAGOON
  // Project the sun through the arch onto the bottom and passing animals.
  vec2 at = p.xz + sunDir.xz * (0.85 * d + 0.65);
  float roof = columnAt(at).r;
  sun *= 1.0 - 0.94 * smoothstep(0.01, 0.15, roof);
  amb *= 1.0 - 0.46 * smoothstep(0.01, 0.18, columnAt(p.xz).r);
#endif
  return base * (amb + sunColor * down * sun * dapple * 0.9);
}

float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

/** To the screen: exposure, a filmic curve, sRGB, and a little dither against banding. */
vec4 screen(vec3 c, float a) {
  c *= exposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  return vec4(c + (grain(gl_FragCoord.xy) - 0.5) / 255.0, a);
}

`;

export const UNIFORMS = ['world', 'viewProjection', 'eye', 'time', 'surface', 'absorb', 'waterDown', 'waterLevel', 'waterUp', 'sunDir', 'sunColor', 'skyColor', 'caustic', 'chop', 'exposure', 'adapt', 'causticGain'];

/** Registers a shader pair once. */
export function shader(name, vertex, fragment) {
  Effect.ShadersStore[`${name}VertexShader`] ??= `precision highp float;\n${vertex}`;
  Effect.ShadersStore[`${name}FragmentShader`] ??= `precision highp float;\n${fragment}`;
}

/**
 * All the materials of a place, kept in step: the eye (each eye's own in a headset), the time and the water's numbers.
 */
export function createLook(scene, look) {
  const materials = [];
  const net = causticNet(scene);
  let time = 0;
  const state = { ...look };
  const make = (name, options) => {
    const coast = state.lagoon || name === 'galSea';
    const m = new ShaderMaterial(name, scene, { vertex: name, fragment: name }, {
      ...options,
      defines: [...(options.defines ?? []), ...(state.lagoon ? ['#define LAGOON'] : coast ? ['#define COAST'] : [])],
      samplers: [...(options.samplers ?? []), 'causticMap', ...(coast ? ['coast'] : [])],
      uniforms: [...new Set([...UNIFORMS, ...(options.uniforms ?? [])])],
    });
    materials.push(m);
    return m;
  };
  const apply = (m) => {
    if (state.coast && (state.lagoon || m.name === 'galSea')) m.setTexture('coast', state.coast);
    m.setFloat('surface', state.surface);
    m.setVector3('absorb', v3(state.absorb));
    m.setVector3('waterDown', v3(state.down));
    m.setVector3('waterLevel', v3(state.level));
    m.setVector3('waterUp', v3(state.up));
    m.setVector3('sunDir', v3(norm(state.sunDir)));
    m.setVector3('sunColor', v3(state.sun));
    m.setVector3('skyColor', v3(state.sky));
    m.setFloat('caustic', state.caustic ?? 1);
    m.setFloat('chop', state.chop ?? 1);
    m.setFloat('exposure', state.exposure ?? 1.25);
    m.setFloat('adapt', state.adapt ?? 1);
    m.setTexture('causticMap', net.texture);
    m.setFloat('causticGain', net.gain);
  };
  let enabled = () => true;
  scene.onBeforeRenderObservable.add(() => {
    if (!enabled()) return;
    time += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
  });
  scene.onBeforeCameraRenderObservable.add((camera) => {
    if (!enabled()) return;
    for (const m of materials) {
      m.setVector3('eye', camera.globalPosition);
      m.setFloat('time', time);
    }
  });
  return {
    make,
    materials,
    state,
    get time() { return time; },
    /** Sets the numbers on every material (after making them, and whenever they change). */
    apply() { materials.forEach(apply); },
    set(changes) { Object.assign(state, changes); materials.forEach(apply); },
    whileEnabled(fn) { enabled = fn; },
  };
}

const v3 = (a) => new Vector3(a[0], a[1], a[2]);
const norm = (a) => {
  const l = Math.hypot(...a);
  return a.map((x) => x / l);
};

/**
 * The caustic net, one tile 256 texels across holding 5 by 5 cells: bright soft lines where the two nearest of 25
 * jittered points are equally near (cell edges), on a torus so it tiles, the grid bent by a few periodic waves so the
 * lines curve. gain scales the darker of two samples (what web() takes) to an average of 0.47.
 */
let nets = new WeakMap();
function causticNet(scene) {
  if (nets.has(scene)) return nets.get(scene);
  const N = 256, cells = 5;
  let seed = 3301;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + 0.7 * random()) / cells, (j + 0.15 + 0.7 * random()) / cells]);
  const v = new Float32Array(N * N);
  const T = Math.PI * 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let u = x / N, w = y / N;
    const u0 = u, w0 = w;
    u += 0.022 * Math.sin(T * (2 * w0 + 0.3)) + 0.012 * Math.sin(T * (3 * w0 + 5 * u0));
    w += 0.022 * Math.sin(T * (2 * u0 + 0.7)) + 0.012 * Math.sin(T * (4 * u0 - 3 * w0));
    let d1 = 9, d2 = 9;
    for (const [px, py] of pts) {
      let dx = Math.abs(u - px) % 1, dy = Math.abs(w - py) % 1;
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const e = (d2 - d1) * N;              // texels from the edge
    v[y * N + x] = Math.exp(-e / 2.6) * 0.75 + Math.exp(-e / 9) * 0.25;
  }
  const bytes = new Uint8Array(N * N * 4);
  for (let i = 0; i < v.length; i++) bytes[4 * i] = bytes[4 * i + 1] = bytes[4 * i + 2] = bytes[4 * i + 3] = Math.round(255 * Math.min(1, v[i]));
  let sum = 0;
  for (let k = 0; k < 20000; k++) sum += Math.min(v[Math.floor(random() * v.length)], v[Math.floor(random() * v.length)]);
  const texture = RawTexture.CreateRGBATexture(bytes, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.name = 'gal-caustic-net';
  const out = { texture, gain: 0.47 / (sum / 20000) };
  nets.set(scene, out);
  return out;
}

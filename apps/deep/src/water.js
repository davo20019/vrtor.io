// The sea itself: every shader here lights things only with the lamps, and dims that light by how much water it has come
// through, lamp to thing to eye, colour by colour (red goes first). Water in a lamp's beam glows a little: the haze.
// No post-processing: it is all worked out where each thing is drawn, so it holds in a headset.
import { Effect, MeshBuilder, Mesh, ShaderMaterial, Vector3 } from '@babylonjs/core';

/** Lamps: your torch, the robot's lamps, the lander's lamps. */
export const LAMPS = 3;
/** Light lost per metre of clear deep water (red, green, blue): from measured absorption, spec.md. */
export const SIGMA = [0.24, 0.080, 0.055];
export const FAR = 60;

/** What all of the sea's materials share. Set it here; push() hands it to them once a frame. */
export const sea = {
  eye: new Vector3(), time: 0, exposure: 1, scatter: 0.001, glow: 0,
  day: [0, 0, 0], dayUp: 1, depth: 0,
  stir: new Float32Array(8),          // two hands: where, and how hard they stir the water
  lamps: Array.from({ length: LAMPS }, () => ({ pos: new Vector3(0, -99, 0), dir: new Vector3(0, -1, 0), tint: [1, 0.97, 0.9], power: 0, inner: 0.9, outer: 0.7, spill: 0.02 })),
};
const materials = new Set();
const flat = { lampPos: [], lampDir: [], lampTint: [], lampShape: [] };
const UNIFORMS = ['world', 'view', 'viewProjection', 'eye', 'time', 'exposure', 'scatter', 'glow', 'sigma', 'day', 'depth', 'stir', 'lampPos', 'lampDir', 'lampTint', 'lampShape'];

export function push() {
  sea.lamps.forEach((l, i) => {
    flat.lampPos[i * 3] = l.pos.x; flat.lampPos[i * 3 + 1] = l.pos.y; flat.lampPos[i * 3 + 2] = l.pos.z;
    flat.lampDir[i * 3] = l.dir.x; flat.lampDir[i * 3 + 1] = l.dir.y; flat.lampDir[i * 3 + 2] = l.dir.z;
    for (let k = 0; k < 3; k++) flat.lampTint[i * 3 + k] = l.tint[k] * l.power;
    flat.lampShape[i * 3] = l.inner; flat.lampShape[i * 3 + 1] = l.outer; flat.lampShape[i * 3 + 2] = l.spill;
  });
  for (const m of materials) {
    m.setVector3('eye', sea.eye);
    m.setFloat('time', sea.time);
    m.setFloat('exposure', sea.exposure);
    m.setFloat('scatter', sea.scatter);
    m.setFloat('glow', sea.glow);
    m.setFloat('depth', sea.depth);
    m.setArray3('day', sea.day);
    m.setArray3('lampPos', flat.lampPos);
    m.setArray3('lampDir', flat.lampDir);
    m.setArray3('lampTint', flat.lampTint);
    m.setArray3('lampShape', flat.lampShape);
    if (m.stirs) m.setArray4('stir', sea.stir);
  }
}

export const WATER = `
#define LAMPS ${LAMPS}
#define FAR ${FAR.toFixed(1)}
uniform vec3 eye;
uniform float time;
uniform float exposure;
uniform float scatter;
uniform float glow;
uniform float depth;
uniform vec3 sigma;
uniform vec3 day[1];
uniform vec3 lampPos[LAMPS];
uniform vec3 lampDir[LAMPS];
uniform vec3 lampTint[LAMPS];
uniform vec3 lampShape[LAMPS];
float cone(int i, float c) {
  float k = smoothstep(lampShape[i].y, lampShape[i].x, c);
  return k * k + lampShape[i].z;
}
/** Light from lamp i at p; L: the way to the lamp. */
vec3 lampAt(int i, vec3 p, out vec3 L) {
  vec3 d = lampPos[i] - p;
  float r = max(length(d), 0.05);
  L = d / r;
  return lampTint[i] * cone(i, dot(-L, lampDir[i])) / (r * r + 0.8) * exp(-sigma * r);
}
/** Lamplight thrown back by the water along the way from the eye, w, as far as D. */
vec3 haze(vec3 w, float D) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    if (lampTint[i].g < 0.001) continue;
    vec3 e = lampPos[i] - eye;
    float t0 = dot(e, w);
    float h = max(length(e - w * t0), 0.07);
    float a = atan(-t0 / h), b = atan((D - t0) / h);
    float step = (b - a) / float(HAZE);
    for (int k = 0; k < HAZE; k++) {
      float th = a + step * (float(k) + 0.5);
      float t = t0 + h * tan(th);
      vec3 q = eye + w * t - lampPos[i];
      float r = length(q);
      sum += lampTint[i] * cone(i, dot(q, lampDir[i]) / max(r, 0.01)) * exp(-sigma * (t + r)) * (step / h);
    }
  }
  return sum * scatter;
}
/** Daylight coming down through the water, seen looking along w. */
vec3 daylight(vec3 w) {
  float u = 0.5 + 0.5 * w.y;
  return day[0] * (0.035 + 0.965 * pow(u, 3.2));
}
`;
export const SCREEN = `
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec4 screen(vec3 c, float a) {
  c *= exposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  return vec4(c + (grain(gl_FragCoord.xy) - 0.5) / 255.0, a);
}
`;

/** A material that knows about the sea. `vertex` and `fragment` are whole shaders. */
export function seaMaterial(scene, name, { vertex, fragment, attributes, uniforms = [], samplers = [], defines = [], blend = false, haze = 4, stirs = false }) {
  Effect.ShadersStore[`${name}VertexShader`] ??= `precision highp float;\n${vertex}`;
  Effect.ShadersStore[`${name}FragmentShader`] ??= `precision highp float;\n${fragment}`;
  const m = new ShaderMaterial(name, scene, { vertex: name, fragment: name }, {
    attributes, uniforms: [...UNIFORMS, ...uniforms], samplers, defines: [`#define HAZE ${haze}`, ...defines], needAlphaBlending: blend,
  });
  m.setArray3('sigma', SIGMA);
  m.stirs = stirs;
  materials.add(m);
  m.onDisposeObservable.add(() => materials.delete(m));
  return m;
}

/** The water where there is nothing: what's behind everything else. */
export function createDome(scene) {
  const mat = seaMaterial(scene, 'deepDome', {
    haze: 3, attributes: ['position'], uniforms: ['sunlit'],
    vertex: `
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vW;
void main() {
  vW = position;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}`,
    fragment: `
varying vec3 vW;
uniform float sunlit;
${WATER}
${SCREEN}
/** How the waves tilt the surface at p (metres); fine ones fade out with distance. */
vec2 tilt(vec2 p, float far) {
  vec2 s = vec2(0.0);
  float k = 1.1, a = 0.115, t = time;
  vec2 d = vec2(0.8, 0.6);
  for (int i = 0; i < 7; i++) {
    float f = a * exp(-far * k * 0.022);
    s += d * f * cos(dot(d, p) * k + t * sqrt(9.8 * k) * 0.55 + float(i) * 1.9 + 0.8 * sin(dot(p, vec2(-d.y, d.x)) * k * 0.31 + float(i)));
    d = mat2(0.36, 0.93, -0.93, 0.36) * d;
    k *= 1.62; a *= 0.86;
  }
  return s;
}
void main() {
  vec3 w = normalize(vW);
  vec3 c = daylight(w);
  if (sunlit > 0.001 && w.y > 0.02) {
    // Just under the surface: the sky is squeezed into a round window straight above (Snell's window), torn by the waves.
    float far = depth / w.y;
    vec2 slope = tilt(w.xz * far, far);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    float up = dot(w, n), out_ = 1.34 * sqrt(max(0.0, 1.0 - up * up));
    float window = smoothstep(1.0, 0.80, out_);
    vec3 air = normalize(w * 1.34 + n * (sqrt(max(0.0, 1.0 - out_ * out_)) - 1.34 * up));
    float sun = max(dot(air, vec3(0.431, 0.742, 0.512)), 0.0);
    vec3 sky = mix(vec3(0.62, 0.74, 0.80), vec3(0.20, 0.40, 0.66), clamp(air.y, 0.0, 1.0)) * 1.15 + vec3(1.0, 0.96, 0.88) * (pow(sun, 900.0) * 30.0 + pow(sun, 40.0) * 0.9 + pow(sun, 5.0) * 0.35);
    vec3 under = day[0] * (0.30 + 1.1 * max(0.0, dot(slope, vec2(0.6, 0.5))));
    vec3 lit = mix(under, sky, window) * exp(-vec3(0.16, 0.035, 0.022) * min(far, 60.0));
    c = mix(c, lit, sunlit * exp(-far * 0.035));
  }
  if (sunlit > 0.001) {
    // The Sun's rays, fanning out from where it stands.
    vec3 sun = normalize(vec3(0.32, 0.86, 0.38));
    vec3 s1 = normalize(cross(sun, vec3(0.0, 0.0, 1.0))), s2 = cross(sun, s1);
    float az = atan(dot(w, s1), dot(w, s2)), off = acos(clamp(dot(w, sun), -1.0, 1.0));
    float ray = 0.5 + 0.5 * sin(az * 23.0 + time * 0.35) * sin(az * 41.0 - time * 0.22 + 1.0);
    ray *= 0.5 + 0.5 * sin(az * 13.0 + time * 0.15);
    c += day[0] * ray * smoothstep(1.9, 0.15, off) * smoothstep(0.02, 0.5, off) * 0.34 * sunlit;
  }
  c += haze(w, FAR);
  gl_FragColor = screen(c, 1.0);
}`,
  });
  mat.backFaceCulling = false;
  const dome = MeshBuilder.CreateSphere('water', { diameter: FAR * 2, segments: 12, sideOrientation: Mesh.BACKSIDE }, scene);
  dome.material = mat;
  dome.isPickable = false;
  dome.alwaysSelectAsActiveMesh = true;
  // After everything solid, so it's only worked out where it shows.
  scene.setRenderingOrder(0, (a, b) => (a.getMesh() === dome) - (b.getMesh() === dome));
  return { mesh: dome, mat };
}

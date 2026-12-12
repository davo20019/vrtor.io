// The sky and the water's surface, for a place where you can be above the water or under it.
// Above: a tropical sky with the sun, fair-weather cumulus, and the sea's surface reflecting it. Under: the water's own
// glow, the round window of sky straight overhead, and the underside of the waves silvered past it.
import { Mesh, MeshBuilder } from '@babylonjs/core';
import { COMMON, shader } from './water.js';

const SKY = `
/** The sky along w (w.y > 0), with the sun and clouds. */
vec3 skyAt(vec3 w) {
  float h = max(w.y, 0.0);
  vec3 zen = skyColor * vec3(0.55, 0.80, 1.25);
  vec3 hor = mix(skyColor, vec3(0.92, 0.95, 0.97), 0.55);
  vec3 c = mix(hor, zen, pow(h, 0.45));
  float s = max(dot(w, sunDir), 0.0);
  c += sunColor * (pow(s, 1800.0) * 40.0 + pow(s, 60.0) * 0.35 + pow(s, 6.0) * 0.12);
  // Cumulus: puffs on a layer a kilometre up, thinning toward the horizon.
  vec2 p = w.xz / max(h, 0.04) * 0.9 + vec2(time * 0.004, 0.0);
  float cl = fbm3(vec3(p * 1.3, 0.5)) * 1.2 + 0.35 * fbm3(vec3(p * 4.0, 2.0));
  float cover = smoothstep(0.72, 1.0, cl) * smoothstep(0.02, 0.14, h);
  vec3 cloud = mix(vec3(0.62, 0.66, 0.72), vec3(1.05, 1.04, 1.0), smoothstep(0.7, 1.1, cl + 0.3 * dot(w, sunDir)));
  c = mix(c, cloud * (0.8 + 0.4 * s), cover * 0.92);
  return c;
}
`;

/** How the waves tilt the surface at p (metres). */
const WAVES = `
vec2 tilt(vec2 p, float far) {
  vec2 s = vec2(0.0);
  float k = 0.9, a = 0.10 * chop, t = time;
  vec2 d = vec2(0.28, 0.96);
  for (int i = 0; i < 6; i++) {
    float f = a * exp(-far * k * 0.09);
    s += d * f * cos(dot(d, p) * k + t * sqrt(9.8 * k) * 0.9 + float(i) * 1.9 + 0.8 * sin(dot(p, vec2(-d.y, d.x)) * k * 0.31 + float(i)));
    d = mat2(0.36, 0.93, -0.93, 0.36) * d;
    k *= 1.7; a *= 0.78;
  }
  return s;
}
`;

export function buildSurface(scene, look, { radius = 900 } = {}) {
  shader('galSky', `
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vW;
void main() {
  vW = position;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}`, `
varying vec3 vW;
${COMMON}
${SKY}
${WAVES}
void main() {
  vec3 w = normalize(vW);
  vec3 c;
  if (eye.y >= surface) {
    if (w.y > 0.0) c = skyAt(w);
    else {
      // Far below the horizon: the open sea, darker.
      c = mix(skyAt(reflect(w, vec3(0.0, 1.0, 0.0))) * 0.25, waterLevel * 0.6, 0.5);
    }
  } else {
    float d = surface - eye.y;
    c = water(w, d);
    if (w.y > 0.02) {
      float far = d / w.y;
      vec2 slope = tilt(w.xz * far + eye.xz, far);
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
      float up = dot(w, n), out_ = 1.334 * sqrt(max(0.0, 1.0 - up * up));
      float window = smoothstep(1.0, 0.86, out_);
      vec3 air = normalize(w * 1.334 + n * (sqrt(max(0.0, 1.0 - out_ * out_)) - 1.334 * up));
      vec3 lit = mix(water(reflect(w, n), d) * 0.9, skyAt(vec3(air.x, max(air.y, 0.02), air.z)), window);
      c = mix(c, lit, exp(-absorb * far));
    }
  }
  gl_FragColor = screen(c, 1.0);
}`);
  const sky = look.make('galSky', { attributes: ['position'], uniforms: [] });
  sky.backFaceCulling = false;
  sky.disableDepthWrite = true;
  const dome = MeshBuilder.CreateSphere('sky', { diameter: radius * 2, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  dome.material = sky;
  dome.infiniteDistance = true;
  dome.isPickable = false;
  dome.alwaysSelectAsActiveMesh = true;

  // The surface: a mirror of the sky from above (the water itself is in everything under it); from below, clear
  // inside the round window and silver outside it.
  shader('galSea', `
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
void main() {
  vec4 w = world * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = viewProjection * w;
}`, `
varying vec3 vP;
${COMMON}
${SKY}
${WAVES}
void main() {
  vec3 d = vP - eye;
  float r = length(d);
  vec3 w = d / r;
  vec2 slope = tilt(vP.xz, r);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  if (eye.y >= surface) {
    vec3 rw = reflect(w, n);
    rw.y = abs(rw.y);
    float cosi = clamp(dot(-w, n), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
    vec3 c = skyAt(rw);
    // Under the surface you're looking down into: the water's own colour, a little light from below.
    vec3 under = water(vec3(w.x, -abs(w.y), w.z), 0.5) * 0.9;
    float a = F;
    // Far off the sea is all mirror.
    a = mix(a, 1.0, smoothstep(60.0, 400.0, r) * 0.6);
    vec3 col = mix(under, c, F);
    gl_FragColor = screen(mix(col, skyColor * 0.9, 1.0 - exp(-r * 0.0012)), clamp(a + 0.08 * smoothstep(0.0, 6.0, r), 0.0, 1.0));
  } else {
    float up = dot(-w, -n);
    float out_ = 1.334 * sqrt(max(0.0, 1.0 - up * up));
    float window = smoothstep(1.0, 0.86, out_);
    // Outside the window the surface is a mirror of the water below.
    vec3 mirror = water(reflect(w, -n), surface - eye.y) * 0.95;
    vec3 c = through_(mirror, vP);
    gl_FragColor = screen(c, 1.0 - window * 0.97);
  }
}`);
  const seaMat = look.make('galSea', { attributes: ['position'], uniforms: [], needAlphaBlending: true });
  seaMat.backFaceCulling = false;
  seaMat.disableDepthWrite = true;
  const sea = MeshBuilder.CreateGround('sea-surface', { width: 1, height: 1, subdivisions: 1 }, scene);
  sea.scaling.set(radius * 2, 1, radius * 2);
  sea.material = seaMat;
  sea.isPickable = false;
  sea.alwaysSelectAsActiveMesh = true;
  // Blended, so it's drawn after everything solid and what's under it shows.

  return {
    dome,
    sea,
    setSurface(y) {
      sea.position.y = y;
    },
    follow(eye) {
      sea.position.x = eye.x;
      sea.position.z = eye.z;
    },
  };
}

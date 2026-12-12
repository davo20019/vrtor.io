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
#ifdef LAGOON
  // A distant, hazy volcanic skyline inland. Its profile is illustrative.
  if (h < .12) {
    vec2 dir = normalize(w.xz);
    float inland = smoothstep(-.12, .89, dot(dir, vec2(-.38,.925)));
    float ridge = inland * (.057 + .025 * noise(dir * 5.) + .006 * noise(dir * 31.));
    float foothills = inland * (.012 + .015 * noise(dir * 12.) + .005 * noise(dir * 52.));
    c = mix(c, vec3(.255,.351,.423) + h * 1.45, inland * (1. - smoothstep(ridge-.001, ridge+.003,h)));
    c = mix(c, vec3(.143,.222,.23) + h * 2., inland * (1. - smoothstep(foothills-.001, foothills+.002,h)));
  }
#endif
  return c;
}
`;

/** How the waves tilt the surface at p (metres). */
const WAVES = `
vec2 tiltAt(vec2 p, float far, float footprint) {
  vec2 s = vec2(0.0);
  float k = 0.9, a = 0.10 * chop, t = time;
  vec2 d = vec2(0.28, 0.96);
  for (int i = 0; i < 6; i++) {
    // A distant wave may span less than one pixel at grazing angles.
    float f = a * exp(-far * k * 0.012) * (1.0 - smoothstep(0.65, 2.6, footprint * k));
    s += d * f * cos(dot(d, p) * k + t * sqrt(9.8 * k) * 0.9 + float(i) * 1.9 + 0.8 * sin(dot(p, vec2(-d.y, d.x)) * k * 0.31 + float(i)));
    d = mat2(0.36, 0.93, -0.93, 0.36) * d;
    k *= 2.15; a *= 0.89;
  }
  return s;
}
vec2 tilt(vec2 p, float far) { return tiltAt(p, far, max(length(dFdx(p)), length(dFdy(p)))); }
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
  float airView = emerged();
  vec3 c = vec3(0.);
  if (airView > 0.) {
    if (w.y > 0.0) c = skyAt(w);
    else {
#ifdef LAGOON
      c = mix(vec3(.338,.442,.598), vec3(.143,.222,.23), smoothstep(-.12,.89,dot(w.xz,vec2(-.38,.925))));
#else
      c = mix(skyAt(reflect(w, vec3(0.0, 1.0, 0.0))) * 0.25, waterLevel * 0.6, 0.5);
#endif
    }
  }
  if (airView < 1.) {
    float d = max(surface - eye.y, 0.);
    vec3 underwater = scattered(water(w, d), w, eye + w * 6.0);
    float far = d / max(w.y, 0.02);
    // Derivatives before the branch: inside it they are undefined.
    vec2 at = w.xz * far + eye.xz;
    float footprint = max(length(dFdx(at)), length(dFdy(at)));
    // Only Snell's window (within about 50 degrees of straight up) is worked out here: everywhere else above the
    // horizon the sea's surface mesh is drawn over this, opaque outside the window, so the waves and sky were wasted.
    if (w.y > 0.5) {
      vec2 slope = tiltAt(at, far, footprint);
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
      float up = dot(w, n), out_ = 1.334 * sqrt(max(0.0, 1.0 - up * up));
      float window = 1.0 - smoothstep(0.91, 1.0, out_);
      vec3 lit = water(reflect(w, n), d) * 0.9;
      if (window > 0.0) {
        vec3 air = normalize(w * 1.334 + n * (sqrt(max(0.0, 1.0 - out_ * out_)) - 1.334 * up));
        lit = mix(lit, skyAt(vec3(air.x, max(air.y, 0.02), air.z)), window);
      }
      underwater = mix(underwater, lit, exp(-absorb * far));
    }
    c = mix(underwater, c, airView);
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
  vec3 w = d / max(r, .0001);
  vec2 slope = tilt(vP.xz, r);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  if (eye.y >= surface) {
    vec3 rw = reflect(w, n);
    rw.y = abs(rw.y);
    float cosi = clamp(dot(-w, n), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
    vec3 c = skyAt(rw);
    // Probe the reflected ray against local lava. The lower bound leaves
    // daylight visible through a bridge, even at grazing angles.
    float hit = 0.0;
#ifdef LAGOON
    float dist = 0.17;
#else
    float dist = max(0.6, length(vP.xz) - 36.0);
#endif
    for (int i = 0; i < 9; i++) {
      vec4 bank = columnAt(vP.xz + rw.xz * dist);
      float y = rw.y * dist;
#ifdef LAGOON
      float top = bank.r * 4.0;
      float bottom = bank.b < 0.06 ? 0.0 : bank.g * 4.0;
      float blur = 0.12 + 0.06 * dist;
      hit = max(hit, smoothstep(0.0, blur, top - y) * smoothstep(-blur, blur, y - bottom));
      dist *= 1.72;
#else
      hit = max(hit, smoothstep(0.0, 5.0, bank.r * 32.0 - y));
      dist += 8.0;
#endif
    }
    c = mix(c, vec3(0.026, 0.032, 0.035) + 0.065 * rw.y, hit * 0.82);
    // Under the surface you're looking down into: the water's own colour, a little light from below.
    vec3 under = water(vec3(w.x, -abs(w.y), w.z), 0.5) * 0.9;
    float a = F;
#ifdef LAGOON
    // From above, let the reef show through the water. Only the shallow
    // grazing angles near the horizon approach a full sky reflection.
    float aerial = smoothstep(2., 30., eye.y);
    a *= 1. - .55 * aerial;
    float horizon = smoothstep(470., 910., r);
    c = mix(c, vec3(.15,.245,.31), horizon);
    a = mix(a, 1., horizon);
#else
    a = mix(a, 1.0, smoothstep(60.0, 400.0, r) * 0.6);
#endif
    // Alpha already weights the mirror by Fresnel. Weighting twice
    // hides the reflections at all but the shallowest angles.
    vec3 col = mix(under, c, 0.88);
#ifdef LAGOON
    float inland = smoothstep(-.12, .89, dot(w.xz, vec2(-.38,.925)));
    vec3 limit = mix(skyColor * .65, vec3(.143,.222,.23), inland);
    gl_FragColor = screen(mix(col, limit, smoothstep(550., 1460., r)), min(1., a + .055 * smoothstep(0., 6., r)));
#else
    gl_FragColor = screen(mix(col, skyColor * 0.9, 1.0 - exp(-r * 0.0012)), clamp(a + 0.08 * smoothstep(0.0, 6.0, r), 0.0, 1.0));
#endif
  } else {
    float up = dot(-w, -n);
    float out_ = 1.334 * sqrt(max(0.0, 1.0 - up * up));
    float window = 1.0 - smoothstep(0.91, 1.0, out_);
    // Outside the window the surface is a mirror of the water below.
    vec3 mirror = water(reflect(w, -n), surface - eye.y) * 0.95;
#ifdef LAGOON
    vec3 bounce = reflect(w, -n);
    vec2 sampleAt = vP.xz + bounce.xz * (2.0 / max(0.18, -bounce.y));
    float bed = columnAt(sampleAt).b;
    mirror *= mix(0.58, 1.22, smoothstep(0.06, 0.44, bed));
#endif
    vec3 c = through_(mirror, vP);
    gl_FragColor = screen(c, 1.0 - window * 0.97);
  }
  // A plane crossing the near clip otherwise cuts a sharp reflective
  // stripe through each eye. Hand off to the blended dome behind it.
  float nearFade = smoothstep(.05, .09, 1. / gl_FragCoord.w);
  gl_FragColor.a *= nearFade * smoothstep(0., .074, abs(eye.y-surface));
}`);
  const seaMat = look.make('galSea', { attributes: ['position'], uniforms: [], needAlphaBlending: true });
  seaMat.backFaceCulling = false;
  seaMat.disableDepthWrite = true;
  const sea = MeshBuilder.CreateGround('sea-surface', { width: 1, height: 1, subdivisions: 1 }, scene);
  sea.scaling.set(radius * 2, 1, radius * 2);
  sea.material = seaMat;
  suspendedMatter(scene, look, sea);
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

// One draw of suspended specks. Wrap a volume around the viewer in world
// space, fading out before the edges so both eyes see the same particles.
function suspendedMatter(scene, look, parent) {
  shader('galDrift', `
attribute vec3 position;
uniform vec3 eye;
uniform float time;
uniform float surface;
uniform mat4 viewProjection;
varying float alpha;
void main() {
  vec3 p = position + vec3(0.054, -0.011, 0.023) * time;
  p.y += 0.08 * sin(p.x * 1.7 + time * 0.6);
  vec3 offset = mod(p - eye + 5.0, 10.0) - 5.0;
  float r = length(offset);
  float size = fract(position.z * 19.0);
  alpha = (0.12 + size * 0.30) * smoothstep(0.4, 1.1, r) * (1.0 - smoothstep(1.8, 4.95, r));
  alpha *= (1.0 - smoothstep(surface - 0.12, surface, eye.y + offset.y)) * smoothstep(0., .074, surface-eye.y);
  gl_Position = viewProjection * vec4(eye + offset, 1.0);
  // Fixed raster size avoids point-size rounding pops. Fade with distance.
  gl_PointSize = 5.0;
  alpha *= 1.0 - smoothstep(1.5, 4.0, r) * 0.65;
}`, `
varying float alpha;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  gl_FragColor = vec4(0.78, 0.95, 0.92, alpha * (1.0 - smoothstep(0.0, 1.0, dot(p, p))));
}`);
  const drift = new Mesh('suspended-matter', scene);
  drift.parent = parent;
  drift.setVerticesData('position', Float32Array.from({ length: 1800 * 3 }, () => Math.random() * 10));
  drift.isUnIndexed = true;
  drift.alwaysSelectAsActiveMesh = true;
  drift.isPickable = false;
  drift.material = look.make('galDrift', { attributes: ['position'], needAlphaBlending: true });
  drift.material.pointsCloud = true;
  drift.material.disableDepthWrite = true;
}

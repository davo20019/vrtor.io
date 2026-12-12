// The air between you and what you see, shared by everything drawn far off (terrain, buildings, trees, clouds, sky):
// clear mountain air scatters blue out of the light, more of it the further you look, and the haze that lies in the
// valleys thins out with height. Over 4,000 m the sky above is darker and the ridges far off turn blue.
//
// Colours are in the photos' own (sRGB) space, as the scene shows them.
import { Effect, Vector3 } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

/** Toward the sun: about noon in summer, as the aerial photos' shadows say. */
export const SUN = new Vector3(0.2, 0.75, -0.62).normalize();
/** Textures a headset reads softer (xr-shell steady.js), for shaders that read their own. */
export const SOFT = Math.log2(TEXTURE_SPREAD).toFixed(2);

Effect.IncludesShadersStore.jumpAir = `
uniform vec3 eye;
uniform vec3 sunDir;
// The colour of the air at the horizon in a direction: paler toward the sun.
vec3 airGlow(vec3 dir) {
  float g = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0);
  return mix(vec3(0.655, 0.755, 0.865), vec3(0.80, 0.845, 0.885), g * g);
}
vec3 throughAir(vec3 color, vec3 p) {
  vec3 v = p - eye;
  float d = length(v);
  // How much air there is on the way: clean air halves every 5.5 km up, valley haze every 900 m (Simpson's rule).
  float m = 0.5 * (eye.y + p.y);
  float clean = d * (exp(-eye.y / 8000.0) + 4.0 * exp(-m / 8000.0) + exp(-p.y / 8000.0)) / 6.0;
  float haze = d * (exp(-eye.y / 1300.0) + 4.0 * exp(-m / 1300.0) + exp(-p.y / 1300.0)) / 6.0;
  vec3 left = exp(-(vec3(4.4e-6, 8.6e-6, 15.5e-6) * clean + vec3(1.7e-5) * haze));
  return mix(airGlow(v / max(d, 0.001)), color, left);
}
float airHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

/** The uniforms `#include<jumpAir>` needs, and the logarithmic depth's. */
export const AIR_UNIFORMS = ['eye', 'sunDir', 'logDepth'];

/** Sets them on a ShaderMaterial, for each eye as it is drawn; `more(mat, eye)` sets others. */
export function bindAir(mat, scene, more) {
  mat.setVector3('sunDir', SUN);
  mat.onBindObservable.add((mesh) => {
    const cam = scene.activeCamera;
    const eye = cam.globalPosition ?? cam.position;
    const effect = mesh.subMeshes?.[0]?.effect;
    if (!effect) return;
    effect.setVector3('eye', eye);
    effect.setFloat('logDepth', 2 / (Math.log(cam.maxZ + 1) / Math.LN2));
    more?.(effect, eye);
  });
}

// The light the body stands in, as its wet surfaces reflect it: a photographer's studio, drawn here (no files) as a
// small high-dynamic-range cube: a big soft box overhead, a warm one to the front left, tall strips behind to either
// side that draw the body's edge, and a dark floor. Blurred once for each roughness when the page loads, so a pixel
// takes one look-up: working it out per pixel (Babylon's real-time filtering) took 12 ms a frame on a Quest 3.
import { Constants, CubeMapToSphericalPolynomialTools, HDRFiltering, RawCubeTexture, Texture, ToHalfFloat } from '@babylonjs/core';

const SIZE = 128;
const DEG = Math.PI / 180;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A soft-edged box in the sky: azimuth (0 at +z, the side the visitor arrives from; + towards +x) and elevation, in degrees. */
const BOXES = [
  { az: 0, el: 78, w: 60, h: 13, soft: 5, color: [10, 9.5, 8.8] },          // overhead, a little forward
  { az: -48, el: 34, w: 17, h: 20, soft: 6, color: [7.5, 6.8, 5.9] },        // key, warm
  { az: 62, el: 18, w: 7, h: 30, soft: 5, color: [2.2, 2.4, 2.7] },          // fill, cool
  { az: 142, el: 26, w: 9, h: 34, soft: 5, color: [3.8, 4.2, 4.9] },         // edge lights, behind
  { az: -142, el: 26, w: 9, h: 34, soft: 5, color: [3.8, 4.2, 4.9] },
];

function radiance(x, y, z, out) {
  const el = Math.asin(Math.max(-1, Math.min(1, y))) / DEG;
  const az = Math.atan2(x, z) / DEG;
  // The room itself: dark below, a lit wall at eye level, dim overhead.
  const wall = smooth(-25, 8, el) * (1 - 0.55 * smooth(15, 70, el));
  out[0] = 0.055 + 0.26 * wall; out[1] = 0.047 + 0.225 * wall; out[2] = 0.043 + 0.205 * wall;
  for (const b of BOXES) {
    let da = Math.abs(az - b.az);
    if (da > 180) da = 360 - da;
    const k = (1 - smooth(b.w - b.soft, b.w + b.soft, da)) * (1 - smooth(b.h - b.soft, b.h + b.soft, Math.abs(el - b.el)));
    for (let c = 0; c < 3; c++) out[c] += b.color[c] * k;
  }
}

// A cube's faces as the graphics card has them: +x -x +y -y +z -z, the direction through (s, t) of each.
const FACES = [
  (s, t) => [1, -t, -s], (s, t) => [-1, -t, s], (s, t) => [s, 1, t], (s, t) => [s, -1, -t], (s, t) => [s, -t, 1], (s, t) => [-s, -t, -1],
];

/** Lights `scene` with it. Resolves once it's ready (until then the body has its lamps only). */
export async function createStudio(scene) {
  const px = [0, 0, 0];
  const floats = [], halves = [];
  for (const dir of FACES) {
    const f = new Float32Array(SIZE * SIZE * 4), h = new Uint16Array(SIZE * SIZE * 4);
    for (let j = 0; j < SIZE; j++) {
      for (let i = 0; i < SIZE; i++) {
        const [x, y, z] = dir(((i + 0.5) / SIZE) * 2 - 1, ((j + 0.5) / SIZE) * 2 - 1);
        const l = Math.hypot(x, y, z);
        radiance(x / l, y / l, z / l, px);
        const o = (j * SIZE + i) * 4;
        for (let c = 0; c < 3; c++) f[o + c] = px[c];
        f[o + 3] = 1;
      }
    }
    for (let k = 0; k < f.length; k++) h[k] = ToHalfFloat(f[k]);
    floats.push(f);
    halves.push(h);
  }
  const tex = new RawCubeTexture(scene, halves, SIZE, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_HALF_FLOAT, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.gammaSpace = false;
  tex.name = 'studio';
  // The even light a matt surface takes from it, from the numbers rather than read back off the graphics card.
  tex.sphericalPolynomial = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size: SIZE, right: floats[0], left: floats[1], up: floats[2], down: floats[3], front: floats[4], back: floats[5],
    format: Constants.TEXTUREFORMAT_RGBA, type: Constants.TEXTURETYPE_FLOAT, gammaSpace: false,
  });
  const polynomial = tex.sphericalPolynomial;
  const filter = new HDRFiltering(scene.getEngine(), { quality: Constants.TEXTURE_FILTERING_QUALITY_MEDIUM });
  await filter.prefilter(tex);
  tex.sphericalPolynomial = polynomial;
  scene.environmentTexture = tex;
  return tex;
}

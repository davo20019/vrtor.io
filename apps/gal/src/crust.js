// The fine skin of the sea floor, as one small tiling texture made here from seeded noise (nothing downloaded). Each
// channel is already the mask a shader wants, so the mipmaps average it the way the eye does far off (a threshold in
// the shader would sharpen it again and sparkle as the head moves):
// - R: patches 2 to 15 cm across with lobed edges: pink coralline crust on the rock, dark pebbles in the sand;
// - G: specks 0.5 to 1.5 cm: barnacles and the white bases of hydroids on rock, shell grit in the sand;
// - B: fuzz: the tufts and gaps of a short algal turf, the grains of sand;
// - A: relief: lumps and hollows for the light.
// One tile is meant to cover about 0.6 m (rock) or 0.35 m (sand); shaders mix two or three scales to hide the repeat.
import { RawTexture, Texture } from '@babylonjs/core';

const SIZE = 256;
let made = null;

/** Periodic value noise of `cells` cells across the tile, smooth-step interpolated. */
function lattice(cells, random) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = random();
  return (x, y) => {
    const fx = x * cells / SIZE, fy = y * cells / SIZE;
    const i = Math.floor(fx), j = Math.floor(fy);
    let u = fx - i, v = fy - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const at = (a, b) => g[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

function fbm(octaves, random) {
  const layers = octaves.map(([cells, weight]) => [lattice(cells, random), weight]);
  const total = octaves.reduce((s, [, w]) => s + w, 0);
  return (x, y) => layers.reduce((s, [f, w]) => s + f(x, y) * w, 0) / total;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function crustTexture(scene) {
  if (made && made.getScene() === scene) return made;
  let seed = 90127;
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const patch = fbm([[4, 1], [8, 0.6], [16, 0.35], [32, 0.18]], random);
  const fuzz = fbm([[16, 0.5], [32, 0.8], [64, 1], [128, 0.7]], random);
  const lumps = fbm([[6, 1], [12, 0.6], [24, 0.4], [64, 0.25]], random);
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  // Specks: Poisson-ish dots on the torus, radius 1 to 2.6 texels, soft at the edge.
  const specks = new Float32Array(SIZE * SIZE);
  for (let k = 0; k < 380; k++) {
    const cx = random() * SIZE, cy = random() * SIZE, r = 1 + 1.6 * random() ** 1.5, bright = 0.55 + 0.45 * random();
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const v = bright * (1 - smooth(r - 0.7, r + 0.7, d));
      const i = ((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE);
      specks[i] = Math.max(specks[i], v);
    }
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x;
    const p = patch(x, y);
    bytes[4 * i] = 255 * smooth(0.535, 0.585, p);
    bytes[4 * i + 1] = 255 * specks[i];
    bytes[4 * i + 2] = 255 * smooth(0.25, 0.75, fuzz(x, y));
    bytes[4 * i + 3] = 255 * smooth(0.2, 0.8, lumps(x, y));
  }
  made = RawTexture.CreateRGBATexture(bytes, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  made.wrapU = made.wrapV = Texture.WRAP_ADDRESSMODE;
  made.anisotropicFilteringLevel = 2;
  made.name = 'gal-crust';
  return made;
}

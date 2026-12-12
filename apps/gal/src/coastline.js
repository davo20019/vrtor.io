// A column through the lagoon stores the lava roof and underside, the floor, and
// soft shadows under resting wildlife. Bake once so both eyes can share it.
import { RawTexture, Texture } from '@babylonjs/core';

export function coastlineMap(scene, ground, life = null, plants = []) {
  const size = life ? 1024 : 256, scale = size / 128;
  const heightScale = life ? 64 : 8;
  const pixels = new Uint8Array(size * size * 4);
  const col = x => (x + 64) * scale - 0.5;
  const row = z => (z + 100) * scale - 0.5;
  for (let i = 1; i < pixels.length; i += 4) pixels[i] = 255;

  for (const mesh of ground) {
    const p = mesh.getVerticesData('position'), indices = mesh.getIndices();
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const x = col(p[a]), y = row(p[a + 2]);
      const bx = col(p[b]), by = row(p[b + 2]), cx = col(p[c]), cy = row(p[c + 2]);
      const det = (bx - x) * (cy - y) - (by - y) * (cx - x);
      if (Math.abs(det) < 1e-6) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(y, by, cy))); j <= Math.min(size - 1, Math.max(y, by, cy)); j++) {
        for (let k = Math.max(0, Math.ceil(Math.min(x, bx, cx))); k <= Math.min(size - 1, Math.max(x, bx, cx)); k++) {
          const u = ((k - x) * (cy - y) - (j - y) * (cx - x)) / det;
          const v = ((j - y) * (bx - x) - (k - x) * (by - y)) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const h = p[a + 1] * (1 - u - v) + p[b + 1] * u + p[c + 1] * v;
          const o = (j * size + k) * 4;
          if (h >= 0) {
            const code = Math.min(255, Math.round(h * heightScale));
            pixels[o] = Math.max(pixels[o], code);
            pixels[o + 1] = Math.min(pixels[o + 1], code);
          } else pixels[o + 2] = Math.max(pixels[o + 2], Math.min(255, Math.round(-h * 32)));
        }
      }
    }
  }

  for (const { node, species, scale: s } of life ? [...life.resting, ...life.grazers] : []) {
    const x = col(node.position.x), y = row(node.position.z);
    const depth = pixels[(Math.round(y) * size + Math.round(x)) * 4 + 2] / 32;
    // The swim grid has metre-scale spacing. Settle animals on the finer
    // mesh where its floor differs from that estimate.
    if (depth && Math.abs(node.position.y + depth) < 0.55) {
      node.position.y = -depth + s * (species === 'whitetip' ? 0.125 : 0.22);
    }
    const cos = Math.cos(node.rotation.y), sin = Math.sin(node.rotation.y);
    const shark = species === 'whitetip';
    if (!shark) {
      // The snout is half a metre ahead of the centre, often on a slope.
      // Leave room for the chin at the low point of the grazing stroke.
      const at = (side,forward) => {
        const u = Math.round(x+scale*s*(cos*side+sin*forward));
        const v = Math.round(y+scale*s*(cos*forward-sin*side));
        return pixels[(v*size+u)*4+2]/32;
      };
      for (const [side,forward,drop] of [[0,.47,.254],[-.56,.15,.205],[.56,.15,.205]]) {
        const floor = at(side,forward);
        if (floor && Math.abs(floor-depth)<.5) node.position.y = Math.max(node.position.y,s*drop-floor);
      }
    }
    for (let j = Math.floor(y - scale); j <= y + scale; j++) {
      for (let k = Math.floor(x - scale); k <= x + scale; k++) {
        const along = ((k - x) * sin + (j - y) * cos) / (scale * s);
        const side = ((k - x) * cos - (j - y) * sin) / (scale * s);
        const d = (along / (shark ? 0.54 : 0.42)) ** 2 + (side / (shark ? 0.16 : 0.34)) ** 2;
        const o = (j * size + k) * 4 + 3;
        let shadow = 225 * Math.exp(-d);
        if (!shark) {
          const chin = (side/.104)**2+((along-.46)/.174)**2;
          const wing = ((Math.abs(side)-.41)/.29)**2+((along-.18+.43*(Math.abs(side)-.41))/.13)**2;
          shadow = Math.max(shadow,208*Math.exp(-chin),140*Math.exp(-wing));
        }
        pixels[o] = Math.max(pixels[o],shadow);
      }
    }
  }
  // On dry lava the same channel can store low vegetation shadows.
  for (const plant of plants) {
    const x = col(plant.x), y = row(plant.z);
    const length = plant.radius ?? (plant.kind === 'candelabra' ? 2.2 + plant.size * 2.8 : 1.1);
    const width = plant.radius ?? (plant.kind === 'candelabra' ? .17 : .48);
    const radius = width * scale;
    for (let step = 0; step <= length * scale; step++) {
      const cx = x - .86 * step, cy = y - .42 * step;
      for (let j = Math.floor(cy - radius); j <= cy + radius; j++) {
        for (let k = Math.floor(cx - radius); k <= cx + radius; k++) {
          const o = (j * size + k) * 4;
          if (pixels[o] < 30) continue;
          const d = ((k - cx) ** 2 + (j - cy) ** 2) / (radius * radius);
          pixels[o + 3] = Math.max(pixels[o + 3], 170 * Math.exp(-2.2 * d));
        }
      }
    }
  }
  const map = RawTexture.CreateRGBATexture(pixels, size, size, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE;
  return map;
}

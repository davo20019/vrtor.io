// What's pressed into the soil: the crew's boot prints, yours, and the dents of rocks. They are part of the ground
// itself (ground.js draws them): a list of what touches each little square of it, and pictures of a print and a dent lit
// by that place's Sun (assets-src/taurus/prints.py). So nothing lies on the ground to fight with it, and the pictures
// are smoothed at every size, which is what keeps the treads from shimmering.
import { Constants, RawTexture, RawTexture2DArray, Texture } from '@babylonjs/core';

/** Squares across the ground, their size (m), and how many marks each can hold. */
export const CELLS = 256, SIDE = 0.4, SLOTS = 4;
/** A picture is this wide and twice as long (m); a print's are for the Sun at this many turns round it. */
export const TILE = 0.256, TURNS = 32;
/** A bit of wheel track: half its length, and how far apart its treads are (m). */
export const TRACK = 0.19, TREAD = 0.13;
const W = 256, H = 512, ACROSS = 8;
const HALF = (CELLS * SIDE) / 2;

/** The pictures, one above another. */
export async function loadTreads(scene, url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const n = TURNS + 1, data = new Uint8Array(W * H * n);
  for (let k = 0; k < n; k++) {
    g.drawImage(image, (k % ACROSS) * W, Math.floor(k / ACROSS) * H, W, H, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data, o = k * W * H;
    for (let i = 0; i < W * H; i++) data[o + i] = px[i * 4];
  }
  image.close();
  const t = new RawTexture2DArray(data, W, H, n, Constants.TEXTUREFORMAT_R, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 8;
  return t;
}

/** The list covers 102 m; past that it's used again, as a mark also says where it is. */
const wrap = (i) => ((i % CELLS) + CELLS) % CELLS;
/** The squares a mark touches: a box `hu` by `hv` either way of x, z, facing `a`. */
function squares({ x, z, a, hu, hv }) {
  const s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a)), h = SIDE / 2;
  const rx = hu * c + hv * s, rz = hu * s + hv * c, out = [];
  const at = (v) => Math.floor((v + HALF) / SIDE);
  for (let j = at(z - rz); j <= at(z + rz); j++) {
    for (let i = at(x - rx); i <= at(x + rx); i++) {
      const dx = (i + 0.5) * SIDE - HALF - x, dz = (j + 0.5) * SIDE - HALF - z;
      const u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a), reach = h * (s + c);
      if (Math.abs(u) < hu + reach && Math.abs(v) < hv + reach) out.push(wrap(j) * CELLS + wrap(i));
    }
  }
  return out;
}

/** The marks on one place's ground. `site`: its site.json. */
export function createMarks(scene, site) {
  const data = new Float32Array(CELLS * SLOTS * CELLS * 4);
  const lists = new Map();
  const sunAt = Math.atan2(site.sun[0], site.sun[2]);
  let texture = null;
  let yours = [];

  const print = (x, z, a, left) => {
    const turn = (left ? -1 : 1) * (sunAt - a), k = ((Math.round((turn / (2 * Math.PI)) * TURNS) % TURNS) + TURNS) % TURNS;
    return { x, z, a, w: 1 + k + (left ? 64 : 0), hu: 0.115, hv: 0.24 };
  };
  function write(cell) {
    const list = lists.get(cell) ?? [], o = cell * SLOTS * 4;
    for (let k = 0; k < SLOTS; k++) {
      const m = list[k];
      data.set(m ? [m.x, m.z, m.a, m.w] : [0, 0, 0, 0], o + k * 4);
    }
    if (texture) scene.getEngine().updateTextureData(texture.getInternalTexture(), data.subarray(o, o + SLOTS * 4), (cell % CELLS) * SLOTS, Math.floor(cell / CELLS), SLOTS, 1);
  }
  function remove(m) {
    for (const cell of m.cells) {
      const list = lists.get(cell), i = list.indexOf(m);
      if (i >= 0) list.splice(i, 1);
      write(cell);
    }
  }
  /** Adds one over what's there: the oldest go where a square can hold no more. */
  function press(m) {
    m.cells = squares(m);
    for (const cell of m.cells) {
      if (!lists.has(cell)) lists.set(cell, []);
      const list = lists.get(cell);
      while (list.length >= SLOTS) remove(list[0]);
      list.push(m);
    }
    for (const cell of m.cells) write(cell);
    return m;
  }

  // The crew's: the last to be made on top, and none in the orange soil, which they had yet to walk on.
  const { soil } = site;
  const crew = site.prints.map(([x, z, a], i) => print(x, z, a, i % 2 === 0)).filter((m) => !soil || Math.hypot(m.x - soil[0], m.z - soil[1]) > 3);
  for (const m of crew) press(m);
  texture = new RawTexture(data, CELLS * SLOTS, CELLS, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.NEAREST_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);

  return {
    texture,
    print(x, z, a, left) { yours.push(press(print(x, z, a, left))); },
    /** A bit of wheel track, going the way `a`; `gone`: how far that wheel has come (m), so that one bit's tread runs on into the next. */
    track(x, z, a, gone) {
      yours.push(press({ x, z, a, w: 256 + (((gone / TREAD) % 1) + 1) % 1, hu: 0.13, hv: TRACK }));
      // Those long since driven over again are nowhere to be seen.
      if (yours.length > 24000) yours = yours.filter((m) => m.cells.some((c) => lists.get(c)?.includes(m)));
    },
    dent(x, z, s) { yours.push(press({ x, z, a: sunAt, w: -s, hu: 0.1 * s, hv: 0.1 * s })); },
    /** The ground before anyone walked on it (`untrodden`), or with the crew's prints back on it. */
    trodden(on) {
      if (on) { for (const m of crew) press(m); return; }
      for (const m of [...crew, ...yours]) remove(m);
      yours = [];
    },
    /** Smooths out those you made. */
    clear() {
      for (const m of yours) remove(m);
      yours = [];
    },
  };
}

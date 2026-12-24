// Materials. Photographed surfaces (CC0, prepared by assets-src/pomp/prepare_textures.py) where there are files;
// painted schemes that are patterns of their own (zebra socles, painted ashlar) are drawn here.
import { Color3, Constants, DynamicTexture, StandardMaterial, Texture } from '@babylonjs/core';
import { weather } from '@vrtor/nature';
import { M } from './vettii-plan.js';

/** The brothers had just had their house painted: no plaster is off it. [x, z, radius] */
const VETTII = [...M(560, 640), 27];

const BASE = import.meta.env.BASE_URL;

/** Surfaces with photographed textures in public/tex (each with a normal map). How many metres one repeat covers is
 * set by the geometry's UVs (the `tile` given where each surface is built). */
export const PHOTO = Object.fromEntries(['paving', 'sidewalk', 'forum', 'plaster', 'tufa', 'opus', 'tiles', 'marble', 'wood', 'soil', 'stucco_col'].map((k) => [k, { normal: true }]));

export function createMaterials(scene, { notices } = {}) {
  const made = {};
  const matte = (name, o = {}) => {
    const m = new StandardMaterial(name, scene);
    m.specularColor = Color3.Black();
    Object.assign(m, o);
    made[name] = m;
    return m;
  };
  const SAME = { lava: 'paving', kerb: 'paving', roofcap: 'tiles', stucco: 'plaster', portico: 'opus' };
  const photo = (name0) => {
    const name = SAME[name0] ?? name0;
    if (!PHOTO[name]) return null;
    const t = new Texture(`${BASE}tex/${name}_albedo.jpg`, scene);
    const n = PHOTO[name].normal ? new Texture(`${BASE}tex/${name}_normal.jpg`, scene) : null;
    if (n) n.level = 0.6;
    return [t, n];
  };
  const drawn = (name, size, draw, metres = 1) => {
    const t = new DynamicTexture(`tex-${name}`, { width: size, height: size }, scene, true);
    draw(t.getContext(), size);
    t.update(true);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  const surface = (name, fallback, metres = 1, o = {}) => {
    const p = photo(name, metres);
    return matte(name, { diffuseTexture: p ? p[0] : drawn(name, 256, fallback, metres), bumpTexture: p?.[1] ?? undefined, ...o });
  };
  // Lava paving: big polygonal blocks with dark joints.
  const lavaBlocks = (g, s) => {
    g.fillStyle = '#5d5a55'; g.fillRect(0, 0, s, s);
    let seed = 5; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${40 + r() * 60},${40 + r() * 55},${40 + r() * 50},0.25)`; g.fillRect(r() * s, r() * s, 3 + r() * 9, 3 + r() * 9); }
    g.strokeStyle = 'rgba(30,28,26,0.85)'; g.lineWidth = 2.5;
    const pts = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) pts.push([(x + 0.2 + r() * 0.6) * s / 4, (y + 0.2 + r() * 0.6) * s / 4]);
    for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) {
      let a = Infinity, bb = Infinity;
      for (const [px, py] of pts) for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { const d = (px + ox - x) ** 2 + (py + oy - y) ** 2; if (d < a) { bb = a; a = d; } else if (d < bb) bb = d; }
      if (Math.sqrt(bb) - Math.sqrt(a) < 2.2) { g.fillStyle = 'rgba(28,26,24,0.9)'; g.fillRect(x, y, 4, 4); }
    }
  };
  const noise = (base, amt, seed0 = 3) => (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    let seed = seed0; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 1400; k++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${amt * r()})`; g.fillRect(r() * s, r() * s, 2 + r() * 10, 2 + r() * 10); }
  };
  const slabs = (base, joint, w, h) => (g, s) => {
    noise(base, 0.08)(g, s);
    g.strokeStyle = joint; g.lineWidth = 2;
    for (let y = 0, row = 0; y < s; y += s / h, row++) for (let x = (row % 2) * (s / w / 2); x < s + s / w; x += s / w) g.strokeRect(x, y, s / w, s / h);
  };
  const tiles = (g, s) => {
    g.fillStyle = '#8f4a2e'; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += s / 4) {
      const grad = g.createLinearGradient(x, 0, x + s / 4, 0);
      grad.addColorStop(0, '#6e3521'); grad.addColorStop(0.35, '#b2643f'); grad.addColorStop(0.55, '#a35a38'); grad.addColorStop(1, '#5e2c1b');
      g.fillStyle = grad; g.fillRect(x, 0, s / 4, s);
    }
    for (let y = 0; y < s; y += s / 5) { g.fillStyle = 'rgba(40,20,12,0.5)'; g.fillRect(0, y, s, 3); }
  };
  const ashlar = (face, joint) => (g, s) => {
    g.fillStyle = face; g.fillRect(0, 0, s, s);
    g.strokeStyle = joint; g.lineWidth = 3;
    for (let row = 0; row < 4; row++) for (let k = -1; k < 3; k++) g.strokeRect(k * s / 2 + (row % 2) * s / 4, row * s / 4, s / 2, s / 4);
  };

  surface('paving', lavaBlocks, 2.2);
  surface('lava', lavaBlocks, 1.4);
  surface('kerb', noise('#55524c', 0.15), 1.2);
  surface('sidewalk', noise('#a3866c', 0.12), 1.6);
  surface('forum', slabs('#d9d1bf', 'rgba(120,110,95,0.7)', 2, 3), 2.4);
  surface('portico', noise('#a5664b', 0.1), 1.5);
  surface('floor', noise('#9c5a42', 0.1, 9), 1.6);
  surface('plaster', noise('#f2efe8', 0.05, 7), 2);
  surface('stucco', noise('#ece6d8', 0.06, 11), 1.5);
  surface('stucco_col', noise('#f0ebe0', 0.05, 13), 1.2);
  surface('marble', noise('#eeece6', 0.04, 17), 1);
  surface('capital', (g, s) => {
    noise('#ebe6da', 0.05)(g, s);
    g.fillStyle = 'rgba(120,110,90,0.35)';
    for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse((k + 0.5) * s / 8, s * 0.65, s / 22, s * 0.3, 0, 0, Math.PI * 2); g.fill(); }
    for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(k * s / 8, s * 0.3, s / 26, s * 0.22, 0, 0, Math.PI * 2); g.fill(); }
  }, 1.1);
  surface('tufa', noise('#b8ab8c', 0.14, 19), 1);
  surface('opus', slabs('#8d6f57', 'rgba(200,190,170,0.6)', 6, 12), 1.5);
  surface('tiles', tiles, 1.6);
  surface('roofcap', tiles, 1.6);
  surface('wood', noise('#7a5a3e', 0.15, 23), 1);
  surface('door', (g, s) => { noise('#5f4127', 0.18, 29)(g, s); g.fillStyle = 'rgba(25,15,8,0.8)'; for (let x = 0; x < s; x += s / 6) g.fillRect(x, 0, 3, s); g.fillStyle = '#3a3330'; for (let y = s / 6; y < s; y += s / 3) for (let x = s / 12; x < s; x += s / 6) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } }, 1.2);
  surface('earth', noise('#6b5844', 0.2, 31), 1);
  surface('soil', noise('#6f5a40', 0.2, 37), 2);
  surface('terracotta', noise('#b36a45', 0.1, 41), 0.6);
  surface('basket', noise('#b8975f', 0.25, 43), 0.4);
  surface('cloth', noise('#e9e2d2', 0.08, 47), 1);
  surface('chest', (g, s) => { noise('#4e3826', 0.15, 53)(g, s); g.fillStyle = '#2b2622'; for (let y = 0; y < s; y += s / 4) g.fillRect(0, y, s, 6); for (let x = 0; x < s; x += s / 4) g.fillRect(x, 0, 6, s); }, 0.7);
  surface('hedge', noise('#3d5a2c', 0.3, 59), 0.6);
  // Recorded paint schemes on street fronts.
  surface('zebra', (g, s) => { g.fillStyle = '#efeae0'; g.fillRect(0, 0, s, s); g.fillStyle = '#1d1a18'; for (let k = -s; k < 2 * s; k += s / 4) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + s / 8, 0); g.lineTo(k + s / 8 + s / 2, s); g.lineTo(k + s / 2, s); g.fill(); } }, 2.4);
  surface('panels', ashlar('#f0ebe0', '#4c6f96'), 2.4);
  surface('ashlar', ashlar('#efe9dd', 'rgba(150,140,125,0.9)'), 2.4);
  surface('tragic', ashlar('#e9e1d0', 'rgba(110,100,90,0.9)'), 2.4);
  matte('lead', { diffuseColor: Color3.FromHexString('#6d7175') });
  matte('bronze', { diffuseColor: Color3.FromHexString('#5d4a2c'), specularColor: Color3.FromHexString('#3a3020') });
  matte('jar', { diffuseColor: Color3.FromHexString('#2a1d16') });
  matte('shade', { diffuseColor: Color3.White() });
  const water = matte('water', { diffuseColor: Color3.FromHexString('#4e6b6a'), specularColor: Color3.FromHexString('#c8d6d6'), specularPower: 96, alpha: 0.82 });
  water.castShadows = false;
  const stream = matte('stream', { diffuseColor: Color3.FromHexString('#cfe0e4'), emissiveColor: Color3.FromHexString('#4b5a5e'), alpha: 0.7 });
  stream.castShadows = false;
  if (notices) {
    const m = matte('notices', { diffuseTexture: notices, useAlphaFromDiffuseTexture: true });
    m.transparencyMode = Constants.MATERIAL_ALPHATEST; m.alphaCutOff = 0.4;
    m.castShadows = false; m.zOffset = -2;
  }
  // Nothing here is new: sun, rain and carts on every wall, and plaster still off since the earthquake of 62.
  for (const [names, o] of [
    [['plaster', 'tragic', 'ashlar', 'panels', 'zebra'], { stains: 0.34, runs: 0.17, grain: 0.10, fallen: 0.86, under: '#a3937c', whole: VETTII }],
    [['stucco', 'stucco_col', 'capital'], { stains: 0.30, runs: 0.16, grain: 0.08, fallen: 0.98, under: '#a99a84', whole: VETTII }],
    [['marble'], { stains: 0.26, runs: 0.13, grain: 0.05, calm: 0.62, stain: '#c9bda6' }],
    [['tufa', 'opus', 'kerb', 'lava'], { stains: 0.32, runs: 0.18, grain: 0.08, stain: '#a89a86' }],
    [['tiles', 'roofcap'], { stains: 0.6, runs: 0, grain: 0.18, stain: '#8f8a78' }],
    [['forum', 'sidewalk', 'paving'], { stains: 0.38, runs: 0, grain: 0.06, stain: '#b3a48c' }],
    [['wood', 'door'], { stains: 0.4, runs: 0.4, grain: 0.12, stain: '#a29582' }],
  ]) for (const n of names) if (made[n]) weather(made[n], o);
  made.default = made.plaster;
  return made;
}

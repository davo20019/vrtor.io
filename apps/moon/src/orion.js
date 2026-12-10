// Orion and its European service module, built here from published sizes (crew module 5.02 m across; adapter,
// service module 4.1 m across and about 4 m long; four wings of three panels, 19 m tip to tip) and from the
// crew's photographs of their ship: the taped blue-violet back shell with its rows of fasteners, the white adapter,
// the blanketed service module, the brown solar cells. No insignia. The nose points along +Z.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, ShadowGenerator, TransformNode, Vector3, Vector4, VertexData } from '@babylonjs/core';

const TAU = Math.PI * 2;
const seeded = (n) => { let s = n; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

// ---------------------------------------------------------------- shapes

/**
 * A surface turned round Z from [radius, z] points, going up the outside (and in over the top). `uv`: [v at the
 * first point, v at the last]; u goes round once. `smooth`: rounded across the points, else creased at each.
 */
function turned(scene, pts, { uv = [0, 1], tess = 64, smooth = false } = {}) {
  const pos = [], nor = [], uvs = [], idx = [];
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = lens[lens.length - 1];
  const normal = (i) => { const dr = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dz) || 1; return [dz / l, -dr / l]; };
  const row = (i, n) => {
    const v = uv[0] + (uv[1] - uv[0]) * (lens[i] / total);
    for (let k = 0; k <= tess; k++) {
      const a = (k / tess) * TAU, c = Math.cos(a), s = Math.sin(a);
      pos.push(pts[i][0] * c, pts[i][0] * s, pts[i][1]);
      nor.push(n[0] * c, n[0] * s, n[1]);
      uvs.push(k / tess, v);
    }
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const n = normal(i);
    const mix = (j) => { if (!smooth || j < 0 || j >= pts.length - 1) return n; const m = normal(j), l = Math.hypot(n[0] + m[0], n[1] + m[1]) || 1; return [(n[0] + m[0]) / l, (n[1] + m[1]) / l]; };
    const b = pos.length / 3;
    row(i, mix(i - 1));
    row(i + 1, mix(i + 1));
    for (let k = 0; k < tess; k++) idx.push(b + k, b + k + 1, b + tess + 1 + k, b + k + 1, b + tess + 2 + k, b + tess + 1 + k);
  }
  const mesh = new Mesh('turned', scene);
  const d = new VertexData();
  d.positions = pos;
  d.normals = nor;
  d.uvs = uvs;
  d.indices = idx;
  d.applyToMesh(mesh);
  return mesh;
}
const move = (mesh, m) => { mesh.bakeTransformIntoVertices(m); return mesh; };
/** Axes and a place as a matrix: where a shape's x, y, z and origin go. */
const frame = (x, y, z, at) => Matrix.FromValues(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, at.x, at.y, at.z, 1);
const V = (x, y, z) => new Vector3(x, y, z);
/** A box's every face showing one corner of its material's picture (plain). */
const plain = (u, v) => Array.from({ length: 6 }, () => new Vector4(u, v, u + 0.004, v + 0.004));

// ---------------------------------------------------------------- pictures

/** A picture and its relief, drawn together: `draw(g, b, w, h)` colours and heights (128 grey: level). */
function painted(scene, name, w, h, draw, strength = 2) {
  const color = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const g = color.getContext();
  const bc = document.createElement('canvas');
  bc.width = w;
  bc.height = h;
  const b = bc.getContext('2d', { willReadFrequently: true });
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);
  draw(g, b, w, h);
  color.update(true);
  color.anisotropicFilteringLevel = 8;
  const src = b.getImageData(0, 0, w, h).data;
  const bump = new DynamicTexture(`${name}-bump`, { width: w, height: h }, scene, true);
  const n = bump.getContext();
  const out = n.createImageData(w, h);
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = ((at(x + 1, y) - at(x - 1, y)) / 255) * strength, dy = ((at(x, y + 1) - at(x, y - 1)) / 255) * strength;
      const l = 1 / Math.hypot(dx, dy, 1), o = (y * w + x) * 4;
      out.data[o] = (-dx * l * 0.5 + 0.5) * 255;
      out.data[o + 1] = (-dy * l * 0.5 + 0.5) * 255;
      out.data[o + 2] = (l * 0.5 + 0.5) * 255;
      out.data[o + 3] = 255;
    }
  }
  n.putImageData(out, 0, 0);
  bump.update(true);
  bump.anisotropicFilteringLevel = 4;
  return { color, bump };
}
const box = (g, style, x, y, w, h) => { g.fillStyle = style; g.fillRect(x, y, w, h); };
const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, r); };
const oval = (g, style, x, y, rx, ry) => { g.fillStyle = style; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };

// The back shell, unrolled: round the ship across, from the base (bottom) to the nose's rim (top).
const SHELL = { base: 0.42, top: 2.78, slope: Math.tan((32.5 * Math.PI) / 180), r: 2.51 };
// Round from the umbilical's side: two windows that look ahead, for docking, and two to the sides.
const PORTS = { docking: [0.762, 0.872], side: [0.684, 0.95], hatch: 0.565 };
const shellR = (z) => SHELL.r - (z - SHELL.base) * SHELL.slope;
function shellPicture(scene) {
  return painted(scene, 'shell', 2048, 1024, (g, b, W, H) => {
    const rnd = seeded(41);
    box(g, '#557487', 0, 0, W, H);
    // Tiles under silvered tape: narrow strips up the slope, each a shade of its own.
    for (let x = 0; x < W;) {
      const w = 5 + rnd() * 9, tone = rnd();
      for (let y = H; y > 0;) {
        const h = 120 + rnd() * 320, k = tone * 0.7 + rnd() * 0.3;
        box(g, `hsla(${196 + 14 * Math.sin(x / 260) + 8 * rnd()},${18 + 14 * rnd()}%,${40 + 16 * k}%,0.75)`, x, y - h, w + 1, h + 1);
        y -= h;
      }
      x += w;
    }
    // Broad sheens across many strips: teal toward the nose, violet here and there.
    for (let i = 0; i < 44; i++) {
      const x = rnd() * W, y = rnd() * H, r = 70 + rnd() * 220;
      const s = g.createRadialGradient(x, y, 0, x, y, r);
      const hue = y < H * 0.45 ? [182, 188, 198][Math.floor(rnd() * 3)] : [198, 215, 248, 262][Math.floor(rnd() * 4)];
      s.addColorStop(0, `hsla(${hue},36%,${48 + rnd() * 18}%,0.38)`);
      s.addColorStop(1, `hsla(${hue},34%,50%,0)`);
      g.fillStyle = s;
      for (const o of [-W, 0, W]) { g.save(); g.translate(o, 0); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); }
    }
    // The tiles' joints.
    for (let y = 0; y < H; y += 73) { box(g, 'rgba(20,34,48,0.35)', 0, y, W, 2); box(b, '#6a6a6a', 0, y, W, 2); }
    for (let y = 0, k = 0; y < H; y += 73, k++) for (let x = (k % 2) * 13; x < W; x += 26) { box(g, 'rgba(20,34,48,0.22)', x, y, 1, 73); box(b, '#747474', x, y, 1, 73); }
    // Big joints: the forward bay's cover, a ring lower down, and six up the slope.
    for (const v of [0.335, 0.775]) { box(g, 'rgba(8,14,20,0.75)', 0, H * (1 - v), W, 5); box(b, '#404040', 0, H * (1 - v), W, 5); }
    for (let i = 0; i < 6; i++) { const x = (i + 0.5) * (W / 6); box(g, 'rgba(8,14,20,0.55)', x, H * 0.225, 3, H); box(b, '#505050', x, H * 0.225, 3, H); }
    // Fasteners: pale squares in rows round the ship, and in pairs up the slope.
    const pip = (x, y, s = 5) => { box(g, 'rgba(226,236,240,0.92)', x, y, s, s + 3); box(b, '#b0b0b0', x, y, s, s + 3); };
    for (const v of [0.05, 0.10, 0.20, 0.29, 0.385, 0.45, 0.56, 0.66, 0.735, 0.82, 0.93]) for (let x = 6; x < W; x += 26) if (rnd() < 0.72) pip(x, H * (1 - v) + (rnd() < .2 ? 14 : 0));
    for (let i = 0; i < 24; i++) { const x = (i + 0.5) * (W / 24) + 10; for (let y = H * 0.08; y < H * 0.97; y += 36) if (rnd() < 0.55) { pip(x, y); pip(x + 11, y); } }
    // Thruster ports: grey plates with round, dark mouths.
    const port = (u, v, two) => {
      const x = u * W, y = H * (1 - v);
      oval(g, '#73807f', x, y, 34, 62);
      oval(b, '#a0a0a0', x, y, 34, 62);
      for (const d of two ? [-26, 26] : [0]) { oval(g, '#a9aaa4', x, y + d, 17, two ? 27 : 38); oval(g, '#141313', x, y + d, 12, two ? 20 : 29); oval(b, '#303030', x, y + d, 12, two ? 20 : 29); }
    };
    for (const u of [0.665, 0.715, 0.915, 0.965, 0.25, 0.40]) port(u, 0.165, false);
    for (const u of [0.065, 0.46]) port(u, 0.27, true);
    // Windows: side windows, and the two docking windows sunk in a scoop.
    const pane = (u, v, w, h) => {
      const x = u * W, y = H * (1 - v);
      g.fillStyle = '#8d989b'; round(g, x, y, w + 14, h + 24, 20); g.fill();
      g.fillStyle = '#1a2026'; round(g, x, y, w + 6, h + 10, 16); g.fill();
      g.fillStyle = '#050607'; round(g, x, y, w, h, 13); g.fill();
      b.fillStyle = '#b4b4b4'; round(b, x, y, w + 14, h + 24, 20); b.fill();
      b.fillStyle = '#585858'; round(b, x, y, w, h, 13); b.fill();
    };
    for (const u of PORTS.side) pane(u, 0.50, 58, 150);
    for (const u of PORTS.docking) {
      const x = u * W, y = H * 0.5;
      g.fillStyle = '#1d3345'; round(g, x, y - 20, 62, 330, 22); g.fill();
      b.fillStyle = '#383838'; round(b, x, y - 20, 62, 330, 22); b.fill();
      pane(u, 0.46, 38, 130);
    }
    // The side hatch: a rounded groove, a handle.
    const hx = PORTS.hatch * W, hy = H * 0.60;
    for (const [c, style, w] of [[g, 'rgba(200,214,220,0.8)', 5], [b, '#4a4a4a', 8]]) { c.strokeStyle = style; c.lineWidth = w; round(c, hx, hy, 150, 420, 42); c.stroke(); }
    oval(g, '#b9b8ae', hx + 30, hy + 60, 12, 26);
    oval(g, '#16181a', hx + 30, hy + 60, 8, 18);
    for (const u of [0.07, 0.4, 0.73]) { oval(g, '#101317', u * W, H * 0.12, 22, 62); oval(b, '#404040', u * W, H * 0.12, 22, 62); }
    // A little grime and wear.
    for (let i = 0; i < 700; i++) box(g, `rgba(${rnd() < 0.5 ? '235,245,250' : '20,30,42'},${0.03 + 0.05 * rnd()})`, rnd() * W, rnd() * H, 2 + rnd() * 10, 8 + rnd() * 60);
  }, 2.2);
}

// White things, in one picture: the adapter (top quarter), the service module (middle half), blankets (the rest).
const WHITE = { adapter: [0.76, 1], module: [0.26, 0.74], blanket: [0.01, 0.24], plain: [0.5, 0.30] };
function whitePicture(scene) {
  return painted(scene, 'white', 2048, 1024, (g, b, W, H) => {
    const rnd = seeded(17);
    box(g, '#cfcec7', 0, 0, W, H);
    const speckle = (y0, y1, n, k, lo, hi) => { for (let i = 0; i < n; i++) { const a = lo + (hi - lo) * rnd(); box(g, `rgba(${rnd() < 0.5 ? '250,250,246' : '150,146,138'},${a})`, rnd() * W, y0 + rnd() * (y1 - y0), 4 + rnd() * k, 3 + rnd() * k * 0.5); } };
    // Adapter.
    const A = H * 0.25;
    speckle(0, A, 900, 60, 0.02, 0.10);
    for (let i = 0; i < 8; i++) { const x = (i / 8) * W; box(g, 'rgba(70,66,60,0.5)', x, 0, 3, A); box(b, '#505050', x, 0, 3, A); box(g, 'rgba(255,255,255,0.4)', x + 3, 0, 2, A); }
    for (let x = 20; x < W; x += 64) for (const y of [A * 0.16, A * 0.34, A * 0.70, A * 0.86]) if (rnd() < 0.55) for (const d of [0, 8]) { box(g, '#4a4743', x + d, y, 3, 11); box(b, '#505050', x + d, y, 3, 11); }
    for (let x = 8; x < W; x += 16) for (const y of [6, A - 10]) { oval(g, 'rgba(90,86,80,0.8)', x, y, 2, 2); }
    box(g, '#6e4126', 0, 0, W, 5);
    box(g, '#1b1a19', 0, A - 5, W, 8);
    // Service module: radiators' painted panels with fine tubes, seams, rows of screws.
    const y0 = H * 0.26, y1 = H * 0.74;
    speckle(y0, y1, 1100, 90, 0.02, 0.06);
    for (let x = 0; x < W; x += 8) box(b, x % 16 ? '#767676' : '#8a8a8a', x, y0, 4, y1 - y0);
    for (let i = 0; i < 6; i++) { const x = (i / 6) * W + 40; box(g, 'rgba(80,76,70,0.55)', x, y0, 4, y1 - y0); box(b, '#404040', x, y0, 4, y1 - y0); for (let y = y0; y < y1; y += 14) { oval(g, 'rgba(110,105,98,0.9)', x - 8, y, 2, 2); oval(g, 'rgba(110,105,98,0.9)', x + 12, y, 2, 2); } }
    for (const k of [0.05, 0.47, 0.93]) { const y = y0 + (y1 - y0) * k; box(g, 'rgba(90,86,80,0.5)', 0, y, W, 4); box(b, '#484848', 0, y, W, 4); for (let x = 0; x < W; x += 18) oval(g, 'rgba(120,115,108,0.9)', x, y + 9, 2, 2); }
    for (let i = 0; i < 9; i++) { const x = rnd() * W, y = y0 + 40 + rnd() * 340, w = 60 + rnd() * 90, h = 40 + rnd() * 60; box(g, 'rgba(255,255,255,0.35)', x, y, w, h); g.strokeStyle = 'rgba(95,90,84,0.6)'; g.strokeRect(x, y, w, h); box(b, '#a0a0a0', x, y, w, h); }
    // Blankets: quilted, crumpled foil-faced cloth.
    const q0 = H * 0.75;
    box(g, '#c9c7c1', 0, q0, W, H - q0);
    for (let i = 0; i < 1500; i++) {
      const x = rnd() * W, y = q0 + rnd() * (H - q0), s = 10 + rnd() * 34, light = rnd() < 0.5;
      const poly = (c, style) => { c.fillStyle = style; c.beginPath(); c.moveTo(x, y); c.lineTo(x + s, y + s * (rnd() - 0.3)); c.lineTo(x + s * rnd(), y + s * 0.8); c.fill(); };
      poly(g, light ? 'rgba(250,250,248,0.35)' : 'rgba(120,118,112,0.28)');
      poly(b, light ? 'rgba(200,200,200,0.5)' : 'rgba(60,60,60,0.5)');
    }
    for (let x = 0; x < W; x += 40) for (let y = q0 + 12; y < H; y += 40) { oval(g, 'rgba(70,68,64,0.8)', x + ((y / 40) % 2) * 20, y, 3, 3); oval(b, '#303030', x, y, 5, 5); }
  }, 2);
}

// One panel of a wing, 2.2 m along (across the picture) by 2.0 m; and the small metal things in a corner strip.
function cellPicture(scene) {
  return painted(scene, 'cells', 1024, 1024, (g, b, W, H) => {
    const rnd = seeded(5);
    box(g, '#241b17', 0, 0, W, H);
    const w = W / 18, h = H / 24;
    for (let i = 0; i < 18; i++) for (let j = 0; j < 24; j++) {
      const k = rnd();
      box(g, `hsl(${18 + 16 * k},${16 + 8 * k}%,${4.5 + 2.2 * k}%)`, i * w + 1.5, j * h + 1.5, w - 3, h - 3);
      box(g, 'rgba(150,120,95,0.28)', i * w + w / 2, j * h + 1.5, 1, h - 3);
      if (j % 2) box(g, '#b9aa98', i * w - 2, j * h - 2, 4, 4);
    }
    for (const k of [0.33, 0.66]) { box(g, '#9c6a49', k * W - 5, 0, 10, H); box(b, '#b0b0b0', k * W - 5, 0, 10, H); for (let y = 8; y < H; y += 22) box(g, '#3a2a20', k * W - 2, y, 4, 8); }
    for (let i = 0; i < 26; i++) { const x = 40 + rnd() * (W - 80), y = 40 + rnd() * (H - 80); g.fillStyle = '#b98a66'; g.fillRect(x, y, 4, 18); g.fillRect(x + 10, y, 4, 18); g.fillRect(x, y + 7, 14, 4); }
    for (const [x, y] of [[0.16, 0.5], [0.5, 0.22], [0.5, 0.78], [0.83, 0.5]]) { box(g, '#8a8178', x * W - 14, y * H - 14, 28, 28); box(g, '#2a2522', x * W - 8, y * H - 8, 16, 16); }
    g.strokeStyle = '#b4afa6';
    g.lineWidth = 12;
    g.strokeRect(0, 0, W, H);
  }, 1.5);
}

// ---------------------------------------------------------------- the ship

export function createOrion(scene, sunLight) {
  const root = new TransformNode('orion', scene);
  const mat = (name, { color = '#ffffff', rough = 0.6, metal = 0, map = null, bump = 1, emissive = null, two = false, specular = 1 }) => {
    const m = new PBRMaterial(`orion-${name}`, scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.roughness = rough;
    m.metallic = metal;
    m.specularIntensity = specular;
    m.environmentIntensity = 0;
    m.backFaceCulling = false;
    m.twoSidedLighting = two;
    m.maxSimultaneousLights = 2;
    if (map) {
      m.albedoTexture = map.color;
      m.bumpTexture = map.bump;
      m.bumpTexture.level = bump;
    }
    if (emissive) m.emissiveColor = emissive;
    return m;
  };
  const shell = mat('shell', { map: shellPicture(scene), rough: 0.36, metal: 0.35 });
  const white = mat('white', { map: whitePicture(scene), rough: 0.7, specular: 0.5 });
  const cells = mat('cells', { map: cellPicture(scene), rough: 0.38, specular: 0.8 });
  const metal = mat('metal', { color: '#8a7f74', rough: 0.45, metal: 0.5, two: true });
  const dark = mat('dark', { color: '#191715', rough: 0.7 });
  const rust = mat('seal', { color: '#4d3222', rough: 0.8 });
  const glass = mat('glass', { color: '#050607', rough: 0.08, emissive: Color3.Black() });
  const bins = new Map([shell, white, metal, dark, rust, glass].map((m) => [m, []]));
  const add = (m, mesh) => { bins.get(m).push(mesh); return mesh; };
  const rnd = seeded(23);

  // ---- crew module
  add(shell, turned(scene, [[shellR(SHELL.base), SHELL.base], [shellR(1.2), 1.2], [shellR(2.0), 2.0], [shellR(2.55), 2.55], [shellR(2.68) - 0.02, 2.68], [shellR(2.74) - 0.09, 2.755], [0.84, 2.79]], { tess: 96, smooth: true }));
  add(white, turned(scene, [[0.84, 2.79], [0.80, 2.755], [0.64, 2.755]], { tess: 48, uv: [0.3, 0.32] }));
  add(metal, turned(scene, [[0.66, 2.74], [0.66, 2.83], [0.62, 2.86], [0.54, 2.86], [0.52, 2.78], [0, 2.78]], { tess: 40 }));
  add(rust, turned(scene, [[2.45, 0.28], [2.55, 0.30], [2.55, 0.38], [2.51, 0.42]], { tess: 96 }));
  // Cabin light behind the windows, over the painted panes.
  const pane = (u, v, w, h) => {
    const a = u * TAU, z = SHELL.base + v * 2.53;
    const c = Math.cos(a), s = Math.sin(a), k = Math.cos((32.5 * Math.PI) / 180), q = Math.sin((32.5 * Math.PI) / 180);
    const out = V(c * k, s * k, q), up = V(-c * q, -s * q, k), side = V(-s, c, 0);
    const r = shellR(z) + 0.012;
    add(glass, move(MeshBuilder.CreateBox('pane', { width: w, height: h, depth: 0.015 }, scene), frame(side, up, out, V(c * r, s * r, z))));
  };
  for (const u of PORTS.side) pane(u, 0.50, 0.27, 0.40);
  for (const u of PORTS.docking) pane(u, 0.46, 0.18, 0.34);

  // ---- adapter: the white ring the crew module rides on
  add(dark, turned(scene, [[2.30, 0.18], [2.45, 0.28]], { tess: 64 }));
  add(white, turned(scene, [[2.62, -1.10], [2.63, -0.9], [2.62, 0.12], [2.58, 0.25], [2.30, 0.18]], { tess: 96, uv: [WHITE.adapter[0], WHITE.adapter[1]] }));
  add(dark, turned(scene, [[2.2, -1.14], [2.62, -1.10]], { tess: 72 }));
  add(white, turned(scene, [[2.10, -1.46], [2.30, -1.34], [2.36, -1.22], [2.30, -1.12]], { tess: 72, uv: [WHITE.blanket[0], WHITE.blanket[1]], smooth: true }));
  // The umbilical's housing, bridging to the crew module.
  {
    const a = -1.15, c = Math.cos(a), s = Math.sin(a);
    const at = (r, z) => V(c * r, s * r, z);
    const side = V(-s, c, 0), outward = V(c, s, 0), along = V(0, 0, 1);
    add(white, move(MeshBuilder.CreateBox('umb', { width: 0.95, height: 1.35, depth: 0.42, faceUV: Array.from({ length: 6 }, () => new Vector4(0.02, 0.27, 0.16, 0.5)) }, scene), frame(side, along, outward, at(2.76, -0.2))));
    add(white, move(MeshBuilder.CreateBox('umb2', { width: 0.8, height: 0.62, depth: 0.34, faceUV: Array.from({ length: 6 }, () => new Vector4(0.2, 0.27, 0.32, 0.36)) }, scene), frame(side, V(-c * 0.35, -s * 0.35, 0.94).normalize(), V(c * 0.94, s * 0.94, 0.35).normalize(), at(2.55, 0.68))));
    add(rust, move(MeshBuilder.CreateBox('umbEdge', { width: 0.99, height: 0.04, depth: 0.46 }, scene), frame(side, along, outward, at(2.76, 0.49))));
    for (const d of [-0.36, 0.36]) add(metal, move(MeshBuilder.CreateBox('umbRail', { width: 0.04, height: 1.3, depth: 0.05 }, scene), frame(side, along, outward, at(2.99, -0.2).add(side.scale(d)))));
  }

  // ---- service module
  add(white, turned(scene, [[2.06, -4.62], [2.06, -1.46]], { tess: 72, uv: [WHITE.module[0], WHITE.module[1]] }));
  add(white, turned(scene, [[2.06, -4.82], [2.2, -4.80], [2.22, -4.64], [2.06, -4.60]], { tess: 72, uv: [0.3, 0.34] }));
  add(white, turned(scene, [[0, -5.02], [1.2, -5.02], [1.75, -4.98], [2.06, -4.82]], { tess: 64, uv: [WHITE.blanket[0], WHITE.blanket[1]], smooth: true }));
  const radial = (a) => [V(Math.cos(a), Math.sin(a), 0), V(-Math.sin(a), Math.cos(a), 0)];
  // Brackets and handholds standing off it, boxes of gear.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.15, z = i % 2 ? -2.1 : -3.35;
    const [o, t] = radial(a);
    add(white, move(MeshBuilder.CreateBox('foot', { width: 0.2, height: 0.22, depth: 0.16, faceUV: plain(0.5, 0.34) }, scene), frame(t, V(0, 0, 1), o, o.scale(2.12).add(V(0, 0, z)))));
    add(metal, move(MeshBuilder.CreateCylinder('post', { diameter: 0.05, height: 0.28, tessellation: 8 }, scene), frame(t, o, V(0, 0, 1), o.scale(2.3).add(V(0, 0, z)))));
    add(metal, move(MeshBuilder.CreateBox('claw', { width: 0.14, height: 0.06, depth: 0.1 }, scene), frame(t, V(0, 0, 1), o, o.scale(2.44).add(V(0, 0, z)))));
  }
  for (let i = 0; i < 8; i++) {
    const [o, t] = radial(rnd() * TAU);
    add(white, move(MeshBuilder.CreateBox('gear', { width: 0.25 + rnd() * 0.4, height: 0.2 + rnd() * 0.3, depth: 0.14, faceUV: plain(0.1, 0.1) }, scene), frame(t, V(0, 0, 1), o, o.scale(2.12).add(V(0, 0, -1.75 - rnd() * 0.5)))));
  }
  // Engines: the big one, eight helpers, six pods of small thrusters.
  const bell = (pts) => turned(scene, pts, { tess: 36, smooth: true });
  add(white, turned(scene, [[0.30, -4.95], [0.42, -5.02]].reverse().map(([r, z]) => [r, z]), { tess: 32, uv: [0.3, 0.31] }));
  add(metal, bell([[0.88, -6.75], [0.80, -6.4], [0.66, -5.95], [0.46, -5.45], [0.27, -5.12], [0.24, -4.95]]));
  add(white, turned(scene, [[0.885, -6.77], [0.915, -6.75], [0.915, -6.68], [0.86, -6.66]], { tess: 36, uv: [0.3, 0.31] }));
  const cone = (from, dir, len, r0, r1, m = metal) => {
    const side = Math.abs(dir.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1);
    const x = Vector3.Cross(side, dir).normalize(), y = Vector3.Cross(dir, x);
    add(m, move(turned(scene, [[r0, 0], [r0 + (r1 - r0) * 0.62, len * 0.45], [r1, len]], { tess: 16, smooth: true }), frame(x, y, dir, from)));
  };
  for (let i = 0; i < 8; i++) {
    const a = Math.floor(i / 2) * (TAU / 4) + (i % 2 ? 0.2 : -0.2) + TAU / 8;
    const [o] = radial(a);
    add(white, move(MeshBuilder.CreateCylinder('auxBase', { diameter: 0.34, height: 0.2, tessellation: 14, faceUV: plain(0.5, 0.34).slice(0, 3) }, scene), frame(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0), o.scale(1.5).add(V(0, 0, -5.05)))));
    cone(o.scale(1.5).add(V(0, 0, -5.12)), V(0, 0, -1), 0.62, 0.07, 0.25);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26;
    const [o, t] = radial(a);
    add(white, move(MeshBuilder.CreateBox('pod', { width: 0.62, height: 0.42, depth: 0.34, faceUV: plain(0.5, 0.34) }, scene), frame(t, V(0, 0, 1), o, o.scale(2.2).add(V(0, 0, -4.15)))));
    for (const s of [-1, 1]) {
      cone(o.scale(2.32).add(t.scale(0.2 * s)).add(V(0, 0, -3.95)), o.add(V(0, 0, 0.8)).normalize(), 0.26, 0.03, 0.1);
      cone(o.scale(2.32).add(t.scale(0.3 * s)).add(V(0, 0, -4.22)), o.scale(0.7).add(t.scale(s)).normalize(), 0.24, 0.03, 0.1);
    }
  }
  const meshes = [];
  for (const [m, list] of bins) {
    const mesh = Mesh.MergeMeshes(list, true, true);
    mesh.name = m.name;
    mesh.material = m;
    meshes.push(mesh);
    mesh.parent = root;
  }

  // ---- four wings in an X, each turning about its own arm to face the Sun
  const wings = [];
  for (let i = 0; i < 4; i++) {
    const a = TAU / 8 + (i * TAU) / 4;
    const [o, t] = radial(a);
    const arm = new TransformNode('wing', scene);
    arm.parent = root;
    // Along the wing is the arm's x; the panel's face is its z.
    arm.rotationQuaternion = null;
    const hold = new TransformNode('wing-hold', scene);
    hold.parent = arm;
    const at = o.scale(2.2).add(V(0, 0, -4.4));
    arm.position.copyFrom(at);
    arm.rotation.z = a;
    const parts = { cells: [], metal: [], white: [] };
    const CELL = new Vector4(0, 0, 1, 1), EDGE = new Vector4(0.001, 0.001, 0.004, 0.004);
    for (let k = 0; k < 3; k++) {
      const p = MeshBuilder.CreateBox('panel', { width: 2.2, height: 2.0, depth: 0.035, faceUV: [CELL, CELL, EDGE, EDGE, EDGE, EDGE] }, scene);
      p.position.x = 0.72 + 1.1 + k * 2.28;
      parts.cells.push(p);
      if (k) for (const y of [-0.7, 0, 0.7]) { const hinge = MeshBuilder.CreateBox('hinge', { width: 0.14, height: 0.12, depth: 0.08 }, scene); hinge.position.set(0.72 + k * 2.28 - 0.04, y, 0); parts.metal.push(hinge); }
    }
    const strut = (from, to, r = 0.045) => MeshBuilder.CreateTube('strut', { path: [from, to], radius: r, tessellation: 8, cap: 3 }, scene);
    for (const s of [-1, 1]) parts.white.push(strut(V(-0.05, 0.12 * s, 0), V(0.72, 0.85 * s, 0)));
    parts.white.push(strut(V(0.66, -0.9, 0), V(0.66, 0.9, 0), 0.035));
    const tip = MeshBuilder.CreateBox('tip', { width: 0.14, height: 0.12, depth: 0.12 }, scene);
    tip.position.x = 0.72 + 3 * 2.28 - 0.02;
    parts.metal.push(tip);
    for (const [key, m] of [['cells', cells], ['metal', metal], ['white', white]]) {
      const merged = Mesh.MergeMeshes(parts[key], true, true);
      merged.material = m;
      merged.name = `wing-${key}`;
      merged.parent = hold;
      if (key === 'white') merged.setVerticesData('uv', new Float32Array(merged.getTotalVertices() * 2).fill(0.5));
      meshes.push(merged);
    }
    wings.push({ hold, o, t });
  }
  for (const m of meshes) {
    m.isPickable = false;
    m.receiveShadows = true;
  }

  // ---- its own shadows, redrawn when the Sun has moved
  const shadows = new ShadowGenerator(1024, sunLight);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.002;
  shadows.normalBias = 0.02;
  shadows.getShadowMap().refreshRate = 0;
  for (const m of meshes) shadows.addShadowCaster(m, false);

  const last = V(0, 0, 0), sun = V(0, 0, 0), inv = new Matrix();
  return {
    root, glass,
    /** The Sun's direction (from the ship): wings turn to it, shadows follow. */
    face(dir) {
      if (Vector3.DistanceSquared(last, dir) < 1e-5) return;
      last.copyFrom(dir);
      root.computeWorldMatrix(true).invertToRef(inv);
      Vector3.TransformNormalToRef(dir, inv, sun);
      for (const w of wings) {
        // The panel faces +z or -z at rest: turn about the arm so that a face looks at the Sun.
        const y = Vector3.Dot(sun, w.t), z = sun.z;
        let angle = Math.atan2(-y, z);
        if (angle > Math.PI / 2) angle -= Math.PI;
        if (angle < -Math.PI / 2) angle += Math.PI;
        w.hold.rotation.x = Math.max(-1.1, Math.min(1.1, angle));
      }
      sunLight.position.copyFrom(root.position).addInPlace(dir.scale(30));
      shadows.getShadowMap().resetRefreshCounter();
    },
  };
}

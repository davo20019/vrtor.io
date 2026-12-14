// Materials: photographed stone, plaster, ground and wood (Poly Haven, CC0, graded by
// assets-src/jerusalem/prepare_textures.py), and a few plain ones (gold, bronze, the dark of a doorway).
import { Color3, DynamicTexture, FresnelParameters, StandardMaterial, Texture } from '@babylonjs/core';
import { widen } from './widen.js';

const BASE = import.meta.env.BASE_URL;

export function createMaterials(scene) {
  const made = {};
  const mat = (name, o = {}) => {
    const m = new StandardMaterial(name, scene);
    m.specularColor = Color3.Black();
    Object.assign(m, o);
    made[name] = m;
    return m;
  };
  const tex = (name, { u = 1, v = 1, normal = 0.6 } = {}) => {
    const t = new Texture(`${BASE}tex/${name}_albedo.jpg`, scene);
    t.uScale = u; t.vScale = v; t.anisotropicFilteringLevel = 8;
    const n = normal ? new Texture(`${BASE}tex/${name}_normal.jpg`, scene) : null;
    if (n) { n.uScale = u; n.vScale = v; n.level = normal; }
    return { diffuseTexture: t, ...(n ? { bumpTexture: n } : {}) };
  };
  // Herodian ashlar: one repeat is 12.84 m along and 6.42 m up; Builder UVs are metres / 12.84, so v is doubled.
  // Jerusalem limestone (meleke and mizzi) weathers warm: golden-cream in the sun (photographs of the Western Wall).
  mat('ashlar', { ...tex('ashlar', { v: 2, normal: 0.8 }), diffuseColor: new Color3(1.1, 1.02, 0.86) });
  // The Sanctuary: "of white stone" (War 5.223), finer and whiter than the enclosure's.
  mat('temple', { ...tex('ashlar', { v: 2, normal: 0.5 }), diffuseColor: new Color3(1.18, 1.14, 1.04) });
  mat('paving', { ...tex('paving', { normal: 0.6 }), diffuseColor: new Color3(1.0, 0.95, 0.84) });
  mat('rubble', tex('rubble', { normal: 0.8 }));
  mat('plaster', tex('plaster', { normal: 0.4 }));
  mat('rock', tex('rock', { normal: 0.8 }));
  mat('soil', tex('soil', { normal: 0.6 }));
  mat('wood', tex('wood', { normal: 0.5 }));
  // Flat roofs: beams under packed earth and lime, rolled hard (Hirschfeld 1995).
  mat('roof', { ...tex('soil', { normal: 0.4 }), diffuseColor: new Color3(0.92, 0.9, 0.86) });
  mat('marble', { ...tex('plaster', { normal: 0.3 }), diffuseColor: new Color3(1.12, 1.1, 1.06), specularColor: new Color3(0.08, 0.08, 0.07), specularPower: 24 });
  mat('lattice', { ...tex('plaster', { normal: 0.3 }), diffuseColor: new Color3(1.05, 1.03, 0.98) });
  mat('altar', { ...tex('rock', { normal: 0.6 }), diffuseColor: new Color3(1.15, 1.14, 1.12) });   // whitewashed (Middot 3:4)
  // Gold plate over the stone: the stone's grain shows through, a warm metallic highlight on it.
  // Gold plate: dull in shade, a hot glint where the sun or moon catches it, never lit from within.
  mat('gold', { ...tex('plaster', { normal: 0.15 }), diffuseColor: Color3.FromHexString('#8e6c2c'), specularColor: Color3.FromHexString('#ffd890'), specularPower: 90 });
  // The Sanctuary's porch inside: the same white stone where little daylight reaches (est. a third).
  mat('shade', { ...tex('ashlar', { v: 2, normal: 0.3 }), diffuseColor: new Color3(0.36, 0.34, 0.31) });
  mat('bronze', { diffuseColor: Color3.FromHexString('#7a5530'), specularColor: Color3.FromHexString('#d0a070'), specularPower: 32 });
  mat('dark', { diffuseColor: Color3.Black(), emissiveColor: Color3.FromHexString('#050403') });
  mat('ember', { diffuseColor: Color3.Black(), emissiveColor: Color3.FromHexString('#c8501a'), disableLighting: true });
  // Still pool water over a silty floor: green-brown (photographs of the excavated pool after rain).
  mat('water', { diffuseColor: Color3.FromHexString('#2c3324'), emissiveColor: Color3.FromHexString('#141a16'), specularColor: Color3.FromHexString('#d8dccc'), specularPower: 160, alpha: 0.88 });
  mat('fresco', { diffuseColor: Color3.FromHexString('#a4462e') });
  // Cedar ceilings "curiously carved" (Ant. 15.416): coffers drawn here, four to a 6 m repeat, a rosette in each.
  {
    const t = new DynamicTexture('coffer', { width: 512, height: 512 }, scene, true), g = t.getContext(), q = 128;
    g.fillStyle = '#6a4326'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * q, y = j * q;
      g.fillStyle = '#4a2c18'; g.fillRect(x + 14, y + 14, q - 28, q - 28);           // the sunk panel's shadowed sides
      g.fillStyle = '#5c3a20'; g.fillRect(x + 24, y + 24, q - 48, q - 48);
      g.fillStyle = '#8a6036'; g.fillRect(x + 12, y + 10, q - 24, 4); g.fillRect(x + 10, y + 12, 4, q - 24);   // lit edges
      g.fillStyle = '#9a7040';
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.ellipse(x + q / 2 + Math.cos(a) * 12, y + q / 2 + Math.sin(a) * 12, 9, 4, a, 0, 6.3); g.fill(); }
      g.fillStyle = '#b08848'; g.beginPath(); g.arc(x + q / 2, y + q / 2, 6, 0, 6.3); g.fill();
    }
    t.update(true); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;   // a DynamicTexture clamps by default
    mat('coffer', { diffuseTexture: t });
  }
  // Opus sectile: floors of cut coloured stone, as the Temple Mount Sifting Project's tiles show (Snyder and Dvira's
  // reconstruction of the Herodian patterns: a square set on the diagonal in a square, in cream limestone, black
  // bituminous stone, red-brown and grey-green), worn and polished; one pattern 0.9 m across (est.).
  {
    const t = new DynamicTexture('sectile', { width: 512, height: 512 }, scene, true), g = t.getContext(), q = 256;
    let seed = 5; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * q, y = j * q, red = (i + j) % 2 === 0;
      g.fillStyle = '#d6cbb4'; g.fillRect(x, y, q, q);
      g.fillStyle = red ? '#7e5a4a' : '#6c7062';
      g.beginPath(); g.moveTo(x + q / 2, y + 10); g.lineTo(x + q - 10, y + q / 2); g.lineTo(x + q / 2, y + q - 10); g.lineTo(x + 10, y + q / 2); g.closePath(); g.fill();
      g.fillStyle = '#e2d8c2'; g.fillRect(x + q * 0.32, y + q * 0.32, q * 0.36, q * 0.36);
      g.fillStyle = '#3a3630'; g.beginPath(); g.arc(x + q / 2, y + q / 2, q * 0.08, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(70,60,48,0.55)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, q - 3, q - 3);
    }
    // Wear and the stone's own mottling.
    for (let k = 0; k < 2500; k++) { const v = 150 + r() * 80; g.fillStyle = `rgba(${v},${v - 8},${v - 20},0.08)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 8, 2 + r() * 8); }
    t.update(true); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    mat('sectile', { diffuseTexture: t, diffuseColor: new Color3(0.9, 0.88, 0.84), specularColor: new Color3(0.1, 0.1, 0.09), specularPower: 64 });
    made.sectile.zOffset = -1; made.sectile.zOffsetUnits = -2;
  }
  // The sky caught in the water toward the far side, as still water shows it at a low angle.
  made.water.emissiveFresnelParameters = new FresnelParameters({ leftColor: new Color3(0.5, 0.56, 0.58), rightColor: new Color3(0.04, 0.05, 0.04), power: 4, bias: 0.04 });
  // Hewn limestone with the marks of the quarrymen's picks and claw chisels (photographs of the Herodian quarry faces
  // under the Holy Sepulchre and of the rock-cut tombs in the Kidron and at Akeldama): one rock, no joints. Patches of
  // short gouges in rows, each patch at its own angle where the cutter changed his stance, overlapping without edges;
  // the stone's mottling under them. Drawn wrapping, so it tiles without seams.
  const hewn = (name, N, seed) => {
    const t = new DynamicTexture(name, { width: N, height: N }, scene, true), g = t.getContext();
    let sd = seed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const wrap = (f) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
    g.fillStyle = '#c8bca3'; g.fillRect(0, 0, N, N);
    for (let k = 0; k < N * 3.5; k++) {
      const v = 150 + r() * 70, x = r() * N, y = r() * N, rad = (3 + r() * 16) * N / 512, a = 0.08 + r() * 0.06;
      wrap(() => { g.fillStyle = `rgba(${v + 20},${v + 10},${v - 10},${a})`; g.beginPath(); g.arc(x, y, rad, 0, 6.3); g.fill(); });
    }
    const S = N / 512;
    for (let p = 0; p < 34; p++) {
      const cx = r() * N, cy = r() * N, R0 = (60 + r() * 70) * S, ang = (r() - 0.5) * 2.4, ca = Math.cos(ang), sa = Math.sin(ang);
      const pts = Array.from({ length: 9 }, (_, i) => { const q = (i / 9) * 6.283, rr = R0 * (0.65 + r() * 0.5); return [cx + Math.cos(q) * rr, cy + Math.sin(q) * rr]; });
      const strokes = [];
      for (let row = -R0 * 1.3; row < R0 * 1.3; row += (5 + r() * 3) * S) for (let q = -R0 * 1.3; q < R0 * 1.3; q += (5 + r() * 5) * S) {
        const L = (3 + r() * 5) * S; if (r() < 0.25) continue;
        strokes.push([cx + ca * q - sa * row, cy + sa * q + ca * row, L, r() < 0.6]);
      }
      wrap(() => {
        g.save(); g.beginPath(); g.moveTo(...pts[0]); for (const q of pts) g.lineTo(...q); g.closePath(); g.clip();
        g.lineCap = 'round';
        for (const [x, y, L, dark] of strokes) {
          g.strokeStyle = dark ? 'rgba(92,78,60,0.13)' : 'rgba(246,236,216,0.11)'; g.lineWidth = (2 + r() * 1.6) * S;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + ca * L, y + sa * L); g.stroke();
        }
        g.restore();
      });
    }
    t.update(true); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
    return t;
  };
  {
    const t = hewn('quarry', 512, 11);
    mat('quarry', { diffuseTexture: t, bumpTexture: made.rock.bumpTexture ?? null, specularColor: Color3.Black() });
    // The chamber's inside: finer, a 1.5 m repeat on the chamber's metre UVs, the rock's grain in the normal map; lit
    // only by what comes in at the door (world.js leaves it out of the sky light).
    const ti = hewn('hewn', 1024, 29); ti.uScale = ti.vScale = 1 / 1.5;
    const bn = new Texture(`${BASE}tex/rock_normal.jpg`, scene); bn.uScale = bn.vScale = 1 / 1.2; bn.level = 0.7;
    // Outside it, what the tomb's cutters dressed (the forecourt, the door's surround, the stone) in the same hewn
    // texture in daylight, and the old quarry face weathered grey (scarp.py's vertex colours over the rock scan).
    mat('dressed', { diffuseTexture: ti, bumpTexture: bn, specularColor: Color3.Black(), diffuseColor: new Color3(1.04, 1.0, 0.94) });
    const rt = new Texture(`${BASE}tex/rock_albedo.jpg`, scene), rn = new Texture(`${BASE}tex/rock_normal.jpg`, scene);
    for (const t of [rt, rn]) { t.uScale = t.vScale = 1 / 2.2; t.anisotropicFilteringLevel = 8; }
    rn.level = 0.9;
    mat('scarp', { diffuseTexture: rt, bumpTexture: rn, specularColor: Color3.Black(), diffuseColor: new Color3(1.12, 1.1, 1.06) });
    mat('tombIn', { diffuseTexture: ti, bumpTexture: bn, specularColor: Color3.Black(), emissiveColor: new Color3(0.012, 0.011, 0.01) });
  }
  // Gold sheathing: sheets hammered out by hand (est. 1.5 by 1 m, the size a goldsmith beats), nailed edge to edge over
  // the stone. One repeat is 3 x 3 m (tile 3). Hammer dents in the normal map catch the light as a soft glint, the seams
  // a faint darker line; no colour of its own beyond gold's (diffuse low, highlight warm and bright).
  {
    const N = 512, hgt = new Float32Array(N * N), col = new Float32Array(N * N);
    let sd = 23; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 4200; k++) {                                   // dents, 3 to 8 cm
      const cx = r() * N, cy = r() * N, rad = 5 + r() * 9, d = 0.25 + r() * 0.35;
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const q = ((x - cx) ** 2 + (y - cy) ** 2) / rad / rad; if (q >= 1) continue;
        const i = ((y + N) % N) * N + ((x + N) % N); hgt[i] -= d * (1 - q) * (1 - q);
      }
    }
    for (let k = 0; k < 60; k++) {                                      // broad patina, sheet to sheet
      const cx = r() * N, cy = r() * N, rad = 40 + r() * 90, d = (r() - 0.5) * 0.3;
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
        const q = ((x - cx) ** 2 + (y - cy) ** 2) / rad / rad; if (q >= 1) continue;
        col[((y + N) % N) * N + ((x + N) % N)] += d * (1 - q);
      }
    }
    const sx = N / 2, sy = N / 3;                                       // 1.5 m by 1 m sheets, every other row offset
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const row = Math.floor(y / sy), xx = (x + (row % 2) * sx / 2) % sx, yy = y % sy;
      const e = Math.min(xx, sx - xx, yy, sy - yy);
      if (e < 3) { hgt[y * N + x] += (3 - e) * 0.5; col[y * N + x] -= (3 - e) * 0.07; }
    }
    const tc = new DynamicTexture('goldC', { width: N, height: N }, scene, true), tn = new DynamicTexture('goldN', { width: N, height: N }, scene, true);
    const ic = tc.getContext().createImageData(N, N), inn = tn.getContext().createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, h = (dx, dy) => hgt[((y + dy + N) % N) * N + ((x + dx + N) % N)];
      let nx = (h(-1, 0) - h(1, 0)) * 1.2, ny = (h(0, 1) - h(0, -1)) * 1.2; const L = Math.hypot(nx, ny, 1);
      inn.data.set([(nx / L * 0.5 + 0.5) * 255, (ny / L * 0.5 + 0.5) * 255, (1 / L * 0.5 + 0.5) * 255, 255], i * 4);
      const v = 1 + col[i] + hgt[i] * 0.02;
      ic.data.set([214 * v, 168 * v, 82 * v, 255].map(c => Math.max(0, Math.min(255, c))), i * 4);
    }
    tc.getContext().putImageData(ic, 0, 0); tn.getContext().putImageData(inn, 0, 0); tc.update(true); tn.update(true);
    for (const t of [tc, tn]) { t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; t.uScale = t.vScale = 2 / 3; }
    tn.level = 0.35;
    Object.assign(made.gold, { diffuseTexture: tc, bumpTexture: tn, diffuseColor: new Color3(0.5, 0.45, 0.38), specularColor: new Color3(1.0, 0.82, 0.48), specularPower: 48 });
  }
  made.default = made.ashlar;
  // Doorways and windows are dark panels a few centimetres proud of their walls: pulled forward in depth so they
  // never shimmer through them far away.
  for (const k of ['dark', 'ember']) { made[k].zOffset = -2; made[k].zOffsetUnits = -4; }
  // Floors, ceilings and walls far off: their textures read widened (widen.js) so tile edges and joints don't crawl.
  for (const m of new Set(Object.values(made))) if (m.diffuseTexture) widen(m);
  return made;
}

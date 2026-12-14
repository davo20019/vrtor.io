// Materials: photographed stone, plaster, ground and wood (Poly Haven, CC0, graded by
// assets-src/jerusalem/prepare_textures.py), and a few plain ones (gold, bronze, the dark of a doorway).
import { Color3, DynamicTexture, FresnelParameters, StandardMaterial, Texture } from '@babylonjs/core';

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
  mat('gold', { ...tex('plaster', { normal: 0.25 }), diffuseColor: Color3.FromHexString('#b48a3c'), specularColor: Color3.FromHexString('#ffe0a0'), specularPower: 40, emissiveColor: Color3.FromHexString('#2a1d06') });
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
  // Hewn limestone with the marks of the quarrymen's picks and claw chisels in parallel diagonal strokes, block by block
  // (photographs of the Herodian quarry faces under the Holy Sepulchre and at the Garden Tomb's quarry, Jerusalem).
  {
    const t = new DynamicTexture('quarry', { width: 512, height: 512 }, scene, true), g = t.getContext();
    let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#c6baa0'; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 1800; k++) { const v = 150 + r() * 70; g.fillStyle = `rgba(${v + 20},${v + 10},${v - 10},0.12)`; g.beginPath(); g.arc(r() * 512, r() * 512, 3 + r() * 16, 0, 6.3); g.fill(); }
    // Blocks taken out leave panels, each dressed in rows of short pick and claw-chisel gouges in one direction.
    for (let by = 0; by < 512; by += 128) for (let bx = -170; bx < 512; bx += 170) {
      const ox = bx + ((by / 128) % 2) * 85, a = (r() < 0.5 ? 1 : -1) * (0.55 + r() * 0.35), ca = Math.cos(a), sa = Math.sin(a);
      g.save(); g.beginPath(); g.rect(ox, by, 170, 128); g.clip();
      g.fillStyle = `rgba(${r() < 0.5 ? '120,105,80' : '235,225,205'},0.08)`; g.fillRect(ox, by, 170, 128);
      for (let row = -200; row < 300; row += 7) for (let q = 0; q < 200; q += 6 + r() * 5) {
        const x = ox + 85 + ca * q - sa * row, y = by + 64 + sa * q + ca * row - 100, L = 3 + r() * 4;
        if (x < ox - 5 || x > ox + 175 || y < by - 5 || y > by + 133) continue;
        g.strokeStyle = r() < 0.6 ? 'rgba(85,72,55,0.3)' : 'rgba(245,235,215,0.22)'; g.lineWidth = 1.5 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + ca * L, y + sa * L); g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(70,58,44,0.18)'; g.lineWidth = 1.5; g.strokeRect(ox + 0.5, by + 0.5, 170, 128);
    }
    t.update(true); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
    mat('quarry', { diffuseTexture: t, bumpTexture: made.rock.bumpTexture ?? null, specularColor: Color3.Black() });
    // The chamber's inside: the same rock, lit only by what comes in at the door (world.js leaves it out of the sky light).
    mat('tombIn', { diffuseTexture: t, specularColor: Color3.Black(), emissiveColor: new Color3(0.03, 0.027, 0.024) });
  }
  made.default = made.ashlar;
  // Doorways and windows are dark panels a few centimetres proud of their walls: pulled forward in depth so they
  // never shimmer through them far away.
  for (const k of ['dark', 'ember']) { made[k].zOffset = -2; made[k].zOffsetUnits = -4; }
  return made;
}

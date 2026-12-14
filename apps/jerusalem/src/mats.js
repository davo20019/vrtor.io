// Materials: photographed stone, plaster, ground and wood (Poly Haven, CC0, graded by
// assets-src/jerusalem/prepare_textures.py), and a few plain ones (gold, bronze, the dark of a doorway).
import { Color3, StandardMaterial, Texture } from '@babylonjs/core';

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
  mat('ashlar', tex('ashlar', { v: 2, normal: 0.8 }));
  // The Sanctuary: "of white stone" (War 5.223), finer and whiter than the enclosure's.
  mat('temple', { ...tex('ashlar', { v: 2, normal: 0.5 }), diffuseColor: new Color3(1.16, 1.15, 1.12) });
  mat('paving', tex('paving', { normal: 0.6 }));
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
  mat('water', { diffuseColor: Color3.FromHexString('#22343a'), specularColor: Color3.FromHexString('#9ab2ba'), specularPower: 96, alpha: 0.92 });
  mat('fresco', { diffuseColor: Color3.FromHexString('#a4462e') });
  made.default = made.ashlar;
  // Doorways and windows are dark panels a few centimetres proud of their walls: pulled forward in depth so they
  // never shimmer through them far away.
  for (const k of ['dark', 'ember']) { made[k].zOffset = -2; made[k].zOffsetUnits = -4; }
  return made;
}

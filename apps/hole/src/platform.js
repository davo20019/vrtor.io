// Where you stand: a small round deck with a rail, steady and near, so the sky can turn without you feeling that you
// do; and, in the headset, a panel on the rail with your distance and the two clocks.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';

const RAIL = 1.15;

export function createPlatform(scene) {
  const root = new TransformNode('platform', scene);
  const metal = new StandardMaterial('metal', scene);
  metal.diffuseColor = Color3.FromHexString('#3a3f48');
  metal.specularColor = Color3.FromHexString('#8c8f96');
  metal.specularPower = 48;
  const deckMat = new StandardMaterial('deck', scene);
  deckMat.diffuseColor = Color3.FromHexString('#1b1e24');
  deckMat.specularColor = Color3.FromHexString('#22252b');
  const strip = new StandardMaterial('strip', scene);
  strip.disableLighting = true;
  strip.emissiveColor = Color3.FromHexString('#c98518');

  const iron = [];
  const torus = (d, thickness, y, tess = 64) => {
    const t = MeshBuilder.CreateTorus('rail', { diameter: d, thickness, tessellation: tess }, scene);
    t.position.y = y;
    iron.push(t);
    return t;
  };
  torus(RAIL * 2, 0.04, 1.06);
  torus(RAIL * 2, 0.016, 0.52);
  torus(RAIL * 2 + 0.1, 0.07, -0.02);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2;
    const p = MeshBuilder.CreateCylinder('post', { height: 1.06, diameter: 0.026, tessellation: 10 }, scene);
    p.position.set(Math.sin(a) * RAIL, 0.53, Math.cos(a) * RAIL);
    iron.push(p);
  }
  // Spokes under the floor's edge: you see the sky between them.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const s = MeshBuilder.CreateBox('spoke', { width: 0.018, height: 0.02, depth: RAIL - 0.72 }, scene);
    s.position.set(Math.sin(a) * (RAIL + 0.72) / 2, -0.02, Math.cos(a) * (RAIL + 0.72) / 2);
    s.rotation.y = a;
    iron.push(s);
  }
  const rail = Mesh.MergeMeshes(iron, true);
  rail.name = 'rail';
  rail.material = metal;
  const deck = MeshBuilder.CreateCylinder('deck', { height: 0.04, diameter: 1.5, tessellation: 64 }, scene);
  deck.position.y = -0.02;
  deck.material = deckMat;
  const glow = MeshBuilder.CreateTorus('strip', { diameter: 1.5, thickness: 0.014, tessellation: 72 }, scene);
  glow.position.y = 0.0;
  glow.material = strip;
  for (const m of [rail, deck, glow]) {
    m.parent = root;
    m.isPickable = false;
    m.renderingGroupId = 1;
    m.freezeWorldMatrix();
  }

  // The panel on the rail.
  const W = 768, H = 448;
  const panel = MeshBuilder.CreatePlane('panel', { width: 0.42, height: 0.245 }, scene);
  panel.position.set(0.62, 1.1, 0.93);
  panel.rotation.set(0.5, 0.58, 0);
  panel.parent = root;
  panel.isPickable = false;
  panel.renderingGroupId = 1;
  const tex = new DynamicTexture('panel', { width: W, height: H }, scene, true);
  tex.anisotropicFilteringLevel = 8;
  const pm = new StandardMaterial('panel', scene);
  pm.disableLighting = true;
  pm.emissiveTexture = tex;
  panel.material = pm;
  panel.setEnabled(false);
  let drawn = '';
  return {
    root,
    panel,
    /** `rows`: [[label, value]] with the clocks big; `legend`: [[colour, text]]. Redrawn only when it changes. */
    write(title, rows, legend = []) {
      const key = JSON.stringify([title, rows, legend]);
      if (key === drawn) return;
      drawn = key;
      const c = tex.getContext();
      c.fillStyle = '#0b0c11';
      c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(255,176,32,0.55)';
      c.lineWidth = 6;
      c.strokeRect(6, 6, W - 12, H - 12);
      const font = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillStyle = '#ffb020';
      c.font = `700 46px ${font}`;
      c.fillText(title, 40, 58);
      const step = (H - 110 - (legend.length ? 70 : 10)) / rows.length;
      rows.forEach(([label, value], i) => {
        const y = 108 + step * (i + 0.5);
        c.textAlign = 'left';
        c.fillStyle = '#c9c4ba';
        c.font = `500 38px ${font}`;
        c.fillText(label, 40, y);
        c.textAlign = 'right';
        c.fillStyle = '#ffffff';
        c.font = `700 46px ${font}`;
        c.fillText(value, W - 40, y);
      });
      c.textAlign = 'left';
      c.font = `500 30px ${font}`;
      let x = 40;
      for (const [colour, text] of legend) {
        c.fillStyle = colour;
        c.fillRect(x, H - 58, 36, 8);
        c.fillStyle = '#dfe2ea';
        c.fillText(text, x + 48, H - 54);
        x += 48 + c.measureText(text).width + 36;
      }
      tex.update();
    },
  };
}

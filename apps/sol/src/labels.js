// Names that face you and stay the same size to the eye however far off they are.
import { DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import { faceViewer } from '@vrtor/xr-shell';

const H = 80;
const FONT = `600 42px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
let ctx0 = null;
const measure = (text) => {
  ctx0 ??= document.createElement('canvas').getContext('2d');
  ctx0.font = FONT;
  return Math.ceil(ctx0.measureText(text).width);
};

/** `size`: the tag's height, as a fraction of how far away it is. */
export function makeLabel(scene, name, { size = 0.026, sub = '' } = {}) {
  const pad = 24;
  const w = Math.max(measure(name), sub ? measure(sub) * 0.72 : 0) + pad * 2;
  const h = sub ? 124 : H;
  const tex = new DynamicTexture(`label-${name}`, { width: w, height: h }, scene, true);
  tex.hasAlpha = true;
  const c = tex.getContext();
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(8, 10, 18, 0.72)';
  c.beginPath();
  c.roundRect(2, 2, w - 4, h - 4, sub ? 26 : (h - 4) / 2);
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#f4f1ea';
  c.font = FONT;
  c.fillText(name, w / 2, sub ? 42 : h / 2 + 2);
  if (sub) {
    c.fillStyle = '#ffd27a';
    c.font = FONT.replace('600 42px', '500 30px');
    c.fillText(sub, w / 2, 88);
  }
  tex.update();
  tex.anisotropicFilteringLevel = 8;
  const plane = MeshBuilder.CreatePlane(`label-${name}`, { width: w / h, height: 1 }, scene);
  const m = new StandardMaterial(`label-${name}`, scene);
  m.emissiveTexture = tex;
  m.opacityTexture = tex;
  m.disableLighting = true;
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  plane.material = m;
  plane.isPickable = false;
  faceViewer(plane);
  const k = size * (sub ? h / H : 1);
  return {
    plane,
    /** How wide it looks, as a fraction of how far away it is. */
    width: (k * w) / h,
    /** Puts it at `pos`, sized for an eye at `eye`. */
    at(pos, eye) {
      plane.position.copyFrom(pos);
      plane.scaling.setAll(Math.max(0.012, Vector3.Distance(pos, eye) * k));
    },
    show(on) {
      plane.setEnabled(on);
    },
    dispose: () => plane.dispose(false, true),
  };
}

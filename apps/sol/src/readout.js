// Two lines of figures: along the top of the page, and in the headset on a small plate below your view.
import { DynamicTexture, MeshBuilder, StandardMaterial } from '@babylonjs/core';

export function createReadout(scene) {
  const box = document.createElement('div');
  box.className = 'readout';
  box.hidden = true;
  box.innerHTML = '<strong></strong><span></span>';
  document.body.append(box);
  const W = 1024, H = 180;
  const plate = MeshBuilder.CreatePlane('readout', { width: 0.62, height: (0.62 * H) / W }, scene);
  plate.isPickable = false;
  plate.rotation.x = 0.7;
  const tex = new DynamicTexture('readout', { width: W, height: H }, scene, true);
  tex.hasAlpha = true;
  const m = new StandardMaterial('readout', scene);
  m.disableLighting = true;
  m.emissiveTexture = m.opacityTexture = tex;
  m.backFaceCulling = false;
  plate.material = m;
  plate.setEnabled(false);
  let last = '';
  return {
    plate,
    /** Shows `lines` ([big, small]), or hides it (null). */
    set(lines, xr) {
      box.hidden = xr || !lines;
      plate.setEnabled(xr && !!lines);
      const now = lines?.join('|') ?? '';
      if (now === last) return;
      last = now;
      if (!lines) return;
      box.children[0].textContent = lines[0];
      box.children[1].textContent = lines[1];
      const c = tex.getContext();
      c.clearRect(0, 0, W, H);
      c.fillStyle = 'rgba(12,13,18,0.82)';
      c.beginPath();
      c.roundRect(4, 4, W - 8, H - 8, 44);
      c.fill();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#f4f1ea';
      c.font = '600 62px system-ui, sans-serif';
      c.fillText(lines[0], W / 2, 66, W - 60);
      c.fillStyle = '#ffd27a';
      c.font = '500 40px system-ui, sans-serif';
      c.fillText(lines[1], W / 2, 132, W - 60);
      tex.update();
    },
  };
}

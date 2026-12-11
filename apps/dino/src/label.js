// The name of the part you point at, floating by it in a headset. (On flat screens it is a line of text on the page.)
import { DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';

const W = 1024, H = 300;

export function createLabel(scene) {
  let plane = null, t = null, text = null;
  const at = new Vector3();
  function make() {
    t = new DynamicTexture('label', { width: W, height: H }, scene, true);
    t.hasAlpha = true;
    t.anisotropicFilteringLevel = 8;
    const m = new StandardMaterial('label', scene);
    m.disableLighting = true;
    m.emissiveTexture = t;
    m.opacityTexture = t;
    m.fogEnabled = false;
    m.disableDepthWrite = true;
    m.depthFunction = 519;       // always in front: a name must not sink into the ribs
    plane = MeshBuilder.CreatePlane('label', { width: 1, height: H / W }, scene);
    plane.material = m;
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    plane.isPickable = false;
    plane.renderingGroupId = 1;
  }
  function draw(name, more) {
    const c = t.getContext();
    c.clearRect(0, 0, W, H);
    c.textAlign = 'center';
    c.font = '600 60px system-ui, sans-serif';
    const lines = [];
    const small = '38px system-ui, sans-serif';
    c.font = small;
    for (const word of (more ?? '').split(' ').filter(Boolean)) {
      const last = lines.at(-1);
      if (last && c.measureText(`${last} ${word}`).width < 900) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    const tall = 96 + lines.length * 50 + (lines.length ? 14 : 0), y0 = (H - tall) / 2;
    c.fillStyle = 'rgba(14, 12, 9, 0.88)';
    c.beginPath();
    c.roundRect(12, y0, W - 24, tall, 34);
    c.fill();
    c.fillStyle = '#f0cf95';
    c.font = '600 60px system-ui, sans-serif';
    c.fillText(name, W / 2, y0 + 68);
    c.fillStyle = '#f2ece0';
    c.font = small;
    lines.slice(0, 3).forEach((l, i) => c.fillText(l, W / 2, y0 + 124 + i * 50));
    t.update();
  }
  return {
    /** Shows `name` by the point `p` (or hides it), seen from `head`. */
    show(name, more, p, head) {
      if (!name) {
        plane?.setEnabled(false);
        text = null;
        return;
      }
      if (!plane) make();
      if (text !== name) {
        text = name;
        draw(name, more);
      }
      plane.setEnabled(true);
      head.subtractToRef(p, at);
      const d = Math.max(0.5, at.length());
      const near = Math.min(d * 0.7, 2.6);           // not further than this from your eyes
      at.scaleInPlace((d - near) / d).addInPlace(p);
      at.y += near * 0.16;
      plane.position.copyFrom(at);
      plane.scaling.setAll(near * 0.34);
    },
  };
}

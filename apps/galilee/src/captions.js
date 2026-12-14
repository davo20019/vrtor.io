// The Gospel's words at the moment they happen: a line of text with its reference. On a screen it sits at the
// bottom of the page; in the headset it is a small panel below and to the left of where you look, put there when it
// appears and then left alone (it never follows your head).
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';

const W = 1024, H = 384, PAD = 44, WIDTH = 0.9;

export function createCaptions(scene, el) {
  const tex = new DynamicTexture('verse', { width: W, height: H }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  tex.anisotropicFilteringLevel = 8;
  const mat = new StandardMaterial('verse', scene);
  Object.assign(mat, { diffuseTexture: tex, emissiveTexture: tex, disableLighting: true, useAlphaFromDiffuseTexture: true, backFaceCulling: true });
  mat.emissiveColor = Color3.White();
  const plane = MeshBuilder.CreatePlane('verse', { width: WIDTH, height: (WIDTH * H) / W }, scene);
  plane.material = mat; plane.isPickable = false; plane.renderingGroupId = 1; plane.setEnabled(false);
  let alpha = 0, want = 0, shownAt = 0;

  const wrap = (g, text, width) => {
    const out = []; let line = '';
    for (const word of text.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (g.measureText(t).width > width && line) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
    return out;
  };
  function draw(ref, words) {
    const g = tex.getContext();
    g.clearRect(0, 0, W, H);
    g.font = '400 46px Georgia, serif';
    const rows = wrap(g, words, W - 2 * PAD);
    const h = Math.min(H, PAD * 1.5 + rows.length * 56 + 52);
    g.fillStyle = 'rgba(14,16,20,0.80)';
    g.beginPath(); g.roundRect(0, H - h, W, h, 26); g.fill();
    let y = H - h + PAD + 22;
    g.fillStyle = '#f3efe6';
    for (const r of rows) { g.fillText(r, PAD, y); y += 56; }
    g.font = '600 32px system-ui, sans-serif'; g.fillStyle = '#e8c27a';
    g.fillText(ref, PAD, y + 6);
    tex.update(true);
  }
  return {
    /** Shows words now. In the headset, `head` and `forward` say where to put them. */
    show(ref, words, { inXr = false, head = null, forward = null } = {}) {
      el.querySelector('.verse-text').textContent = words;
      el.querySelector('.verse-ref').textContent = ref;
      el.hidden = inXr; el.classList.remove('gone'); void el.offsetWidth; el.classList.add('on');
      if (inXr && head && forward) {
        draw(ref, words);
        const a = 0.42, f = forward;
        const d = new Vector3(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a));
        plane.position.copyFrom(head.add(d.scale(1.45))).addInPlace(new Vector3(0, -0.38, 0));
        plane.lookAt(head.add(new Vector3(0, -0.38, 0)), Math.PI);
        plane.setEnabled(true); want = 1; shownAt = performance.now();
      } else { plane.setEnabled(false); want = 0; }
    },
    hide() { el.classList.remove('on'); el.classList.add('gone'); want = 0; },
    update(dt) {
      alpha += (want - alpha) * Math.min(1, dt * 4);
      mat.alpha = alpha;
      if (alpha < 0.01 && !want) plane.setEnabled(false);
      void shownAt;
    },
  };
}

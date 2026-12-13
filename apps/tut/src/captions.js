// Words in the room, beside the thing: a small label appears by an object when you are near it and looking at it.
// And spoken words, as captions: what was said at the hole, as the record has it, attributed.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';

const W = 1024, PAD = 40;

function panel(scene, name, width) {
  const tex = new DynamicTexture(name, { width: W, height: 512 }, scene, true);
  tex.hasAlpha = true;
  const mat = new StandardMaterial(name, scene);
  Object.assign(mat, { diffuseTexture: tex, emissiveTexture: tex, disableLighting: true, useAlphaFromDiffuseTexture: true, backFaceCulling: true });
  mat.emissiveColor = Color3.White();
  mat.fogEnabled = false;
  const wrap = (g, text, w) => {
    const out = []; let line = '';
    for (const word of text.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (g.measureText(t).width > w && line) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
    return out;
  };
  /** Draws title and body, bottom-aligned in the texture; returns height/width of the box. */
  const draw = (title, body, note = '') => {
    const g = tex.getContext();
    g.font = '600 40px system-ui, sans-serif';
    const tl = title ? wrap(g, title, W - 2 * PAD) : [];
    g.font = '400 44px Georgia, serif';
    const bl = wrap(g, body, W - 2 * PAD);
    g.font = 'italic 400 32px Georgia, serif';
    const nl = note ? wrap(g, note, W - 2 * PAD) : [];
    const H = Math.min(512, Math.round(PAD * 1.6 + tl.length * 50 + (tl.length ? 14 : 0) + bl.length * 56 + (nl.length ? 12 + nl.length * 42 : 0)));
    g.clearRect(0, 0, W, 512);
    g.fillStyle = 'rgba(14,11,8,0.84)';
    g.beginPath(); g.roundRect(0, 512 - H, W, H, 28); g.fill();
    let y = 512 - H + PAD * 0.8 + 34;
    g.fillStyle = '#e9c98a'; g.font = '600 40px system-ui, sans-serif';
    for (const l of tl) { g.fillText(l, PAD, y); y += 50; }
    if (tl.length) y += 14;
    g.fillStyle = '#f4efe6'; g.font = '400 44px Georgia, serif';
    for (const l of bl) { g.fillText(l, PAD, y); y += 56; }
    if (nl.length) { y += 6; g.fillStyle = '#b9ad98'; g.font = 'italic 400 32px Georgia, serif'; for (const l of nl) { g.fillText(l, PAD, y); y += 42; } }
    tex.update();
    return H / W;
  };
  let plane = null;
  const show = (pos, facing, title, body, note) => {
    plane?.dispose(); plane = null;
    if (!body) return;
    const aspect = draw(title, body, note), h = width * aspect;
    plane = MeshBuilder.CreatePlane(name, { width, height: width * 0.5 }, scene);
    plane.material = mat; plane.isPickable = false; plane.renderingGroupId = 1;
    // The box is drawn at the bottom of the texture: shift so `pos` is the box's middle.
    plane.position.copyFrom(pos).addInPlaceFromFloats(0, (width * 0.5 - h) / 2, 0);
    plane.rotation.y = Math.atan2(facing.x, facing.z);
  };
  return { show, hide: () => { plane?.dispose(); plane = null; } };
}

/** Labels for things in the room: `items` [{ x, y, z, h, title, en }]. */
export function createLabels(scene, items) {
  const p = panel(scene, 'label', 0.7);
  let shown = null, wait = 0, enabled = true;
  return {
    set enabled(v) { enabled = v; if (!v) { p.hide(); shown = null; } },
    update(head, forward) {
      if (!enabled || (wait -= 1) > 0) return;
      wait = 8;
      let best = null;
      const fl = Math.hypot(forward.x, forward.z) || 1;
      for (const it of items) {
        const dx = it.x - head.x, dz = it.z - head.z, d = Math.hypot(dx, dz);
        if (d > 3.6 || d < 0.25) continue;
        const look = (dx * forward.x + dz * forward.z) / (d * fl);
        if (look < 0.86) continue;
        const score = d * (1 + 6 * (1 - look));
        if (!best || score < best.score) best = { it, score };
      }
      const it = best?.it ?? null;
      if (it === shown) return;
      shown = it;
      if (!it) { p.hide(); return; }
      // Between you and the thing, a little to the side and at a readable height, turned to you.
      const to = new Vector3(head.x - it.x, 0, head.z - it.z).normalize();
      const side = new Vector3(to.z, 0, -to.x);
      const pos = new Vector3(it.x, 0, it.z).add(to.scale(0.55)).add(side.scale(0.35));
      pos.y = Math.max(0.6, Math.min(head.y - 0.35, it.y + 0.1));
      p.show(pos, to.scale(-1), it.title, it.en);
    },
  };
}

/** Spoken words, one line at a time, hung in front of you (world-fixed, where you were looking when it was said). */
export function createSubtitles(scene, dom) {
  const p = panel(scene, 'said', 0.62);
  let timer = 0;
  return {
    say({ who, words, note = '' }, { head, forward, xr }, seconds = 5) {
      clearTimeout(timer);
      if (xr) {
        const f = new Vector3(forward.x, 0, forward.z).normalize();
        const pos = head.add(f.scale(0.75)).add(new Vector3(f.z, 0, -f.x).scale(0.18)); pos.y = head.y - 0.32;
        p.show(pos, f, who, `"${words}"`, note);
        dom.hidden = true;
      } else {
        p.hide();
        dom.innerHTML = '';
        const q = document.createElement('q'); q.textContent = words;
        const w = document.createElement('span'); w.className = 'who'; w.textContent = who;
        dom.append(q, w);
        if (note) { const n = document.createElement('small'); n.textContent = note; dom.append(n); }
        dom.hidden = false;
      }
      timer = setTimeout(() => { p.hide(); dom.hidden = true; }, seconds * 1000);
    },
    clear() { clearTimeout(timer); p.hide(); dom.hidden = true; },
  };
}

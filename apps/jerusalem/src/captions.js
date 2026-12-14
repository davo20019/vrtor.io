// (From apps/pomp/src/captions.js.)
// A small label that appears beside the notice, graffito or painting you are standing in front of and looking at:
// what it is and what it says in English. One label, moved to whichever is nearest.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial } from '@babylonjs/core';

const W = 1024, PAD = 40, WIDTH = 0.8;

export function createCaptions(scene, items) {
  const tex = new DynamicTexture('caption', { width: W, height: 512 }, scene, true);
  tex.hasAlpha = true;
  const mat = new StandardMaterial('caption', scene);
  Object.assign(mat, { diffuseTexture: tex, emissiveTexture: tex, disableLighting: true, useAlphaFromDiffuseTexture: true, backFaceCulling: true });
  mat.emissiveColor = Color3.White();
  let plane = null, shown = null, wait = 0;

  const wrap = (g, text, width) => {
    const out = []; let line = '';
    for (const word of text.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (g.measureText(t).width > width && line) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
    return out;
  };
  const draw = (it) => {
    const g = tex.getContext();
    g.font = '600 40px system-ui, sans-serif';
    const title = it.title ? wrap(g, it.title, W - 2 * PAD) : [];
    g.font = '400 44px Georgia, serif';
    const body = wrap(g, it.en, W - 2 * PAD);
    const H = Math.min(512, Math.round(PAD * 1.6 + title.length * 50 + (title.length ? 14 : 0) + body.length * 56));
    g.clearRect(0, 0, W, 512);
    g.fillStyle = 'rgba(20,17,14,0.86)';
    g.beginPath(); g.roundRect(0, 512 - H, W, H, 28); g.fill();
    let y = 512 - H + PAD * 0.8 + 34;
    g.fillStyle = '#e9c98a'; g.font = '600 40px system-ui, sans-serif';
    for (const l of title) { g.fillText(l, PAD, y); y += 50; }
    if (title.length) y += 14;
    g.fillStyle = '#f4efe6'; g.font = '400 44px Georgia, serif';
    for (const l of body) { g.fillText(l, PAD, y); y += 56; }
    tex.update();
    return H / W;
  };

  function update(head, forward) {
    if ((wait -= 1) > 0) return;
    wait = 8;
    let best = null;
    for (const it of items) {
      const dx = it.x - head.x, dz = it.z - head.z, d = Math.hypot(dx, dz);
      if (d > 5.5 || d < 0.3) continue;
      if (dx * it.nx + dz * it.nz > 0) continue;                     // behind the wall
      const look = (dx * forward.x + dz * forward.z) / (d * Math.hypot(forward.x, forward.z) || 1);
      if (look < 0.82) continue;
      const score = d * (1 + 6 * (1 - look)) * (it.h > 1.8 ? 3 : 1);   // a picture before the wall it is on
      if (!best || score < best.score) best = { it, score };
    }
    const it = best?.it ?? null;
    if (it === shown) return;
    shown = it;
    plane?.dispose(); plane = null;
    if (!it) return;
    const aspect = draw(it), h = WIDTH * aspect;
    plane = MeshBuilder.CreatePlane('caption', { width: WIDTH, height: WIDTH * 0.5 }, scene);
    plane.material = mat; plane.isPickable = false;
    // The texture holds the box at its bottom, so the plane's middle sits above the box's.
    // Under the thing, or above it if that is too low to read; for a whole painted wall, at chest height.
    const off = 0.3, below = it.y - it.h / 2 - 0.08 - h / 2, low = head.y - 0.75;
    const y = it.h > 1.8 ? head.y - 0.45 : below > low ? below : it.y + it.h / 2 + 0.08 + h / 2;
    plane.position.set(it.x + it.nx * off, y + (WIDTH * 0.5 - h) / 2, it.z + it.nz * off);
    plane.rotation.y = Math.atan2(-it.nx, -it.nz);
  }
  return { update };
}

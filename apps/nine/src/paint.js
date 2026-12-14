// The theatre's surfaces, painted on canvases. Nothing of the 1824 colours survives in a source: white and gold with red
// box linings is the usual scheme of Vienna's court houses of the time, and is used here as an inference. The ornament
// of each tier's parapet follows the engraving of about 1820 (ÖNB 77.012A): swags, scrolls, an arcade, a lattice, rings.
import { DynamicTexture, Texture } from '@babylonjs/core';

const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

function canvasTexture(scene, name, w, h, draw, { wrap = true } = {}) {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const g = t.getContext();
  draw(g, w, h);
  t.update(true);
  t.anisotropicFilteringLevel = 8;
  t.wrapU = t.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  return t;
}
function grain(g, w, h, amount, n = 4000, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = (rnd() - 0.5) * amount;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(rnd() * w, rnd() * h, size, size);
  }
}
const GOLD = '#c9a04a', GOLD_HI = '#f0d58a', GOLD_LO = '#8a6424', WHITE = '#ece4d2', SHADE = 'rgba(80,60,30,0.28)';

/** Gilded line with a highlight above and a shadow under, so it reads as carved relief from the house. */
function gild(g, path, width) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.save(); g.translate(0, width * 0.45); g.strokeStyle = SHADE; g.lineWidth = width * 1.1; path(); g.stroke(); g.restore();
  g.strokeStyle = GOLD; g.lineWidth = width; path(); g.stroke();
  g.save(); g.translate(0, -width * 0.25); g.strokeStyle = GOLD_HI; g.lineWidth = width * 0.35; path(); g.stroke(); g.restore();
}
function band(g, w, y, h) {
  g.fillStyle = GOLD_LO; g.fillRect(0, y, w, h);
  g.fillStyle = GOLD; g.fillRect(0, y + h * 0.2, w, h * 0.5);
  g.fillStyle = GOLD_HI; g.fillRect(0, y + h * 0.2, w, h * 0.12);
}

/** One repeat of a parapet front, 1.2 m wide by 1.2 m tall (u along the front, v down from the top). */
export function parapetTexture(scene, pattern) {
  return canvasTexture(scene, `parapet-${pattern}`, 512, 512, (g, w, h) => {
    g.fillStyle = WHITE; g.fillRect(0, 0, w, h); grain(g, w, h, 0.05);
    // top moulding, and the lower edge where the box floor's slab ends
    band(g, w, 0, 26); band(g, w, h - 30, 22);
    g.fillStyle = 'rgba(70,50,30,0.18)'; g.fillRect(0, 26, w, 6);
    const y0 = 60, y1 = h - 60, cy = (y0 + y1) / 2;
    if (pattern === 'swags') {
      gild(g, () => { g.beginPath(); g.moveTo(0, cy - 50); g.quadraticCurveTo(w / 2, cy + 130, w, cy - 50); }, 26);
      gild(g, () => { g.beginPath(); g.moveTo(40, cy - 40); g.quadraticCurveTo(w / 2, cy + 90, w - 40, cy - 40); }, 12);
      for (const x of [0, w]) { gild(g, () => { g.beginPath(); g.arc(x, cy - 70, 26, 0, Math.PI * 2); }, 12); }
      gild(g, () => { g.beginPath(); g.moveTo(0, cy - 44); g.lineTo(0, cy + 70); g.moveTo(w, cy - 44); g.lineTo(w, cy + 70); }, 10);
    } else if (pattern === 'scrolls') {
      gild(g, () => {
        g.beginPath();
        for (let k = 0; k < 2; k++) {
          const x = k * w / 2;
          g.moveTo(x, cy); g.bezierCurveTo(x + 60, cy - 110, x + 190, cy - 90, x + 170, cy - 10);
          g.bezierCurveTo(x + 160, cy + 40, x + 110, cy + 30, x + 120, cy - 10);
          g.moveTo(x + 170, cy - 10); g.bezierCurveTo(x + 190, cy + 100, x + 250, cy + 60, x + w / 2, cy);
        }
      }, 16);
    } else if (pattern === 'arcade') {
      for (let k = 0; k < 4; k++) {
        const x = k * w / 4 + w / 8;
        g.fillStyle = 'rgba(120,90,50,0.16)';
        g.beginPath(); g.moveTo(x - 44, y1 - 10); g.lineTo(x - 44, cy - 10); g.arc(x, cy - 10, 44, Math.PI, 0); g.lineTo(x + 44, y1 - 10); g.fill();
        gild(g, () => { g.beginPath(); g.moveTo(x - 44, y1 - 10); g.lineTo(x - 44, cy - 10); g.arc(x, cy - 10, 44, Math.PI, 0); g.lineTo(x + 44, y1 - 10); }, 10);
      }
    } else if (pattern === 'lattice') {
      gild(g, () => {
        g.beginPath();
        for (let k = -2; k < 6; k++) {
          const x = k * w / 4;
          g.moveTo(x, y0); g.lineTo(x + (y1 - y0), y1);
          g.moveTo(x + (y1 - y0), y0); g.lineTo(x, y1);
        }
      }, 9);
      for (let k = 0; k < 4; k++) { gild(g, () => { g.beginPath(); g.arc(k * w / 4 + w / 8 + (y1 - y0) / 2 - w / 8, cy, 9, 0, Math.PI * 2); }, 8); }
    } else if (pattern === 'rings') {
      for (let k = 0; k < 4; k++) gild(g, () => { g.beginPath(); g.arc(k * w / 4 + w / 8, cy, 42, 0, Math.PI * 2); }, 13);
      gild(g, () => { g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); }, 5);
    } else {
      // plain: a fielded panel, gilded edge
      gild(g, () => { g.beginPath(); g.rect(24, y0, w - 48, y1 - y0); }, 8);
    }
  });
}

export function plasterTexture(scene) {
  return canvasTexture(scene, 'plaster', 256, 256, (g, w, h) => { g.fillStyle = WHITE; g.fillRect(0, 0, w, h); grain(g, w, h, 0.07, 3000, 3); });
}
/** Box linings: a crimson damask, 0.6 m repeat. */
export function damaskTexture(scene) {
  return canvasTexture(scene, 'damask', 256, 256, (g, w, h) => {
    g.fillStyle = '#7a1c1c'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(160,50,45,0.55)';
    for (const [x, y] of [[w / 2, h / 2], [0, 0], [w, 0], [0, h], [w, h]]) {
      g.beginPath(); g.ellipse(x, y, 34, 58, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(x, y, 58, 20, 0, 0, Math.PI * 2); g.fill();
    }
    grain(g, w, h, 0.08, 2500, 2);
  });
}
/** Box backs: the lining with a door in the middle of each 1.63 m box (u spans one box). */
export function boxBackTexture(scene) {
  return canvasTexture(scene, 'boxback', 256, 256, (g, w, h) => {
    g.fillStyle = '#6a1818'; g.fillRect(0, 0, w, h); grain(g, w, h, 0.08, 2500, 2);
    g.fillStyle = '#4a120f'; g.fillRect(w * 0.3, h * 0.1, w * 0.4, h * 0.9);
    g.strokeStyle = GOLD_LO; g.lineWidth = 4; g.strokeRect(w * 0.3, h * 0.1, w * 0.4, h * 0.9);
  });
}
export function floorTexture(scene, { tone = '#6b4a2e', plank = 64 } = {}) {
  return canvasTexture(scene, `floor-${tone}`, 512, 512, (g, w, h) => {
    g.fillStyle = tone; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += plank) {
      const v = (rnd() - 0.5) * 0.18;
      g.fillStyle = v > 0 ? `rgba(255,230,190,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(x, 0, plank, h);
      g.fillStyle = 'rgba(20,10,5,0.35)'; g.fillRect(x, 0, 3, h);
      const cut = rnd() * h; g.fillRect(x, cut, plank, 2);
    }
    grain(g, w, h, 0.1, 6000, 2);
  });
}
/** The flat ceiling, coffered with rosettes as the engraving shows; 2 m repeat. */
export function ceilingTexture(scene) {
  return canvasTexture(scene, 'ceiling', 512, 512, (g, w, h) => {
    g.fillStyle = '#e6dcc6'; g.fillRect(0, 0, w, h); grain(g, w, h, 0.05);
    g.fillStyle = 'rgba(110,85,50,0.22)'; g.fillRect(40, 40, w - 80, h - 80);
    g.fillStyle = '#ddd0b4'; g.fillRect(56, 56, w - 112, h - 112);
    gild(g, () => { g.beginPath(); g.rect(56, 56, w - 112, h - 112); }, 8);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      gild(g, () => { g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * 46, h / 2 + Math.sin(a) * 46, 40, 16, a, 0, Math.PI * 2); }, 7);
    }
    gild(g, () => { g.beginPath(); g.arc(w / 2, h / 2, 18, 0, Math.PI * 2); }, 14);
  });
}
/** Fluted pilaster with a relief panel of putti below, as in Stöber's print, 1 m wide by 12 m tall. */
export function pilasterTexture(scene) {
  return canvasTexture(scene, 'pilaster', 256, 1536, (g, w, h) => {
    g.fillStyle = WHITE; g.fillRect(0, 0, w, h); grain(g, w, h, 0.05, 5000, 3);
    for (let x = 30; x < w - 20; x += 28) { g.fillStyle = 'rgba(90,70,45,0.22)'; g.fillRect(x, 160, 10, h - 520); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(x + 10, 160, 4, h - 520); }
    band(g, w, 110, 40); band(g, w, h - 360, 30);
    gild(g, () => { g.beginPath(); g.rect(28, h - 320, w - 56, 280); }, 8);
    g.fillStyle = 'rgba(120,95,60,0.25)';
    for (const [x, y] of [[0.35, 0.45], [0.62, 0.4], [0.5, 0.7]]) { g.beginPath(); g.arc(28 + x * (w - 56), h - 320 + y * 280, 30, 0, Math.PI * 2); g.fill(); }
    // capital
    gild(g, () => { g.beginPath(); g.moveTo(20, 100); g.bezierCurveTo(40, 40, 80, 60, 70, 90); g.moveTo(w - 20, 100); g.bezierCurveTo(w - 40, 40, w - 80, 60, w - 70, 90); }, 10);
  }, { wrap: false });
}
/** The closed set at the back of the stage: a painted hall in pale stone with pilasters [inferred]. 4 m repeat. */
export function setTexture(scene) {
  return canvasTexture(scene, 'set', 512, 512, (g, w, h) => {
    g.fillStyle = '#b9a98a'; g.fillRect(0, 0, w, h); grain(g, w, h, 0.07, 6000, 3);
    for (let y = 0; y < h; y += 64) { g.fillStyle = 'rgba(60,45,30,0.12)'; g.fillRect(0, y, w, 2); }
    for (const x of [64, 320]) {
      g.fillStyle = '#cbbd9e'; g.fillRect(x, 0, 128, h);
      for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(70,55,35,0.18)'; g.fillRect(x + 16 + k * 22, 0, 6, h); }
    }
  });
}
/** Crimson curtain or drapery in folds: u across the folds. */
export function drapeTexture(scene) {
  return canvasTexture(scene, 'drape', 256, 64, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    for (let k = 0; k <= 8; k++) grd.addColorStop(k / 8, k % 2 ? '#5a1010' : '#9a2620');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = GOLD; g.fillRect(0, h - 6, w, 6);
  });
}
/** The orchestra rail's balusters, painted on a panel: 0.6 m repeat. */
export function railTexture(scene) {
  return canvasTexture(scene, 'rail', 256, 128, (g, w, h) => {
    g.fillStyle = '#20140c'; g.fillRect(0, 0, w, h);
    for (let x = 8; x < w; x += 32) { g.fillStyle = '#6a4a2c'; g.fillRect(x, 14, 10, h - 20); g.fillStyle = 'rgba(255,220,170,0.25)'; g.fillRect(x + 2, 14, 3, h - 20); }
    g.fillStyle = '#5a3c22'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 8, w, 8);
  });
}
export function flameTexture(scene) {
  return canvasTexture(scene, 'flame', 128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,250,225,1)'); r.addColorStop(0.12, 'rgba(255,215,140,0.95)');
    r.addColorStop(0.35, 'rgba(255,160,60,0.35)'); r.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  }, { wrap: false });
}

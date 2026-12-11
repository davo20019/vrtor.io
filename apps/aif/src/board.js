// The board behind the table: what the machine sees. Every sorted fruit is a dot placed by its two
// numbers (size across, colour up). Once there's a neuron, the background shows what it would say
// anywhere on the board (orange or apple, darker where it isn't sure), a bright line where it changes
// its mind, and a ring marks each fruit it gets wrong.
import { Vector3 } from '@babylonjs/core';
import { makeSign } from './fx.js';
import { BODY, DISPLAY } from './theme.js';
import { SIZE_RANGE } from './data.js';

const W = 1280;
const H = 760;
/** The plot inside the board, in texture pixels. */
const P = { left: 190, right: W - 44, top: 118, bottom: H - 92 };
const APPLE = [232, 66, 76];
const ORANGE = [255, 152, 36];
const NIGHT = [13, 20, 40];

export function createBoard(scene, { width = 2.5, at = new Vector3(0, 2.4, 3.3) } = {}) {
  const height = (width * H) / W;
  const sign = makeSign(scene, 'board', { w: width, h: height, px: W });
  sign.mesh.position.copyFrom(at);
  sign.mesh.rotation.x = -0.08;

  // The shading is drawn small and scaled up, smooth, under the axes and dots.
  const shade = document.createElement('canvas');
  shade.width = 72;
  shade.height = 40;
  const sctx = shade.getContext('2d');
  const img = sctx.createImageData(shade.width, shade.height);
  let range = [0, 60];
  const X = (s) => P.left + ((s - SIZE_RANGE[0]) / (SIZE_RANGE[1] - SIZE_RANGE[0])) * (P.right - P.left);
  const Y = (h) => P.bottom - ((h - range[0]) / (range[1] - range[0])) * (P.bottom - P.top);

  /**
   * `points`: [{ size, hue, label: 'apple'|'orange', color: [r,g,b] 0..1, wrong }]. `predict(size, hue)`
   * gives the chance of orange (or null for no machine yet). `show`: a { size, hue } to put a ring of
   * light round. `hueRange`: the colour axis.
   */
  function draw({ title = '', points = [], predict = null, hueRange, show = null }) {
    range = hueRange;
    const [s0, s1] = SIZE_RANGE;
    const [h0, h1] = range;
    sign.draw((ctx) => {
      ctx.beginPath();
      ctx.roundRect(4, 4, W - 8, H - 8, 44);
      ctx.fillStyle = 'rgba(8,13,27,0.9)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(130,168,255,0.4)';
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(P.left, P.top, P.right - P.left, P.bottom - P.top, 18);
      ctx.clip();
      ctx.fillStyle = `rgb(${NIGHT})`;
      ctx.fillRect(P.left, P.top, P.right - P.left, P.bottom - P.top);
      if (predict) {
        for (let j = 0; j < shade.height; j++) for (let i = 0; i < shade.width; i++) {
          const p = predict(s0 + ((i + 0.5) / shade.width) * (s1 - s0), h1 - ((j + 0.5) / shade.height) * (h1 - h0));
          const c = p >= 0.5 ? ORANGE : APPLE;
          const k = 0.06 + 0.44 * Math.abs(p - 0.5) * 2;
          const o = (j * shade.width + i) * 4;
          for (let n = 0; n < 3; n++) img.data[o + n] = NIGHT[n] + (c[n] - NIGHT[n]) * k;
          img.data[o + 3] = 255;
        }
        sctx.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(shade, P.left, P.top, P.right - P.left, P.bottom - P.top);
      }
      // A faint grid.
      ctx.strokeStyle = 'rgba(160,190,255,0.10)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let s = Math.ceil(s0 * 2) / 2; s < s1; s += 0.5) {
        ctx.moveTo(X(s), P.top);
        ctx.lineTo(X(s), P.bottom);
      }
      const hueStep = h1 - h0 > 60 ? 30 : 15;
      for (let h = h0 + hueStep; h < h1; h += hueStep) {
        ctx.moveTo(P.left, Y(h));
        ctx.lineTo(P.right, Y(h));
      }
      ctx.stroke();
      if (predict) {
        // Where it changes its mind: the 50% line, square by square.
        const line = contour(predict, s0, s1, h0, h1);
        ctx.lineCap = 'round';
        for (const [w, c] of [[16, 'rgba(255,255,255,0.16)'], [5, '#ffffff']]) {
          ctx.lineWidth = w;
          ctx.strokeStyle = c;
          ctx.beginPath();
          for (const [a, b, d, e] of line) {
            ctx.moveTo(X(a), Y(b));
            ctx.lineTo(X(d), Y(e));
          }
          ctx.stroke();
        }
      }
      for (const pt of points) {
        const x = X(pt.size);
        const y = Y(pt.hue);
        const r = 19;
        const rgb = pt.color.map((v) => Math.round(Math.min(1, v * 1.15) * 255));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
        g.addColorStop(0, `rgba(${rgb},0.6)`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
        ctx.fillStyle = `rgb(${rgb})`;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (pt.label === 'orange') ctx.arc(x, y, r, 0, Math.PI * 2);
        // Apples are drawn as diamonds, so the label reads without colour too.
        else {
          ctx.moveTo(x, y - r * 1.25);
          ctx.lineTo(x + r * 1.25, y);
          ctx.lineTo(x, y + r * 1.25);
          ctx.lineTo(x - r * 1.25, y);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        if (pt.wrong) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 5;
          ctx.setLineDash([9, 7]);
          ctx.beginPath();
          ctx.arc(x, y, r + 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      if (show) {
        ctx.strokeStyle = '#ffb020';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(X(show.size), Y(show.hue), 40, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#9db0cf';
      ctx.font = `400 30px ${BODY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let s = Math.ceil(s0); s <= s1; s++) if (X(s) < P.right - 30) ctx.fillText(`${s} cm`, X(s), P.bottom + 12);
      ctx.font = `700 32px ${BODY}`;
      ctx.fillText('size', (P.left + P.right) / 2, P.bottom + 46);
      // The colour axis is the colours themselves.
      const bar = ctx.createLinearGradient(0, P.bottom, 0, P.top);
      for (let k = 0; k <= 12; k++) bar.addColorStop(k / 12, `hsl(${h0 + ((h1 - h0) * k) / 12} 88% 48%)`);
      ctx.beginPath();
      ctx.roundRect(P.left - 48, P.top, 30, P.bottom - P.top, 15);
      ctx.fillStyle = bar;
      ctx.fill();
      ctx.save();
      ctx.translate(96, (P.top + P.bottom) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#9db0cf';
      ctx.textBaseline = 'middle';
      ctx.fillText('colour', 0, 0);
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#eef3fb';
      ctx.font = `500 38px ${DISPLAY}`;
      ctx.fillText(title, P.left - 48, 68);
      ctx.font = `400 30px ${BODY}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c3d0e8';
      let x = P.right;
      const key = (text, shape) => {
        ctx.fillText(text, x, 70);
        x -= ctx.measureText(text).width + 26;
        ctx.beginPath();
        shape(x, 68);
        x -= 40;
      };
      if (predict) key('wrong', (cx, cy) => { ctx.arc(cx, cy, 14, 0, 7); ctx.setLineDash([6, 5]); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]); });
      key('orange', (cx, cy) => { ctx.arc(cx, cy, 13, 0, 7); ctx.fillStyle = `rgb(${ORANGE})`; ctx.fill(); ctx.fillStyle = '#c3d0e8'; });
      key('apple', (cx, cy) => { ctx.moveTo(cx, cy - 16); ctx.lineTo(cx + 16, cy); ctx.lineTo(cx, cy + 16); ctx.lineTo(cx - 16, cy); ctx.fillStyle = `rgb(${APPLE})`; ctx.fill(); ctx.fillStyle = '#c3d0e8'; });
    });
  }

  return {
    mesh: sign.mesh,
    height,
    /** Hangs it with its middle `y` m off the floor. */
    raise: (y) => (sign.mesh.position.y = y),
    draw,
    setEnabled: (on) => sign.mesh.setEnabled(on),
    /** Where a fruit's dot is, in the world. */
    spot(size, hue) {
      return Vector3.TransformCoordinates(new Vector3((X(size) / W - 0.5) * width, (0.5 - Y(hue) / H) * height, -0.02), sign.mesh.computeWorldMatrix(true));
    },
  };
}

/** Line pieces [x0, y0, x1, y1] where `f` crosses a half. */
function contour(f, x0, x1, y0, y1, cols = 60, rows = 40) {
  const at = [];
  const px = (i) => x0 + (i / cols) * (x1 - x0);
  const py = (j) => y0 + (j / rows) * (y1 - y0);
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) at.push(f(px(i), py(j)) - 0.5);
  const v = (i, j) => at[j * (cols + 1) + i];
  const out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const hits = [];
    const edge = (i0, j0, i1, j1) => {
      const a = v(i0, j0);
      const b = v(i1, j1);
      if (a > 0 === b > 0) return;
      const t = a / (a - b);
      hits.push(px(i0 + (i1 - i0) * t), py(j0 + (j1 - j0) * t));
    };
    edge(i, j, i + 1, j);
    edge(i + 1, j, i + 1, j + 1);
    edge(i + 1, j + 1, i, j + 1);
    edge(i, j + 1, i, j);
    if (hits.length >= 4) out.push(hits.slice(0, 4));
  }
  return out;
}

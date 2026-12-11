// The sentence the model is reading, standing in an arc in front of you: one tile of dark glass per
// word. On a tall phone screen it wraps into rows. Tiles can be pointed at; the empty slot at the end
// is the word to come.
import { TransformNode, Vector3 } from '@babylonjs/core';
import { makeSign } from './fx.js';
import { AMBER, BODY, PAPER } from './theme.js';

export const ARC = 2.35;
const H = 0.155;
const GAP = 0.022;
const PX = 1100; // pixels a metre
const MAX = 24;

/** How wide a word's tile is, m. */
const measure = document.createElement('canvas').getContext('2d');
function wordWidth(text) {
  measure.font = `700 86px ${BODY}`;
  return Math.max(0.1, (measure.measureText(text).width / 86) * 0.082 + 0.06);
}

export function createSentence(scene) {
  const root = new TransformNode('sentence', scene);
  const tiles = [];
  let shown = [];
  let tall = false;
  let base = 1.0;

  function tile(i) {
    if (tiles[i]) return tiles[i];
    // Every tile's picture is the widest a word can be; the plane shows as much of it as the word needs.
    const s = makeSign(scene, `word-${i}`, { w: 0.5, h: H, px: 512, pickable: true });
    s.mesh.parent = root;
    s.mesh.metadata = { word: i };
    const t = { sign: s, key: '', at: new Vector3(), to: new Vector3(), yaw: 0, yawTo: 0, w: 0.2, lift: 0, liftTo: 0, born: 0 };
    tiles[i] = t;
    return t;
  }

  function paint(t, { text, state, weight, id, color }) {
    const key = [text, state, Math.round(weight * 20), id, color, t.w].join('|');
    if (key === t.key) return;
    t.key = key;
    t.sign.draw((ctx, W, HH) => {
      // The plane is scaled to the word's width, so draw as if the picture were that wide.
      const k = 0.5 / t.w;
      ctx.save();
      ctx.scale(k, 1);
      const w = W / k;
      const pad = 5;
      const r = 24;
      const box = () => {
        ctx.beginPath();
        ctx.roundRect(pad, pad, w - pad * 2, HH - pad * 2, r);
      };
      const g = ctx.createLinearGradient(0, 0, 0, HH);
      if (state === 'picked') {
        g.addColorStop(0, '#ffc85a');
        g.addColorStop(1, '#ffa915');
      } else {
        g.addColorStop(0, 'rgba(46,66,108,0.94)');
        g.addColorStop(1, 'rgba(18,28,52,0.94)');
      }
      box();
      ctx.fillStyle = g;
      ctx.fill();
      if (weight > 0.02 && state !== 'picked') {
        ctx.globalAlpha = Math.min(0.92, 0.1 + weight * 0.85);
        ctx.fillStyle = color;
        box();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      box();
      ctx.lineWidth = state === 'empty' ? 5 : 3;
      if (state === 'empty') ctx.setLineDash([16, 12]);
      ctx.strokeStyle = state === 'empty' || state === 'new' ? AMBER : state === 'picked' ? '#ffe2a6' : 'rgba(150,184,255,0.55)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = state === 'picked' || (weight > 0.5 && state !== 'empty') ? '#15100a' : state === 'empty' ? AMBER : state === 'start' ? '#8fa3c4' : PAPER;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const big = id === null ? 84 : 70;
      ctx.font = `700 ${big}px ${BODY}`;
      ctx.fillText(text, w / 2, id === null ? HH / 2 + 4 : HH * 0.4);
      if (id !== null) {
        ctx.font = `400 40px ${BODY}`;
        ctx.globalAlpha = 0.8;
        ctx.fillText(`number ${id}`, w / 2, HH * 0.78, w - 24);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    });
  }

  /** Where each tile stands. */
  function layout(widths) {
    const total = widths.reduce((a, b) => a + b, 0) + GAP * (widths.length - 1);
    if (!tall) {
      let x = -total / 2;
      return widths.map((w) => {
        const a = (x + w / 2) / ARC;
        x += w + GAP;
        return { at: new Vector3(Math.sin(a) * ARC, base, Math.cos(a) * ARC), yaw: a };
      });
    }
    // Rows, for a tall screen.
    const room = 1.75;
    const rows = [[]];
    let used = 0;
    widths.forEach((w, i) => {
      if (used + w > room && rows.at(-1).length) {
        rows.push([]);
        used = 0;
      }
      rows.at(-1).push(i);
      used += w + GAP;
    });
    const out = [];
    rows.forEach((row, r) => {
      const wide = row.reduce((s, i) => s + widths[i] + GAP, -GAP);
      let x = -wide / 2;
      for (const i of row) {
        out[i] = { at: new Vector3(x + widths[i] / 2, base + (rows.length - 1 - r) * (H + 0.05), ARC), yaw: 0 };
        x += widths[i] + GAP;
      }
    });
    return out;
  }

  return {
    root,
    tiles,
    /** Tall screens wrap it into rows. */
    setTall(on) {
      tall = on;
    },
    set base(y) {
      base = y;
    },
    /**
     * Shows `words`: [{ text, state: ''|'start'|'picked'|'empty'|'new', weight 0..1, color, id }].
     * `instant` puts them there without a glide.
     */
    show(words, { instant = false } = {}) {
      const widths = words.map((w) => (w.hidden ? 0 : w.id == null ? wordWidth(w.text) : Math.max(0.2, wordWidth(w.text))));
      const places = layout(widths);
      for (let i = 0; i < Math.max(words.length, tiles.length); i++) {
        const t = i < MAX ? tile(i) : null;
        if (!t) break;
        const w = words[i];
        t.sign.mesh.setEnabled(!!w && !w.hidden);
        if (!w) continue;
        if (w.hidden) {
          t.to.copyFrom(places[i].at);
          t.w = 0;
          continue;
        }
        const fresh = i >= shown.length || instant;
        t.w = widths[i];
        t.sign.mesh.scaling.x = t.w / 0.5;
        t.to.copyFrom(places[i].at);
        t.yawTo = places[i].yaw;
        t.liftTo = w.state === 'picked' ? 0.03 : 0;
        if (fresh) {
          t.at.copyFrom(t.to);
          t.yaw = t.yawTo;
          if (!instant) t.lift = 0.25;
        }
        paint(t, { text: w.text, state: w.state ?? '', weight: w.weight ?? 0, id: w.id ?? null, color: w.color ?? AMBER });
      }
      shown = words;
    },
    get words() {
      return shown;
    },
    /** The middle of a tile's top (or bottom) edge, in the world. */
    top: (i) => tiles[i].to.add(new Vector3(0, H / 2 + (tiles[i].liftTo ?? 0), 0)),
    middle: (i) => tiles[i].to.clone(),
    width: (i) => tiles[i].w,
    tick(dt) {
      const k = Math.min(1, dt * 9);
      shown.forEach((_, i) => {
        const t = tiles[i];
        if (!t) return;
        Vector3.LerpToRef(t.at, t.to, k, t.at);
        t.yaw += (t.yawTo - t.yaw) * k;
        t.lift += (t.liftTo - t.lift) * k;
        t.sign.mesh.position.set(t.at.x, t.at.y + t.lift, t.at.z);
        t.sign.mesh.rotation.y = t.yaw;
      });
    },
    setEnabled: (on) => root.setEnabled(on),
  };
}
export const TILE_H = H;
export const PIXELS = PX;

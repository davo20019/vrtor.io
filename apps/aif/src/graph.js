// Neurons, wired up: the one neuron of step 2 and the network of step 5, as lit wires and balls.
// What goes in is on the left and the answer on the right. A wire's thickness is how big its dial is;
// amber pulls towards "orange", blue pushes away. In the network each neuron in the middle shows a
// small picture of what it says for every fruit there could be: the line it draws.
import { TransformNode, Vector3 } from '@babylonjs/core';
import { createSolids, createSprites, createThreads, glowTexture, makeLabel, makeSign, orbSource } from './fx.js';
import { MINUS, MIST, PAPER, PLUS, clamp, mixRgb, rgb } from './theme.js';
import { HUE_RANGE_WIDE, SIZE_RANGE, skinColor } from './data.js';
import { forward, networkInputs, sigmoid } from './model.js';

const APPLE = [0.9, 0.28, 0.3];
const ORANGE = [1, 0.6, 0.12];
const TILE = 0.17;

export function createGraph(scene) {
  const root = new TransformNode('graph', scene);
  const wires = createThreads(scene, 'wires', 24);
  const balls = createSolids(scene, 'graph-balls', orbSource(scene, 'graph-balls', 20), 3);
  const glow = createSprites(scene, 'graph-glow', glowTexture(scene), 3);
  const label = (o) => {
    const l = makeLabel(scene, '', { px: 384, ...o });
    l.mesh.parent = root;
    return l;
  };
  const ins = [label({ w: 0.44, h: 0.1, size: 0.7 }), label({ w: 0.44, h: 0.1, size: 0.7 })];
  const times = [label({ w: 0.26, h: 0.08, size: 0.85 }), label({ w: 0.26, h: 0.08, size: 0.85 })];
  const answer = label({ w: 0.5, h: 0.14, size: 0.75 });
  const sum = label({ w: 0.5, h: 0.08, size: 0.72, color: MIST });
  const tiles = Array.from({ length: 6 }, (_, i) => {
    const s = makeSign(scene, `neuron-tile-${i}`, { w: TILE, h: TILE, px: 96 });
    s.mesh.parent = root;
    return s;
  });
  const C = new Vector3(0, 1.45, 2.1);
  let on = true;
  const at = (x, y) => C.add(new Vector3(x, y, 0));

  function wire(list, a, b, w, flow) {
    list.push({ from: a, to: b, ctrl: Vector3.Center(a, b), color: rgb(w >= 0 ? PLUS : MINUS), power: 0.3 + 0.75 * clamp(Math.abs(flow)), width: 0.008 + 0.045 * clamp(Math.abs(w) / 6), speed: 0.25 + 0.6 * clamp(Math.abs(flow)) });
  }
  function ball(i, p, size, c, lit) {
    balls.place(i, p, size);
    balls.paint(i, c, lit);
    glow.at(i, p, size * (2 + 1.6 * lit));
    glow.paint(i, c, 0.2 + 0.5 * lit);
  }
  /** The picture on a hidden neuron: what it says for every size and colour. */
  function picture(s, f) {
    s.draw((ctx, W, H) => {
      const N = 14;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(2, 2, W - 4, H - 4, 14);
      ctx.clip();
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const v = f(SIZE_RANGE[0] + ((i + 0.5) / N) * (SIZE_RANGE[1] - SIZE_RANGE[0]), HUE_RANGE_WIDE[1] - ((j + 0.5) / N) * (HUE_RANGE_WIDE[1] - HUE_RANGE_WIDE[0]));
        const c = mixRgb([0.08, 0.12, 0.24], [0.85, 0.92, 1], v);
        ctx.fillStyle = `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;
        ctx.fillRect((i * W) / N, (j * H) / N, W / N + 1, H / N + 1);
      }
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(3, 3, W - 6, H - 6, 14);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(170,200,255,0.85)';
      ctx.stroke();
    });
  }
  const says = (p) => {
    const orange = p >= 0.5;
    answer.set(`${orange ? 'orange' : 'apple'} ${Math.round((orange ? p : 1 - p) * 100)}%`, orange ? '#ffc98a' : '#ff9a9a');
  };

  return {
    root,
    center: C,
    /** One neuron, shown a fruit: `x` its two inputs. */
    neuron({ w, x, fruit }) {
      const a = at(-0.62, 0.2);
      const b = at(-0.62, -0.2);
      const o = at(0.5, 0);
      const z = w[0] * x[0] + w[1] * x[1];
      const p = sigmoid(z);
      const list = [];
      wire(list, a, o, w[0], (w[0] * x[0]) / 4);
      wire(list, b, o, w[1], (w[1] * x[1]) / 4);
      wires.set(list);
      ball(0, a, 0.11, [0.62, 0.74, 1], 0.5);
      ball(1, b, 0.11, skinColor(fruit), 0.75);
      ball(2, o, 0.23, mixRgb(APPLE, ORANGE, p), 0.35 + Math.abs(p - 0.5) * 1.2);
      balls.count(3);
      balls.flush();
      glow.flush();
      const sign = (v) => v.toFixed(1).replace('-', '−');
      ins[0].set(`size ${sign(x[0])}`);
      ins[1].set(`colour ${sign(x[1])}`);
      ins.forEach((l, i) => l.mesh.position.copyFrom((i ? b : a).add(new Vector3(0, i ? -0.11 : 0.11, 0))));
      times.forEach((l, i) => {
        l.mesh.setEnabled(on);
        l.set(`× ${sign(w[i])}`, w[i] >= 0 ? '#ffd27a' : '#9cc0ff');
        l.mesh.position.copyFrom(at(-0.02, i ? -0.17 : 0.17));
      });
      says(p);
      answer.mesh.position.copyFrom(o.add(new Vector3(0, 0.22, 0)));
      sum.mesh.setEnabled(on);
      sum.set(`adds up to ${sign(z)}`);
      sum.mesh.position.copyFrom(o.add(new Vector3(0, -0.19, 0)));
      tiles.forEach((t) => t.mesh.setEnabled(false));
    },
    /** The network; `fruit` is one to show it, or null. */
    network(net, fruit = null) {
      const h = net.hidden;
      const gap = Math.min(0.24, 1.1 / Math.max(1, h));
      const a = at(-0.82, 0.2);
      const b = at(-0.82, -0.2);
      const o = at(0.72, 0);
      const x = fruit ? networkInputs(fruit) : null;
      const r = x ? forward(net, x) : null;
      const list = [];
      for (let i = 0; i < h; i++) {
        const y = ((h - 1) / 2 - i) * gap;
        const left = at(-TILE / 2 - 0.005, y);
        const right = at(TILE / 2 + 0.005, y);
        wire(list, a, left, net.w1[i][0], x ? (net.w1[i][0] * x[0]) / 4 : 0.2);
        wire(list, b, left, net.w1[i][1], x ? (net.w1[i][1] * x[1]) / 4 : 0.2);
        wire(list, right, o, net.w2[i], r ? (net.w2[i] * r.hidden[i]) / 4 : 0.2);
        tiles[i].mesh.position.copyFrom(at(0, y));
        tiles[i].mesh.scaling.setAll(Math.min(1, (gap - 0.02) / TILE));
      }
      wires.set(list);
      ball(0, a, 0.11, [0.62, 0.74, 1], 0.5);
      ball(1, b, 0.11, fruit ? skinColor(fruit) : [0.62, 0.74, 1], 0.6);
      ball(2, o, 0.23, r ? mixRgb(APPLE, ORANGE, r.out) : [0.5, 0.58, 0.8], r ? 0.35 + Math.abs(r.out - 0.5) * 1.2 : 0.2);
      balls.count(3);
      balls.flush();
      glow.flush();
      ins[0].set('size', PAPER);
      ins[1].set('colour', PAPER);
      ins.forEach((l, i) => l.mesh.position.copyFrom((i ? b : a).add(new Vector3(0, i ? -0.11 : 0.11, 0))));
      for (const l of [...times, sum]) l.mesh.setEnabled(false);
      if (r) says(r.out);
      else answer.set('apple or orange?', PAPER);
      answer.mesh.position.copyFrom(o.add(new Vector3(0, 0.22, 0)));
      tiles.forEach((t, i) => t.mesh.setEnabled(on && i < h));
    },
    /** Redraws the little pictures (the weights changed). */
    pictures(net) {
      for (let i = 0; i < net.hidden; i++) picture(tiles[i], (size, hue) => {
        const x = networkInputs({ size, hue });
        return sigmoid(net.w1[i][0] * x[0] + net.w1[i][1] * x[1] + net.b1[i]);
      });
    },
    tick: (dt) => wires.tick(dt),
    setEnabled(v) {
      on = v;
      root.setEnabled(v);
      wires.setEnabled(v);
      balls.setEnabled(v);
      glow.setEnabled(v);
    },
  };
}

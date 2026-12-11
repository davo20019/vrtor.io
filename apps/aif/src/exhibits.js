// What stands on the stage inside the transformer, one exhibit a step. Every number shown is one the
// model really worked out for the sentence in front of you (mind.js).
import { Constants, Material, Mesh, Quaternion, ShaderMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { cellSource, createSolids, createSprites, createThreads, glowTexture, makeLabel, orbSource, wordAtlas } from './fx.js';
import { ARC } from './sentence.js';
import { AMBER, AQUA, BODY, CORAL, HEADS, KINDS, MINUS, MIST, PAPER, PLUS, clamp, ease, mixRgb, rgb } from './theme.js';

const UP = Vector3.Up();
const DARK = [0.07, 0.1, 0.18];
/** A point on the sentence's arc: `x` metres along it, at height y. */
export const onArc = (x, y, r = ARC) => new Vector3(Math.sin(x / r) * r, y, Math.cos(x / r) * r);

// ---------------------------------------------------------------- the next word: pillars of light

export function createChooser(scene) {
  const N = 6;
  const root = new TransformNode('chooser', scene);
  const bars = createSolids(scene, 'pillars', cellSource(scene, 'pillars'), N + 1);
  const glow = createSprites(scene, 'pillar-glow', glowTexture(scene), N);
  const at = { x: 0, y: 1.42, z: 2.5 };
  const MAX = 1.0;
  let pitch = 0.5;
  const items = Array.from({ length: N }, (_, i) => {
    const word = makeLabel(scene, '', { w: 0.48, h: 0.14, size: 0.74, px: 384 });
    const pct = makeLabel(scene, '', { w: 0.42, h: 0.12, size: 0.72, px: 256, color: '#ffd27a' });
    for (const s of [word, pct]) {
      s.mesh.parent = root;
      s.mesh.isPickable = true;
      s.mesh.metadata = { choice: i };
    }
    return { word, pct, h: 0.01, to: 0.01, on: false, hot: 0 };
  });
  let list = [];
  let hover = -1;
  const place = (i) => at.x + (i - (N - 1) / 2) * pitch;
  function draw() {
    for (let i = 0; i < N; i++) {
      const it = items[i];
      const x = place(i);
      const lit = hover === i ? 1 : 0;
      bars.place(i, new Vector3(x, at.y + it.h / 2, at.z), it.on ? [0.2, it.h, 0.2] : 0.0001);
      bars.paint(i, i === 0 ? rgb(AMBER) : mixRgb(rgb(AMBER), [0.42, 0.5, 0.75], clamp(0.35 + i * 0.12)), 0.35 + 0.5 * lit + (i === 0 ? 0.25 : 0));
      glow.at(i, new Vector3(x, at.y + it.h, at.z - 0.05), it.on ? 0.5 : 0);
      glow.paint(i, rgb(AMBER), it.on ? 0.1 + 0.4 * it.h : 0);
      it.pct.mesh.position.set(x, at.y + it.h + 0.085, at.z - 0.02);
      it.word.mesh.position.set(x, at.y - 0.1, at.z - 0.13);
    }
    bars.place(N, new Vector3(at.x, at.y - 0.008, at.z), [pitch * N, 0.012, 0.3]);
    bars.paint(N, [0.3, 0.38, 0.6], 0.5);
    bars.count(N + 1);
    bars.flush();
    glow.flush();
  }
  return {
    root,
    set(next) {
      list = next;
      // The tallest pillar is always tall: the numbers on top say what each is worth.
      const best = Math.max(0.35, next[0]?.p ?? 1);
      items.forEach((it, i) => {
        const n = next[i];
        it.on = !!n;
        it.word.mesh.setEnabled(it.on);
        it.pct.mesh.setEnabled(it.on);
        if (!n) return;
        it.to = Math.max(0.008, (n.p / best) * MAX);
        it.word.set(n.word, i === 0 ? '#ffd27a' : PAPER);
        it.pct.set(n.p >= 0.995 ? '100%' : n.p < 0.01 ? 'under 1%' : `${Math.round(n.p * 100)}%`);
      });
    },
    pitch(p) {
      pitch = p;
    },
    hover: (i) => (hover = i ?? -1),
    get list() {
      return list;
    },
    meshes: items.flatMap((it) => [it.word.mesh, it.pct.mesh]),
    /** Which pillar a ray meets, if any. */
    pick(ray) {
      const t = (at.z - ray.origin.z) / ray.direction.z;
      if (!(t > 0)) return -1;
      const p = ray.origin.add(ray.direction.scale(t));
      const i = Math.round((p.x - at.x) / pitch + (N - 1) / 2);
      return i >= 0 && i < list.length && Math.abs(p.x - place(i)) < pitch * 0.45 && p.y > at.y - 0.16 && p.y < at.y + items[i].h + 0.16 ? i : -1;
    },
    tick(dt) {
      for (const it of items) it.h += (it.to - it.h) * Math.min(1, dt * 7);
      draw();
    },
    setEnabled(on) {
      root.setEnabled(on);
      bars.setEnabled(on);
      glow.setEnabled(on);
      if (on) for (const it of items) it.h = 0.01;
    },
  };
}

// ---------------------------------------------------------------- words as numbers: columns of cells

export function createColumns(scene) {
  const MAXW = 24;
  const D = 48;
  const ACROSS = 3;
  const PITCH = 0.05;
  const SIZE = 0.042;
  const cells = createSolids(scene, 'cells', cellSource(scene, 'cells'), MAXW * D);
  let cols = []; // { at, yaw, values, scale }
  let grow = 0;
  const q = new Quaternion();
  const p = new Vector3();
  function draw() {
    let k = 0;
    for (const c of cols) {
      Quaternion.RotationAxisToRef(UP, c.yaw, q);
      const cos = Math.cos(c.yaw);
      const sin = Math.sin(c.yaw);
      for (let i = 0; i < D; i++) {
        const v = c.values[i];
        const row = Math.floor(i / ACROSS);
        const g = ease(clamp(grow * 2.2 - row * 0.1));
        const s = c.scale;
        const x = ((i % ACROSS) - (ACROSS - 1) / 2) * PITCH * s;
        const a = Math.abs(v);
        const deep = (0.012 + 0.07 * a) * s;
        p.set(c.at.x + x * cos - sin * deep * 0.5, c.at.y + (row + 0.5) * PITCH * s, c.at.z - x * sin - cos * deep * 0.5);
        cells.place(k, p, g > 0.01 ? [SIZE * s * g, SIZE * s * g, deep * g] : 0.0001, q);
        cells.paint(k, mixRgb(DARK, rgb(v >= 0 ? PLUS : MINUS), 0.12 + 0.88 * Math.sqrt(a)), 0.2 + 0.8 * a);
        k++;
      }
    }
    cells.count(k);
    cells.flush();
  }
  return {
    HEIGHT: (D / ACROSS) * PITCH,
    /** [{ at (the foot of the column), yaw, values (48 numbers), scale }] */
    set(list, { again = false } = {}) {
      let big = 1e-6;
      for (const c of list) for (const v of c.values) big = Math.max(big, Math.abs(v));
      cols = list.slice(0, MAXW).map((c) => ({ ...c, scale: c.scale ?? 1, values: Float32Array.from(c.values, (v) => clamp(v / (big * 0.75), -1, 1)) }));
      if (again) grow = 0;
      draw();
    },
    tick(dt) {
      if (grow >= 1) return;
      grow = Math.min(1, grow + dt * 0.9);
      draw();
    },
    setEnabled(on) {
      cells.setEnabled(on);
      if (on) grow = 0;
    },
  };
}

// ---------------------------------------------------------------- the map of words: the sky, or close enough to touch

export function createStars(scene, mind) {
  const { words, kinds, info, steps } = mind;
  const n = words.length;
  const dots = createSprites(scene, 'stars', glowTexture(scene), n);
  const atlas = wordAtlas(scene, words);
  const names = createSprites(scene, 'star-names', atlas.tex, n, { aspect: atlas.aspect });
  const links = createThreads(scene, 'star-links', 8);
  const tints = words.map((w, i) => rgb(KINDS[kinds[i]][1]));
  words.forEach((_, i) => names.cell(i, atlas.cell(i)));
  const final = steps.at(-1);
  const unit = new Float32Array(n * 3); // each word's place on the map now
  const from = new Float32Array(n * 3);
  const to = new Float32Array(n * 3);
  const setMap = (a, step) => info.maps[step].forEach((p, i) => a.set(p, (i + 1) * 3));
  setMap(unit, final);
  let morph = 1;
  let near = 0; // 0 the sky, 1 the map in front of you
  let nearTo = 0;
  let spin = 0;
  let turn = true;
  let picked = -1;
  let hover = -1;
  let around = [];
  let spinTo = null; // turning to bring a picked word to the front
  let bright = 0.5; // how strongly the web between the words shows
  let center = new Vector3(0, 1.75, 2.5);
  let radius = 1.05;
  const at = new Vector3();
  const world = Array.from({ length: n }, () => new Vector3());
  // A web of fine lines from each word to the three nearest it.
  const pairs = [];
  const seen = new Set();
  for (let i = 1; i < n; i++) for (const [j] of mind.net.nearest(i, 3)) {
    const key = i < j ? `${i}.${j}` : `${j}.${i}`;
    if (j > 0 && !seen.has(key)) {
      seen.add(key);
      pairs.push([i, j]);
    }
  }
  const web = new Mesh('star-web', scene);
  const webAt = new Float32Array(pairs.length * 6);
  web.setVerticesData('position', webAt, true, 3);
  web.setVerticesData('color', pairs.flatMap(([i, j]) => [...tints[i], 1, ...tints[j], 1]), false, 4);
  web.setIndices(pairs.flatMap((_, k) => [k * 2, k * 2 + 1]));
  web.material = new ShaderMaterial('star-web', scene, { vertexSource: 'precision highp float; attribute vec3 position; attribute vec4 color; uniform mat4 viewProjection; varying vec3 vC; void main() { vC = color.rgb; gl_Position = viewProjection * vec4(position, 1.); }', fragmentSource: 'precision highp float; varying vec3 vC; uniform float fade; void main() { gl_FragColor = vec4(vC * fade, 1.); }' }, { attributes: ['position', 'color'], uniforms: ['viewProjection', 'fade'], needAlphaBlending: true });
  Object.assign(web.material, { fillMode: Material.LineListDrawMode, alphaMode: Constants.ALPHA_ADD, disableDepthWrite: true, backFaceCulling: false });
  web.isPickable = false;
  web.alwaysSelectAsActiveMesh = true;
  web.doNotSyncBoundingInfo = true;
  // Drawn before anything else see-through, so a sign in front of the sky covers it.
  for (const m of [web, dots.mesh, names.mesh]) m.alphaIndex = 0;
  function place() {
    const k = radius / 1.05;
    const lit = [];
    const e = ease(near);
    const c = Math.cos(spin);
    const s = Math.sin(spin);
    for (let i = 1; i < n; i++) {
      const ux = unit[i * 3];
      const uy = unit[i * 3 + 1];
      const uz = unit[i * 3 + 2];
      const x = ux * c + uz * s;
      const z = -ux * s + uz * c;
      // The sky: the same directions, far off and lifted above the horizon.
      const l = Math.hypot(x, uy, z) || 1;
      const far = 24 + 12 * l;
      const sx = (x / l) * far;
      const sy = (Math.abs(uy / l) * 0.75 + 0.1) * far;
      const sz = (z / l) * far;
      at.set(sx + (center.x + x * radius - sx) * e, sy + (center.y + uy * radius * 0.86 - sy) * e, sz + (center.z + z * radius * 0.86 - sz) * e);
      world[i].copyFrom(at);
      const little = kinds[i] === 'little';
      const on = i === picked || i === hover || around.includes(i);
      const dim = picked >= 0 && !on ? 0.38 : 1;
      dots.at(i, at, 1.05 * (1 - e) + (on ? 0.2 : little ? 0.08 : 0.13) * k * e);
      dots.paint(i, tints[i], e > 0.5 ? dim : 1);
      const size = 0.75 * (1 - e) + (on ? 0.085 : little ? 0.05 : 0.066) * k * e;
      at.y -= 0.5 * (1 - e) + (on ? 0.075 : 0.05) * k * e;
      if (on && e > 0.5) lit.push([i, at.clone(), size]);
      names.at(i, at, size);
      names.paint(i, on ? mixRgb(tints[i], [1, 1, 1], 0.55) : mixRgb(tints[i], [1, 1, 1], 0.25), (0.3 * (1 - e) + (little ? 0.5 : 1) * e) * (e > 0.5 ? dim : 1));
    }
    // The lit words' names keep clear of each other.
    lit.sort((a, b) => b[1].y - a[1].y);
    lit.forEach(([i, p, size], m) => {
      for (let o = 0; o < m; o++) {
        const q = lit[o][1];
        if (Math.abs(p.x - q.x) < size * 1.9 && q.y - p.y < size * 0.62) p.y = q.y - size * 0.62;
      }
      names.at(i, p, size);
    });
    dots.flush();
    names.flush();
    web.setEnabled(e > 0.02);
    if (e > 0.02) {
      pairs.forEach(([i, j], m) => {
        world[i].toArray(webAt, m * 6);
        world[j].toArray(webAt, m * 6 + 3);
      });
      web.updateVerticesData('position', webAt);
      web.material.setFloat('fade', e * bright * (picked >= 0 ? 0.45 : 1));
    }
  }
  function link() {
    if (picked < 0 || near < 0.5) return links.set([]);
    links.set(around.map((i, k) => ({ from: world[picked], to: world[i], color: mixRgb(tints[picked], [1, 1, 1], 0.2), power: 0.9 - k * 0.1, width: 0.011 * (radius / 1.05), speed: 0.4 })));
  }
  return {
    world,
    /** 'sky', or 'map' at `where` with radius r. */
    mode(m, where = null, r = null, web_ = 0.22) {
      bright = web_;
      nearTo = m === 'map' ? 1 : 0;
      if (where) center = where;
      if (r) radius = r;
      if (m !== 'map') {
        picked = -1;
        around = [];
        spinTo = null;
      }
    },
    jump() {
      near = nearTo;
    },
    spin: (on) => (turn = on),
    /** The map as it was at `step` of training. */
    morph(step) {
      from.set(unit);
      setMap(to, step);
      morph = 0;
    },
    pick(id) {
      picked = id;
      around = id >= 0 ? mind.net.nearest(id, 5).map(([w]) => w) : [];
      if (id >= 0) spinTo = Math.atan2(-unit[id * 3], unit[id * 3 + 2]) + Math.PI - 0.35;
    },
    hover: (id) => (hover = id),
    get picked() {
      return picked;
    },
    /** The word nearest a ray (within about 3 degrees), or -1. */
    under(ray) {
      if (near < 0.8) return -1;
      let best = -1;
      let bestCos = Math.cos(0.05);
      for (let i = 1; i < n; i++) {
        const v = world[i].subtract(ray.origin);
        v.y -= 0.02;
        const d = v.length();
        if (d < 0.05) continue;
        const cos = Vector3.Dot(v, ray.direction) / d;
        if (cos > bestCos) {
          bestCos = cos;
          best = i;
        }
      }
      return best;
    },
    tick(dt) {
      const moving = Math.abs(near - nearTo) > 0.001 || morph < 1;
      near += clamp(nearTo - near, -dt * 0.8, dt * 0.8);
      if (morph < 1) {
        morph = Math.min(1, morph + dt * 0.9);
        const e = ease(morph);
        for (let i = 0; i < unit.length; i++) unit[i] = from[i] + (to[i] - from[i]) * e;
      }
      if (picked >= 0 && spinTo != null) spin += Math.atan2(Math.sin(spinTo - spin), Math.cos(spinTo - spin)) * (1 - Math.exp(-dt * 3));
      if (turn && picked < 0 && hover < 0) spin += dt * (near > 0.5 ? 0.07 : 0.004);
      if (moving || near > 0.5 || turn) {
        place();
        link();
      }
      links.tick(dt);
    },
  };
}

// ---------------------------------------------------------------- attention: threads from word to word

export function createAttention(scene) {
  const threads = createThreads(scene, 'attention', 96);
  const tags = Array.from({ length: 4 }, () => {
    const s = makeLabel(scene, '', { w: 0.2, h: 0.075, size: 0.85, px: 192, color: '#ffd27a' });
    s.mesh.setEnabled(false);
    return s;
  });
  let grown = 1;
  /** The thread from word j to word i: up from j's tile, over, and down on i's. */
  function bow(sentence, j, i, lift = 1) {
    const from = sentence.top(j).add(new Vector3(0, 0.012, 0));
    const to = sentence.top(i).add(new Vector3(0, 0.012, 0));
    const d = Vector3.Distance(from, to);
    if (i === j) {
      to.x += 0.03;
      from.x -= 0.03;
    }
    const ctrl = Vector3.Center(from, to);
    // Keep to the arc the words stand on, rather than cutting the corner towards you.
    const flat = Math.hypot(ctrl.x, ctrl.z);
    if (flat > 0.1 && Math.abs(from.x - to.x) > 0.3) {
      const k = (ARC + 0.1 * d) / flat;
      ctrl.x *= 1 + (k - 1) * 1.6;
      ctrl.z *= 1 + (k - 1) * 1.6;
    }
    ctrl.y += (0.22 + 0.42 * d) * lift;
    return { from, to, ctrl };
  }
  return {
    bow,
    /** `weights[j]`: how much word `i` looks at each word. Words under 4% get no thread. */
    show(sentence, i, weights, colorHex, { again = true, all = null, off = false } = {}) {
      const c = rgb(colorHex);
      const list = [];
      const n = weights.length;
      const order = [...weights].map((w, j) => [j, w]).sort((a, b) => b[1] - a[1]);
      for (const [j, w] of order) {
        if (w < 0.04) continue;
        list.push({ ...bow(sentence, j, i), color: off ? [0.4, 0.45, 0.6] : c, power: off ? 0.15 : 0.25 + 1.05 * w, width: 0.008 + 0.034 * w, speed: off ? 0 : 0.55, phase: j * 0.31 });
      }
      // What the other words look at, faintly: the one each looks at most.
      if (all && !off) for (let a = 2; a < n && list.length < 96; a++) {
        if (a === i) continue;
        const [j, w] = [...all.subarray(a * n, a * n + n)].reduce((best, v, k) => (v > best[1] ? [k, v] : best), [0, 0]);
        if (j > 0 && j !== a && w > 0.2) list.push({ ...bow(sentence, j, a), color: mixRgb(c, [0.4, 0.5, 0.8], 0.45), power: 0.1 + 0.2 * w, width: 0.009, speed: 0.25, phase: a * 0.23 });
      }
      threads.set(list);
      tags.forEach((t, k) => {
        const o = order[k];
        const on = !off && !!o && o[1] >= 0.08;
        t.mesh.setEnabled(on);
        if (!on) return;
        t.set(`${Math.round(o[1] * 100)}%`);
        t.mesh.position.copyFrom(sentence.middle(o[0]).add(new Vector3(0, -0.125, 0)));
        t.mesh.rotation.y = Math.atan2(t.mesh.position.x, t.mesh.position.z);
      });
      if (again) grown = 0;
      threads.draw(grown);
    },
    tick(dt) {
      threads.tick(dt);
      if (grown < 1) {
        grown = Math.min(1, grown + dt * 1.7);
        threads.draw(ease(grown));
      }
    },
    setEnabled(on) {
      threads.setEnabled(on);
      if (!on) for (const t of tags) t.mesh.setEnabled(false);
    },
  };
}

// ---------------------------------------------------------------- the neurons: a wall of lights

export function createNeurons(scene, mind) {
  const COLS = 24;
  const ROWS = 8;
  const N = COLS * ROWS;
  const orbs = createSolids(scene, 'neurons', orbSource(scene, 'neurons', 8), N);
  const halo = createSprites(scene, 'neuron-glow', glowTexture(scene), N);
  const threads = createThreads(scene, 'neuron-threads', 8);
  const tag = makeLabel(scene, '', { w: 2.2, h: 0.16, size: 0.62, px: 1400 });
  tag.mesh.setEnabled(false);
  const places = [];
  let pitch = 0.088;
  let base = 1.5;
  function arrange(p = 0.112, y = 1.36) {
    pitch = p;
    base = y;
    for (let i = 0; i < N; i++) places[i] = onArc(((i % COLS) - (COLS - 1) / 2) * pitch, base + (ROWS - 1 - Math.floor(i / COLS)) * pitch, 2.6);
  }
  arrange();
  const now = new Float32Array(N);
  const to = new Float32Array(N);
  let picked = -1;
  let hover = -1;
  let layer = 0;
  // A neuron whose favourite words are nearly all of one kind can be given a name; most can't.
  const clear = mind.info.neurons.map((l) => l.map((nr) => {
    const ks = nr.slice(2).map((w) => mind.kinds[w]);
    if (ks.length < 4) return null;
    const count = {};
    for (const k of ks) count[k] = (count[k] ?? 0) + 1;
    const [k, c] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    return c >= ks.length - 1 && k !== 'little' ? k : null;
  }));
  const tint = (i) => (clear[layer][i] ? rgb(KINDS[clear[layer][i]][1]) : [0.62, 0.74, 1]);
  function draw() {
    for (let i = 0; i < N; i++) {
      const a = now[i];
      const on = i === picked || i === hover;
      orbs.place(i, places[i], pitch * (0.42 + 0.4 * a + (on ? 0.25 : 0)));
      orbs.paint(i, mixRgb([0.4, 0.52, 0.9], tint(i), on ? 1 : 0.06 + 0.94 * a), on ? 1 : 0.4 + 0.6 * a);
      halo.at(i, places[i], pitch * (a > 0.02 || on ? 2.6 : 0));
      halo.paint(i, tint(i), on ? 0.8 : 0.75 * a);
    }
    orbs.count(N);
    orbs.flush();
    halo.flush();
  }
  return {
    arrange,
    clear,
    get layer() {
      return layer;
    },
    /** How strongly each neuron of `l` fires for one word (192 numbers), and where that word stands. */
    show(l, fired, at) {
      layer = l;
      const order = [...fired].map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]);
      const big = Math.max(1e-6, order[0][1]);
      for (let i = 0; i < N; i++) to[i] = fired[i] <= 0 ? 0 : clamp(0.12 + 0.88 * (fired[i] / big));
      threads.set(order.slice(0, 5).filter(([, v]) => v > 0).map(([i, v]) => ({ from: at, to: places[i], ctrl: Vector3.Center(at, places[i]).add(new Vector3(0, -0.04, -0.25)), color: tint(i), power: 0.3 + 0.6 * (v / big), width: 0.012, speed: 0.7 })));
    },
    pick(i) {
      picked = i;
      tag.mesh.setEnabled(i >= 0);
      if (i < 0) return;
      const nr = mind.info.neurons[layer][i];
      const words = nr.slice(2).map((w) => mind.words[w]);
      tag.set(words.length ? `lights up for: ${words.join(', ')}` : 'hardly ever lights up', clear[layer][i] ? KINDS[clear[layer][i]][1] : PAPER);
      tag.mesh.position.set(0, base + ROWS * pitch + 0.1, 2.5);
    },
    get picked() {
      return picked;
    },
    hover: (i) => (hover = i),
    /** The strongest neuron lit now that has a clear subject, or just the strongest. */
    best(fired = to) {
      const order = [...fired].map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0);
      return (order.find(([i, v]) => clear[layer][i] && v > 0.3 * order[0][1]) ?? order[0] ?? [-1])[0];
    },
    under(ray) {
      let best = -1;
      let bestCos = Math.cos(0.03);
      places.forEach((p, i) => {
        const v = p.subtract(ray.origin);
        const cos = Vector3.Dot(v, ray.direction) / v.length();
        if (cos > bestCos) {
          bestCos = cos;
          best = i;
        }
      });
      return best;
    },
    tick(dt) {
      threads.tick(dt);
      for (let i = 0; i < N; i++) now[i] += (to[i] - now[i]) * Math.min(1, dt * 6);
      draw();
    },
    setEnabled(on) {
      orbs.setEnabled(on);
      halo.setEnabled(on);
      threads.setEnabled(on);
      if (!on) {
        tag.mesh.setEnabled(false);
        picked = -1;
      }
    },
  };
}

// ---------------------------------------------------------------- the layers: the sentence climbing three floors

export function createTower(scene, mind) {
  const L = mind.shape.layers;
  const threads = createThreads(scene, 'tower', 160);
  const rungs = createThreads(scene, 'tower-floors', 8);
  const knots = createSolids(scene, 'tower-knots', orbSource(scene, 'tower-knots', 8), 24 * L);
  const guesses = Array.from({ length: L }, () => makeLabel(scene, '', { w: 0.52, h: 0.2, size: 0.8, px: 512 }));
  const floorNames = Array.from({ length: L }, (_, l) => makeLabel(scene, `Layer ${l + 1}`, { w: 0.3, h: 0.08, size: 0.7, px: 256, color: MIST }));
  const FIRST = 0.36;
  const STEP = 0.43;
  const above = (l) => FIRST + l * STEP;
  let grown = 1;
  let at = 0;
  const colors = [rgb(AQUA), rgb(CORAL), rgb(AMBER)];
  return {
    height: above(L - 1) + 0.3,
    show(sentence, attention, focus, guess, { again = true } = {}) {
      const r = mind.result;
      const list = [];
      const n = r.n;
      let k = 0;
      at = focus;
      const foot = (i) => sentence.top(i).add(new Vector3(0, 0.01, 0));
      for (let i = 0; i < n; i++) {
        const f = foot(i);
        list.push({ from: f, to: f.add(new Vector3(0, above(L - 1) + 0.2, 0)), color: i === focus ? rgb(AMBER) : [0.36, 0.48, 0.85], power: i === focus ? 1 : 0.6, width: i === focus ? 0.024 : 0.013, speed: 0.5, phase: 0 });
        for (let l = 0; l < L; l++) {
          let s = 0;
          for (let m = 0; m < mind.shape.neurons; m++) s += r.neurons[l][i * mind.shape.neurons + m];
          knots.place(k, f.add(new Vector3(0, above(l), 0)), i === focus ? 0.062 : 0.04);
          knots.paint(k++, i === focus ? rgb(AMBER) : [0.55, 0.68, 1], i === focus ? 0.9 : 0.45);
        }
      }
      knots.count(k);
      knots.flush();
      // On each floor, what looks at what: every head's together, the strong ones only.
      for (let l = 0; l < L; l++) {
        for (let i = 0; i < n; i++) {
          for (let j = 1; j < i; j++) {
            let w = 0;
            let best = 0;
            for (let h = 0; h < mind.shape.heads; h++) {
              const a = r.attention[l][h][i * n + j];
              if (a > w) {
                w = a;
                best = h;
              }
            }
            if (w < (i === focus ? 0.3 : 0.72) || list.length >= 156) continue;
            const b = attention.bow(sentence, j, i, 0.4);
            const y = new Vector3(0, above(l), 0);
            list.push({ from: b.from.add(y), to: b.to.add(y), ctrl: b.ctrl.add(y), color: i === focus ? rgb(HEADS[best]) : mixRgb(rgb(HEADS[best]), DARK, 0.45), power: i === focus ? w : w * 0.4, width: i === focus ? 0.022 : 0.011, speed: 0.6 });
          }
        }
      }
      threads.set(list);
      const a = foot(0);
      const z = foot(n - 1);
      const m = a.x < -0.2 ? onArc(0, a.y) : Vector3.Center(a, z);
      rungs.set(Array.from({ length: L }, (_, l) => {
        const y = new Vector3(0, above(l) - 0.0, 0);
        const ctrl = m.scale(2).subtract(Vector3.Center(a, z));
        ctrl.y = a.y;
        return { from: a.add(y), to: z.add(y), ctrl: ctrl.add(y), color: colors[l % 3], power: 0.28, width: 0.02, speed: 0, phase: 0.6 };
      }));
      floorNames.forEach((s, l) => {
        s.mesh.position.copyFrom(a.add(new Vector3(-0.2, above(l) + 0.075, 0)));
        s.mesh.rotation.y = Math.atan2(s.mesh.position.x, s.mesh.position.z);
      });
      const right = foot(focus);
      guesses.forEach((s, l) => {
        const g = guess[l + 1];
        s.draw((ctx, W, H) => {
          ctx.beginPath();
          ctx.roundRect(6, 6, W - 12, H - 12, 34);
          ctx.fillStyle = l === L - 1 ? 'rgba(255,176,32,0.97)' : 'rgba(20,31,58,0.94)';
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = l === L - 1 ? '#ffe2a6' : 'rgba(150,184,255,0.6)';
          ctx.stroke();
          ctx.fillStyle = l === L - 1 ? '#15100a' : PAPER;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `700 92px ${BODY}`;
          ctx.fillText(g.word, W / 2, H * 0.42, W - 60);
          ctx.font = `400 42px ${BODY}`;
          ctx.fillText(`${Math.max(1, Math.round(g.p * 100))}% sure`, W / 2, H * 0.78);
        });
        // Beside the column, so its light doesn't run through the word.
        const a = Math.atan2(right.x, right.z) + (0.36 / ARC);
        s.mesh.position.set(Math.sin(a) * ARC * 0.96, right.y + above(l), Math.cos(a) * ARC * 0.96);
        s.mesh.alphaIndex = 50;
        s.mesh.rotation.y = Math.atan2(s.mesh.position.x, s.mesh.position.z);
      });
      if (again) grown = 0;
      threads.draw(grown);
    },
    tick(dt) {
      threads.tick(dt);
      rungs.tick(dt);
      if (grown < 1) {
        grown = Math.min(1, grown + dt * 0.55);
        threads.draw(grown);
        guesses.forEach((s, l) => s.fade(clamp((grown - 0.25 - l * 0.24) * 5)));
      }
    },
    setEnabled(on) {
      threads.setEnabled(on);
      rungs.setEnabled(on);
      knots.setEnabled(on);
      for (const s of [...guesses, ...floorNames]) s.mesh.setEnabled(on);
    },
  };
}

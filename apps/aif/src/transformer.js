// The tiny language model, run here in the browser: the same parts as GPT-2, very small (219 words,
// 48 numbers per word, 3 layers, 4 attention heads, 192 neurons per word and layer: 97,392 dials).
// It was trained by assets-src/ai/train.py on little stories made by assets-src/ai/stories.py.
//
// run() keeps everything it works out on the way, because the 3D shows all of it.

/** Unpacks 16-bit floats. */
export function halves(buffer, offset, count) {
  const u = new Uint16Array(buffer, offset, count);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const h = u[i];
    const s = h & 0x8000 ? -1 : 1;
    const e = (h >> 10) & 31;
    const f = h & 1023;
    out[i] = e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024);
  }
  return out;
}

/** `meta` is model.json's "shape": { d, heads, layers, neurons, context, tensors: [[name, [dims]]...] }. */
export function readWeights(buffer, meta) {
  const w = {};
  let at = 0;
  for (const [name, dims] of meta.tensors) {
    const n = dims.reduce((a, b) => a * b, 1);
    w[name] = halves(buffer, at, n);
    at += n * 2;
  }
  return w;
}

/** y = x·Aᵀ + b, for A of `rows` outputs by `cols` inputs (PyTorch's Linear). */
function linear(A, b, x, xo, cols, rows, y, yo) {
  for (let r = 0, k = 0; r < rows; r++) {
    let s = b[r];
    for (let c = 0; c < cols; c++, k++) s += A[k] * x[xo + c];
    y[yo + r] = s;
  }
}
function norm(g, b, x, xo, d, y, yo) {
  let m = 0;
  for (let i = 0; i < d; i++) m += x[xo + i];
  m /= d;
  let v = 0;
  for (let i = 0; i < d; i++) v += (x[xo + i] - m) ** 2;
  const k = 1 / Math.sqrt(v / d + 1e-5);
  for (let i = 0; i < d; i++) y[yo + i] = (x[xo + i] - m) * k * g[i] + b[i];
}

export function softmax(logits, temperature = 1) {
  const t = Math.max(0.02, temperature);
  let top = -Infinity;
  for (const v of logits) if (v > top) top = v;
  const p = Float32Array.from(logits, (v) => Math.exp((v - top) / t));
  let s = 0;
  for (const v of p) s += v;
  for (let i = 0; i < p.length; i++) p[i] /= s;
  return p;
}

/** The `n` largest of `p`, as [index, value], largest first. */
export function top(p, n) {
  return [...p].map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function createTransformer(meta, weights) {
  const { d, heads, layers, neurons, context } = meta;
  const hd = d / heads;
  const V = weights.emb.length / d;

  /** Scores every word as the one after a finished row of numbers x (normalised, then matched with each word's own numbers). */
  function scores(x, xo = 0) {
    const n = new Float32Array(d);
    norm(weights['ln.g'], weights['ln.b'], x, xo, d, n, 0);
    const out = new Float32Array(V);
    for (let v = 0, k = 0; v < V; v++) {
      let s = 0;
      for (let i = 0; i < d; i++, k++) s += n[i] * weights.emb[k];
      out[v] = s;
    }
    return out;
  }

  /**
   * Reads word ids (the first is the start marker). Returns
   *   n                        how many words
   *   x[0..layers]             n × d numbers: as they go in, and after each layer
   *   attention[layer][head]   n × n: how much word i (row) looks at word j
   *   neurons[layer]           n × neurons: how strongly each fires
   *   logits                   each word's score as the next one
   *   guesses[0..layers]       the same, if it had to answer after that many layers (for word `at`, the last by default)
   * `mute` (layer, head) => true silences a head.
   */
  function run(ids, { mute = null } = {}) {
    const n = Math.min(ids.length, context);
    const start = ids.length - n;
    let x = new Float32Array(n * d);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < d; k++) x[i * d + k] = weights.emb[ids[start + i] * d + k] + weights.pos[i * d + k];
    }
    const xs = [x];
    const attention = [];
    const fired = [];
    for (let l = 0; l < layers; l++) {
      const w = (name) => weights[`${l}.${name}`];
      const nx = new Float32Array(n * d);
      const qkv = new Float32Array(n * 3 * d);
      for (let i = 0; i < n; i++) {
        norm(w('ln1.g'), w('ln1.b'), x, i * d, d, nx, i * d);
        linear(w('qkv.w'), w('qkv.b'), nx, i * d, d, 3 * d, qkv, i * 3 * d);
      }
      const mixed = new Float32Array(n * d);
      const maps = [];
      for (let h = 0; h < heads; h++) {
        const map = new Float32Array(n * n);
        const off = mute?.(l, h);
        for (let i = 0; i < n; i++) {
          let best = -Infinity;
          const row = new Float32Array(i + 1);
          for (let j = 0; j <= i; j++) {
            let s = 0;
            for (let k = 0; k < hd; k++) s += qkv[i * 3 * d + h * hd + k] * qkv[j * 3 * d + d + h * hd + k];
            row[j] = s / Math.sqrt(hd);
            if (row[j] > best) best = row[j];
          }
          let sum = 0;
          for (let j = 0; j <= i; j++) sum += row[j] = Math.exp(row[j] - best);
          for (let j = 0; j <= i; j++) {
            const a = row[j] / sum;
            map[i * n + j] = a;
            if (!off) for (let k = 0; k < hd; k++) mixed[i * d + h * hd + k] += a * qkv[j * 3 * d + 2 * d + h * hd + k];
          }
        }
        maps.push(map);
      }
      attention.push(maps);
      const y = x.slice();
      const out = new Float32Array(d);
      const f = new Float32Array(n * neurons);
      for (let i = 0; i < n; i++) {
        linear(w('out.w'), w('out.b'), mixed, i * d, d, d, out, 0);
        for (let k = 0; k < d; k++) y[i * d + k] += out[k];
        norm(w('ln2.g'), w('ln2.b'), y, i * d, d, nx, i * d);
        linear(w('up.w'), w('up.b'), nx, i * d, d, neurons, f, i * neurons);
        for (let k = 0; k < neurons; k++) if (f[i * neurons + k] < 0) f[i * neurons + k] = 0;
        linear(w('down.w'), w('down.b'), f, i * neurons, neurons, d, out, 0);
        for (let k = 0; k < d; k++) y[i * d + k] += out[k];
      }
      fired.push(f);
      x = y;
      xs.push(x);
    }
    const last = (n - 1) * d;
    return {
      n,
      x: xs,
      attention,
      neurons: fired,
      logits: scores(x, last),
      guesses: (at = n - 1) => xs.map((layer) => scores(layer, at * d)),
    };
  }

  const length = (k) => {
    let s = 0;
    for (let i = 0; i < d; i++) s += weights.emb[k * d + i] ** 2;
    return Math.sqrt(s) || 1;
  };
  return {
    meta,
    weights,
    run,
    /** A word's own numbers. */
    embedding: (id) => weights.emb.subarray(id * d, id * d + d),
    /** How alike two words' numbers are: 1 the same direction, 0 unrelated. */
    alike(a, b) {
      let s = 0;
      for (let i = 0; i < d; i++) s += weights.emb[a * d + i] * weights.emb[b * d + i];
      return s / length(a) / length(b);
    },
    /** The words most like word `id`, [id, likeness], nearest first (not the start marker, not itself). */
    nearest(id, n = 5) {
      const all = [];
      for (let v = 1; v < V; v++) if (v !== id) all.push([v, this.alike(id, v)]);
      return all.sort((a, b) => b[1] - a[1]).slice(0, n);
    },
  };
}

/** Picks a word from the scores: temperature 0 always takes the likeliest; higher takes more chances. */
export function choose(logits, temperature, random = Math.random) {
  const p = softmax(logits, temperature);
  p[0] = 0; // never the start marker
  let r = random() * p.reduce((a, b) => a + b, 0);
  for (let i = 0; i < p.length; i++) if ((r -= p[i]) <= 0) return i;
  return top(p, 1)[0][0];
}

// The browser's transformer must give the same answers as PyTorch's (assets-src/ai/export.py wrote them).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTransformer, readWeights, softmax, top } from '../src/transformer.js';

const at = (p) => new URL(p, import.meta.url);
const info = JSON.parse(readFileSync(at('../public/model/model.json')));
const expected = JSON.parse(readFileSync(at('./expected.json')));
const bin = readFileSync(at(`../public/model/step-${info.steps.at(-1)}.bin`));
const net = createTransformer(info.shape, readWeights(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), info.shape));
const id = (w) => info.words.indexOf(w);

for (const e of expected) {
  const ids = [0, ...e.text.split(' ').map(id)];
  const r = net.run(ids);
  const p = softmax(r.logits);
  const best = top(p, 1)[0];
  assert.equal(info.words[best[0]], e.top[0][0], e.text);
  assert.ok(Math.abs(best[1] - e.top[0][1]) < 0.01, `${e.text}: ${best[1]} for ${e.top[0][1]}`);
  // Layer 2, head 4: where the last word looks.
  e.attention.forEach((a, j) => assert.ok(Math.abs(r.attention[1][3][(r.n - 1) * r.n + j] - a) < 0.01));
  const strongest = Math.max(...r.neurons[2].subarray((r.n - 1) * info.shape.neurons));
  assert.ok(Math.abs(strongest - e.neuron) < 0.05, `${strongest} for ${e.neuron}`);
}
// What the attention step says: without the head that tracks whose is whose, the blue kite turns red.
const whose = [0, ...'tom had a red ball and mia had a blue kite . mia flew her'.split(' ').map(id)];
const said = (opts) => info.words[top(net.run(whose, opts).logits, 1)[0][0]];
assert.equal(said(), 'blue');
assert.equal(said({ mute: (l, h) => l === 1 && h === 3 }), 'red');
console.log('transformer: matches PyTorch');

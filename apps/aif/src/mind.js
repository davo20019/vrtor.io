// The model and what it's reading: one place that runs it, and tells whoever listens when anything changes.
import { choose, createTransformer, readWeights, softmax, top } from './transformer.js';

const BASE = `${import.meta.env.BASE_URL}model/`;
const fetchOk = async (path) => {
  const r = await fetch(BASE + path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
};

/** Sentences that show something off, without the start marker. */
export const SENTENCES = {
  dog: { label: 'The dog…', text: 'the dog' },
  gave: { label: 'Who gets the ball?', text: 'the dog lost its red ball . mia found the ball and gave it to the' },
  whose: { label: 'Whose is whose?', text: 'tom had a red ball and mia had a blue kite . mia flew her' },
  rain: { label: 'A rainy day', text: 'it was rainy so anna took an' },
  hungry: { label: 'In the kitchen', text: 'tom was hungry so he went to the kitchen and ate a red' },
  pig: { label: 'The pig said…', text: 'the pig said' },
  farm: { label: 'On the farm', text: 'lily saw a duck at the farm . the duck said' },
};
const CAPITAL = new Set(['tom', 'ben', 'sam', 'leo', 'max', 'mia', 'anna', 'lily', 'zoe', 'emma']);

export async function createMind() {
  const info = await (await fetchOk('model.json')).json();
  const { words, kinds, steps, shape } = info;
  const load = async (step) => createTransformer(shape, readWeights(await (await fetchOk(`step-${step}.bin`)).arrayBuffer(), shape));
  const final = await load(steps.at(-1));
  const byStep = new Map([[steps.at(-1), final]]);
  const id = (w) => words.indexOf(w);
  const ids = (text) => text.split(' ').map(id);

  const listeners = [];
  const state = { key: 'gave', ids: ids(SENTENCES.gave.text), mute: new Set(), temperature: 1 };
  let result = null;
  const rerun = () => {
    result = final.run([0, ...state.ids], { mute: state.mute.size ? (l, h) => state.mute.has(`${l}.${h}`) : null });
  };
  const changed = (why) => {
    rerun();
    for (const f of listeners) f(why);
  };
  rerun();

  return {
    info,
    words,
    kinds,
    steps,
    shape,
    state,
    net: final,
    id,
    load: async (step) => {
      if (!byStep.has(step)) byStep.set(step, await load(step));
      return byStep.get(step);
    },
    onChange: (f) => listeners.push(f),
    get result() {
      return result;
    },
    /** A word as people write it: names get their capital, and so does the first word after a full stop. */
    write(i) {
      const w = words[state.ids[i]];
      const first = i === 0 || words[state.ids[i - 1]] === '.';
      return CAPITAL.has(w) || first ? w[0].toUpperCase() + w.slice(1) : w;
    },
    pretty(list) {
      return list.map((v, i) => {
        const w = words[v];
        return CAPITAL.has(w) || ((i === 0 || words[list[i - 1]] === '.') && w !== '.') ? w[0].toUpperCase() + w.slice(1) : w;
      }).join(' ').replace(/ \./g, '.');
    },
    read(key) {
      state.key = key;
      state.ids = ids(SENTENCES[key].text);
      changed('sentence');
    },
    swap(i, word) {
      state.ids = state.ids.with ? state.ids.with(i, word) : state.ids.map((v, k) => (k === i ? word : v));
      changed('swap');
    },
    add(word) {
      state.ids = [...state.ids, word];
      changed('add');
    },
    cut(n) {
      state.ids = state.ids.slice(0, n);
      changed('cut');
    },
    mute(l, h, on) {
      if (on) state.mute.add(`${l}.${h}`);
      else state.mute.delete(`${l}.${h}`);
      changed('mute');
    },
    unmute() {
      if (!state.mute.size) return;
      state.mute.clear();
      changed('mute');
    },
    /** The likeliest next words, [{ id, word, p }]. */
    next(n = 6, temperature = 1) {
      return top(softmax(result.logits, temperature), n + 1).filter(([i]) => i !== 0).slice(0, n).map(([i, p]) => ({ id: i, word: words[i], p }));
    },
    choose: (temperature) => choose(result.logits, temperature),
    /** What it would say next had it stopped after each layer, for word `at` (0 is the start marker): [{ word, p }]. */
    guesses(at) {
      return result.guesses(at).map((l) => {
        const [i, p] = top(softmax(l), 1)[0];
        return { id: i, word: words[i], p };
      });
    },
    /** Other words of the same kind, to swap word i for: animals for an animal... */
    alternatives(i, n = 6) {
      const me = state.ids[i];
      const k = kinds[me];
      let pool = words.map((_, w) => w).filter((w) => w !== me && w > 0 && kinds[w] === k);
      if (k === 'little' || k === 'action') pool = final.nearest(me, 12).map(([w]) => w).filter((w) => kinds[w] === k);
      // Not always the same ones first, but the same each time for a given word.
      pool.sort((a, b) => ((a * 7919 + me * 31) % 101) - ((b * 7919 + me * 31) % 101));
      return pool.slice(0, n);
    },
    /** A short story written by the model as it was at `step` of its training. */
    async story(step, n = 22, temperature = 0.8, start = []) {
      const net = await this.load(step);
      const out = [...start];
      for (let i = 0; i < n; i++) out.push(choose(net.run([0, ...out]).logits, temperature));
      return out;
    },
  };
}

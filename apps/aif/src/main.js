// VRtor AI foundations (/aif): what's inside the AI behind chatbots, in two chapters on one stage.
//
//   How a machine learns            1 Data · 2 A neuron · 3 Error · 4 Learning · 5 A network
//   Inside a language model         6 The next word · 7 Numbers · 8 Meaning · 9 Attention ·
//                                   10 Neurons · 11 Layers · 12 Chance · 13 Practice
//
// Nothing is a recording. Chapter one is worked out as you go (model.js); chapter two is a real
// transformer, small enough to run here (transformer.js, trained by assets-src/ai).
// Flat screens: an orbit camera and an HTML card. Headset: everything stands within reach of where
// you start; grab with the grip, or point and pull the trigger. A, X or the menu button brings the
// card back.
import { ArcRotateCamera, Color3, Engine, Matrix, PointerEventTypes, Scene, Vector3 } from '@babylonjs/core';
import { continueInVr, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, orbitPose, presenceCard, roomsCard, startHeadsetLog, xrPose, xrSupported } from '@vrtor/xr-shell';
import { FIRST_FRUIT, GREEN_APPLES, HUE_RANGE, HUE_RANGE_WIDE, NEW_FRUIT, isOrange, skinColor } from './data.js';
import { createHall } from './hall.js';
import { TABLE, createLab } from './lab.js';
import { makeFruit } from './fruit.js';
import { createBoard } from './board.js';
import { DIAL_MAX, createMachine } from './machine.js';
import { createLandscape } from './landscape.js';
import { createGraph } from './graph.js';
import { attachGrab } from './grab.js';
import { bestDials, createNetwork, descend, dialCount, forward, neuronError, neuronInputs, networkError, networkInputs, sigmoid, trainStep } from './model.js';
import { createMind, SENTENCES } from './mind.js';
import { ARC, createSentence, TILE_H } from './sentence.js';
import { createAttention, createChooser, createColumns, createNeurons, createStars, createTower } from './exhibits.js';
import { createPractice } from './practice.js';
import { createSprites, glowTexture } from './fx.js';
import { softmax, top } from './transformer.js';
import { HEADS, KINDS, clamp, fontsReady } from './theme.js';
import './style.css';

const $ = (sel) => document.querySelector(sel);
const canvas = $('#scene');
const ui = {
  loading: $('.loading'), loadingText: $('.loading-pct'), retry: $('[data-retry]'),
  card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), deeper: $('.card-deeper'), deeperText: $('.card-deeper p'),
  dials: $('.card-dials'), dialInputs: [...document.querySelectorAll('[data-dial]')], swaps: $('.card-swaps'), swapLabel: $('.card-swaps p'), swapList: $('.card-swaps div'),
  choices: $('.card-choices'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), bar: $('.bar'), steps: $('.steps'), menu: $('[data-menu]'), hint: $('.hint'),
};
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer: coarse)').matches;
const phone = coarse && Math.min(screen.width, screen.height) < 820;

const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
const scene = new Scene(engine);
scene.clearColor.set(0.02, 0.03, 0.07, 1);
scene.ambientColor = Color3.Black();
scene.imageProcessingConfiguration.toneMappingEnabled = false;

const camera = new ArcRotateCamera('orbit', -Math.PI / 2, 1.4, 6, new Vector3(0, 1.5, 2), scene);
Object.assign(camera, { minZ: 0.05, maxZ: 200, lowerRadiusLimit: 0.8, upperRadiusLimit: 14, lowerBetaLimit: 0.25, upperBetaLimit: 1.58, wheelDeltaPercentage: 0.01, pinchDeltaPercentage: 0.004, panningSensibility: 0 });
camera.attachControl(canvas, true);

const FRUIT_STEP = (s) => s >= 1 && s <= 5;
const MODEL_STEP = (s) => s >= 6 && s <= 13;
const LAST = 14;

// ---------------------------------------------------------------- state

const RATES = { small: { label: 'Steps: small', rate: 0.4 }, good: { label: 'Steps: good', rate: 2 }, big: { label: 'Steps: too big', rate: 9 } };
/** The dials start somewhere clearly wrong, so turning them shows something. */
const START_DIALS = [-2.4, -1.6];
const TEMPS = [['Safe', 0.2], ['Normal', 1], ['Wild', 2.5]];
const state = {
  step: 0, page: 'step', deeper: false, note: '',
  // chapter one
  selected: null, w: [...START_DIALS], velocity: [0, 0], learning: false, rate: 'good', momentum: false, descents: 0, settled: false, lowest: null, hidden: 1, net: createNetwork(1), training: 0, netSeed: 7, test: null, testIndex: -1, showing: 0,
  // chapter two
  word: null, layer: 1, head: 3, nLayer: 0, temp: 1, writing: false, practice: -1, practiceText: '', playing: false,
};

// What start() makes.
let hall, lab, board, machine, landscape, graph, mind, sentence, chooser, columns, stars, attention, neurons, tower, practice, motes;
let rig = null;
let grab = null;
let presence = null;
let panel = null;
let busy = true;
let cardOpen = true;
const inXr = () => !!rig?.inXr();
/** A tall, narrow page (a phone held upright): the sentence wraps into rows. */
const tall = () => !inXr() && engine.getRenderWidth() / engine.getRenderHeight() < 0.8;

// ---------------------------------------------------------------- chapter one: the fruit

let fruits = [];
let greens = [];
let shown = null; // the fruit the neuron is being shown
const basketCount = { apple: 0, orange: 0 };
function tableSpot(i, radius) {
  return new Vector3(TABLE.center.x + ((i % 4) - 1.5) * 0.118, TABLE.top + radius, TABLE.center.z + (Math.floor(i / 4) - 1.5) * 0.122 - 0.02);
}
/** A spot in a basket for its n-th fruit: round the middle, then a second layer. */
function basketSpot(kind, n, radius) {
  const base = lab.baskets[kind].at;
  const layer = Math.floor(n / 6);
  const k = n % 6;
  const r = k === 0 ? 0 : 0.093;
  const a = k * ((Math.PI * 2) / 5) + layer * 0.6;
  return base.add(new Vector3(Math.cos(a) * r, 0.014 + radius + layer * 0.066, Math.sin(a) * r));
}
/** Short moves (a fruit into its basket, back to the table). */
const tweens = new Map();
function moveTo(node, to, seconds = 0.5, lift = 0.14, done = null) {
  tweens.set(node, { from: node.position.clone(), to: to.clone(), t: 0, seconds, lift, done });
}
function stepTweens(dt) {
  for (const [node, tw] of tweens) {
    tw.t = Math.min(1, tw.t + dt / tw.seconds);
    const e = tw.t * tw.t * (3 - 2 * tw.t);
    Vector3.LerpToRef(tw.from, tw.to, e, node.position);
    node.position.y += Math.sin(Math.PI * tw.t) * tw.lift;
    if (tw.t >= 1) {
      tweens.delete(node);
      tw.done?.();
    }
  }
}
/** A spark that flies from a sorted fruit to its dot on the board. */
const sparks = [];
function spark(from, to, c) {
  sparks.push({ from: from.clone(), to, c, t: -0.25 });
}
function stepSparks(dt) {
  for (let i = 0; i < 6; i++) {
    const s = sparks[i];
    if (!s) {
      motes.at(i, Vector3.ZeroReadOnly, 0);
      continue;
    }
    s.t += dt / 0.75;
    const t = clamp(s.t);
    const e = t * t * (3 - 2 * t);
    const p = Vector3.Lerp(s.from, s.to, e);
    p.y += Math.sin(Math.PI * t) * 0.3;
    motes.at(i, p, s.t < 0 ? 0 : 0.26);
    motes.paint(i, s.c, 1);
  }
  motes.flush();
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t >= 1) {
    sparks.splice(i, 1);
    boardDirty = true;
  }
}

const sorted = () => [...fruits, ...greens].filter((f) => f.label);
const neuronExamples = () => fruits.filter((f) => f.label).map((f) => ({ x: neuronInputs(f.fruit), y: f.label === 'orange' ? 1 : 0 }));
const networkExamples = () => sorted().map((f) => ({ x: networkInputs(f.fruit), y: f.label === 'orange' ? 1 : 0 }));
let bestLoss = null;
function sortInto(fr, kind, { quiet = false } = {}) {
  if (fr.label === kind) return;
  if (fr.label) basketCount[fr.label]--;
  fr.label = kind;
  fr.home = basketSpot(kind, basketCount[kind]++, fr.radius);
  if (state.step === 1) {
    moveTo(fr.root, fr.home);
    spark(fr.home, board.spot(fr.fruit.size, fr.fruit.hue), skinColor(fr.fruit));
  } else fr.root.position.copyFrom(fr.home);
  if (state.selected === fr) select(null);
  if (!quiet) {
    const truth = isOrange(fr.fruit.kind) ? 'orange' : 'apple';
    state.note = truth === kind ? '' : `That one is really an ${truth}. The machine will believe you anyway: it learns whatever the examples say, mistakes included. Pick it up to sort it again.`;
  }
  dataChanged();
}
function sortRest(quiet = true) {
  for (const fr of fruits) if (!fr.label) sortInto(fr, isOrange(fr.fruit.kind) ? 'orange' : 'apple', { quiet });
}
function select(fr) {
  const was = state.selected;
  was?.highlight(false);
  if (was && was !== fr && !tweens.has(was.root) && !was.root.parent) moveTo(was.root, was.home, 0.2, 0);
  state.selected = fr;
  fr?.highlight(true);
  // The chosen fruit floats up a little, so it's clear which one the card is asking about.
  if (fr) moveTo(fr.root, fr.home.add(new Vector3(0, 0.09, 0)), 0.2, 0);
  render();
}
/** The data changed: the landscape and the lowest point follow it. */
function dataChanged() {
  const ex = neuronExamples();
  if (ex.length >= 2) {
    bestLoss = neuronError(bestDials(ex), ex).loss;
    landscape.build((w) => neuronError(w, ex).loss);
    if (!ballHeld) landscape.place(state.w);
  }
  boardDirty = true;
  machineDirty = true;
  render();
}
function setDial(i, v) {
  state.w[i] = clamp(v, -DIAL_MAX, DIAL_MAX);
  state.velocity = [0, 0];
  state.settled = false;
  dialsChanged();
}
function setDials(w, { fresh = true } = {}) {
  state.w = w.map((v) => clamp(v, -DIAL_MAX, DIAL_MAX));
  state.velocity = [0, 0];
  state.settled = false;
  state.descents = 0;
  if (fresh) landscape.mark(state.w, true);
  dialsChanged();
}
let ballHeld = false;
function dialsChanged() {
  if (!ballHeld) landscape.place(state.w);
  boardDirty = true;
  machineDirty = true;
  cardDirty = true;
}
let learnClock = 0;
function learnTick(dt) {
  if (!state.learning) return;
  learnClock += dt;
  if (learnClock < 0.11) return;
  learnClock = 0;
  const ex = neuronExamples();
  const r = descend(state.w, state.velocity, ex, RATES[state.rate].rate, state.momentum ? 0.8 : 0);
  // The dials only turn so far: a step past the end stops there.
  state.w = r.w.map((v) => clamp(v, -DIAL_MAX, DIAL_MAX));
  state.velocity = r.velocity;
  state.descents++;
  landscape.mark(state.w);
  if (Math.hypot(...neuronError(state.w, ex).grad) < 0.003) {
    state.learning = false;
    state.settled = true;
    state.lowest = [...state.w];
    landscape.showLowest(state.lowest);
    render();
  } else if (state.descents >= 240) {
    state.learning = false;
    render();
  }
  dialsChanged();
}
function resetNetwork() {
  state.net = createNetwork(state.hidden, state.netSeed);
  state.training = 1500;
  state.test = null;
  boardDirty = true;
  graphDirty = true;
  render();
}
function trainTick() {
  if (!state.training || state.step !== 5) return;
  const ex = networkExamples();
  let r;
  for (let i = 0; i < 8 && state.training > 0; i++, state.training--) r = trainStep(state.net, ex);
  if (r && r.loss < 0.01) state.training = 0;
  boardDirty = true;
  graphDirty = true;
  cardDirty = true;
  if (!state.training) render();
}
function addGreens() {
  greens = GREEN_APPLES.map((f, i) => {
    const fr = makeFruit(scene, f, `g${i}`);
    hall.shadows.addShadowCaster(fr.root, false);
    return fr;
  });
  greens.forEach((fr) => sortInto(fr, 'apple', { quiet: true }));
  state.hidden = 1;
  state.netSeed = 7;
  resetNetwork();
}
function showNewFruit() {
  state.testIndex = (state.testIndex + 1) % NEW_FRUIT.length;
  state.test = NEW_FRUIT[state.testIndex];
  graphDirty = true;
  boardDirty = true;
  render();
}

let boardDirty = true;
let machineDirty = true;
let graphDirty = true;
let cardDirty = false;
let boardClock = 0;
let showClock = 0;
const says = (fruit) => {
  const x = neuronInputs(fruit);
  return sigmoid(state.w[0] * x[0] + state.w[1] * x[1]);
};
/** The fruit the neuron or network is looking at floats at its left. */
function putFruit(fruit) {
  if (shown?.fruit === fruit) return;
  shown?.root.dispose();
  shown = null;
  if (!fruit) return;
  shown = makeFruit(scene, fruit, 'shown');
  shown.root.isPickable = false;
  shown.root.scaling.setAll(2);
  shown.root.position.copyFrom(graph.center.add(new Vector3(state.step === 5 ? -1.12 : -1.0, 0, -0.05)));
}
function drawFruitSide(dt) {
  if (!FRUIT_STEP(state.step)) return;
  const s = state.step;
  if (s === 2 || s === 3) {
    showClock += dt;
    if (showClock > 2.6) {
      showClock = 0;
      state.showing = (state.showing + 1) % fruits.length;
      boardDirty = true;
      machineDirty = true;
    }
    putFruit(fruits[state.showing].fruit);
  } else if (s === 5) putFruit(state.test);
  else putFruit(null);
  if (shown) shown.root.rotation.y += dt * 0.6;

  boardClock += dt;
  if (boardDirty && boardClock > (inXr() ? 0.16 : 0.08)) {
    boardDirty = false;
    boardClock = 0;
    let predict = null;
    if (s >= 2 && s <= 4) predict = (size, hue) => says({ size, hue });
    if (s === 5) predict = (size, hue) => forward(state.net, networkInputs({ size, hue })).out;
    const flying = new Set(sparks.map((k) => k.c.join()));
    const points = sorted().filter((fr) => !flying.has(skinColor(fr.fruit).join())).map((fr) => ({
      size: fr.fruit.size, hue: fr.fruit.hue, label: fr.label, color: skinColor(fr.fruit),
      wrong: predict ? (predict(fr.fruit.size, fr.fruit.hue) >= 0.5 ? 'orange' : 'apple') !== fr.label : false,
    }));
    board.draw({ title: s === 1 ? 'What the machine sees' : s === 5 ? 'What the network says' : 'What the neuron says', points, predict, show: s === 2 || s === 3 ? fruits[state.showing].fruit : s === 5 ? state.test : null, hueRange: s >= 5 ? HUE_RANGE_WIDE : HUE_RANGE });
    if (s === 5) graph.pictures(state.net);
  }
  if (machineDirty) {
    machineDirty = false;
    const e = neuronError(state.w, neuronExamples());
    machine.show({ w: state.w, loss: e.loss, showError: s === 3, bestLoss: s === 3 ? bestLoss : null });
    if (s === 2 || s === 3) {
      const f = fruits[state.showing].fruit;
      graph.neuron({ w: state.w, x: neuronInputs(f), fruit: f });
    }
    ui.dialInputs.forEach((input, i) => {
      if (document.activeElement !== input) input.value = state.w[i];
      input.nextElementSibling.value = state.w[i].toFixed(1).replace('-', '−');
    });
  }
  if (s === 5 && graphDirty) {
    graphDirty = false;
    graph.network(state.net, state.test);
  }
}

// ---------------------------------------------------------------- chapter two: the language model

const CHOOSE = (s) => s === 6 || s === 12;
const WORDS = (s) => MODEL_STEP(s) && s !== 8 && s !== 13;
/** Heads we've looked into, and what each seems to do on the sentence it's shown with. */
const HEAD_NOTES = { '1.3': { whose: 'Layer 2, head 4 seems to track whose is whose: ball looks at Tom, kite looks at Mia.' } };
let lastGuess = null;

function words() {
  const s = state.step;
  const n = mind.state.ids.length;
  const out = [{ text: 'start', state: 'start', hidden: s !== 9 && s !== 11 }];
  const color = HEADS[state.head];
  let look = null;
  if (s === 9 && state.word != null) {
    const r = mind.result;
    look = r.attention[state.layer][state.head].subarray(state.word * r.n, state.word * r.n + r.n);
    out[0].weight = look[0];
    out[0].color = color;
  }
  for (let i = 0; i < n; i++) {
    const at = i + 1;
    out.push({
      text: mind.write(i),
      state: at === state.word && (s === 7 || s >= 9) && s !== 12 ? 'picked' : CHOOSE(s) && at === n && lastGuess ? 'new' : '',
      weight: look ? look[at] : 0,
      color,
      id: s === 7 ? mind.state.ids[i] : null,
    });
  }
  if (CHOOSE(s)) out.push({ text: '?', state: 'empty' });
  // The start marker only matters where words look back at it.
  return out;
}
const BASE = { 6: 1.08, 7: 1.0, 9: 1.05, 10: 0.98, 11: 0.72, 12: 1.08 };
function showSentence({ instant = false, again = true } = {}) {
  const s = state.step;
  if (!WORDS(s)) return;
  sentence.setTall(tall());
  sentence.base = BASE[s];
  sentence.show(words(), { instant });
  const r = mind.result;
  const D = mind.shape.d;
  if (CHOOSE(s)) chooser.set(mind.next(6, s === 12 ? TEMPS[state.temp][1] : 1));
  if (s === 7) {
    const list = [];
    mind.state.ids.forEach((id, i) => {
      if (tall() && i + 1 !== state.word) return;
      const t = sentence.tiles[i + 1];
      list.push({ at: tall() ? new Vector3(0, 1.68, ARC - 0.1) : sentence.top(i + 1).add(new Vector3(0, 0.035, 0)), yaw: tall() ? 0 : t.yawTo, values: mind.net.embedding(id), scale: tall() ? 1.25 : i + 1 === state.word ? 1.35 : 1 });
    });
    columns.set(list, { again });
  }
  if (s === 9) attention.show(sentence, state.word, r.attention[state.layer][state.head].subarray(state.word * r.n, state.word * r.n + r.n), HEADS[state.head], { again, all: r.attention[state.layer][state.head], off: mind.state.mute.has(`${state.layer}.${state.head}`) });
  if (s === 10) {
    const N = mind.shape.neurons;
    neurons.show(state.nLayer, r.neurons[state.nLayer].subarray(state.word * N, state.word * N + N), sentence.top(state.word));
    if (again) neurons.pick(neurons.best());
  }
  if (s === 11) tower.show(sentence, attention, state.word, mind.guesses(state.word), { again });
  void D;
}
function selectWord(i) {
  if (i < 1 || i > mind.state.ids.length) return;
  state.word = i;
  showSentence();
  render();
}
/** Taps on a word that has no say (the next-word steps) do nothing; elsewhere they choose it. */
function addWord(id) {
  lastGuess = id;
  // Keep the sentence short enough to stand in front of you: drop its first sentence, or its first words.
  if (mind.state.ids.length >= 18) {
    const stop = mind.state.ids.indexOf(mind.id('.'));
    mind.state.ids = mind.state.ids.slice(stop >= 0 && stop < 14 ? stop + 1 : 6);
  }
  mind.add(id);
}
let writeClock = 0;
function writeTick(dt) {
  if (!state.writing) return;
  writeClock += dt;
  if (writeClock < 0.85) return;
  writeClock = 0;
  addWord(mind.choose(TEMPS[state.temp][1]));
}
/** The word each step opens on: the one that shows most. */
function openingWord(s) {
  const n = mind.state.ids.length;
  if (s === 7) return Math.min(2, n);
  if (s === 9 && mind.state.key === 'whose' && n === 14) return 5; // "ball"
  if (s === 10) {
    // One that lights up a neuron for its own kind of word: "dog" and an animal neuron.
    const N = mind.shape.neurons;
    const fits = mind.state.ids.findIndex((id, i) => {
      const fired = mind.result.neurons[state.nLayer].subarray((i + 1) * N, (i + 2) * N);
      const j = neurons.best(fired);
      return neurons.clear[state.nLayer][j] === mind.kinds[id];
    });
    return fits >= 0 ? fits + 1 : Math.min(2, n);
  }
  return n;
}
let practiceTurn = 0;
let playClock = 0;
async function practiceAt(k) {
  const turn = ++practiceTurn;
  state.practice = k;
  const step = mind.steps[k];
  stars.morph(step);
  state.practiceText = '…';
  practice.show(step, '…');
  render();
  try {
    const out = await mind.story(step, 20, 0.7);
    if (turn !== practiceTurn) return;
    state.practiceText = mind.pretty(out);
  } catch {
    state.practiceText = '(this part of its training could not load)';
  }
  if (turn === practiceTurn) practice.show(step, state.practiceText);
}
function playTick(dt) {
  if (!state.playing) return;
  playClock += dt;
  if (playClock < 2.8) return;
  playClock = 0;
  if (state.practice >= mind.steps.length - 1) {
    state.playing = false;
    render();
  } else practiceAt(state.practice + 1);
}

// ---------------------------------------------------------------- the camera

/** The corners of a box. */
const box = (x0, x1, y0, y1, z0, z1 = z0) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => new Vector3(x, y, z))));
/** Where the board hangs on each step, so nothing in front covers it: its middle's height, m. */
const BOARD_Y = { 1: 2.0, 2: 2.72, 3: 2.72, 4: 2.25, 5: 2.95 };
const boardBox = (s) => box(-1.25, 1.25, BOARD_Y[s] - board.height / 2, BOARD_Y[s] + board.height / 2, 3.3);
/** The sentence's tiles, with room over and under them. */
function rowBox(over, under) {
  return sentence.words.flatMap((_, i) => {
    const p = sentence.middle(i);
    const w = sentence.width(i) / 2 + 0.03;
    const yaw = tall() ? 0 : Math.atan2(p.x, p.z);
    return [-w, w].flatMap((x) => [-under, over].map((y) => p.add(new Vector3(x * Math.cos(yaw), y, -x * Math.sin(yaw)))));
  });
}
/** What each step wants in view (points that must all show), and where to look at it from. */
function frame(s) {
  const t = tall();
  switch (s) {
    case 1: return { c: [0, 1.4, 1.9], pts: [...box(-0.86, 0.86, 0.72, 1.05, 0.85, 1.6), ...boardBox(1)], beta: 1.22 };
    case 2: case 3: return { c: [0, 1.8, 2.2], pts: [...box(-0.5, s === 3 ? 0.75 : 0.5, 0.9, s === 3 ? 1.9 : 1.1, 1.0), ...box(-1.15, 0.8, 1.15, 1.7, 2.1), ...boardBox(s)], beta: 1.42 };
    case 4: return { c: [0, 1.5, 1.8], pts: [...box(-0.75, 0.75, 0.8, 1.5, 0.6, 2.0), ...boardBox(4)], beta: 1.08, alpha: 0.16 };
    case 5: return { c: [0, 1.95, 2.4], pts: [...box(-1.25, 0.95, 0.95, 2.1, 2.1), ...boardBox(5)], beta: 1.45 };
    case 6: case 12: {
      const x = (t ? 0.31 : 0.5) * 3;
      return { c: [0, 1.6, 2.3], pts: [...rowBox(0.1, 0.12), ...box(-x, x, 1.28, 2.68, 2.5)], beta: 1.45 };
    }
    case 7: return { c: [0, 1.3, 2.2], pts: rowBox(t ? 1.45 : 1.1, 0.12), beta: 1.42 };
    case 8: return { c: [0, 1.7, 2.5], pts: box(t ? -1.1 : -1.5, t ? 1.1 : 1.5, 0.7, 2.85, 2.2), beta: 1.45 };
    case 9: return { c: [0, 1.5, 2.2], pts: rowBox(t ? 0.75 : 1.1, 0.2), beta: 1.45 };
    case 10: return { c: [0, 1.6, 2.4], pts: [...rowBox(0.1, 0.12), ...box(t ? -0.98 : -1.35, t ? 0.98 : 1.35, 1.2, t ? 2.5 : 2.45, 2.3)], beta: 1.46 };
    case 11: return { c: [0, 1.4, 2.2], pts: [...rowBox(1.55, 0.12), ...rowBox(1.45, 0.1).flatMap((p) => [-0.35, t ? 0.5 : 0.8].map((x) => new Vector3(p.x + (t ? 0 : x * (Math.sign(p.x) === Math.sign(x) ? 1 : 0)), p.y, p.z)))], beta: 1.42 };
    case 13: return { c: [0, 1.6, 2.3], pts: [...box(-1.05, 1.05, 0.6, 1.2, 2.0), ...box(-1, 1, 1.2, 2.8, 2.6)], beta: 1.46 };
    default: return { c: [0, 1.9, 2.6], pts: box(t ? -1.5 : -2.1, t ? 1.5 : 2.1, 0.2, 3.7, 2.2), beta: 1.5 };
  }
}
/** Where the page leaves room for the scene, in pixels. */
function room() {
  const W = innerWidth;
  const H = innerHeight;
  const bar = ui.bar.getBoundingClientRect();
  const r = { l: 16, r: W - 16, t: 62, b: bar.top - 8, W, H };
  if (!ui.card.hidden) {
    const c = ui.card.getBoundingClientRect();
    if (W <= 760) {
      if (c.top > H * 0.3) r.b = c.top - 6;
    } else r.l = c.right + 10;
  }
  return r;
}
let aim = null; // where the camera is going
let offset = { x: 0, y: 0 }; // how far the picture is shifted into the room the card leaves, in half-screens
let framed = null;
function fly() {
  if (inXr()) return;
  framed = frame(state.step);
  aimFrame();
}
/** The closest the camera can stand, at this step's angle, with every point of it in the room there is. */
function aimFrame() {
  if (!framed || inXr()) return;
  const r = room();
  const tanv = Math.tan(camera.fov / 2);
  const alpha = -Math.PI / 2 + (framed.alpha ?? 0);
  const beta = framed.beta;
  const c = new Vector3(...framed.c);
  const out = new Vector3(Math.cos(alpha) * Math.sin(beta), Math.cos(beta), Math.sin(alpha) * Math.sin(beta));
  const ahead = out.scale(-1);
  const right = Vector3.Cross(Vector3.Up(), ahead).normalize();
  const up = Vector3.Cross(ahead, right);
  const pts = framed.pts.map((p) => p.subtract(c)).map((p) => [Vector3.Dot(p, right), Vector3.Dot(p, up), Vector3.Dot(p, ahead)]);
  const look = (radius) => {
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const [x, y, z] of pts) {
      const d = Math.max(0.05, z + radius) * tanv;
      x0 = Math.min(x0, x / d / (r.W / r.H));
      x1 = Math.max(x1, x / d / (r.W / r.H));
      y0 = Math.min(y0, y / d);
      y1 = Math.max(y1, y / d);
    }
    return [x0, x1, y0, y1];
  };
  const wide = (2 * (r.r - r.l)) / r.W;
  const high = (2 * (r.b - r.t)) / r.H;
  let [near, far] = [0.8, 14];
  for (let i = 0; i < 24; i++) {
    const mid = (near + far) / 2;
    const [x0, x1, y0, y1] = look(mid);
    if (x1 - x0 <= wide && y1 - y0 <= high) far = mid;
    else near = mid;
  }
  const [x0, x1, y0, y1] = look(far);
  aim = { target: c, radius: far, alpha, beta, cx: (r.l + r.r) / r.W - 1 - (x0 + x1) / 2, cy: 1 - (r.t + r.b) / r.H - (y0 + y1) / 2 };
}
let drift = 0;
const lens = new Matrix();
function flyStep(dt) {
  if (aim) {
    const k = 1 - Math.exp(-dt / 0.28);
    Vector3.LerpToRef(camera.target, aim.target, k, camera.target);
    const da = Math.atan2(Math.sin(aim.alpha - camera.alpha), Math.cos(aim.alpha - camera.alpha));
    camera.alpha += da * k;
    camera.beta += (aim.beta - camera.beta) * k;
    camera.radius += (aim.radius - camera.radius) * k;
    offset.x += (aim.cx - offset.x) * k;
    offset.y += (aim.cy - offset.y) * k;
    if (Math.abs(da) < 0.0005 && Math.abs(aim.radius - camera.radius) < 0.002 && Vector3.DistanceSquared(camera.target, aim.target) < 1e-6 && Math.abs(aim.cx - offset.x) < 0.001 && Math.abs(aim.cy - offset.y) < 0.001) aim = null;
  }
  // The first view turns very slowly, so the sky is seen to be a sky.
  if (state.step === 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    drift += dt;
    if (!aim) camera.alpha = -Math.PI / 2 + Math.sin(drift * 0.05) * 0.25;
  }
  shiftLens();
}
/** Shifts the picture sideways and up without turning the camera, as a view camera's lens does. */
function shiftLens() {
  Matrix.PerspectiveFovLHToRef(camera.fov, engine.getAspectRatio(camera), camera.minZ, camera.maxZ, lens, true, engine.isNDCHalfZRange);
  lens.addAtIndex(8, offset.x);
  lens.addAtIndex(9, offset.y);
  camera.freezeProjectionMatrix(lens);
}
canvas.addEventListener('pointerdown', () => (aim = null));
canvas.addEventListener('wheel', () => (aim = null), { passive: true });

// ---------------------------------------------------------------- steps

const CHAPTERS = [
  ['How a machine learns', [[1, 'Data'], [2, 'A neuron'], [3, 'Error'], [4, 'Learning'], [5, 'A network']]],
  ['Inside a language model', [[6, 'The next word'], [7, 'Numbers'], [8, 'Meaning'], [9, 'Attention'], [10, 'Neurons'], [11, 'Layers'], [12, 'Chance'], [13, 'Practice']]],
];
const STAND = (s) => new Vector3(0, 0, s === 1 ? 0.12 : s === 2 || s === 3 ? 0.42 : s === 4 ? 0.2 : 0);

/** Shows what step `s` needs and hides the rest. */
function dress(s) {
  hall.mood(FRUIT_STEP(s) ? 1 : 0);
  hall.lamp.intensity = s === 1 ? 46 : 26;
  hall.hemi.intensity = s === 2 || s === 3 || s === 5 ? 1.5 : 0.28;
  lab.setTable(s === 1 || s === 4);
  lab.setBaskets(s === 1);
  for (const fr of [...fruits, ...greens]) fr.root.setEnabled(s === 1 && !greens.includes(fr));
  if (!(s === 2 || s === 3 || s === 5)) putFruit(null);
  board.setEnabled(FRUIT_STEP(s));
  if (FRUIT_STEP(s)) board.raise(BOARD_Y[s]);
  machine.setEnabled(s === 2 || s === 3);
  landscape.setEnabled(s === 4);
  graph.setEnabled(s === 2 || s === 3 || s === 5);
  motes.setEnabled(s === 1);
  sentence.setEnabled(WORDS(s));
  chooser.setEnabled(CHOOSE(s));
  columns.setEnabled(s === 7);
  attention.setEnabled(s === 9);
  neurons.setEnabled(s === 10);
  tower.setEnabled(s === 11);
  practice.setEnabled(s === 13);
  if (s === 8) stars.mode('map', new Vector3(0, 1.75, 2.6), 1.22);
  else if (s === 13) stars.mode('map', new Vector3(0, 1.98, 2.6), 0.82);
  else if (s === 0 || s === LAST) stars.mode('map', new Vector3(0, 1.95, 2.6), 1.75, 0.3);
  else stars.mode('sky');
}
function goTo(step) {
  grab?.dropAll();
  const was = state.step;
  Object.assign(state, { step, page: 'step', note: '', learning: false, writing: false, playing: false, deeper: false });
  // Sparks still on their way to the board have arrived.
  sparks.length = 0;
  if (step >= 2 && step <= 5) sortRest();
  if (state.selected) select(null);
  if (step === 13 && was !== 13) {
    state.practice = -1;
  } else if (was === 13) stars.morph(mind.steps.at(-1));
  if (step === 5 && !greens.length) addGreens();
  dress(step);
  if (step === 4) landscape.mark(state.w, true);
  landscape.showLowest(step === 4 ? state.lowest : null);
  if (MODEL_STEP(step)) {
    if (step !== 9) mind.unmute();
    // Each step opens on the sentence that shows it best, unless the visitor has made their own.
    if (step === 6 && (was < 6 || mind.state.key !== 'own')) mind.read('dog');
    // Later steps need a few words to show.
    if ((step === 7 || step === 10 || (step === 11 && !tall())) && mind.state.ids.length < 5 && mind.state.key !== 'pig') mind.read('gave');
    if (step === 9 && mind.state.key !== 'own') mind.read('whose');
    if (step === 11 && mind.state.key === 'whose') mind.read('gave');
    // Upright on a phone there's room for a tower of one short row.
    if (step === 11 && tall() && mind.state.ids.length > 6) mind.read('pig');
    if (step === 12 && mind.state.key !== 'own') mind.read('hungry');
    lastGuess = null;
    if (step === 9) Object.assign(state, { layer: 1, head: 3 });
    state.word = openingWord(step);
    chooser.pitch(tall() ? 0.31 : 0.5);
    neurons.arrange(tall() ? 0.078 : 0.112, tall() ? 1.72 : 1.36);
    showSentence({ instant: !WORDS(was) });
    if (step === 8) stars.pick(-1);
    if (step === 13) {
      practiceAt(0);
      state.playing = true;
      playClock = 0;
    }
  }
  boardDirty = machineDirty = graphDirty = true;
  cardOpen = true;
  render();
  fly();
  if (inXr()) rig.moveTo(STAND(step), new Vector3(0, 1.35, 2.3)).then(() => { panel.hide(); render(); });
}

// ---------------------------------------------------------------- the card

const action = (label, onClick, primary = false) => ({ label, onClick: () => { if (!busy) onClick(); }, primary });
const next = (label = 'Next') => action(label, () => goTo(state.step + 1), true);
const back = () => action('Back', () => goTo(state.step - 1));
const how = (flat, xr) => (inXr() ? xr : flat);
const tap = () => how(coarse ? 'Tap' : 'Click', 'Point at');
const pct = (p) => (p >= 0.995 ? '100%' : p < 0.01 ? 'under 1%' : `${Math.round(p * 100)}%`);
const chapter = (n) => (n <= 5 ? `How a machine learns · ${n} of 5` : `Inside a language model · ${n - 5} of 8`);
const sentences = (keys) => keys.filter((k) => k !== mind.state.key).map((k) => action(SENTENCES[k].label, () => { lastGuess = null; state.writing = false; mind.read(k); }));
/** Other words of the same kind to put in place of the chosen one. */
function swaps(n = 5) {
  const i = state.word - 1;
  if (i < 0 || i >= mind.state.ids.length) return null;
  const list = mind.alternatives(i, n);
  if (!list.length) return null;
  return { label: `Swap “${mind.words[mind.state.ids[i]]}” for`, items: list.map((w) => action(mind.words[w], () => { mind.state.key = 'own'; mind.swap(i, w); })) };
}

function stepContent() {
  const s = state.step;
  if (s === 0) {
    return {
      kicker: 'AI foundations',
      title: 'Step inside a language model',
      body: 'This is the kind of AI behind chatbots. It’s real, and small enough to stand inside: each of these lights is one of the 219 words it knows, beside the words it thinks are like it. Follow a sentence all the way through, and change anything you like on the way.',
      actions: [action('Start with the basics', () => goTo(1)), action('Step inside', () => goTo(6), true)],
    };
  }
  if (FRUIT_STEP(s)) return fruitContent(s);
  if (MODEL_STEP(s)) return modelContent(s);
  return {
    kicker: 'The way out',
    title: 'You went all the way through',
    body: 'Words become numbers, look at each other, think alone, layer after layer, and out comes a guess at one more word. A chatbot is made of the same parts, about a million times over.',
    fact: 'Worth remembering: nobody writes its rules, it doesn’t look anything up unless it’s given a tool to, and it goes for what’s likely, which isn’t always what’s true.',
    actions: [action('Go round again', () => goTo(6)), action('Other places', () => (inXr() ? ((state.page = 'rooms'), render()) : location.assign('/')), true)],
  };
}

function fruitContent(s) {
  const ex = neuronExamples();
  const e = neuronError(state.w, ex);
  const kicker = chapter(s);
  if (s === 1) {
    const n = fruits.filter((f) => f.label).length;
    const sel = state.selected;
    return {
      kicker,
      title: sel ? 'Which basket?' : 'Sort the fruit',
      body: sel ? 'Is this one an apple or an orange?' : `${how(`${tap()} a fruit, then its basket.`, 'Grab a fruit and drop it in its basket.')} Each one becomes a dot on the board, placed by its size and its colour. Those two numbers are all the machine gets to see.`,
      fact: state.note || (n === fruits.length ? 'All sorted. Nobody has written a rule: the machine has to find one in your examples.' : `${n} of ${fruits.length} sorted`),
      deeper: 'This is a training set: examples with the right answer attached. Whatever the examples say is what gets learned, mistakes included, which is how bad data makes bad AI. Try putting one in the wrong basket.',
      actions: sel ? [action('Cancel', () => select(null)), action('Apple', () => sortInto(sel, 'apple')), action('Orange', () => sortInto(sel, 'orange'))] : [back(), ...(n < fruits.length ? [action('Sort the rest', () => sortRest())] : []), next()],
    };
  }
  if (s === 2) {
    return {
      kicker,
      title: 'Turn the dials',
      body: 'This is one neuron. It multiplies each number by a dial and adds them up. Above zero it says orange, below zero apple. Slide the dials until every fruit is on its own side of the line.',
      fact: e.wrong ? `${e.wrong} of ${ex.length} wrong` : 'Every one right. You just trained a neuron by hand.',
      deeper: 'The dials are called weights. The total goes through a curve, the sigmoid, that turns it into a chance between 0 and 100%. Both numbers are measured from the average fruit, so an average one is 0. Most neurons have one more dial, the bias, which shifts the line.',
      dials: true,
      actions: [back(), next()],
    };
  }
  if (s === 3) {
    return {
      kicker,
      title: 'How wrong is it?',
      body: 'The red column is the neuron’s error: how surprised it is by the right answers. Being sure and wrong costs the most. The green ring is the lowest these two dials can go. Can you get there?',
      fact: e.loss - bestLoss < 0.02 ? `Error ${e.loss.toFixed(2)}. You found the lowest there is.` : `Error ${e.loss.toFixed(2)}, and the lowest is ${bestLoss?.toFixed(2)}`,
      deeper: 'This is cross-entropy, the same error language models are trained on: minus the logarithm of the chance it gave to the right answer, averaged over all the fruit.',
      dials: true,
      actions: [back(), next()],
    };
  }
  if (s === 4) {
    let fact = `Step ${state.descents} · error ${e.loss.toFixed(2)} · ${e.wrong} of ${ex.length} wrong`;
    if (state.settled) fact = `Flat ground: it can’t go any lower. Error ${e.loss.toFixed(2)}, after ${state.descents} steps.`;
    else if (state.descents >= 240 && state.rate === 'big') fact = 'Too big a step jumps over the valley, again and again.';
    return {
      kicker,
      title: 'Let it roll downhill',
      body: `Every setting of the two dials is a place on this ground, and its height is the error. To learn, the machine feels which way is down and takes a step. Then again. ${how(`${tap()} the ground to drop the ball somewhere else.`, 'Grab the ball and put it anywhere.')}`,
      fact,
      deeper: 'This is gradient descent. Calculus gives the slope, one number for each dial. A model with billions of dials does the same thing in billions of directions at once. The ground is the real one for your fruit; only its tallest corners are squeezed to fit.',
      choices: [
        action(state.learning ? 'Pause' : 'Let it learn', () => {
          if (!state.learning && (state.settled || state.descents >= 240)) setDials(START_DIALS);
          state.learning = !state.learning;
          render();
        }, true),
        action(RATES[state.rate].label, () => {
          state.rate = state.rate === 'small' ? 'good' : state.rate === 'good' ? 'big' : 'small';
          render();
        }),
        action(`Momentum: ${state.momentum ? 'on' : 'off'}`, () => {
          state.momentum = !state.momentum;
          render();
        }),
      ],
      actions: [back(), next()],
    };
  }
  const ex5 = networkExamples();
  const r = networkError(state.net, ex5);
  const one = state.hidden === 1;
  let fact = `${state.training ? 'Learning… ' : ''}${state.hidden} ${one ? 'neuron' : 'neurons'} in the middle · ${dialCount(state.net)} dials · ${r.wrong} of ${ex5.length} wrong`;
  if (state.test) {
    const p = forward(state.net, networkInputs(state.test)).out;
    const said = p >= 0.5 ? 'orange' : 'apple';
    const is = isOrange(state.test.kind) ? 'orange' : 'apple';
    fact = `It has never seen this one. It says ${said}, ${pct(p >= 0.5 ? p : 1 - p)} sure, and it’s ${said === is ? 'right' : 'wrong'}.`;
  }
  return {
    kicker,
    title: one ? 'One line isn’t enough' : `${state.hidden} neurons, working together`,
    body: one
      ? 'Green apples are apples too, but they sit on the far side of the oranges. One neuron draws one straight line, so it can’t fence the oranges in. Add neurons: each draws a line of its own.'
      : 'Each square is one neuron and the line it draws. The last neuron, on the right, combines them. Thick wires matter more; amber ones push towards orange and blue ones away.',
    fact,
    deeper: 'Blame for each mistake is passed backwards along the wires, from the answer to every dial that had a part in it. That’s called backpropagation, and it is how every large AI model learns.',
    choices: [
      ...(state.hidden < 6 ? [action('Add a neuron', () => { state.hidden++; resetNetwork(); }, true)] : []),
      ...(state.hidden > 1 ? [action('Take one out', () => { state.hidden--; resetNetwork(); })] : []),
      action('Show it a new fruit', showNewFruit),
      ...(one ? [] : [action('Learn again', () => { state.netSeed++; resetNetwork(); })]),
    ],
    actions: [back(), action('Step inside', () => goTo(6), true)],
  };
}

function modelContent(s) {
  const kicker = chapter(s);
  if (s === 6) {
    const n = mind.next(2);
    return {
      kicker,
      title: 'It guesses the next word',
      body: 'That is all a language model does. It reads the words so far and gives every word it knows a chance of coming next. Pick a pillar to add its word, and it guesses again.',
      fact: n[0].p > 0.9 ? `It’s ${pct(n[0].p)} sure the next word is “${n[0].word}”.` : `Its best guess is “${n[0].word}”, at ${pct(n[0].p)}.`,
      deeper: 'A chatbot is this in a loop: guess a word, add it to the end, read it all again, guess again. Big models work on tokens, which are words and pieces of words, and know 100,000 or more. This one knows 219 whole words, all from little made-up stories.',
      choices: [...sentences(['dog', 'gave', 'rain', 'farm'])],
      actions: [back(), next()],
    };
  }
  if (s === 7) {
    return {
      kicker,
      title: 'Words become numbers',
      body: `A computer can’t read, so it swaps each word for a list of 48 numbers. Amber is above zero, blue is below. The same word always gets the same list. ${tap()} a word, then swap it.`,
      deeper: 'The list is called an embedding, and nobody chose the numbers: they were learned. A second list is added for the word’s place in the sentence, or “the dog saw the cat” and “the cat saw the dog” would look the same. GPT-3 uses 12,288 numbers a word.',
      swaps: swaps(),
      actions: [back(), next()],
    };
  }
  if (s === 8) {
    const id = stars.picked;
    return {
      kicker,
      title: 'A map of meaning',
      body: `A list of numbers is also a place. Here is every word the model knows, and words used in the same way have ended up together. Nobody sorted them. ${tap()} a word to see its neighbours.`,
      fact: id <= 0 ? '' : `Closest to “${mind.words[id]}”: ${mind.net.nearest(id, 5).map(([w]) => mind.words[w]).join(', ')}`,
      deeper: 'The real map has 48 directions. This one is squeezed to three, so some distances are off, but the lines go to the five nearest in all 48. The colours are ours, to show the groups: the model was never told that a dog is an animal.',
      choices: ['dog', 'mia', 'red', 'happy', 'woof'].filter((w) => mind.id(w) !== id).map((w) => action(w, () => { stars.pick(mind.id(w)); render(); })),
      actions: [back(), next()],
    };
  }
  if (s === 9) {
    const r = mind.result;
    const off = mind.state.mute.has(`${state.layer}.${state.head}`);
    const now = mind.next(1)[0];
    const row = r.attention[state.layer][state.head].subarray(state.word * r.n, state.word * r.n + r.n);
    const [j, w] = top(row, 1)[0];
    const me = mind.write(state.word - 1);
    const there = j === 0 ? 'the start, which is where a word looks when it needs nothing' : j === state.word ? 'itself' : `“${mind.write(j - 1)}”`;
    let fact = `“${me}” looks mostly at ${there} (${pct(w)}).`;
    const note = HEAD_NOTES[`${state.layer}.${state.head}`]?.[mind.state.key];
    if (note) fact = `${fact} ${note}`;
    if (off) {
      const with_ = top(softmax(mind.net.run([0, ...mind.state.ids]).logits), 1)[0];
      const before = mind.words[with_[0]];
      fact = before !== now.word
        ? `Head switched off, and the model gets it wrong: its next word was “${before}”, and now it’s “${now.word}” (${pct(now.p)}).`
        : `Head switched off. The next word is still “${now.word}” (${pct(now.p)}): the other heads cover for it.`;
    }
    return {
      kicker,
      title: 'Words look at each other',
      body: `To guess what comes next, words have to share what they know. Each one looks back at the others and takes more from some than from others. ${tap()} a word to see where it looks.`,
      fact,
      deeper: 'This is attention, the idea that made transformers work. Each word makes three lists: a query (what am I looking for?), a key (what have I got?) and a value (what I’ll pass on). Where a query fits a key, the value flows. Each layer does this four times over, with four heads. What a head is for is our reading of it: nobody told it.',
      choices: [
        action(`Layer ${state.layer + 1}`, () => { state.layer = (state.layer + 1) % mind.shape.layers; showSentence(); render(); }),
        action(`Head ${state.head + 1}`, () => { state.head = (state.head + 1) % mind.shape.heads; showSentence(); render(); }),
        action(off ? 'Switch it back on' : 'Switch this head off', () => mind.mute(state.layer, state.head, !off), true),
      ],
      swaps: swaps(4),
      actions: [back(), next()],
    };
  }
  if (s === 10) {
    const i = neurons.picked;
    const k = i >= 0 ? neurons.clear[state.nLayer][i] : null;
    return {
      kicker,
      title: 'Then each word thinks alone',
      body: `Having looked around, each word goes through 192 neurons, each a bigger version of the fruit sorter. These are the ones “${mind.write(state.word - 1)}” lights up. ${tap()} another word, or a neuron to see what it answers to.`,
      fact: i < 0 ? '' : k ? `This one seems to be about ${KINDS[k][0]}.` : 'This one answers to a jumble. Most do, even in the biggest models.',
      deeper: 'More than half of the model’s dials are in here. Coloured neurons answer mostly to one kind of word; the pale ones mix several jobs. Working out what they all mean is a young science called interpretability.',
      choices: [
        action(`Layer ${state.nLayer + 1}`, () => { state.nLayer = (state.nLayer + 1) % mind.shape.layers; showSentence(); render(); }),
        action('Find a clear one', () => {
          const list = neurons.clear[state.nLayer].map((c, n) => (c ? n : -1)).filter((n) => n >= 0);
          if (list.length) neurons.pick(list[(list.indexOf(neurons.picked) + 1) % list.length]);
          render();
        }),
      ],
      actions: [back(), next()],
    };
  }
  if (s === 11) {
    const g = mind.guesses(state.word);
    let fact = `After each layer, its guess for what follows “${mind.write(state.word - 1)}”: ${g.slice(1).map((x) => `“${x.word}”`).join(', then ')}.`;
    const kind = (x) => mind.kinds[x.id];
    const a = { animal: 'an animal', sound: 'a sound', food: 'a food', colour: 'a colour', place: 'a place', name: 'a name' }[kind(g[3])];
    if (a && g[2].word !== g[3].word && kind(g[2]) === kind(g[3])) fact = `After two layers it knows it needs ${a}, but picks the wrong one (“${g[2].word}”). The third layer works out which.`;
    return {
      kicker,
      title: 'Three layers, one guess',
      body: `Looking and thinking happen three times, each layer building on the last. Follow the gold column from the bottom up: the tiles are what the model would say if it had to stop there. ${tap()} another word to follow it instead.`,
      fact,
      deeper: 'Each word carries one running list of numbers upwards, and every layer only adds to it. That list is called the residual stream, and reading a guess off it part-way is called the logit lens. GPT-3 has 96 layers.',
      choices: [action('Watch it again', () => showSentence()), ...sentences(tall() ? ['pig'] : ['gave', 'pig', 'whose', 'farm'])],
      actions: [back(), next()],
    };
  }
  if (s === 12) {
    return {
      kicker,
      title: 'Then it rolls the dice',
      body: 'It doesn’t always take its best guess: it picks by chance, and the pillars are the odds. Temperature changes the odds. Turn it down and it plays safe, turn it up and it gets wild. Then let it write.',
      fact: state.temp === 2 ? 'Wild: unlikely words get a real chance, so it stops making sense.' : state.temp === 0 ? 'Safe: the likeliest word nearly always wins.' : '',
      deeper: 'Each word has a score. Softmax turns the scores into chances, after dividing them by the temperature. This is why a chatbot can answer the same question two ways. It’s also how it can sound sure and be wrong: it picks likely words, not checked facts.',
      choices: [
        action(state.writing ? 'Stop' : 'Let it write', () => { state.writing = !state.writing; writeClock = 1; mind.state.key = 'own'; render(); }, true),
        ...TEMPS.map(([label], i) => ({ ...action(label, () => { state.temp = i; showSentence({ again: false }); render(); }), pressed: i === state.temp })),
        action('New story', () => { lastGuess = null; state.writing = false; mind.read(mind.state.key === 'hungry' ? 'rain' : 'hungry'); }),
      ],
      actions: [back(), next()],
    };
  }
  return {
    kicker,
    title: 'It all came from practice',
    body: 'Nobody put any of this in. It began as random numbers. It read little stories, guessed each next word, measured its error and rolled downhill, 9,000 times. Watch the map and its writing come together.',
    fact: state.practice === 0 ? 'Random numbers know nothing.' : state.practice === mind.steps.length - 1 ? 'Every group on the map was found, not given.' : '',
    deeper: 'Each round reads 192 stories, and only the dials are kept: it doesn’t store the stories. The error stops at 0.74 and not zero because several next words are often fair. Chatbots then go through more training, on people’s opinions of their answers. The map is redrawn at each stage and lined up with the last.',
    choices: [
      action(state.playing ? 'Pause' : 'Play', () => {
        state.playing = !state.playing;
        playClock = 1.5;
        if (state.playing && state.practice >= mind.steps.length - 1) practiceAt(0);
        render();
      }, true),
      ...mind.steps.map((n, k) => ({ ...action(n === 0 ? 'Start' : n.toLocaleString('en-US'), () => { state.playing = false; practiceAt(k); }), pressed: k === state.practice })),
    ],
    actions: [back(), next('Finish')],
  };
}

function content() {
  if (busy) return { kicker: 'AI foundations', title: 'Waking the model…', body: '', actions: [] };
  const toStep = () => { state.page = 'step'; render(); };
  if (state.page === 'rooms') return roomsCard('aif', rig, action, toStep);
  if (state.page === 'people' && presence) return presenceCard(presence, action, toStep);
  return stepContent();
}
function tools() {
  if (busy || state.page !== 'step') return [];
  const list = [];
  if (presence?.state.status === 'online') {
    const p = presence.state;
    const open = () => { state.page = 'people'; render(); };
    list.push(p.joined ? action(`People · ${p.here}`, open) : action(p.online > 1 ? `Join ${p.online - 1} here` : 'Join others', () => { presence.join(); open(); }));
  }
  list.push(action('Change room', () => { state.page = 'rooms'; cardOpen = true; render(); }));
  return list;
}
/** The card's place in the headset: off to your left, clear of the stage, turned towards you. */
function placePanel() {
  const a = -0.85;
  panel.place(rig.headPosition(), new Vector3(Math.sin(a), 0, Math.cos(a)), null, { distance: 1.05, drop: 0.25 });
}

function render() {
  if (!panel) return;
  cardDirty = false;
  const data = content();
  document.querySelectorAll('[data-step]').forEach((b) => {
    const n = +b.dataset.step;
    b.disabled = busy;
    b.toggleAttribute('aria-current', n === state.step);
    b.classList.toggle('done', n < state.step);
  });
  document.querySelectorAll('[data-chapter]').forEach((c, i) => c.classList.toggle('here', i === 0 ? FRUIT_STEP(state.step) : MODEL_STEP(state.step)));
  ui.menu.disabled = busy;
  if (inXr()) {
    ui.card.hidden = true;
    if (!cardOpen) return panel.hide();
    const wasVisible = panel.visible;
    const deep = state.deeper && data.deeper;
    const swap = data.swaps?.items.slice(0, 4) ?? [];
    panel.setContent({
      ...data,
      body: deep ? data.deeper : data.body,
      fact: deep ? '' : [data.fact, swap.length && `${data.swaps.label}:`].filter(Boolean).join('\n'),
      choices: deep ? [] : [...swap, ...(data.choices ?? [])],
      tools: [...(data.deeper ? [action(deep ? 'Back to the step' : 'Go deeper', () => { state.deeper = !state.deeper; render(); })] : []), ...tools()],
      onClose: close,
    });
    if (!wasVisible) placePanel();
    return;
  }
  panel.hide();
  ui.card.hidden = !cardOpen;
  if (!cardOpen) return;
  ui.kicker.textContent = data.kicker;
  ui.title.textContent = data.title;
  ui.body.textContent = data.body;
  ui.body.hidden = !data.body;
  ui.fact.textContent = data.fact ?? '';
  ui.fact.hidden = !data.fact;
  ui.deeper.hidden = !data.deeper;
  ui.deeperText.textContent = data.deeper ?? '';
  ui.deeper.open = state.deeper;
  ui.dials.hidden = !data.dials;
  const button = (a) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = a.primary ? 'btn btn-primary' : 'btn';
    b.textContent = a.label;
    b.disabled = busy;
    if (a.pressed != null) b.setAttribute('aria-pressed', a.pressed);
    b.addEventListener('click', a.onClick);
    return b;
  };
  ui.swaps.hidden = !data.swaps;
  ui.swapLabel.textContent = data.swaps?.label ?? '';
  ui.swapList.replaceChildren(...(data.swaps?.items ?? []).map(button));
  ui.choices.hidden = !data.choices?.length;
  ui.choices.replaceChildren(...(data.choices ?? []).map(button));
  ui.actions.replaceChildren(...data.actions.map(button));
}
/** Only the live numbers changed: refresh the card's text without rebuilding it, a few times a second. */
let factClock = 0;
function refreshCard(dt) {
  factClock += dt;
  if (!cardDirty || factClock < 0.2) return;
  factClock = 0;
  if (inXr()) return render();
  cardDirty = false;
  const data = content();
  ui.fact.textContent = data.fact ?? '';
  ui.fact.hidden = !data.fact;
}
function close() {
  cardOpen = false;
  state.page = 'step';
  render();
  if (!inXr()) canvas.focus({ preventScroll: true });
}
ui.deeper.addEventListener('toggle', () => { if (!ui.deeper.hidden) state.deeper = ui.deeper.open; });
ui.dialInputs.forEach((input, i) => input.addEventListener('input', () => setDial(i, +input.value)));
// The card changed size, or the window did: the scene moves into the room that's left.
new ResizeObserver(() => { if (framed && !inXr()) aimFrame(); }).observe(ui.card);

// ---------------------------------------------------------------- pointing and clicking

const fruitOf = (mesh) => {
  const id = mesh?.metadata?.fruit;
  return id === undefined ? null : fruits.find((f) => f.id === id) ?? null;
};
/** What a ray is on: { do() } or null. */
function target(ray, hit) {
  const s = state.step;
  const mesh = hit?.hit ? hit.pickedMesh : null;
  if (s === 1) {
    const fr = fruitOf(mesh);
    if (fr) return { do: () => select(state.selected === fr ? null : fr) };
    const kind = mesh?.metadata?.basket;
    if (kind && state.selected) return { do: () => sortInto(state.selected, kind) };
  }
  if (s === 2 || s === 3) return mesh?.metadata?.dial !== undefined ? { do() {} } : null;
  if (s === 4 && mesh?.metadata?.terrain) return { do: () => { state.learning = false; setDials(landscape.dialsAt(hit.pickedPoint)); render(); } };
  if (CHOOSE(s)) {
    const i = mesh?.metadata?.choice ?? chooser.pick(ray);
    chooser.hover(i);
    if (i >= 0 && chooser.list[i]) return { do: () => { state.writing = false; mind.state.key = 'own'; addWord(chooser.list[i].id); } };
  }
  if (s === 7 || s === 9 || s === 10 || s === 11) {
    const i = mesh?.metadata?.word;
    if (i >= 1 && i <= mind.state.ids.length) return { do: () => selectWord(i) };
  }
  if (s === 8) {
    const i = stars.under(ray);
    stars.hover(i);
    if (i > 0) return { do: () => { stars.pick(i === stars.picked ? -1 : i); render(); } };
  }
  if (s === 10) {
    const i = neurons.under(ray);
    neurons.hover(i);
    if (i >= 0) return { do: () => { neurons.pick(i); render(); } };
  }
  return null;
}
scene.onPointerObservable.add((info) => {
  if (busy) return;
  const xr = info.event?.pointerType === 'xr';
  const move = info.type === PointerEventTypes.POINTERMOVE;
  if (!move && info.type !== (xr ? PointerEventTypes.POINTERDOWN : PointerEventTypes.POINTERTAP)) return;
  if (move && (xr || info.event.buttons)) return;
  const hit = xr ? info.pickInfo : scene.pick(scene.pointerX, scene.pointerY);
  const ray = xr ? hit?.ray : scene.createPickingRay(scene.pointerX, scene.pointerY, Matrix.Identity(), camera);
  if (!ray) return;
  if (xr && panel.isCard(hit?.pickedMesh)) return;
  const on = target(ray, hit);
  if (move) canvas.style.cursor = on ? 'pointer' : '';
  else on?.do();
});

// ---------------------------------------------------------------- the headset's hands

function grabbables() {
  const list = [];
  if (state.step === 1) {
    for (const fr of fruits) {
      list.push({
        fr,
        reach: 0.11,
        position: () => fr.root.getAbsolutePosition(),
        grab(anchor) {
          tweens.delete(fr.root);
          fr.root.setParent(anchor);
          if (state.selected) select(null);
        },
        move() {},
        release() {
          fr.root.setParent(null);
          fr.root.rotationQuaternion = null;
          fr.root.rotation.set(0, fr.turn, 0);
          const at = fr.root.getAbsolutePosition();
          for (const kind of ['apple', 'orange']) {
            const b = lab.baskets[kind].at;
            if (Math.hypot(at.x - b.x, at.z - b.z) < 0.28 && at.y > b.y - 0.05 && at.y < b.y + 0.5) {
              if (fr.label === kind) moveTo(fr.root, fr.home, 0.3, 0.02);
              else sortInto(fr, kind);
              return;
            }
          }
          // Let go anywhere else: it goes back where it was.
          moveTo(fr.root, fr.home, 0.4, 0.05);
        },
      });
    }
  }
  if (state.step === 2 || state.step === 3) {
    machine.handles.forEach((h, i) => list.push({
      dial: i,
      reach: 0.1,
      position: () => h.getAbsolutePosition(),
      grab() {},
      move: (hand) => setDial(i, machine.dialFromHand(i, hand)),
      release: () => render(),
    }));
  }
  if (state.step === 4) {
    list.push({
      ball: true,
      reach: 0.13,
      position: () => landscape.ball.getAbsolutePosition(),
      grab() {
        state.learning = false;
        ballHeld = true;
      },
      move(hand) {
        landscape.ball.position.copyFrom(hand);
        state.w = landscape.dialsAt(hand);
        boardDirty = machineDirty = cardDirty = true;
      },
      release(hand) {
        ballHeld = false;
        setDials(landscape.dialsAt(hand));
        render();
      },
    });
  }
  return list;
}

// ---------------------------------------------------------------- start

function buildBar() {
  ui.steps.replaceChildren(...CHAPTERS.map(([name, list]) => {
    const c = document.createElement('div');
    c.className = 'chapter';
    c.dataset.chapter = name;
    const p = document.createElement('p');
    p.textContent = name;
    const row = document.createElement('div');
    for (const [n, label] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.step = n;
      b.disabled = true;
      b.title = label;
      b.innerHTML = '<i></i><span></span>';
      b.lastChild.textContent = label;
      b.addEventListener('click', () => goTo(n));
      row.append(b);
    }
    c.append(p, row);
    return c;
  }));
}

async function start() {
  const modelReady = createMind();
  modelReady.catch(() => {});
  await fontsReady();
  hall = await createHall(scene, { phone });
  hall.bloom(camera);
  lab = createLab(scene);
  board = createBoard(scene);
  machine = createMachine(scene, { onDial: (i, v) => setDial(i, v) });
  machine.onDragging((on) => (on ? camera.detachControl() : camera.attachControl(canvas, true)));
  landscape = createLandscape(scene);
  graph = createGraph(scene);
  motes = createSprites(scene, 'motes', glowTexture(scene), 6);
  fruits = FIRST_FRUIT.map((f, i) => {
    const fr = makeFruit(scene, f, i);
    fr.home = tableSpot(i, fr.radius);
    fr.root.position.copyFrom(fr.home);
    return fr;
  });
  for (const m of [...lab.casters, ...machine.meshes, ...fruits.flatMap((f) => f.meshes), landscape.ball]) hall.shadows.addShadowCaster(m, false);
  for (const f of fruits) f.root.receiveShadows = true;

  mind = await modelReady;
  sentence = createSentence(scene);
  chooser = createChooser(scene);
  columns = createColumns(scene);
  stars = createStars(scene, mind);
  attention = createAttention(scene);
  neurons = createNeurons(scene, mind);
  tower = createTower(scene, mind);
  practice = createPractice(scene, mind);
  mind.onChange((why) => {
    if (!MODEL_STEP(state.step)) return;
    if (why === 'sentence') state.word = openingWord(state.step);
    state.word = Math.min(state.word ?? 1, mind.state.ids.length);
    showSentence({ instant: why === 'sentence', again: why !== 'add' });
    if (why === 'sentence' || why === 'add') fly();
    render();
  });

  panel = createCard(scene, { name: 'aif-card', width: 0.9, height: 0.78 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'aif',
    getPose: () => (inXr() ? xrPose(rig) : orbitPose(camera, hall.floors)),
    onChange: (p) => {
      refreshBar(p);
      if (inXr() && cardOpen && !busy) cardDirty = true;
    },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls'));
  refreshBar(presence.state);
  try {
    if (await xrSupported()) rig = await createXr(scene, { floorMeshes: hall.floors, start: { position: STAND(0), lookAt: new Vector3(0, 1.5, 2.3) } });
  } catch (e) {
    console.warn('[aif] VR unavailable', e);
  }
  if (rig) {
    ui.vr.hidden = false;
    document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    grab = attachGrab(scene, rig, {
      items: grabbables,
      rayItem: (mesh) => {
        const all = grabbables();
        const fr = fruitOf(mesh);
        if (fr) return all.find((g) => g.fr === fr) ?? null;
        if (mesh.metadata?.ball) return all.find((g) => g.ball) ?? null;
        if (mesh.metadata?.dial !== undefined) return all.find((g) => g.dial === mesh.metadata.dial) ?? null;
        return null;
      },
    });
    let frames = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered);
      frames = entered ? 0 : -1;
      grab.dropAll();
      showSentence({ instant: true });
      if (!entered) {
        render();
        fly();
      }
    });
    // A few frames in, take the visitor to the step's place and open the card.
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (frames < 0 || ++frames < 6) return;
      frames = -1;
      cardOpen = true;
      rig.moveTo(STAND(state.step), new Vector3(0, 1.35, 2.3)).then(() => { panel.hide(); render(); });
    });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { cardOpen = true; panel.hide(); render(); }, close });
  }
  startHeadsetLog(() => ({ fps: Math.round(engine.getFps()), draws: scene.getActiveMeshes().length, xr: inXr(), step: state.step, word: state.word }));

  dataChanged();
  setDials(START_DIALS);
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    const s = state.step;
    stepTweens(dt);
    if (s === 1) stepSparks(dt);
    learnTick(dt);
    trainTick();
    drawFruitSide(dt);
    if (s === 3) machine.tick(dt);
    if (s === 4) landscape.tick();
    if (s === 2 || s === 3 || s === 5) graph.tick(dt);
    stars.tick(dt);
    if (WORDS(s)) sentence.tick(dt);
    if (CHOOSE(s)) chooser.tick(dt);
    if (s === 7) columns.tick(dt);
    if (s === 9) attention.tick(dt);
    if (s === 10) neurons.tick(dt);
    if (s === 11) tower.tick(dt);
    writeTick(dt);
    if (s === 13) playTick(dt);
    refreshCard(dt);
    if (!inXr()) flyStep(dt);
  });

  // Hide the loading screen once the shaders are compiled, so nothing pops in (8 s at most). Not
  // scene.whenReadyAsync: the presence toast's texture stays unready until it first shows.
  const until = performance.now() + 8000;
  const meshes = [...fruits.flatMap((f) => f.meshes), ...machine.meshes, ...landscape.meshes, hall.floor, ...lab.casters];
  await new Promise((done) => {
    const check = () => (meshes.every((m) => m.isReady(true)) || performance.now() > until ? done() : setTimeout(check, 100));
    check();
  });
  continueInVr(rig, ui.vr);
  ui.loading.hidden = true;
  ui.hint.hidden = false;
  busy = false;
  const asked = +params.get('step');
  goTo(asked >= 1 && asked <= LAST ? asked : 0);
  if (aim) {
    camera.target.copyFrom(aim.target);
    Object.assign(camera, { alpha: aim.alpha, beta: aim.beta, radius: aim.radius });
    offset = { x: aim.cx, y: aim.cy };
  }
}

buildBar();
ui.menu.addEventListener('click', () => { cardOpen = !cardOpen || state.page !== 'step'; state.page = 'step'; render(); fly(); });
ui.vr.addEventListener('click', async () => {
  ui.vr.disabled = true;
  try {
    await rig.enter();
  } catch (e) {
    console.warn('[aif] Enter VR failed', e);
  } finally {
    ui.vr.disabled = false;
  }
});
ui.retry.addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', () => { close(); fly(); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
  if (e.target.matches?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey || busy) return;
  if (e.key === 'm' || e.key === 'M') { cardOpen = !cardOpen; state.page = 'step'; render(); fly(); }
  if (e.key === 'ArrowRight' && state.step < LAST) goTo(state.step + 1);
  if (e.key === 'ArrowLeft' && state.step > 0) goTo(state.step - 1);
});
let wasTall = null;
window.addEventListener('resize', () => {
  engine.resize();
  if (busy) return;
  if (wasTall !== tall()) {
    wasTall = tall();
    showSentence({ instant: true, again: false });
  }
  fly();
});
engine.runRenderLoop(() => scene.render());
if (params.has('xrdebug')) window.aif = { scene, camera, state, engine, goTo, sortRest, setDials, render, selectWord, addWord, TILE_H, get mind() { return mind; }, get stars() { return stars; } };
start().catch((e) => {
  console.error('[aif]', e);
  ui.loadingText.textContent = 'This could not load. Please try again.';
  ui.retry.hidden = false;
});

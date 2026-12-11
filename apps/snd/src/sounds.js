// How the mouth makes each of the 44 sounds: the poses it goes through (the shapes are in models/scene.json, from
// assets-src/snd/head.py), whether the voice is on, and one line on how to do it.
// A step moves to its pose in `move` seconds and holds it for `hold`; a sound repeats its steps.

const hold = (pose) => [{ pose, move: 0.5, hold: 2 }];
/** One sound that slides into another. */
const glide = (from, to) => [{ pose: from, move: 0.4, hold: 0.55 }, { pose: to, move: 0.7, hold: 0.65 }];
/** A sound that starts by moving on, like w. */
const onset = (pose) => [{ pose, move: 0.35, hold: 0.6 }, { pose: 'schwa', move: 0.35, hold: 0.45 }];
/** The air held back, then let go. */
const stop = (pose) => [{ pose, move: 0.25, hold: 0.85 }, { pose: 'schwa', move: 0.12, hold: 0.65, puff: true }];
const stopThen = (pose, then) => [{ pose, move: 0.25, hold: 0.7 }, { pose: then, move: 0.12, hold: 0.9, puff: true }];

const sound = (steps, tip, { voiced = true, hiss = 0 } = {}) => ({ steps, tip, voiced, hiss });
const quiet = (steps, tip, hiss = 0) => sound(steps, tip, { voiced: false, hiss });

export const MOUTHS = {
  // vowels
  schwa: sound(hold('schwa'), 'Let everything go loose: tongue in the middle, lips at rest, jaw barely open.'),
  'short-a': sound(hold('ae'), 'Drop your jaw and keep your tongue low and forward.'),
  'short-e': sound(hold('eh'), 'Open your jaw halfway, with your tongue forward and a little raised.'),
  'short-i': sound(hold('ih'), 'Keep your tongue high and forward, but relaxed. Lips relaxed too.'),
  'long-e': sound(hold('ee'), 'Push your tongue high and forward, and spread your lips as if to smile.'),
  'short-o': sound(hold('ah'), 'Drop your jaw and pull your tongue low and back. Lips relaxed.'),
  er: sound(hold('er'), 'Pull your tongue back and bunch it up in the middle of your mouth, touching nothing in front.'),
  'short-oo': sound(hold('ou'), 'Raise the back of your tongue and round your lips loosely.'),
  'long-oo': sound(hold('oo'), 'Raise the back of your tongue high and push your lips out into a small circle.'),
  'short-u': sound(hold('uh'), 'Drop your jaw a little and let your tongue rest low in the middle.'),
  'long-u': sound(glide('ee', 'oo'), 'Start with your tongue high and forward, as in yes, then slide it back as your lips go round.'),
  'aw-sound': sound(hold('ao'), 'Drop your jaw, pull your tongue back, and round your lips.'),
  // vowels that slide
  'long-a': sound(glide('ei', 'ih'), 'Start with your tongue forward and halfway up, then slide it higher as your jaw closes.'),
  'long-o': sound(glide('o', 'ow'), 'Start with your lips round, then make the circle smaller as your tongue goes up and back.'),
  'diphthong-ow': sound(glide('a', 'ow'), 'Start with your mouth wide open, then raise the back of your tongue and round your lips.'),
  'diphthong-oy': sound(glide('ao', 'ih'), 'Start with round lips and your tongue back, then slide your tongue forward as your lips relax.'),
  'long-i': sound(glide('a', 'ih'), 'Start with your mouth wide open, then slide your tongue up and forward.'),
  near: sound(glide('ih', 'schwa'), 'Start with your tongue high and forward, then let it drop to the middle.'),
  square: sound(glide('eh', 'schwa'), 'Start with your tongue forward and halfway up, then let it drop to the middle.'),
  cure: sound(glide('ou', 'schwa'), 'Start with round lips and your tongue high at the back, then let both relax.'),
  // the air held, then let go
  p: quiet(stop('p'), 'Close your lips, hold the air, and let it go with a puff. No voice.'),
  b: sound(stop('p'), 'Close your lips, hold the air, and let it go with your voice on.'),
  t: quiet(stop('t'), 'Press your tongue tip to the ridge behind your top teeth, then let go with a puff. No voice.'),
  d: sound(stop('t'), 'Press your tongue tip to the ridge behind your top teeth, then let go with your voice on.'),
  k: quiet(stop('k'), 'Press the back of your tongue to the soft palate, then let go with a puff. No voice.'),
  g: sound(stop('k'), 'Press the back of your tongue to the soft palate, then let go with your voice on.'),
  ch: quiet(stopThen('t', 'sh'), 'Stop the air as for t, then let it out through sh. No voice.', 0.9),
  j: sound(stopThen('t', 'sh'), 'Stop the air as for d, then let it out through zh, with your voice on.', { hiss: 0.7 }),
  // the air squeezed through
  f: quiet(hold('f'), 'Rest your top teeth on your lower lip and blow. No voice.', 0.7),
  v: sound(hold('f'), 'Rest your top teeth on your lower lip and hum: you feel it buzz.', { hiss: 0.6 }),
  'th-voiceless': quiet(hold('th'), 'Put your tongue tip lightly between your teeth and blow. No voice.', 0.7),
  'th-voiced': sound(hold('th'), 'Put your tongue tip lightly between your teeth and hum: you feel it buzz.', { hiss: 0.55 }),
  s: quiet(hold('s'), 'Bring your tongue close to the ridge behind your top teeth and hiss. No voice.', 1),
  z: sound(hold('s'), 'Bring your tongue close to the ridge behind your top teeth and buzz.', { hiss: 0.8 }),
  sh: quiet(hold('sh'), 'Pull your tongue back a little from s, round your lips and blow. No voice.', 0.9),
  zh: sound(hold('sh'), 'Make sh, then turn your voice on.', { hiss: 0.7 }),
  h: quiet(hold('h'), 'Open your mouth and breathe out from your throat. No voice.', 0.35),
  // through the nose
  m: sound(hold('m'), 'Close your lips and hum: the soft palate drops and the air goes out of your nose.'),
  n: sound(hold('n'), 'Press your tongue tip to the ridge behind your top teeth and hum through your nose.'),
  ng: sound(hold('ng'), 'Press the back of your tongue to the soft palate and hum through your nose.'),
  // and the rest
  l: sound(hold('l'), 'Touch your tongue tip to the ridge behind your top teeth. The air goes round its sides.'),
  r: sound(hold('r'), 'Bunch your tongue up and back, touching nothing in front, and round your lips a little.'),
  w: sound(onset('w'), 'Push your lips out into a tight circle, then open them quickly.'),
  y: sound(onset('ee'), 'Raise your tongue high and forward, as for ee, then let it drop quickly.'),
};

/** The order and the groups of the chart of all the sounds. */
export const CHART = [
  ['Vowels', ['long-e', 'short-i', 'short-e', 'short-a', 'short-u', 'schwa', 'er', 'short-o', 'aw-sound', 'short-oo', 'long-oo']],
  ['Vowels that slide', ['long-a', 'long-i', 'diphthong-oy', 'long-o', 'diphthong-ow', 'long-u', 'near', 'square', 'cure']],
  ['Consonants', ['p', 'b', 't', 'd', 'k', 'g', 'ch', 'j', 'f', 'v', 'th-voiceless', 'th-voiced', 's', 'z', 'sh', 'zh', 'h', 'm', 'n', 'ng', 'l', 'r', 'w', 'y']],
];

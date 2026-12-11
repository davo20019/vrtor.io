import guides from './guides.json' with { type: 'json' };

export const GUIDES = guides;
export const GUIDE_BY_ID = Object.fromEntries(guides.map((g) => [g.id, g]));
// Two sounds that are easy to mix up: three pairs of words that differ only by them, two sentences, and how to tell them apart.
const lesson = (id, title, sounds, pairs, sentences, tip, more = {}) => ({
  id, title, sounds, pairs, sentences, tip, words: pairs[0], symbols: sounds.map((s) => GUIDE_BY_ID[s].ipa),
  objects: ['symbol', 'symbol'], accent: 'American English', kind: 'Vowels', ...more,
});
const C = { kind: 'Consonants' }, GB = { accent: 'British English' };
export const LESSONS = [
  lesson('ship-sheep', 'Ship or sheep?', ['short-i', 'long-e'], [['ship', 'sheep'], ['sit', 'seat'], ['bit', 'beat']],
    ['The ship is big.', 'The sheep is eating.'],
    'For /ɪ/, relax your tongue a little lower. For /iː/, bring it higher and farther forward. Listen to the vowel quality as well as its length.',
    { objects: ['ship', 'sheep'] }),
  lesson('cat-cut', 'Cat or cut?', ['short-a', 'short-u'], [['cat', 'cut'], ['cap', 'cup'], ['hat', 'hut']],
    ['The cat is on the mat.', 'Cut the paper.'],
    'For /æ/, open your jaw and keep your tongue forward. For /ʌ/, relax the tongue toward the center. Keep both vowels voiced.',
    { objects: ['cat', 'scissors'] }),
  lesson('bed-bad', 'Bed or bad?', ['short-e', 'short-a'], [['bed', 'bad'], ['pen', 'pan'], ['men', 'man']],
    ['The red bed is best.', 'The bad cat sat.'],
    'For /ɛ/, open your jaw halfway. For /æ/, drop it farther and lower your tongue.'),
  lesson('pen-pain', 'Pen or pain?', ['short-e', 'long-a'], [['pen', 'pain'], ['get', 'gate'], ['let', 'late']],
    ['The pen is red.', 'The train is late.'],
    'For /ɛ/, hold your tongue still. For /eɪ/, slide it up as your jaw closes.'),
  lesson('full-fool', 'Full or fool?', ['short-oo', 'long-oo'], [['full', 'fool'], ['pull', 'pool'], ['look', 'Luke']],
    ['The cup is full.', 'The pool is blue.'],
    'For /ʊ/, round your lips loosely. For /u/, push them out into a small circle and raise the back of your tongue.'),
  lesson('not-note', 'Not or note?', ['short-o', 'long-o'], [['not', 'note'], ['cot', 'coat'], ['rod', 'road']],
    ['It is not hot.', 'The road is closed.'],
    'For /ɑ/, drop your jaw and leave your lips relaxed. For /oʊ/, round your lips and close the circle as you go.'),
  lesson('jaw-joy', 'Jaw or joy?', ['aw-sound', 'diphthong-oy'], [['jaw', 'joy'], ['ball', 'boil'], ['all', 'oil']],
    ['The ball is small.', 'The boy found a coin.'],
    'Both start with round lips and your tongue back. For /ɔ/, stay there. For /ɔɪ/, slide your tongue forward.'),
  lesson('mouse-mice', 'Mouse or mice?', ['diphthong-ow', 'long-i'], [['mouse', 'mice'], ['how', 'high'], ['loud', 'lied']],
    ['The mouse is in the house.', 'I like the night sky.'],
    'Both start wide open. For /aʊ/, end with round lips and your tongue back. For /aɪ/, end with your tongue forward.'),
  lesson('tuna-tuner', 'Tuna or tuner?', ['schwa', 'er'], [['tuna', 'tuner'], ['cheetah', 'cheater'], ['panda', 'pander']],
    ['The panda ate a banana.', 'The nurse saw a bird.'],
    'For /ə/, let your tongue rest in the middle. For the American /ər/, pull it back and bunch it up.', { symbols: ['ə', 'ər'] }),
  lesson('food-feud', 'Food or feud?', ['long-oo', 'long-u'], [['food', 'feud'], ['coo', 'cue'], ['moot', 'mute']],
    ['The pool is cool.', 'The music is beautiful.'],
    'For /u/, start with round lips. For /ju/, start with your tongue forward, as in yes, then round them.'),
  lesson('ear-air', 'Ear or air?', ['near', 'square'], [['ear', 'air'], ['cheer', 'chair'], ['hear', 'hair']],
    ['Come here, my dear.', 'Take care of your hair.'],
    'For /ɪə/, start with your tongue high and your jaw nearly closed. For /eə/, start with your jaw halfway open.', GB),
  lesson('cue-cure', 'Cue or cure?', ['long-u', 'cure'], [['cue', 'cure'], ['pew', 'pure'], ['few', 'fewer']],
    ['Only a few knew.', 'The water is pure.'],
    'For /ju/, end with your lips round. For /jʊə/, let your lips and tongue relax at the end.', { ...GB, symbols: ['ju', 'jʊə'] }),
  lesson('thin-sin', 'Thin or sin?', ['th-voiceless', 's'], [['thin', 'sin'], ['think', 'sink'], ['thumb', 'sum']],
    ['The book is thin.', 'Think before you speak.'],
    'For /θ/, put your tongue tip lightly between your front teeth and let air pass. For /s/, keep the tongue behind the teeth. Neither sound uses vocal-fold vibration.',
    { ...C, objects: ['thin', 'apple'] }),
  lesson('vest-best', 'Vest or best?', ['v', 'b'], [['vest', 'best'], ['very', 'berry'], ['vote', 'boat']],
    ['The vest is blue.', 'Do your best.'],
    'For /v/, touch your upper teeth to your lower lip and keep the air flowing. For /b/, close both lips, then release. Both sounds are voiced.',
    { ...C, objects: ['vest', 'trophy'] }),
  lesson('right-light', 'Right or light?', ['r', 'l'], [['right', 'light'], ['rock', 'lock'], ['road', 'load']],
    ['Turn right at the river.', 'Please leave the light on.'],
    'For /r/, pull your tongue back so that its tip touches nothing. For /l/, touch it to the ridge behind your top teeth.', C),
  lesson('west-vest', 'West or vest?', ['w', 'v'], [['west', 'vest'], ['wet', 'vet'], ['whale', 'veil']],
    ['The wind is from the west.', 'The vet is very kind.'],
    'For /w/, round your lips and keep your teeth away from them. For /v/, rest your top teeth on your lower lip.', { ...C, objects: ['symbol', 'vest'] }),
  lesson('sheep-cheap', 'Sheep or cheap?', ['sh', 'ch'], [['sheep', 'cheap'], ['shoes', 'choose'], ['wash', 'watch']],
    ['She has new shoes.', 'Choose a cheap chair.'],
    'For /ʃ/, let the air flow all along. For /tʃ/, stop it first with your tongue, then let it go.', { ...C, objects: ['sheep', 'symbol'] }),
  lesson('cheap-jeep', 'Cheap or jeep?', ['ch', 'j'], [['cheap', 'jeep'], ['choke', 'joke'], ['rich', 'ridge']],
    ['The chair was cheap.', 'The judge told a joke.'],
    'Your mouth does the same for both. For /tʃ/, only air. For /dʒ/, turn your voice on.', C),
  lesson('yam-jam', 'Yam or jam?', ['y', 'j'], [['yam', 'jam'], ['yet', 'jet'], ['yolk', 'joke']],
    ['Yes, the yam is yellow.', 'The jam is in the jar.'],
    'For /j/, your tongue comes close to the roof of your mouth but never touches it in the middle. For /dʒ/, it stops the air first.', C),
  lesson('hello-yellow', 'Hello or yellow?', ['h', 'y'], [['hello', 'yellow'], ['hard', 'yard'], ['hear', 'year']],
    ['Hello from the house on the hill.', 'The yard is yellow this year.'],
    'For /h/, breathe out with your mouth open. For /j/, raise your tongue high and forward with your voice on.', C),
  lesson('pan-fan', 'Pan or fan?', ['p', 'f'], [['pan', 'fan'], ['pin', 'fin'], ['pull', 'full']],
    ['The pan is hot.', 'The fan is fast.'],
    'For /p/, close both lips, then let go. For /f/, rest your top teeth on your lower lip and blow.', C),
  lesson('fan-van', 'Fan or van?', ['f', 'v'], [['fan', 'van'], ['ferry', 'very'], ['leaf', 'leave']],
    ['The fish is fresh.', 'The van is over there.'],
    'Your mouth does the same for both. For /f/, only air. For /v/, turn your voice on and feel your lip buzz.', C),
  lesson('ten-den', 'Ten or den?', ['t', 'd'], [['ten', 'den'], ['time', 'dime'], ['town', 'down']],
    ['It is ten past two.', 'The dog lies down.'],
    'Your tongue does the same for both. /t/ lets go with a puff of air. /d/ has your voice, and hardly any puff.', C),
  lesson('coat-goat', 'Coat or goat?', ['k', 'g'], [['coat', 'goat'], ['card', 'guard'], ['cold', 'gold']],
    ['The coat is black.', 'The goat is big.'],
    'The back of your tongue does the same for both. /k/ lets go with a puff of air. /g/ has your voice, and hardly any puff.', C),
  lesson('sip-zip', 'Sip or zip?', ['s', 'z'], [['sip', 'zip'], ['Sue', 'zoo'], ['price', 'prize']],
    ['See the sun on the sea.', 'The zoo is busy.'],
    'Your mouth does the same for both. /s/ is a hiss of air. For /z/, turn your voice on and it buzzes.', C),
  lesson('breeze-breathe', 'Breeze or breathe?', ['z', 'th-voiced'], [['breeze', 'breathe'], ['closing', 'clothing'], ['Zen', 'then']],
    ['The zoo is closed.', 'They went there together.'],
    'For /z/, keep your tongue behind your teeth. For /ð/, put its tip lightly between them.', C),
  lesson('day-they', 'Day or they?', ['d', 'th-voiced'], [['day', 'they'], ['dare', 'there'], ['doze', 'those']],
    ['Today is a good day.', 'They are over there.'],
    'For /d/, your tongue stops the air behind your top teeth. For /ð/, its tip goes between your teeth and the air flows on.', C),
  lesson('beige-bays', 'Beige or bays?', ['zh', 'z'], [['beige', 'bays'], ['rouge', 'ruse'], ['composure', 'composer']],
    ['It is usually a pleasure.', 'The zebra is at the zoo.'],
    'For /ʒ/, pull your tongue back a little and round your lips. For /z/, bring it forward behind your teeth.', C),
  lesson('map-nap', 'Map or nap?', ['m', 'n'], [['map', 'nap'], ['mine', 'nine'], ['mice', 'nice']],
    ['The map is mine.', 'Nine is a nice number.'],
    'Both go out through your nose. For /m/, close your lips. For /n/, open them and press your tongue behind your top teeth.', C),
  lesson('win-wing', 'Win or wing?', ['n', 'ng'], [['win', 'wing'], ['thin', 'thing'], ['ran', 'rang']],
    ['We can win again.', 'The king is singing a song.'],
    'Both go out through your nose. For /n/, the tip of your tongue closes the mouth. For /ŋ/, the back does.', C),
];

export function guideUrl(id) {
  if (!GUIDE_BY_ID[id]) return 'https://www.learnenglishsounds.com/en';
  const url = new URL(`https://www.learnenglishsounds.com/en/sounds/${id}`);
  url.searchParams.set('ref', 'vrtor');
  url.searchParams.set('utm_source', 'vrtor.io');
  url.searchParams.set('utm_medium', 'sound-lab');
  return url.href;
}

// Balance both sounds across three pairs, then shuffle; answers never depend on spelling cues.
export function makeRound(lesson, random = Math.random) {
  const questions = lesson.pairs.flatMap((pair, pairIndex) => pair.map((word, answer) => ({ pairIndex, word, answer })));
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions;
}

export function initialSelection(search) {
  const params = new URLSearchParams(search);
  const sound = params.get('sound');
  const lesson = params.get('lesson');
  if (lesson && LESSONS.some((l) => l.id === lesson)) return { lesson, sound: null };
  if (sound && GUIDE_BY_ID[sound]) return { sound, lesson: null };
  return { lesson: null, sound: null };
}

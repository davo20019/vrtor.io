import { Engine, ArcRotateCamera } from '@babylonjs/core';
import {
  createCard, createXr, xrSupported, createMenuControls, continueInVr,
  createPresence, mountPresenceControls, presenceCard, orbitPose, xrPose, roomsCard,
} from '@vrtor/xr-shell';
import { buildWorld, V } from './world.js';
import { GUIDES, GUIDE_BY_ID, LESSONS, guideUrl, makeRound, initialSelection } from './lessons.js';
import { readProgress, saveProgress, completeRound, addRecording, reviewLesson } from './progress.js';
import { createAudio } from './audio.js';
import { STATIONS, stationFor } from './spatial.js';
import { sonogram } from './sonogram.js';
import './style.css';

const $ = (selector) => document.querySelector(selector);
const ui = {
  canvas: $('#scene'), loading: $('.loading'), card: $('.card'), kicker: $('.card-kicker'),
  title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'),
  choices: $('.card-choices'), actions: $('.card-actions'), status: $('.audio-status'), vr: $('[data-enter-vr]'),
};
const engine = new Engine(ui.canvas, true, { xrCompatible: true, stencil: true }, true);
let world, camera, panel, rig, presence;
let view = 'home', previousView = 'home', lesson = LESSONS[0], selectedGuide = GUIDES[0];
let round = [], question = 0, correct = 0, response = null, heard = false;
let mouthSide = 0, speakIndex = 0, libraryPage = 0, libraryCategory = 'All', cardOpen = true;
let progress;
try { progress = readProgress(localStorage); } catch { progress = {}; }
let storageAvailable = true;
const audio = createAudio(() => { if (panel) render(false); }, {
  // The sound wall shows what's heard and said.
  example: (url, player) => drawSound(url, () => fetch(url).then((r) => r.arrayBuffer()), 'example', player),
  mine: (player) => world.wall.follow('mine', player),
  recording: (bands) => { mineDrawn++; world.wall.live(bands); },
  recorded: (blob) => drawSound(null, () => blob.arrayBuffer(), 'mine'),
  silence: () => { mineDrawn++; world?.wall.clear('mine'); world?.wall.rest(); },
});
const drawn = new Map();
let mineDrawn = 0;
async function drawSound(url, read, track, player) {
  const turn = mineDrawn;
  if (track === 'mine') world.wall.endLive();
  try {
    let sound = url && drawn.get(url);
    if (!sound) { sound = await sonogram(await read(), { cut: track === 'mine' }); if (url) drawn.set(url, sound); }
    // A sound that has been stopped or replaced meanwhile isn't drawn.
    if (track === 'mine' ? turn === mineDrawn : !player.paused || player.ended) world.wall.show(track, sound, player?.ended ? null : player);
  } catch (error) { console.warn('[snd] Sound not drawn', error); }
}
const inXr = () => !!rig?.inXr();
const button = (label, onClick, primary = false) => ({ label, onClick, primary });
const mappedMouth = { 'short-i': 'ih', 'long-e': 'ee', 'short-a': 'ae', 'short-u': 'uh', 'th-voiceless': 'th', s: 's', v: 'v', b: 'b' };
const categories = ['All', 'Vowels', 'Consonants', 'Diphthongs'];

function persist() {
  try { storageAvailable = saveProgress(localStorage, progress); } catch { storageAvailable = false; }
}
function setQuery(values = {}) {
  const params = new URLSearchParams(location.search);
  params.delete('lesson'); params.delete('sound');
  for (const [key, value] of Object.entries(values)) params.set(key, value);
  history.replaceState(null, '', `${location.pathname}${params.size ? `?${params}` : ''}`);
}
function navigate(next) {
  const before = stationFor(view);
  audio.cancel(); world?.stopComparison(); world?.wall.clear('example'); view = next;
  cardOpen = !['preview', 'listen', 'feedback', 'mouth', 'speak'].includes(next);
  render();
  if (!inXr()) frame();
  else if (stationFor(next) !== before || next === 'preview') focusStation();
}
function home() { setQuery(); navigate('home'); }
function begin(id) {
  lesson = LESSONS.find((l) => l.id === id) ?? LESSONS[0];
  round = []; question = correct = speakIndex = mouthSide = 0; response = null; heard = false;
  setQuery({ lesson: lesson.id }); navigate('preview');
}
function openGuide(id) {
  selectedGuide = GUIDE_BY_ID[id] ?? GUIDES[0];
  setQuery({ sound: selectedGuide.id }); navigate('guide');
}
function startRound() {
  round = makeRound(lesson); question = correct = 0; response = null; heard = false;
  navigate('listen');
}
async function listen(slow = false) {
  const current = round[question];
  if (!current || view !== 'listen') return;
  const played = await audio.play(current.word, 'American English', slow);
  if (played && view === 'listen' && current === round[question]) { heard = true; render(false); }
}
function choose(side) {
  if (view === 'preview') { mouthSide = side; audio.play(lesson.words[side]); render(false); return; }
  if (view === 'mouth') { world.stopComparison(); mouthSide = side; sceneKey = ''; render(false); return; }
  if (view !== 'listen' || response !== null) return;
  if (!heard) { audio.state.message = 'Press Listen before choosing.'; render(false); return; }
  const q = round[question];
  response = side;
  if (side === q.answer) correct++;
  audio.cancel(); view = 'feedback'; render(false);
}
function nextQuestion() {
  if (question + 1 >= round.length) {
    progress = completeRound(progress, lesson.id, correct); persist(); mouthSide = 0; navigate('mouth');
  } else { question++; response = null; heard = false; navigate('listen'); }
}
function speakingText() { return speakIndex < 2 ? lesson.words[speakIndex] : lesson.sentences[speakIndex - 2]; }
function record(id) {
  // Practice never broadcasts a recording to other visitors. Talking stays muted afterward.
  if (presence?.state.micOn) presence.setMic(false);
  audio.record(() => { progress = addRecording(progress, id); persist(); });
}
function recordLabel() {
  return audio.state.recording ? 'Stop recording' : audio.state.requesting ? 'Waiting for mic…' : 'Record myself';
}
async function visitGuide(id) {
  audio.cancel();
  try { await rig?.exit(); } catch { /* Navigation also ends the XR session. */ }
  location.assign(guideUrl(id));
}
function libraryItems() {
  return GUIDES.filter((g) => libraryCategory === 'All' ||
    (libraryCategory === 'Vowels' && g.category.startsWith('Vowel')) ||
    (libraryCategory === 'Consonants' && g.category === 'Consonant') ||
    (libraryCategory === 'Diphthongs' && g.category.includes('Diphthong')));
}
function showLibrary() { setQuery(); libraryPage = 0; navigate('library'); }
function people() { previousView = view; navigate('people'); }
function content() {
  const p = progress[lesson.id];
  const recordingActions = (text, accent, id) => [
    button('Listen to example', () => audio.play(text, accent)),
    button(recordLabel(), () => record(id), true),
    ...(audio.state.hasRecording ? [button('Play my recording', () => audio.playRecording())] : []),
  ];
  if (view === 'rooms') return roomsCard('snd', rig, button, () => navigate(previousView));
  if (view === 'people') return presenceCard(presence, button, () => navigate(previousView));
  if (view === 'home') return {
    kicker: 'English sounds', title: 'Hear the difference. Find your voice.',
    body: 'Pick two words that sound alike. Hear them, sort them by ear, look inside a mouth as it says them, then record yourself and see the two voices side by side.',
    fact: 'Free · American English · No sign-in',
    choices: LESSONS.map((l, i) => button(`${String(i + 1).padStart(2, '0')}  ${l.title}`, () => begin(l.id))),
    actions: [button('Start with ship / sheep', () => begin('ship-sheep'), true), button('All 44 guides', showLibrary)],
  };
  if (view === 'preview') return {
    kicker: 'Step 1 / Listen together', title: lesson.title,
    body: `These words differ by one sound: /${lesson.symbols[0]}/ and /${lesson.symbols[1]}/. Tap each one to hear it. Then try six listening questions.`,
    fact: lesson.id === 'thin-sin' ? 'A thin book, and the apple of the first sin. You will also hear think / sink and thumb / sum.' : 'Listen for the sound, rather than the spelling.',
    choices: lesson.words.map((word, i) => button(`/${lesson.symbols[i]}/ · ${word}`, () => choose(i))),
    actions: [button('Back', home), button('Start listening game', startRound, true)],
  };
  if (view === 'listen') {
    const q = round[question], words = lesson.pairs[q.pairIndex];
    return {
      kicker: `Step 2 / Listening · ${question + 1} of ${round.length}`, title: 'What did you hear?',
      body: 'Press Listen, then choose the word: tap it and then the gold ring, or use the buttons here. Listen as often as you like.',
      fact: inXr() ? 'Squeeze to grab a word, then let go over the gold ring. Or point and tap it, then the ring.' : '',
      choices: words.map((word, i) => button(word, () => choose(i))),
      actions: [button('Listen', () => listen(), true), button('Listen slower', () => listen(true))],
    };
  }
  if (view === 'feedback') {
    const q = round[question], right = response === q.answer;
    return {
      kicker: `Listening · ${question + 1} of ${round.length}`, title: right ? 'You heard it!' : 'Listen to the contrast.',
      body: `The word was “${q.word}”, with /${lesson.symbols[q.answer]}/. ${right ? 'Notice the sound that made the difference.' : lesson.tip}`,
      fact: `${correct} correct so far. ${right ? 'Keep going.' : 'Mistakes help you find what to practice.'}`,
      choices: lesson.pairs[q.pairIndex].map((word) => button(`Hear ${word}`, () => audio.play(word))),
      actions: [button(question === round.length - 1 ? 'See the mouth position' : 'Next question', nextQuestion, true)],
    };
  }
  if (view === 'mouth') return {
    kicker: 'Step 3 / See the sound', title: `/${lesson.symbols[mouthSide]}/ as in ${lesson.words[mouthSide]}`,
    body: lesson.tip,
    fact: 'The beads are the air. The vocal folds light up when the voice is on. Tap the tongue, teeth or lips.',
    choices: lesson.words.map((word, i) => button(`Show /${lesson.symbols[i]}/ · ${word}`, () => choose(i))),
    actions: [button(world.comparing ? 'Stop comparison' : 'Compare movement', () => { if (!world.compareMouth(lesson.mouth, lesson.symbols)) world.setMouth(lesson.mouth[mouthSide], lesson.symbols[mouthSide]); render(false); }),
      button('Rotate left', () => world.rotateMouth(-1)), button('Rotate right', () => world.rotateMouth(1)),
      button('Hear this sound', () => { world.stopComparison(); world.setMouth(lesson.mouth[mouthSide], lesson.symbols[mouthSide]); audio.play(lesson.words[mouthSide]); }), button('Practice speaking', () => { speakIndex = 0; navigate('speak'); }, true)],
  };
  if (view === 'speak') return {
    kicker: `Step 4 / Speak & compare · ${speakIndex + 1} of 4`, title: speakingText(),
    body: 'Listen, say it aloud, then record yourself. Play your recording and the example one after the other. What would you change on your next attempt?',
    fact: 'The wall draws the example in amber and your voice in green: time goes across, pitch goes up. It is a picture, not a score. Recordings stay in this tab.',
    actions: [...recordingActions(speakingText(), 'American English', lesson.id), button(speakIndex === 3 ? 'Finish lesson' : 'Next practice', () => {
      if (speakIndex < 3) { speakIndex++; navigate('speak'); } else navigate('complete');
    })],
  };
  if (view === 'complete') return {
    kicker: 'Lesson complete', title: `${correct} / 6 sounds recognized`,
    body: `You practiced /${lesson.symbols[0]}/ and /${lesson.symbols[1]}/ in words and sentences. ${correct < 5 ? 'Try this contrast again in your next session.' : 'Try another contrast, then come back for a quick review.'}`,
    fact: `Listening best: ${p?.best ?? 0}/6 · Speaking: ${p?.recordings ?? 0} recordings made. ${storageAvailable ? 'Progress saved in this browser.' : 'Browser storage is unavailable; progress lasts for this visit.'}`,
    actions: [button('Try again', () => begin(lesson.id)), button('Next recommended', () => begin(reviewLesson(progress, LESSONS).id), true)],
    choices: lesson.sounds.map((id) => button(`Guide: /${GUIDE_BY_ID[id].ipa}/`, () => visitGuide(id))),
  };
  if (view === 'library') {
    const list = libraryItems(), pages = Math.ceil(list.length / 6);
    libraryPage = Math.max(0, Math.min(libraryPage, pages - 1));
    return {
      kicker: `Sound library / ${libraryCategory} · ${libraryPage + 1} of ${pages}`, title: 'Explore every sound.',
      body: 'Choose a guide to hear an example, read the mouth instructions, and record yourself. Regional entries are labeled in their guide.',
      choices: list.slice(libraryPage * 6, (libraryPage + 1) * 6).map((g) => button(`/${g.ipa}/ · ${g.example}`, () => openGuide(g.id))),
      actions: [button('Category', () => { libraryCategory = categories[(categories.indexOf(libraryCategory) + 1) % categories.length]; libraryPage = 0; render(false); }),
        ...(libraryPage > 0 ? [button('Previous', () => { libraryPage--; render(false); })] : []),
        ...(libraryPage < pages - 1 ? [button('Next page', () => { libraryPage++; render(false); }, true)] : [])],
    };
  }
  if (view === 'guide') {
    const g = selectedGuide, contrast = LESSONS.find((l) => l.sounds.includes(g.id));
    return {
      kicker: `${g.category} / ${g.accent}`, title: `/${g.ipa}/ as in ${g.example}`,
      body: g.mouth,
      fact: `Examples: ${g.words.join(', ')}. ${g.id === 'long-u' ? '/ju/ combines a consonant glide and a vowel.' : ''}`,
      actions: [...recordingActions(g.example, g.accent, `guide-${g.id}`), button('Full guide ↗', () => visitGuide(g.id))],
      choices: contrast ? [button('Practice this contrast', () => begin(contrast.id))] : [],
    };
  }
  if (view === 'progress') return {
    kicker: 'Your practice / Saved on this device', title: 'One sound at a time.',
    body: 'Listening shows your best score out of six. Speaking shows how many recordings you made; it is not a pronunciation score.',
    fact: storageAvailable ? 'Pick a contrast to practice again.' : 'Browser storage is unavailable. Progress lasts for this visit.',
    choices: LESSONS.map((l) => {
      const p = progress[l.id];
      return button(`${l.words.join(' / ')} · ${p?.best ?? 0}/6 · ${p?.recordings ?? 0} recordings`, () => begin(l.id));
    }),
    actions: [button('Lessons', home), button('Review a contrast', () => begin(reviewLesson(progress, LESSONS).id), true)],
  };
  return {};
}

let sceneKey = '';
function updateWorld() {
  const q = round[question];
  const pair = ['listen', 'feedback'].includes(view) && q ? lesson.pairs[q.pairIndex] : lesson.words;
  const key = `${view}:${lesson.id}:${pair.join('-')}:${mouthSide}:${speakIndex}:${selectedGuide.id}`;
  if (key === sceneKey) return;
  sceneKey = key;
  const useObjects = pair[0] === lesson.words[0];
  world.setChoices(useObjects ? lesson.objects : ['symbol', 'symbol'], pair);
  world.showMouth(['mouth', 'speak'].includes(view) || (view === 'guide' && !!mappedMouth[selectedGuide.id]));
  if (view === 'guide' && mappedMouth[selectedGuide.id]) world.setMouth(mappedMouth[selectedGuide.id], selectedGuide.ipa);
  else world.setMouth(lesson.mouth[view === 'speak' ? speakIndex % 2 : mouthSide], lesson.symbols[view === 'speak' ? speakIndex % 2 : mouthSide]);
}

// Where the page's camera looks from, for each step: what it aims at, how far off, and how it's turned.
const SHOTS = {
  home: { target: [0.75, 1.5, 1.0], radius: 5.1, alpha: -1.62, beta: 1.46 },
  listen: { target: [0, 1.2, -0.45], radius: 3.1, alpha: -Math.PI / 2, beta: 1.36 },
  mouth: { target: [2.6, 1.52, 3], radius: 3.3, alpha: -1.64, beta: 1.5 },
  speak: { target: [-2.1, 1.68, 4], radius: 5.0, alpha: -1.5, beta: 1.5 },
};
const narrow = () => innerWidth <= 800;
let shot = null, flight = null;
function shotFor() {
  if (['preview', 'listen', 'feedback'].includes(view)) return 'listen';
  if (view === 'mouth' || (view === 'guide' && mappedMouth[selectedGuide.id])) return 'mouth';
  return view === 'speak' ? 'speak' : 'home';
}
/** Frames the step on the page: the room stays clear of the card on the left. */
function frame(cut = false) {
  const name = shotFor();
  if (inXr() || !camera || (name === shot && !cut)) return;
  shot = name;
  const s = SHOTS[name], tall = camera.getEngine().getAspectRatio(camera);
  // As wide a view as was planned for, on any screen; a phone's keeps the middle.
  const need = { home: 2.25, listen: 1.35, mouth: 1.25, speak: 2.5 }[name], room = narrow() ? tall * 0.98 : tall * (1 - 440 / innerWidth) ;
  const radius = Math.max(s.radius, need / (Math.tan(camera.fov / 2) * Math.max(0.4, room)));
  const across = narrow() ? 0 : Math.tan(camera.fov / 2) * radius * tall * (430 / innerWidth) * 0.86;
  const to = { target: V(...s.target), radius: Math.min(radius, camera.upperRadiusLimit), alpha: s.alpha, beta: s.beta, off: across };
  const from = { target: camera.target.clone(), radius: camera.radius, alpha: camera.alpha, beta: camera.beta, off: camera.targetScreenOffset.x };
  flight = { from, to, t: cut || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0 };
  if (flight.t === 1) fly(0);
}
function fly(dt) {
  if (!flight) return;
  flight.t = Math.min(1, flight.t + dt / 1.3);
  const t = flight.t, k = t * t * t * (t * (6 * t - 15) + 10), { from, to } = flight, mix = (a, b) => a + (b - a) * k;
  camera.setTarget(V(mix(from.target.x, to.target.x), mix(from.target.y, to.target.y), mix(from.target.z, to.target.z)), false, false, true);
  camera.alpha = mix(from.alpha, to.alpha); camera.beta = mix(from.beta, to.beta); camera.radius = mix(from.radius, to.radius); camera.targetScreenOffset.x = mix(from.off, to.off);
  if (t === 1) flight = null;
}

let moving = false, moveQueued = false;
async function focusStation() {
  if (!inXr()) { frame(); return; }
  moveQueued = true;
  if (moving) return;
  moving = true;
  try {
    while (moveQueued && inXr()) {
      moveQueued = false;
      const s = STATIONS[stationFor(view)];
      await rig.moveTo(V(...s.position), V(...s.lookAt));
      if (inXr() && cardOpen) render();
    }
  } catch (error) { console.warn('[snd] Station move failed', error); }
  finally { moving = false; }
}

function render(place = true) {
  if (!panel) return;
  updateWorld();
  const data = content();
  world.setActivity({
    view, inXr: inXr(), playing: audio.state.playing, station: stationFor(view), heard, recording: audio.state.recording, busy: audio.state.recording || audio.state.requesting,
    title: data.title, teaching: lesson.tip, status: audio.state.message || (view === 'feedback' ? `Answer: ${round[question].word} · ${correct} correct` : ''),
    hint: view === 'listen' ? (heard ? 'Squeeze to grab the word and let go over the gold ring, or tap it and then the ring.' : 'Press Listen, then find the word you heard.') : view === 'preview' ? 'Tap an object to hear it, then start the listening game.' : view === 'speak' ? 'Read it off the music stand. Listen, record yourself, and compare the two pictures on the wall.' : '',
    actions: [...(['mouth', 'feedback'].includes(view) ? (data.choices ?? []) : []), ...(data.actions ?? [])],
  });
  if (inXr()) {
    ui.card.hidden = true;
    if (!cardOpen) { panel.hide(); return; }
    const busy = audio.state.recording || audio.state.requesting;
    const tools = busy ? [] : [button('Lessons', home), button('Library', showLibrary), button('Progress', () => navigate('progress')), button('People', people), button('Rooms', () => { previousView = view; navigate('rooms'); })];
    const guarded = (items) => items?.map((a) => ({ ...a, onClick: () => { if (!busy || a.label === 'Stop recording') a.onClick(); } }));
    panel.setContent({ ...data, actions: guarded(data.actions), choices: guarded(data.choices), fact: audio.state.message || data.fact, tools, onClose: () => {
      if (busy) return;
      cardOpen = false; render(false);
    } });
    if (place || !panel.visible) {
      const f = rig.headForward(), a = -0.55;
      panel.place(rig.headPosition(), V(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a)), null, { distance: 1.35 });
    }
    return;
  }
  panel.hide(); ui.card.hidden = false;
  ui.card.dataset.view = view;
  ui.kicker.textContent = data.kicker;
  ui.title.textContent = data.title;
  ui.body.textContent = data.body;
  ui.fact.textContent = data.fact || '';
  ui.fact.hidden = !data.fact;
  ui.status.textContent = audio.state.message;
  const createButton = (a) => {
    const element = document.createElement('button'); element.type = 'button';
    element.textContent = a.label; element.className = a.primary ? 'primary' : '';
    element.disabled = audio.state.requesting || (audio.state.recording && a.label !== 'Stop recording');
    element.addEventListener('click', a.onClick); return element;
  };
  ui.choices.replaceChildren(...(data.choices ?? []).map(createButton));
  if (view === 'mouth') ui.choices.children[mouthSide]?.classList.add('on');
  ui.actions.replaceChildren(...(data.actions ?? []).map(createButton));
  $('[data-home]').disabled = $('[data-library]').disabled = $('[data-progress]').disabled = audio.state.recording || audio.state.requesting;
}

async function start() {
  world = await buildWorld(engine, choose, (k) => { $('.loading-bar i').style.transform = `scaleX(${k})`; });
  camera = new ArcRotateCamera('lab camera', SHOTS.home.alpha, SHOTS.home.beta, SHOTS.home.radius, V(...SHOTS.home.target), world.scene);
  camera.fov = 0.82; camera.lowerRadiusLimit = 1.2; camera.upperRadiusLimit = 9;
  camera.lowerBetaLimit = 0.7; camera.upperBetaLimit = 1.62;
  camera.lowerAlphaLimit = -Math.PI * 0.82; camera.upperAlphaLimit = -Math.PI * 0.18;
  camera.panningSensibility = 0; camera.wheelDeltaPercentage = 0.01; camera.pinchDeltaPercentage = 0.01;
  camera.minZ = 0.05; camera.maxZ = 60; camera.attachControl(ui.canvas, true);
  ui.canvas.addEventListener('pointerdown', () => { flight = null; });
  ui.canvas.addEventListener('wheel', () => { flight = null; }, { passive: true });
  addEventListener('resize', () => { engine.resize(); frame(true); });
  world.scene.onBeforeRenderObservable.add(() => {
    fly(Math.min(0.1, engine.getDeltaTime() / 1000));
    if (inXr()) return;
    // The camera stays inside the room: no farther back than the first wall.
    const t = camera.target, sb = Math.sin(camera.beta), dir = [Math.cos(camera.alpha) * sb, Math.cos(camera.beta), Math.sin(camera.alpha) * sb];
    let far = camera.radius;
    [[-5.3, 5.3], [0.25, 3.9], [-4.4, 4.9]].forEach(([lo, hi], i) => { const at = [t.x, t.y, t.z][i]; if (Math.abs(dir[i]) > 1e-4) far = Math.min(far, ((dir[i] > 0 ? hi : lo) - at) / dir[i]); });
    if (far < camera.radius) camera.radius = Math.max(camera.lowerRadiusLimit, far);
  });
  world.animateMouth(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  panel = createCard(world.scene, { name: 'sound-lab-menu', width: 0.86, height: 1.0 });
  let refreshPresence = () => {};
  presence = createPresence(world.scene, {
    subject: 'snd', getPose: () => inXr() ? xrPose(rig) : orbitPose(camera, [world.floor]),
    onChange(state) {
      // Even if B/Y turns on visitor voice, a practice recording stays private.
      if ((audio.state.recording || audio.state.requesting) && state.micOn) presence?.setMic(false);
      refreshPresence(state);
      if (view === 'people') render(false);
    },
  });
  refreshPresence = mountPresenceControls(presence, $('.presence-controls'));
  refreshPresence(presence.state);
  try {
    if (await xrSupported()) rig = await createXr(world.scene, {
      floorMeshes: [world.floor], start: { position: V(...STATIONS.listen.position), lookAt: V(...STATIONS.listen.lookAt) }, walk: false,
    });
  } catch (error) { console.warn('[snd] VR unavailable', error); }
  if (rig) {
    ui.vr.hidden = false;
    world.attachXr(rig);
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered);
      if (!entered) { audio.cancel(); render(); frame(true); }
    });
    let enteredFrames = 0;
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (!inXr()) { enteredFrames = 0; return; }
      if (++enteredFrames === 6) { cardOpen = !['preview', 'listen', 'feedback', 'mouth', 'speak'].includes(view); render(); focusStation(); }
    });
    createMenuControls(world.scene, rig, panel, { follow: false, open: () => { cardOpen = true; render(); }, close: () => {
      if (audio.state.recording || audio.state.requesting) return;
      cardOpen = false; render(false);
    } });
    presence.attachXr(rig.xr);
  }
  const selection = initialSelection(location.search);
  if (selection.lesson) begin(selection.lesson);
  else if (selection.sound) openGuide(selection.sound);
  else render();
  engine.resize(); frame(true);
  continueInVr(rig, ui.vr);
  ui.loading.hidden = true;
  $('[data-home]').disabled = $('[data-library]').disabled = $('[data-progress]').disabled = false;
  engine.runRenderLoop(() => world.scene.render());
  // Read-only inspection makes rendering and state smoke checks possible without a headset.
  window.__snd = { scene: world.scene, world, camera, panel, get state() {
    return { view, lesson: lesson.id, question, correct, heard, response, speakIndex, mouthSide, station: stationFor(view), selectedObject: world.interaction.held?.side ?? null, comparing: world.comparing, progress, audio: { ...audio.state } };
  } };
}

$('[data-home]').addEventListener('click', home);
$('[data-library]').addEventListener('click', showLibrary);
$('[data-progress]').addEventListener('click', () => navigate('progress'));
ui.vr.addEventListener('click', async () => {
  ui.vr.disabled = true;
  try { audio.cancel(); await rig.enter(); }
  catch (error) { console.warn('[snd] Enter VR failed', error); audio.state.message = 'VR could not start. Try Enter VR again, or keep practicing here.'; render(false); }
  finally { ui.vr.disabled = false; }
});
// Keep the audio controller usable when this page returns from the back/forward cache.
addEventListener('pagehide', () => audio.cancel());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { audio.cancel(); render(false); }
});
$('[data-retry]').addEventListener('click', () => location.reload());
start().catch((error) => {
  console.error('[snd] Sound Lab failed to start', error);
  $('.loading p').textContent = 'The Sound Lab could not load. Try again, or open the sound guides on Learn English Sounds.';
  $('[data-retry]').hidden = false;
});

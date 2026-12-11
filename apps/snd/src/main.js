import { Engine, ArcRotateCamera } from '@babylonjs/core';
import {
  createCard, createXr, xrSupported, createMenuControls, continueInVr,
  createPresence, mountPresenceControls, presenceCard, orbitPose, xrPose, roomsCard,
} from '@vrtor/xr-shell';
import { buildWorld, V } from './world.js';
import { GUIDES, GUIDE_BY_ID, LESSONS, guideUrl, makeRound, initialSelection } from './lessons.js';
import { readProgress, saveProgress, completeRound, addRecording, reviewLesson } from './progress.js';
import { createAudio } from './audio.js';
import { STATIONS, STATION_VIEWS, stationFor } from './spatial.js';
import { MOUTHS, CHART } from './sounds.js';
import { sonogram } from './sonogram.js';
import './style.css';

const $ = (selector) => document.querySelector(selector);
const ui = {
  canvas: $('#scene'), loading: $('.loading'), card: $('.card'), kicker: $('.card-kicker'),
  title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'),
  choices: $('.card-choices'), groups: $('.card-groups'), more: $('.card-more'), actions: $('.card-actions'), status: $('.audio-status'), vr: $('[data-enter-vr]'),
};
const engine = new Engine(ui.canvas, true, { xrCompatible: true, stencil: true }, true);
let world, camera, panel, rig, presence;
let view = 'home', previousView = 'home', lesson = LESSONS[0], selectedGuide = GUIDES[0];
let round = [], question = 0, correct = 0, response = null, heard = false;
let mouthSide = 0, speakIndex = 0, listPage = 0, cardOpen = true;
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
// Every sound, in the chart's order.
const ORDER = CHART.flatMap(([, ids]) => ids);
const POPULAR = ['ship-sheep', 'thin-sin', 'right-light', 'vest-best'];
/** In the headset's card, a long list comes six at a time. */
function paged(list) {
  const pages = Math.max(1, Math.ceil(list.length / 6));
  listPage = Math.max(0, Math.min(listPage, pages - 1));
  return { items: list.slice(listPage * 6, (listPage + 1) * 6), where: pages > 1 ? ` · ${listPage + 1} of ${pages}` : '', turn: [
    ...(listPage > 0 ? [button('Previous', () => { listPage--; render(false); })] : []),
    ...(listPage < pages - 1 ? [button('Next page', () => { listPage++; render(false); }, true)] : []),
  ] };
}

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
  cardOpen = !STATION_VIEWS.includes(next);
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
  const played = await audio.play(current.word, lesson.accent, slow);
  if (played && view === 'listen' && current === round[question]) { heard = true; render(false); }
}
function choose(side) {
  if (view === 'preview') { mouthSide = side; audio.play(lesson.words[side], lesson.accent); render(false); return; }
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
const lessonButton = (l) => ({ ...button(l.title, () => begin(l.id)), sub: l.symbols.map((x) => `/${x}/`).join('  ') });
function showList(name) { setQuery(); listPage = 0; navigate(name); }
const showLibrary = () => showList('library'), showLessons = () => showList('lessons'), showProgress = () => showList('progress');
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
    body: 'See how a mouth makes all 44 sounds of English. Learn to tell apart two that are alike, then record yourself and see the two voices side by side.',
    fact: 'Free · No sign-in',
    choices: POPULAR.map((id) => lessonButton(LESSONS.find((l) => l.id === id))),
    actions: [button('All 44 sounds', showLibrary, true), button(`All ${LESSONS.length} pairs`, showLessons)],
  };
  if (view === 'lessons') {
    const groups = ['Vowels', 'Consonants'].map((kind) => [kind, LESSONS.filter((l) => l.kind === kind).map(lessonButton)]);
    const pages = inXr() && paged(groups.flatMap(([, items]) => items));
    return {
      kicker: `${LESSONS.length} pairs${pages ? pages.where : ''}`, title: 'Which one did you hear?',
      body: 'The two words differ by one sound. Choose a pair to hear it, see it and say it.',
      ...(pages ? { choices: pages.items, actions: [button('All 44 sounds', showLibrary), ...pages.turn] } : { groups }),
    };
  }
  if (view === 'preview') return {
    kicker: 'Step 1 / Listen together', title: lesson.title,
    body: `These words differ by one sound: /${lesson.symbols[0]}/ and /${lesson.symbols[1]}/. Tap each one to hear it. Then try six listening questions.`,
    fact: lesson.id === 'thin-sin' ? 'A thin book, and the apple of the first sin. You will also hear think / sink and thumb / sum.' : lesson.accent === 'British English' ? 'These are sounds of British English, in a British voice.' : 'Listen for the sound, rather than the spelling.',
    choices: lesson.words.map((word, i) => button(`/${lesson.symbols[i]}/ · ${word}`, () => choose(i))),
    actions: [button('Back', showLessons), button('Start listening game', startRound, true)],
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
      choices: lesson.pairs[q.pairIndex].map((word) => button(`Hear ${word}`, () => audio.play(word, lesson.accent))),
      actions: [button(question === round.length - 1 ? 'See the mouth position' : 'Next question', nextQuestion, true)],
    };
  }
  if (view === 'mouth') return {
    kicker: 'Step 3 / See the sound', title: `/${lesson.symbols[mouthSide]}/ as in ${lesson.words[mouthSide]}`,
    body: lesson.tip,
    fact: 'The beads are the air. The vocal folds light up when the voice is on. Tap the tongue, teeth or lips.',
    choices: lesson.words.map((word, i) => button(`Show /${lesson.symbols[i]}/ · ${word}`, () => choose(i))),
    actions: [button(world.comparing ? 'Stop comparison' : 'Compare movement', () => { if (!world.compareMouth(lesson.sounds, lesson.symbols)) world.setMouth(lesson.sounds[mouthSide], lesson.symbols[mouthSide]); render(false); }),
      button('Rotate left', () => world.rotateMouth(-1)), button('Rotate right', () => world.rotateMouth(1)),
      button('Hear this sound', () => { world.stopComparison(); world.setMouth(lesson.sounds[mouthSide], lesson.symbols[mouthSide]); audio.play(lesson.words[mouthSide], lesson.accent); }), button('Practice speaking', () => { speakIndex = 0; navigate('speak'); }, true)],
  };
  if (view === 'speak') return {
    kicker: `Step 4 / Speak & compare · ${speakIndex + 1} of 4`, title: speakingText(),
    body: 'Listen, say it aloud, then record yourself. Play your recording and the example one after the other. What would you change on your next attempt?',
    fact: 'The wall draws the example in amber and your voice in green: time goes across, pitch goes up. It is a picture, not a score. Recordings stay in this tab.',
    actions: [...recordingActions(speakingText(), lesson.accent, lesson.id), button(speakIndex === 3 ? 'Finish lesson' : 'Next practice', () => {
      if (speakIndex < 3) { speakIndex++; navigate('speak'); } else navigate('complete');
    })],
  };
  if (view === 'complete') return {
    kicker: 'Lesson complete', title: `${correct} / 6 sounds recognized`,
    body: `You practiced /${lesson.symbols[0]}/ and /${lesson.symbols[1]}/ in words and sentences. ${correct < 5 ? 'Try this contrast again in your next session.' : 'Try another contrast, then come back for a quick review.'}`,
    fact: `Listening best: ${p?.best ?? 0}/6 · Speaking: ${p?.recordings ?? 0} recordings made. ${storageAvailable ? 'Progress saved in this browser.' : 'Browser storage is unavailable; progress lasts for this visit.'}`,
    actions: [button('Try again', () => begin(lesson.id)), button('Next recommended', () => begin(reviewLesson(progress, LESSONS).id), true)],
    choices: lesson.sounds.map((id) => button(`More on /${GUIDE_BY_ID[id].ipa}/`, () => openGuide(id))),
  };
  if (view === 'library') {
    const tile = (id) => {
      const g = GUIDE_BY_ID[id], open = () => openGuide(id);
      return inXr() ? button(`/${g.ipa}/ · ${g.example}`, open) : { ...button(g.ipa, open), sub: g.example };
    };
    const pages = inXr() && paged(ORDER.map(tile));
    return {
      kicker: `The sounds of English${pages ? pages.where : ''}`, title: 'All 44 sounds',
      body: 'Choose one to see how the mouth makes it, hear it, and say it yourself.',
      ...(pages ? { choices: pages.items, actions: [button('Pairs', showLessons), ...pages.turn] } : { chart: true, groups: CHART.map(([name, ids]) => [name, ids.map(tile)]) }),
    };
  }
  if (view === 'guide') {
    const g = selectedGuide, at = ORDER.indexOf(g.id), go = (by) => openGuide(ORDER[(at + by + ORDER.length) % ORDER.length]);
    return {
      kicker: `${g.category}${g.accent === 'British English' ? ' · British English' : ''} · ${at + 1} of ${ORDER.length}`, title: `/${g.ipa}/ as in ${g.example}`,
      body: MOUTHS[g.id].tip,
      fact: `Also in ${g.words.filter((w) => w !== g.example).join(', ')}.`,
      choices: LESSONS.filter((l) => l.sounds.includes(g.id)).slice(0, 2).map(lessonButton),
      actions: [...recordingActions(g.example, g.accent, `guide-${g.id}`), button('Previous', () => go(-1)), button('Next sound', () => go(1))],
      more: button('Full guide on Learn English Sounds ↗', () => visitGuide(g.id)),
    };
  }
  if (view === 'progress') {
    const done = LESSONS.filter((l) => progress[l.id]).map((l) => {
      const q = progress[l.id], sub = `${q.best}/6 · ${q.recordings} ${q.recordings === 1 ? 'recording' : 'recordings'}`;
      return inXr() ? button(`${l.words.join(' / ')} · ${sub}`, () => begin(l.id)) : { ...button(l.title, () => begin(l.id)), sub };
    });
    const pages = inXr() && paged(done);
    return {
      kicker: 'Your practice / Saved on this device', title: 'One sound at a time.',
      body: 'Listening shows your best score out of six. Speaking shows how many recordings you made; it is not a pronunciation score.',
      fact: !storageAvailable ? 'Browser storage is unavailable. Progress lasts for this visit.' : done.length ? 'Pick one to practice again.' : 'Nothing yet. Start with any pair.',
      choices: pages ? pages.items : done,
      actions: [button('All pairs', showLessons), ...(pages ? pages.turn : []), button('What to do next', () => begin(reviewLesson(progress, LESSONS).id), true)],
    };
  }
  return {};
}

let sceneKey = '', shownView = '';
function updateWorld() {
  const q = round[question];
  const pair = ['listen', 'feedback'].includes(view) && q ? lesson.pairs[q.pairIndex] : lesson.words;
  const key = `${view}:${lesson.id}:${pair.join('-')}:${mouthSide}:${speakIndex}:${selectedGuide.id}`;
  if (key === sceneKey) return;
  sceneKey = key;
  const useObjects = pair[0] === lesson.words[0];
  world.setChoices(useObjects ? lesson.objects : ['symbol', 'symbol'], pair);
  world.showMouth(['mouth', 'speak', 'guide'].includes(view));
  if (view === 'guide') world.setMouth(selectedGuide.id, selectedGuide.ipa);
  else { const side = view === 'speak' ? speakIndex % 2 : mouthSide; world.setMouth(lesson.sounds[side], lesson.symbols[side]); }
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
  if (view === 'mouth' || view === 'guide') return 'mouth';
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
    title: data.title, teaching: view === 'guide' ? MOUTHS[selectedGuide.id].tip : lesson.tip, status: audio.state.message || (view === 'feedback' ? `Answer: ${round[question].word} · ${correct} correct` : ''),
    hint: view === 'listen' ? (heard ? 'Squeeze to grab the word and let go over the gold ring, or tap it and then the ring.' : 'Press Listen, then find the word you heard.') : view === 'preview' ? 'Tap an object to hear it, then start the listening game.' : view === 'speak' ? 'Read it off the music stand. Listen, record yourself, and compare the two pictures on the wall.' : '',
    actions: [...(['mouth', 'feedback', 'guide'].includes(view) ? (data.choices ?? []) : []), ...(data.actions ?? [])],
  });
  if (inXr()) {
    ui.card.hidden = true;
    if (!cardOpen) { panel.hide(); return; }
    const busy = audio.state.recording || audio.state.requesting;
    const tools = busy ? [] : [button('Home', home), button('44 sounds', showLibrary), button('Pairs', showLessons), button('Progress', showProgress), button('People', people), button('Rooms', () => { previousView = view; navigate('rooms'); })];
    const guarded = (items) => items?.map((a) => ({ ...a, onClick: () => { if (!busy || a.label === 'Stop recording') a.onClick(); } }));
    panel.setContent({ ...data, actions: guarded([...(data.actions ?? []), ...(data.more ? [data.more] : [])]), choices: guarded(data.choices), fact: audio.state.message || data.fact, tools, onClose: () => {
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
    if (a.sub) { const sub = document.createElement('small'); sub.textContent = a.sub; element.append(' ', sub); }
    element.disabled = audio.state.requesting || (audio.state.recording && a.label !== 'Stop recording');
    element.addEventListener('click', a.onClick); return element;
  };
  ui.choices.replaceChildren(...(data.choices ?? []).map(createButton));
  ui.groups.replaceChildren(...(data.groups ?? []).flatMap(([name, items]) => {
    const heading = document.createElement('h2'), list = document.createElement('div');
    heading.textContent = name; list.className = data.chart ? 'chart' : 'card-choices'; list.append(...items.map(createButton));
    return [heading, list];
  }));
  ui.more.hidden = !data.more; ui.more.replaceChildren(...(data.more ? [createButton(data.more)] : []));
  if (view !== shownView) { shownView = view; ui.card.scrollTop = 0; }
  if (view === 'mouth') ui.choices.children[mouthSide]?.classList.add('on');
  ui.actions.replaceChildren(...(data.actions ?? []).map(createButton));
  for (const b of document.querySelectorAll('[data-home],[data-library],[data-lessons],[data-progress]')) b.disabled = audio.state.recording || audio.state.requesting;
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
      if (++enteredFrames === 6) { cardOpen = !STATION_VIEWS.includes(view); render(); focusStation(); }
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
  for (const b of document.querySelectorAll('[data-home],[data-library],[data-lessons],[data-progress]')) b.disabled = false;
  engine.runRenderLoop(() => world.scene.render());
  // Read-only inspection makes rendering and state smoke checks possible without a headset.
  window.__snd = { scene: world.scene, world, camera, panel, get state() {
    return { view, lesson: lesson.id, question, correct, heard, response, speakIndex, mouthSide, station: stationFor(view), selectedObject: world.interaction.held?.side ?? null, comparing: world.comparing, progress, audio: { ...audio.state } };
  } };
}

$('[data-home]').addEventListener('click', home);
$('[data-library]').addEventListener('click', showLibrary);
$('[data-lessons]').addEventListener('click', showLessons);
$('[data-progress]').addEventListener('click', showProgress);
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

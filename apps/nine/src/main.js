import { Color3, Color4, Engine, Scene, UniversalCamera, Vector3, DefaultRenderingPipeline } from '@babylonjs/core';
import { continueInVr, createCard, createMenuControls, createPresence, createSign, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn, beside } from '@vrtor/xr-shell';
import { buildTheatre, lightFlames, lamps, frontAt } from './theatre.js';
import { buildPeople, play } from './people.js';
import { stagePlan, buildDesks, BEETHOVEN } from './stage.js';
import { createAudio } from './audio.js';
import { parterreY, stageY, FRONT, PIT } from './plan.js';
import * as words from './words.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new Vector3(x, y, z);
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint'), sound: $('[data-sound]'), people: $('.people-status') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const audio = createAudio();
const keys = new Set();
const debug = new URLSearchParams(location.search).has('debug');
let scene, theatre, plan, people = null, walker, panel, rig, presence, signs = {};
let open = true, menu = 'home', page = 0, here = 'seat', peopleCard = false;
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });

// ---------- where you can be
let PLACES = {};
function places() {
  const seat = theatre.seats.find((s) => s.row === 5 && s.x > 0.5 && s.x < 1.0);
  const inBox = theatre.boxSeats.filter((s) => s.tier === 1 && s.box === 5 && s.x > 0 && !s.stand), box = inBox[Math.floor(inBox.length / 2)] ?? theatre.boxSeats[0];
  const gal = theatre.gallery.filter((s) => !s.stand && s.x > 0).sort((a, b) => a.z - b.z)[0];
  PLACES = {
    seat: { label: 'A seat in the parterre', feet: V(seat.x - 0.12, seat.y, seat.z - 0.15), eye: 1.22, at: V(0.2, 3.2, 3), walk: 'house' },
    box: { label: 'A box on the first tier', feet: V(box.x - box.nx * 0.2, box.y, box.z - box.nz * 0.2), eye: 1.25, at: V(0, 2.6, 2.5), walk: null },
    beethoven: { label: 'Where Beethoven stood', feet: V(BEETHOVEN.x, stageY(BEETHOVEN.z), BEETHOVEN.z - 0.05), eye: 1.52, at: V(BEETHOVEN.x - 0.3, 2.6, 6), walk: null },
    gallery: { label: 'The top gallery', feet: V(gal.x, gal.y, gal.z), eye: 1.2, at: V(0, 3, 2), walk: null },
    standing: { label: 'Standing at the back', feet: V(1.6, parterreY(-13.2), -13.2), eye: 1.62, at: V(0, 3, 2), walk: 'house' },
  };
  return [seat, box, gal];
}

// ---------- the evening
const show = { state: 'waiting', whole: false, turnAt: 'scherzo', burstDone: false, ovationUntil: 0, turnPrompt: false, turned: false, nextAfter: 0 };
const PROGRAMME = [
  ['scherzo', "The Scherzo's last minutes", () => start(2, 440)],
  ['finale', 'The Finale, from the start', () => start(4, 0)],
  ['freunde', 'The Finale from "O Freunde"', () => start(4, 352)],
  ['whole', 'The whole symphony', () => { show.whole = true; start(1, 0); }],
];
function start(n, from = 0) {
  if (n === 1 || !show.whole) show.whole = show.whole && n !== 1 ? show.whole : show.whole;
  audio.unlock(); audio.preload();
  show.state = 'playing'; show.burstDone = from > 110; show.turned = false; show.turnPrompt = false;
  audio.ambience('listening');
  audio.play(n, from, () => ended(n));
  setNamed('playing');
  people?.setBowing(true);
  signs.turn?.root.setEnabled(false);
  close();
}
function stopMusic() { audio.stop(); show.whole = false; show.state = 'waiting'; audio.ambience('waiting'); setNamed('waiting'); people?.setBowing(false); }
function ended(n) {
  people?.setBowing(false);
  const turnHere = (n === 2 && show.turnAt === 'scherzo') || (n === 4 && show.turnAt === 'end');
  if (n === 2 || n === 4) ovation(turnHere, n === 4);
  else setNamed('waiting');
  if (show.whole && n < 4) show.nextAfter = performance.now() + (n === 2 ? 26000 : 6000), show.next = n + 1;
  else show.whole = n < 4 && show.whole;
  if (n === 4) show.whole = false;
}
/** The applause. At the end of the Scherzo or of the whole, depending on the account you follow; Beethoven, facing
 *  the orchestra, doesn't hear it, until Caroline Unger turns him round. */
function ovation(turn, big) {
  show.state = 'ovation';
  audio.ambience('none');
  audio.burst(); audio.ovation();
  const until = performance.now() + (big ? 52000 : 30000);
  show.ovationUntil = until;
  ramp(0.85, 2500);
  const N = people?.named ?? {};
  play(N.umlauf, 'idle'); for (const k of ['sontag', 'haizinger', 'seipelt']) play(N[k], 'idle');
  play(N.schuppanzigh, 'idle');
  play(N.beethoven, turn ? (show.turnAt === 'end' ? 'still_after' : 'idle') : 'idle');
  if (!turn) { setTimeout(() => setNamed('waiting'), 4000); return; }
  setTimeout(() => {
    const u = N.unger; if (!u) return;
    play(u, 'tug_point', { loop: false });
    // her two tugs on the sleeve: 2.0 to 2.7 s into her movement
    setTimeout(() => tug(), 2000); setTimeout(() => tug(), 2400);
    setTimeout(() => {
      if (here === 'beethoven') { show.turnPrompt = true; signs.prompt?.root.setEnabled(true); placeSignBeside(signs.prompt, 0.9); }
      else play(N.beethoven, 'turn_bow', { loop: false });
    }, 2800);
  }, 3500);
}
function ramp(to, ms) {
  const from = show.wave ?? 0, t0 = performance.now();
  const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); show.wave = from + (to - from) * k; people?.setWaving(show.wave); if (k < 1) requestAnimationFrame(step); };
  step();
}
function tug() {
  if (here !== 'beethoven' || !rig?.inXr()) return;
  for (const c of rig.xr.input.controllers) if (c.inputSource.handedness === 'left') pulse(c, 0.8, 120);
}
function pulse(c, v, ms) {
  try { if (c.motionController?.pulse) c.motionController.pulse(v, ms); else c.inputSource.gamepad?.hapticActuators?.[0]?.pulse(v, ms); } catch { /* no haptics */ }
}
function setNamed(state) {
  const N = people?.named; if (!N) return;
  if (state === 'playing') { play(N.umlauf, 'beat'); play(N.schuppanzigh, 'play'); play(N.beethoven, 'beat'); }
  else { for (const k of Object.keys(N)) play(N[k], 'idle'); }
}
/** Beethoven marks each tempo with his whole body, Böhm said: up on his toes for the loud passages, crouching for the soft. */
let lastSwitch = 0;
function animateToMusic() {
  const N = people?.named; if (!N || show.state !== 'playing' || !audio.playing) return;
  const now = performance.now();
  const { db } = audio.level();
  if (now - lastSwitch > 2000) {
    lastSwitch = now;
    play(N.beethoven, db > -15 ? 'beat_loud' : db < -27 ? 'beat_soft' : 'beat');
  }
  // the soloists in the Finale, roughly: the bass from "O Freunde", then the quartet; between, they wait
  const t = audio.time, n = audio.movement;
  const sing = (a, b) => n === 4 && t > a && t < b;
  play(N.seipelt, sing(372, 577) || sing(1130, 1320) ? 'sing' : 'idle');
  for (const k of ['sontag', 'unger']) play(N[k], sing(455, 577) || sing(1130, 1320) ? 'sing' : 'idle');
  play(N.haizinger, sing(455, 577) || sing(600, 700) || sing(1130, 1320) ? 'sing' : 'idle');
}

// ---------- moving between places
let feet = V(0, 0, 0);
function goTo(key) {
  const p = PLACES[key]; here = key;
  const isB = key === 'beethoven';
  const b = people?.named.beethoven;
  if (b) for (const m of b.meshes) m.setEnabled ? m.setEnabled(!isB) : 0;
  audio.setDeaf(isB && show.deafHere !== false ? 1 : 0);
  if (inXr()) { rig.moveTo(p.feet, p.at); return; }
  feet = p.feet.clone();
  walker.position.copyFrom(feet.add(V(0, p.eye, 0))); walker.setTarget(p.at);
}
function walkable(x, z) {
  const zone = PLACES[here]?.walk;
  if (zone !== 'house') return null;
  if (z > PIT.front - PIT.depth - 0.4 || z < -15.6) return null;
  // inside the box fronts, with a margin
  let half = 7.4; for (let i = 1; i < FRONT.length; i++) if (FRONT[i][1] <= z) { const [a, b] = [FRONT[i - 1], FRONT[i]]; half = a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]); break; }
  if (Math.abs(x) > half - 0.35) return null;
  return parterreY(z);
}

// ---------- the card
function content() {
  if (peopleCard && presence) return presenceCard(presence, action, () => { peopleCard = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  if (menu === 'go') {
    return { kicker: 'The Ninth · Go to', title: 'Where to?', body: 'Pick a place in the house.', fact: '', actions: [...Object.entries(PLACES).map(([k, p]) => action(p.label, () => { menu = 'home'; goTo(k); close(); }, k === 'beethoven')), action('Back', () => { menu = 'home'; render(); })] };
  }
  if (menu === 'music') {
    const playing = show.state === 'playing';
    return { kicker: 'The Ninth · The music', title: 'What shall they play?', body: words.MUSIC, fact: playing ? `Now: movement ${audio.movement}` : '', actions: [...PROGRAMME.map(([, label, go]) => action(label, () => { menu = 'home'; go(); }, label.startsWith('The Scherzo'))), ...(playing ? [action('Stop', () => { stopMusic(); render(); })] : []), action('Back', () => { menu = 'home'; render(); })] };
  }
  if (menu === 'turn') {
    return { kicker: 'The Ninth · The record', title: 'When did she turn him?', body: words.TURN_CHOICE, fact: `Now: ${show.turnAt === 'scherzo' ? 'after the Scherzo' : 'at the end'}`, actions: [action('After the Scherzo', () => { show.turnAt = 'scherzo'; render(); }, show.turnAt === 'scherzo'), action('At the end', () => { show.turnAt = 'end'; render(); }, show.turnAt === 'end'), action('Back', () => { menu = 'home'; render(); })] };
  }
  if (menu === 'learn') {
    const p = words.PAGES[page], last = page === words.PAGES.length - 1;
    return { kicker: `The Ninth · ${page + 1} of ${words.PAGES.length}`, title: p.title, body: p.body, fact: p.fact ?? '', actions: [action('Close', close), ...(page ? [action('Back', () => { page -= 1; render(); })] : []), action(last ? 'Done' : 'Next', () => { if (last) { menu = 'home'; page = 0; close(); return; } page += 1; render(); }, true)] };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { peopleCard = true; render(); })] : [];
  const deafAction = here === 'beethoven' ? [action(audio.deaf > 0.5 ? 'Hear with your own ears' : 'Hear what he heard', () => { show.deafHere = !(audio.deaf > 0.5); audio.setDeaf(show.deafHere ? 1 : 0); render(); })] : [];
  return {
    kicker: 'Vienna · Kärntnertortheater · 7 May 1824',
    title: here === 'beethoven' ? 'Where Beethoven stood' : 'The first Ninth',
    body: here === 'beethoven' ? words.BEETHOVEN_HERE : words.INTRO,
    fact: inXr() ? 'A or X opens and closes this card. Right stick: teleport and turn.' : 'Drag to look. In the parterre, walk with WASD.',
    actions: [action('Hear the music', () => { menu = 'music'; render(); }, true), ...(here !== 'beethoven' ? [action('Stand where Beethoven stood', () => { show.deafHere = true; goTo('beethoven'); render(); })] : deafAction), action('Go to', () => { menu = 'go'; render(); }), action('The record', () => { menu = 'learn'; page = 0; render(); }), action('When was he turned?', () => { menu = 'turn'; render(); }), sound, ...extra],
  };
}
function render() {
  const data = content();
  document.body.classList.toggle('card-open', open);
  document.body.classList.toggle('walking', !inXr() && PLACES[here]?.walk === 'house');
  if (inXr()) {
    ui.card.hidden = true;
    if (!open) { panel.hide(); return; }
    panel.setContent({ ...data, onClose: close });
    panel.place(rig.headPosition(), beside(rig.headForward(), 0.5));
    return;
  }
  panel?.hide(); ui.card.hidden = !open;
  if (!open) return;
  ui.kicker.textContent = data.kicker; ui.title.textContent = data.title; ui.body.textContent = data.body; ui.fact.textContent = data.fact; ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = x.primary ? 'btn btn-primary' : 'btn'; b.textContent = x.label; b.addEventListener('click', x.onClick); return b; }));
  ui.sound.setAttribute('aria-pressed', String(audio.on));
}
function close() { open = false; peopleCard = false; menu = 'home'; render(); if (!inXr()) $('#scene').focus({ preventScroll: true }); }

// ---------- signs in the house
function sign(name, content, { width = 0.6, stand = false, bright = 0.75 } = {}) {
  const s = createSign(scene, { name, width, stand, bright, content });
  s.root.setEnabled(false);
  return s;
}
/** Puts a sign a little to one side of where the visitor looks, facing them. */
function placeSignBeside(s, dist = 1) {
  if (!s) return;
  const head = inXr() ? rig.headPosition() : walker.position, f = inXr() ? rig.headForward() : walker.getDirection(Vector3.Forward());
  const d = beside(V(f.x, 0, f.z).normalize(), 0.35);
  s.root.position.copyFrom(head.add(d.scale(dist)).add(V(0, -0.15, 0)));
  s.root.rotation.y = Math.atan2(d.x, d.z);
}

async function startScene() {
  scene = new Scene(engine);
  scene.clearColor = new Color4(0.03, 0.02, 0.015, 1);
  scene.skipPointerMovePicking = true;
  scene.ambientColor = new Color3(0, 0, 0);
  // the warm haze of some four hundred candles and oil lamps: far things sink a little into it
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.016; scene.fogColor = new Color3(0.11, 0.075, 0.045);
  plan = stagePlan();
  theatre = buildTheatre(scene, { desks: plan.desks });
  const desks = buildDesks(scene, plan.desks);
  const reserved = places();
  const L = lamps();
  const flames = [...(theatre.flames ?? []).map((p) => ({ p, size: 0.07 })), ...L.filter((l) => l.dir && l.p.y < 2).map((l) => ({ p: l.p.add(V(0, 0.06, 0)), size: 0.06 })), ...L.filter((l) => l.sconce).map((l) => ({ p: l.p, size: 0.06 })), ...desks.flames, { p: V(0, 10.75, -9.2), glow: 7 }];
  lightFlames(scene, flames);

  walker = new UniversalCamera('walk', V(0, 3, -8), scene);
  Object.assign(walker, { minZ: 0.05, maxZ: 120, fov: 1.0, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  goTo('box'); here = 'box';
  const pipeline = new DefaultRenderingPipeline('view', false, scene, [walker]);
  pipeline.imageProcessingEnabled = false; pipeline.samples = engine.webGLVersion > 1 ? 4 : 1;
  panel = createCard(scene, { name: 'nine-card', height: 0.96 });

  // signs: the welcome by your seat, the hearing at Beethoven's desk, the turn, the gallery
  signs.welcome = sign('sign-welcome', words.SIGN_WELCOME, { stand: true, width: 0.5 });
  const sp = PLACES.seat.feet; signs.welcome.root.position.set(0, parterreY(sp.z + 1.3), sp.z + 1.3); signs.welcome.root.rotation.y = -0.5;
  signs.welcome.root.setEnabled(true);
  signs.hearing = sign('sign-hearing', words.SIGN_HEARING, { width: 0.55 });
  signs.hearing.root.position.set(BEETHOVEN.x + 0.85, stageY(0.9) + 1.45, 0.85); signs.hearing.root.rotation.y = 0.55; signs.hearing.root.setEnabled(true);
  signs.prompt = sign('sign-prompt', words.SIGN_PROMPT, { width: 0.5, bright: 1 });
  signs.turn = sign('sign-turn', words.SIGN_TURN, { width: 0.62, bright: 1 });
  signs.gallery = sign('sign-gallery', words.SIGN_GALLERY, { width: 0.5 });
  { const g = PLACES.gallery.feet; signs.gallery.root.position.set(g.x - 0.9, g.y + 1.45, g.z + 0.35); signs.gallery.root.rotation.y = Math.atan2(-g.x, 2 - g.z) - 0.6; signs.gallery.root.setEnabled(true); }

  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'nine',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && peopleCard) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: theatre.floors, near: false, start: { position: PLACES.box.feet, lookAt: PLACES.box.at } }); } catch (e) { console.warn('[nine] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    rig.camera.minZ = 0.05; rig.camera.maxZ = 120;
    let frames = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1;
      if (entered) goTo(here);
      if (!entered) { goTo(here); render(); }
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }

  // the house is there: show it now, and let the people come in while you look
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false;
  render();
  continueInVr(rig, ui.vr);
  ui.people.hidden = false; ui.people.textContent = 'The audience is coming in…';
  const near = [PLACES.seat.feet, PLACES.box.feet, PLACES.gallery.feet, PLACES.beethoven.feet];
  people = await buildPeople(scene, theatre, plan, { places: near.map((p) => ({ x: p.x, y: p.y, z: p.z })), reserved, onProgress: (f) => { ui.people.textContent = `The audience is coming in… ${Math.round(f * 100)}%`; } });
  ui.people.hidden = true;
  if (here === 'beethoven') goTo('beethoven');
  setNamed(show.state === 'playing' ? 'playing' : 'waiting');
  if (show.state === 'playing') people.setBowing(true);
  if (debug) window.nineDebug = { scene, theatre, plan, people, walker, goTo, audio, show, ovation, engine, PLACES };

  let coughAt = performance.now() + 9000, buzz = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000), now = performance.now();
    const head = inXr() ? rig.headPosition() : walker.position, fwd = inXr() ? rig.headForward() : walker.getDirection(Vector3.Forward());
    const r = audio.update(head, fwd) ?? 0;
    // the floor's tremble in the controllers, in Beethoven's place only (a guess, labelled as one)
    if (inXr() && here === 'beethoven' && r > 0.05 && now > buzz) { buzz = now + 110; for (const c of rig.xr.input.controllers) pulse(c, r * 0.35, 100); }
    animateToMusic();
    if (show.state === 'playing' && audio.movement === 2 && !show.burstDone && audio.time > 98.5) { show.burstDone = true; audio.burst(); }
    if (show.state === 'playing' && now > coughAt) { coughAt = now + 8000 + Math.random() * 22000; const s = theatre.seats[Math.floor(Math.random() * theatre.seats.length)]; audio.cough(V(s.x, s.y + 1.1, s.z)); }
    if (show.state === 'ovation' && now > show.ovationUntil) { show.state = 'waiting'; ramp(0, 3000); setNamed('waiting'); audio.ambience('waiting'); if (show.turnPrompt && !show.turned) signs.prompt.root.setEnabled(false); }
    if (show.whole && show.next && show.nextAfter && now > show.nextAfter) { const n = show.next; show.next = 0; show.nextAfter = 0; start(n, 0); }
    // the turn, when you are Beethoven: you see them only when you face the house
    if (show.turnPrompt && !show.turned && fwd.z < -0.55) {
      show.turned = true; signs.prompt.root.setEnabled(false);
      signs.turn.root.setEnabled(true); placeSignBeside(signs.turn, 1.1);
    }
    if (show.turnPrompt && !show.turned && !inXr() && now > (show.promptSince ??= now) + 6000) {
      // in a flat view she turns you, as she turned him
      walker.rotation.y += Math.min(0.06, Math.abs(Math.PI - ((walker.rotation.y % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI))) * 1;
    }
    if (!show.turnPrompt) show.promptSince = null;
    if (inXr()) return;
    const forward = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!forward && !side) return;
    const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
    const go = f.scale(forward).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(1.4 * dt);
    const y = walkable(feet.x + go.x, feet.z + go.z);
    if (y === null) return;
    feet.set(feet.x + go.x, y, feet.z + go.z);
    walker.position.copyFrom(feet.add(V(0, here === 'seat' ? 1.2 : 1.62, 0)));
    if (here === 'seat') here = 'standing';
  });
  audio.ambience('waiting');
}

ui.learn.addEventListener('click', () => { audio.unlock(); audio.ambience(show.state === 'playing' ? 'listening' : 'waiting'); open = !open || menu !== 'home'; menu = 'home'; render(); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); audio.ambience('waiting'); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[nine] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
addEventListener('pointerdown', () => { if (!audio.ready) { audio.unlock(); audio.ambience(show.state === 'playing' ? 'listening' : 'waiting'); } }, { passive: true });
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => { if (!audio.ready) { audio.unlock(); audio.ambience('waiting'); } if (e.key === 'Escape') { close(); return; } const k = e.key.toLowerCase(); if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); } });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
startScene().catch((e) => { console.error('[nine]', e); ui.pct.textContent = 'The theatre could not load. Please try again.'; $('[data-retry]').hidden = false; });

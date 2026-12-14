import { Engine, UniversalCamera, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF'; // tracked hands are .glb
import { continueInVr, createCard, createMenuControls, createPresence, createSign, createXr, mountPresenceControls, onPhoneTurn, presenceCard, xrPose, xrSupported } from '@vrtor/xr-shell';
import { MEET, S0, V, buildWorld } from './world.js';
import { FAR, NEAR } from './shade.js';
import { PLACES as SITES, ROUTE_S, along, project } from './geo.js';
import { createAudio } from './audio.js';
import { tracker } from './net.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const EYE = 1.62;
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), quote: $('.card-quote'), source: $('.card-source'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint'), sound: $('[data-sound]'), place: $('.place'), more: $('.loading-more') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const keys = new Set();
const audio = createAudio();
let world, scene, walker, panel, rig, presence, page = -1, open = true, people = false, places = false;
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });

/** The morning, stop by stop. Quotations are from the record; the rest says how it is known. */
const PAGES = [
  {
    at: 'start', title: 'The causeway at dawn',
    body: 'Tuesday 8 November 1519 (18 November by today\'s calendar). Fewer than four hundred Spanish soldiers, about fifteen horses and a thousand warriors from Tlaxcala, the Mexica\'s enemies, slept in Iztapalapa and set out along this causeway at first light. Ahead, on its island in the lake, is Mexico Tenochtitlan.',
    quote: 'We were amazed and said that it was like the enchantments they tell of in the legend of Amadis... And some of our soldiers even asked whether the things that we saw were not a dream?',
    source: 'Bernal Díaz del Castillo, the day before, coming down to Iztapalapa (True History, ch. 87, tr. Maudslay)',
  },
  {
    at: 'bridge', title: 'Bridges that can be taken away',
    body: 'The causeway is stone and packed earth on rows of stakes. Every so often it is cut to let the water and the canoes through, with wooden beams laid across the gap. Lift the beams and the city is an island again. Far to the east, the long straight line across the lake is Nezahualcoyotl\'s dike, built about 1449 to hold back the salt water of Lake Texcoco.',
    quote: 'This causeway is two lances broad, and so well built that eight horsemen can ride abreast.',
    source: 'Hernán Cortés, Second Letter, 1520 (tr. MacNutt)',
  },
  {
    at: 'xolocTop', title: 'Xoloc, where the causeways meet',
    body: 'Here the causeway from Coyoacán joins this one, at a fort with two temple towers. About a thousand lords of the city came out to it, and each touched the ground and kissed his hand before Cortés: it took almost an hour. Look at the lake: Díaz says the towers and temples were full of people, and so were the canoes from every part of it.',
    quote: 'Another strong fortification, with two towers, surrounded by walls, twelve feet high with castellated tops.',
    source: 'Cortés, Second Letter (tr. MacNutt)',
  },
  {
    at: 'edge', title: 'The edge of the city',
    body: 'A last wooden bridge, and then the street, straight and wide, between houses on both sides. The Mexica account says the people came out to see the strangers, whom they called teteo, with their iron, tepuztli, and their horses, which they called deer, maçatl. Cortés thought the city as large as Seville or Córdoba. How many lived here is still argued: estimates run from about 60,000 to more than 300,000.',
    quote: 'In the Causeway were many bridges at intervals, and in front of us stood the great City of Mexico.',
    source: 'Díaz, ch. 88 (tr. Maudslay)',
  },
  {
    at: 'meeting', title: 'Huitzillan: Moctezuma',
    body: 'Moctezuma Xocoyotzin, huei tlatoani of the Mexica, has come out in a litter and walks the last steps under a canopy of green feathers. Lords sweep the ground before him and lay cloths on it. Cortés gets down from his horse. They speak through Malintzin, who knows Nahuatl and Maya, and Jerónimo de Aguilar, who knows Maya and Spanish. Cortés says two lords held Moctezuma\'s arms; Díaz says four.',
    quote: 'O our lord, you are very welcome. You have come to your land, to your people and to your house, Mexico... I am not asleep, nor am I dreaming: with my eyes I see your face.',
    source: 'Moctezuma\'s greeting as the Mexica remembered it: Sahagún, Florentine Codex, Book 12, ch. 16 (from the Spanish text, translated here)',
  },
  {
    at: 'top', title: 'Four days later, from Tlatelolco',
    body: 'Four days after they arrived, Moctezuma took Cortés and his captains up the great temple of Tlatelolco, the twin city to the north, and showed them everything. Below is the market, which Cortés said was twice the size of the square of Salamanca, with more than sixty thousand people buying and selling every day. That is his estimate, not a count; about twenty thousand are drawn here. To the south rises the Huei Teocalli, the Templo Mayor, with the shrines of Tlaloc and Huitzilopochtli.',
    quote: 'We saw in those cities Cues and oratories like towers and fortresses and all gleaming white, and it was a wonderful thing to behold.',
    source: 'Díaz, ch. 92 (tr. Maudslay)',
  },
  {
    at: 'top', title: 'Less than two years',
    body: 'Moctezuma died in June 1520, a prisoner in his own city. Smallpox came that year. After a siege of almost three months, Tenochtitlan fell to the Spaniards and their allies on 13 August 1521 and was pulled down; Mexico City was built on its ruins, and the lake was drained. What you see here is put back together from the chroniclers, the codices and a century of digging under the city\'s streets.',
  },
];
const PLACES = [['start', 'The causeway at dawn'], ['bridge', 'A bridge'], ['xoloc', 'Xoloc'], ['xolocTop', 'On the wall at Xoloc'], ['edge', 'The city\'s edge'], ['meeting', 'Huitzillan, the meeting'], ['templo', 'Foot of the Templo Mayor'], ['top', 'Top of Tlatelolco\'s temple']];
const controls = () => (inXr() ? 'Left stick: walk. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card.' : 'Drag to look. Walk with WASD or the arrow keys, Shift to hurry.');
function content() {
  if (people && presence) return presenceCard(presence, action, () => { people = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  if (places) {
    return { kicker: 'Tenochtitlan · Go to', title: 'Where to?', body: 'Pick a place. You can walk anywhere in between.', fact: '', actions: [...PLACES.map(([k, label]) => action(label, () => { places = false; goTo(k); close(); })), action('Back', () => { places = false; render(); })] };
  }
  if (page >= 0) {
    const p = PAGES[page], last = page === PAGES.length - 1;
    return { kicker: `Tenochtitlan · ${page + 1} of ${PAGES.length}`, title: p.title, body: p.body, quote: p.quote, source: p.source, fact: '', actions: [action('Look around', close), action(last ? 'Done' : 'Next', () => { if (last) { page = -1; close(); return; } page += 1; goTo(PAGES[page].at); render(); }, true)] };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { people = true; render(); })] : [];
  return {
    kicker: 'Gone places · Mexico, 1519',
    title: 'Tenochtitlan, the first sight',
    body: 'The morning of 8 November 1519, on the causeway across the lake. Walk with Cortés\'s men and the Tlaxcalans towards the Mexica capital, to where Moctezuma comes out to meet them. The lake, the mountains and the Templo Mayor are measured; the city\'s houses, its people and most colours are reconstructed.',
    fact: controls(),
    actions: [action('Start walking', close, true), action('Learn', () => { page = 0; goTo(PAGES[0].at); render(); }), action('Go to', () => { places = true; render(); }), sound, ...extra],
  };
}
function render() {
  const data = content();
  document.body.classList.toggle('card-open', open);
  document.body.classList.toggle('walking', !inXr());
  if (inXr()) {
    ui.card.hidden = true;
    if (!open) { panel.hide(); return; }
    const said = data.quote ? `${data.body}\n\n“${data.quote}”` : data.body;
    panel.setContent({ ...data, body: said, fact: data.source ?? data.fact, onClose: close });
    const f = rig.headForward(), a = -0.45;
    panel.place(rig.headPosition(), V(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a)));
    return;
  }
  panel?.hide(); ui.card.hidden = !open;
  if (!open) return;
  ui.kicker.textContent = data.kicker; ui.title.textContent = data.title; ui.body.textContent = data.body;
  ui.quote.textContent = data.quote ? `“${data.quote}”` : ''; ui.quote.hidden = !data.quote;
  ui.source.textContent = data.source ?? ''; ui.source.hidden = !data.source;
  ui.fact.textContent = data.fact; ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = x.primary ? 'btn btn-primary' : 'btn'; b.textContent = x.label; b.addEventListener('click', x.onClick); return b; }));
  ui.sound.setAttribute('aria-pressed', String(audio.on));
}
function close() { open = false; people = false; places = false; render(); if (!inXr()) $('#scene').focus({ preventScroll: true }); }
let feet = V(0, 0, 0);
function goTo(key) {
  const s = world.spots[key];
  if (inXr()) { rig.moveTo(s.stand, s.at); return; }
  feet = s.stand.clone();
  walker.position.copyFrom(feet.add(V(0, EYE, 0))); walker.setTarget(s.at);
}

/** Signs beside the way, saying where you are. */
function signs() {
  const put = (s, side, content) => {
    const p = along(s);
    const sign = createSign(scene, { name: `sign-${s | 0}`, width: 0.6, stand: true, content });
    sign.root.position.set(p.x + p.dz * side, 1.4, p.z - p.dx * side);
    // Unturned it faces -z; turn it to face someone coming along the causeway, angled in a little.
    sign.root.rotation.y = Math.atan2(p.dx, p.dz) + (side > 0 ? 0.45 : -0.45);
    for (const m of sign.root.getChildMeshes()) {
      m.renderingGroupId = 1; m.isPickable = false;
      if (m.material) m.material.useLogarithmicDepth = true;
    }
    sign.setEnabled(true);
  };
  put(S0 + 8, 3.9, { kicker: 'Causeway', title: 'To Mexico Tenochtitlan', body: 'Stone and packed earth on stakes driven into the lakebed. The fort at Xoloc is just ahead, the city about two kilometres beyond.' });
  put(ROUTE_S[3] - 30, 3.9, { kicker: 'Xoloc', title: 'The fort at Xoloc', body: 'Where the causeway from Coyoacán joins: two towers and a wall with two gates (Cortés).' });
  put(ROUTE_S[4] - 40, -3.9, { kicker: 'Mexico Tenochtitlan', title: 'The city\'s edge', body: 'The last bridge. Beyond it the street runs straight to the sacred precinct.' });
  put(MEET - 9, 3.9, { kicker: 'Huitzillan', title: 'Huitzillan', body: 'Here, the Mexica account says, Moctezuma came out to meet Cortés.' });
}

async function start() {
  // The bar counts the bytes really come in: the valley and the city first, then (below) the people.
  world = await buildWorld(engine, tracker((l, t) => { ui.pct.textContent = t ? `${Math.min(99, Math.round((100 * l) / t))}%` : ''; })); scene = world.scene;
  walker = new UniversalCamera('walk', V(0, 40, 0), scene);
  Object.assign(walker, { minZ: NEAR, maxZ: FAR, fov: 1.0, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  goTo('start');
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  panel = createCard(scene, { name: 'teno-card', height: 0.96 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'teno',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && people) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  const st = world.spots.start;
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: world.floors, start: { position: st.stand, lookAt: st.at } }); } catch (e) { console.warn('[teno] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    // The headset's camera sees 10 km by default; the volcanoes are 60 km off.
    rig.camera.maxZ = FAR;
    rig.camera.minZ = NEAR;
    let frames = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1;
      if (!entered) { const h = rig.headPosition(), y = world.floorAt(h.x, h.z, h.y - EYE); if (!Number.isNaN(y)) feet = V(h.x, y, h.z); walker.position.copyFrom(feet.add(V(0, EYE, 0))); render(); }
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  signs();
  let stepAcc = 0, lastHead = null;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    const head = inXr() ? rig.headPosition() : walker.position;
    const moved = lastHead ? Math.hypot(head.x - lastHead.x, head.z - lastHead.z) / Math.max(dt, 1e-3) : 0;
    lastHead = head.clone();
    const p = project(head.x, head.z);
    const onWay = p.d < 8 && head.y < 9;
    world.setHour(world.hourAt(V(head.x, head.y - EYE, head.z)));
    world.causeways.stakes.update(p.s);
    world.people?.update(dt, head, onWay ? Math.min(p.s, MEET - 8) : null, onWay && p.s < MEET - 8 ? Math.min(moved, 7) : 0, world.land);
    audio.update(dt, { s: onWay ? p.s : null, meet: Math.hypot(head.x - world.meetAt[0], head.z - world.meetAt[1]), high: head.y > 15, moving: moved > 0.3 });
    ui.place.textContent = place(p, head);
    if (inXr()) return;
    const forward = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!forward && !side) return;
    const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
    const speed = keys.has('shift') ? 6 : 1.5;
    const go = f.scale(forward).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(speed * dt);
    // Small steps, so a quick walk doesn't skip over a canal's edge or up a stair.
    let next = feet;
    for (let k = 0; k < 4; k++) next = world.walk(next, next.x + go.x / 4, next.z + go.z / 4);
    stepAcc += Vector3.Distance(next, feet);
    if (stepAcc > 0.75) { stepAcc = 0; audio.step(); }
    feet = next; walker.position.copyFrom(feet.add(V(0, EYE, 0)));
  });
  const until = performance.now() + 8000;
  const ready = () => scene.meshes.every((m) => !m.isEnabled() || !m.material || m.isReady(true));
  await new Promise((done) => { const check = () => (ready() || performance.now() > until ? done() : setTimeout(check, 100)); check(); });
  continueInVr(rig, ui.vr);
  if (new URLSearchParams(location.search).has('debug')) window.tenoDebug = { world, walker, goTo, engine, scene, V, Vector3, get feet() { return feet; }, get rig() { return rig; } };
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false; render();
  // Then the people, while you look.
  ui.more.hidden = false;
  await world.loadPeople(tracker((l, t) => { ui.more.textContent = `The people are coming… ${t ? Math.min(99, Math.round((100 * l) / t)) : 0}%`; }));
  ui.more.hidden = true;
}
/** The line at the top: where you are, and when. */
function place(p, head) {
  if (head.y > 15) return Math.hypot(head.x, head.z) < 200 ? 'HUEI TEOCALLI, NOVEMBER 1519' : 'TLATELOLCO, 12 NOVEMBER 1519';
  const [tx, tz] = SITES.tlatelolco;
  if (Math.hypot(head.x - tx, head.z - tz) < 500) return 'TLATELOLCO, NOVEMBER 1519';
  if (p.d > 12) return 'MEXICO TENOCHTITLAN, 8 NOVEMBER 1519';
  if (p.s > ROUTE_S[3] - 150 && p.s < ROUTE_S[3] + 80) return 'XOLOC, 8 NOVEMBER 1519';
  if (p.s > ROUTE_S[4] + 40 && p.s < MEET + 60) return 'HUITZILLAN, 8 NOVEMBER 1519';
  if (p.s > ROUTE_S[4]) return 'MEXICO TENOCHTITLAN, 8 NOVEMBER 1519';
  return 'IZTAPALAPA CAUSEWAY, 8 NOVEMBER 1519';
}
ui.learn.addEventListener('click', () => { page = 0; open = true; goTo(PAGES[0].at); render(); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[teno] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.key === 'Escape') { close(); return; }
  const k = e.key.toLowerCase();
  if (k === 'shift') keys.add('shift');
  if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
start().catch((e) => { console.error('[teno]', e); ui.pct.textContent = 'Tenochtitlan could not load. Please try again.'; $('[data-retry]').hidden = false; });

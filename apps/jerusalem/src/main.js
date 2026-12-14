import { Engine, UniversalCamera, Vector3, DefaultRenderingPipeline } from '@babylonjs/core';
import '@babylonjs/loaders/glTF'; // tracked hands and the people are .glb
import { beside, continueInVr, createCard, createMenuControls, createPresence, createSignposts, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn } from '@vrtor/xr-shell';
import { buildWorld, V } from './world.js';
import { buildStops } from './stops.js';
import { createPeople } from './people.js';
import { createAudio } from './audio.js';
import { createCaptions } from './captions.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const EYE = 1.65;
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint'), sound: $('[data-sound]'), place: $('.place') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const keys = new Set();
const audio = createAudio();
let world, scene, walker, panel, rig, presence, stops, people, page = -1, open = true, crowd = false, places = false, now = 'palm';
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });
const KICK = 'Jerusalem, AD 33';
const WHEN = { palm: 'SUNDAY 29 MARCH, AFTERNOON', temple: 'MONDAY 30 MARCH, MORNING', siloam: 'MONDAY 30 MARCH, MORNING', upper: 'THURSDAY 2 APRIL, NIGHT', gethsemane: 'THURSDAY 2 APRIL, NIGHT', burial: 'FRIDAY 3 APRIL, SUNSET', dawn: 'SUNDAY 5 APRIL, DAWN' };

const controls = () => (inXr() ? 'Left stick: walk. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card.' : 'Drag to look. Walk with WASD or the arrow keys.');
function content() {
  if (crowd && presence) return presenceCard(presence, action, () => { crowd = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  if (places) {
    return { kicker: `${KICK} · Go to`, title: 'Where to?', body: 'Each place is shown at its moment of the week.', fact: '', actions: [...stops.STOPS.map((s) => action(s.label, () => { places = false; goTo(s.key); close(); })), action('Back', () => { places = false; render(); })] };
  }
  if (page >= 0) {
    const p = stops.STOPS[page], last = page === stops.STOPS.length - 1;
    return {
      kicker: `${KICK} · ${page + 1} of ${stops.STOPS.length}`, title: p.title, body: p.body,
      fact: `“${p.verse.replace(/^“|”$/g, '')}” ${p.ref} (World English Bible)${p.more ? `\n${p.more}` : ''}`,
      actions: [action('Look around', close), action(last ? 'Done' : 'Next', () => { if (last) { page = -1; close(); return; } page += 1; goTo(stops.STOPS[page].key); render(); }, true)],
    };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { crowd = true; render(); })] : [];
  return {
    kicker: 'World wonders · Jerusalem',
    title: 'Jerusalem, the last week',
    body: 'Spring of AD 33, Passover week. Follow Jesus from the Mount of Olives into the city and the Temple, to the upper room and Gethsemane, and to the tomb in the garden. The land, the walls and the Temple follow the excavations, Josephus and the Mishnah; much else is reconstructed.',
    fact: controls(),
    actions: [action('Start walking', close, true), action('Learn', () => { page = 0; goTo(stops.STOPS[0].key); render(); }), action('Go to', () => { places = true; render(); }), sound, ...extra],
  };
}
function render() {
  const data = content();
  document.body.classList.toggle('card-open', open);
  document.body.classList.toggle('walking', !inXr());
  if (inXr()) {
    ui.card.hidden = true;
    if (!open) { panel.hide(); return; }
    panel.setContent({ ...data, onClose: close });
    panel.place(rig.headPosition(), beside(rig.headForward(), 0.45));
    return;
  }
  panel?.hide(); ui.card.hidden = !open;
  if (!open) return;
  ui.kicker.textContent = data.kicker; ui.title.textContent = data.title; ui.body.textContent = data.body; ui.fact.textContent = data.fact; ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = x.primary ? 'btn btn-primary' : 'btn'; b.textContent = x.label; b.addEventListener('click', x.onClick); return b; }));
  ui.sound.setAttribute('aria-pressed', String(audio.on));
}
function close() { open = false; crowd = false; places = false; render(); if (!inXr()) $('#scene').focus({ preventScroll: true }); }

/** Move to the moment `k`: its light, its people, its things. */
function setMoment(k) {
  if (k === now && people.current === k) return;
  now = k;
  world.setTime(k);
  for (const [key, list] of Object.entries(stops.props)) for (const m of list) m.setEnabled(key === k);
  people.current = k;
  people.show(stops.people[k] ?? [], stops.spots[k]?.stand).then(() => { if (now !== k) return; world.upper.light(k === 'upper' ? people.meshes() : []); world.golgotha.tomb.light(k === 'dawn' ? [...people.meshes(), ...(stops.props.dawn ?? [])] : null); });
  ui.place.textContent = WHEN[k];
  audio.setMoment?.(k);
}
let feet = V(0, 0, 0);
function spot(k) {
  const { stand, look, y: fixed } = stops.spots[k];
  const y = fixed ?? world.at(stand[0], stand[1]), gy = Number.isNaN(y) ? world.ground(stand[0], stand[1]) : y;
  return { stand: V(stand[0], gy + 0.02, stand[1]), at: V(look[0], gy + EYE + (look[2] ?? 0), look[1]) };
}
function goTo(k) {
  setMoment(k);
  const s = spot(k);
  if (inXr()) { rig.moveTo(s.stand, s.at); return; }
  feet = s.stand.clone();
  walker.position.copyFrom(feet.add(V(0, EYE, 0))); walker.setTarget(s.at);
}

async function start() {
  world = await buildWorld(engine, (p) => { ui.pct.textContent = `${Math.round(p * 100)}%`; }); scene = world.scene;
  people = createPeople(scene, { shadows: (m) => world.addCaster(m) });
  stops = buildStops(scene, world);
  // The linen comes with the tomb's model: if it arrives while you are already at the tomb, put it there and light it.
  world.golgotha.tomb.onLinen = (list) => {
    if (now !== 'dawn') return;
    for (const m of list) m.setEnabled(true);
    world.golgotha.tomb.light([...people.meshes(), ...(stops.props.dawn ?? [])]);
  };
  world.onBier = (list) => { if (now === 'burial') for (const m of list) m.setEnabled(true); };
  walker = new UniversalCamera('walk', V(0, 760, 0), scene);
  Object.assign(walker, { minZ: 0.05, maxZ: 70000, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  goTo('palm');
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  const pipeline = new DefaultRenderingPipeline('view', false, scene, [walker]);
  pipeline.imageProcessingEnabled = false; pipeline.samples = engine.webGLVersion > 1 ? 4 : 1;
  panel = createCard(scene, { name: 'jerusalem-card', height: 1.02 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'jerusalem',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && crowd) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  let xrOk = false;
  try { xrOk = await xrSupported(); } catch { xrOk = false; }
  if (xrOk) {
    try {
      const s = spot('palm');
      rig = await createXr(scene, { floorMeshes: world.floors(), start: { position: s.stand, lookAt: s.at } });
    } catch (e) { console.warn('[jerusalem] VR unavailable', e); }
  }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    let frames = -1;
    // The headset's camera sees 10 km by default: the far hills and the Dead Sea are further.
    rig.camera.maxZ = walker.maxZ;
    rig.camera.minZ = 0.05;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1;
      if (!entered) { const h = rig.headPosition(), y = world.at(h.x, h.z); if (!Number.isNaN(y)) feet = V(h.x, y, h.z); walker.position.copyFrom(feet.add(V(0, EYE, 0))); render(); }
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createSignposts(scene, rig, {
      shown: () => open && page < 0, far: 1600,
      list: () => stops.STOPS.map((s) => { const p = spot(s.key); return { id: s.key, name: s.label, at: p.stand, go: () => { goTo(s.key); close(); } }; }),
    });
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  let stepAcc = 0;
  const captions = createCaptions(scene, world.captions);
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    const head = inXr() ? rig.headPosition() : walker.position;
    people.update(head);
    audio.update(dt, { moment: now, head, world });
    captions.update(head, inXr() ? rig.headForward() : walker.getDirection(Vector3.Forward()));
    // Inside the upper room nothing outside can be seen: draw only what is near.
    const far = world.upper.inside(head) ? 40 : 70000;
    if (walker.maxZ !== far) { walker.maxZ = far; if (rig) rig.camera.maxZ = far; }
    if (inXr()) return;
    const forward = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!forward && !side) return;
    const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
    const go = f.scale(forward).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(1.5 * dt);
    const next = world.walk(feet, feet.x + go.x, feet.z + go.z, people.forbid);
    stepAcc += Vector3.Distance(next, feet);
    if (stepAcc > 0.75) { stepAcc = 0; audio.step(); }
    feet = next; walker.position.copyFrom(feet.add(V(0, EYE, 0)));
  });
  const until = performance.now() + 9000;
  await new Promise((done) => { const check = () => (world.ready.every((m) => m.isReady(true)) || performance.now() > until ? done() : setTimeout(check, 100)); check(); });
  continueInVr(rig, ui.vr);
  if (new URLSearchParams(location.search).has('debug')) window.jerusalemDebug = { world, walker, goTo, engine, scene, stops, people };
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false; render();
}
ui.learn.addEventListener('click', () => { page = 0; open = true; goTo(stops.STOPS[0].key); render(); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[jerusalem] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => { audio.unlock(); if (e.key === 'Escape') { close(); return; } const k = e.key.toLowerCase(); if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); } });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
start().catch((e) => { console.error('[jerusalem]', e); ui.pct.textContent = 'Jerusalem could not load. Please try again.'; $('[data-retry]').hidden = false; });

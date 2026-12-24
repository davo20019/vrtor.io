import { Engine, UniversalCamera, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF'; // tracked hands and the statues are .glb
import { continueInVr, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn } from '@vrtor/xr-shell';
import { FAR, buildWorld, V } from './world.js';
import { createAudio } from './audio.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const EYE = 1.65;
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint'), sound: $('[data-sound]') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const keys = new Set();
const audio = createAudio();
let world, scene, walker, panel, rig, presence, page = -1, open = true, people = false, places = false;
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });

/** The walk, stop by stop: Learn takes you to each. */
const PAGES = [
  { at: 'top', title: 'The top of the block', body: 'This is Lombard Street between Hyde and Leavenworth, on Russian Hill. Below you the brick road drops about 32 m in eight bends. Before 1922 it ran straight down, on a slope of 27%: too steep for most cars, and hard work on foot.' },
  { at: 'view', title: 'The view', body: 'Lombard runs on straight below, down to North Beach and up Telegraph Hill to Coit Tower. Beyond it is the bay, with the Bay Bridge to the right. The bay, the hills and some eleven thousand buildings are where they really are, from public surveys.' },
  { at: 'bend', title: 'Why it bends', body: 'In 1922 the block was rebuilt as a road that zigzags across the slope. The bends make it longer, so it falls about 18 cm for every metre you drive, instead of 27. Cars may only go down.' },
  { at: 'blue', title: 'The houses', body: 'Every house stands on its real outline at its measured height. This half-timbered one, number 1040, is drawn from photographs. People live in these houses, so look and walk on, as you would there.' },
  { at: 'middle', title: 'The hydrangeas', body: 'The beds are known for their hydrangeas. Peter Bercut, a city park commissioner, is credited with bringing them here, in place of the first plants, and their roots help hold the soil on the slope. Clipped hedges hold the edge of every curve.' },
  { at: 'foot', title: 'The foot of the hill', body: 'From here you see why people photograph it from below: the whole road at once, folded into one block. The steps on either side are the sidewalks. Try going back up, at a run.' },
];
const PLACES = [['top', 'The top'], ['view', 'View over the bay'], ['bend', 'Third bend'], ['blue', 'The blue house'], ['middle', 'Among the flowers'], ['foot', 'The foot'], ['below', 'Leavenworth Street'], ['hyde', 'Hyde Street']];
const controls = () => (inXr() ? 'Left stick: walk, all the way forward: run. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card.' : 'Drag to look. Walk with WASD or the arrow keys, hold Shift to run.');
function content() {
  if (people && presence) return presenceCard(presence, action, () => { people = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  if (places) {
    return { kicker: 'Lombard Street · Go to', title: 'Where to?', body: 'Pick a place. You can walk anywhere in between.', fact: '', actions: [...PLACES.map(([k, label]) => action(label, () => { places = false; goTo(k); close(); })), action('Back', () => { places = false; render(); })] };
  }
  if (page >= 0) {
    const p = PAGES[page], last = page === PAGES.length - 1;
    return { kicker: `Lombard Street · ${page + 1} of ${PAGES.length}`, title: p.title, body: p.body, fact: '', actions: [action('Look around', close), action(last ? 'Done' : 'Next', () => { if (last) { page = -1; close(); return; } page += 1; goTo(PAGES[page].at); render(); }, true)] };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { people = true; render(); })] : [];
  return {
    kicker: 'San Francisco, California',
    title: 'Lombard Street, the crooked block',
    body: 'A clear June morning on Russian Hill. Walk or run down the eight bends between the flower beds, or take the steps. The street, its slope and the houses follow a laser survey and photographs of the real one; some windows, the backs of the houses and the planting are filled in.',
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
    panel.setContent({ ...data, onClose: close });
    const f = rig.headForward(), a = -0.45;
    panel.place(rig.headPosition(), V(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a)));
    return;
  }
  panel?.hide(); ui.card.hidden = !open;
  if (!open) return;
  ui.kicker.textContent = data.kicker; ui.title.textContent = data.title; ui.body.textContent = data.body; ui.fact.textContent = data.fact; ui.fact.hidden = !data.fact;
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

async function start() {
  world = await buildWorld(engine, (p) => { ui.pct.textContent = `${Math.round(p * 100)}%`; }); scene = world.scene;
  walker = new UniversalCamera('walk', V(0, 40, 0), scene);
  Object.assign(walker, { minZ: 0.05, maxZ: FAR, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  feet = world.start.stand.clone(); walker.position.copyFrom(feet.add(V(0, EYE, 0))); walker.setTarget(world.start.at);
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  panel = createCard(scene, { name: 'lombard-card', height: 0.96 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'lombard',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && people) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: world.floors, start: { position: world.start.stand, lookAt: world.start.at }, walk: { speed: pace } }); } catch (e) { console.warn('[lombard] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    let frames = -1;
    rig.camera.maxZ = walker.maxZ;
    rig.camera.minZ = 0.05;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1;
      if (!entered) { const h = rig.headPosition(), y = world.height(h.x, h.z); if (world.open(h.x, h.z)) feet = V(h.x, y, h.z); walker.position.copyFrom(feet.add(V(0, EYE, 0))); render(); }
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  let stepAcc = 0, was = null;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000), cam = scene.activeCamera, head = inXr() ? rig.headPosition() : walker.position, dir = cam.getDirection(Vector3.Forward());
    world.tick(dt, head, dir); audio.update(dt);
    // Steps: one every 0.75 m at a walk, 1.1 m at a run, however you are moving. A teleport is not a step.
    if (was) { const d = Math.hypot(head.x - was.x, head.z - was.z), run = d / Math.max(dt, 0.001) > 2.4; if (d < 0.6) stepAcc += d; if (stepAcc > (run ? 1.1 : 0.75)) { stepAcc = 0; audio.step(run); } }
    was = { x: head.x, z: head.z };
    if (inXr()) return;
    const forward = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!forward && !side) return;
    const f = V(dir.x, 0, dir.z).normalize(), go = f.scale(forward).add(V(f.z, 0, -f.x).scale(side)).normalize().scale((keys.has('shift') ? 4.2 : 1.6) * dt);
    feet = world.walk(feet, feet.x + go.x, feet.z + go.z); walker.position.copyFrom(feet.add(V(0, EYE, 0)));
  });
  const until = performance.now() + 8000;
  await new Promise((done) => { const check = () => (world.ready() || performance.now() > until ? done() : setTimeout(check, 100)); check(); });
  continueInVr(rig, ui.vr);
  if (new URLSearchParams(location.search).has('debug')) window.lombardDebug = { world, walker, goTo, engine, scene };
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false; render();
}
/** How fast the left stick takes you (m/s): a walk, and past nine tenths of its travel a run that builds up over a second. */
let running = 0, stamp = 0;
function pace() {
  const now = performance.now(), dt = Math.min(0.1, (now - stamp) / 1000); if (now - stamp > 250) running = 0; stamp = now;
  const pad = [...(rig?.xr.input.controllers ?? [])].find((c) => c.inputSource.handedness === 'left')?.motionController?.getComponent('xr-standard-thumbstick')?.axes;
  const full = pad ? Math.hypot(pad.x, pad.y) > 0.92 : false; running = Math.max(0, Math.min(1, running + (full ? dt : -3 * dt)));
  return 1.5 + 2.3 * running;
}
ui.learn.addEventListener('click', () => { page = 0; open = true; goTo(PAGES[0].at); render(); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[lombard] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => { audio.unlock(); if (e.key === 'Escape') { close(); return; } const k = e.key.toLowerCase(); if (k === 'shift') keys.add(k); if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); } });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
start().catch((e) => { console.error('[lombard]', e); ui.pct.textContent = 'Lombard Street could not load. Please try again.'; $('[data-retry]').hidden = false; });

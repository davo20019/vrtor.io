import { Engine, UniversalCamera, Vector3, DefaultRenderingPipeline } from '@babylonjs/core';
import '@babylonjs/loaders/glTF'; // tracked hands are drawn from a .glb
import { continueInVr, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn } from '@vrtor/xr-shell';
import { buildWorld, V } from './world.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const EYE = 1.65;
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: true }, true);
const keys = new Set();
let world, scene, walker, panel, rig, presence, along = 0, page = -1, open = true, people = false;
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });

const PAGES = [
  { title: 'A wall on a ridge', body: 'Look at where it runs: along the very top of the hills. From up here guards could see a long way, and anyone coming had to climb to reach them.' },
  { title: 'Notches and loopholes', body: 'Both sides have a wall at about head height. The gaps are for looking and shooting through; the small holes let a guard do it from cover.' },
  { title: 'The watchtower', body: 'Ahead is a hollow tower, with a door at each end of the walkway. Towers gave soldiers shelter and a place to keep supplies, and a view of the next tower along.' },
  { title: 'Brick and lime', body: 'Look closely at the pale lines between the bricks. That is lime mortar. This wall was built in the Ming dynasty (1368 to 1644), mostly of fired brick over a core of earth and rubble.' },
];
const controls = () => (inXr() ? 'Left stick: walk. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card.' : 'Drag to look. Walk with WASD or the arrow keys.');
function content() {
  if (people && presence) return presenceCard(presence, action, () => { people = false; render(); });
  if (page >= 0) {
    const p = PAGES[page], last = page === PAGES.length - 1;
    return { kicker: `Great Wall · ${page + 1} of ${PAGES.length}`, title: p.title, body: p.body, fact: '', actions: [action('Look around', close), action(last ? 'Done' : 'Next', () => { page = last ? -1 : page + 1; if (last) close(); else render(); }, true)] };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { people = true; render(); })] : [];
  return { kicker: 'World wonders · Huanghuacheng, Beijing', title: 'The Great Wall of China', body: 'You are on the Great Wall, north of Beijing, on the ridge where it really runs. Walk to the watchtower ahead, and look for the wall climbing the hills in the distance.', fact: controls(), actions: [action('Start walking', close, true), action('Learn', () => { page = 0; render(); }), ...extra] };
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
}
function close() { open = false; people = false; render(); if (!inXr()) $('#scene').focus({ preventScroll: true }); }
function standAt(s) {
  const spot = world.spot(s);
  along = s; walker.position.copyFrom(spot.stand.add(V(0, EYE, 0))); walker.setTarget(spot.at);
}
async function start() {
  world = await buildWorld(engine, (p) => { ui.pct.textContent = `${Math.round(p * 100)}%`; }); scene = world.scene;
  walker = new UniversalCamera('walk', V(0, 2, 0), scene);
  Object.assign(walker, { minZ: 0.06, maxZ: 32000, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true); standAt(world.startS);
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  const pipeline = new DefaultRenderingPipeline('view', false, scene, [walker]);
  pipeline.imageProcessingEnabled = false; pipeline.samples = engine.webGLVersion > 1 ? 4 : 1;
  panel = createCard(scene, { name: 'wall-card', height: 0.88 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'wall',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && people) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: world.floors, start: { position: world.start.stand, lookAt: world.start.at } }); } catch (e) { console.warn('[wall] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    let frames = -1;
    // The headset's camera sees 10 km by default, which cuts off the sky and the far ranges.
    rig.camera.maxZ = walker.maxZ;
    rig.onChange((entered) => { document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1; if (!entered) { standAt(along); render(); } });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  scene.onBeforeRenderObservable.add(() => {
    if (inXr()) return;
    const forward = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!forward && !side) return;
    const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
    const go = f.scale(forward).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(2 * Math.min(0.08, engine.getDeltaTime() / 1000));
    const w = world.walk(walker.position.x + go.x, walker.position.z + go.z, along);
    along = w.s; walker.position.copyFrom(w.position.add(V(0, EYE, 0)));
  });
  const until = performance.now() + 8000;
  await new Promise((done) => { const check = () => (world.ready.every((m) => m.isReady(true)) || performance.now() > until ? done() : setTimeout(check, 100)); check(); });
  continueInVr(rig, ui.vr);
  if (new URLSearchParams(location.search).has('debug')) window.wallDebug = { world, walker, standAt, engine };
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; render();
}
ui.learn.addEventListener('click', () => { page = 0; open = true; render(); });
ui.vr.addEventListener('click', async () => { ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[wall] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); return; } const k = e.key.toLowerCase(); if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); } });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
start().catch((e) => { console.error('[wall]', e); ui.pct.textContent = 'The Great Wall could not load. Please try again.'; $('[data-retry]').hidden = false; });

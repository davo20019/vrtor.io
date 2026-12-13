import { Color3, Engine, UniversalCamera, Vector3, DefaultRenderingPipeline, SceneLoader, StandardMaterial } from '@babylonjs/core';
import '@babylonjs/loaders/glTF'; // tracked hands and the statues are .glb
import { continueInVr, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn } from '@vrtor/xr-shell';
import { buildWorld, V } from './world.js';
import { createAudio } from './audio.js';
import { local } from './forum.js';
import { STATUES } from './statues.js';
import { createCaptions } from './captions.js';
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
  { at: 'forum', title: 'The Forum, 23 October 79', body: 'About ten in the morning, on the most likely day of the eruption. This is the town\'s main square. Ahead stands the Temple of Jupiter, and behind it Vesuvius: a green mountain with vineyards up its sides that nobody here knows is a volcano.' },
  { at: 'temple', title: 'The Temple of Jupiter', body: 'The temple of Jupiter, Juno and Minerva, on a podium 3.2 m high. An earthquake in 62 cracked much of the Forum, and seventeen years later it was still being mended: on the west side the last bays of the colonnade are going up again in new stone.' },
  { at: 'mercurio', title: 'Via di Mercurio', body: 'Through the arch the street runs north, paved with blocks of grey lava. The sidewalks are high and the stepping stones let you cross dry: water from the fountains runs down the street all the time, and so does everything else.' },
  { at: 'notices', title: 'Vote for Holconius', body: 'The red letters ask you to vote. Each notice here is a real one, painted on this house front for the elections of March 79. "All the fruit sellers, with Helvius Vestalis, ask for M. Holconius Priscus as duovir."' },
  { at: 'vettii', title: 'The House of the Vettii', body: 'Two brothers born as slaves, Aulus Vettius Restitutus and Aulus Vettius Conviva, grew rich and bought this house. Their names are among the notices by the door. Go in.' },
  { at: 'atrium', title: 'The atrium', body: 'Rain falls through the opening in the roof into the basin. The two strongboxes held the family\'s money and stood where every visitor would see them.' },
  { at: 'garden', title: 'The garden', body: 'Eighteen columns round a garden of shrubs and flowers. Small bronze and marble statues spout water into the basins, fed through lead pipes from the water tower on the street corner.' },
  { at: 'rooms', title: 'The painted rooms', body: 'Rooms open off the garden, painted in the newest style of the 60s and 70s, a myth in the middle of each wall. In this one the baby Hercules strangles the snakes Juno sent to kill him.' },
];
const PLACES = [['forum', 'The Forum'], ['temple', 'Temple of Jupiter'], ['mercurio', 'Via di Mercurio'], ['notices', 'Election notices'], ['vettii', 'Vettii front door'], ['atrium', 'Atrium'], ['garden', 'Garden'], ['rooms', 'Painted rooms']];
const controls = () => (inXr() ? 'Left stick: walk. Right stick: forward to teleport, left or right to turn. A or X opens and closes this card.' : 'Drag to look. Walk with WASD or the arrow keys.');
function content() {
  if (people && presence) return presenceCard(presence, action, () => { people = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  if (places) {
    return { kicker: 'Pompeii · Go to', title: 'Where to?', body: 'Pick a place. You can walk anywhere in between.', fact: '', actions: [...PLACES.map(([k, label]) => action(label, () => { places = false; goTo(k); close(); })), action('Back', () => { places = false; render(); })] };
  }
  if (page >= 0) {
    const p = PAGES[page], last = page === PAGES.length - 1;
    return { kicker: `Pompeii · ${page + 1} of ${PAGES.length}`, title: p.title, body: p.body, fact: '', actions: [action('Look around', close), action(last ? 'Done' : 'Next', () => { if (last) { page = -1; close(); return; } page += 1; goTo(PAGES[page].at); render(); }, true)] };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { people = true; render(); })] : [];
  return {
    kicker: 'World wonders · Pompeii, Italy',
    title: 'Pompeii before the eruption',
    body: 'The morning of the eruption, in the Forum. Walk up Via di Mercurio past the election notices to the House of the Vettii and go in. Streets, walls and notices follow the excavations and their surveys; upper floors, roofs and most colours are reconstructed.',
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

/** Load the stand-in statues onto the Forum's bases. */
async function statues() {
  const groups = {};
  for (const s of [...world.statues, ...world.vettii.statuettes]) (groups[s.kind] ??= []).push(s);
  const look = {
    // Bronze kept polished, as the town's honorific statues were: a dark diffuse under a strong warm highlight.
    bronze: Object.assign(new StandardMaterial('statue-bronze', scene), { diffuseColor: Color3.FromHexString('#3a2c1e'), specularColor: Color3.FromHexString('#c8a070'), specularPower: 48 }),
    // Marble was finished with wax (ganosis) and painted; without the paint's evidence for these figures, its warm waxed ground.
    marble: Object.assign(new StandardMaterial('statue-marble', scene), { diffuseColor: Color3.FromHexString('#e2d9cb'), specularColor: Color3.FromHexString('#3a352c'), specularPower: 24 }),
  };
  for (const [kind, list] of Object.entries(groups)) {
    const file = STATUES[kind];
    if (!file) continue;
    try {
      const res = await SceneLoader.ImportMeshAsync('', `${import.meta.env.BASE_URL}models/`, file.file, scene);
      const root = res.meshes[0];
      const parts = res.meshes.filter((m) => m.getTotalVertices() > 0);
      for (const m of parts) m.material = look[file.metal];
      root.setEnabled(false);
      for (const [k, s] of list.entries()) {
        const copy = k === 0 ? root : root.instantiateHierarchy(null, { doNotInstantiate: false });
        copy.setEnabled(true);
        copy.position.set(s.x, s.y, s.z);
        copy.rotationQuaternion = null; copy.rotation.set(0, s.yaw + Math.PI + (file.turn ?? 0), 0);
        // glTF comes in mirrored on z by its root; keep that, and scale.
        copy.scaling.set(-(file.scale ?? 1), file.scale ?? 1, file.scale ?? 1);
        copy.getChildMeshes(false).concat([copy]).forEach((m) => { m.isPickable = false; if (m.getTotalVertices?.() > 0) { m.receiveShadows = true; world.addCaster(m); } });
        copy.computeWorldMatrix(true); copy.getChildMeshes().forEach((m) => m.freezeWorldMatrix());
      }
      parts.forEach((m) => m.material && (m.material.freeze?.()));
    } catch (e) { console.warn('[pomp] statue', kind, e); }
  }
}

async function start() {
  world = await buildWorld(engine, (p) => { ui.pct.textContent = `${Math.round(p * 100)}%`; }); scene = world.scene;
  walker = new UniversalCamera('walk', V(0, 40, 0), scene);
  Object.assign(walker, { minZ: 0.05, maxZ: 40000, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  feet = world.start.stand.clone(); walker.position.copyFrom(feet.add(V(0, EYE, 0))); walker.setTarget(world.start.at);
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  const pipeline = new DefaultRenderingPipeline('view', false, scene, [walker]);
  pipeline.imageProcessingEnabled = false; pipeline.samples = engine.webGLVersion > 1 ? 4 : 1;
  panel = createCard(scene, { name: 'pomp-card', height: 0.96 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'pomp',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && people) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: world.floors, start: { position: world.start.stand, lookAt: world.start.at } }); } catch (e) { console.warn('[pomp] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    let frames = -1;
    // The headset's camera sees 10 km by default: Vesuvius is 9.4 km away and the far coast more.
    rig.camera.maxZ = walker.maxZ;
    rig.camera.minZ = 0.05;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1;
      if (!entered) { const h = rig.headPosition(), y = world.at(h.x, h.z); if (!Number.isNaN(y)) feet = V(h.x, y, h.z); walker.position.copyFrom(feet.add(V(0, EYE, 0))); render(); }
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => { if (frames < 0 || ++frames < 6) return; frames = -1; open = true; render(); });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  let stepAcc = 0;
  const captions = createCaptions(scene, world.captions);
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    const head = inXr() ? rig.headPosition() : walker.position;
    const [u, v] = local(head.x, head.z), forum = u > -22 && u < 25.5 && v > -9 && v < 151;
    const near = Math.min(99, ...world.fountains.map(([x, z]) => Math.hypot(x - head.x, z - head.z)));
    const house = pointIn(head.x, head.z, world.vettii.outline);
    const [gx, gz] = world.vettii.garden;
    audio.update(dt, { near, forum, house, garden: Math.hypot(head.x - gx, head.z - gz), masons: Math.hypot(u + 18, v - 100) });
    captions.update(head, inXr() ? rig.headForward() : walker.getDirection(Vector3.Forward()));
    if (inXr()) return;
    const forward = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    if (!forward && !side) return;
    const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
    const go = f.scale(forward).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(1.5 * dt);
    const next = world.walk(feet, feet.x + go.x, feet.z + go.z);
    stepAcc += Vector3.Distance(next, feet);
    if (stepAcc > 0.75) { stepAcc = 0; audio.step(house); }
    feet = next; walker.position.copyFrom(feet.add(V(0, EYE, 0)));
  });
  const until = performance.now() + 8000;
  await new Promise((done) => { const check = () => (world.ready.every((m) => m.isReady(true)) || performance.now() > until ? done() : setTimeout(check, 100)); check(); });
  continueInVr(rig, ui.vr);
  if (new URLSearchParams(location.search).has('debug')) window.pompDebug = { world, walker, goTo, engine, scene };
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false; render();
  statues();
}
function pointIn(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
ui.learn.addEventListener('click', () => { page = 0; open = true; goTo(PAGES[0].at); render(); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[pomp] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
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
start().catch((e) => { console.error('[pomp]', e); ui.pct.textContent = 'Pompeii could not load. Please try again.'; $('[data-retry]').hidden = false; });

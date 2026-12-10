// The page round a subject's scene: the info card (HTML on flat screens, a floating panel in the headset),
// the buttons along the foot, the loading screen, Enter VR and the menu button. A subject says what to show
// (content, bar, tools) and calls render() when that changes; the same words and buttons appear in both places.
// Tracked hands are drawn from a .glb: without its loader the headset throws when hands are used.
import '@babylonjs/loaders/glTF/index.js';
import { continueInVr, createCard, createMenuControls, createXr, headsetNote, roomsCard, startHeadsetLog, xrSupported } from '@vrtor/xr-shell';

const $ = (sel) => document.querySelector(sel);

/** A button: a label, what it does, and whether it's the main one (primary) or switched on (pressed). */
export const act = (label, onClick, { primary = false, pressed = null, disabled = false } = {}) => ({ label, onClick, primary, pressed, disabled });

/**
 * - `content()` -> { kicker, title, body, fact, source, actions: [act()], choices: [act()], target: Vector3 | null }
 * - `bar()` -> [act()]: the page's buttons along the foot
 * - `tools()` -> [act()]: the headset card's strip under it (Change room is added)
 * - `hint()` -> string: how to move, bottom right on flat screens
 * - `xr`: options for createXr ({ floorMeshes, start: { position, lookAt }, walk, maxResolution, foveation }), or a function returning them
 * - `clip`: { minZ, maxZ } for the headset's camera
 * - `onEnter(rig)`, `onExit(rig)`: in and out of the headset; `onXrFrame(rig, dt)`: each headset frame
 * - `stats()` -> object: added to the headset log on the dev host
 */
export function createStage({ code, scene, engine, content, bar = () => [], tools = () => [], hint = () => '', xr = {}, clip = {}, card: size = { width: 0.9, height: 0.74 }, follow = true, onEnter, onExit, onXrFrame, stats = () => ({}) }) {
  const ui = {
    loading: $('.loading'), pct: $('.loading-pct'), retry: $('[data-retry]'),
    card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'),
    source: $('.card-source'), choices: $('.card-choices'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), bar: $('.bar-buttons'), hint: $('.hint'),
  };
  const panel = createCard(scene, { name: `${code}-card`, ...size });
  let rig = null;
  let open = true;
  let rooms = false;
  let started = false;
  const inXr = () => !!rig?.inXr();

  // Buttons already on the page are changed in place, so one being pressed keeps the focus.
  function fillButtons(box, list, base) {
    while (box.children.length > list.length) box.lastChild.remove();
    list.forEach((a, i) => {
      let b = box.children[i];
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.addEventListener('click', () => b.run?.());
        box.append(b);
      }
      b.className = a.primary ? `${base} btn-primary` : base;
      if (b.textContent !== a.label) b.textContent = a.label;
      b.disabled = !!a.disabled || !started;
      if (a.pressed === null || a.pressed === undefined) b.removeAttribute('aria-pressed');
      else b.setAttribute('aria-pressed', String(a.pressed));
      b.run = a.onClick;
    });
  }

  function data() {
    if (rooms) return roomsCard(code, rig, (label, onClick, primary) => act(label, onClick, { primary }), () => { rooms = false; render(); });
    return content();
  }

  function render() {
    const d = data();
    const now = hint();
    ui.hint.textContent = now;
    ui.hint.hidden = !started || !now;
    fillButtons(ui.bar, bar(), 'btn');
    if (inXr()) {
      ui.card.hidden = true;
      if (!open) return panel.hide();
      panel.setContent({
        ...d,
        actions: (d.actions ?? []).filter((a) => !a.disabled),
        tools: rooms ? [] : [...tools().filter((a) => !a.disabled), act('Change room', () => { rooms = true; show(); })],
        onClose: close,
      });
      panel.place(rig.headPosition(), rig.headForward(), d.target ?? null);
      return;
    }
    panel.hide();
    ui.card.hidden = !open || !started;
    if (!open) return;
    ui.kicker.textContent = d.kicker ?? '';
    ui.title.textContent = d.title ?? '';
    ui.body.textContent = d.body ?? '';
    ui.fact.textContent = d.fact ?? '';
    ui.fact.hidden = !d.fact;
    ui.source.textContent = d.source ?? '';
    ui.source.hidden = !d.source;
    fillButtons(ui.choices, d.choices ?? [], 'btn');
    ui.choices.hidden = !d.choices?.length;
    fillButtons(ui.actions, d.actions ?? [], 'btn');
  }

  function show() {
    open = true;
    render();
  }
  function close() {
    open = false;
    rooms = false;
    render();
  }

  $('.card-close').addEventListener('click', close);
  ui.retry.addEventListener('click', () => location.reload());
  ui.vr.addEventListener('click', async () => {
    if (!rig || inXr()) return;
    ui.vr.disabled = true;
    try { await rig.enter(); } catch (err) { console.error(`[${code}] could not enter VR`, err); } finally { ui.vr.disabled = false; }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !inXr()) close();
  });
  addEventListener('resize', () => engine.resize());

  return {
    render,
    /** Opens the card (on whatever content() now says). */
    show,
    close,
    inXr,
    panel,
    get rig() { return rig; },
    get isOpen() { return open; },
    /** The line under the loading message. */
    progress(text) {
      ui.pct.textContent = text;
    },
    /** Loads (`ready`: a promise), sets VR up and shows the page. */
    async start(ready) {
      const t0 = performance.now();
      try {
        startHeadsetLog(() => ({ fps: Math.round(engine.getFps()), xr: inXr(), ...stats() }));
        await ready;
        await Promise.race([scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 8000))]);
      } catch (err) {
        console.error(`[${code}] failed to start`, err);
        ui.pct.textContent = 'This could not load.';
        ui.retry.hidden = false;
        return;
      }
      headsetNote('loaded', { ms: Math.round(performance.now() - t0) });
      try {
        if (await xrSupported()) rig = await createXr(scene, typeof xr === 'function' ? xr() : xr);
      } catch (err) {
        console.warn(`[${code}] VR unavailable`, err);
      }
      if (rig) {
        if (clip.minZ) rig.camera.minZ = clip.minZ;
        if (clip.maxZ) rig.camera.maxZ = clip.maxZ;
        ui.vr.hidden = false;
        document.body.classList.add('xr-ready');
        for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
        let framesSinceEnter = -1;
        rig.onChange((entered) => {
          document.body.classList.toggle('in-xr', entered);
          framesSinceEnter = entered ? 0 : -1;
          if (entered) onEnter?.(rig);
          else {
            onExit?.(rig);
            render();
          }
        });
        rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
          onXrFrame?.(rig, Math.min(0.05, engine.getDeltaTime() / 1000));
          // The head's pose is settled a few frames in: the card goes in front of it then.
          if (framesSinceEnter < 0 || ++framesSinceEnter < 6) return;
          framesSinceEnter = -1;
          show();
        });
        createMenuControls(scene, rig, panel, { open: show, close, follow });
      }
      continueInVr(rig, ui.vr);
      started = true;
      ui.loading.hidden = true;
      render();
    },
  };
}

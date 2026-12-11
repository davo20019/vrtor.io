// Standing in front of one work of art, on a flat screen or in a headset: the scene, the cards, the tour, the buttons
// and the way in and out of VR. What is special about a work (its room, its light, its buttons) comes from the app.
import {
  ArcRotateCamera,
  Color3,
  Color4,
  Engine,
  ImageProcessingConfiguration,
  KhronosTextureContainer2,
  Matrix,
  PointerEventTypes,
  Quaternion,
  ReflectionProbe,
  Scene,
  Texture,
  Tools,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { beside, continueInVr, createCard, createFlatWalk, createMenuControls, createSign, createSoftLines, createXr, headsetNote, startHeadsetLog, WALK_HINT, xrSupported } from '@vrtor/xr-shell';

const $ = (sel) => document.querySelector(sel);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * cfg: {
 *   code, base (import.meta.env.BASE_URL), hanging ('Hanging the painting…'),
 *   about: { intro, ... }, sources, aboutFor(meshName), tour: [{ id, kicker, title, text, fact, radius, ... }],
 *   view: { target, radius, min, max, beta?, betaNarrow? (on a phone), yaw? (limit either side, rad), pitch? ([min, max] beta),
 *     inside? ([[x0, x1], [y0, y1], [z0, z1]], the room) },
 *   vr: { position, lookAt },
 *   walk: false (on a flat screen, no walking about: the app has its own way along),
 *   sign: { at: [x, y, z], turn? (rad), width?, stand?, bright? } (in the headset, the words about the work on a label beside it: createSign),
 *   tourLabel, stopView(stop) -> { target, radius, alpha?, beta? }, stopVr(stop) -> { position, lookAt, eyeHeight? },
 *   build(x) -> { floors, pickables, holder?, probeAt, probeMeshes, near?(eye), tools?: [{ id, label(), run(), on?() }] }
 * }
 */
export function createExhibit(cfg) {
  const { base, code, view } = cfg;
  const ktx2 = (file) => new URL(`${base}ktx2/${file}`, location.href).href;
  KhronosTextureContainer2.URLConfig = {
    ...KhronosTextureContainer2.URLConfig,
    jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
    jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
    wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
    wasmZSTDDecoder: ktx2('zstddec.wasm'),
  };
  const canvas = $('#scene');
  const ui = {
    loading: $('.loading'), pct: $('.loading-pct'), retry: $('[data-retry]'), detail: $('.detail'),
    card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'),
    source: $('.card-source'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), bar: $('.bar'), hint: $('.hint'),
  };
  $('.loading-text').textContent = cfg.hanging ?? 'Hanging the painting…';

  // ---------------------------------------------------------------- scene

  const engine = new Engine(canvas, true, { xrCompatible: true, stencil: true }, true);
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString(cfg.clear ?? '#120d10ff');
  scene.skipPointerMovePicking = true;
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
  ip.exposure = cfg.exposure ?? 1;

  const narrow = () => innerWidth <= 640;
  const startBeta = narrow() ? view.betaNarrow ?? Math.PI / 2 : view.beta ?? Math.PI / 2;
  const camera = new ArcRotateCamera('orbit', -Math.PI / 2, startBeta, view.radius, view.target.clone(), scene);
  camera.minZ = cfg.minZ ?? 0.02;
  camera.maxZ = cfg.maxZ ?? 80;
  camera.fov = view.fov ?? 0.8;
  camera.wheelDeltaPercentage = 0.01;
  camera.pinchDeltaPercentage = 0.004;
  camera.panningSensibility = view.pan ?? 900;
  camera.lowerRadiusLimit = view.min;
  camera.upperRadiusLimit = view.max;
  if (view.yaw) {
    camera.lowerAlphaLimit = -Math.PI / 2 - view.yaw;
    camera.upperAlphaLimit = -Math.PI / 2 + view.yaw;
  }
  if (view.pitch) [camera.lowerBetaLimit, camera.upperBetaLimit] = view.pitch;
  camera.inputs.attached.pointers.multiTouchPanning = true;
  camera.attachControl(canvas, true);
  // On a narrow screen the same width of wall needs you further back.
  const fit = (radius) => radius * Math.max(1, Math.min(2.1, (cfg.aspect ?? 1.3) / (engine.getAspectRatio(camera) || 1)));
  camera.radius = Math.min(view.max, fit(view.radius));

  // ---------------------------------------------------------------- state

  let rig = null, built = null, sign = null;
  let walk = null; // on foot, without a headset (flatWalk.js)
  let cardOpen = true, picked = 'intro', stop = -1;
  const card = createCard(scene, { name: `${code}-card`, width: 0.9, height: 0.5 });
  const inXr = () => !!rig?.inXr();
  const act = (label, onClick, primary = false) => ({ label, onClick, primary });

  // ---------------------------------------------------------------- moving things

  const tweens = new Map();
  function animate(target, prop, to, ms = 900) {
    if (target === camera) walk?.leave();
    const from = target[prop]?.clone ? target[prop].clone() : target[prop];
    return new Promise((resolve) => {
      const key = `${target.uniqueId ?? target.name}:${prop}`;
      tweens.get(key)?.resolve();
      tweens.set(key, { target, prop, from, to, t0: performance.now(), ms, resolve });
    });
  }
  function stepTweens(now) {
    for (const [key, tw] of tweens) {
      const k = Math.min(1, (now - tw.t0) / tw.ms);
      const e = easeInOut(k);
      const { target, prop, from, to } = tw;
      if (typeof from === 'number') target[prop] = from + (to - from) * e;
      else if (from instanceof Quaternion) target[prop] = Quaternion.Slerp(from, to, e);
      else target[prop] = Vector3.Lerp(from, to, e);
      if (k === 1) { tweens.delete(key); tw.resolve(); }
    }
  }
  // Taking hold of the picture stops whatever the camera was doing.
  const stopCamera = () => { for (const key of [...tweens.keys()]) if (key.startsWith(`${camera.uniqueId}:`)) { tweens.get(key).resolve(); tweens.delete(key); } };
  canvas.addEventListener('pointerdown', stopCamera);
  canvas.addEventListener('wheel', stopCamera, { passive: true });
  // The camera stays in the room: along the line it looks down, no farther back than the first wall.
  if (view.inside) {
    scene.onBeforeRenderObservable.add(() => {
      if (inXr() || walk?.on) return;
      const t = camera.target, sb = Math.sin(camera.beta);
      const dir = [Math.cos(camera.alpha) * sb, Math.cos(camera.beta), Math.sin(camera.alpha) * sb];
      let far = camera.radius;
      ['x', 'y', 'z'].forEach((ax, k) => {
        const [lo, hi] = view.inside[k];
        t[ax] = Math.max(lo, Math.min(hi, t[ax]));
        if (Math.abs(dir[k]) > 1e-4) far = Math.min(far, ((dir[k] > 0 ? hi : lo) - t[ax]) / dir[k]);
      });
      if (far < camera.radius) camera.radius = Math.max(view.min, far);
    });
  }

  function look({ target, radius, alpha = -Math.PI / 2, beta = Math.PI / 2 }, ms = 1200) {
    // The shortest way round.
    const a = alpha + Math.round((camera.alpha - alpha) / (2 * Math.PI)) * 2 * Math.PI;
    animate(camera, 'target', target, ms);
    animate(camera, 'radius', Math.min(view.max, radius), ms);
    animate(camera, 'alpha', a, ms);
    animate(camera, 'beta', beta, ms);
  }
  // The card covers the lower left of a wide screen, the bottom of a narrow one: aim a little to that side, so what
  // matters sits in the clear part. (Looking up from below, aiming lower would run into the floor.)
  const aside = (target, alpha, radius, k = 0.2, beta = Math.PI / 2) => {
    if (!narrow()) return target.add(new Vector3(Math.sin(alpha), 0, -Math.cos(alpha)).scale(k * radius));
    if (beta > 2.2) return target.add(new Vector3(-Math.cos(alpha), 0, -Math.sin(alpha)).scale(0.38 * radius)); // looking up at a ceiling
    return target.add(new Vector3(0, beta > 1.6 ? 0 : -(view.drop ?? 0.2) * Math.min(view.max, radius), 0));
  };
  const start0 = () => aside(view.target, -Math.PI / 2, fit(view.radius), view.aside);
  camera.target.copyFrom(start0());
  const lookStart = () => look({ target: start0(), radius: fit(view.radius), beta: startBeta });

  // ---------------------------------------------------------------- the tour

  function goTo(i) {
    built.onTour?.();
    stop = i;
    const s = cfg.tour[i];
    picked = `tour:${s.id}`;
    cardOpen = true;
    if (inXr()) {
      const p = cfg.stopVr?.(s, x);
      if (p) { rig.moveTo(p.position, p.lookAt, null, { eyeHeight: p.eyeHeight }).then(render).then(() => ring(s)); return; }
      render();
      ring(s);
      return;
    }
    render();
    const v = cfg.stopView(s, x);
    v.target = aside(v.target, v.alpha ?? -Math.PI / 2, fit(v.radius), v.aside, v.beta);
    look({ ...v, radius: fit(v.radius) });
  }
  function leaveTour() {
    built.onTour?.();
    stop = -1;
    picked = 'intro';
    // Its label says the rest.
    if (inXr() && sign) cardOpen = false;
    if (inXr()) { rig.moveTo(cfg.vr.position, cfg.vr.lookAt).then(render); return; }
    render();
    lookStart();
  }

  // In the headset, where to look: a ring round the detail the stop is about, which goes after a few seconds.
  let mark = null;
  function ring(s) {
    const { target, radius } = cfg.stopView(s, x);
    const eye = rig.headPosition();
    const to = eye.subtract(target);
    const r = Math.min(0.2 * radius, 0.16 * to.length());
    to.normalize();
    const u = Vector3.Cross(Vector3.Up(), to).normalize(), w = Vector3.Cross(to, u);
    const at = target.add(to.scale(0.03));
    const points = Array.from({ length: 65 }, (_, i) => {
      const a = (i / 64) * 2 * Math.PI;
      return at.add(u.scale(r * Math.cos(a))).addInPlace(w.scale(r * Math.sin(a)));
    });
    mark?.stop();
    const line = createSoftLines(scene, 'look-here', [points], { width: 1.6 });
    line.mesh.renderingGroupId = 1; // over the work
    const t0 = performance.now();
    const step = scene.onBeforeRenderObservable.add(() => {
      const t = (performance.now() - t0) / 1000;
      line.setColor(Color3.FromHexString('#ffb020'), Math.max(0, Math.min(1, t / 0.4, (5 - t) / 1.5)));
      if (t > 5 || !inXr()) mark.stop();
    });
    mark = { stop() { scene.onBeforeRenderObservable.remove(step); line.mesh.dispose(false, true); mark = null; } };
  }

  // ---------------------------------------------------------------- the card

  function content() {
    const actions = [];
    if (picked.startsWith('tour:')) {
      const s = cfg.tour[stop];
      if (stop > 0) actions.push(act('Back', () => goTo(stop - 1)));
      actions.push(act(cfg.wholeLabel ?? 'Whole painting', leaveTour));
      if (stop < cfg.tour.length - 1) actions.push(act('Next', () => goTo(stop + 1), true));
      return { kicker: `${stop + 1} of ${cfg.tour.length} · ${s.kicker}`, title: s.title, body: s.text, fact: s.fact ?? '', source: '', actions };
    }
    const a = cfg.about[picked] ?? cfg.about.intro;
    if (picked !== 'intro') actions.push(act('About it', () => { picked = 'intro'; render(); }), act('Close', close));
    else actions.push(act('Take the tour', () => goTo(0), true));
    return { kicker: a.kicker, title: a.title, body: a.text, fact: a.fact ?? '', source: picked === 'intro' ? cfg.sources : '', actions };
  }
  const tools = () => [
    ...(picked.startsWith('tour:') ? [] : [act(cfg.tourLabel ?? 'Tour', () => goTo(0))]),
    ...(built?.tools ?? []).map((t) => act(t.label(), t.run)),
  ];
  function close() { cardOpen = false; render(); }
  function show(id) { stop = -1; picked = id; cardOpen = true; render(); }

  const buttons = new Map();
  function makeBar() {
    const add = (id, label, run) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = label;
      b.addEventListener('click', run);
      ui.bar.insertBefore(b, ui.hint);
      buttons.set(id, b);
    };
    add('tour', cfg.tourLabel ?? 'Tour', () => goTo(stop >= 0 ? (stop + 1) % cfg.tour.length : 0));
    for (const t of built.tools ?? []) add(t.id, t.label(), t.run);
  }

  function render() {
    for (const t of built?.tools ?? []) {
      const b = buttons.get(t.id);
      if (!b) continue;
      b.textContent = t.label();
      b.setAttribute('aria-pressed', String(!!t.on?.()));
    }
    const data = content();
    if (inXr()) {
      ui.card.hidden = true;
      if (!cardOpen) return card.hide();
      card.setContent({ ...data, tools: tools() });
      // To the left of where you're looking, so it doesn't stand in front of the work.
      card.place(rig.headPosition(), beside(rig.headForward(), 0.6), null);
      return;
    }
    card.hide();
    ui.card.hidden = !cardOpen;
    if (!cardOpen) return;
    ui.kicker.textContent = data.kicker;
    ui.title.textContent = data.title;
    ui.body.textContent = data.body;
    ui.fact.textContent = data.fact;
    ui.fact.hidden = !data.fact;
    ui.source.textContent = data.source;
    ui.source.hidden = !data.source;
    ui.actions.replaceChildren(...data.actions.map((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = d.primary ? 'btn btn-primary' : 'btn';
      b.textContent = d.label;
      b.addEventListener('click', d.onClick);
      return b;
    }));
  }

  // ---------------------------------------------------------------- pointer

  const isWork = (m) => built?.pickables.includes(m) && m.isEnabled();
  let down = null;
  scene.onPointerObservable.add((info) => {
    if (inXr()) {
      if (info.type === PointerEventTypes.POINTERDOWN && isWork(info.pickInfo?.pickedMesh)) show(cfg.aboutFor(info.pickInfo.pickedMesh.name));
      return;
    }
    if (info.type === PointerEventTypes.POINTERDOWN) down = { x: info.event.clientX, y: info.event.clientY };
    if (info.type === PointerEventTypes.POINTERUP && down) {
      const moved = Math.hypot(info.event.clientX - down.x, info.event.clientY - down.y);
      down = null;
      if (moved > 6) return;
      const hit = scene.pick(scene.pointerX, scene.pointerY, isWork);
      if (hit?.hit) show(cfg.aboutFor(hit.pickedMesh.name));
    }
  });

  // ---------------------------------------------------------------- headset: hold it (works that come off their stand)

  function setUpHands(holder) {
    let hold = null; // { uid, node }
    const handMatrix = (source) => {
      const n = source.grip ?? source.pointer;
      n.computeWorldMatrix(true);
      return Matrix.Compose(Vector3.One(), n.absoluteRotationQuaternion.clone(), n.getAbsolutePosition().clone());
    };
    const near = (pos) => built.pickables.some((m) => {
      if (!m.isEnabled()) return false;
      const bb = m.getBoundingInfo().boundingBox;
      const p = Vector3.TransformCoordinates(pos, Matrix.Invert(m.getWorldMatrix()));
      const d = Vector3.Maximize(bb.minimum.subtract(p), p.subtract(bb.maximum));
      return Math.max(d.x, d.y, d.z, 0) < 0.1;
    });
    const letGo = (source) => {
      if (!hold || hold.uid !== source.uniqueId) return;
      holder.setParent(null);
      hold.node.dispose();
      hold = null;
      render();
    };
    rig.xr.input.onControllerAddedObservable.add((source) => {
      source.onMotionControllerInitObservable.add((mc) => {
        mc.getComponent('xr-standard-squeeze')?.onButtonStateChangedObservable.add((c) => {
          if (!c.changes.pressed) return;
          if (!c.pressed) return letGo(source);
          if (hold || card.isCard(rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId))) return;
          const mm = handMatrix(source);
          if (!near(mm.getTranslation())) return;
          const node = new TransformNode('hand-hold', scene);
          node.rotationQuaternion = Quaternion.Identity();
          mm.decompose(undefined, node.rotationQuaternion, node.position);
          holder.setParent(node);
          hold = { uid: source.uniqueId, node };
          built.onHeld?.();
          try { mc.pulse(0.3, 25); } catch {}
        });
      });
    });
    rig.xr.input.onControllerRemovedObservable.add(letGo);
    scene.onBeforeRenderObservable.add(() => {
      if (!hold) return;
      const source = rig.xr.input.controllers.find((c) => c.uniqueId === hold.uid);
      if (source) handMatrix(source).decompose(undefined, hold.node.rotationQuaternion, hold.node.position);
    });
  }

  // ---------------------------------------------------------------- what the app's build() gets

  const x = {
    scene, engine, camera, base, animate, look, lookStart, render, show, inXr,
    get rig() { return rig; },
    get built() { return built; },
    moveTo: (position, lookAt, opts) => rig?.moveTo(position, lookAt, null, opts).then(render),
    progress: (what) => (e) => { if (e.total) ui.pct.textContent = `${what} ${Math.round((e.loaded / e.total) * 100)}%`; },
    say: (text) => { ui.pct.textContent = text; },
    /** The reflection in what shines: the room, drawn once into a cube seen from `at`. */
    reflect(at, meshes, intensity = 1) {
      const probe = new ReflectionProbe('env', 256, scene, true, true, true);
      probe.position.copyFrom(at);
      probe.renderList.push(...meshes);
      probe.cubeTexture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
      // Drawn once, when the room's own textures are ready (or each material that mirrors it would have it drawn again). A probe no material asks for has to be put in the list.
      const cube = probe.cubeTexture;
      cube.refreshRate = 0;
      cube.onAfterUnbindObservable.addOnce(() => setTimeout(() => {
        scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(cube), 1);
        cube._shouldRender = () => false;
        scene.environmentTexture = cube;
        scene.environmentIntensity = intensity;
      }));
      const wait = setInterval(() => {
        if (!meshes.every((m) => m.isReady(true))) return;
        clearInterval(wait);
        scene.customRenderTargets.push(cube);
      }, 100);
    },
  };

  // ---------------------------------------------------------------- start

  async function start() {
    const t0 = performance.now();
    startHeadsetLog(() => ({ fps: Math.round(engine.getFps()), xr: inXr(), ...(built?.log?.() ?? {}) }));
    built = await cfg.build(x);
    headsetNote('loaded', { ms: Math.round(performance.now() - t0) });
    makeBar();
    if (import.meta.env.DEV) window.__x = { ...x, goTo, Tools, Vector3, built };
    try {
      if (await xrSupported()) {
        rig = await createXr(scene, { floorMeshes: built.floors, start: cfg.vr, maxResolution: cfg.maxResolution ?? 1.3 });
      }
    } catch (err) {
      console.warn(`[${code}] VR unavailable`, err);
    }
    if (rig) {
      rig.camera.minZ = camera.minZ;
      rig.camera.maxZ = camera.maxZ; // its own would cut the far end off a big room
      ui.vr.hidden = false;
      document.body.classList.add('xr-ready');
      for (const panel of card.panels) rig.mirrorPanel(panel, { interactive: true });
      if (cfg.sign) {
        const a = cfg.about.intro, { at, turn = 0, ...opts } = cfg.sign;
        sign = createSign(scene, { ...opts, name: `${code}-label`, content: { kicker: a.kicker, title: a.title, body: a.text, fact: a.fact, actions: [act('Take the tour', () => goTo(0))] } });
        sign.root.position.fromArray(at);
        sign.root.rotation.y = turn;
      }
      let framesSinceEnter = -1;
      rig.onChange((entered) => {
        document.body.classList.toggle('in-xr', entered);
        framesSinceEnter = entered ? 0 : -1;
        built.onXr?.(entered);
        sign?.setEnabled(entered);
        if (!entered) render();
      });
      // The head's place isn't known for the first few frames.
      rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
        if (framesSinceEnter < 0 || ++framesSinceEnter < 6) return;
        framesSinceEnter = -1;
        // With a label by the work there's no need of the card: it's there when it's asked for.
        cardOpen = !sign || stop >= 0;
        render();
      });
      createMenuControls(scene, rig, card, { open: () => { cardOpen = true; render(); }, close });
      if (built.holder) setUpHands(built.holder);
    }
    continueInVr(rig, ui.vr);
    await Promise.race([scene.whenReadyAsync(), new Promise((r) => setTimeout(r, 6000))]);
    if (built.floors?.length && cfg.walk !== false) {
      walk = createFlatWalk(scene, { orbit: camera, floors: () => built.floors, blocks: () => built.pickables, start: cfg.vr, inXr });
      if (walk) ui.hint.textContent = `${ui.hint.textContent.trim()} · ${WALK_HINT}`;
    }
    ui.loading.hidden = true;
    ui.hint.hidden = false;
    const measure = () => document.documentElement.style.setProperty('--bar-top', `${ui.bar.offsetHeight + 8}px`);
    measure();
    new ResizeObserver(measure).observe(ui.bar);
    render();
  }

  ui.vr.addEventListener('click', async () => {
    if (!rig || inXr()) return;
    ui.vr.disabled = true;
    walk?.leave();
    try { await rig.enter(); } catch (err) { console.error(`[${code}] could not enter VR`, err); } finally { ui.vr.disabled = false; }
  });
  $('.card-close').addEventListener('click', close);
  ui.retry.addEventListener('click', () => location.reload());
  addEventListener('keydown', (e) => {
    if (inXr()) return;
    if (e.key === 'Escape') close();
    if (stop >= 0 && e.key === 'ArrowRight' && stop < cfg.tour.length - 1) goTo(stop + 1);
    if (stop >= 0 && e.key === 'ArrowLeft' && stop > 0) goTo(stop - 1);
  });

  let frames = 0, told = false;
  engine.runRenderLoop(() => {
    stepTweens(performance.now());
    scene.render();
    if (++frames % 15 || !built?.near) return;
    const loading = built.near(inXr() ? rig.headPosition() : walk?.on ? walk.camera.position : camera.position);
    if (!loading) return;
    if (!told) { ui.detail.hidden = false; ui.detail.textContent = 'Loading the full-resolution photograph…'; told = true; }
    loading.catch((err) => console.warn(`[${code}] tile`, err)).finally(() => { told = false; setTimeout(() => { if (!told) ui.detail.hidden = true; }, 800); });
  });
  addEventListener('resize', () => engine.resize());

  start().catch((err) => {
    console.error(`[${code}] failed to start`, err);
    ui.pct.textContent = 'It could not load.';
    ui.retry.hidden = false;
  });
  return x;
}

// The headset side of every VRtor subject: WebXR session setup tuned for Quest
// (ported from Acento), teleport and snap turn on the floor, walking with the left stick (walk.js), a comfort fade,
// and moving the viewer for guided tours.
//
// Sharpness, in order of effect:
//   - the eye buffer is allocated above the browser's default (which is well
//     under a Quest 3's panels) and each frame renders as much of it as the
//     frame rate allows (resolution.js); a size that ever fails to enter is
//     never tried again (eyeBuffer.js)
//   - MSAA on the layer, light fixed foveation
//   - 90 Hz while the scene keeps up, stepping down to 72 as soon as frames start to
//     drop (frameRate.js), then resolution: dropped frames judder when you turn your
//     head, which makes people sick, so smooth motion comes before sharpness
//   - rendering starts at the size known to keep up and only grows while frames are clean
//   - text panels composited as WebXR quad layers, sampled once at display
//     resolution instead of through the eye buffer (layers.js), only with `?layers=1` for now:
//     on a Quest 3 the composited card sat a few centimetres off the card the controllers
//     click (worse as you move your head), so buttons missed. Cards draw in the scene until
//     that is fixed.
import { Color3, MeshBuilder, Ray, StandardMaterial, Vector3, WebXRFeatureName, WebXRState } from '@babylonjs/core';
import { RegisterMathColor } from '@babylonjs/core/Maths/math.color.pure.js';
import { RegisterMathVector } from '@babylonjs/core/Maths/math.vector.pure.js';
import { WebXRWebGLLayerWrapper } from '@babylonjs/core/XR/webXRWebGLLayer.js';
import { cardParts } from './card.js';
import { FrameRateGovernor } from './frameRate.js';
import { createPanelLayers, quadLayersSupported } from './layers.js';
import { PressAim } from './pressAim.js';
import { chooseEyeBufferScale, eyeBufferMemory } from './eyeBuffer.js';
import { AdaptiveResolution, sceneResolution } from './resolution.js';
import { steadyPicture } from './steady.js';
import { enableWalking } from './walk.js';
import { createComfort } from './comfort.js';
import { hideVrProblem, showVrProblem } from './vrProblem.js';
import { headsetLogging, headsetNote, startHeadsetLog } from './headsetLog.js';

// From 9.39 Babylon registers its colours and vectors by name in modules a production build drops. The hands' material is
// read from a file that names them, so without this its colours are undefined and the first hand seen stops all drawing.
RegisterMathColor();
RegisterMathVector();

/** Eye-buffer scale over the browser's default known to work on a Quest 3 (Acento ships it). */
export const RESOLUTION_SCALE = 1.25;
/** The largest eye buffer to try; the browser caps it at what the headset allows. */
export const MAX_RESOLUTION_SCALE = 1.5;
/** Adaptive resolution never renders below this. */
const MIN_RESOLUTION_SCALE = 1.1;
/** XR frames that must render before a larger eye buffer counts as working. */
const EYE_BUFFER_CONFIRM_FRAMES = 30;
/** Fixed foveation (0 off .. 1 strongest): light, so the edges stay sharp. `?fov=` overrides. */
export const FOVEATION = 0.25;
/** Refresh rate assumed when the session doesn't report one (Quest default). */
const DEFAULT_FRAME_RATE = 72;
const ACCENT = '#ffb020';

/** Headset browsers, whose user agents can also say "Mobile" or "Android". */
const HEADSET_UA = /OculusBrowser|Quest|Pico|Wolvic|Android XR|\bVR\b/i;

/** Whether this is a headset's own browser. */
export const isHeadset = () => HEADSET_UA.test(navigator.userAgent || '');

/**
 * Phones and tablets: Chrome on Android reports immersive-vr (Cardboard-style
 * split screen), which isn't the experience these pages are built for.
 */
function isHandheld() {
  const ua = navigator.userAgent || '';
  if (HEADSET_UA.test(ua)) return false;
  if (navigator.userAgentData?.mobile) return true;
  return /Android|iPhone|iPad|iPod|Mobi/i.test(ua);
}

export async function xrSupported() {
  try {
    if (isHandheld()) return false;
    return !!navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr'));
  } catch {
    return false;
  }
}

function numberParam(name) {
  const raw = new URLSearchParams(location.search).get(name);
  const value = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
}

function viewportScalingSupported() {
  return !!globalThis.XRView && 'requestViewportScale' in XRView.prototype;
}

/**
 * Sets up WebXR for `scene`. Returns null when the browser can't do immersive VR.
 * `floorMeshes` are where teleport can land; `start` is where the viewer
 * stands on entering ({ position: Vector3 on the floor, lookAt: Vector3 }). Set start.covered only
 * for experiences that call moveTo after the first tracked frames to set the exact eye height.
 * `maxResolution` caps the eye buffer for heavy scenes; `minResolution` lets the adaptive resolution go lower than
 * usual (1.1) when the frame rate needs it; `resolution` pins it (as `?res=` does, which still wins); `foveation` sets the default
 * edge softening. `walk: false` leaves the left stick to teleport as well (no thumbstick walking); `walk: { speed }` sets how fast it walks (m/s, or a function).
 * `profile()` supplies a scene key and resolution limits for a learned 72 Hz setting.
 * `near: false` turns off touching things with a fingertip, for a subject with thousands of meshes and none that can be
 * touched: Babylon tests them all, every frame, for each hand. `handColors` recolours the tracked hands
 * ({ base, fresnel, fingerColor, tipFresnel }, Babylon's customColors); `ownHands: true` draws none, for a subject that draws its own. For comparing on the headset: `?fov=0..1`, `?res=1..1.5` pins the resolution.
 */
export async function createXr(scene, { floorMeshes = [], start = null, maxResolution = MAX_RESOLUTION_SCALE, minResolution = MIN_RESOLUTION_SCALE, resolution: pin = null, profile = null, foveation = FOVEATION, walk = true, near = true, handColors = null, ownHands = false } = {}) {
  if (!(await xrSupported())) return null;
  steadyPicture(scene);

  const fovParam = numberParam('fov');
  const fov = fovParam === null ? foveation : Math.min(1, Math.max(0, fovParam));
  const resParam = numberParam('res');
  const want = resParam ?? pin;
  const pinned = want === null ? null : Math.min(MAX_RESOLUTION_SCALE, Math.max(0.5, want));
  const adaptive = viewportScalingSupported();
  const eyeBuffer = eyeBufferMemory();
  // The layer is made after the session starts, from these options; its size is set then.
  const canvasOptions = { antialias: true, depth: true, stencil: true, alpha: false, framebufferScaleFactor: RESOLUTION_SCALE };

  const xr = await scene.createDefaultXRExperienceAsync({
    disableDefaultUI: true,
    floorMeshes,
    optionalFeatures: true,
    disableNearInteraction: !near,
    ...(ownHands ? { handSupportOptions: { handMeshes: { disableDefaultMeshes: true }, jointMeshes: { invisible: true } } }
      : handColors ? { handSupportOptions: { handMeshes: { customColors: handColors } } } : {}),
    outputCanvasOptions: { canvasOptions },
    // Both hands point and click. Otherwise a press with the other controller only switches to it.
    pointerSelectionOptions: { enablePointerSelectionOnAllControllers: true },
    // The rays and their dots are drawn with the cards (group 2), which would otherwise cover them; the controllers and
    // teleport's ring stay in the world.
    renderingGroupId: 2,
    inputOptions: { controllerOptions: { renderingGroupId: 0 } },
    // Teleport and snap turn on the right stick; the left one walks (walk.js).
    teleportationOptions: {
      renderingGroupId: undefined,
      forceHandedness: walk ? 'right' : undefined,
      defaultTargetMeshOptions: { teleportationFillColor: ACCENT, teleportationBorderColor: '#ffffff' },
    },
  });
  const base = xr.baseExperience;
  const sessionManager = base.sessionManager;
  const camera = base.camera;

  // A session with the 'layers' feature rejects `baseLayer` ("can't use baseLayer with layers
  // feature requested"): Babylon's layer goes in as the first entry of `layers` instead, still
  // rendered through Babylon's wrapper.
  const updateRenderState = sessionManager.updateRenderState.bind(sessionManager);
  sessionManager.updateRenderState = (state) => {
    const session = sessionManager.session;
    // Set this on the actual layer before the browser allocates its
    // first stereo frame. session.renderState can still be empty when
    // enterXRAsync resolves, leaving Quest's framebuffer unconfigured.
    if (state.baseLayer && 'fixedFoveation' in state.baseLayer) state.baseLayer.fixedFoveation = fov;
    if (!state.baseLayer || !session?.enabledFeatures?.includes('layers')) return updateRenderState(state);
    const { baseLayer, ...rest } = state;
    sessionManager._setBaseLayerWrapper(new WebXRWebGLLayerWrapper(baseLayer));
    session.updateRenderState({ ...rest, layers: [baseLayer] });
  };
  // Composited cards are opt-in until controller hits line up with them.
  const useQuadLayers = new URLSearchParams(location.search).get('layers') === '1' && quadLayersSupported();
  // What each controller points at, for the cursor drawn on panels composited as layers.
  const rays = new WeakMap();
  const pointerHits = () => {
    const hits = [];
    for (const source of xr.input.controllers) {
      const mesh = xr.pointerSelection?.getMeshUnderPointer(source.uniqueId);
      if (!mesh) continue;
      let ray = rays.get(source);
      if (!ray) rays.set(source, (ray = new Ray(Vector3.Zero(), Vector3.Forward())));
      source.getWorldPointerRayToRef(ray);
      hits.push({ mesh, ray });
    }
    return hits;
  };
  const panelLayers = createPanelLayers(scene, sessionManager, pointerHits);

  // The controller rays pick with the scene's pointer-move test when it has one, and Babylon makes
  // that test as soon as a mouse or the headset browser's laser moves over the page (aiming at
  // Enter VR does it). Its test only takes meshes with pointer-move events, which the cards'
  // panels don't have, so every ray went straight through them and no button could be pressed.
  // In the headset the rays take anything visible and pickable; the page's own test comes back after.
  let pagePredicate;
  base.onStateChangedObservable.add((state) => {
    if (state === WebXRState.IN_XR) {
      pagePredicate = scene.pointerMovePredicate;
      scene.pointerMovePredicate = (mesh) => mesh.isPickable && mesh.isVisible && mesh.isEnabled();
    } else if (state === WebXRState.NOT_IN_XR) {
      scene.pointerMovePredicate = pagePredicate;
    }
  });

  // A card is drawn over whatever is in front of it, so a ray takes it first as well: against a wall its buttons
  // would otherwise be behind the wall.
  const pickWithRay = scene.pickWithRay.bind(scene);
  scene.pickWithRay = (ray, predicate, ...rest) => {
    if (base.state === WebXRState.IN_XR && predicate && predicate === scene.pointerMovePredicate) {
      const cards = cardParts(scene);
      const hit = cards.some((m) => m.isEnabled()) && pickWithRay(ray, (m) => cards.includes(m) && predicate(m), ...rest);
      if (hit?.hit) return hit;
    }
    return pickWithRay(ray, predicate, ...rest);
  };

  // With no hands in view a Quest can still report them, every joint at one point, and Babylon draws the hand stretched
  // over it: great shards across the view. A hand that isn't hand-shaped isn't drawn.
  // (Before the render, as Babylon shows them again on every frame of the headset's.)
  scene.onBeforeRenderObservable.add(() => {
    if (base.state !== WebXRState.IN_XR) return;
    const hands = base.featuresManager.getEnabledFeature(WebXRFeatureName.HAND_TRACKING);
    if (!hands) return;
    for (const source of xr.input.controllers) {
      const hand = source.inputSource.hand && hands.getHandByControllerId(source.uniqueId);
      if (!hand?.handMesh) continue;
      const wrist = hand.getJointMesh('wrist').position, tip = hand.getJointMesh('middle-finger-tip').position;
      if (Vector3.DistanceSquared(wrist, tip) < 0.04 * 0.04) hand.handMesh.isVisible = false;
    }
  });

  // On the dev host, what the hands and pointers do goes to the dev machine's log (headsetLog.js).
  if (headsetLogging) reportPointers(scene, xr);

  // A press clicks what the ray hit as the trigger pull began, not where the pull has tipped it
  // by the time it counts as pressed (pressAim.js).
  const pressAim = new PressAim();
  const triggerValue = (pointerId) => {
    const component = xr.pointerSelection?.getXRControllerByPointerId(pointerId)?.motionController?.getMainComponent();
    return component ? component.value : null;
  };
  const simulateMove = scene.simulatePointerMove.bind(scene);
  scene.simulatePointerMove = (pick, init) => {
    if (init?.pointerType === 'xr' && init.pointerId !== undefined) {
      pressAim.sample(init.pointerId, pick, triggerValue(init.pointerId), performance.now());
    }
    return simulateMove(pick, init);
  };
  const simulateDown = scene.simulatePointerDown.bind(scene);
  scene.simulatePointerDown = (pick, init) => {
    if (init?.pointerType !== 'xr' || init.pointerId === undefined) return simulateDown(pick, init);
    return simulateDown(pressAim.pickFor(init.pointerId, pick, performance.now()), init);
  };

  // Where the viewer stands when the session starts (their real height is kept).
  base.onInitialXRPoseSetObservable.add((cam) => {
    if (!start) return;
    cam.position.y += start.position.y || 0;
    cam.position.x = start.position.x;
    cam.position.z = start.position.z;
    cam.setTarget(start.lookAt);
  });

  // The display refresh: 90 Hz while the scene keeps up, down to 72 when it can't.
  let governor = new FrameRateGovernor(undefined);
  let lastFrameMs = 0;
  const requestFrameRate = (rate) => {
    if (rate === null || rate === sessionManager.currentFrameRate) return;
    sessionManager.updateTargetFrameRate(rate).catch(() => undefined);
  };
  // The eye buffer: as large as has worked (or is worth trying), with adaptive
  // resolution rendering into as much of it as the frame rate allows.
  let allocated = RESOLUTION_SCALE;
  let pendingFrames = 0;
  let resolution = null;
  const profiles = new Map();
  const selectProfile = () => {
    if (!adaptive || pinned !== null || !profile) return;
    const area = profile();
    if (!profiles.has(area.key)) profiles.set(area.key, sceneResolution(allocated, area, governor.target));
    const next = profiles.get(area.key);
    if (resolution !== next) {
      resolution = next;
      resolution.hold(.5);
    }
  };
  sessionManager.onXRSessionInit.add(() => {
    allocated = adaptive
      ? chooseEyeBufferScale({ safe: RESOLUTION_SCALE, target: maxResolution, failedBefore: eyeBuffer.failedBefore() })
      : RESOLUTION_SCALE;
    if (pinned !== null && pinned > allocated) allocated = pinned;
    canvasOptions.framebufferScaleFactor = allocated;
    pendingFrames = allocated > RESOLUTION_SCALE ? EYE_BUFFER_CONFIRM_FRAMES : 0;
    if (pendingFrames) eyeBuffer.attempt(allocated);
    // The allocated layer can exceed the scene limit. Cap the viewport too.
    resolution = adaptive
      ? new AdaptiveResolution(
          pinned === null
            ? { allocated, start: Math.min(RESOLUTION_SCALE, allocated), floor: minResolution, ceiling: maxResolution }
            : { allocated, start: pinned, floor: pinned, ceiling: pinned },
        )
      : null;
    lastFrameMs = 0;
    const rates = sessionManager.supportedFrameRates;
    // A steady target makes the learned scale comparable across visits.
    governor = new FrameRateGovernor(profile && rates?.includes(72) ? [72] : rates);
    profiles.clear();
    selectProfile();
    resolution?.hold(2);
    governor.hold(2);
    requestFrameRate(governor.target);
  });
  if (adaptive) {
    // Every view asks for its share of the layer just before Babylon reads its viewport.
    const setViewport = sessionManager.trySetViewportForView.bind(sessionManager);
    sessionManager.trySetViewportForView = (viewport, view) => {
      selectProfile();
      if (resolution) view.requestViewportScale?.(resolution.viewportScale);
      return setViewport(viewport, view);
    };
  }
  /** Smoothed frame interval (ms), for the `?xrdebug` readout. */
  let frameMs = 0;
  sessionManager.onXRFrameObservable.add(() => {
    if (pendingFrames && --pendingFrames === 0) eyeBuffer.confirm();
    const nowMs = performance.now();
    if (lastFrameMs) {
      const dt = nowMs - lastFrameMs;
      const periodMs = 1000 / (sessionManager.currentFrameRate || DEFAULT_FRAME_RATE);
      if (profile && dt > 250) {
        // The browser may reset the refresh rate when the headset wakes.
        resolution?.hold(.5);
        requestFrameRate(governor.target);
      }
      requestFrameRate(governor.sample(dt, periodMs));
      // A lower refresh gives every frame more time: try that before giving up pixels.
      if (governor.atMinimum && (!profile || !governor.target || sessionManager.currentFrameRate === governor.target)) {
        resolution?.sample(dt, periodMs);
      }
      if (dt < 250) frameMs = frameMs ? frameMs + (dt - frameMs) * 0.05 : dt;
    }
    lastFrameMs = nowMs;
  });

  const fade = createFade(scene, camera, (alpha) => panelLayers.setFade(alpha));
  const inXr = () => base.state === WebXRState.IN_XR;
  if (start?.covered) {
    // Compile before the first stereo draw. Otherwise one or two frames
    // can show the uncorrected viewer pose while the fade shader loads.
    await fade.prepare();
    base.onStateChangedObservable.add((state) => {
      if (state === WebXRState.IN_XR) fade.set(1);
      if (state === WebXRState.NOT_IN_XR) fade.set(0);
    });
  }
  // Sitting, lying down, one hand (comfort.js).
  const comfort = createComfort(scene, xr, { fade, walk, coveredStart: start?.covered });
  if (walk) enableWalking(scene, xr, { floorMeshes, inXr, comfort, speed: walk.speed });

  // Analytics (the page's gtag, when it has one): time in the headset, per subject page.
  let enteredAt = 0;
  base.onStateChangedObservable.add((state) => {
    if (state === WebXRState.IN_XR) {
      enteredAt = performance.now();
      window.gtag?.('event', 'enter_vr');
    } else if (state === WebXRState.NOT_IN_XR && enteredAt) {
      window.gtag?.('event', 'exit_vr', { vr_seconds: Math.round((performance.now() - enteredAt) / 1000) });
      enteredAt = 0;
    }
  });

  const movedListeners = new Set();
  return {
    xr,
    camera,
    inXr,
    /** Fires when moveTo has put the viewer somewhere else, before the picture comes back. */
    onMoved(callback) {
      movedListeners.add(callback);
    },
    comfort,
    /** Fires with true on entering the headset and false on leaving. */
    onChange(callback) {
      base.onStateChangedObservable.add((state) => {
        if (state === WebXRState.IN_XR) callback(true);
        if (state === WebXRState.NOT_IN_XR) callback(false);
      });
    },
    async enter() {
      hideVrProblem();
      try {
        // 'layers' is optional: a browser without it still enters, and panels stay in the eye buffer.
        await base.enterXRAsync('immersive-vr', 'local-floor', undefined, useQuadLayers ? { optionalFeatures: ['layers'] } : {});
      } catch (error) {
        // A larger eye buffer that couldn't enter isn't tried again.
        if (pendingFrames) eyeBuffer.fail();
        pendingFrames = 0;
        showVrProblem(error);
        throw error;
      }
    },
    /**
     * Composites a GUI panel ({ mesh, ui }) as a quad layer when the headset supports it, for
     * sharper text; `interactive` adds a cursor where a controller points at it. Returns the undo.
     */
    mirrorPanel(panel, options) {
      return panelLayers.mirror(panel, options);
    },
    async exit() {
      if (inXr()) await base.exitXRAsync();
    },
    /**
     * Fades out, optionally swaps the scene while hidden, moves the viewer to `position` facing
     * `lookAt`, and fades back in. `position` is the floor under you, your eyes your own height
     * above it; or exactly `eyeHeight` above it when that's given (the headset may not know your
     * height yet just after you enter).
     */
    async moveTo(position, lookAt, whileHidden, { eyeHeight } = {}) {
      if (!inXr()) return;
      if (!start?.covered || !fade.covered) await fade.to(1, 180);
      try {
        await whileHidden?.();
        camera.position.y = (position.y || 0) + (eyeHeight ?? camera.realWorldHeight);
        comfort.setExact(eyeHeight !== undefined);
        camera.position.x = position.x;
        camera.position.z = position.z;
        camera.setTarget(lookAt);
        movedListeners.forEach((f) => f());
        governor.hold(0.5);
        resolution?.hold(0.5);
      } finally {
        await fade.to(0, 260);
      }
    },
    /** What the headset is doing, for the `?xrdebug` readout: `1.50x · 72/72 fps · text layers`. */
    stats() {
      const rendering = resolution ? resolution.scale : allocated;
      const rate = sessionManager.currentFrameRate;
      const fps = frameMs ? Math.round(1000 / frameMs) : 0;
      return `${rendering.toFixed(2)}x of ${allocated.toFixed(2)}x · ${fps}${rate ? `/${Math.round(rate)}` : ''} fps · text ${panelLayers.active() ? 'layers' : 'in scene'} · fov ${fov}`;
    },
    /** Where the viewer's head is now. */
    headPosition() {
      return camera.globalPosition.clone();
    },
    /** The viewer's facing direction, flattened onto the floor. */
    headForward() {
      const f = camera.getDirection(Vector3.Forward());
      f.y = 0;
      return f.lengthSquared() > 1e-6 ? f.normalize() : new Vector3(0, 0, 1);
    },
  };
}

// A dark sphere around the head, faded in and out over moves so they don't lurch.
function createFade(scene, camera, onChange) {
  const sphere = MeshBuilder.CreateSphere('xr-fade', { diameter: 0.6, segments: 8, sideOrientation: 1 }, scene);
  const mat = new StandardMaterial('xr-fade', scene);
  mat.disableLighting = true;
  mat.emissiveColor = new Color3(0.02, 0.02, 0.03);
  mat.disableDepthWrite = true;
  mat.alpha = 0;
  sphere.material = mat;
  sphere.isPickable = false;
  sphere.renderingGroupId = 3;
  sphere.parent = camera;
  sphere.setEnabled(false);

  const set = (alpha) => {
    mat.alpha = alpha;
    sphere.setEnabled(alpha > 0);
    onChange(alpha);
  };
  return {
    prepare() {
      // Keep the same blending variant even at full opacity.
      mat.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
      return mat.forceCompilationAsync(sphere);
    },
    set,
    get covered() { return mat.alpha === 1 && sphere.isEnabled(); },
    to(alpha, ms) {
      return new Promise((resolve) => {
        const from = mat.alpha;
        const t0 = performance.now();
        sphere.setEnabled(true);
        const obs = scene.onBeforeRenderObservable.add(() => {
          const k = Math.min(1, (performance.now() - t0) / ms);
          mat.alpha = from + (alpha - from) * k;
          onChange(mat.alpha);
          if (k < 1) return;
          scene.onBeforeRenderObservable.remove(obs);
          if (alpha === 0) sphere.setEnabled(false);
          resolve();
        });
      });
    },
  };
}

/** Dev-only: each controller or hand that connects, each trigger press, what its ray hit, and the scene's pointer events. */
function reportPointers(scene, xr) {
  startHeadsetLog();
  xr.input.onControllerAddedObservable.add((source) => {
    const input = source.inputSource;
    headsetNote('input added', { hand: input.handedness, profiles: input.profiles, tracked: !!input.hand, id: source.uniqueId });
    source.onMotionControllerInitObservable.add((mc) => {
      headsetNote('motion controller', { hand: mc.handedness, profile: mc.profileId, components: mc.getComponentIds() });
      const main = mc.getMainComponent();
      main?.onButtonStateChangedObservable.add((c) => {
        if (!c.changes.pressed) return;
        const hit = xr.pointerSelection?.getMeshUnderPointer(source.uniqueId);
        headsetNote(c.pressed ? 'trigger down' : 'trigger up', { hand: mc.handedness, hit: hit?.name ?? null, picking: !!xr.pointerSelection });
        if (!c.pressed || hit) return;
        // Nothing hit: where the ray goes, where the cards are, and what an unfiltered pick finds.
        const ray = new Ray(Vector3.Zero(), Vector3.Forward());
        source.getWorldPointerRayToRef(ray);
        const v = (p) => p && [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)];
        const panels = scene.meshes.filter((m) => /card|bar/.test(m.name)).map((m) => {
          const own = ray.intersectsMesh(m);
          return { name: m.name, enabled: m.isEnabled(), visible: m.isVisible, pickable: m.isPickable, at: v(m.getAbsolutePosition()), layerMask: m.layerMask, group: m.renderingGroupId, rayHits: own.hit, distance: own.hit ? +own.distance.toFixed(2) : null };
        });
        const any = scene.pickWithRay(ray, () => true);
        const predicate = scene.pointerMovePredicate;
        headsetNote('miss detail', {
          origin: v(ray.origin), direction: v(ray.direction), head: v(xr.baseExperience.camera.globalPosition),
          anyHit: any?.pickedMesh?.name ?? null, anyDistance: any?.hit ? +any.distance.toFixed(2) : null,
          predicate: predicate ? String(predicate).slice(0, 90) : null, panels,
        });
      });
    });
  });
  xr.input.onControllerRemovedObservable.add((source) => headsetNote('input removed', { hand: source.inputSource.handedness, id: source.uniqueId }));
  scene.onPointerObservable.add((info) => {
    if (info.event?.pointerType !== 'xr') return;
    const kinds = { 1: 'down', 2: 'up', 4: 'move', 16: 'pick', 32: 'tap' };
    const kind = kinds[info.type];
    if (!kind || kind === 'move') return;
    headsetNote(`pointer ${kind}`, { mesh: info.pickInfo?.pickedMesh?.name ?? null, id: info.event.pointerId });
  });
}

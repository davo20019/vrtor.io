// The headset card as a menu you can always get back: A, X or the left menu button (the palm
// pinch with tracked hands) opens it in front of you, and closes it when it's already there. While
// it's closed, a small "A · Menu" label rides on each controller so nobody has to know the button.
// While it's open it stays where it is. Walk off and it closes; a tour that moves you brings it along.
//
// It can be moved: point at it and squeeze the grip, or take the handle along its top with the trigger or a pinch.
// It follows the ray, turned to face you, and stays where you let go. The menu button brings it back in front of you.
//
// Every place's card gets two more tools under it: "All places" (rooms.js) and "Sit or lie down" (comfort.js), whose pages
// show on the card in place of the place's own words. Holding the menu button sets the view to how you are now, sitting or
// lying: for someone lying back, the card may be somewhere they can't see.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, Ray, StandardMaterial, Vector3 } from '@babylonjs/core';
import { placesCard } from './rooms.js';

/** Each button and its label (the menu button is a hand's palm pinch when nothing else is there). */
const BUTTONS = { 'a-button': 'A · Menu', 'x-button': 'X · Menu', menu: 'Pinch palm · Menu' };
/** Out of view: further than this off where you're facing (rad), or this far away (m). */
const OUT_ANGLE = (55 * Math.PI) / 180;
const OUT_DISTANCE = 2.6;
/** Walked off from: this far away (m) for this long (s), and it closes. */
const LEFT_DISTANCE = 3.2;
const LEFT_SECONDS = 0.8;
/** A trigger's pull can slip the ray off the handle: it still takes it this soon after (ms). */
const HANDLE_GRACE = 180;
/**
 * How quickly a card being moved catches up with the ray (1/s). The card hangs a metre or so down the ray,
 * where the hand's own tremor is magnified: following it at once made the card shake. ~50 ms to catch up
 * keeps it steady and still feels attached.
 */
const DRAG_FOLLOW = 20;
/** The menu button held this long (s) sets the view to how you are sitting or lying. */
const HOLD_SECONDS = 1.6;
/** Time to lie back and look ahead before the view is set (s). */
const LIE_SECONDS = 4;

/**
 * `card` is the subject's createCard(); `open()` shows it in front of the viewer (the subject's
 * render, with its card open), `close()` hides it. `follow: false` leaves an open card open when you walk off.
 */
export function createMenuControls(scene, rig, card, { open, close, follow = true }) {
  const head = () => rig.camera.globalPosition;
  const offBy = () => {
    const to = card.mesh.getAbsolutePosition().subtract(head());
    const distance = to.length();
    to.y = 0;
    const f = rig.headForward();
    const angle = to.lengthSquared() < 1e-6 ? 0 : Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(to.normalize(), f))));
    return { angle, distance };
  };
  const inView = () => {
    if (!card.visible) return false;
    const { angle, distance } = offBy();
    return angle < OUT_ANGLE && distance < OUT_DISTANCE;
  };

  const pages = addPages(rig, card, { open, close });

  let held = null;     // the menu button being held: { component, since }
  const labels = [];
  rig.xr.input.onControllerAddedObservable.add((source) => {
    source.onMotionControllerInitObservable.add((mc) => {
      for (const [id, text] of Object.entries(BUTTONS)) {
        const component = mc.getComponent(id);
        if (!component) continue;
        component.onButtonStateChangedObservable.add((c) => {
          if (c.changes.pressed && !c.pressed && held?.component === component) held = null;
          if (!c.changes.pressed?.current) return;
          held = { component, since: performance.now() };
          if (inView()) return close();
          card.unpin();
          open();
        });
        // One label per controller, naming its face button (or the menu button on a hand).
        if (labels.some((l) => l.source === source)) continue;
        const label = makeLabel(scene, text);
        label.parent = source.grip ?? source.pointer;
        label.position.set(0, 0.075, -0.01);
        labels.push({ source, mesh: label });
      }
    });
  });
  // ---- moving it: a squeeze with the ray on the card takes it by the point the ray is on
  let drag = null;      // { source, mc, distance, local }: the taken point in the card's frame, and how far along the ray
  const ray = new Ray(Vector3.Zero(), Vector3.Forward());
  const aimedAt = (source) => card.isCard(rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId));
  const pulse = (mc, v, ms) => {
    try { mc?.pulse(v, ms); } catch {}
  };
  const endDrag = () => {
    pulse(drag?.mc, 0.2, 20);
    drag = null;
  };
  const meshAt = (source) => rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId);
  const onHandle = new Map();   // source -> when its ray was last on the handle
  /** Takes the card by the point `source`'s ray is on, or by its handle when the ray has just slipped off it. */
  const startDrag = (source, mc) => {
    source.getWorldPointerRayToRef(ray);
    const mesh = meshAt(source);
    const hit = card.isCard(mesh) ? ray.intersectsMesh(mesh) : null;
    const local = hit?.hit
      ? Vector3.TransformCoordinates(hit.pickedPoint, card.mesh.computeWorldMatrix(true).clone().invert())
      : new Vector3(0, card.handleY, 0);
    const at = hit?.hit ? hit.distance : Vector3.Distance(ray.origin, card.mesh.getAbsolutePosition());
    local.z = 0;
    local.multiplyInPlace(card.mesh.scaling);
    drag = { source, mc, distance: at, local, pos: null, f: null };
    pulse(mc, 0.3, 30);
  };
  const dragWith = (component, source, mc, mayTake) => component?.onButtonStateChangedObservable.add((c) => {
    if (!c.changes.pressed) return;
    if (!c.pressed) {
      if (drag?.source === source && drag.component === component) endDrag();
      return;
    }
    if (drag || !card.visible || !mayTake()) return;
    startDrag(source, mc);
    drag.component = component;
  });
  rig.xr.input.onControllerAddedObservable.add((source) => {
    source.onMotionControllerInitObservable.add((mc) => {
      dragWith(mc.getComponent('xr-standard-squeeze'), source, mc, () => aimedAt(source));
      dragWith(mc.getMainComponent(), source, mc, () => performance.now() - (onHandle.get(source) ?? -1e9) < HANDLE_GRACE);
    });
  });
  const facing = new Quaternion(), offset = new Vector3();
  scene.onBeforeRenderObservable.add(() => {
    if (card.visible) for (const source of rig.xr.input.controllers) if (card.isHandle(meshAt(source))) onHandle.set(source, performance.now());
    if (drag && (!card.visible || !rig.inXr())) drag = null;
    if (drag) {
      drag.source.getWorldPointerRayToRef(ray);
      const at = ray.origin.add(ray.direction.scale(drag.distance));
      const f = at.subtract(head());
      f.y = 0;
      if (f.lengthSquared() < 1e-6) f.copyFrom(rig.headForward());
      f.normalize();
      // The card's middle, such that the point taken is where the ray now ends.
      Quaternion.RotationYawPitchRollToRef(Math.atan2(f.x, f.z), 0, 0, facing);
      drag.local.applyRotationQuaternionToRef(facing, offset);
      const want = at.subtract(offset);
      if (!drag.pos) {
        drag.pos = card.mesh.getAbsolutePosition().clone();
        drag.f = want.subtract(head());
        drag.f.y = 0;
        drag.f.normalize();
      }
      // Eased towards where the ray says, so the hand's tremor doesn't shake it.
      const k = 1 - Math.exp(-DRAG_FOLLOW * Math.min(0.1, scene.getEngine().getDeltaTime() / 1000));
      Vector3.LerpToRef(drag.pos, want, k, drag.pos);
      Vector3.LerpToRef(drag.f, f, k, drag.f);
      drag.f.normalize();
      card.moveTo(drag.pos, drag.f);
    }
    card.lightHandle(!!drag || (rig.inXr() && card.visible && rig.xr.input.controllers.some(aimedAt)));
  });

  rig.xr.input.onControllerRemovedObservable.add((source) => {
    if (drag?.source === source) drag = null;
    onHandle.delete(source);
    held = null;
    const i = labels.findIndex((l) => l.source === source);
    if (i < 0) return;
    labels[i].mesh.dispose(false, true);
    labels.splice(i, 1);
  });

  // Moved by a tour: the card comes too, if it's left behind.
  rig.onMoved?.(() => {
    card.unpin();
    setTimeout(() => { if (rig.inXr() && card.visible && !inView()) pages.again(); }, 400);
  });
  let leftFor = 0;
  scene.onBeforeRenderObservable.add(() => {
    if (held && performance.now() - held.since > HOLD_SECONDS * 1000) {
      held = null;
      rig.comfort?.guess().then(pages.inFront);
    }
    const showing = rig.inXr() && card.visible;
    for (const l of labels) l.mesh.setEnabled(rig.inXr() && !showing);
    // Walked off from it: done with it. (Put somewhere by hand, it stays there.)
    if (!follow || !showing || drag || card.pinned || offBy().distance < LEFT_DISTANCE) {
      leftFor = 0;
      return;
    }
    leftFor += scene.getEngine().getDeltaTime() / 1000;
    if (leftFor > LEFT_SECONDS) {
      leftFor = 0;
      close();
    }
  });

  // `?xrdebug`: for checks from a browser's console.
  if (new URLSearchParams(location.search).has('xrdebug')) window.vrtorMenu = { rig, card, open };
  return {
    inView,
    /** Opens the card on the list of every place. */
    showPlaces: pages.places,
  };
}

/** The card's own pages, the same in every place: all the places, and sitting or lying down. */
function addPages(rig, card, { open, close }) {
  const setContent = card.setContent.bind(card), hide = card.hide.bind(card);
  let own = null;      // what the place last put on the card
  let page = null;     // () => the page shown instead, or null for the place's own
  const button = (label, onClick, primary = false) => ({ label, onClick, primary });
  const draw = () => {
    if (!own) return;
    // Every card has a × to put it away, unless the place says not (onClose: null).
    if (!page) return setContent({ onClose: close, ...own, tools: [...(own.tools ?? []), button('All places', places), button('Sit or lie down', comfort)] });
    setContent({ ...page(), tools: [], onClose: own.onClose ?? close });
  };
  const show = (p) => {
    page = p;
    if (!card.visible) open();
    draw();
  };
  const back = () => show(null);
  /** The card in front of the visitor, who may have just been turned. */
  const inFront = () => {
    card.unpin();
    again();
  };
  /** The place's card opened again, still on the page it was showing (a place may hide its card to open it). */
  const again = () => {
    const was = page;
    open();
    page = was;
    draw();
  };

  card.setContent = (content) => {
    // Something else to say (a part was picked up, the tour moved on): that, not the page it was on.
    if (page && own && content.title !== own.title) page = null;
    own = content;
    draw();
  };
  card.hide = () => {
    page = null;
    hide();
  };

  function places(at = null) {
    show(() => placesCard(rig, at, places, back));
  }

  let waiting = 0;     // counting down to the view being set for lying down
  function lieDown() {
    clearInterval(waiting);
    let left = LIE_SECONDS;
    const tick = () => {
      if (!rig.inXr() || left <= 0) {
        clearInterval(waiting);
        if (rig.inXr()) rig.comfort.set('lying').then(inFront);
        return;
      }
      rig.comfort.say(`Lie back and look ahead: ${left}`);
      left -= 1;
    };
    tick();
    waiting = setInterval(tick, 1000);
  }
  function comfort() {
    const c = rig.comfort;
    if (!c) return;
    const now = {
      standing: 'Your eyes are at your own height.',
      sitting: 'Your eyes are raised to standing height, so you can see over walls and tables.',
      lying: 'The place is tipped to face you. If it isn’t straight, press Lying down again.',
    };
    const hand = {
      left: ' Left hand only: its stick turns you, and pushed forward shows where to go.',
      right: ' Right hand only: its stick turns you, and pushed forward shows where to go.',
    };
    const pose = (id, label) => button(label, () => {
      clearInterval(waiting);
      if (id === 'lying') return lieDown();
      c.set(id).then(inFront);
    }, c.mode === id);
    const side = (id, label) => button(label, () => { c.setHand(id); draw(); }, c.hand === id);
    show(() => ({
      kicker: 'How you are',
      title: 'Sit, lie down or stand',
      body: now[c.mode] + (hand[c.hand] ?? ''),
      fact: 'Hold the menu button for two seconds, any time, to set the view to how you are now.',
      // Two to a row: how you are down the left, your hands down the right.
      choices: [pose('standing', 'Standing'), side(null, 'Two hands'), pose('sitting', 'Sitting'), side('left', 'Left hand only'), pose('lying', 'Lying down'), side('right', 'Right hand only')],
      actions: [button('Back', back)],
    }));
  }

  return { places: () => places(), inFront, again };
}

/** A small dark pill with white text that always faces you. */
function makeLabel(scene, text) {
  const W = 512, H = 128;
  const plane = MeshBuilder.CreatePlane('menu-label', { width: 0.1, height: 0.025 }, scene);
  plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
  plane.isPickable = false;
  plane.renderingGroupId = 2;
  const tex = new DynamicTexture('menu-label', { width: W, height: H }, scene, true);
  tex.hasAlpha = true;
  const c = tex.getContext();
  c.fillStyle = 'rgba(12,13,18,0.88)';
  c.beginPath();
  c.roundRect(4, 4, W - 8, H - 8, (H - 8) / 2);
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = '#ffb020';
  c.stroke();
  c.font = '600 64px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff';
  c.fillText(text, W / 2, H / 2 + 3, W - 40);
  tex.update();
  const mat = new StandardMaterial('menu-label', scene);
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = Color3.White();
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.fogEnabled = false;
  plane.material = mat;
  plane.setEnabled(false);
  return plane;
}

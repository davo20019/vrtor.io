// The hands in the headset. A controller: touch a part (the dot at its tip) or point at it, and squeeze the grip to
// take it; the trigger takes the whole of what it belongs to instead. A bare hand: pinch what you touch; or point,
// pinch and hold. With a part in one hand, the other takes a piece out of it by touching the piece, and, taking hold of
// nothing, grows or shrinks it: pull the hands apart, or bring them together.
import { Color3, Matrix, MeshBuilder, Quaternion, StandardMaterial, Vector3, WebXRFeatureName } from '@babylonjs/core';

/** How near the dot has to be to a part to be touching it (m). */
const REACH = 0.025;
/** A pinch on something pointed at takes it once it's been held this long (ms); sooner let go, it only chooses it. */
const HOLD_MS = 350;
/** The sizes a part can be pulled to, in times its real one. */
const SMALLEST = 0.3, LARGEST = 40;
/** The largest it may get (m). */
const ROOM = 1.8;
/** How often each hand's touch is worked out (frames). */
const EVERY = 5;

/**
 * `handles`: other things a hand can take and move, [{ mesh, move(by: Vector3) }].
 * `on`: what the subject does about it. { hover(key, id, at, touching), took(id), climbed(id), letGo(id, where), resized(id) }
 */
export function createHands(scene, rig, { body, card, eye, inXr, on, handles = [] }) {
  const holds = new Map();       // source uniqueId -> { hold, id, mc, source }
  const stretch = new Map();     // source uniqueId -> { of: the other hand's hold entry, d0, s0, source }
  const touched = new Map();     // source uniqueId -> the part it's touching, or null
  const moving = new Map();      // source uniqueId -> { handle, last }
  const waiting = new Map();     // source uniqueId -> a pinch's timer
  const dots = new Map();
  const buzz = (mc, v, ms) => { try { mc?.pulse(v, ms); } catch {} };
  const isHand = (source) => !!source.inputSource?.hand;
  const pointed = (source) => rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId) ?? null;
  const pointedPart = (source) => {
    const m = pointed(source);
    return m ? body.nodeOfMesh(m) ?? null : null;
  };

  /** The point a hand touches with: between finger and thumb, or just ahead of the controller. */
  function tipOf(source) {
    if (source.tip) return source.tip;      // a pretend hand (tests)
    if (isHand(source)) {
      const hand = rig.xr.baseExperience.featuresManager.getEnabledFeature(WebXRFeatureName.HAND_TRACKING)?.getHandByControllerId(source.uniqueId);
      const a = hand?.getJointMesh('thumb-tip'), b = hand?.getJointMesh('index-finger-tip');
      if (a && b) return a.position.add(b.position).scale(0.5);
    }
    const n = source.pointer;
    n.computeWorldMatrix(true);
    return n.getAbsolutePosition().add(n.getDirection(Vector3.Forward()).scale(0.015));
  }
  function matrixOf(source) {
    if (source.matrix) return source.matrix;
    const n = source.grip ?? source.pointer;
    n.computeWorldMatrix(true);
    return Matrix.Compose(Vector3.One(), n.absoluteRotationQuaternion.clone(), isHand(source) ? tipOf(source) : n.getAbsolutePosition().clone());
  }
  const touching = (source) => body.touch(tipOf(source), REACH, eye());

  function take(source, mc, id) {
    holds.set(source.uniqueId, { hold: body.take(id, matrixOf(source)), id, mc, source });
    on.hover(source.uniqueId, null);
    buzz(mc, 0.3, 25);
    on.took(id);
  }
  /** The part another hand is holding (its entry), if any. */
  const otherHold = (source) => [...holds.values()].find((h) => h.source !== source) ?? null;

  function grab(source, mc, { far = true } = {}) {
    if (holds.has(source.uniqueId) || stretch.has(source.uniqueId) || moving.has(source.uniqueId)) return false;
    // With the ray on the card a grip moves the card (xr-shell menu.js), not a part.
    if (card.isCard(pointed(source))) return false;
    const tip = tipOf(source), aim = pointed(source);
    const handle = handles.find((x) => x.mesh.isEnabled() && (x.mesh === aim || Vector3.Distance(x.mesh.getAbsolutePosition(), tip) < 0.07));
    if (handle) {
      moving.set(source.uniqueId, { handle, last: tip.clone(), source });
      buzz(mc, 0.3, 25);
      return true;
    }
    const id = touching(source);
    const other = otherHold(source);
    if (other) {
      // A piece of what the other hand has, or any other part, if it's touched; otherwise both hands have hold of the one.
      const alone = id !== null && (id === other.id || within(other.id, id));
      if (id !== null && !alone) return take(source, mc, id), true;
      const { lo, hi } = body.boxOf(other.id);
      stretch.set(source.uniqueId, { of: other, real: body.scaleOf(other.id), size: Math.max(0.002, Vector3.Distance(lo, hi)), d0: Math.max(0.04, Vector3.Distance(tipOf(source), tipOf(other.source))), s0: other.hold.scale, source });
      buzz(mc, 0.2, 20);
      return true;
    }
    const what = id ?? (far ? pointedPart(source) : null);
    if (what === null) return false;
    take(source, mc, what);
    return true;
  }
  const within = (id, group) => {
    for (let i = id; i !== null; i = body.parentOf(i)) if (i === group) return true;
    return false;
  };
  /** The hand takes the whole of what it's holding belongs to. */
  function climb(source) {
    const h = holds.get(source.uniqueId);
    if (!h) return;
    const up = body.parentOf(h.id);
    if (up === null || up === 0) return buzz(h.mc, 0.6, 80);
    body.drop(h.hold);
    h.id = up;
    h.hold = body.take(up, matrixOf(source));
    for (const [key, s] of stretch) if (s.of === h) stretch.delete(key);
    buzz(h.mc, 0.5, 40);
    on.climbed(up);
  }
  function letGo(source) {
    clearTimeout(waiting.get(source.uniqueId));
    waiting.delete(source.uniqueId);
    if (moving.delete(source.uniqueId)) return;
    if (stretch.has(source.uniqueId)) {
      const s = stretch.get(source.uniqueId);
      stretch.delete(source.uniqueId);
      on.resized(s.of.id);
      return;
    }
    const h = holds.get(source.uniqueId);
    if (!h) return;
    holds.delete(source.uniqueId);
    for (const [key, s] of stretch) if (s.of === h) stretch.delete(key);
    const where = body.drop(h.hold);
    if (where === 'home') buzz(h.mc, 0.4, 30);
    on.letGo(h.id, where);
  }
  /** A bare hand's pinch: what it touches at once; what it points at, if it's held. */
  function pinch(source, mc) {
    if (card.isCard(pointed(source))) return;
    if (grab(source, mc, { far: false })) return;
    const id = pointedPart(source);
    if (id === null) return;
    waiting.set(source.uniqueId, setTimeout(() => {
      waiting.delete(source.uniqueId);
      if (inXr() && !holds.has(source.uniqueId)) take(source, mc, id);
    }, HOLD_MS));
  }

  rig.xr.input.onControllerAddedObservable.add((source) => {
    source.onMotionControllerInitObservable.add((mc) => {
      const squeeze = mc.getComponent('xr-standard-squeeze');
      squeeze?.onButtonStateChangedObservable.add((c) => {
        if (!c.changes.pressed) return;
        if (c.pressed) grab(source, mc);
        else letGo(source);
      });
      mc.getComponent('xr-standard-trigger')?.onButtonStateChangedObservable.add((c) => {
        if (!c.changes.pressed) return;
        if (!squeeze || isHand(source)) {
          if (c.pressed) pinch(source, mc);
          else letGo(source);
        } else if (c.pressed && holds.has(source.uniqueId)) climb(source);
      });
    });
  });
  rig.xr.input.onControllerRemovedObservable.add((source) => {
    letGo(source);
    dots.get(source.uniqueId)?.dispose();
    dots.delete(source.uniqueId);
    touched.delete(source.uniqueId);
    on.hover(source.uniqueId, null);
  });

  // ---- each frame: what's held follows its hand, what's stretched grows
  scene.onBeforeRenderObservable.add(() => {
    for (const s of stretch.values()) {
      const h = s.of, d = Vector3.Distance(tipOf(s.source), tipOf(h.source));
      // Kept to what can be looked at: neither many times its real size nor larger than a person.
      const most = Math.max(s.s0, Math.min(LARGEST / s.real, ROOM / s.size) * s.s0), least = Math.min(s.s0, (SMALLEST / s.real) * s.s0);
      h.hold.scale = Math.max(least, Math.min(most, (s.s0 * d) / s.d0));
    }
    for (const h of holds.values()) body.follow(h.hold, matrixOf(h.source));
    for (const s of moving.values()) {
      const at = tipOf(s.source);
      s.handle.move(at.subtract(s.last));
      s.last.copyFrom(at);
    }
  });

  // ---- the dot each hand touches with, and what it's touching
  const matOf = (color, alpha) => {
    const m = new StandardMaterial('hand-dot', scene);
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString(color);
    m.alpha = alpha;
    return m;
  };
  const idle = matOf('#fff2dc', 0.5), hot = matOf('#ffb020', 1);
  function dotOf(source) {
    let dot = dots.get(source.uniqueId);
    if (!dot) {
      dot = MeshBuilder.CreateSphere('hand-dot', { diameter: 0.007, segments: 8 }, scene);
      dot.isPickable = false;
      dot.renderingGroupId = 1;
      dots.set(source.uniqueId, dot);
    }
    return dot;
  }
  let frame = 0;
  function step() {
    if (!inXr()) {
      for (const d of dots.values()) d.setEnabled(false);
      return;
    }
    frame++;
    rig.xr.input.controllers.forEach((source, i) => {
      const dot = dotOf(source);
      const busy = holds.has(source.uniqueId);
      dot.setEnabled(!busy);
      if (busy) return;
      const at = tipOf(source);
      dot.position.copyFrom(at);
      dot.material = touched.get(source.uniqueId) != null ? hot : idle;
      if ((frame + i * 2) % EVERY) return;
      const onCard = card.isCard(pointed(source));
      const id = onCard ? null : touching(source);
      const before = touched.get(source.uniqueId) ?? null;
      touched.set(source.uniqueId, id);
      if (id !== null && id !== before) buzz(source.motionController, 0.08, 10);
      // Pointed at from further off, a part only gives its name: lighting it up each time would be dear, and distracting.
      const far = id === null && !onCard ? pointedPart(source) : null;
      const hit = far === null ? null : aimOf(source);
      on.hover(source.uniqueId, id ?? far, id !== null ? at.clone() : hit, id !== null);
    });
  }
  /** Where a hand's ray meets what it points at. */
  function aimOf(source) {
    return rig.xr.pointerSelection?._controllers?.[source.uniqueId]?.pick?.pickedPoint?.clone() ?? pointed(source)?.getBoundingInfo().boundingBox.centerWorld.clone() ?? null;
  }
  scene.onBeforeRenderObservable.add(step);

  return {
    /** Whether a trigger press from this controller is the hands' own (holding, or pinching what it touches). */
    busy: (source) => holds.has(source.uniqueId) || stretch.has(source.uniqueId) || moving.has(source.uniqueId) || (isHand(source) && touching(source) !== null),
    /** The node each hand holds. */
    get held() {
      return [...holds.values()].map((h) => h.id);
    },
    /** The whole of what's in hand, for the card's button; false if nothing like it is held. */
    climbHeld(id) {
      const h = [...holds.values()].find((x) => x.id === id);
      if (h) climb(h.source);
      return !!h;
    },
    /** Lets go of everything (leaving the headset). */
    drop() {
      for (const h of [...holds.values()]) letGo(h.source);
      stretch.clear();
      moving.clear();
    },
    test: { grab, letGo, climb, pinch, step },
  };
}

import { Vector3 } from '@babylonjs/core';

// One shared interaction for grip controllers and the accessible point-and-place fallback.
export function createObjectInteraction({ models, target, enabled, onAnswer, onSelect = () => {} }) {
  let held = null;
  const homes = models.map((m) => m.position.clone());
  function reset() {
    if (held) { held.model.setParent(null); held.model.scaling.setAll(1); }
    held = null;
    models.forEach((m, i) => { m.position.copyFrom(homes[i]); m.rotationQuaternion = null; m.rotation.setAll(0); });
    onSelect(null);
  }
  function take(side, anchor = null) {
    if (!enabled() || !models[side] || held) return false;
    const model = models[side];
    held = { side, model, anchor };
    if (anchor) {
      model.parent = anchor;
      // Half its size in the hand, so that it doesn't hide the ring.
      model.scaling.setAll(0.55); model.position.set(0, -0.15, 0.05);
      model.rotationQuaternion = null; model.rotation.setAll(0);
    }
    onSelect(side); return true;
  }
  function release(anchor, force = false) {
    if (!held || held.anchor !== anchor) return false;
    const { model, side } = held;
    model.computeWorldMatrix(true);
    const center = Vector3.TransformCoordinates(new Vector3(0, 0.35, 0), model.getWorldMatrix());
    const accepted = enabled() && (force || Vector3.Distance(center, target) < 0.7);
    reset();
    if (accepted) onAnswer(side);
    return accepted;
  }
  return { take, release, reset, get held() { return held; } };
}

export function attachGripInteraction(rig, interaction, models) {
  function add(source) {
    function bind(mc) {
      const squeeze = mc.getComponentOfType('squeeze');
      if (!squeeze) return; // Trigger-only input uses point-and-place.
      squeeze.onButtonStateChangedObservable.add((c) => {
        if (!c.changes.pressed || !rig.inXr()) return;
        const anchor = source.grip ?? source.pointer;
        if (!c.pressed) { interaction.release(anchor); return; }
        const hit = rig.xr.pointerSelection?.getMeshUnderPointer(source.uniqueId);
        let side = hit?.metadata?.side;
        if (side !== 0 && side !== 1) {
          const at = anchor.getAbsolutePosition();
          side = models.findIndex((m) => Vector3.Distance(at, m.getAbsolutePosition().add(new Vector3(0, 0.35, 0))) < 0.6);
        }
        if (side === 0 || side === 1) interaction.take(side, anchor);
      });
    }
    if (source.motionController) bind(source.motionController);
    else source.onMotionControllerInitObservable.add(bind);
  }
  rig.xr.input.controllers.forEach(add);
  rig.xr.input.onControllerAddedObservable.add(add);
  rig.xr.input.onControllerRemovedObservable.add((source) => {
    if (interaction.held?.anchor === (source.grip ?? source.pointer)) interaction.reset();
  });
  rig.onChange(() => interaction.reset());
}

// Where you stand for each step, what you face, and the board of buttons (its place and its turn, for VR).
export const STATIONS = {
  listen: { position: [0, 0, -1.65], lookAt: [0, 1.5, 1], console: [0, 2.22, 0.75], turn: 0 },
  mouth: { position: [2.75, 0, 0.75], lookAt: [2.75, 1.45, 3], console: [1.35, 1.5, 2.0], turn: -0.84 },
  speak: { position: [-2.85, 0, 0.7], lookAt: [-2.2, 1.6, 5], console: [-4.0, 1.5, 2.0], turn: -0.74 },
};
// The steps done standing somewhere, with a board of buttons in VR in place of the big card.
export const STATION_VIEWS = ['preview', 'listen', 'feedback', 'mouth', 'speak', 'guide'];
export function stationFor(view) {
  return view === 'mouth' || view === 'guide' ? 'mouth' : view === 'speak' ? 'speak' : 'listen';
}

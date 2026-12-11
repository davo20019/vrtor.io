// Cutting the body open: a plane that takes away everything of it in front, or to one side, or above. What's cut
// shows solid, its inside in the tissue's own colour. Only the body where it stands is cut: a part that's lit, in the
// hand or out of its place stays whole.
import { Color3, MaterialPluginBase, Mesh, MeshBuilder, Plane, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core';

/** The state every tissue's material reads: whether the body's cut, and by what (the plane's normal and distance). */
const cut = { on: false, v: [0, 0, 0, 0] };

class CutPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, 'BodyCut', 230, { BODY_CUT: false }, true, false);
    // So that hardBindForSubMesh is called (it has to be said before the plugin is switched on).
    this.registerForExtraEvents = true;
    this._enable(true);
  }
  getClassName() {
    return 'BodyCut';
  }
  prepareDefines(defines, scene, mesh) {
    defines.BODY_CUT = cut.on && !!mesh?.metadata?.batch;
  }
  getUniforms() {
    return { ubo: [{ name: 'bodyCut', size: 4, type: 'vec4' }], fragment: '#ifdef BODY_CUT\nuniform vec4 bodyCut;\n#endif' };
  }
  // (Called for every draw, frozen material or not: the plane moves.)
  hardBindForSubMesh(uniformBuffer) {
    uniformBuffer.updateFloat4('bodyCut', ...cut.v);
  }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      // The inside of what's been cut through: one flat colour, as if it were solid; and no light worked out for it,
      // which took a third of the headset's time.
      CUSTOM_FRAGMENT_MAIN_BEGIN: `#ifdef BODY_CUT
if (dot(bodyCut, vec4(vPositionW, 1.0)) > 0.0) discard;
if (!gl_FrontFacing) {
  vec3 inside = vAlbedoColor.rgb;
#ifdef VERTEXCOLOR
  inside *= vColor.rgb;
#endif
  glFragColor = vec4(pow(inside, vec3(0.5)), 1.0);
  return;
}
#endif`,
    };
  }
}
/** On each tissue's material, when it's made. */
export const addCut = (material) => new CutPlugin(material);

/** The cuts there are: the way each faces (its normal, towards what's taken away), and how far it may go (m, from the body's axis or the floor). */
export const CUTS = {
  front: { label: 'From the front', normal: new Vector3(0, 0, 1), from: 0.15, to: -0.13, start: 0.02 },
  side: { label: 'From the side', normal: new Vector3(1, 0, 0), from: 0.35, to: -0.35, start: 0.0 },
  top: { label: 'From above', normal: new Vector3(0, 1, 0), from: 1.8, to: 0.08, start: 1.36 },
};

/** `setCut(plane | null)` tells the body what can be picked. `size`: the middle of the body's height, for where the pane stands. */
export function createSlice(scene, { setCut, middle = 0.95 }) {
  let kind = null, at = 0;
  // The pane: a thin gold frame where the cut is, with a knob to take it by.
  const pane = new Mesh('cut-pane', scene);
  pane.rotationQuaternion = Quaternion.Identity();
  const gold = new StandardMaterial('cut-pane', scene);
  gold.disableLighting = true;
  gold.emissiveColor = Color3.FromHexString('#ffb020');
  const bars = [];
  for (let i = 0; i < 4; i++) {
    const b = MeshBuilder.CreateBox('cut-bar', { size: 1 }, scene);
    b.parent = pane;
    b.material = gold;
    b.isPickable = false;
    bars.push(b);
  }
  const knob = MeshBuilder.CreateSphere('cut-knob', { diameter: 0.06, segments: 16 }, scene);
  knob.parent = pane;
  knob.material = gold;
  pane.setEnabled(false);

  const materials = () => scene.materials.filter((m) => m.pluginManager?.getPlugin('BodyCut'));
  /** Every tissue's material is made anew for being cut, or not; while it's cut they aren't frozen, as the plane moves. */
  function refresh(on) {
    cut.on = on;
    for (const m of materials()) {
      m.unfreeze();
      // The insides show: but the skin, which is one shell round everything, would only hide them.
      if (m.metadata?.culled === undefined) m.metadata = { ...m.metadata, culled: m.backFaceCulling };
      m.backFaceCulling = on ? (m.alpha < 1 ? m.metadata.culled : false) : m.metadata.culled;
      m.pluginManager.getPlugin('BodyCut').markAllDefinesAsDirty();
      if (!on) m.freeze();
    }
  }
  function place() {
    const c = CUTS[kind], n = c.normal;
    const p = n.scale(at);
    cut.v = [n.x, n.y, n.z, -at];
    setCut(Plane.FromPositionAndNormal(p, n));
    // Standing on its plane, about the body.
    const [w, h] = kind === 'top' ? [1.0, 0.6] : kind === 'side' ? [0.6, 1.85] : [1.0, 1.85];
    pane.position.copyFrom(p);
    if (kind !== 'top') pane.position.y = middle + 0.08;
    if (kind === 'top') Quaternion.RotationAxisToRef(Vector3.Right(), Math.PI / 2, pane.rotationQuaternion);
    else if (kind === 'side') Quaternion.RotationAxisToRef(Vector3.Up(), Math.PI / 2, pane.rotationQuaternion);
    else pane.rotationQuaternion.copyFromFloats(0, 0, 0, 1);
    const t = 0.006;
    bars[0].scaling.set(w, t, t); bars[0].position.set(0, h / 2, 0);
    bars[1].scaling.set(w, t, t); bars[1].position.set(0, -h / 2, 0);
    bars[2].scaling.set(t, h, t); bars[2].position.set(w / 2, 0, 0);
    bars[3].scaling.set(t, h, t); bars[3].position.set(-w / 2, 0, 0);
    knob.position.set(w / 2, 0, 0);
    pane.computeWorldMatrix(true);
  }

  return {
    knob,
    get kind() {
      return kind;
    },
    /** 'front', 'side' or 'top', or null to make the body whole. */
    set(next) {
      const was = kind;
      kind = next;
      pane.setEnabled(!!kind);
      if (!kind) {
        setCut(null);
        if (was) refresh(false);
        return;
      }
      if (next !== was) at = CUTS[kind].start;
      place();
      if (!was) refresh(true);
    },
    /** How far the cut has gone, 0 to 1. */
    get depth() {
      const c = CUTS[kind];
      return kind ? (at - c.from) / (c.to - c.from) : 0;
    },
    set depth(t) {
      if (!kind) return;
      const c = CUTS[kind];
      at = c.from + (c.to - c.from) * Math.max(0, Math.min(1, t));
      place();
    },
    /** Moves the cut by a world vector's worth along the way it faces (a hand's movement). */
    move(v) {
      if (!kind) return;
      const c = CUTS[kind];
      at = Math.max(Math.min(c.from, c.to), Math.min(Math.max(c.from, c.to), at + Vector3.Dot(v, c.normal)));
      place();
    },
    /** After something else has frozen the materials again. */
    refresh() {
      if (kind) refresh(true);
    },
  };
}

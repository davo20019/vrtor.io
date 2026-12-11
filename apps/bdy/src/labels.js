// Names in the air beside what they name: the part a hand touches or holds, and the pieces of one that's opened up.
// Each faces the eye and keeps the same size to it however far off it is, with a thin line to its part.
import { Color3, DynamicTexture, Matrix, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core';

const W = 768, H = 168;
/** A label's height as the eye sees it (rad): a line of text a little over a degree tall. */
const ANGLE = 0.052;
const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/** `eye()`: where the viewer's eyes are. Returns { set, remove, clear }. */
export function createLabels(scene, eye) {
  const shown = new Map();       // key -> label
  const spare = [];

  function make() {
    const plane = MeshBuilder.CreatePlane('label', { width: W / H, height: 1 }, scene);
    plane.isPickable = false;
    // Over the world and under the cards.
    plane.renderingGroupId = 1;
    plane.rotationQuaternion = Quaternion.Identity();
    const tex = new DynamicTexture('label', { width: W, height: H }, scene, true);
    tex.hasAlpha = true;
    tex.anisotropicFilteringLevel = 8;
    const mat = new StandardMaterial('label', scene);
    mat.diffuseTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    plane.material = mat;
    const line = MeshBuilder.CreateLines('label-line', { points: [Vector3.Zero(), Vector3.Up()], updatable: true }, scene);
    line.color = Color3.FromHexString('#ffb020');
    line.alpha = 0.7;
    line.isPickable = false;
    line.renderingGroupId = 1;
    line.alwaysSelectAsActiveMesh = true;
    return { plane, tex, line, text: null, sub: null, wide: 1 };
  }

  function draw(l, text, sub) {
    if (l.text === text && l.sub === sub) return;
    l.text = text;
    l.sub = sub;
    const c = l.tex.getContext();
    c.clearRect(0, 0, W, H);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const room = W - 72;
    let size = sub ? 62 : 72;
    c.font = `600 ${size}px ${FONT}`;
    size = Math.max(40, Math.min(size, (size * room) / c.measureText(text).width));
    c.font = `600 ${size}px ${FONT}`;
    let wide = c.measureText(text).width;
    if (sub) {
      c.font = `400 40px ${FONT}`;
      wide = Math.max(wide, c.measureText(sub).width);
    }
    wide = Math.min(W - 8, Math.max(150, wide + 72));
    const tall = sub ? H - 8 : 116;
    c.fillStyle = 'rgba(12,13,18,0.86)';
    c.beginPath();
    c.roundRect((W - wide) / 2, (H - tall) / 2, wide, tall, sub ? 48 : tall / 2);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(255,176,32,0.75)';
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `600 ${size}px ${FONT}`;
    c.fillText(text, W / 2, sub ? H / 2 - 28 : H / 2 + 4, room);
    if (sub) {
      c.fillStyle = '#ffd27a';
      c.font = `400 40px ${FONT}`;
      c.fillText(sub, W / 2, H / 2 + 42, room);
    }
    l.tex.update();
    l.wide = wide / H;
    l.tall = tall / H;
  }

  const place = new Vector3(), away = new Vector3(), side = new Vector3(), up = new Vector3(), m = new Matrix();
  scene.onBeforeRenderObservable.add(() => {
    if (!shown.size) return;
    const e = eye();
    for (const l of shown.values()) {
      const at = l.at();
      l.plane.setEnabled(!!at);
      if (!at) {
        l.line.setEnabled(false);
        continue;
      }
      place.copyFrom(at);
      place.subtractToRef(e, away);
      const d = Math.max(0.12, away.length());
      const h = ANGLE * d * l.small;
      place.y += l.lift() + h * 0.75;
      place.subtractToRef(e, away);
      away.normalize();
      Vector3.CrossToRef(Vector3.UpReadOnly, away, side);
      if (side.lengthSquared() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      Vector3.CrossToRef(away, side, up);
      Quaternion.RotationQuaternionFromAxisToRef(side, up, away, l.plane.rotationQuaternion);
      l.plane.position.copyFrom(place);
      l.plane.scaling.set(h, h, h);
      const line = l.lined && Vector3.Distance(place, at) > h;
      l.line.setEnabled(line);
      if (line) {
        away.copyFrom(up).scaleInPlace(-h * l.tall * 0.5).addInPlace(place);
        l.line = MeshBuilder.CreateLines('label-line', { points: [away, at], instance: l.line });
      }
    }
  });

  function remove(key) {
    const l = shown.get(key);
    if (!l) return;
    shown.delete(key);
    l.plane.setEnabled(false);
    l.line.setEnabled(false);
    spare.push(l);
  }
  return {
    /**
     * Shows (or changes) the label `key`: `text`, a smaller line under it `sub` (or null), over the point `at()` (world;
     * null hides it) by `lift()` metres. `line`: a line down to the point. `small`: its size, 1 the usual.
     */
    set(key, { text, sub = null, at, lift = () => 0.03, line = true, small = 1 }) {
      let l = shown.get(key);
      if (!l) shown.set(key, (l = spare.pop() ?? make()));
      draw(l, text, sub);
      Object.assign(l, { at, lift, lined: line, small });
    },
    /** The label `key` over node `id` of the body, wherever it's taken. Other words as for set(). */
    tag(key, body, id, spec) {
      const { lo, hi } = body.boxOf(id);
      if (!Number.isFinite(lo.x)) return remove(key);
      const o = body.objOf(id);
      o.computeWorldMatrix(true);
      const centre = Vector3.TransformCoordinates(lo.add(hi).scale(0.5), Matrix.Invert(o.getWorldMatrix()));
      const half = (hi.y - lo.y) / 2 / body.scaleOf(id), p = new Vector3();
      this.set(key, { at: () => Vector3.TransformCoordinatesToRef(centre, o.getWorldMatrix(), p), lift: () => half * body.scaleOf(id), line: false, ...spec });
    },
    remove,
    /** Every label whose key starts with `prefix`. */
    clear(prefix = '') {
      for (const key of [...shown.keys()]) if (key.startsWith(prefix)) remove(key);
    },
    get keys() {
      return [...shown.keys()];
    },
  };
}

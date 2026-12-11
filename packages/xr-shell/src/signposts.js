// Names over the places you can go, out where they are: point at one and pull the trigger to go there. They show while
// the card is open, as part of the menu, over whatever is in front of them, and leave the place as it is when it's closed.
import { Color3, Constants, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js';
import { faceViewer } from './billboard.js';
import { addCardParts } from './card.js';

const ACCENT = '#ffb020';
/** A name's height as the eye sees it (rad). */
const ANGLE = 0.04;
/** Not shown to someone standing this near its place (m). */
const HERE = 4;
const H = 128, FONT = '600 64px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/**
 * `list()` -> [{ id, name, at: Vector3 (the floor there), go() }], asked again whenever they're shown; `shown()` -> whether
 * to show them; `far`: not shown further off than this (m).
 */
export function createSignposts(scene, rig, { list, shown, far = 600 }) {
  const signs = new Map();        // id -> { mesh, at, go }
  const draw = (tex, w, name, hot) => {
    const g = tex.getContext();
    g.clearRect(0, 0, w, H);
    g.fillStyle = hot ? ACCENT : 'rgba(12,13,18,0.88)';
    g.beginPath();
    g.roundRect(4, 8, w - 8, H - 16, (H - 16) / 2);
    g.fill();
    if (!hot) {
      g.lineWidth = 4;
      g.strokeStyle = ACCENT;
      g.stroke();
    }
    g.font = FONT;
    g.fillStyle = hot ? '#14100a' : '#ffffff';
    g.textBaseline = 'middle';
    g.fillText(name, 52, H / 2 + 4);
    tex.update();
  };
  function make({ id, name }) {
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = FONT;
    const w = Math.ceil(pen.measureText(name).width + 104);
    const tex = new DynamicTexture(`signpost-${id}`, { width: w, height: H }, scene, true);
    tex.hasAlpha = true;
    tex.anisotropicFilteringLevel = 8;
    draw(tex, w, name, false);
    const mesh = MeshBuilder.CreatePlane(`signpost-${id}`, { width: w / H, height: 1 }, scene);
    faceViewer(mesh);
    const mat = new StandardMaterial(`signpost-${id}`, scene);
    mat.disableLighting = true;
    mat.diffuseTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.emissiveColor = Color3.White();
    mat.backFaceCulling = false;
    mat.fogEnabled = false;
    mat.disableDepthWrite = true;
    mat.depthFunction = Constants.ALWAYS;
    mesh.material = mat;
    mesh.applyFog = false;
    mesh.renderingGroupId = 1;
    addCardParts(scene, mesh);
    mesh.setEnabled(false);
    const s = { mesh, at: new Vector3(), go: null, hot: false, light(on) {
      if (on === s.hot) return;
      s.hot = on;
      draw(tex, w, name, on);
    } };
    return s;
  }

  let was = false;
  scene.onBeforeRenderObservable.add(() => {
    const on = rig.inXr() && shown();
    if (on) {
      const now = new Set();
      for (const p of list()) {
        now.add(p.id);
        let s = signs.get(p.id);
        if (!s) signs.set(p.id, (s = make(p)));
        s.at.copyFrom(p.at);
        s.go = p.go;
      }
      const eye = rig.camera.globalPosition;
      const under = rig.xr.input.controllers.map((c) => rig.xr.pointerSelection?.getMeshUnderPointer(c.uniqueId));
      for (const [id, s] of signs) {
        const d = Math.hypot(s.at.x - eye.x, s.at.z - eye.z);
        const visible = now.has(id) && d > HERE && d < far;
        s.mesh.setEnabled(visible);
        if (!visible) continue;
        s.mesh.position.copyFrom(s.at);
        s.mesh.position.y += 2.1 + d * 0.03;
        s.mesh.scaling.setAll(ANGLE * Vector3.Distance(eye, s.mesh.position));
        s.light(under.includes(s.mesh));
      }
    } else if (was) {
      for (const s of signs.values()) s.mesh.setEnabled(false);
    }
    was = on;
  });
  scene.onPointerObservable.add((info) => {
    if (info.type !== PointerEventTypes.POINTERDOWN || !rig.inXr()) return;
    for (const s of signs.values()) if (s.mesh === info.pickInfo?.pickedMesh && s.mesh.isEnabled()) return s.go?.();
  });
}

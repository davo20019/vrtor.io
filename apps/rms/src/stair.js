// The forward first-class staircase. Its light is baked on the vertices (assets-src/rms/stair.py); a probe taken once
// in the middle of the hall gives the polish on the oak and the gilt.
import { Color4, ReflectionProbe, Vector3, VertexBuffer } from '@babylonjs/core';
import { decodeColors, evenLight, loadModel, material } from './load.js';

const OAK = { tex: 'oak', size: 1.3, bump: 'oak_n', level: 0.5, rough: 0.5 };
const MATS = {
  oak: OAK,
  carverail: { tex: 'carverail', bump: 'carverail_n', rough: 0.45 },
  carve: { tex: 'carve', bump: 'carve_n', rough: 0.45 },
  clock: { tex: 'clock', rough: 0.6 },
  tread: { color: '#cbbd98', rough: 0.75, tex: 'lino', size: 0.6 },
  brass: { color: '#c99c50', metal: 0.25, rough: 0.35 },
  lino: { tex: 'lino', size: 1.1, bump: 'lino_n', rough: 0.5, spec: 0.5 },
  linodark: { color: '#2c2723', rough: 0.4 },
  cream: { color: '#f3ecda', rough: 0.6 },
  iron: { color: '#2a241d', rough: 0.4 },
  gilt: { color: '#f0bb55', metal: 0.3, rough: 0.36, two: true },
  medal: { tex: 'medal', metal: 0.1, rough: 0.4 },
  dome: { color: '#000000', emit: '#fff3df', emitTex: 'dome', power: 1.12, rough: 1, spec: 0 },
  window: { tex: 'window', rough: 0.2, emit: '#ffffff', emitTex: 'window', power: 0.12 },
  window2: { tex: 'window2', rough: 0.2, emit: '#ffffff', emitTex: 'window2', power: 0.12 },
  beads: { tex: 'beads', size: [1, 0.02], color: '#8a7a5c', emit: '#ffdca8', emitTex: 'beads', power: 2.6, rough: 0.2 },
  flame: { color: '#000000', emit: '#ffe6c0', emitTex: 'flame', size: 1, power: 1.5, rough: 1, spec: 0 },
  bronze: { color: '#6e4a2c', metal: 0.3, rough: 0.34 },
  cloth: { tex: 'cloth', size: 0.45, bump: 'cloth_n', rough: 0.95 },
  pot: { color: '#d8dde6', rough: 0.25 },
  leaf: { color: '#3c6b2a', rough: 0.6, two: true },
};

export function createStair(scene) {
  const place = {
    id: 'stair', root: null, floors: [], loaded: null,
    load(onProgress) {
      place.loaded ??= (async () => {
        const { root, meshes, walk } = await loadModel(scene, 'stair', onProgress);
        const mats = {};
        for (const m of meshes) {
          const n = m.metadata.mat;
          m.material = mats[n] ??= material(scene, `stair-${n}`, MATS[n] ?? { color: '#ff00ff' });
          const c = decodeColors(m);
          if (n === 'dome' || n === 'flame' || n === 'beads') m.useVertexColors = false;
          else if (c) m.setVerticesData(VertexBuffer.ColorKind, c);
          m.isPickable = false;   // the headset tests its pointers on every triangle that can be picked, every frame
          m.freezeWorldMatrix();
        }
        place.root = root;
        place.floors = walk;
        place.mats = mats;
        place.meshes = meshes;
        root.setEnabled(false);
      })();
      return place.loaded;
    },
    /** Once: a picture of the hall from its middle, for the polish. */
    async shine() {
      if (place.probe) return;
      const frame = () => new Promise((r) => scene.onAfterRenderObservable.addOnce(() => setTimeout(r)));
      const probe = (place.probe = new ReflectionProbe('stair-probe', 128, scene, true, true, true));
      probe.position = new Vector3(0, 4.1, -6.4);
      probe.renderList.push(...place.meshes);
      const until = performance.now() + 6000;
      while (place.meshes.some((m) => !m.isReady(true)) && performance.now() < until) await frame();
      await frame();
      // Drawn here, and never again (a material that shows it would otherwise have it drawn as part of its own frame).
      probe.cubeTexture.render();
      probe.cubeTexture._shouldRender = () => false;
      evenLight(probe.cubeTexture, 1);
      // the polish shows the hall where it is, not at infinity
      probe.cubeTexture.boundingBoxSize = new Vector3(17.2, 9.6, 10.2);
      probe.cubeTexture.boundingBoxPosition = new Vector3(0, 2.0, -5.1);
      for (const m of Object.values(place.mats)) m.reflectionTexture = probe.cubeTexture;
    },
    enter() {
      place.root.setEnabled(true);
      scene.clearColor = Color4.FromHexString('#060504ff');
      scene.fogMode = 0;
      scene.imageProcessingConfiguration.exposure = 1.25;
      return place.shine();
    },
    leave() {
      place.root.setEnabled(false);
    },
    update() {},
  };
  return place;
}

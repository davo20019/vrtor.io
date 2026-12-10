// Michelangelo's David (vrtor.io/david): the scan at its real height under the Tribune's skylight. See packages/gallery.
import { LoadAssetContainerAsync, PBRMaterial, ShadowGenerator, Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, createPlatform, lamp, loadRoom, Marble } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const TOP = 2.05;                       // the pedestal's top (rooms.py)
const rad = (d) => (d * Math.PI) / 180;
// Where you look at a stop from: `from` degrees round from the front.
const side = (s) => new Vector3(Math.sin(rad(s.from)), 0, -Math.cos(rad(s.from)));
let deck;

createExhibit({
  code: 'david', base: import.meta.env.BASE_URL, hanging: 'Opening the Tribune…', clear: '#1c1a17ff', aspect: 1.1,
  about: ABOUT, tour: TOUR, sources: SOURCES, aboutFor: () => 'statue', wholeLabel: 'Whole statue', tourLabel: 'Tour',
  view: { target: new Vector3(0, 4.3, 0), radius: 8.6, beta: 1.78, drop: 0.1, min: 0.5, max: 11, pitch: [0.8, 2.15], pan: 400 },
  vr: { position: new Vector3(0, 0, -6), lookAt: new Vector3(0, 4.4, 0) },
  stopView: (s) => ({ target: new Vector3(...s.at), radius: s.radius, alpha: -Math.PI / 2 + rad(s.from), beta: s.low ? 1.78 : Math.PI / 2 - 0.02 }),
  stopVr(s) {
    const at = new Vector3(...s.at);
    const p = s.low ? new Vector3(0, 0, -6) : at.add(side(s).scale(Math.max(1.5, s.radius * 0.9)));
    if (!s.low) p.y = at.y - 1.55;
    deck.position.copyFrom(p);
    deck.setEnabled(!s.low);
    return { position: p, lookAt: at };
  },
  async build(x) {
    const { scene, base, camera } = x;
    const meta = await (await fetch(`${base}models/room.json?v=1`)).json();
    const gain = 1 / meta.ref;
    const room = await loadRoom(scene, `${base}models/room.glb?v=1`, `${base}models/light.jpg?v=1`, { lightScale: meta.max * gain * 1.65 }, x.progress('Building the Tribune'));
    const box = await LoadAssetContainerAsync(`${base}models/david.glb?v=1`, scene, { pluginOptions: { gltf: { onProgress: x.progress('Carving the marble') } } });
    box.addAllToScene();
    for (const r of box.rootNodes) { r.parent = room.root; r.position.y = TOP; }
    const statue = box.meshes.find((m) => m.getTotalVertices());
    statue.name = 'david';
    statue.hasVertexAlpha = false;
    statue.useVertexColors = true;
    const mat = new PBRMaterial('marble', scene);
    mat.metallic = 0;
    mat.roughness = 0.42;
    mat.backFaceCulling = true;
    mat.maxSimultaneousLights = 2;
    const marble = new Marble(mat);
    marble.light = meta.statue * gain;
    statue.material = mat;
    // The Bearded Slave, in the hall behind you: the same stone, its light in its vertices too (roomlib.py).
    const slave = room.props.find((m) => m.material.name === 'vc_stone');
    if (slave) {
      const sm = new PBRMaterial('slave', scene);
      sm.metallic = 0;
      sm.roughness = 0.55;
      sm.maxSimultaneousLights = 1;
      const stone = new Marble(sm);
      stone.light = 4 * gain;
      slave.hasVertexAlpha = false;
      slave.useVertexColors = true;
      slave.material = sm;
    }
    room.root.computeWorldMatrix(true);
    for (const m of box.meshes) m.computeWorldMatrix(true);

    await x.reflect(new Vector3(0, 5, -3.4), [...room.baked, ...room.props.filter((m) => m.material.name.startsWith('em_'))], 0.8);

    // The lamp to one side, and its shadow, drawn once.
    const rake = lamp(scene, { pos: [-5.2, 6.6, -2.2], at: [0, 4.9, 0], k: 1.25, angle: 62, exponent: 2, color: '#fff0dc' });
    rake.includedOnlyMeshes = [statue];
    rake.shadowMinZ = 2;
    rake.shadowMaxZ = 12;
    rake.setEnabled(false);
    const shadows = new ShadowGenerator(2048, rake);
    shadows.addShadowCaster(statue);
    shadows.usePercentageCloserFiltering = true;
    shadows.bias = 0.0006;
    shadows.normalBias = 0.012;
    shadows.getShadowMap().refreshRate = 0;
    statue.receiveShadows = true;

    deck = createPlatform(scene, { at: [0, 0, -6], r: 0.65 });
    let raking = false, up = false;
    const light = marble.light;
    const setRaking = (on) => {
      raking = on;
      rake.setEnabled(on);
      shadows.getShadowMap().refreshRate = 0;
      shadows.getShadowMap().resetRefreshCounter();
      room.setLight(on ? 0.16 : 1);
      marble.light = light * (on ? 0.13 : 1);
      scene.environmentIntensity = on ? 0.2 : 0.8;
      for (const m of skies) m.emissiveIntensity = on ? 0.15 : 1;
    };
    const skies = [...new Set(room.props.map((m) => m.material))].filter((m) => m.name.startsWith('em_'));
    const FACE = TOUR.find((s) => s.id === 'face');
    const tools = [
      {
        id: 'face', label: () => (up ? 'Back to the floor' : 'Rise to his face'), on: () => up,
        run() {
          up = !up;
          const at = new Vector3(...FACE.at);
          if (x.inXr()) {
            const p = at.add(side(FACE).scale(1.9));
            p.y = at.y - 1.55;
            deck.position.copyFrom(p);
            deck.setEnabled(up);
            x.moveTo(up ? p : new Vector3(0, 0, -6), up ? at : new Vector3(0, 4.4, 0), up ? { eyeHeight: 1.55 } : undefined);
          } else if (up) x.look({ target: at, radius: FACE.radius, alpha: -Math.PI / 2 + rad(FACE.from), beta: Math.PI / 2 }, 2200);
          else x.lookStart();
          x.show(up ? 'face' : 'intro');
        },
      },
      {
        id: 'light', label: () => (raking ? 'Daylight' : 'Light from the side'), on: () => raking,
        run() { setRaking(!raking); if (raking) x.show('light'); else x.render(); },
      },
    ];
    // Going round it, the camera stays inside the room: out in the hall in front, close in the apse behind.
    scene.onBeforeRenderObservable.add(() => {
      if (x.inXr()) return;
      const dx = Math.abs(Math.cos(camera.alpha)) * Math.sin(camera.beta), dz = Math.sin(camera.alpha) * Math.sin(camera.beta);
      const room = Math.min(4.3 / Math.max(dx, 1e-3), dz > 0 ? 3.5 / Math.max(Math.hypot(dx, dz), 1e-3) + 0.9 * dz : 12 / Math.max(-dz, 1e-3));
      const floor = camera.beta > Math.PI / 2 ? (camera.target.y - 0.25) / Math.max(1e-3, -Math.cos(camera.beta)) : 99;
      camera.radius = Math.min(camera.radius, Math.max(1, Math.min(room, floor)));
    });
    statue.isPickable = true;
    return {
      floors: room.floors, pickables: [statue], tools,
      onTour() { up = false; deck.setEnabled(false); },
      onXr(entered) { if (!entered) { up = false; deck.setEnabled(false); } },
    };
  },
});

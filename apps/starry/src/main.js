// The Starry Night (vrtor.io/starry): the painting at its real size on a wall like MoMA's. See packages/gallery.
import { Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, hang } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const FACE = [0, 1.52, -0.035];
let h;
createExhibit({
  code: 'starry', base: import.meta.env.BASE_URL, hanging: 'Hanging the painting…', clear: '#1a1612ff',
  about: ABOUT, tour: TOUR, sources: SOURCES, aboutFor: () => 'painting',
  view: { target: new Vector3(0, 1.52, -0.04), radius: 1.65, min: 0.12, max: 8, inside: [[-3.2, 3.4], [0.2, 4], [-9.3, 0]], yaw: 1.15, pitch: [0.75, 1.95] },
  vr: { position: new Vector3(0, 0, -1.4), lookAt: new Vector3(0, 1.52, 0) },
  sign: { at: [0.95, 1.5, -0.002], width: 0.46 },
  stopView: (s) => ({ target: h.painting.at(...s.at), radius: s.radius }),
  stopVr(s) {
    const p = h.painting.at(...s.at);
    return { position: new Vector3(p.x, 0, p.z - Math.max(0.42, s.radius * 0.8)), lookAt: p };
  },
  async build(x) {
    h = await hang(x, {
      gain: 1.02, reflectAt: [0, 1.5, -1.4], shine: 0.9,
      painting: { name: 'starry', size: [0.921, 0.737], grid: [2, 2], at: FACE, near: 1.5, roughness: 0.5, f0: 0.5 },
      lamps: [
        { pos: [-1.0, 4.0, -2.3], at: [-0.2, 1.52, 0], k: 1.0, angle: 50, exponent: 2 },
        { pos: [1.0, 4.0, -2.3], at: [0.2, 1.52, 0], k: 1.0, angle: 50, exponent: 2 },
      ],
      rake: { pos: [-1.5, 1.75, -0.3], at: [0.1, 1.52, -0.035], k: 5.5, angle: 70, exponent: 1, color: '#fff0da' },
    });
    return {
      floors: h.room.floors, pickables: h.painting.tiles.map((t) => t.mesh), near: (eye) => h.painting.check(eye), tools: [h.rakeTool],
      log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

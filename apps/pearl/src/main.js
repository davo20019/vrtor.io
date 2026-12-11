// Girl with a Pearl Earring (vrtor.io/pearl): the painting at its real size in Room 15 of the Mauritshuis. See
// packages/gallery.
import { Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, hang } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const Y = 1.63;
let h;
createExhibit({
  code: 'pearl', base: import.meta.env.BASE_URL, hanging: 'Hanging the painting…', clear: '#1c1f14ff', exposure: 1.1,
  about: ABOUT, tour: TOUR, sources: SOURCES, aboutFor: () => 'painting',
  view: { target: new Vector3(0, Y, -0.07), radius: 1.35, min: 0.08, max: 7, inside: [[-3, 2.7], [0.2, 4], [-6.4, -0.05]], yaw: 1.25, pitch: [0.75, 1.95] },
  vr: { position: new Vector3(0, 0, -0.68), lookAt: new Vector3(0, Y, 0) },
  sign: { at: [-0.63, 1.5, -0.002], width: 0.34, bright: 0.85 },
  stopView: (s) => ({ target: h.painting.at(...s.at), radius: s.radius }),
  stopVr(s) {
    const p = h.painting.at(...s.at);
    return { position: new Vector3(p.x, 0, p.z - Math.max(0.36, s.radius * 0.9)), lookAt: p };
  },
  async build(x) {
    h = await hang(x, {
      gain: 1.2, reflectAt: [0, 1.6, -1.6], shine: 0.9,
      painting: { name: 'pearl', size: [0.376, 0.445], grid: [2, 2], at: [0, Y, -0.065], near: 1.2, roughness: 0.42, f0: 0.5 },
      lamps: [
        { pos: [0.15, 3.85, -2.5], at: [0, Y, 0], k: 1.15, angle: 40, exponent: 2, color: '#fff3e2' },
        { pos: [-2.2, 2.6, -1.6], at: [0, Y, 0], k: 0.16, angle: 60, exponent: 1 },
      ],
      rake: { pos: [-0.9, 1.85, -0.2], at: [0.05, Y, -0.065], k: 5, angle: 70, exponent: 1, color: '#fff0da' },
    });
    return {
      floors: h.room.floors, pickables: h.painting.tiles.map((t) => t.mesh), near: (eye) => h.painting.check(eye), tools: [h.rakeTool],
      log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

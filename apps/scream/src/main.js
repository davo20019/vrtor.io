// The Scream (vrtor.io/scream): the 1893 painting at its real size, in its gilt frame in the National Museum's Munch room. See packages/gallery.
import { Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, hang } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const FACE = [0, 1.55, -0.03];
let h;
createExhibit({
  code: 'scream', base: import.meta.env.BASE_URL, hanging: 'Hanging the painting…', clear: '#161816ff', aspect: 1.3,
  about: ABOUT, tour: TOUR, sources: SOURCES, aboutFor: () => 'painting',
  view: { target: new Vector3(0, 1.55, -0.04), radius: 2.2, min: 0.12, max: 13, inside: [[-9.2, 3.8], [0.2, 4.6], [-14.8, 0]], yaw: 1.1, pitch: [0.75, 1.95] },
  vr: { position: new Vector3(0, 0, -1.8), lookAt: new Vector3(0, 1.55, 0) },
  sign: { at: [0.97, 1.52, -0.002], width: 0.5, bright: 0.85 },
  stopView: (s) => ({ target: h.painting.at(...s.at), radius: s.radius }),
  stopVr(s) {
    const p = h.painting.at(...s.at);
    return { position: new Vector3(p.x, 0, p.z - Math.max(0.42, s.radius * 0.9)), lookAt: p };
  },
  async build(x) {
    h = await hang(x, {
      gain: 1.15, reflectAt: [-1.5, 1.8, -3], shine: 1, dim: 0.2,
      painting: { name: 'scream', size: [0.735, 0.910], grid: [2, 2], at: FACE, near: 1.5, roughness: 0.75, f0: 0.4 },
      lamps: [
        { pos: [-0.5, 4.7, -2.6], at: [-0.1, 1.55, 0], k: 1.0, angle: 50, exponent: 2 },
        { pos: [0.5, 4.7, -2.6], at: [0.1, 1.55, 0], k: 1.0, angle: 50, exponent: 2 },
      ],
      rake: { pos: [-1.4, 1.85, -0.28], at: [0.1, 1.5, -0.03], k: 5, angle: 70, exponent: 1, color: '#fff0da' },
    });
    return {
      floors: h.room.floors, pickables: h.painting.tiles.map((t) => t.mesh), near: (eye) => h.painting.check(eye),
      tools: [h.rakeTool], log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

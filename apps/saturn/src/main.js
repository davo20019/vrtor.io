// Saturn (vrtor.io/saturn): Goya's Black Paintings of the ground floor, on the walls of the house they were painted in.
// By daylight or by candles: the room's light is baked twice. See packages/gallery.
import { Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, hang } from '@vrtor/gallery';
import { ABOUT, PLACES, SOURCES, TOUR } from './content.js';

const FOOT = 1.04;                                 // where the paintings begin, over the floor
const S = { x: 1.35, w: 0.814, h: 1.435 };
let h;

/** A point of a painting (fractions from its top left) in the room, and the way it faces. */
function spot(id, [fx, fy]) {
  const p = PLACES[id], u = (fx - 0.5) * p.w, y = p.y - (fy - 0.5) * p.h;
  // u runs to the right of someone facing the painting
  if (p.wall === 'far') return { at: new Vector3(p.c + u, y, -0.01), turn: 0 };
  if (p.wall === 'left') return { at: new Vector3(-2.24, y, p.c + u), turn: Math.PI / 2 };
  if (p.wall === 'right') return { at: new Vector3(2.24, y, p.c - u), turn: -Math.PI / 2 };
  return { at: new Vector3(p.c - u, y, -8.99), turn: Math.PI };
}

createExhibit({
  code: 'saturn', base: import.meta.env.BASE_URL, hanging: 'Lighting the candles…', clear: '#0e0c0aff', exposure: 1.1,
  about: ABOUT, tour: TOUR, sources: SOURCES, wholeLabel: 'Saturn', tourLabel: 'Tour of the room', aboutFor: (name) => (name.startsWith('paint') ? 'painting' : 'intro'),
  view: { target: new Vector3(S.x, 1.72, -0.05), radius: 2.3, min: 0.15, max: 7, inside: [[-2.1, 2.1], [0.2, 2.85], [-8.85, -0.05]], yaw: 1.0, pitch: [0.8, 1.95] },
  vr: { position: new Vector3(0.75, 0, -2.0), lookAt: new Vector3(S.x, 1.75, 0) },
  sign: { at: [2.03, 1.5, -0.002], width: 0.34, bright: 0.6 },
  stopView(s) {
    const f = spot(s.on, s.at);
    return { target: f.at, radius: s.radius, alpha: -Math.PI / 2 + f.turn };
  },
  stopVr(s) {
    const f = spot(s.on, s.at), r = Math.max(0.7, s.radius * 0.85);
    return { position: new Vector3(f.at.x + r * Math.sin(f.turn), 0, f.at.z - r * Math.cos(f.turn)), lookAt: f.at };
  },
  async build(x) {
    h = await hang(x, {
      gain: 1.4, paintShine: 0.06, reflectAt: [0, 1.4, -2.4], shine: 0.8,
      painting: { name: 'saturn', size: [S.w, S.h], grid: [1, 1], at: [S.x, FOOT + S.h / 2, -0.006], near: 2.6, roughness: 0.6, f0: 0.4 },
      lamps: [
        { pos: [-0.6, 2.6, -3.4], at: [S.x, 1.75, 0], k: 0.8, angle: 70, exponent: 1 },
      ],
      rake: { pos: [0.45, 1.25, -1.15], at: [S.x, 1.9, 0], k: 1.5, angle: 110, exponent: 0.6, color: '#ffbe78' },
    });
    const useCandles = await h.room.otherLight(`${x.base}models/light2.jpg`, h.meta.max2 * 2.6);
    const { camera } = x;
    let candles = false;
    const tool = {
      id: 'candles', label: () => (candles ? 'Daylight' : 'By candlelight'), on: () => candles,
      run() {
        candles = !candles;
        h.setRaking(candles);
        h.room.setLight(1);
        useCandles(candles);
        for (const l of h.lamps) l.intensity = candles ? 0 : l.full;
        for (const m of h.room.props) if (m.material.name === 'em_sky') m.material.emissiveIntensity = candles ? 0.02 : 1;
        if (candles) x.show('light'); else x.render();
      },
    };
    // The way round the room is wider than one wall's.
    camera.lowerAlphaLimit = camera.upperAlphaLimit = null;
    return {
      floors: h.room.floors, pickables: h.painting.tiles.map((t) => t.mesh), near: (eye) => h.painting.check(eye), tools: [tool],
      log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

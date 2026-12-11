// The Last Supper (vrtor.io/cena): Leonardo's wall at its real size in its refectory. See packages/gallery.
import { Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, createPlatform, hang } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const W = 8.8, H = 4.887, BOTTOM = 2.44;          // metres (spec.md)
const MID = BOTTOM + H / 2;
const EYE = BOTTOM + H * (1 - 0.515);              // the height of Christ's temple, where the painted lines meet
let h, deck;
createExhibit({
  code: 'cena', base: import.meta.env.BASE_URL, hanging: 'Opening the refectory…', clear: '#17120dff', aspect: 1.35,
  about: ABOUT, tour: TOUR, sources: SOURCES, aboutFor: () => 'painting', wholeLabel: 'Whole wall',
  view: { target: new Vector3(0, 4.1, 0), radius: 10.5, beta: 1.8, drop: 0.1, min: 0.6, max: 33, yaw: 1.2, pitch: [0.9, 2.1], pan: 250, inside: [[-4.2, 4.2], [0.25, 9.2], [-35.2, 0]] },
  vr: { position: new Vector3(0, 0, -7.5), lookAt: new Vector3(0, 4.2, 0) },
  sign: { at: [0.8, 0, -6.35], turn: 0.6, width: 0.5, stand: true, bright: 0.9 },
  stopView: (s) => ({ target: h.painting.at(...s.at), radius: s.radius, beta: s.id === 'war' ? 1.85 : Math.PI / 2 }),
  // In the headset each stop is seen from a step of scaffolding at its height, since the painting starts over your head.
  stopVr(s) {
    const p = h.painting.at(...s.at);
    if (s.id === 'war') { deck.setEnabled(false); return { position: new Vector3(0, 0, -9), lookAt: new Vector3(0, 6, 0) }; }
    const z = -Math.max(1.5, s.radius * 0.75), y = p.y - 1.62;
    deck.position.set(p.x, y, z);
    deck.setEnabled(true);
    return { position: new Vector3(p.x, y, z), lookAt: p };
  },
  async build(x) {
    h = await hang(x, {
      gain: 1, reflectAt: [0, 2.5, -9], shine: 0.5,
      painting: { name: 'cena', size: [W, H], grid: [3, 2], at: [0, MID, -0.004], near: 6, roughness: 0.9, f0: 0.3 },
      lamps: [
        { pos: [-4.0, 2.2, -9], at: [-1, MID, 0], k: 0.85, angle: 80, exponent: 1, color: '#fff3e0' },
        { pos: [4.0, 2.2, -9], at: [1, MID, 0], k: 0.85, angle: 80, exponent: 1, color: '#fff3e0' },
      ],
    });
    deck = createPlatform(x.scene, { at: [0, EYE - 1.62, -9.2], r: 0.9 });
    let high = false;
    const tool = {
      id: 'high', label: () => (high ? 'Back to the floor' : 'Leonardo\'s viewpoint'), on: () => high,
      run() {
        high = !high;
        if (x.inXr()) {
          deck.position.set(0, EYE - 1.62, -9.2);
          deck.setEnabled(high);
          x.moveTo(high ? new Vector3(0, EYE - 1.62, -9.2) : new Vector3(0, 0, -7.5), high ? new Vector3(0, EYE, 0) : new Vector3(0, 4.2, 0), high ? { eyeHeight: 1.62 } : undefined);
        } else if (high) x.look({ target: new Vector3(0, EYE, 0), radius: 9.2 });
        else x.lookStart();
        x.show(high ? 'high' : 'intro');
      },
    };
    return {
      floors: h.room.floors, pickables: h.painting.tiles.map((t) => t.mesh), near: (eye) => h.painting.check(eye), tools: [tool],
      onTour() { high = false; deck.setEnabled(false); },
      onXr(entered) { if (!entered) { high = false; deck.setEnabled(false); } },
      log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

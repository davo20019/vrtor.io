// The Terracotta Army (vrtor.io/qin): Pit 1, from the walkway and from inside it. See packages/gallery.
import { Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, loadRoom } from '@vrtor/gallery';
import { createArmy } from './army.js';
import { ABOUT, SOURCES, TOUR } from './content.js';

const V = (a) => new Vector3(...a);
const START = { position: new Vector3(0, 5, -2.3), lookAt: new Vector3(0, 2, 14) };
let army;

/** Where a stop looks: at a man (the one standing nearest to where it says), or a point. */
function place(s) {
  if (s.at) return V(s.at);
  const [px, pz] = s.man;
  const m = army.men.filter((q) => q[3] < 2 && q[4]).reduce((a, b) => (Math.hypot(a[0] - px, a[1] - pz) <= Math.hypot(b[0] - px, b[1] - pz) ? a : b));
  return new Vector3(m[0] + (s.side ?? 0), s.up * m[5], m[1] - 0.12);
}

createExhibit({
  code: 'qin', base: import.meta.env.BASE_URL, hanging: 'Opening the pit…', clear: '#17100fff', exposure: 1.05, minZ: 0.06, maxZ: 320, maxResolution: 1.15,
  about: ABOUT, tour: TOUR, sources: SOURCES, wholeLabel: 'The whole pit', tourLabel: 'Tour of the pit', aboutFor: () => 'intro',
  view: { target: new Vector3(0, 1.2, 16), radius: 19, min: 0.35, max: 60, beta: 1.24, betaNarrow: 1.1, pitch: [0.5, 1.75], pan: 160, aside: 0.12, inside: [[-34, 34], [0.35, 19], [-13, 190]] },
  vr: START,
  sign: { at: [0.75, 5, -1.45], turn: 0.7, width: 0.46, stand: true },
  stopView: (s) => ({ target: place(s), radius: s.radius, beta: s.beta ?? Math.PI / 2 - 0.03 }),
  stopVr(s) {
    if (s.vr) return { position: V(s.vr.position), lookAt: V(s.vr.lookAt) };
    const t = place(s), r = Math.max(0.8, s.radius * 0.85);
    return { position: new Vector3(t.x, 0, t.z - r), lookAt: t };
  },
  async build(x) {
    const { base, camera, scene } = x;
    const meta = await (await fetch(`${base}models/room.json`)).json();
    const room = await loadRoom(scene, `${base}models/room.glb`, `${base}models/light.jpg`, { lightScale: meta.max * 1.0 * (meta.gain ?? 1) }, x.progress('Opening the pit'));
    for (const m of room.baked) if (m.material.name.startsWith('bk_floor')) m.material.environmentIntensity = 0;
    army = await createArmy(x);
    camera.lowerAlphaLimit = camera.upperAlphaLimit = null;
    camera.wheelDeltaPercentage = 0.015;
    let inside = false;
    const among = {
      id: 'among', label: () => (inside ? 'Back to the walkway' : 'Stand among them'), on: () => inside,
      run() {
        inside = !inside;
        if (x.inXr()) x.moveTo(inside ? new Vector3(0, 0, 6.9) : START.position, inside ? new Vector3(0, 1.6, 12) : START.lookAt);
        else if (inside) x.look({ target: new Vector3(0.1, 1.66, 8.9), radius: 1.6, beta: 1.5 });
        else x.lookStart();
        x.render();
      },
    };
    return {
      floors: room.floors, pickables: [], near: (eye) => { army.sort(eye); return null; }, tools: [among],
      onTour: () => { inside = false; },
      log: () => ({ men: army.count }),
    };
  },
});

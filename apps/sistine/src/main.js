// The Sistine Chapel (vrtor.io/sistine): the whole chapel at its real size, from its floor and from just under its
// ceiling. Its paintings are cut into tiles (assets-src/art/sistine.py). See packages/gallery.
import { Color3, Texture, Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, createPlatform, loadRoom } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const V = (a) => new Vector3(...a);
const START = { position: new Vector3(0, 0, -25), lookAt: new Vector3(0, 8, 0) };
const UP = 15.7;                        // the platform under the ceiling: your eyes are 2.3 m from it
let deck;

createExhibit({
  code: 'sistine', base: import.meta.env.BASE_URL, hanging: 'Opening the chapel…', clear: '#141210ff', exposure: 1.1, minZ: 0.05, maxZ: 120,
  about: ABOUT, tour: TOUR, sources: SOURCES, wholeLabel: 'The whole chapel', tourLabel: 'Tour of the chapel',
  aboutFor: (name) => (name.includes('vault') ? 'ceiling' : name.includes('judge') ? 'judgement' : 'walls'),
  view: { target: new Vector3(0, 9.2, -5), radius: 20, min: 0.6, max: 34, beta: 1.93, betaNarrow: 1.7, pitch: [0.25, 3.08], pan: 260, fov: 0.95, aside: 0.06, inside: [[-6.2, 6.2], [0.5, 19.3], [-40.4, -0.4]] },
  vr: START,
  sign: { at: [0.8, 0, -23.85], turn: 0.6, width: 0.5, stand: true },
  stopView: (s) => ({ target: V(s.at), radius: s.radius, beta: s.beta ?? 1.8, alpha: -Math.PI / 2 + (s.turn ?? 0), aside: s.aside ?? 0.1 }),
  stopVr(s) {
    const p = V(s.stand);
    deck.position.copyFrom(p);
    deck.setEnabled(p.y > 1);
    return { position: p, lookAt: V(s.at) };
  },
  async build(x) {
    const { scene, base, camera } = x;
    const meta = await (await fetch(`${base}models/room.json`)).json();
    const room = await loadRoom(scene, `${base}models/room.glb`, `${base}models/light.jpg`, { lightScale: meta.max * 1.35 }, x.progress('Opening the chapel'));
    // The room comes with small copies of its paintings; the sharp ones take their place as they arrive, a few at a time:
    // the Last Judgement first, then the ceiling. A phone gets them at half size.
    const tiles = [...new Set(room.baked.map((m) => m.material))].filter((m) => m.name.includes('_t_'));
    const rank = (m) => (m.name.includes('judge') ? 0 : m.name.includes('vault') ? 1 : 2);
    tiles.sort((a, b) => rank(a) - rank(b));
    const small = Math.min(screen.width, screen.height) <= 500 ? 'half/' : '';
    // The lamps on the cornice are nearest the vault, and a camera would hold them back.
    for (const mat of tiles) if (mat.name.includes('vault')) mat.albedoColor = new Color3(0.64, 0.64, 0.64);
    let left = tiles.length;
    const queue = [...tiles];
    function next() {
      const mat = queue.shift();
      if (!mat) return;
      const name = mat.name.split('_t_')[1];
      const t = new Texture(`${base}scan/${small}${name}.ktx2`, scene, {
        invertY: false,
        onLoad() {
          t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
          t.anisotropicFilteringLevel = 12;
          mat.albedoTexture?.dispose();
          mat.albedoTexture = t;
          left--;
          next();
        },
        onError() { left--; console.warn('[sistine] could not load', name); next(); },
      });
    }
    const paintings = room.baked.filter((m) => /bk_t_/.test(m.material.name));
    for (const m of paintings) { m.name = m.material.name; m.isPickable = true; }
    await x.reflect(new Vector3(0, 2, -18), room.baked, 0.5);
    for (let k = 0; k < 3; k++) next();
    deck = createPlatform(scene, { at: [0, UP, -18.5], r: 0.8 });
    camera.lowerAlphaLimit = camera.upperAlphaLimit = null;
    camera.wheelDeltaPercentage = 0.015;
    let up = false;
    const rise = {
      id: 'rise', label: () => (up ? 'Back to the floor' : 'Rise to the ceiling'), on: () => up,
      run() {
        up = !up;
        if (x.inXr()) {
          deck.position.set(0, UP, -18.6);
          deck.setEnabled(up);
          x.moveTo(up ? deck.position.clone() : START.position, up ? new Vector3(0, 19.6, -16) : START.lookAt);
        } else if (up) x.look({ target: new Vector3(0, 19.2, -17.3), radius: 4.2, beta: 2.72 });
        else x.lookStart();
        x.render();
      },
    };
    return {
      floors: room.floors, pickables: paintings, tools: [rise],
      onTour() { up = false; deck.setEnabled(false); },
      onXr(on) { if (!on) deck.setEnabled(false); },
      log: () => ({ tilesLeft: left }),
    };
  },
});

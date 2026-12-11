// The Bayeux Tapestry (vrtor.io/bayeux): all 68 metres of it, in the gallery in Bayeux where it hung until 2025. You
// walk along it; a plate on the sill says what is stitched over the scene in front of you. See packages/gallery.
import { DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Color3, Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import './style.css';
import { createExhibit, loadRoom } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';
import { createCloth } from './cloth.js';
import { L, along, at, out } from './path.js';
import { SCENES } from './scenes.js';

const EYE = 1.44, START = 1.1;
let cloth, walking = false, here = START, plate, slider, x_;

createExhibit({
  code: 'bayeux',
  walk: false, // it has its own way along
  base: import.meta.env.BASE_URL, hanging: 'Unrolling the tapestry…', clear: '#060506ff', exposure: 1.1, aspect: 1.7,
  about: ABOUT, tour: TOUR, sources: SOURCES, wholeLabel: 'The start', aboutFor: () => 'cloth',
  view: { target: new Vector3(START, EYE, 0), radius: 1.65, min: 0.35, max: 3, pitch: [1.15, 1.75], fov: 0.8, aside: 0.12 },
  vr: { position: out(START, 1.35, 0), lookAt: out(START, 0, EYE) },
  sign: { at: [0.68, 0, -0.74], turn: -0.65, width: 0.4, stand: true, bright: 0.75 },
  stopView(s) { return { target: out(s.s, 0, s.y ?? EYE), radius: s.radius ?? 1.15, alpha: -Math.PI / 2 + at(s.s).turn }; },
  stopVr(s) { return { position: out(s.s, 1.2, 0), lookAt: out(s.s, 0, EYE) }; },
  async build(x) {
    x_ = x;
    const { scene, base, camera } = x;
    const meta = await (await fetch(`${base}models/room.json?v=1`)).json();
    const room = await loadRoom(scene, `${base}models/room.glb?v=1`, `${base}models/light.jpg?v=1`, { lightScale: meta.max * 1.8 }, x.progress('Building the gallery'));
    cloth = createCloth(scene, base);
    await cloth.loadStart((k) => x.say(`Unrolling it: ${Math.round(k * L)} of ${Math.round(L)} metres`));
    cloth.light.intensity = 2.1;
    await x.reflect(new Vector3(6, 1.5, -1.6), room.baked, 0.6);
    plate = createPlate(scene);

    // On a screen: what you look at is always a point of the cloth, and you turn with it round the bend.
    const orbit = () => {
      if (x.inXr()) {
        const s = along(x.rig.headPosition());
        here = s;
      } else {
        const s = along(camera.target);
        const p = at(s), was = at(here);
        camera.target.set(p.x, Math.max(1.2, Math.min(1.75, camera.target.y)), p.z);
        camera.alpha += p.turn - was.turn;
        const mid = -Math.PI / 2 + p.turn, yaw = 1.2;
        camera.alpha = Math.max(mid - yaw, Math.min(mid + yaw, camera.alpha));
        here = s;
      }
      if (slider && document.activeElement !== slider) slider.value = here;
      plate.show(here);
    };
    let last = performance.now();
    scene.onBeforeRenderObservable.add(() => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (walking && !x.inXr()) {
        const s = Math.min(L, here + dt * 0.3), p = at(s);
        camera.target.set(p.x, camera.target.y, p.z);
        if (s >= L) walk(false);
      }
      orbit();
    });

    // A slider for the whole length, in the bar.
    const label = document.createElement('label');
    label.className = 'along';
    label.innerHTML = '<span>Along it</span>';
    slider = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: L, step: 0.05, value: START });
    slider.setAttribute('aria-label', 'Where along the tapestry, in metres');
    slider.addEventListener('input', () => { walk(false); const p = at(+slider.value); camera.target.set(p.x, camera.target.y, p.z); });
    slider.addEventListener('change', () => slider.blur());
    label.append(slider);
    document.querySelector('.bar').append(label);
    document.querySelector('#scene').addEventListener('pointerdown', () => walk(false));

    return {
      floors: room.floors, pickables: cloth.tiles.map((t) => t.mesh),
      near: (eye) => { const p = at(here); return cloth.check(here, Math.abs((eye.x - p.x) * p.nx + (eye.z - p.z) * p.nz)); },
      onTour() { walk(false); },
      tools: [{
        id: 'walk', label: () => (x.inXr() ? 'Walk on 2 metres' : walking ? 'Stop' : 'Walk along it'), on: () => walking,
        run() {
          if (!x.inXr()) { walk(!walking); return; }
          const s = Math.min(L - 0.5, here + 2);
          x.moveTo(out(s, 1.25, 0), out(s, 0, EYE));
        },
      }],
      log: () => ({ s: +here.toFixed(1), tiles: cloth.levels() }),
    };
  },
});

function walk(on) {
  if (walking === on) return;
  walking = on;
  x_.render();
}

/** The plate on the sill: the number of the scene you are at, what is stitched over it, and that in English. */
function createPlate(scene) {
  const W = 1.1, H = 0.17, px = 1536, py = Math.round((px * H) / W);
  const tex = new DynamicTexture('plate', { width: px, height: py }, scene, true);
  tex.anisotropicFilteringLevel = 8;
  const mat = new PBRMaterial('plate', scene);
  mat.unlit = true;
  mat.albedoTexture = tex;
  mat.albedoColor = new Color3(0.72, 0.68, 0.6);
  const mesh = MeshBuilder.CreatePlane('plate', { width: W, height: H, sideOrientation: Mesh.FRONTSIDE }, scene);
  mesh.material = mat;
  mesh.isPickable = false;
  let shown = -1;
  const wrap = (g, text, w) => text.split(' ').reduce((ls, word) => {
    const t = ls.length ? `${ls[ls.length - 1]} ${word}` : word;
    if (ls.length && g.measureText(t).width <= w) ls[ls.length - 1] = t; else ls.push(word);
    return ls;
  }, []);
  function draw([, n, latin, english]) {
    const g = tex.getContext();
    g.fillStyle = '#0d0b0a';
    g.fillRect(0, 0, px, py);
    g.textBaseline = 'middle';
    g.fillStyle = '#ffc46a';
    g.font = '600 92px Georgia, serif';
    g.textAlign = 'center';
    g.fillText(String(n), 90, py / 2);
    g.textAlign = 'left';
    let size = 54, en;
    do { size -= 4; g.font = `${size}px Georgia, serif`; en = wrap(g, english, px - 230); } while (en.length > 2 && size > 30);
    g.font = '30px Georgia, serif';
    const la = wrap(g, latin, px - 230).slice(0, 2);
    const lh = size * 1.2, total = en.length * lh + la.length * 36;
    let y = (py - total) / 2 + lh / 2;
    g.font = `${size}px Georgia, serif`;
    g.fillStyle = '#f4ecdc';
    for (const t of en) { g.fillText(t, 190, y); y += lh; }
    y += 18 - lh / 2 + 4;
    g.font = '30px Georgia, serif';
    g.fillStyle = '#a89a80';
    for (const t of la) { g.fillText(t, 190, y); y += 36; }
    tex.update();
  }
  return {
    show(s) {
      let k = 0;
      while (k < SCENES.length - 1 && SCENES[k + 1][0] - 0.25 <= s) k++;
      if (k === shown) return;
      shown = k;
      draw(SCENES[k]);
      const u = Math.max(0.6, Math.min(L - 0.6, SCENES[k][0] + 0.4)), p = at(u);
      mesh.position.copyFrom(out(u, 0.49, 1.025));
      mesh.rotation.set(0.75, -p.turn, 0);
    },
  };
}

// The Garden of Earthly Delights (vrtor.io/bosch): the triptych at its real size in the Prado's Room 56A, with wings
// that open and close. See packages/gallery.
import { PBRMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, createPainting, frameMeshes, hang, paintMaterial, sheet } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const Z = -0.95, Y = 1.928;                       // the centre panel's plane, its middle
const PW = 1.725, WW = 0.765, PH = 1.858, FW = 0.099; // the panels, the frames' breadth
const HINGE = PW / 2 + FW;
const OPEN = (25 * Math.PI) / 180, T = 0.05;      // how far the wings stand forward of flat; their thickness
let h, wings = [], swing = 0;                     // swing: 0 open, 1 closed

function setSwing(k) {
  swing = k;
  for (const w of wings) w.hinge.rotation.y = w.side * (OPEN + (Math.PI - OPEN) * k);
}
const closed = () => swing > 0.5;

createExhibit({
  code: 'bosch', base: import.meta.env.BASE_URL, hanging: 'Opening the triptych…', clear: '#1a1613ff', aspect: 1.9,
  about: ABOUT, tour: TOUR, sources: SOURCES, wholeLabel: 'Whole triptych',
  aboutFor: (name) => (name.startsWith('outside') ? 'outside' : 'painting'),
  view: { target: new Vector3(0, Y - 0.05, Z), radius: 4.3, min: 0.2, max: 8, inside: [[-10.4, 7.8], [0.2, 5], [-8.6, -0.3]], yaw: 1.3, pitch: [0.75, 1.95] },
  vr: { position: new Vector3(0, 0, -3.5), lookAt: new Vector3(0, Y, Z) },
  sign: { at: [0.85, 0, -2.72], turn: 0.8, width: 0.5, stand: true },
  stopView(s) {
    const f = face(s.panel);
    return { target: f.at(...s.at), radius: s.radius, alpha: -Math.PI / 2 + f.turn };
  },
  stopVr(s) {
    const f = face(s.panel), p = f.at(...s.at), r = Math.max(0.55, s.radius * 0.8);
    return { position: new Vector3(p.x + r * Math.sin(f.turn), 0, p.z - r * Math.cos(f.turn)), lookAt: p };
  },
  async build(x) {
    const { scene, base } = x;
    h = await hang(x, {
      gain: 1.75, reflectAt: [0, 1.8, -3], shine: 0.9,
      painting: { name: 'bosch', size: [PW, PH], grid: [3, 3], base: `${base}scan/c/`, at: [0, Y, Z + 0.012], near: 1.3, roughness: 0.45, f0: 0.5 },
      lamps: [
        { pos: [-1.9, 4.85, -4.6], at: [-0.5, Y, Z], k: 0.66, angle: 55, exponent: 1 },
        { pos: [1.9, 4.85, -4.6], at: [0.5, Y, Z], k: 0.66, angle: 55, exponent: 1 },
        { pos: [-0.6, 4.85, -4.6], at: [-1.45, Y, Z - 0.3], k: 0.5, angle: 26, exponent: 2 },
        { pos: [0.6, 4.85, -4.6], at: [1.45, Y, Z - 0.3], k: 0.6, angle: 26, exponent: 2 },
        { pos: [0, 4.6, -0.2], at: [0, 2, Z], k: 0.25, angle: 120, exponent: 1 },
      ],
      rake: { pos: [-2.6, 2.3, -1.45], at: [0.2, Y, Z], k: 4, angle: 80, exponent: 1, color: '#fff0da' },
    });
    const mats = { black: paintMaterial(scene, 'black', '#161412', { roughness: 0.45 }), gold: paintMaterial(scene, 'gold', '#b98a3c', { roughness: 0.38, metallic: 1 }) };
    const FRONT = [[0, -0.02, 'gold'], [0, -0.012, 'gold'], [0.005, -0.003, 'gold'], [0.012, -0.002, 'gold'], [0.018, -0.007, 'gold'], [0.022, -0.011, 'black'], [0.06, -0.006, 'black'],
      [0.064, -0.003, 'gold'], [0.072, 0, 'gold'], [0.08, 0, 'gold'], [0.086, -0.004, 'gold'], [FW, -0.004, 'black'], [FW, -T / 2, 'black']];
    const centre = new TransformNode('centre', scene);
    centre.position.set(0, Y, Z);
    const more = [];
    for (const m of frameMeshes(scene, 'centre', PW, PH, FRONT, mats)) { m.parent = centre; more.push(m); }
    const flat = (name, w, hh, mat, opts) => { const m = sheet(scene, name, w, hh, opts); m.material = mat; m.isPickable = false; more.push(m); return m; };
    flat('centre-back', PW + 2 * FW, PH + 2 * FW, mats.black, { back: true, z: T / 2 }).parent = centre;
    for (const side of [-1, 1]) {
      const n = side < 0 ? 'l' : 'r';
      const hinge = new TransformNode(`hinge-${n}`, scene);
      hinge.position.set(side * HINGE, Y, Z);
      const mid = new TransformNode(`wing-${n}`, scene);
      mid.parent = hinge;
      mid.position.x = side * (WW / 2 + FW);
      const painting = createPainting(scene, { name: `wing-${n}`, base: `${base}scan/${n}/`, size: [WW, PH], grid: [1, 3], near: 1.3, roughness: 0.45, f0: 0.5 });
      painting.root.parent = mid;
      painting.root.position.z = 0.012;
      for (const m of frameMeshes(scene, `wing-${n}`, WW, PH, FRONT, mats)) { m.parent = mid; more.push(m); }
      // its other side, frame and all
      const back = new TransformNode(`back-${n}`, scene);
      back.parent = mid;
      back.position.z = T;
      for (const m of frameMeshes(scene, `back-${n}`, WW, PH, FRONT, mats, { back: true })) { m.parent = back; more.push(m); }
      const mat = new PBRMaterial(`outside-${n}`, scene);
      mat.albedoTexture = new Texture(`${base}models/outside_${n}.jpg`, scene);
      mat.metallic = 0;
      mat.roughness = 0.5;
      mat.metallicF0Factor = 0.5;
      const outside = sheet(scene, `outside-${n}`, WW, PH, { back: true, z: -0.012 });
      outside.parent = back;
      outside.material = mat;
      more.push(outside, ...painting.tiles.map((t) => t.mesh));
      wings.push({ side, hinge, painting, outside });
    }
    setSwing(0);
    await Promise.all(wings.map((w) => w.painting.loadStart()));
    h.lit.push(...more);
    for (const l of scene.lights) if (l.includedOnlyMeshes.length) l.includedOnlyMeshes = h.lit.slice();
    for (const w of wings) for (const t of w.painting.tiles) t.mat.environmentIntensity = 0.25;
    const swingTo = (k) => {
      const t0 = performance.now(), from = swing;
      const step = scene.onBeforeRenderObservable.add(() => {
        const u = Math.min(1, (performance.now() - t0) / 2600);
        setSwing(from + (k - from) * (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2));
        if (u === 1) scene.onBeforeRenderObservable.remove(step);
      });
    };
    const wingTool = {
      id: 'wings', label: () => (target ? 'Open the wings' : 'Close the wings'), on: () => !!target,
      run() { target = target ? 0 : 1; swingTo(target); x.lookStart(); if (target) x.show('outside'); else x.show('intro'); },
    };
    let target = 0;
    return {
      floors: h.room.floors,
      pickables: [...h.painting.tiles.map((t) => t.mesh), ...wings.flatMap((w) => [w.outside, ...w.painting.tiles.map((t) => t.mesh)])],
      near: (eye) => h.painting.check(eye) ?? (closed() ? null : wings[0].painting.check(eye) ?? wings[1].painting.check(eye)),
      tools: [wingTool, h.rakeTool],
      onTour() { if (target) { target = 0; swingTo(0); } },
      log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

/** A panel as the tour sees it, with the wings open: where a point of it is, and which way it faces. */
function face(panel) {
  if (panel === 'c') return { turn: 0, at: h.painting.at };
  const side = panel === 'l' ? -1 : 1;
  return {
    turn: -side * OPEN,
    at(fx, fy) {
      const d = side < 0 ? (1 - fx) * WW + FW : fx * WW + FW;
      return new Vector3(side * (HINGE + d * Math.cos(OPEN)), Y + (0.5 - fy) * PH, Z - d * Math.sin(OPEN));
    },
  };
}

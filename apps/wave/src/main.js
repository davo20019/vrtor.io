// The Great Wave (vrtor.io/wave): Hokusai's print, framed in a gallery like the Met's, and a sheet of paper you can take out. See packages/gallery.
import { Color3, PBRMaterial, Quaternion, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import '@vrtor/gallery/style.css';
import { createExhibit, hang, sheet } from '@vrtor/gallery';
import { ABOUT, SOURCES, TOUR } from './content.js';

const SIZE = [0.379, 0.257];
// Where it hangs: in its mat's window (rooms.py, wave()). Out of the frame it comes to OUT, at arm's length.
const REST = new Vector3(0, 1.5, -0.0163);
const OUT = new Vector3(0, 1.45, -0.36);
const BIG = new Vector3(0, 1.74, -0.5);
const K = 7;
const rest = Quaternion.Identity();
const faceUp = (over) => Quaternion.RotationYawPitchRoll(over ? Math.PI : 0, 0, 0);
let h, holder, big = false, over = false;
// Where a point of the print will be once it has settled, not where it is on its way there.
const at = (s) => new Vector3((s.at[0] - 0.5) * SIZE[0], (0.5 - s.at[1]) * SIZE[1], 0).scaleInPlace(big ? K : 1).addInPlace(big ? BIG : REST);

createExhibit({
  code: 'wave', base: import.meta.env.BASE_URL, hanging: 'Fetching the print…', clear: '#100e0cff', aspect: 1.4,
  about: ABOUT, tour: TOUR, sources: SOURCES, aboutFor: () => (over ? 'back' : 'print'), wholeLabel: 'Whole print',
  view: { target: REST.clone(), radius: 0.95, min: 0.07, max: 6, inside: [[-3.4, 3.8], [0.2, 3.3], [-8.3, 0]], yaw: 1.2, pitch: [0.75, 1.95], pan: 2500 },
  vr: { position: new Vector3(0, 0, -0.85), lookAt: REST.clone() },
  sign: { at: [0.5, 1.36, -0.004], width: 0.32, bright: 0.8 },
  stopView: (s) => ({ target: at(s), radius: s.radius * (big ? 5 : 1), beta: Math.PI / 2 }),
  // The print is in reach: each stop only changes the card, with the print back in its frame.
  stopVr: () => ({ position: new Vector3(0, 0, big ? -1.7 : -0.6), lookAt: big ? BIG : REST }),
  async build(x) {
    h = await hang(x, {
      gain: 2.1, reflectAt: [0, 1.5, -2.5], shine: 0.6, dim: 0.35, paintShine: 0.1,
      painting: { name: 'wave', size: SIZE, grid: [1, 1], at: [0, 0, 0], near: 9, roughness: 0.95, f0: 0.25 },
      lamps: [{ pos: [0, 3.3, -1.9], at: [0, 1.5, -0.1], k: 0.85, angle: 60, exponent: 1, color: '#fff3e2' }],
      rake: { pos: [-0.9, 1.62, -0.16], at: [0.05, 1.5, -0.016], k: 3.2, angle: 60, exponent: 1, color: '#fff0da' },
    });
    const { scene, base } = x;
    holder = new TransformNode('print', scene);
    h.painting.root.parent = holder;
    const back = sheet(scene, 'back', ...SIZE, { back: true, z: 0.0004 });
    back.parent = holder;
    const bm = new PBRMaterial('back', scene);
    bm.metallic = 0;
    bm.roughness = 0.95;
    bm.metallicF0Factor = 0.2;
    bm.environmentIntensity = 0.1;
    bm.albedoTexture = new Texture(`${base}models/back.jpg?v=1`, scene);
    back.material = bm;
    h.lit.push(back);
    for (const l of scene.lights) l.includedOnlyMeshes = [...l.includedOnlyMeshes, back];
    holder.position.copyFrom(REST);
    holder.rotationQuaternion = rest.clone();
    const face = [...h.painting.tiles.map((t) => t.mesh), back];
    // Held or enlarged, the sheet leaves the lamp's beam: then it glows faintly with its own colours, as if lit by the room.
    const lift = (k) => {
      for (const t of h.painting.tiles) { t.mat.emissiveTexture = t.mat.albedoTexture; t.mat.emissiveColor = new Color3(k, k, k); }
      bm.emissiveTexture = bm.albedoTexture; bm.emissiveColor = new Color3(k, k, k);
    };
    const place = (position, rotation, scale, ms = 1100) => {
      holder.setParent(null);
      holder.rotationQuaternion ??= rest.clone();
      lift(scale > 1 ? 0.55 : position === REST ? 0 : 0.3);
      x.animate(holder, 'position', position.clone(), ms);
      x.animate(holder, 'rotationQuaternion', rotation.clone(), ms);
      x.animate(holder, 'scaling', new Vector3(scale, scale, scale), ms);
    };
    const toRest = () => { big = over = false; place(REST, rest, 1); };
    const tools = [
      {
        id: 'over', label: () => (over ? 'Face up' : 'Turn it over'), on: () => over,
        run() {
          if (big) { big = false; x.lookStart(); }
          over = !over;
          if (over) place(OUT, faceUp(true), 1);
          else toRest();
          x.show(over ? 'back' : 'intro');
        },
      },
      {
        id: 'big', label: () => (big ? 'Back to its real size' : 'Seven times bigger'), on: () => big,
        run() {
          big = !big;
          over = false;
          if (big) place(BIG, faceUp(false), K, 1600);
          else toRest();
          if (x.inXr()) x.moveTo(new Vector3(0, 0, big ? -1.7 : -0.85), big ? BIG : REST);
          else if (big) x.look({ target: BIG.clone(), radius: 2.5 });
          else x.lookStart();
          x.show(big ? 'big' : 'intro');
        },
      },
      h.rakeTool,
    ];
    return {
      floors: h.room.floors, pickables: face, holder, near: (eye) => h.painting.check(eye), tools,
      onHeld() { big = over = false; lift(0.3); },
      onTour() { if (!big) toRest(); },
      onXr(entered) { if (!entered) toRest(); },
      log: () => ({ tiles: h.painting.levels() }),
    };
  },
});

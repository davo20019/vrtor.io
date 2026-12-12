// Darwin's Pillars, Darwin Island: the dive. The stacks left when the arch's top fell in 2021, the boulder slope down
// to the Theatre at 18 m where divers hold the rock, and the blue beyond it, where the hammerheads school.
import { Mesh, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { buildTheatre } from './theatre.js';
import { darwinBedLife } from './bedlife.js';
import { coastlineMap } from './coastline.js';
import { createLook } from './water.js';
import { buildSurface } from './surface.js';
import { rockMaterial } from './rock.js';
import { loadPack } from './pack.js';
import { createAnimals } from './animals.js';
import { darwinLife } from './life.js';

const BASE = import.meta.env.BASE_URL;

/**
 * The water at Darwin: open ocean, blue to blue-green, visibility 10 to 30 m (operators' reports; 5 to 12 m on bad
 * days), beyond 20 m only silhouettes; reds gone a few metres down.
 */
export const DARWIN_WATER = {
  surface: 0,
  absorb: [0.36, 0.075, 0.055],
  down: [0.004, 0.030, 0.060],
  level: [0.012, 0.085, 0.150],
  up: [0.06, 0.30, 0.48],
  // Late morning, a high sun a little east of north (latitude 1.7° N).
  sunDir: [0.35, 0.86, 0.36],
  sun: [1.6, 1.52, 1.4],
  sky: [0.50, 0.66, 0.90],
  caustic: 0.8,
  chop: 1.0,
  exposure: 1.25,
  // Divers' footage from the ledge (auto white balance) still shows olive turf and pink crust on near rock.
  adapt: 0.22,
};

/** Where you hold on at the Theatre, your eyes this far over the rock. */
export const LEDGE_EYE = 0.6;

export async function buildDarwin(scene, animalPack, { onProgress } = {}) {
  const root = new TransformNode('darwin', scene);
  const look = createLook(scene, DARWIN_WATER);
  look.whileEnabled(() => root.isEnabled());
  const [site, places] = await Promise.all([
    loadPack(`${BASE}models/darwin.bin`, onProgress),
    fetch(`${BASE}models/darwin-places.json`).then((r) => r.json()),
  ]);
  const rock = rockMaterial(look, { darwin: true });
  // The original marker sits upslope at 15 m. Follow its seaward
  // bearing to the flatter shelf, beside the drop-off at 18 m.
  const t = places.theatre;
  const centre = new Vector3(t.x + 8*t.seaward[0], 0, t.z + 8*t.seaward[1]);
  const theatre = buildTheatre(scene, root, look, site, centre, t.seaward);
  const ground = [...theatre.meshes];
  const bedLife = darwinBedLife(scene, look, root, theatre, centre);
  for (const name of site.names) {
    const m = new Mesh(name, scene);
    const piece = site.get(name);
    piece.data.applyToMesh(m);
    // The floor knows where its sand is (site_darwin.py), per vertex.
    if (piece.entry.cover) m.setVerticesData('cover', piece.part, false, 1);
    m.material = piece.entry.cover ? theatre.material : rock;
    m.parent = root;
    m.isPickable = false;
    ground.push(m);
  }
  look.state.coast = coastlineMap(scene, ground.filter(m => m.name === 'pillars'));
  const surface = buildSurface(scene, look, { radius: 2200 });
  surface.dome.parent = root;
  surface.sea.parent = root;

  const h = places.heights;
  /** The bottom's height at x, z (metres; null off the map). */
  const heightAt = (x, z) => {
    const local = theatre.bed(x,z);
    if (local !== null) return local;
    const fx = (x - h.x0) / h.step, fz = (z - h.z0) / h.step;
    const i = Math.floor(fz), j = Math.floor(fx);
    if (i < 0 || j < 0 || i >= h.nz - 1 || j >= h.nx - 1) return null;
    const a = h.y[i * h.nx + j], b = h.y[i * h.nx + j + 1], c = h.y[(i + 1) * h.nx + j], d = h.y[(i + 1) * h.nx + j + 1];
    const u = fx - j, v = fz - i;
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };

  const ledgeY = heightAt(centre.x, centre.z) ?? t.y;
  const eye = new Vector3(centre.x, ledgeY + LEDGE_EYE, centre.z);
  // Where you can move about: a level at the ledge's height, wherever the rock is lower than your chest.
  const swim = new Mesh('darwin-swim', scene);
  swimLevel(h, eye.y - 1.6, eye.y - 0.7, heightAt).applyToMesh(swim);
  swim.visibility = 0;
  swim.parent = root;

  const animals = createAnimals(scene, animalPack, look);
  const life = darwinLife(scene, animals, { ...places, heightAt, eye }, root);
  look.apply();

  return {
    root, look, ground, swim, places, animals, life, heightAt,
    eye,
    seaward: new Vector3(t.seaward[0], 0, t.seaward[1]),
    show(on) { root.setEnabled(on); },
    update(dt, at) {
      animals.tick(dt);
      life.update(dt, at);
    },
  };
}

/** Squares 2 m across at height y wherever the bottom is below `under`. */
function swimLevel(h, y, under, heightAt) {
  const pos = [], idx = [];
  for (let i = 0; i < h.nz - 1; i++) {
    for (let j = 0; j < h.nx - 1; j++) {
      const ok = [h.y[i * h.nx + j], h.y[i * h.nx + j + 1], h.y[(i + 1) * h.nx + j], h.y[(i + 1) * h.nx + j + 1]].every((v) => v < under);
      if (!ok) continue;
      const x = h.x0 + j * h.step, z = h.z0 + i * h.step, k = pos.length / 3;
      if (heightAt(x + h.step/2, z + h.step/2) > under) continue;
      pos.push(x, y, z, x + h.step, y, z, x, y, z + h.step, x + h.step, y, z + h.step);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const d = new VertexData();
  d.positions = pos;
  d.indices = idx;
  d.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0));
  return d;
}

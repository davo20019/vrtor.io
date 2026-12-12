// Los Túneles, Cabo Rosa, Isabela: snorkelling among the lava arches off the landing. The lava and the water are where
// the satellite shows them (assets-src/galapagos/site_tuneles.py); the animals are where people meet them: whitetips
// resting in the cave, turtles grazing the turf, eagle rays through the channels, golden rays over the sand, a sea lion
// that comes to look, penguins and the fish of the turf.
import { Mesh, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { buildShore, joinShore } from './shore.js';
import { nestingPair } from './boobies.js';
import { coastlineMap } from './coastline.js';
import { createLook } from './water.js';
import { buildSurface } from './surface.js';
import { rockMaterial } from './rock.js';
import { loadPack } from './pack.js';
import { createAnimals } from './animals.js';
import { buildPlants } from './plants.js';
import { tunelesLife } from './life.js';
import { tunelesBedLife } from './bedlife.js';

const BASE = import.meta.env.BASE_URL;
/** Your eyes when snorkelling: face down, just under the surface. */
export const SNORKEL_EYE = -0.12;

/**
 * The water at Los Túneles: green rather than blue, the floor seen through 2 to 4 m, visibility about 4 to 10 m
 * (no measurement exists; estimated from video frames). Red goes first, then blue; green carries furthest.
 */
export const TUNELES_WATER = {
  surface: 0,
  lagoon: true,
  absorb: [0.42, 0.15, 0.17],
  down: [0.018, 0.070, 0.068],
  level: [0.055, 0.19, 0.18],
  up: [0.17, 0.44, 0.42],
  // Mid-morning, the sun in the east-north-east and high (latitude 1° S).
  sunDir: [0.62, 0.72, 0.30],
  sun: [1.55, 1.48, 1.36],
  sky: [0.52, 0.68, 0.92],
  caustic: 1,
  // Inside the lava the water is mirror-calm; the swell breaks on the reef outside.
  chop: 0.48,
  exposure: 1.15,
};

export async function buildTuneles(scene, animalPack, { onProgress } = {}) {
  const root = new TransformNode('tuneles', scene);
  const look = createLook(scene, TUNELES_WATER);
  look.whileEnabled(() => root.isEnabled());
  const [site, places, coast] = await Promise.all([
    loadPack(`${BASE}models/tuneles.bin`, onProgress),
    fetch(`${BASE}models/tuneles-places.json`).then((r) => r.json()),
    loadPack(`${BASE}models/coast.bin`),
  ]);

  const rock = rockMaterial(look);
  const ground = [];
  for (const name of site.names.filter((n) => n.startsWith('site-'))) {
    const m = new Mesh(name, scene);
    const { data } = site.get(name);
    joinShore(data);
    data.applyToMesh(m);
    m.material = rock;
    m.parent = root;
    m.isPickable = false;
    ground.push(m);
  }
  const shore = buildShore(scene, look, coast, root);
  const surface = buildSurface(scene, look, { radius: 1750 });
  surface.dome.parent = root;
  surface.sea.parent = root;

  // Where you can swim: the open water, a metre or more from the rock, at the height that puts the eyes of someone
  // 1.6 m tall just under the surface (face down in the water, as you snorkel).
  const swim = new Mesh('tuneles-swim', scene);
  swimFloor(site).applyToMesh(swim);
  swim.position.y = SNORKEL_EYE - 1.6;
  swim.visibility = 0;
  swim.parent = root;
  const g = places.grid;
  /** The bottom's height at x, z, or null on the lava. */
  const bedAt = (x, z) => {
    const i = Math.round((z - g.z0) / g.step), j = Math.round((x - g.x0) / g.step);
    if (i < 0 || j < 0 || i >= g.nz || j >= g.nx) return null;
    const b = g.bed[i * g.nx + j];
    return b > 5 ? null : b;
  };

  const birds = nestingPair(scene, look, ground, root, animalPack.integument);
  const plants = buildPlants(scene, look, { ...places, bedAt, ground }, root);
  const animals = createAnimals(scene, animalPack, look);
  const life = tunelesLife(scene, animals, { ...places, bedAt, perch: plants.perch }, root);
  const casters = [...life.swimmers, ...life.eagles.map(a => a.node), life.sealion.node];
  const poses = new Float32Array(casters.length*4);
  // Urchins and sea stars on the lava where the tour goes.
  const centres = [{ x: places.start.x, z: places.start.z, r: 35 }, { x: 21, z: -23, r: 14 },
    ...life.grazers.map((a) => ({ x: a.node.position.x, z: a.node.position.z, r: 8 }))];
  tunelesBedLife(scene, look, root, ground, centres, bedAt);
  // The turtles graze patches of algal turf on exposed basalt.
  rock.setArray3('grazing', life.grazers.flatMap(a => a.node.position.asArray()));
  look.state.coast = coastlineMap(scene, ground, life, [...places.cacti, ...plants.scrub]);
  look.apply();

  const start = places.start;
  return {
    root,
    look,
    ground,
    swim,
    places,
    animals,
    life,
    plants,
    birds,
    bedAt,
    start: new Vector3(start.x, SNORKEL_EYE, start.z),
    show(on) { root.setEnabled(on); },
    update(dt, eye) {
      shore.update(eye);
      animals.tick(dt);
      life.update(dt, eye);
      for (let i=0; i<casters.length; i++) {
        casters[i].position.toArray(poses,4*i);
        poses[4*i+3] = casters[i].rotation.y;
      }
      rock.setArray4('swimmer',poses);
    },
  };
}

/** The swim floor from the site pack's water cells (a mesh at y = 0, moved by the caller). */
function swimFloor(site) {
  const e = site.index['swim'];
  if (e) return site.get('swim').data;
  const d = new VertexData();
  d.positions = [-200, 0, -200, 200, 0, -200, 200, 0, 200, -200, 0, 200];
  d.indices = [0, 2, 1, 0, 3, 2];
  d.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  return d;
}


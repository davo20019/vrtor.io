// The Antechamber's contents where they lay, as the 1:10 plan of Hall and Hauser (Griffith Institute, Carter MSS
// i.G.11) draws them and Harry Burton photographed them in 1922-23; sizes from Carter's object cards (Griffith
// Institute transcriptions), cross-checked with the Cairo catalogue figures where those exist. Plan coordinates are
// (E, N): metres east of the west wall and north of the south wall, which are this scene's x and z.
//
// The objects themselves are measured replicas built in Blender (assets-src/tut/*/, loaded by replicas.js). This file
// keeps the food boxes under the cow couch, where you can't walk, and what the captions say.
import { MeshBuilder, TransformNode } from '@babylonjs/core';
import { Builder, box, noise3, pillow, torus } from './geo.js';
import { ROOM } from './plan.js';

const deg = (d) => (d * Math.PI) / 180;

export function buildFurniture(scene, mats) {
  const F = new Builder();
  const labels = [];  // what the captions say, and where
  const blockers = []; // footprints for walking: [x0, z0, x1, z1]
  const nodes = [];
  const node = (x, y, z, ry = 0, parent = null, rx = 0, rz = 0) => {
    const n = new TransformNode('n', scene);
    if (parent) n.parent = parent;
    n.position.set(x, y, z); n.rotation.set(rx, ry, rz);
    n.computeWorldMatrix(true);
    nodes.push(n);
    return n;
  };
  /** Bake `mesh` into the `key` part, placed in `parent`'s frame. */
  const put = (key, mesh, parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tile = 0) => {
    mesh.parent = parent; mesh.position.set(x, y, z);
    if (!mesh.rotationQuaternion) mesh.rotation.set(rx, ry, rz);
    F.absorb(key, mesh, tile);
  };
  const label = (x, y, z, title, en, h = 0.6) => labels.push({ x, y, z, h, title, en });

  couches(scene, F, node, put, label, blockers);
  statues(scene, F, node, put, label, blockers);
  chariots(scene, F, node, put, label, blockers);
  smalls(scene, F, node, put, label, blockers);

  const meshes = F.build(scene, mats, 'f');
  nodes.forEach((n) => n.dispose());
  return { meshes: Object.values(meshes), labels, blockers };
}

// ------------------------------------------------------------------------------------------------ the three couches
// Card 35 (lion), 73 (cow, Mehet-weret), 137 (hippopotamus, Ammut). Each comes apart in four: two animal sides, a bed
// that hooks on, and an open pedestal coated with black resin. Heads to the north. The bodies' tops stand about 0.98 m
// up: the cards give the tail tops (lion 157, tail rising 58 above the body; cow 144, tail 45.8 above it), and the
// hippopotamus's withers 105. Beds 181 long, 91.5 wide (card 35), "curved to receive occupant", with a foot panel 43
// high bearing djed and tyet signs.
// The couches, the statues and the chariots are measured replicas, built in Blender from Burton's photographs and the
// cards (assets-src/tut/couches, statues, chariots) and loaded as models (replicas.js). Here: where you can't walk,
// and the words beside them. The beds' tops sag from 0.995 m at the ends to 0.945 m in the middle.
const BODY = 0.955;

function couches(scene, F, node, put, label, blockers) {
  // The animals overhang their pedestals: hippopotamus N 0.63 to 2.98, cow 3.00 to 5.22 (horns to E 1.44), lion 5.22 to 7.46.
  blockers.push([0, 0.6, 1.4, 7.46]);
  label(1.25, 1.2, 1.8, 'Couch with hippopotamus heads (Carter 137)', 'The southernmost of the three gilded couches: hippopotamus heads with ivory teeth and a red tongue, a crocodile tail. 1.34 m high, 2.36 m long. Under its head end, wrapped in linen, the golden throne.');
  label(1.25, 1.4, 4.0, 'Couch with cow heads (Carter 73)', 'The cow of the sky, Mehet-weret, gold spotted with blue trefoils, a sun disc between her horns. Under it, 48 white boxes of food for the king. Carter saw it straight ahead through the hole.');
  label(1.25, 1.2, 6.2, 'Couch with lion heads (Carter 35)', 'Lionesses with crystal eyes and blue glass tear marks. 1.56 m high at the tail. Piled on it, an ebony bed with bows and staves; under it, chests and two black shrines.');
}

function statues(scene, F, node, put, label, blockers) {
  for (const s of [{ x: 0.835, z: 7.54 }, { x: 3.0, z: 7.615 }]) blockers.push([s.x - 0.55, s.z - 0.32, s.x + 0.55, ROOM.l]);
  label(0.84, 1.6, 7.4, 'The king as guardian (Carter 29)', 'One of two life-size figures of the king in black and gold at the Burial Chamber door: wood coated with black resin, gilded headdress, collar, kilt and sandals, a mace and a staff. 1.90 m with its base.');
  label(2.96, 1.6, 7.45, 'The king as guardian (Carter 22)', 'Its twin across the doorway, wearing the nemes headdress. Carter: "facing each other like sentinels, gold kilted, gold sandalled, armed with mace and staff".');
}

function chariots(scene, F, node, put, label, blockers) {
  blockers.push([1.3, 0, ROOM.w, 3.45]);
  label(2.5, 1.2, 2.6, 'Four chariots (Carter 120, 121, 122, 161)', 'Taken apart to get them down the passage: axles sawn in two, wheels stacked, bodies overturned by the robbers. Two are gilded state chariots. Wheels 94 to 97 cm across, six spokes each.', 0.9);
}

// ------------------------------------------------------------------------------------------------ everything else
function smalls(scene, F, node, put, label, blockers) {
  const at = (x, z, yaw = 0, y = 0) => node(x, y, z, deg(yaw));

  // ---- Under the cow couch: 48 white ovoid boxes of food (62), on a reed mat, four layers (plan N 3.25-4.85, E 0.2-1.15).
  put('reed', box(scene, 1.1, 0.01, 1.65), at(0.675, 4.05), 0, 0.005, 0);
  // In Burton 009 and 027 they are flat oval cases about 26 cm across the front and 18 high, lying in rows, four or five
  // high; the plan's bottom layer is two across and six or seven along. 48 in all.
  let k = 0;
  for (let layer = 0; layer < 4 && k < 48; layer++) {
    for (let row = 0; row < 6 + (layer === 0 ? 1 : 0) && k < 48; row++) for (let col = 0; col < 2 && k < 48; col++) {
      const x = 0.42 + col * 0.38 + (layer % 2) * 0.04 + noise3(row, layer, col + 1) * 0.03;
      const z = 3.3 + row * (layer === 0 ? 0.25 : 0.27) + (layer % 2) * 0.1 + noise3(row, layer, col + 2) * 0.03;
      if (z > 4.86) continue;
      // Not two alike, and none square to its neighbours: they were pushed in by hand.
      const sz = 1 + 0.12 * noise3(row, layer, 9);
      // Each case is two halves, base and lid, shaped round its joint of meat or trussed bird, whitewashed outside,
      // the joint between them a dark line, the halves tied together with cord across the middle.
      const L = 0.36 * sz * (1 + 0.15 * noise3(row, layer, 11)), Hh = 0.18 * sz, Wd = 0.25 * sz;
      const n0 = at(x, z, 30 * noise3(row, layer, 5));
      const n1 = node(0, 0.1 + layer * 0.175, 0, 0, n0, deg(14 * noise3(row, layer, 3)), deg(12 * noise3(row, layer, 4)));
      put('white', pillow(scene, L, Hh, Wd, 10), n1);
      const seam = torus(scene, 0.5, 0.012, 10); seam.scaling.set(L * 0.985, 0.4, Wd * 0.985);
      put('resin', seam, n1, 0, 0.004, 0);
      for (const cx of [-0.16, 0.16]) {
        const cord = torus(scene, 0.5, 0.012, 8); cord.scaling.set(Hh * 1.03, 0.5, Wd * 1.03);
        put('reed', cord, n1, cx * L, 0, 0, 0, 0, deg(90));
      }
      k++;
    }
  }

  // The floor as Burton found it: a film of dust, flakes of the rock knocked from the walls and ceiling when the
  // room was cut, and bits that came off the things themselves (gesso, wood, a few rush and linen scraps).
  for (let i = 0; i < 260; i++) {
    const x = 0.08 + (ROOM.w - 0.16) * (0.5 + 0.5 * noise3(i * 1.7, 3, 9)) , z = 0.08 + (ROOM.l - 0.16) * (0.5 + 0.5 * noise3(i * 2.3, 7, 1));
    const xx = Math.min(ROOM.w - 0.05, Math.max(0.05, x + 0.9 * noise3(i, 1, 2))), zz = Math.min(ROOM.l - 0.05, Math.max(0.05, z + 0.9 * noise3(i, 2, 3)));
    const s = 0.008 + 0.03 * Math.abs(noise3(i, 4, 4)) ** 1.5;
    const chip = MeshBuilder.CreatePolyhedron('chip', { type: i % 3 ? 1 : 2, size: 1 }, scene);
    chip.scaling.set(s, s * (0.25 + 0.2 * Math.abs(noise3(i, 5, 5))), s * (0.6 + 0.4 * Math.abs(noise3(i, 6, 6))));
    put(i % 9 === 0 ? 'wood' : i % 13 === 0 ? 'linen' : 'rubble', chip, at(xx, zz, 360 * noise3(i, 8, 8)), 0, s * 0.1, 0);
  }

  // Everything else on, under and around the couches, the east side, the north and south ends: measured replicas too
  // (assets-src/tut/objects_west, objects_east). Here only where you can't walk.
  blockers.push([1.3, 4.95, 1.75, 6.45], [1.3, 2.2, 1.85, 4.98], [3.0, 6.0, ROOM.w, 7.2], [2.1, 6.6, 2.95, 7.45]);

  label(3.78, 0.3, 4.32, 'The wishing cup (Carter 14)', 'A lotus-shaped cup of translucent calcite, 18 cm high and 30 across its handles, lying on the very threshold. Carter: "we had to step over it".', 0.4);
  label(2.52, 0.7, 7.03, 'The painted chest (Carter 21)', 'Wood covered in gesso and painted: the king in his chariot hunting lions and desert game on the lid, routing Nubians and Syrians on the sides. 61 by 43 cm, 44 high.', 0.5);
  label(0.72, 0.8, 0.45, 'The little golden shrine (Carter 108)', 'Wood and gesso covered with embossed sheet gold, 50.5 cm high, its double doors closed with ebony bolts, standing on a sled.', 0.5);
  label(1.75, 0.9, 0.45, 'A figure of the king (Carter 116)', 'A wooden torso of the king, painted with a white shirt and a yellow flat-topped crown. Carter saw it "peeping from behind" the chariots.', 0.5);
  label(0.0, 0.5, 1.42, 'The Annexe door (Carter 171)', 'Low in the wall under the hippopotamus couch, a robbers\' hole that was never mended. Through it, another small room crammed with things. Carter saw it on 27 November.', 0.5);
  label(1.83, 1.2, 7.86, 'The sealed door (Carter 28)', 'The wall between the statues is only a partition, plastered over the blocking and stamped with 151 seals. Low on the right, a patch: robbers broke through here and it was filled and sealed again. Beyond it, the Burial Chamber, opened on 17 February 1923.', 0.9);
  label(0.6, 0.6, 4.0, 'Boxes of food (Carter 62)', '48 oval wooden boxes of food, painted white outside and coated with black resin inside, stacked on a reed mat under the cow couch.', 0.5);
}

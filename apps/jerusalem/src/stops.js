// The seven moments of the week, each at its own hour (sky.json): where you stand, who is there, what lies about, and
// the words of the gospels for it (World English Bible, public domain).
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';
import { OLIVES_ROAD, PILGRIM_ROAD, PLACES, PLATFORM, LEVEL, C, T, TYAW } from './site.js';
import { CROWD } from './people.js';
import { seeded } from './builder.js';

export const STOPS = [
  {
    key: 'palm', label: 'Mount of Olives road', title: 'Sunday: down the Mount of Olives',
    body: 'Sunday afternoon, on the road from Bethphage. Ahead is the city, and the Temple shining across the Kidron valley. The crowd spreads their mantles and cut branches on the road in front of him.',
    verse: 'As he was now getting near, at the descent of the Mount of Olives, the whole multitude of the disciples began to rejoice and praise God with a loud voice... When he came near, he saw the city and wept over it.', ref: 'Luke 19:37, 41',
  },
  {
    key: 'temple', label: 'Royal Stoa', title: 'Monday: the Royal Stoa',
    body: 'The long hall on the south side of the Temple Mount, 162 columns in four rows. Pilgrims change their coins here for the Tyrian shekels the Temple accepts, and buy doves for the offerings.',
    verse: 'Jesus entered into the temple and began to throw out those who sold and those who bought in the temple, and overthrew the money changers’ tables and the seats of those who sold the doves.', ref: 'Mark 11:15',
  },
  {
    key: 'siloam', label: 'Pool of Siloam', title: 'The Pool of Siloam',
    body: 'At the south end of the city, where the water of the Gihon spring comes out of Hezekiah’s tunnel. From here pilgrims climbed the new stepped street, about 600 m, up to the Temple.',
    verse: '“Go, wash in the pool of Siloam” (which means “Sent”). So he went away, washed, and came back seeing.', ref: 'John 9:7',
  },
  {
    key: 'upper', label: 'The upper room', title: 'Thursday night: the upper room',
    body: 'A guest room upstairs in a house of the Upper City, lit by oil lamps. They lie on their left elbows round low tables, as people did at a feast. Nobody knows which house it was.',
    verse: 'As they were eating, Jesus took bread, and when he had blessed it, he broke it and gave to them, and said, “Take, eat. This is my body.”', ref: 'Mark 14:22',
    more: 'Leonardo painted this meal in /cena.',
  },
  {
    key: 'gethsemane', label: 'Gethsemane', title: 'Thursday night: Gethsemane',
    body: 'An olive grove at the foot of the Mount of Olives, by an oil press. Passover’s full moon is high; across the valley the city is still awake. Three disciples have fallen asleep.',
    verse: 'He was withdrawn from them about a stone’s throw, and he knelt down and prayed, saying, “Father, if you are willing, remove this cup from me. Nevertheless, not my will, but yours, be done.”', ref: 'Luke 22:41-42',
  },
  {
    key: 'burial', label: 'Golgotha and the tomb', title: 'Friday evening: the burial',
    body: 'Outside the city wall, in an old quarry with gardens. The crosses are empty. The sun has just set and the Sabbath begins at nightfall. Over the Mount of Olives the full moon rises with the earth’s shadow on its edge: a partial eclipse, by the astronomers’ reckoning for 3 April AD 33.',
    verse: 'So they took Jesus’ body, and bound it in linen cloths with the spices, as the custom of the Jews is to bury. Now in the place where he was crucified there was a garden. In the garden was a new tomb...', ref: 'John 19:40-41',
  },
  {
    key: 'dawn', label: 'The empty tomb', title: 'Sunday at dawn: the tomb',
    body: 'Before sunrise on the first day of the week. The stone has been rolled away. Stoop and go in.',
    verse: 'He saw the linen cloths lying, and the cloth that had been on his head, not lying with the linen cloths, but rolled up in a place by itself.', ref: 'John 20:6-7',
  },
];

const len = (a) => Math.hypot(a[0], a[1]);
// The bier's origin over the ground, so its poles come to the bearers' hands (measured on the built figures).
const BIER_Y = 0.37;   // poles 0.39 m over the bier's base, the bearers' hands 0.76 m over the ground
const along = (pts) => { const S = [0]; for (let k = 1; k < pts.length; k++) S.push(S[k - 1] + len([pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]])); return S; };
/** The point at arc length s along a polyline, and the way it runs there. */
function pointAt(pts, S, s) {
  s = Math.max(0, Math.min(S[S.length - 1] - 0.01, s));
  let k = 1; while (S[k] < s) k++;
  const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = S[k] - S[k - 1], t = (s - S[k - 1]) / L;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / L, dz: (bz - az) / L };
}

export function buildStops(scene, w) {
  const rnd = seeded(91), at = w.ground, floor = w.floorAt;
  const props = {}, people = {}, spots = {};
  const matCache = new Map();
  const mat = (hex, { emissive = null, spec = 0 } = {}) => {
    const key = `${hex}|${emissive}`;
    if (!matCache.has(key)) { const m = new StandardMaterial(`prop-${hex}`, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(spec, spec, spec); if (emissive) m.emissiveColor = Color3.FromHexString(emissive); matCache.set(key, m); }
    return matCache.get(key);
  };
  const bag = () => { const list = []; return { list, add(m, material) { m.material = material; list.push(m); return m; } }; };
  const finish = (b) => {
    const byMat = new Map(), out = [];
    for (const m of b.list) {
      if (m.thinInstanceCount) { m.isPickable = false; m.setEnabled(false); w.addCaster?.(m); out.push(m); continue; }
      if (!byMat.has(m.material)) byMat.set(m.material, []); byMat.get(m.material).push(m);
    }
    for (const list of byMat.values()) { const m = Mesh.MergeMeshes(list, true, true); m.isPickable = false; m.freezeWorldMatrix(); m.receiveShadows = true; m.setEnabled(false); w.addCaster?.(m); out.push(m); }
    return out;
  };
  const yawTo = (dx, dz) => Math.atan2(dx, dz);
  // One material for things of many colours: the colour goes into the mesh, so they merge into one draw.
  const tint = (m, hex) => { const c = Color3.FromHexString(hex), n = m.getTotalVertices(), col = new Float32Array(n * 4); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, 1], i * 4); m.setVerticesData('color', col); };
  const pick = () => CROWD[Math.floor(rnd() * CROWD.length)];
  const PALM = ['man4', 'man7', 'woman2', 'woman4', 'boy', 'girl'];

  // ---------------------------------------------------------------- 1 Palm Sunday
  {
    const pts = OLIVES_ROAD, S = along(pts);
    // Jesus where the road comes over the shoulder by Dominus Flevit and the whole city comes into view.
    let sJ = 0, best = Infinity;
    for (let s = 0; s < S[S.length - 1]; s += 2) { const p = pointAt(pts, S, s), d = len([p.x - PLACES.dominusFlevit[0], p.z - PLACES.dominusFlevit[1]]); if (d < best) { best = d; sJ = s; } }
    const J = pointAt(pts, S, sJ), list = [], b = bag();
    const yawJ = yawTo(J.dx, J.dz);
    // The colt (Mark 11:2), a mantle folded over its back, Jesus sitting on it. The seat is the top of the folded
    // mantle, 1.22 m over the ground and 0.2 m ahead of the colt's middle (from the people pipeline's manifest).
    const gJ = at(J.x, J.z);
    list.push({ fig: 'colt', pose: 'stand', x: J.x, y: gJ, z: J.z, yaw: yawJ });
    list.push({ fig: 'jesus', pose: 'ride', x: J.x + Math.sin(yawJ) * 0.2, y: gJ + 1.221, z: J.z + Math.cos(yawJ) * 0.2, yaw: yawJ, lift: 0, jesus: true });
    // Two laying their mantles on the road in front of him (Mark 11:8).
    for (const [s, o, fig] of [[4.5, -0.8, 'man5'], [7, 0.9, 'man5']]) { const p = pointAt(pts, S, sJ + s), x = p.x + p.dz * o, z = p.z - p.dx * o; list.push({ fig, pose: 'spread', x, y: at(x, z), z, yaw: yawTo(-p.dx, -p.dz) }); }
    // Mantles spread on the road in front, and cut branches.
    const fronds = { m: new Float32Array(120 * 16), n: 0 };
    const cloths = ['#a08460', '#68503a', '#b8a684', '#8a827a', '#843a2c', '#3c4a62', '#cec0a0'];
    for (let s = sJ + 2; s < sJ + 55; s += 1.3 + rnd() * 1.4) {
      const p = pointAt(pts, S, s), o = (rnd() - 0.5) * 2.2, x = p.x + p.dz * o, z = p.z - p.dx * o;
      if (rnd() < 0.55) { const m = b.add(MeshBuilder.CreateBox('mantle', { width: 1.0 + rnd() * 0.4, height: 0.03, depth: 1.4 + rnd() * 0.4 }, scene), mat('#ffffff')); tint(m, cloths[Math.floor(rnd() * cloths.length)]); m.rotation.y = yawTo(p.dx, p.dz) + (rnd() - 0.5) * 0.8; m.position.set(x, at(x, z) + 0.04, z); }
      else Matrix.Compose(new Vector3(1, 1, 1), Quaternion.FromEulerAngles(Math.PI / 2 - 0.05, rnd() * 6.28, 0), new Vector3(x, at(x, z) + 0.06, z)).copyToArray(fronds.m, fronds.n++ * 16);
    }
    // The crowd: those who go in front and those who follow (Mark 11:9), along the road and up the banks.
    const person = (s, off, faceBack = false, pose = 'walk') => {
      const p = pointAt(pts, S, s), x = p.x + p.dz * off, z = p.z - p.dx * off;
      const yaw = yawTo(p.dx, p.dz) + (faceBack ? Math.PI : 0) + (rnd() - 0.5) * 0.9;
      // Many with a palm branch held up (John 12:13): those figures are built holding one.
      const palm = pose === 'walk' && rnd() < 0.45;
      list.push({ fig: palm ? PALM[Math.floor(rnd() * PALM.length)] : pick(), pose: palm ? 'wave' : pose, x, y: at(x, z), z, yaw });
    };
    for (let k = 0; k < 46; k++) person(sJ + 3 + rnd() * 60, (rnd() - 0.5) * 9, rnd() < 0.3);
    for (let k = 0; k < 30; k++) person(sJ - 4 - rnd() * 30, (rnd() < 0.5 ? -1 : 1) * (2.2 + rnd() * 4));
    for (let k = 0; k < 12; k++) person(sJ - 2 + rnd() * 40, (rnd() < 0.5 ? -1 : 1) * (5 + rnd() * 6), false, rnd() < 0.5 ? 'watch' : 'stand');
    // Two disciples walk beside the donkey.
    for (const s of [-1, 1]) { const x = J.x + J.dz * s * 0.9 - J.dx * 0.3, z = J.z - J.dx * s * 0.9 - J.dz * 0.3; list.push({ fig: s > 0 ? 'man4' : 'man2', pose: 'walk', x, y: at(x, z), z, yaw: yawJ }); }
    { const f = palmFrond(scene); f.thinInstanceSetBuffer('matrix', fronds.m.slice(0, fronds.n * 16), 16, true); f.thinInstanceRefreshBoundingInfo(false); b.list.push(f); }
    const V = pointAt(pts, S, sJ - 11);
    { const [tx, tz] = T(40, 0), sx = V.x + V.dz * 1.2, sz = V.z - V.dx * 1.2, a1 = Math.atan2(J.x - sx, J.z - sz), a2 = Math.atan2(tx - sx, tz - sz);
      // Facing between him and the Temple, so both are in view.
      let da = a2 - a1; da = Math.atan2(Math.sin(da), Math.cos(da)); const a = a1 + da * 0.45;
      spots.palm = { stand: [sx, sz], look: [sx + Math.sin(a) * 100, sz + Math.cos(a) * 100, -9] }; }
    props.palm = finish(b); people.palm = list;
    w.walkBlock?.('palm', J);
  }

  // ---------------------------------------------------------------- 2 The Royal Stoa's market
  {
    const { sw, se } = PLATFORM, b = bag(), list = [];
    const d = [se[0] - sw[0], se[1] - sw[1]], L = len(d), u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];   // n: north, into the court
    const P = (t, r) => [sw[0] + u[0] * t + n[0] * r, sw[1] + u[1] * t + n[1] * r];
    const y = LEVEL.court, yaw = Math.atan2(u[0], u[1]);
    const wood = mat('#6a4a30'), coin = mat('#b89a5a', { spec: 0.4 }), wicker = mat('#a08850'), dove = mat('#d8d4cc');
    // Money changers' tables (est.: about 1.2 x 0.6 m, 0.8 m high like the stone tables found in the Upper City), stools.
    const tables = [];
    for (let k = 0; k < 7; k++) tables.push(P(150 + k * 9, 20 + (k % 2) * 3.5));
    tables.forEach(([x, z], k) => {
      const over = k === 3;     // one already overturned
      const top = b.add(MeshBuilder.CreateBox('table', { width: 1.25, height: 0.06, depth: 0.62 }, scene), wood);
      top.rotation.set(over ? Math.PI / 2.2 : 0, yaw, 0); top.position.set(x, y + (over ? 0.32 : 0.78), z);
      for (const [a, c] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) if (!over) { const lg = b.add(MeshBuilder.CreateBox('leg', { width: 0.06, height: 0.75, depth: 0.06 }, scene), wood); lg.rotation.y = yaw; lg.position.set(x + u[0] * a + n[0] * c, y + 0.375, z + u[1] * a + n[1] * c); }
      for (let c = 0; c < (over ? 22 : 6); c++) {
        const cx = x + (rnd() - 0.5) * (over ? 3 : 0.9), cz = z + (rnd() - 0.5) * (over ? 3 : 0.4);
        const s = b.add(MeshBuilder.CreateCylinder('coins', { diameter: 0.024, height: over ? 0.003 : 0.01 + rnd() * 0.04, tessellation: 8 }, scene), coin);
        s.position.set(cx, over ? y + 0.003 : y + 0.81 + 0.02, cz);
      }
      const stool = b.add(MeshBuilder.CreateBox('stool', { width: 0.4, height: 0.42, depth: 0.4 }, scene), wood);
      // The stool 0.41 m high (the seated figures' seat height), close enough for the hands to rest on the table.
      stool.scaling.y = 0.41 / 0.42; stool.position.set(x - n[0] * 0.72, y + (over ? 0.2 : 0.205), z - n[1] * 0.72); if (over) stool.rotation.z = Math.PI / 2;
      if (!over) list.push({ fig: ['man3', 'man6'][k % 2], pose: 'sell', x: x - n[0] * 0.72, y, z: z - n[1] * 0.72, yaw: Math.atan2(n[0], n[1]) });
      w.grid.blockDisc(x, z, 0.8, 8);
    });
    // Dove sellers: wicker cages stacked by the columns, doves in them and on them.
    for (let k = 0; k < 5; k++) {
      const [x, z] = P(158 + k * 11, 30.5);
      for (let j = 0; j < 4; j++) { const cg = b.add(MeshBuilder.CreateBox('cage', { width: 0.6, height: 0.35, depth: 0.42 }, scene), wicker); cg.rotation.y = yaw + (rnd() - 0.5) * 0.2; cg.position.set(x + (j % 2) * 0.62 * u[0], y + 0.175 + Math.floor(j / 2) * 0.36, z + (j % 2) * 0.62 * u[1]); }
      for (let j = 0; j < 5; j++) { const dv = b.add(MeshBuilder.CreateSphere('dove', { diameterX: 0.12, diameterY: 0.11, diameterZ: 0.22, segments: 6 }, scene), dove); dv.rotation.y = rnd() * 6; dv.position.set(x + (rnd() - 0.2) * 0.8, y + 0.78, z + (rnd() - 0.5) * 0.4); }
      if (k !== 2) list.push({ fig: k % 2 ? 'woman3' : 'man5', pose: 'stand', x: x - n[0] * 0.8, y, z: z - n[1] * 0.8, yaw: Math.atan2(n[0], n[1]) });
      w.grid.blockDisc(x + u[0] * 0.3, z + u[1] * 0.3, 0.8, 8);
    }
    // Pilgrims.
    const [vx0, vz0] = P(163.5, 16.6);
    for (let k = 0; k < 70; k++) {
      const t = 120 + rnd() * 120, r = 6 + rnd() * 58, [x, z] = P(t, r);
      if (Math.hypot(x - vx0, z - vz0) < 3.5) continue;
      list.push({ fig: pick(), pose: 'walk', x, y, z, yaw: rnd() * 6.28 });
    }
    const [vx, vz] = P(163.5, 16.6), [lx, lz] = P(196, 27);   // in the nave, between the rows
    spots.temple = { stand: [vx, vz], look: [lx, lz, 0] };
    props.temple = finish(b); people.temple = list;
  }

  // ---------------------------------------------------------------- 3 Siloam
  {
    const b = bag(), list = [], ring = w.siloam;
    const [nw, ne] = [PLACES.siloamNW, PLACES.siloamNE];
    for (let k = 0; k < 26; k++) {
      const t = rnd(), s = rnd(), x = nw[0] + (ne[0] - nw[0]) * t + (PLACES.siloamSW[0] - nw[0]) * s * 0.8, z = nw[1] + (ne[1] - nw[1]) * t + (PLACES.siloamSW[1] - nw[1]) * s * 0.8;
      const y = floor(x, z);
      if (Number.isNaN(y)) continue;
      list.push({ fig: pick(), pose: rnd() < 0.3 ? 'kneel' : 'stand', x, y, z, yaw: rnd() * 6.28 });
    }
    const S = along(PILGRIM_ROAD);
    for (let k = 0; k < 40; k++) {
      const p = pointAt(PILGRIM_ROAD, S, 15 + rnd() * 400), o = (rnd() - 0.5) * 6, x = p.x + p.dz * o, z = p.z - p.dx * o, y = floor(x, z);
      if (Number.isNaN(y)) continue;
      list.push({ fig: pick(), pose: 'walk', x, y, z, yaw: Math.atan2(p.dx, p.dz) + (rnd() < 0.3 ? Math.PI : 0) + (rnd() - 0.5) * 0.4 });
    }
    const p0 = pointAt(PILGRIM_ROAD, S, 2), q = pointAt(PILGRIM_ROAD, S, 200);
    // On the pool's south steps, looking north across the water to where the road starts its climb to the Temple.
    { const mid = (a, c) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const sMid = mid(PLACES.siloamSE, PLACES.siloamSW), nMid = mid(PLACES.siloamNW, PLACES.siloamNE), d = [nMid[0] - sMid[0], nMid[1] - sMid[1]], L = Math.hypot(...d);
      spots.siloam = { stand: [sMid[0] + (d[0] / L) * 2.2, sMid[1] + (d[1] / L) * 2.2], look: [q.x, q.z, 4] }; }
    void ring; props.siloam = finish(b); people.siloam = list;
  }

  // ---------------------------------------------------------------- 4 The upper room
  {
    const r = w.upper, list = [];
    // Jesus near the north end of the west couch, the beloved disciple at his breast (John 13:23).
    const order = ['man1', 'man4', 'jesus', 'man2', 'man3', 'man5', 'man6', 'man7', 'man1', 'man5', 'man3', 'man2', 'man6'];
    r.places.forEach((p, k) => {
      const fig = order[k] ?? 'man1';
      const jesus = fig === 'jesus';
      list.push({ fig, pose: 'recline', x: p.x, y: p.y, z: p.z, yaw: p.yaw + (p.couch === 'west' ? 0 : 0.35 * (p.couch === 'north' ? 1 : -1)), jesus });
    });
    spots.upper = { stand: r.stand, look: [...r.look, -0.7], y: w.upper.floor };
    props.upper = []; people.upper = list;
  }

  // ---------------------------------------------------------------- 5 Gethsemane
  {
    const [gx, gz] = PLACES.allNations, list = [];
    // Jesus a stone's throw (est. 25 m) down the slope from the three, facing the city across the valley.
    const jx = gx + 6, jz = gz + 4, yawJ = yawTo(-1, 0.1);
    list.push({ fig: 'jesus', pose: 'pray', x: jx, y: at(jx, jz), z: jz, yaw: yawJ, jesus: true });
    for (const [fig, dx, dz, pose, yaw] of [['man2', 19, 3, 'sleep', 0.3], ['man5', 21, 6.5, 'lie', 2.1], ['man6', 18, 8.5, 'lie', -1.4]]) list.push({ fig, pose, x: jx + dx, y: at(jx + dx, jz + dz), z: jz + dz, yaw });
    // Behind the three, a stone's throw from him (Luke 22:41), the city across the Kidron beyond.
    { const sx = jx + 28, sz = jz + 4.5; spots.gethsemane = { stand: [sx, sz], look: [jx, jz, (at(jx, jz) - at(sx, sz)) * 0.6 - 0.6] }; }
    // One asleep sitting with his back to a boulder.
    { const b = bag(), r = b.add(MeshBuilder.CreateSphere('boulder', { diameterX: 0.9, diameterY: 0.7, diameterZ: 0.6, segments: 6 }, scene), mat('#8a8274'));
      const x = jx + 19 - Math.sin(0.3) * 0.5, z = jz + 3 - Math.cos(0.3) * 0.5; r.rotation.y = 0.3; r.position.set(x, at(x, z) + 0.25, z);
      props.gethsemane = finish(b); }
    people.gethsemane = list;
  }

  // ---------------------------------------------------------------- 6 The burial
  {
    const t = w.golgotha.tomb, g = w.golgotha.rock, b = bag(), list = [];
    // Joseph of Arimathea and Nicodemus with two helpers carry the body, wound in linen with the spices, from the rock
    // to the tomb; the women watch.
    const dx = t.door[0] + 6 - g.x, dz = t.door[1] - g.z, L = len([dx, dz]), ux = dx / L, uz = dz / L;
    const m = [g.x + ux * L * 0.55, g.z + uz * L * 0.55], yaw = yawTo(ux, uz), y = at(...m);
    // The body on a bier with two poles (2.7 m), one bearer at each end between the poles; Nicodemus and a helper beside.
    list.push({ fig: 'burial', pose: 'bier', x: m[0], y: y + BIER_Y, z: m[1], yaw, lift: 0 });
    for (const [f, fig, pose] of [[1.45, 'man3', 'carry'], [-1.45, 'man8', 'carry_back']]) { const x = m[0] + ux * f, z = m[1] + uz * f; list.push({ fig, pose, x, y: at(x, z), z, yaw }); }
    for (const [f, s, fig] of [[0.2, 0.95, 'man6'], [-0.5, -0.95, 'man2']]) { const x = m[0] + ux * f + uz * s, z = m[1] + uz * f - ux * s; list.push({ fig, pose: 'walk', x, y: at(x, z), z, yaw }); }
    // Mary Magdalene and the other Mary, watching from a little way off where the tomb is (Mark 15:47; Matt 27:61).
    for (const [fig, ox, oz] of [['woman1', -2.5, 7.5], ['woman2', -1.4, 8.3]]) { const x = m[0] + ox, z = m[1] + oz; list.push({ fig, pose: 'watch', x, y: at(x, z), z, yaw: yawTo(t.door[0] - x, t.door[1] - z) }); }
    // The spices: two jars and a basket by the door.
    const jar = mat('#9a5a3a');
    for (const [a, c] of [[1.8, 1.3], [2.2, 1.0]]) { const j = b.add(MeshBuilder.CreateCylinder('jar', { diameterTop: 0.18, diameterBottom: 0.22, height: 0.5, tessellation: 12 }, scene), jar); j.position.set(t.door[0] + a, t.floor + 0.25, t.door[1] + c); }
    // From the path below the rock: the bearers coming toward the tomb, the women beyond, the tomb's door to the left.
    { const sx = m[0] + ux * -2.5 + uz * 4.5, sz = m[1] + uz * -2.5 - ux * 4.5; spots.burial = { stand: [sx, sz], look: [m[0] * 0.7 + t.door[0] * 0.3, m[1] * 0.7 + t.door[1] * 0.3, -0.9] }; }

    props.burial = finish(b); people.burial = list;
  }

  // ---------------------------------------------------------------- 7 Sunday dawn
  {
    const t = w.golgotha.tomb, b = bag();
    // The linen cloths lying where the body lay, the head end at the bench's far end (-x), and the head cloth rolled up
    // in a place by itself (John 20:7).
    const { x0, x1, z } = t.bench;
    const dawn = [{ fig: 'burial', pose: 'cloths', x: (x0 + x1) / 2 + 0.1, y: t.benchTop, z, yaw: -Math.PI / 2, lift: 0 },
      { fig: 'burial', pose: 'headcloth', x: x0 + 0.2, y: t.benchTop, z: z + 0.12, yaw: 0.3, lift: 0 }];
    // Inside, as Peter went in after stooping to look (John 20:5-7): the cloths on the bench, the door behind you.
    spots.dawn = { stand: [t.door[0] - 1.1, t.door[1] - 0.75], look: [(x0 + x1) / 2, z, -1.1], y: t.floor };
    props.dawn = finish(b); people.dawn = dawn;
  }
  return { STOPS, props, people, spots };
}

/** A date-palm frond as cut (about 1.7 m): the stalk, and narrow leaflets in pairs, bending over at the tip. Its base is
 *  at the origin, held upright (+y). */
function palmFrond(scene) {
  const p = [], idx = [], L = 1.7, n = 16;
  const spine = (t) => [0, L * t - 0.25 * t * t * t * L * 0.4, 0.35 * t * t];      // bending forward toward the top
  const quad = (a, b, c, d) => { const k = p.length / 3; p.push(...a, ...b, ...c, ...d); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  // The stalk: a thin flat strip.
  for (let i = 0; i < 8; i++) { const a = spine(i / 8), c = spine((i + 1) / 8), w = 0.02 * (1 - i / 10); quad([a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [c[0] + w, c[1], c[2]], [c[0] - w, c[1], c[2]]); }
  // The leaflets, 0.35 to 0.5 m, about 2 cm wide, angled up and out on both sides from a third of the way up.
  for (let i = 0; i < n; i++) {
    const t = 0.3 + (0.68 * i) / n, [sx, sy, sz] = spine(t), len = 0.5 - 0.25 * (i / n), w = 0.018;
    for (const side of [-1, 1]) {
      const ex = sx + side * len * 0.85, ey = sy + len * 0.45, ez = sz + 0.05;
      quad([sx, sy - w, sz], [sx, sy + w, sz], [ex, ey + w * 0.5, ez], [ex, ey - w * 0.5, ez]);
    }
  }
  const m = new Mesh('palm-frond', scene), vd = new VertexData(), nr = [];
  VertexData.ComputeNormals(p, idx, nr);
  Object.assign(vd, { positions: p, indices: idx, normals: nr }); vd.applyToMesh(m);
  const mt = new StandardMaterial('palm-frond', scene);
  mt.diffuseColor = Color3.FromHexString('#5f7237'); mt.specularColor = new Color3(0.05, 0.05, 0.05); mt.backFaceCulling = false; mt.twoSidedLighting = true;
  m.material = mt; m.isPickable = false;
  return m;
}

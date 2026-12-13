// Tenochtitlan and Tlatelolco round the precinct, and the towns round the lake: houses on blocks between canals,
// chinampas at the island's edges, a temple for each calpolli.
//
// What is measured: the island's outline (geo.js), the precinct, the palaces and Tlatelolco's temple. What is
// reconstructed: the canal grid (canals every 180 to 210 m, turned with the temple's grid, as the Nuremberg map and
// the Uppsala map show them in a regular net), the houses (one storey, flat roofs, mostly whitewashed adobe and lime;
// Díaz: "all gleaming white"), their number (about 13,000 compounds: Gómara and others wrote "60,000 houses", modern
// estimates of the people run from 60,000 to 300,000), and the calpolli temples' places.
import { Mesh, MeshBuilder, Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import { Builder } from './builder.js';
import { solidMaterial } from './shade.js';
import { GRID_TURN, ISLAND, PLACES, ROUTE, grid, inside, seeded, ungrid, xz } from './geo.js';
import { PALACES, PRECINCT, templo } from './templo.js';
import { temple } from './causeway.js';

const GROUND = 0.9;
/**
 * Tlatelolco's great temple, drawn as a smaller twin of Tenochtitlan's: Díaz counted 114 steps on it (113 on the
 * other); the size of its last stage is not known. Its plaza, in city-grid metres round it, with the market south.
 */
export const TLATELOLCO = { k: 0.85, y0: 1.5, rect: [-170, -320, 170, 160] };          // the city's blocks over the water
const CHUNK = 420;
const LOD_NEAR = 380, LOD_MID = 1500;

/** Distance from [x, z] to the polyline `line`. */
function distLine(x, z, line) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], L2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2));
    d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return d;
}
function distEdge(x, z, poly) {
  return distLine(x, z, [...poly, poly[0]]);
}

const WHITE = ['#ebe5d8', '#e6dfd0', '#efe9dc', '#e2dacb'], ADOBE = ['#b49b7c', '#a98f70', '#c0a888'], OCHRE = ['#d9c7a4', '#d2bc94'];
const ROOF = ['#d2cab8', '#c9c0ac', '#b5a891', '#a89a82'];
const DOOR = '#2b231c', TEZONTLE = '#6c4236';

/** One house compound in the current frame, footprint about w x d, its street side +z. Detailed. */
function house(b, rnd, w, d, kind) {
  const pick = (a) => a[(rnd() * a.length) | 0];
  const r = rnd();
  const wall = r < 0.68 ? pick(WHITE) : r < 0.9 ? pick(ADOBE) : pick(OCHRE);
  const roof = pick(ROOF);
  const h = 2.8 + rnd() * 0.7;
  const room = (x, z, rw, rd, hh = h) => {
    b.box(x, z, 0, hh, rw, rd, wall, { ao: [0.72, 1], top: roof });
    // A low parapet round the flat roof.
    b.tier(x, z, hh, hh + 0.35, rw, rd, rw, rd, wall, { ao: [0.95, 1], noTop: true });
  };
  if (kind === 0) {
    // A single block of rooms on the street, a yard behind.
    room(0, d / 2 - 4, w * 0.9, 7.5);
    b.box(0, d / 2 - 0.45, 0, 2.1, 1.1, 0.02, DOOR, { noTop: true, faces: [0, 0, 1, 0], ao: [0.35, 0.45] });
    b.box(0, -d / 4, 0, 1.4, w * 0.85, 0.35, wall, { ao: [0.7, 1] });
  } else if (kind === 1) {
    // L-shaped: a street wing and a side wing round a yard.
    room(0, d / 2 - 3.5, w * 0.92, 7);
    room(-w / 2 + 3.5, -1.5, 7, d - 9);
    b.box(-w * 0.2, d / 2 + 0.01, 0, 2.1, 1.1, 0.02, DOOR, { noTop: true, faces: [0, 0, 1, 0], ao: [0.35, 0.45] });
  } else if (kind === 2) {
    // Rooms round a patio (the commonest plan of a family compound).
    room(0, d / 2 - 3, w, 6); room(0, -d / 2 + 3, w, 6);
    room(-w / 2 + 3, 0, 6, d - 12); room(w / 2 - 3, 0, 6, d - 12);
    b.box(0, d / 2 + 0.01, 0, 2.2, 1.3, 0.02, DOOR, { noTop: true, faces: [0, 0, 1, 0], ao: [0.35, 0.45] });
  } else {
    // A lord's house: a stone base of tezontle, two storeys on the street side.
    b.box(0, 0, 0, 0.7, w, d, TEZONTLE, { ao: [0.6, 0.9], top: roof });
    room(0, d / 2 - 3.5, w, 7, h + 0.6);
    b.push(0, h + 0.95, d / 2 - 3.5); room(0, 0, w * 0.6, 5.5, 2.8); b.pop();
    room(-w / 2 + 3, -2.5, 6, d - 9); room(w / 2 - 3, -2.5, 6, d - 9);
    b.box(0, d / 2 + 0.01, 0.7, 2.9, 1.4, 0.02, DOOR, { noTop: true, faces: [0, 0, 1, 0], ao: [0.35, 0.45] });
  }
  return { wall, roof, h };
}

/** Lots: [x, z, yaw, w, d, kind, y, seed, platform] for every house, by area. */
function cityLots() {
  const lots = [];
  const rnd = seeded(1519);
  const island = ISLAND;
  const routeIn = ROUTE.slice(4);
  const [tx, tz] = PLACES.tlatelolco;
  const inPrecinct = (u, v, pad) => u > PRECINCT.u0 - pad && u < PRECINCT.u1 + pad && v > PRECINCT.v0 - pad && v < PRECINCT.v1 + pad;
  const inPalace = (u, v) => Object.values(PALACES).some(([pu, pv, w, d]) => Math.abs(u - pu) < w / 2 + 10 && Math.abs(v - pv) < d / 2 + 10);
  // Tlatelolco's precinct and its market.
  const [tu, tv] = ungrid(tx, tz);
  const inTlatelolco = (u, v) => Math.abs(u - tu) < 160 && v > tv - 340 && v < tv + 150;
  const bounds = island.reduce((a, [x, z]) => { const [u, v] = ungrid(x, z); return [Math.min(a[0], u), Math.min(a[1], v), Math.max(a[2], u), Math.max(a[3], v)]; }, [1e9, 1e9, -1e9, -1e9]);
  const CU = 180, CV = 210, U0 = 20, V0 = 85, CANAL = 8;
  const LW = 21, LD = 24;
  for (let cu = Math.floor((bounds[0] - U0) / CU); cu * CU + U0 < bounds[2]; cu++) {
    for (let cv = Math.floor((bounds[1] - V0) / CV); cv * CV + V0 < bounds[3]; cv++) {
      const u0 = U0 + cu * CU + CANAL / 2, u1 = U0 + (cu + 1) * CU - CANAL / 2, v0 = V0 + cv * CV + CANAL / 2, v1 = V0 + (cv + 1) * CV - CANAL / 2;
      // Lots in rows facing the block's long edges (the street and the canal), a lane down the middle.
      for (let u = u0 + LW / 2; u < u1 - LW / 2 + 1; u += LW + 1.5) {
        for (const [vv, yaw] of [...rowSpan(v0, v1, LD)]) {
          const [x, z] = grid(u, vv);
          if (!inside(x, z, island)) continue;
          if (inPrecinct(u, vv, 22) || inPalace(u, vv) || inTlatelolco(u, vv)) continue;
          if (distLine(x, z, routeIn) < 16) continue;
          const edge = distEdge(x, z, island);
          const chin = edge < 260;
          if (chin && rnd() < 0.72) { lots.push({ x, z, u, v: vv, chin: true }); continue; }
          const r = rnd();
          const kind = r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.9 ? 2 : 3;
          if (rnd() < 0.08) continue; // a garden or an empty lot
          lots.push({ x, z, u, v: vv, yaw: GRID_TURN + yaw, w: LW - rnd() * 3, d: LD - rnd() * 3, kind, y: GROUND, seed: (rnd() * 1e9) | 0 });
        }
      }
      lots.push({ block: true, u0, u1, v0, v1 });
    }
  }
  return lots;
}
function* rowSpan(v0, v1, LD) {
  // Two rows: one facing south (yaw π), one facing north (yaw 0), back to back with a lane, repeated.
  for (let v = v0 + LD / 2; v < v1 - LD / 2 + 1; v += 2 * LD + 4) {
    yield [v, Math.PI];
    if (v + LD + 2 < v1 - LD / 2 + 1) yield [v + LD + 2, 0];
  }
}

/** The towns round the lake (and their sizes, from Cortés's and Díaz's descriptions, scaled by guess): */
const TOWNS = [
  ['Iztapalapa', 19.3575, -99.0925, 950, 0.5], ['Mexicaltzinco', 19.3585, -99.1235, 300, 0.5], ['Huitzilopochco', 19.3555, -99.149, 420, 0.45],
  ['Coyoacan', 19.3498, -99.1622, 700, 0.35], ['Culhuacan', 19.333, -99.111, 520, 0.4], ['Tlacopan', 19.4592, -99.188, 700, 0.4],
  ['Azcapotzalco', 19.4847, -99.1844, 800, 0.35], ['Tepeyac', 19.4846, -99.1176, 280, 0.35], ['Tenayuca', 19.53, -99.169, 500, 0.3],
  ['Texcoco', 19.5136, -98.8825, 1500, 0.3], ['Chimalhuacan', 19.421, -98.954, 600, 0.35], ['Ecatepec', 19.602, -99.051, 600, 0.3],
  ['Xochimilco', 19.262, -99.105, 1000, 0.35], ['Cuitlahuac', 19.287, -99.004, 600, 0.4], ['Mixquic', 19.225, -98.964, 450, 0.35],
  ['Chalco', 19.263, -98.897, 800, 0.3], ['Ayotzinco', 19.302, -98.92, 350, 0.3], ['Coatlinchan', 19.448, -98.876, 500, 0.3],
];

function townLots(heightAt, levelAt) {
  const lots = [];
  const rnd = seeded(8111519);
  for (const [name, la, lo, r, dens] of TOWNS) {
    const [cx, cz] = xz(la, lo);
    const step = 26;
    for (let x = cx - r; x <= cx + r; x += step) for (let z = cz - r; z <= cz + r; z += step) {
      const d = Math.hypot(x - cx, z - cz) / r;
      if (d > 1 || rnd() > dens * (1.15 - d * 0.7)) continue;
      const jx = x + (rnd() - 0.5) * 8, jz = z + (rnd() - 0.5) * 8;
      const h = heightAt(jx, jz), lv = levelAt(jx, jz);
      if (h > lv + 120) continue; // not up the mountain
      const wet = h < lv + 0.5;
      const r2 = rnd();
      lots.push({ x: jx, z: jz, yaw: (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3, w: 15 + rnd() * 6, d: 16 + rnd() * 6, kind: r2 < 0.4 ? 0 : r2 < 0.65 ? 1 : r2 < 0.95 ? 2 : 3, y: wet ? lv + 0.8 : h + 0.05, platform: wet ? lv : null, seed: (rnd() * 1e9) | 0, town: name });
    }
  }
  return lots;
}

export function buildCity(scene, land) {
  const mat = solidMaterial(scene, 'houses');
  const groundMat = solidMaterial(scene, 'city-ground', { ground: true });
  const lots = [...cityLots(), ...townLots(land.heightAt, land.levelAt)];
  const all = lots.filter((l) => l.kind !== undefined);
  // A temple for each calpolli, spaced through the city and the towns, in place of a house.
  const t = new Builder();
  const rnd = seeded(77);
  const placed = [];
  for (const l of all) {
    if (rnd() > 0.02) continue;
    if (placed.some(([x, z]) => Math.hypot(x - l.x, z - l.z) < (l.town ? 260 : 330))) continue;
    placed.push([l.x, l.z]);
    t.push(l.x, l.y, l.z, l.yaw);
    temple(t, 0, 0, 12 + rnd() * 10, 4 + ((rnd() * 4) | 0), 0, { h: 1.35 + rnd() * 0.3 });
    t.pop();
    l.temple = true;
  }
  const houses = all.filter((l) => !l.temple);
  // Chunks with three levels of detail.
  const chunks = new Map();
  const key = (x, z) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
  for (const l of houses) { const k = key(l.x, l.z); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(l); }
  const meshes = [];
  for (const [k, list] of chunks) {
    const near = new Builder(), mid = new Builder(), far = new Builder();
    list.forEach((l, n) => {
      const rnd = seeded(l.seed);
      near.push(l.x, l.y, l.z, l.yaw);
      if (l.platform !== null && l.platform !== undefined) near.box(0, 0, l.platform - 1.6 - l.y, 0, l.w + 3, l.d + 3, '#8a7d68', { ao: [0.6, 0.9], top: '#9d8f78' });
      const { wall, roof, h } = house(near, rnd, l.w, l.d, l.kind);
      near.pop();
      mid.push(l.x, l.y, l.z, l.yaw);
      if (l.platform !== null && l.platform !== undefined) mid.box(0, 0, l.platform - 1.6 - l.y, 0, l.w + 3, l.d + 3, '#8a7d68', { ao: [0.6, 0.9], top: '#9d8f78', faces: [1, 1, 1, 1] });
      mid.box(0, l.kind === 0 ? l.d / 2 - 4 : 0, 0, h + 0.35, l.kind === 0 ? l.w * 0.9 : l.w, l.kind === 0 ? 7.5 : l.d, wall, { ao: [0.72, 1], top: l.kind === 2 ? roof : roof });
      mid.pop();
      if (n % 4 === 0) {
        far.push(l.x, l.y, l.z, l.yaw);
        far.box(0, 0, 0, h + 0.4, l.w * 1.7, l.d * 1.7, wall, { ao: [0.8, 1], top: roof, faces: [1, 1, 1, 1] });
        far.pop();
      }
    });
    const mNear = near.build(scene, `houses-${k}`, mat), mMid = mid.build(scene, `houses-${k}-mid`, mat), mFar = far.build(scene, `houses-${k}-far`, mat);
    mNear.addLODLevel(LOD_NEAR, mMid);
    mNear.addLODLevel(LOD_MID, mFar);
    meshes.push(mNear);
  }

  // The ground: each block of Tenochtitlan a raised platform between canals; chinampas at the edges.
  const g = new Builder();
  for (const l of lots) {
    if (!l.block) continue;
    // Clip roughly to the island: keep the block if its middle or most of its corners are on it.
    const corners = [[l.u0, l.v0], [l.u1, l.v0], [l.u1, l.v1], [l.u0, l.v1]].map(([u, v]) => grid(u, v));
    const on = corners.filter(([x, z]) => inside(x, z, ISLAND)).length;
    const [mx, mz] = grid((l.u0 + l.u1) / 2, (l.v0 + l.v1) / 2);
    if (on < 2 && !inside(mx, mz, ISLAND)) continue;
    const chin = distEdge(mx, mz, ISLAND) < 300 && on < 4;
    if (chin) continue;
    g.push(0, 0, 0, GRID_TURN);
    g.floor(l.u0, l.v0, l.u1, l.v1, GROUND, '#b3a68e', 24);
    // Stone-faced sides down into the canal.
    g.box((l.u0 + l.u1) / 2, (l.v0 + l.v1) / 2, -1.6, GROUND, l.u1 - l.u0, l.v1 - l.v0, '#6f6656', { noTop: true, ao: [0.55, 0.85] });
    g.pop();
  }
  // The precinct sits on a block of its own.
  const ground = g.build(scene, 'city-ground', groundMat);

  // Chinampas: long narrow beds between ditches, willows (ahuejotes) along their edges; a few houses among them.
  const chin = chinampas(scene, lots, land);
  // Tlatelolco's twin temple.
  const [tx, tz] = PLACES.tlatelolco;
  const { k: TK, y0: TY0, rect: [ra, rb, rc, rd] } = TLATELOLCO;
  t.push(tx, 0, tz, GRID_TURN, TK);
  t.floor(ra / TK, rb / TK, rc / TK, rd / TK, TY0 / TK, '#bdb5a5', 12);
  templo(t, TY0 / TK);
  t.pop();
  // Tlatelolco's market south of its temple: rows of stalls under cotton awnings (Cortés: twice the size of
  // Salamanca's square, more than 60,000 people a day).
  for (let i = -8; i < 8; i++) for (let j = 0; j < 12; j++) {
    const [x, z] = grid(ungrid(tx, tz)[0] + i * 15 + 7, ungrid(tx, tz)[1] - 120 - j * 16);
    t.push(x, 1.5, z, GRID_TURN);
    t.box(0, 0, 0, 0.6, 3, 2, '#7e6a4e', { ao: [0.6, 0.9] });
    t.tier(0, 0, 2.0, 2.3, 4, 3, 3.6, 2.6, ['#e8e1d0', '#d7c9a6', '#c9b38a'][(i + j + 16) % 3], { ao: [0.9, 1] });
    for (const [px, pz] of [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]]) t.box(px, pz, 0, 2.0, 0.1, 0.1, '#5a4632');
    t.pop();
  }
  const temples = t.build(scene, 'calpolli-temples', solidMaterial(scene, 'temples'));
  return { houses: meshes, ground, chinampas: chin, temples, count: houses.length };
}

/** Chinampa beds round the island's edge and along the causeway's approach, with ahuejote willows. */
function chinampas(scene, lots, land) {
  const b = new Builder();
  const trees = [];
  const rnd = seeded(5);
  for (const l of lots) {
    if (!l.chin) continue;
    // Each lot of the edge becomes a few beds, 4 to 7 m wide, about 21 m long here (whole beds ran to 100 m).
    const n = 3;
    for (let k = 0; k < n; k++) {
      const [x, z] = grid(l.u, l.v - 9 + k * 8);
      const w = 5 + rnd() * 1.5;
      b.push(x, 0, z, GRID_TURN);
      const green = rnd();
      b.box(0, 0, -1.2, 0.45, 21, w, '#4e4130', { ao: [0.55, 0.85], top: green < 0.45 ? '#55603a' : green < 0.75 ? '#6b5b3c' : '#7c8048' });
      b.pop();
      if (rnd() < 0.3) trees.push([...grid(l.u - 10 + rnd() * 20, l.v - 9 + k * 8 + w / 2), 0.45]);
    }
  }
  // Willows along the causeway's last kilometre too, where gardens came up to it.
  const mesh = b.build(scene, 'chinampas', solidMaterial(scene, 'chinampas', { ground: true }));
  return { mesh, trees: willows(scene, trees) };
}

/** Ahuejotes (Salix bonplandiana): tall, narrow, columnar willows, as thin instances. */
function willows(scene, spots) {
  const b = new Builder();
  b.cylinder(0, 0, 0, 2.5, 0.16, 0.12, 4, '#4a3f30', { noTop: true });
  b.cylinder(0, 0, 1.8, 6.5, 0.9, 1.3, 6, '#3f4d2c', { noTop: true, ao: [0.6, 0.85] });
  b.cylinder(0, 0, 6.5, 11, 1.3, 0.2, 6, '#4a5a33', { noTop: true, ao: [0.85, 1] });
  const m = b.build(scene, 'ahuejotes', solidMaterial(scene, 'ahuejotes', { instanced: true }));
  m.unfreezeWorldMatrix();
  const buf = new Float32Array(spots.length * 16), tint = new Float32Array(spots.length * 4).fill(1);
  const rnd = seeded(9), mm = new Matrix();
  spots.forEach(([x, z, y], k) => {
    const s = 0.75 + rnd() * 0.5;
    Matrix.ComposeToRef(new Vector3(s, s * (0.85 + rnd() * 0.4), s), Quaternion.RotationYawPitchRoll(rnd() * 6, 0, 0), new Vector3(x, y, z), mm);
    mm.copyToArray(buf, k * 16);
  });
  m.thinInstanceSetBuffer('matrix', buf, 16, true);
  m.thinInstanceSetBuffer('tint', tint, 4, true);
  m.thinInstanceRefreshBoundingInfo(false);
  return m;
}

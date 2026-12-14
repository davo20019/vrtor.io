// "A large upper room furnished and ready" (Mark 14:15): an upper storey in a well-off house of the Upper City, on
// the traditional site on Mount Zion (the room's real place is not known). Its size follows the reception hall of the
// Palatial Mansion in the Upper City (11 x 6.5 m, Avigad), its walls white stucco; the diners recline on their left
// elbows on low couches spread with rugs round low tables, as John 13:23-25 describes; Herodian lamps burn olive oil.
// Everything in it is a reconstruction of a room of the period, not of this room.
import { Color3, DynamicTexture, HemisphericLight, Mesh, MeshBuilder, PointLight, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';
import { PLACES } from './site.js';
import { Builder } from './builder.js';
import { prism, rect, ccw } from './shapes.js';

export const ROOM = { w: 12, d: 8, h: 3.6, wall: 0.6 };

export function buildUpperRoom(scene, mats, grid, ground, { shadows }) {
  const [cx, cz] = PLACES.cenacle, { w, d, h, wall: t } = ROOM;
  const W = w / 2 + t, D = d / 2 + t;
  const foot = rect(cx, cz, 2 * W, 2 * D, 0);
  const g = Math.max(...foot.map(([x, z]) => ground(x, z))), gmin = Math.min(...foot.map(([x, z]) => ground(x, z)));
  const floor = g + 3.4, ceil = floor + h, b = new Builder();
  const R = (x0, x1, z0, z1) => ccw([[cx + x0, cz + z0], [cx + x1, cz + z0], [cx + x1, cz + z1], [cx + x0, cz + z1]]);
  // Outside: a plastered two-storey block with a flat roof and its parapet, a small courtyard to the east.
  prism(b, 'plaster', foot, gmin - 1.5, ceil + 0.5, { tile: 3, topKey: 'roof', seg: 6 });
  for (const [x0, x1, z0, z1] of [[-W, W, D - 0.35, D], [-W, W, -D, -D + 0.35], [-W, -W + 0.35, -D, D], [W - 0.35, W, -D, D]]) prism(b, 'plaster', R(x0, x1, z0, z1), ceil + 0.5, ceil + 1.3, { tile: 3 });
  // Inside: the walls facing in, the floor, the ceiling of beams and boards.
  const ix = w / 2, iz = d / 2;
  const inner = [[-ix, -iz], [-ix, iz], [ix, iz], [ix, -iz]].map(([x, z]) => [cx + x, cz + z]);   // clockwise: faces in
  // The walls painted in panels, as in the Herodian Quarter's mansions (Avigad): a dark dado, red and yellow ochre
  // panels imitating marble framed in fine lines, white above. One repeat is 4 m along; it fills the wall's height.
  for (let k = 0; k < 4; k++) { const [ax, az] = inner[k], [bx, bz] = inner[(k + 1) % 4], L = Math.hypot(bx - ax, bz - az); b.quad('panels', [ax, floor, az], [bx, floor, bz], [bx, ceil, bz], [ax, ceil, az], [[0, 0], [L / 4, 0], [L / 4, 1], [0, 1]]); }
  b.floor('paving', [R(-ix, ix, -iz, iz)], floor + 0.01, { tile: 3 });
  b.floor('wood', [R(-ix, ix, -iz, iz)], ceil, { tile: 2, down: true });
  for (let k = -5; k <= 5; k++) b.box('wood', cx + k * 1.05, ceil - 0.12, cz, 0.18, 0.24, d, 0, { tile: 1, bottom: true });
  // Windows: small and high in the south and west walls, shutters open on the night; the door in the east wall.
  const windows = [];
  for (const k of [-3.5, 0, 3.5]) windows.push([cx + k, cz - iz, 0]);
  for (const k of [-1.8, 1.8]) windows.push([cx - ix, cz + k, Math.PI / 2]);
  for (const [x, z, yaw] of windows) {
    const out = yaw ? -1 : -1;
    b.box('dark', x + (yaw ? 0.02 : 0), floor + 2.3, z + (yaw ? 0 : 0.02), 0.8, 1.0, 0.04, yaw, { top: false });
    b.box('dark', x + (yaw ? -t - 0.02 : 0), floor + 2.3, z + (yaw ? 0 : -t - 0.02), 0.8, 1.0, 0.04, yaw, { top: false });
    void out;
  }
  const door = [cx + ix, cz + 2.9];
  b.box('dark', door[0] - 0.02, floor + 1.1, door[1], 1.1, 2.2, 0.04, Math.PI / 2, { top: false });
  b.box('dark', door[0] + t + 0.02, floor + 1.1, door[1], 1.1, 2.2, 0.04, Math.PI / 2, { top: false });
  // The stair down the east side to the courtyard.
  const rise = floor - ground(cx + W + 1, cz), n = Math.max(2, Math.ceil(rise / 0.2)), run = 0.3;
  prism(b, 'rubble', R(ix + t, ix + t + 1.4, 2.2, 3.6), (x, z) => ground(x, z) - 1, floor, { tile: 2, topKey: 'paving' });
  for (let k = 0; k < n; k++) {
    const z1 = 2.2 - k * run, y = floor - ((k + 1) * rise) / (n + 1);
    prism(b, 'rubble', R(ix + t, ix + t + 1.2, z1 - run, z1), (x, z) => ground(x, z) - 1, y, { tile: 2, topKey: 'paving' });
  }

  // ---------------------------------------------------------------- furnishing
  // Three low couches in a U, 1.5 m deep and 0.35 m high, spread with rugs; the tables 0.35 m high in the middle.
  const cloth = new StandardMaterial('rug', scene); cloth.diffuseColor = Color3.FromHexString('#7a5a44'); cloth.specularColor = Color3.Black();
  // Each couch a wooden frame on turned legs with a straw-filled mattress under a wool cover and a bolster along the
  // table side to lean on (est. after Roman and Judaean couches and Pesachim 10:1); reed mats on the floor before them.
  const couch = (x0, x1, z0, z1) => {
    const lx = x1 - x0, lz = z1 - z0;
    for (const [a, c] of [[x0 + 0.08, z0 + 0.08], [x1 - 0.08, z0 + 0.08], [x1 - 0.08, z1 - 0.08], [x0 + 0.08, z1 - 0.08], [(x0 + x1) / 2, z0 + 0.08], [(x0 + x1) / 2, z1 - 0.08]]) b.cylinder('wood', cx + a, floor, cz + c, 0.05, 0.04, 0.22, { seg: 8 });
    for (const [a, c, w2, d2] of [[(x0 + x1) / 2, z0 + 0.05, lx, 0.1], [(x0 + x1) / 2, z1 - 0.05, lx, 0.1], [x0 + 0.05, (z0 + z1) / 2, 0.1, lz], [x1 - 0.05, (z0 + z1) / 2, 0.1, lz]]) b.box('wood', cx + a, floor + 0.25, cz + c, w2, 0.08, d2, 0, { tile: 1 });
    prism(b, 'rug', R(x0 + 0.04, x1 - 0.04, z0 + 0.04, z1 - 0.04), floor + 0.27, floor + 0.38, { tile: 1 });
  };
  const C = { west: [-4.4, -2.9, -3.1, 3.1], north: [-2.9, 4.4, 1.6, 3.1], south: [-2.9, 4.4, -3.1, -1.6] };
  for (const c of Object.values(C)) couch(...c);
  // Bolsters on the table side of each couch.
  for (const [x0, x1, z0, z1, along] of [[-3.05, -3.05, -3.0, 3.0, 'z'], [-2.8, 4.3, 1.75, 1.75, 'x'], [-2.8, 4.3, -1.75, -1.75, 'x']]) {
    const L = along === 'z' ? z1 - z0 : x1 - x0;
    b.box('bolster', cx + (x0 + x1) / 2, floor + 0.47, cz + (z0 + z1) / 2, along === 'x' ? L : 0.2, 0.18, along === 'z' ? L : 0.2, 0, { tile: 1 });
  }
  b.floor('reed', [R(-ix + 0.3, -4.5, -3.2, 3.2), R(-4.4, 4.4, 3.2, iz - 0.3), R(-4.4, 4.4, -iz + 0.3, -3.2)], floor + 0.02, { tile: 1 });
  prism(b, 'wood', R(-2.6, 3.8, -1.15, 1.15), floor, floor + 0.36, { tile: 1 });
  // Walking: the floor round the couches; the couches and the table are not walked on.
  grid.paint([R(-ix + 0.3, ix - 0.3, -iz + 0.3, iz - 0.3)], floor + 0.01, 6);
  grid.block([R(-4.45, 4.45, -3.15, 3.15)]);
  grid.paint([R(ix - 0.3, ix + t + 1.4, 2.4, 3.4), R(ix + t, ix + t + 1.4, 2.2, 3.6)], floor, 6);
  grid.paint([R(ix + t, ix + t + 1.2, 2.2 - n * run, 2.2)], (x, z) => { const k = Math.min(n, Math.floor((cz + 2.2 - z) / run) + 1); return floor - (k * rise) / (n + 1); }, 6);

  // The painted plaster, drawn here (colours from the Herodian Quarter's frescoes).
  const panels = new StandardMaterial('panels', scene);
  {
    const t = new DynamicTexture('panels', { width: 1024, height: 512 }, scene, true), g = t.getContext();
    let sd = 3; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const marble = (x, y, w2, h2, base, vein) => { g.fillStyle = base; g.fillRect(x, y, w2, h2); g.strokeStyle = vein; g.lineWidth = 1.5; for (let k = 0; k < 9; k++) { g.beginPath(); let px = x + r() * w2, py = y + r() * h2; g.moveTo(px, py); for (let q = 0; q < 6; q++) { px += (r() - 0.4) * w2 * 0.25; py += (r() - 0.5) * h2 * 0.2; g.lineTo(Math.min(x + w2, Math.max(x, px)), Math.min(y + h2, Math.max(y, py))); } g.stroke(); } };
    g.fillStyle = '#ece4d4'; g.fillRect(0, 0, 1024, 512);
    // The dado, about the lowest quarter.
    for (let k = 0; k < 4; k++) marble(k * 256 + 6, 392, 244, 114, k % 2 ? '#3a2420' : '#5a2a22', 'rgba(220,200,170,0.35)');
    // The panels: tall red and yellow ochre fields with white and black frames.
    for (let k = 0; k < 4; k++) {
      const x = k * 256 + 14; marble(x, 150, 228, 232, k % 2 ? '#a0402c' : '#c8923e', 'rgba(250,235,210,0.4)');
      g.strokeStyle = '#1e1a16'; g.lineWidth = 5; g.strokeRect(x + 8, 158, 212, 216); g.strokeStyle = '#f2ead8'; g.lineWidth = 2; g.strokeRect(x + 16, 166, 196, 200);
    }
    g.fillStyle = '#2a2420'; g.fillRect(0, 140, 1024, 8); g.fillRect(0, 384, 1024, 6);   // the bands between the zones
    g.fillStyle = '#d8cdb6'; g.fillRect(0, 0, 1024, 30);                               // a moulded cornice
    for (let k = 0; k < 4000; k++) { const v = 120 + r() * 100; g.fillStyle = `rgba(${v},${v - 10},${v - 25},0.05)`; g.fillRect(r() * 1024, r() * 512, 3 + r() * 10, 3 + r() * 10); }
    t.update(true); t.wrapU = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8;
    panels.diffuseTexture = t; panels.specularColor = Color3.Black();
  }
  const bolster = new StandardMaterial('bolster', scene); bolster.diffuseColor = Color3.FromHexString('#6a5a44'); bolster.specularColor = Color3.Black();
  const reed = new StandardMaterial('reed', scene); reed.diffuseColor = Color3.FromHexString('#a08a5a'); reed.specularColor = Color3.Black();
  reed.diffuseTexture = mats.wood.diffuseTexture;
  const meshes = b.build(scene, { ...mats, rug: cloth, panels, bolster, reed });
  // Food and vessels on the table: flat loaves, a dish of the roast lamb, bowls of greens and haroset, cups,
  // a krater of mixed wine and chalkstone mugs (est. after Mishnah Pesachim 10 and Jerusalem finds).
  const props = [];
  const mat = (hex, spec = 0) => { const m = new StandardMaterial(`upper-${hex}`, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(spec, spec, spec); return m; };
  const clay = mat('#9a5a3a', 0.05), chalk = mat('#d9d2c2'), bread = mat('#d8b884'), lamb = mat('#6a3a22', 0.1), green = mat('#5f7a3a');
  const put = (mesh, m, x, y, z) => { mesh.position.set(cx + x, floor + y, cz + z); mesh.material = m; props.push(mesh); };
  for (let k = 0; k < 7; k++) put(MeshBuilder.CreateCylinder('loaf', { diameter: 0.26, height: 0.025, tessellation: 14 }, scene), bread, -2.1 + k * 0.9, 0.375, (k % 2 ? 0.75 : -0.75));
  put(MeshBuilder.CreateCylinder('dish', { diameterTop: 0.6, diameterBottom: 0.4, height: 0.07, tessellation: 20 }, scene), clay, 0.4, 0.395, 0);
  put(MeshBuilder.CreateSphere('lamb', { diameterX: 0.5, diameterY: 0.16, diameterZ: 0.28, segments: 8 }, scene), lamb, 0.4, 0.47, 0);
  for (const [x, z] of [[-1.6, 0.2], [1.8, -0.25], [3.0, 0.3]]) { put(MeshBuilder.CreateCylinder('bowl', { diameterTop: 0.3, diameterBottom: 0.16, height: 0.08, tessellation: 16 }, scene), clay, x, 0.4, z); put(MeshBuilder.CreateSphere('greens', { diameterX: 0.24, diameterY: 0.08, diameterZ: 0.24, segments: 6 }, scene), green, x, 0.44, z); }
  put(MeshBuilder.CreateCylinder('krater', { diameterTop: 0.36, diameterBottom: 0.24, height: 0.42, tessellation: 18 }, scene), chalk, -2.3, 0.57, 0);
  for (let k = 0; k < 13; k++) { const a = (k / 13) * Math.PI * 2; put(MeshBuilder.CreateCylinder('cup', { diameter: 0.09, height: 0.1, tessellation: 10 }, scene), chalk, 0.6 + Math.cos(a) * 2.6, 0.41, Math.sin(a) * 0.95); }
  // Lamps: Herodian wheel-made lamps with a pared nozzle, on the table and in the wall niches, and their small flames.
  const flame = new StandardMaterial('flame', scene); Object.assign(flame, { disableLighting: true, emissiveColor: Color3.FromHexString('#ffb050'), diffuseColor: Color3.Black() });
  const lampSpots = [[-2.0, 0.36, -0.2], [0.9, 0.36, 0.3], [3.2, 0.36, -0.3], [-ix + 0.12, 1.7, -2.5], [-ix + 0.12, 1.7, 2.5], [0, 1.7, iz - 0.12], [0, 1.7, -iz + 0.12]];
  for (const [x, y, z] of lampSpots) {
    // The Herodian lamp: a round wheel-made body about 7 cm across with a filling hole, and a long nozzle pared flat
    // with a knife, splaying to the wick (Herodian "knife-pared" lamps, Jerusalem finds).
    put(MeshBuilder.CreateCylinder('lamp', { diameterTop: 0.05, diameterBottom: 0.072, height: 0.032, tessellation: 12 }, scene), clay, x, y + 0.016, z);
    const nz = MeshBuilder.CreateBox('lamp', { width: 0.06, height: 0.018, depth: 0.03 }, scene); put(nz, clay, x + 0.05, y + 0.014, z);
    const f = MeshBuilder.CreateSphere('flame', { diameterX: 0.014, diameterY: 0.038, diameterZ: 0.014, segments: 6 }, scene);
    put(f, flame, x + 0.082, y + 0.042, z);
  }
  const merged = [];
  const byMat = new Map(); for (const m of props) { if (!byMat.has(m.material)) byMat.set(m.material, []); byMat.get(m.material).push(m); }
  for (const list of byMat.values()) { const m = Mesh.MergeMeshes(list, true, true); m.isPickable = false; m.freezeWorldMatrix(); merged.push(m); }
  // Three warm lights for the lamps (the table's and one in a niche by the door), lighting this room only. The
  // moon does not light the inside: the key light leaves these meshes out, so they keep within four lights.
  const lights = [[-1.2, 1.0, 0], [2.4, 1.0, 0], [-5.6, 1.7, -2.5]].map(([x, y, z], k) => {
    const l = new PointLight(`lamps-${k}`, new Vector3(cx + x, floor + y, cz + z), scene);
    l.diffuse = Color3.FromHexString(k === 2 ? '#ff9a44' : '#ffa856'); l.specular = Color3.Black(); l.intensity = 0; l.range = k === 2 ? 5 : 6.5;
    return l;
  });
  const lit = [...meshes, ...merged];
  for (const l of lights) l.includedOnlyMeshes = lit;
  // No sky in here: the sky light leaves the room out, and a faint warm fill (the lamps' light off the walls) takes
  // its place, so the corners go dark but not black.
  const key = scene.getLightByName('key'), sky = scene.getLightByName('sky-light');
  if (key) key.excludedMeshes.push(...lit);
  if (sky) sky.excludedMeshes.push(...lit);
  const fill = new HemisphericLight('room-fill', new Vector3(0, 1, 0), scene);
  fill.diffuse = Color3.FromHexString('#5a4030'); fill.groundColor = Color3.FromHexString('#2a1c14'); fill.specular = Color3.Black(); fill.intensity = 0;
  fill.includedOnlyMeshes = lit;
  shadows?.push(...meshes);
  // Where the diners recline: for each, the point on the couch by the table and the way they face (to the table).
  const places = [];
  for (let k = 0; k < 3; k++) places.push({ x: cx - 3.5, z: cz - 1.2 + k * 1.2, y: floor + 0.38, yaw: Math.PI / 2, couch: 'west', k });
  for (let k = 0; k < 5; k++) places.push({ x: cx - 2.0 + k * 1.35, z: cz + 2.1, y: floor + 0.38, yaw: Math.PI, couch: 'north', k });
  for (let k = 0; k < 5; k++) places.push({ x: cx - 2.0 + k * 1.35, z: cz - 2.1, y: floor + 0.38, yaw: 0, couch: 'south', k });
  return {
    floor, ceil, centre: [cx, cz], foot, places, lights, meshes: lit,
    stand: [cx - 5.1, cz - 3.45], look: [cx + 3.5, cz + 1.2],
    keepOut: (x, z) => Math.abs(x - cx) < W + 6 && Math.abs(z - cz) < D + 4,
    /** Inside the room, where nothing outside can be seen (its door and windows are shut). */
    inside: (p) => Math.abs(p.x - cx) < W && Math.abs(p.z - cz) < D && p.y > floor && p.y < ceil + 0.5,
    setLit(on) { for (const l of lights) l.intensity = on ? (l.name.endsWith('2') ? 0.8 : 1.3) : 0; fill.intensity = on ? 0.22 : 0; },
    /** Let the lamps light these too (the people of the moment), and keep the moon off them. */
    light(more) {
      for (const l of [...lights, fill]) l.includedOnlyMeshes = [...lit, ...more];
      for (const o of [key, sky]) if (o) { o.excludedMeshes = o.excludedMeshes.filter((m) => !m.metadata?.inUpper); for (const m of more) { m.metadata = { ...(m.metadata ?? {}), inUpper: true }; o.excludedMeshes.push(m); } }
    },
  };
}

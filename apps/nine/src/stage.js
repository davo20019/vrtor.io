// Who stood where on 7 May 1824. What is recorded: the whole orchestra on the stage ("das ganze Orchester auf das
// Theater zu stellen", Schindler to Duport, April 1824); 24 violins, 10 violas, 12 cellos and basses, the winds doubled;
// Umlauf directing with Schuppanzigh leading the violins; Beethoven standing beside Umlauf ("dem amtirenden Marschall
// zur Seite", AmZ 1824) reading his score, his back to the audience; Conradin Kreutzer at the piano (Thalberg); the
// chorus in front of and below the stage (Albrecht 2024; Otto Biba: at parterre level). Everything finer, the rows,
// the angles, which side the basses were on, is inferred: no plan of the evening survives.
import { Color3, MeshBuilder, StandardMaterial, Matrix, Quaternion, Texture, Vector3 } from '@babylonjs/core';
import { stageY as floorY, PIT, riserY } from './plan.js';
const stageY = (z, x = null) => floorY(z) + (x === null ? 0 : riserY(x, z));
import { lightAt } from './theatre.js';

const V = (x, y, z) => new Vector3(x, y, z);
const RAD = Math.PI / 180;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

export const UMLAUF = { x: -0.8, z: 0.25 };
export const BEETHOVEN = { x: 0.35, z: 0.25 };
// Caroline Unger stands where her hand reaches his left sleeve when she turns him (people.json: sleeve target).
export const UNGER = { x: BEETHOVEN.x - 0.424, z: BEETHOVEN.z + 0.424 };
const CENTRE = { x: -0.2, z: 0.25 };   // the players face the two of them

// how many different players the people build made for each part (people.json): neighbours get different ones
const VARIANTS = { violin: 6, viola: 4, cello: 4, bass: 4, flute: 3, oboe: 3, clarinet: 3, bassoon: 3, contrabassoon: 1, horn: 4, trumpet: 2, trombone: 3, timpani: 1, triangle: 1, cymbals: 1, bassdrum: 1 };
const ORDERED = new Set(['horn', 'trombone']);   // horns 1 to 4 and the alto, tenor and bass trombones sit in order

export function stagePlan() {
  const players = [], chorus = [], desks = [];
  const used = {};
  const variant = (part) => {
    const n = VARIANTS[part] ?? 1, i = (used[part] = (used[part] ?? -1) + 1);
    if (ORDERED.has(part)) return (i % n) + 1;
    return ((i * 5 + Math.floor(i / n)) % n) + 1;   // a stride so desk partners and the row behind differ
  };
  const arc = (r, a0, a1, parts) => {
    const n = parts.length;
    parts.forEach((part, i) => {
      const a = (n === 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (n - 1)) * RAD;
      const x = CENTRE.x + r * Math.sin(a), z = CENTRE.z + r * Math.cos(a);
      players.push({ part: `player_${part}_${variant(part)}`, kind: /^(violin|viola|cello|bass)$/.test(part) ? 'string' : 'wind', x, y: stageY(z, x), z, yaw: yawTo(x, z, CENTRE.x, CENTRE.z), chair: !/^bass$|contrabassoon|trombone|timpani|triangle|cymbals|bassdrum/.test(part) });
    });
  };
  const rep = (p, n) => Array(n).fill(p);
  arc(2.4, -72, 72, [...rep('violin', 5), ...rep('violin', 5)]);            // first violins left, seconds right
  arc(3.2, -62, 62, [...rep('violin', 7), ...rep('violin', 7)]);
  arc(4.0, -66, 70, [...rep('viola', 5), ...rep('cello', 6), ...rep('viola', 5)]);
  arc(4.9, -42, 42, [...rep('flute', 4), ...rep('oboe', 4), ...rep('clarinet', 4)]);   // winds doubled
  arc(5.7, -40, 40, [...rep('bassoon', 4), 'contrabassoon', ...rep('horn', 4)]);
  arc(6.5, -34, 34, ['trumpet', 'trumpet', 'timpani', 'trombone', 'trombone', 'trombone']);
  arc(6.4, -58, -44, ['triangle', 'cymbals', 'bassdrum']);
  arc(4.75, 74, 90, rep('bass', 3));
  arc(5.55, 70, 86, rep('bass', 3));
  // the leader's chair, nearest the conductor among the first violins, is Schuppanzigh's own
  const lead = players[4];                                                  // row 1, at -8 degrees
  const schuppanzigh = { ...lead };
  players.splice(players.indexOf(lead), 1);
  // desks: one between each pair, a little toward the conductor
  for (let i = 0; i + 1 < players.length; i += 2) {
    const a = players[i], b = players[i + 1];
    if (Math.hypot(a.x - b.x, a.z - b.z) > 1.1) continue;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, yaw = yawTo(mx, mz, CENTRE.x, CENTRE.z);
    const x = mx + Math.sin(yaw) * 0.62, z = mz + Math.cos(yaw) * 0.62;
    desks.push({ x, y: stageY(z, x), z, yaw: yaw + Math.PI, tall: /_bass_|trombone|timpani|contrabassoon/.test(a.part) });
  }
  // the chorus: about 80, women and boys at the front, the men behind [inferred]
  const rows = [-1.75, -2.4, -3.05, -3.7];
  rows.forEach((z, r) => {
    for (let x = -PIT.half + 0.45; x <= PIT.half - 0.45; x += 0.56) {
      const parts = r < 2 ? ['woman_1', 'woman_2', 'woman_3', 'woman_4', 'woman_5', 'woman_6', 'boy_1', 'boy_2', 'boy_3'] : ['man_1', 'man_2', 'man_3', 'man_4', 'man_5', 'man_6'];
      chorus.push({ part: 'chorus_' + parts[Math.floor(Math.abs(Math.sin(x * 12.9 + r * 7.1)) * parts.length) % parts.length], x: x + (r % 2) * 0.2, y: 0, z, yaw: yawTo(x, z, CENTRE.x, 1.2) });
    }
  });
  // Thalberg remembered Conradin Kreutzer "at the P. F."; Schindler wrote of a small spinet ("Spinettl") that could be
  // put on the stage. Its size and place are unknown, so it is left out.
  const named = {
    beethoven: { x: BEETHOVEN.x, y: stageY(BEETHOVEN.z), z: BEETHOVEN.z, yaw: 0, anim: 'idle' },
    umlauf: { x: UMLAUF.x, y: stageY(UMLAUF.z), z: UMLAUF.z, yaw: 0, anim: 'idle' },
    unger: { x: UNGER.x, y: stageY(UNGER.z), z: UNGER.z, yaw: Math.PI, anim: 'idle' },
    sontag: { x: -1.6, y: stageY(0.8), z: 0.8, yaw: Math.PI, anim: 'idle' },
    haizinger: { x: 1.0, y: stageY(0.85), z: 0.85, yaw: Math.PI, anim: 'idle' },
    seipelt: { x: 1.65, y: stageY(0.9), z: 0.9, yaw: Math.PI, anim: 'idle' },
    schuppanzigh: { x: schuppanzigh.x, y: schuppanzigh.y, z: schuppanzigh.z, yaw: schuppanzigh.yaw, anim: 'idle' },
  };
  // the two desks at the front: Umlauf's (Stöber's desk "a"), and Beethoven's with his score (its front edge 0.30 m
  // before him, its top 1.04 m high, as the figure reads it)
  desks.push({ x: UMLAUF.x, y: stageY(UMLAUF.z + 0.5), z: UMLAUF.z + 0.5, yaw: Math.PI, conductor: true });
  desks.push({ x: BEETHOVEN.x, y: stageY(BEETHOVEN.z + 0.42), z: BEETHOVEN.z + 0.42, yaw: Math.PI, conductor: true, score: true });
  return { players, chorus, desks, named, chairs: [schuppanzigh] };
}

/** The music desks as in Stöber's print: a post and a slanted board. Each players' desk carries two candles in brass
 *  sconces on short arms [candles inferred: the stage was lit from the wings and footlights, and players read by
 *  their own lights]. The parts are pages of the 1826 Schott first edition of the score (IMSLP 46254, public domain);
 *  the players' own manuscript parts of 1824 are not published, so the printed score stands in for them. */
export function buildDesks(scene, desks) {
  const BASE = import.meta.env.BASE_URL;
  const wood = new StandardMaterial('desk', scene);
  wood.diffuseColor = Color3.Black(); wood.specularColor = Color3.Black(); wood.disableLighting = true;
  const brass = new StandardMaterial('desk-brass', scene);
  brass.diffuseColor = Color3.Black(); brass.specularColor = Color3.Black(); brass.disableLighting = true;
  const wax = new StandardMaterial('desk-wax', scene);
  wax.diffuseColor = Color3.Black(); wax.specularColor = Color3.Black(); wax.disableLighting = true;
  const paperOf = (name, file) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.disableLighting = true;
    const t = new Texture(`${BASE}tex/${file}`, scene, false, true);
    t.anisotropicFilteringLevel = 8;
    m.diffuseTexture = t;   // unlit: Babylon 9 multiplies the emissive colour by the diffuse texture (an emissive texture would add)
    return m;
  };
  const part = paperOf('desk-part', 'part.jpg'), score = paperOf('desk-score', 'score.jpg');
  const board = MeshBuilder.CreateBox('desk-board', { width: 0.5, height: 0.3, depth: 0.02 }, scene);
  const lip = MeshBuilder.CreateBox('desk-lip', { width: 0.5, height: 0.035, depth: 0.03 }, scene);
  const post = MeshBuilder.CreateCylinder('desk-post', { diameter: 0.04, height: 1, tessellation: 8 }, scene);
  const foot = MeshBuilder.CreateCylinder('desk-foot', { diameterTop: 0.06, diameterBottom: 0.3, height: 0.05, tessellation: 12 }, scene);
  const arm = MeshBuilder.CreateBox('desk-arm', { width: 0.11, height: 0.01, depth: 0.012 }, scene);
  const dish = MeshBuilder.CreateCylinder('desk-dish', { diameterTop: 0.065, diameterBottom: 0.04, height: 0.012, tessellation: 10 }, scene);
  const nozzle = MeshBuilder.CreateCylinder('desk-nozzle', { diameter: 0.03, height: 0.03, tessellation: 8 }, scene);
  const candle = MeshBuilder.CreateCylinder('desk-candle', { diameter: 0.022, height: 1, tessellation: 8 }, scene);
  const sheetP = MeshBuilder.CreatePlane('desk-sheet', { width: 0.46, height: 0.3, sideOrientation: 0 }, scene);
  const sheetS = MeshBuilder.CreatePlane('desk-sheet-score', { width: 0.46, height: 0.3, sideOrientation: 0 }, scene);
  const mats = new Map([[board, []], [lip, []], [post, []], [foot, []], [arm, []], [dish, []], [nozzle, []], [candle, []], [sheetP, []], [sheetS, []]]);
  const flames = [];
  for (const d of desks) {
    const h = d.conductor ? 1.0 : d.tall ? 1.2 : 0.88, q = Quaternion.FromEulerAngles(0, d.yaw, 0);
    const tilt = Quaternion.FromEulerAngles(-0.45, d.yaw, 0);
    const push = (m, pos, rot, s = V(1, 1, 1)) => mats.get(m).push(...Matrix.Compose(s, rot, pos).asArray());
    const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), rx = Math.cos(d.yaw), rz = -Math.sin(d.yaw);
    const at = (side, up, fwd) => V(d.x + rx * side + fx * fwd, d.y + up, d.z + rz * side + fz * fwd);
    push(board, V(d.x, d.y + h, d.z), tilt);
    // the ledge the music rests on, at the foot of the slanted board
    push(lip, at(0, h - 0.135, 0.075), tilt);
    // the music faces the reader, who is on the desk's +z side; a plane shows its face toward its own -z
    push(d.score ? sheetS : sheetP, V(d.x + fx * 0.016, d.y + h + 0.005, d.z + fz * 0.016), Quaternion.FromEulerAngles(0.45, d.yaw + Math.PI, 0));
    push(post, V(d.x, d.y + h / 2, d.z), q, V(1, h, 1));
    push(foot, V(d.x, d.y + 0.025, d.z), q);
    if (d.conductor) continue;
    for (const s of [-1, 1]) {
      const y = h - 0.1;
      push(arm, at(s * 0.285, y, 0.05), q);
      push(dish, at(s * 0.34, y + 0.008, 0.05), q);
      push(nozzle, at(s * 0.34, y + 0.025, 0.05), q);
      const len = 0.07 + 0.06 * Math.abs(Math.sin(d.x * 7.3 + d.z * 3.1 + s));   // burnt down unevenly
      push(candle, at(s * 0.34, y + 0.04 + len / 2, 0.05), q, V(1, len, 1));
      flames.push({ p: at(s * 0.34, y + 0.04 + len + 0.022, 0.05), size: 0.045 });
    }
  }
  const shade = lightAt(V(0, 2.5, 3), null);
  wood.emissiveColor = new Color3(shade[0] * 0.3, shade[1] * 0.19, shade[2] * 0.11);
  brass.emissiveColor = new Color3(shade[0] * 0.75, shade[1] * 0.55, shade[2] * 0.25);
  wax.emissiveColor = new Color3(shade[0] * 0.95, shade[1] * 0.9, shade[2] * 0.78);
  part.emissiveColor = score.emissiveColor = new Color3(shade[0] * 0.85, shade[1] * 0.8, shade[2] * 0.7);
  const matOf = new Map([[board, wood], [lip, wood], [post, wood], [foot, wood], [arm, brass], [dish, brass], [nozzle, brass], [candle, wax], [sheetP, part], [sheetS, score]]);
  const meshes = [];
  for (const [m, list] of mats) {
    m.material = matOf.get(m); m.isPickable = false;
    if (!list.length) { m.setEnabled(false); continue; }
    m.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true);
    m.thinInstanceRefreshBoundingInfo();
    meshes.push(m);
  }
  return { meshes, flames, materials: [wood, brass, wax, part, score] };
}

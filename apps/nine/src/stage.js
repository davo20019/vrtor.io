// Who stood where on 7 May 1824. What is recorded: the whole orchestra on the stage ("das ganze Orchester auf das
// Theater zu stellen", Schindler to Duport, April 1824); 24 violins, 10 violas, 12 cellos and basses, the winds doubled;
// Umlauf directing with Schuppanzigh leading the violins; Beethoven standing beside Umlauf ("dem amtirenden Marschall
// zur Seite", AmZ 1824) reading his score, his back to the audience; Conradin Kreutzer at the piano (Thalberg); the
// chorus in front of and below the stage (Albrecht 2024; Otto Biba: at parterre level). Everything finer, the rows,
// the angles, which side the basses were on, is inferred: no plan of the evening survives.
import { Color3, MeshBuilder, StandardMaterial, Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import { stageY, PIT } from './plan.js';
import { lightAt } from './theatre.js';

const V = (x, y, z) => new Vector3(x, y, z);
const RAD = Math.PI / 180;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

export const UMLAUF = { x: -0.8, z: 0.25 };
export const BEETHOVEN = { x: 0.35, z: 0.25 };
// Caroline Unger stands where her hand reaches his left sleeve when she turns him (people.json: sleeve target).
export const UNGER = { x: BEETHOVEN.x - 0.424, z: BEETHOVEN.z + 0.424 };
const CENTRE = { x: -0.2, z: 0.25 };   // the players face the two of them

export function stagePlan() {
  const players = [], chorus = [], desks = [];
  const arc = (r, a0, a1, parts) => {
    const n = parts.length;
    parts.forEach((part, i) => {
      const a = (n === 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (n - 1)) * RAD;
      const x = CENTRE.x + r * Math.sin(a), z = CENTRE.z + r * Math.cos(a);
      players.push({ part: `player_${part}`, kind: /violin|viola|cello|bass$/.test(part) ? 'string' : 'wind', x, y: stageY(z), z, yaw: yawTo(x, z, CENTRE.x, CENTRE.z), chair: !/bass$|contrabassoon|trombone|timpani|triangle|cymbals|bassdrum/.test(part) });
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
    desks.push({ x, y: stageY(z), z, yaw: yaw + Math.PI, tall: /bass|trombone|timpani|contrabassoon/.test(a.part) });
  }
  // the chorus: about 80, women and boys at the front, the men behind [inferred]
  const rows = [-1.75, -2.4, -3.05, -3.7];
  rows.forEach((z, r) => {
    for (let x = -PIT.half + 0.45; x <= PIT.half - 0.45; x += 0.56) {
      const parts = r < 2 ? ['chorus_woman_1', 'chorus_woman_2', 'chorus_woman_3', 'chorus_boy_1'] : ['chorus_man_1', 'chorus_man_2', 'chorus_man_3'];
      chorus.push({ part: parts[Math.floor(Math.abs(Math.sin(x * 12.9 + r * 7.1)) * parts.length)], x: x + (r % 2) * 0.2, y: 0, z, yaw: yawTo(x, z, CENTRE.x, 1.2) });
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

/** The music desks as in Stöber's print: a post and a slanted board, two candles on each [candles inferred]. */
export function buildDesks(scene, desks) {
  const wood = new StandardMaterial('desk', scene);
  wood.diffuseColor = Color3.FromHexString('#3a2516'); wood.specularColor = new Color3(0.05, 0.04, 0.03);
  const paper = new StandardMaterial('score', scene);
  paper.diffuseColor = Color3.FromHexString('#d9ceb2'); paper.specularColor = Color3.Black();
  const board = MeshBuilder.CreateBox('desk-board', { width: 0.5, height: 0.3, depth: 0.02 }, scene);
  const post = MeshBuilder.CreateCylinder('desk-post', { diameter: 0.045, height: 1, tessellation: 8 }, scene);
  const foot = MeshBuilder.CreateBox('desk-foot', { width: 0.4, height: 0.04, depth: 0.4 }, scene);
  const sheet = MeshBuilder.CreatePlane('desk-score', { width: 0.46, height: 0.3, sideOrientation: 0 }, scene);
  const mats = { board: [], post: [], foot: [], sheet: [] }, flames = [];
  for (const d of desks) {
    const h = d.conductor ? 1.0 : d.tall ? 1.2 : 0.88, q = Quaternion.FromEulerAngles(0, d.yaw, 0);
    const tilt = Quaternion.FromEulerAngles(-0.45, d.yaw, 0);
    const push = (list, pos, rot, s = V(1, 1, 1)) => list.push(...Matrix.Compose(s, rot, pos).asArray());
    push(mats.board, V(d.x, d.y + h, d.z), tilt);
    push(mats.sheet, V(d.x - Math.sin(d.yaw) * 0.016, d.y + h + 0.005, d.z - Math.cos(d.yaw) * 0.016), tilt);
    push(mats.post, V(d.x, d.y + h / 2, d.z), q, V(1, h, 1));
    push(mats.foot, V(d.x, d.y + 0.02, d.z), q);
    if (!d.conductor) for (const s of [-1, 1]) flames.push({ p: V(d.x + Math.cos(d.yaw) * 0.3 * s, d.y + h + 0.28, d.z - Math.sin(d.yaw) * 0.3 * s), size: 0.05 });
  }
  const shade = lightAt(V(0, 2.5, 3), null);
  wood.emissiveColor = new Color3(shade[0] * 0.32, shade[1] * 0.2, shade[2] * 0.12);
  paper.emissiveColor = new Color3(shade[0] * 0.55, shade[1] * 0.55, shade[2] * 0.5);
  for (const [m, list, mt] of [[board, mats.board, wood], [post, mats.post, wood], [foot, mats.foot, wood], [sheet, mats.sheet, paper]]) {
    m.material = mt; m.isPickable = false;
    m.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true);
    m.thinInstanceRefreshBoundingInfo();
  }
  return { meshes: [board, post, foot, sheet], flames, materials: [wood, paper] };
}

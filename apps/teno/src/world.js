// Everything in the valley: land, lakes and sky; the causeway, the dike and the fort; the city; boats and people.
// Also where you can stand: the causeway, the city's blocks, the precinct and the Templo Mayor's stairs and top.
import { Color4, Mesh, Scene, Vector3, VertexData } from '@babylonjs/core';
import { buildLand } from './land.js';
import { light, updateLight } from './shade.js';
import { setTime } from './sun.js';
import { BRIDGES, TOP as CAUSEWAY, WIDTH, buildCauseways } from './causeway.js';
import { PLAZA, PRECINCT, buildPrecinct } from './templo.js';
import { TLATELOLCO, buildCity } from './city.js';
import { buildMarket, buildMeeting, buildPeople } from './people.js';
import { loadBodies, setView, view } from './bodies.js';
import { buildScenery } from './scenery.js';
import { SunShadows } from './shadow.js';
import { GRID_TURN, ISLAND, PLACES, ROUTE_S, along, inside, project, ungrid } from './geo.js';

export const V = (x, y, z) => new Vector3(x, y, z);
/** Where the walk starts (on the Iztapalapa causeway 400 m short of the fort at Xoloc, the city 2 km ahead), and where
 * Moctezuma meets Cortés. */
export const S0 = ROUTE_S[3] - 420;
export const MEET = ROUTE_S[5];
const CITY = 0.9;

// The two great temples, each in its own frame: x north, z west (its front), from the city grid turned by -90°, scaled
// by k, its plaza at y0. Tenochtitlan's and Tlatelolco's.
const TY = GRID_TURN - Math.PI / 2, TC = Math.cos(TY), TS = Math.sin(TY);
const [TLX, TLZ] = PLACES.tlatelolco;
const TEMPLES = [{ x: 0, z: 0, k: 1, y0: PLAZA }, { x: TLX, z: TLZ, k: TLATELOLCO.k, y0: TLATELOLCO.y0 }];
const toTemple = (t, x, z) => { x -= t.x; z -= t.z; return [(x * TC - z * TS) / t.k, (x * TS + z * TC) / t.k]; };
const fromTemple = (t, x, z) => [t.x + (x * TC + z * TS) * t.k, t.z + (-x * TS + z * TC) * t.k];
const STAIR_FRONT = 51.6, STAIR_TOP = 23.6;
/** Height in the temple's own units (the plaza is 0). */
const stairY = (tz) => 1.2 + Math.max(0, Math.min(28.8, ((STAIR_FRONT - tz) * 28.8) / 28));
const topY = (t) => t.y0 + 30 * t.k;

function templeFloor(t, x, z, from) {
  const [tx, tz] = toTemple(t, x, z);
  const ax = Math.abs(tx), Y = (y) => t.y0 + y * t.k;
  if (ax > 46 || tz < -44 || tz > 56) return undefined;
  // Its top, its two stairs, its body (a wall), and its platform.
  if (ax < 26.5 && Math.abs(tz) < 23.2 && from > t.y0 + 15) return Y(30);
  if (tz >= STAIR_TOP - 0.4 && tz <= STAIR_FRONT && ax > 2.6 && ax < 24.2) return Y(stairY(tz));
  if (ax < 42 && Math.abs(tz) < 38.6) return NaN;
  return Y(1.2);
}

/** The height you stand at on (x, z), or NaN where you can't stand (the lake, a canal, a wall). `from` is your feet's y. */
function floorAt(x, z, from) {
  const p = project(x, z);
  if (p.d < WIDTH / 2 - 0.35 && p.s < ROUTE_S[6] - 2) return CAUSEWAY;
  for (const t of TEMPLES) { const y = templeFloor(t, x, z, from); if (y !== undefined) return y; }
  const [u, v] = ungrid(x, z);
  if (u > PRECINCT.u0 && u < PRECINCT.u1 && v > PRECINCT.v0 && v < PRECINCT.v1) return PLAZA;
  const [tu, tv] = ungrid(TLX, TLZ), [ra, rb, rc, rd] = TLATELOLCO.rect;
  if (u > tu + ra && u < tu + rc && v > tv + rb && v < tv + rd) return TLATELOLCO.y0;
  if (inside(x, z, ISLAND)) {
    const cu = (((u - 20) % 180) + 180) % 180, cv = (((v - 85) % 210) + 210) % 210;
    if (cu < 4 || cu > 176 || cv < 4 || cv > 206) return NaN; // a canal
    return CITY;
  }
  return NaN;
}

/** Invisible floors for the headset's pointer and stick: the precinct, and the temple's stairs and top. */
function floorMeshes(scene) {
  const p = [], ids = [];
  const quad = (pts) => { const b = p.length / 3; for (const q of pts) p.push(...q); ids.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2); };
  for (const t of TEMPLES) {
    const T = (x, y, z) => { const [wx, wz] = fromTemple(t, x, z); return [wx, t.y0 + y * t.k, wz]; };
    quad([T(-26.5, 30, -23.2), T(-26.5, 30, 23.2), T(26.5, 30, 23.2), T(26.5, 30, -23.2)]);
    for (const s of [-1, 1]) {
      const a = Math.min(s * 2.6, s * 24.2), b = Math.max(s * 2.6, s * 24.2);
      quad([T(a, 30, STAIR_TOP), T(a, 1.2, STAIR_FRONT), T(b, 1.2, STAIR_FRONT), T(b, 30, STAIR_TOP)]);
    }
    quad([T(-46, 1.2, 38.7), T(-46, 1.2, 56), T(46, 1.2, 56), T(46, 1.2, 38.7)]);
  }
  const c = Math.cos(GRID_TURN), s = Math.sin(GRID_TURN);
  const G = (u, v, y) => [u * c + v * s, y, -u * s + v * c];
  const { u0, u1, v0, v1 } = PRECINCT;
  quad([G(u0, v0, PLAZA), G(u0, v1, PLAZA), G(u1, v1, PLAZA), G(u1, v0, PLAZA)]);
  const [tu, tv] = ungrid(TLX, TLZ), [ra, rb, rc, rd] = TLATELOLCO.rect;
  quad([G(tu + ra, tv + rb, TLATELOLCO.y0), G(tu + ra, tv + rd, TLATELOLCO.y0), G(tu + rc, tv + rd, TLATELOLCO.y0), G(tu + rc, tv + rb, TLATELOLCO.y0)]);
  const m = new Mesh('walk-precinct', scene), vd = new VertexData();
  vd.positions = p; vd.indices = ids;
  vd.applyToMesh(m);
  m.isVisible = false; m.isPickable = true; m.freezeWorldMatrix();
  return m;
}

/**
 * The valley, the causeways and the city, then (loadPeople) the people. onBytes(loaded, total) reports what has come
 * over the network so far.
 */
export async function buildWorld(engine, onBytes) {
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0.5, 0.55, 0.6, 1);
  // Draw order: the sky (0), the valley with its logarithmic depth (1), then what is on you (2: the card, hands,
  // pointers), over it on a fresh depth buffer. Babylon's own meshes arrive in group 0 and are moved to 2.
  scene.onNewMeshAddedObservable.add((m) => { if (m.renderingGroupId === 0 && m.name !== 'sky') m.renderingGroupId = 2; });
  scene.setRenderingAutoClearDepthStencil(1, true);
  scene.setRenderingAutoClearDepthStencil(2, true);
  const land = await buildLand(scene, onBytes);
  const causeways = buildCauseways(scene);
  const precinct = buildPrecinct(scene);
  const city = buildCity(scene, land);
  const scenery = buildScenery(scene);
  const sun = new SunShadows(scene, () => [...city.houses, precinct.mesh, city.temples, ...city.calpolli, city.stalls, ...city.sections, ...city.canal, causeways.mesh, causeways.stakes, meeting?.props]);
  let people = null, meeting = null, market = null;
  const floors = [causeways.walk, floorMeshes(scene)];

  // Where the story stops: feet, and what to look at.
  const at = (s, side = 0, look = 120) => {
    const p = along(s);
    return { stand: V(p.x + p.dz * side, CAUSEWAY, p.z - p.dx * side), at: V(p.x + p.dx * look, CAUSEWAY + 1.6, p.z + p.dz * look) };
  };
  const bridge = BRIDGES.map((b) => b.s).filter((s) => s > S0).sort((a, b) => a - b)[0];
  // On Tlatelolco's top, at the head of the stairs, looking south over the market to Tenochtitlan's temple.
  const top = (() => { const t = TEMPLES[1], [x, z] = fromTemple(t, -21, 13); return { stand: V(x, topY(t), z), at: V(0, 20, 0) }; })();
  // At the foot of the Templo Mayor's stairs, between them.
  const templo = (() => { const t = TEMPLES[0], [x, z] = fromTemple(t, 0, 75), [lx, lz] = fromTemple(t, 0, 10); return { stand: V(x, PLAZA, z), at: V(lx, 24, lz) }; })();
  const spots = {
    // At the column's east side, so the riders ahead don't stand between you and the city.
    start: at(S0, 3.1, 400),
    bridge: at(bridge - 9, 1.5),
    xoloc: at(ROUTE_S[3] - 60),
    // On the fort's north wall, beside the gate, over the merlons: the city across the last two kilometres of water.
    xolocTop: (() => { const p = along(ROUTE_S[3] + 20 + 26), o = 6.5; return { stand: V(p.x + p.dz * o, CAUSEWAY + 3.4, p.z - p.dx * o), at: V(0, 30, 300) }; })(),
    edge: at(ROUTE_S[4] - 48),
    meeting: (() => { const p = along(MEET - 19), q = along(MEET + 2.2); return { stand: V(p.x - p.dz * 0.8, CAUSEWAY, p.z + p.dx * 0.8), at: V(q.x, CAUSEWAY + 1.1, q.z) }; })(),
    top,
    templo,
  };

  let hour = -1;
  const t0 = performance.now();
  scene.onBeforeRenderObservable.add(() => {
    light.time = (performance.now() - t0) / 1000;
    const cam = scene.activeCamera;
    if (!cam) return;
    const e = cam.globalPosition;
    const f = cam.getDirection(Vector3.Forward());
    setView(f.x, f.z);
    sun.update(e);
    updateLight(e);
    scenery.update(e);
    // Crowds that stand still are drawn only from where they can be made out.
    if (!people) return;
    const near = (x, z, r) => Math.hypot(e.x - x, e.z - z) < r;
    market.standing.setEnabled(near(TLX, TLZ, 1600));
    market.mass?.setEnabled(market.standing.on);
    meeting.standing.setEnabled(near(meeting.centre[0], meeting.centre[1], 1500));
    if (market.standing.on) market.standing.update(e, light.time);
    if (meeting.standing.on) meeting.standing.update(e);
  });

  // The crowds have been laid for this view.
  scene.onAfterRenderObservable.add(() => { view.dirty = false; });

  const world = {
    scene, land, causeways, precinct, city, people, meeting, market, floors, spots,
    /** Where Moctezuma and Cortés meet: [x, z]. */
    meetAt: (() => { const p = along(MEET + 1.5); return [p.x, p.z]; })(),
    /** The people: fetched after the place itself is up. */
    async loadPeople(onPeopleBytes) {
      const bodies = await loadBodies(scene, onPeopleBytes);
      world.people = people = buildPeople(scene, bodies);
      world.meeting = meeting = buildMeeting(scene, people, bodies, MEET, city.front);
      world.market = market = buildMarket(scene, people, bodies, PLACES.tlatelolco);
      return people;
    },
    floorAt,
    /** One step from `feet` towards (x, z): where you end up. */
    walk(feet, x, z) {
      const y = floorAt(x, z, feet.y);
      if (Number.isNaN(y) || Math.abs(y - feet.y) > 1.7) return feet;
      return V(x, y, z);
    },
    /** The morning goes by as you walk: dawn at the start, about half past nine at the meeting. */
    setHour(h) { if (Math.abs(h - hour) > 0.004) { hour = h; setTime(h); } },
    hourAt(pos) {
      if (pos.y > 15) return 10.4;
      const p = project(pos.x, pos.z);
      return 6.9 + 2.6 * Math.max(0, Math.min(1, (p.s - S0) / (MEET - S0)));
    },
  };
  return world;
}

import { Color3, Color4, DirectionalLight, Engine, HemisphericLight, Matrix, MeshBuilder, ParticleSystem, Quaternion, Scene, Texture, TransformNode, UniversalCamera, Vector3, DynamicTexture } from '@babylonjs/core';
import '@babylonjs/loaders/glTF'; // the boat, the people and tracked hands are .glb
import { continueInVr, createCard, createMenuControls, createPresence, createXr, mountPresenceControls, presenceCard, xrPose, xrSupported, onPhoneTurn } from '@vrtor/xr-shell';
import { createAir, createSky } from './sky.js';
import { createLand, lakeMask, loadSite } from './land.js';
import { createBilge, createLake, createSea } from './water.js';
import { DRAUGHT, createBoat, loadBoat } from './boat.js';
import { createPeople, crewFor } from './people.js';
import { createShore } from './shore.js';
import { createTowns } from './towns.js';
import { ROUTE, STOPS } from './story.js';
import { createCaptions } from './captions.js';
import { createAudio } from './audio.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new Vector3(x, y, z);
const EYE = 1.62, SEATED_EYE = 1.2;
const params = new URLSearchParams(location.search);
const ui = { loading: $('.loading'), pct: $('.loading-pct'), card: $('.card'), kicker: $('.card-kicker'), title: $('.card-title'), body: $('.card-body'), fact: $('.card-fact'), actions: $('.card-actions'), vr: $('[data-enter-vr]'), learn: $('[data-learn]'), hint: $('.hint'), sound: $('[data-sound]') };
const engine = new Engine($('#scene'), true, { xrCompatible: true, stencil: false }, true);
const keys = new Set();
const audio = createAudio();
const MOTION_KEY = 'vrtor.galilee.ride';
let ride = false;
try { ride = localStorage.getItem(MOTION_KEY) === 'on'; } catch {}
let scene, rig, panel, presence, walker, root, air, sea, site, land, lake, bilge, boat, others = [], people, towns, captions, sun, hemi, spray;
let page = -1, open = true, places = false, peopleCard = false, stop = STOPS[0], stopT = 0, shown = 0, wet = 0;
const inXr = () => !!rig?.inXr();
const action = (label, onClick, primary = false) => ({ label, onClick, primary });
// Where you are: on the ground (feet in the lake frame) or in the boat (feet in the boat's frame).
let where = { kind: 'ground', feet: V(0, 0, 0), centre: V(0, 0, 0), radius: 40 };
let origin = V(0, 0, 0), groundFix = 0;
const level = { storm: 0, breeze: 0, haze: 0, bilge: 0 };
const debug = { free: false, freeze: false };

/** Lake-frame positions along the crossing, and the harbour and lookout spots, found on the land. */
function geography() {
  const from = site.toLocal(...ROUTE.from), to = site.toLocal(...ROUTE.to);
  const water = (x, z) => site.at(x, z) < -0.5;
  // Capernaum: the nearest water to the town's middle, then 14 m out; the boat's bow toward the shore.
  let best = null;
  for (let a = 0; a < 360; a += 3) {
    const b = (a * Math.PI) / 180;
    for (let r = 10; r < 500; r += 4) {
      const x = from[0] + Math.sin(b) * r, z = from[1] + Math.cos(b) * r;
      if (water(x, z)) { if (!best || r < best.r) best = { r, b, x, z }; break; }
    }
  }
  const out = [Math.sin(best.b), Math.cos(best.b)];
  // you stand on the beach a few metres up from the water
  let back = 4;
  while (back < 40 && land.groundAt(best.x - out[0] * back, best.z - out[1] * back) < 0.4) back += 2;
  const harbour = { boat: [best.x + out[0] * 12, best.z + out[1] * 12], heading: ((best.b * 180) / Math.PI + 180) % 360,
    stand: [best.x - out[0] * back, best.z - out[1] * back], look: [best.x + out[0] * 24, best.z + out[1] * 24] };
  // Arbel: the top of the cliff, 40 m back from its edge toward the lake (the drawn ground is coarse at the edge)
  const [ax, az] = site.toLocal(32.8225, 35.4985);
  let top = { h: -1e9 };
  for (let dx = -400; dx <= 400; dx += 25) for (let dz = -400; dz <= 400; dz += 25) { const h = site.at(ax + dx, az + dz); if (h > top.h) top = { h, x: ax + dx, z: az + dz }; }
  const lake = site.toLocal(32.83, 35.57), dir = [lake[0] - top.x, lake[1] - top.z], dl = Math.hypot(...dir);
  let ex = top.x, ez = top.z;
  for (let s = 0; s < 1500; s += 5) {
    const x = top.x + (dir[0] / dl) * s, z = top.z + (dir[1] / dl) * s;
    if (site.at(x, z) < top.h - 30) break;
    ex = x; ez = z;
  }
  const mg = site.toLocal(32.8263, 35.5163);                     // Magdala's harbour, below
  const arbel = { stand: [ex - (dir[0] / dl) * 10, ez - (dir[1] / dl) * 10], look: [mg[0] + (lake[0] - mg[0]) * 0.35, mg[1] + (lake[1] - mg[1]) * 0.35] };
  const along = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  return { harbour, arbel, along, from, to };
}
let geo, shore;

// ---- the card
const PLACES = STOPS.map((s, i) => [i, s.label]);
const controls = () => (inXr() ? 'Left stick: walk in the bow. Right stick: turn. A or X opens and closes this card.' : 'Drag to look. WASD or the arrow keys to move about the bow.');
function content() {
  if (peopleCard && presence) return presenceCard(presence, action, () => { peopleCard = false; render(); });
  const sound = action(audio.on ? 'Sound off' : 'Sound on', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
  const motion = action(ride ? 'Ride with the boat: on' : 'Ride with the boat: off', () => { ride = !ride; try { localStorage.setItem(MOTION_KEY, ride ? 'on' : 'off'); } catch {} render(); });
  if (places) return { kicker: 'Sea of Galilee · Go to', title: 'Where to?', body: 'Pick a moment of the crossing.', fact: '', actions: [...PLACES.map(([i, label]) => action(label, () => { places = false; goTo(i); close(); })), action('Back', () => { places = false; render(); })] };
  if (page >= 0) {
    const p = STOPS[page], last = page === STOPS.length - 1;
    return { kicker: `Sea of Galilee · ${page + 1} of ${STOPS.length}`, title: p.title, body: p.body, fact: p.fact, actions: [action('Look around', close), action(last ? 'Done' : 'Next', () => { if (last) { page = -1; close(); return; } page += 1; goTo(page); render(); }, true)] };
  }
  const extra = inXr() && presence?.state.status === 'online' ? [action('People', () => { peopleCard = true; render(); })] : [];
  return {
    kicker: 'The Gospels · Sea of Galilee',
    title: 'Jesus calms the storm',
    body: 'Cross the Sea of Galilee at dusk in a boat of his time, the one found at Ginosar, rebuilt from its lines. The storm and the great calm, as Mark tells them (Mark 4:35-41).',
    fact: controls(),
    actions: [action('Start', () => { page = 0; goTo(0); render(); }, true), action('Learn', () => { page = Math.max(0, STOPS.indexOf(stop)); goTo(page); render(); }), action('Go to', () => { places = true; render(); }), sound, motion, ...extra],
  };
}
function render() {
  const data = content();
  document.body.classList.toggle('card-open', open);
  if (inXr()) {
    ui.card.hidden = true;
    if (!open) { panel.hide(); return; }
    panel.setContent({ ...data, onClose: close });
    const f = rig.headForward(), a = -0.45;
    panel.place(rig.headPosition(), V(f.x * Math.cos(a) + f.z * Math.sin(a), 0, -f.x * Math.sin(a) + f.z * Math.cos(a)));
    return;
  }
  panel?.hide(); ui.card.hidden = !open;
  if (!open) return;
  ui.kicker.textContent = data.kicker; ui.title.textContent = data.title; ui.body.textContent = data.body; ui.fact.textContent = data.fact; ui.fact.hidden = !data.fact;
  ui.actions.replaceChildren(...data.actions.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = x.primary ? 'btn btn-primary' : 'btn'; b.textContent = x.label; b.addEventListener('click', x.onClick); return b; }));
  ui.sound.setAttribute('aria-pressed', String(audio.on));
}
function close() { open = false; peopleCard = false; places = false; render(); if (!inXr()) $('#scene').focus({ preventScroll: true }); }

// ---- moving between stops
const BOW_SPOT = V(-0.25, 0.25, 7.0 - 4.415);           // standing on the ceiling forward of the mast, port of the centreline
const LOOK_AFT = V(0.0, 1.6, 1.2 - 4.415);
const WALK = { u0: 5.95, u1: 7.3 };
function placeBoats(s, i) {
  if (s.key === 'harbour') {
    boat.place(geo.harbour.boat[0], geo.harbour.boat[1], geo.harbour.heading);
  } else {
    const [x, z] = geo.along(s.along ?? 0.3);
    boat.place(x, z, s.heading ?? 131);
  }
  boat.setGear(s.gear); boat.snapGear();
  // the other boats: astern and abeam at dusk, scattered in the storm, moored by the harbour
  const r = boat.rest, h = r.rotation.y;
  const off = s.key === 'harbour' ? [[-22, -2, 0], [30, -6, 0]] : s.key === 'dusk' || s.key === 'arbel' ? [[-55, -70, -6], [48, -125, 4]] : [[-160, 140, 30], [210, -90, -40]];
  others.forEach((o, k) => {
    const [ox, oz, dh] = off[k];
    o.place(r.position.x + Math.cos(h) * ox + Math.sin(h) * oz, r.position.z - Math.sin(h) * ox + Math.cos(h) * oz, (h * 180) / Math.PI + dh);
    o.setGear({ ...s.gear, oars: s.gear.oars === 'row' ? 'row' : 'shipped' }); o.snapGear();
  });
  void i;
}
async function goTo(i) {
  const s = STOPS[i];
  stop = s; stopT = 0; shown = 0;
  air.set(s.sun, s.haze, s.key === 'arbel' ? 0.000035 : 0.00005);
  if (s.key !== 'calm' || level.storm < 0.5) { level.storm = s.key === 'calm' ? 1 : s.key === 'storm' ? 0.05 : s.storm; }
  level.breeze = s.breeze; level.haze = s.key === 'calm' ? 0.55 : s.haze;
  level.bilge = s.key === 'calm' ? Math.max(level.bilge, 0.28) : s.key === 'storm' ? 0.03 : 0;
  air.cloud = s.key === 'calm' ? 0.68 : 0; level.sun = undefined;
  wet = s.key === 'calm' ? 1 : 0;
  shore.show(s.key === 'harbour');
  placeBoats(s, i);
  await people.arrange(s.key);
  // you: on the shore at Capernaum, on Arbel's top, otherwise in the bow
  if (s.key === 'harbour' || s.key === 'arbel') {
    const g = s.key === 'harbour' ? geo.harbour : geo.arbel;
    const y = Math.max(0.2, land.groundAt(...g.stand));
    groundFix = y - site.at(...g.stand);
    where = { kind: 'ground', feet: V(g.stand[0], y, g.stand[1]), centre: V(g.stand[0], y, g.stand[1]), radius: s.key === 'arbel' ? 25 : 30, look: V(g.look[0], s.key === 'arbel' ? 0 : 1.2, g.look[1]) };
    origin = V(g.stand[0], 0, g.stand[1]);
  } else {
    where = { kind: 'boat', feet: BOW_SPOT.clone() };
    origin = boat.rest.position.clone();
  }
  root.position.set(-origin.x, 0, -origin.z);
  root.rotationQuaternion = Quaternion.Identity();
  land.shade(air.sun.dir);
  lake.setSkyline(site, boat.rest.position.x, boat.rest.position.z);
  captions.hide();
  placeViewer(true);
  if (inXr()) {
    const eye = viewerEye();
    const look = where.kind === 'boat' ? Vector3.TransformCoordinates(LOOK_AFT, boat.rest.getWorldMatrix()) : where.look.subtract(origin);
    await rig.moveTo(eye.subtract(V(0, EYE, 0)), look);
  }
}

/** The eye in the rendered world, for where you are now. */
function viewerEye() {
  if (where.kind === 'ground') return V(where.feet.x - origin.x, where.feet.y + EYE, where.feet.z - origin.z);
  const st = boat.state;
  const f = where.feet;
  if (ride) return Vector3.TransformCoordinates(V(f.x, f.y + EYE, f.z), boat.body.getWorldMatrix());
  // steady: the boat moves round you; you follow a third of its rise and fall at your feet
  return Vector3.TransformCoordinates(V(f.x, f.y - DRAUGHT + 0.35 * st.heave + EYE, f.z), boat.rest.getWorldMatrix());
}
function placeViewer(look) {
  if (inXr()) return;
  walker.position.copyFrom(viewerEye());
  if (look) walker.setTarget(where.kind === 'boat' ? Vector3.TransformCoordinates(LOOK_AFT, boat.rest.getWorldMatrix()) : where.look.subtract(origin));
}

// ---- each frame
let lastEyeLift = 0, lastSheet = 0;
function frame(dt) {
  if (debug.freeze) return;
  const s = stop;
  stopT += dt;
  sea.time += dt;
  // the sea's levels: the storm builds over about 20 s; at the calm, wind and waves stop together
  if (s.key === 'storm') level.storm = Math.min(1, level.storm + dt / 20);
  else if (s.key === 'calm') { if (stopT > s.calmAfter) level.storm = Math.max(0, level.storm - dt / 2.2); }
  else level.storm += (s.storm - level.storm) * Math.min(1, dt * 0.5);
  sea.storm = level.storm * (s.key === 'calm' ? 1 : 1);
  sea.breeze += (level.breeze - sea.breeze) * Math.min(1, dt * 0.3);
  const hazeT = s.key === 'calm' ? (stopT > s.calmAfter ? s.haze : 0.55) : s.haze * Math.min(1, level.storm * 1.4);
  level.haze += (hazeT - level.haze) * Math.min(1, dt * 0.6);
  // the light: in the storm it falls fast (the scene's minutes are shortened); at the calm the cloud breaks and the
  // last of the dusk shows again in the west
  let sunDeg = s.sun;
  if (s.key === 'storm') sunDeg = s.sun - Math.min(1, stopT / 50) * 3.2;
  if (s.key === 'calm') sunDeg = stopT > s.calmAfter ? s.sun : s.sun - 1.6;
  level.sun = level.sun === undefined ? sunDeg : level.sun + (sunDeg - level.sun) * Math.min(1, dt * (s.key === 'calm' ? 0.5 : 2));
  const cloudT = s.key === 'storm' ? 0.68 * Math.min(1, level.storm * 1.3) : s.key === 'calm' ? (stopT > s.calmAfter ? 0.12 : 0.68) : 0;
  air.cloud += (cloudT - air.cloud) * Math.min(1, dt * (s.key === 'calm' ? 0.45 : 0.4));
  // mid-level cloud carried west off the Golan, faster than life so the eye catches it
  air.cloudOff[0] += dt * (0.012 + 0.07 * level.storm);
  air.set(level.sun, level.haze, (s.key === 'arbel' ? 0.000035 : 0.00005) + level.haze * 0.00045);
  const lum = 0.2126 * air.k.amb[0] + 0.7152 * air.k.amb[1] + 0.0722 * air.k.amb[2];
  // the eye adapts, but not all the way: the storm is meant to feel dark
  air.expo = Math.min(3.2 - 2.0 * level.storm, Math.max(1, 0.2 / lum));
  // water coming aboard faster than two men can bail it out: up to about 30 cm over the floor ("already filled")
  if (s.key === 'storm') level.bilge = Math.min(0.32, level.bilge + dt * 0.006 * level.storm);
  wet = Math.max(wet, level.storm > 0.3 ? 1 : 0);
  // boats ride the waves
  const list = sea.waves();
  if (where.kind === 'boat') boat.pivot.copyFrom(where.feet);
  else boat.pivot.set(0, 1, 0);
  boat.step(dt, sea, list, sea.time);
  others.forEach((o) => o.step(dt, sea, list, sea.time));
  // ride: the world moves so the boat stays put round you
  if (ride && where.kind === 'boat') {
    const R = Matrix.Compose(V(1, 1, 1), Quaternion.RotationYawPitchRoll(boat.rest.rotation.y, 0, 0), boat.rest.position);   // rest in the lake frame
    const A = Matrix.Compose(V(1, 1, 1), boat.motion.rotationQuaternion, boat.motion.position);
    const W = Matrix.Invert(R).multiply(Matrix.Invert(A)).multiply(R).multiply(Matrix.Translation(-origin.x, 0, -origin.z));
    const sc = V(1, 1, 1), q = new Quaternion(), p = V(0, 0, 0);
    W.decompose(sc, q, p);
    root.position.copyFrom(p); root.rotationQuaternion = q;
  } else { root.position.set(-origin.x, 0, -origin.z); root.rotationQuaternion = Quaternion.Identity(); }
  root.computeWorldMatrix(true);
  boat.rest.computeWorldMatrix(true); boat.body.computeWorldMatrix(true);
  lake.setBoats([boat, ...others].map((b) => Matrix.Invert(b.lakeMatrix())));
  // the eye in the lake's frame, for the shaders
  const head = inXr() ? rig.headPosition() : walker.position;
  air.eye = Vector3.TransformCoordinates(head, Matrix.Invert(root.getWorldMatrix()));
  // lights for Babylon's own materials (boat, people, houses)
  const rot = root.rotationQuaternion ?? Quaternion.Identity();
  sun.direction = air.sun.dir.scale(-1).applyRotationQuaternion(rot);
  sun.diffuse = air.sunColor().scale(Math.max(0, Math.min(1, air.sun.dir.y * 25 + 0.2)) * land.litAt(air.eye.x, air.eye.z));
  sun.specular = sun.diffuse.scale(0.6 + wet * 0.8);
  scene.fogDensity = air.fog; scene.fogColor = air.horizonScreen();
  hemi.diffuse = air.ambient(); hemi.groundColor = air.ambient().scale(0.35);
  hemi.direction = V(0, 1, 0).applyRotationQuaternion(rot);
  boat.wet(wet, level.storm);
  towns.light(s.lamps ?? 0);
  towns.names(s.key === 'arbel', head);
  bilge.update(level.bilge, sea.time, head, boat.state, level.storm, dt);
  // you, in the boat
  if (!inXr()) { if (!debug.free) placeViewer(false); }
  else if (where.kind === 'boat') {
    // follow a part of the heave without any turning; in ride mode the boat is still, so nothing to do
    const lift = ride ? 0 : 0.35 * boat.state.heave;
    rig.camera.position.y += lift - lastEyeLift; lastEyeLift = lift;
    // keep the pivot under you
    const local = Vector3.TransformCoordinates(rig.headPosition(), Matrix.Invert(boat.rest.getWorldMatrix()));
    where.feet.x = local.x; where.feet.z = local.z;
  }
  // spray off the crests in the storm, blown over the boat
  // a steady drift of spindrift, and sheets of spray when a sea strikes the quarter or the bow plunges
  const plunge = Math.max(0, -boat.state.pitchV - 0.12), slam = Math.abs(boat.state.rollV) > 0.22;
  spray.drift.emitRate = level.storm > 0.35 ? 700 * level.storm : 0;
  if (level.storm > 0.5 && (plunge > 0.05 || slam) && sea.time - lastSheet > 1.3) {
    lastSheet = sea.time;
    const at = plunge > 0.05 ? spray.bowAt : boat.state.rollV > 0 ? spray.portAt : spray.stbdAt;
    spray.throwFrom(at);
    spray.sheet.manualEmitCount = Math.round(250 + 250 * level.storm);
    audio.hit(0.6 * level.storm, at.sd * -0.6);
  }
  // words at their moments
  const cap = s.captions[shown];
  if (cap && stopT >= cap[0]) {
    shown += 1;
    captions.show(cap[1], cap[2], { inXr: inXr(), head: inXr() ? rig.headPosition() : null, forward: inXr() ? rig.headForward() : null });
  }
  captions.update(dt);
  audio.update(dt, { shore: where.kind === 'ground' && s.key === 'harbour', storm: level.storm, breeze: sea.breeze, sail: s.gear.sail === 'set' ? 1 : 0, rowing: s.gear.oars === 'row', bilge: level.bilge, near: s.key === 'arbel' ? 0.05 : where.kind === 'ground' ? 0.5 : 1 });
  // walking without a headset
  if (inXr()) return;
  const fwd = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')), side = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
  if (!fwd && !side) return;
  const f = walker.getDirection(Vector3.Forward()); f.y = 0; f.normalize();
  const go = f.scale(fwd).add(V(f.z, 0, -f.x).scale(side)).normalize().scale(1.1 * dt);
  if (where.kind === 'boat') {
    const inv = Matrix.Invert(boat.rest.getWorldMatrix());
    const d = Vector3.TransformNormal(go, inv);
    const u = Math.max(WALK.u0, Math.min(WALK.u1, where.feet.z + d.z + 4.415));
    const b = kitInner(u, 0.6) - 0.28;
    where.feet.z = u - 4.415; where.feet.x = Math.max(-b, Math.min(b, where.feet.x + d.x));
    where.feet.y = Math.max(0.235, ceilAt(u));
  } else {
    const nx = where.feet.x + go.x, nz = where.feet.z + go.z;
    const y = site.at(nx, nz) + groundFix;
    if (y > 0.2 && Math.hypot(nx - where.centre.x, nz - where.centre.z) < where.radius) { where.feet.x = nx; where.feet.z = nz; where.feet.y = y; }
  }
}
let hull;
const kitInner = (u, h) => {
  const ut = hull.utab, ht = hull.htab;
  const a = Math.max(0, Math.min(ut.length - 2, Math.floor((u / hull.loa) * (ut.length - 1))));
  const b = Math.max(0, Math.min(ht.length - 2, Math.floor((h / ht[ht.length - 1]) * (ht.length - 1))));
  return hull.inner[a][b];
};
const ceilAt = (u) => { const c = hull.ceiling; let y = c[0][1]; for (const [uu, h] of c) if (uu <= u) y = h; return y; };

/**
 * Spray: soft, at least several pixels wide (flicker rule: nothing finer than a pixel), streaked along its flight.
 * Spindrift torn off the crests round the boat, skimming within a metre of the water with the wind; and sheets
 * thrown up where a sea strikes the quarter or the bow plunges, low over the gunwale and falling back within a second
 * or so. The easterly is over the stern (she runs before it), so everything is carried forward, toward the bow.
 */
function makeSpray() {
  const t = new DynamicTexture('spray', { width: 64, height: 64 }, scene, true);
  const g = t.getContext(), grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,0.8)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.3)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); t.update(); t.hasAlpha = true;
  const node = (x, y, z) => { const n = new TransformNode('spray-at', scene); n.parent = boat.body; n.position.set(x, y, z); return n; };
  const R = Math.random;
  const common = (ps) => {
    ps.particleTexture = t;
    ps.gravity = V(0, -9.8, 0);
    ps.color1 = new Color4(0.86, 0.88, 0.86, 0.5); ps.color2 = new Color4(0.74, 0.78, 0.76, 0.35); ps.colorDead = new Color4(0.7, 0.72, 0.7, 0);
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    ps.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;   // drawn out along the flight: streaks
    ps.minScaleX = 1; ps.maxScaleX = 1; ps.minScaleY = 2.2; ps.maxScaleY = 3.5;
    ps.isLocal = false;
    ps.start();
  };
  // spindrift: off the sea round the boat (not inside her), a metre or less above the water, flying with the wind
  const drift = new ParticleSystem('spindrift', 900, scene);
  drift.emitter = node(0, 0, 0);
  drift.startPositionFunction = (m, out) => {
    const sd = R() < 0.5 ? -1 : 1, x = sd * (1.6 + R() * 7), z = -9 + R() * 18, y = 0.25 + R() * 0.35;
    Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, m, out);
  };
  drift.startDirectionFunction = (m, out) => Vector3.TransformNormalFromFloatsToRef((R() - 0.5) * 1.2, 0.4 + R() * 1.0, 6 + R() * 4, m, out);
  drift.minSize = 0.035; drift.maxSize = 0.09; drift.minLifeTime = 0.35; drift.maxLifeTime = 0.8;
  drift.emitRate = 0;
  common(drift);
  // a sheet: thrown from where the sea strikes, up to about a metre over the gunwale, some of it across the boat
  const sheet = new ParticleSystem('spray-sheet', 1400, scene);
  let side = 0;
  sheet.startPositionFunction = (m, out) => {
    const x = side ? side * (1.05 + R() * 0.25) : (R() - 0.5) * 0.6, z = side ? (R() - 0.5) * 1.6 : (R() - 0.5) * 0.5;
    Vector3.TransformCoordinatesFromFloatsToRef(x, 0.85 + R() * 0.2, z, m, out);
  };
  sheet.startDirectionFunction = (m, out) => {
    const up = 2.2 + R() * 2.2;
    const x = side ? side * (-1.4 + R() * 2.4) : (R() - 0.5) * 4.5;
    Vector3.TransformNormalFromFloatsToRef(x, up, 2.5 + R() * 4, m, out);
  };
  sheet.minSize = 0.03; sheet.maxSize = 0.08; sheet.minLifeTime = 0.6; sheet.maxLifeTime = 1.1;
  sheet.emitRate = 0;
  common(sheet);
  const at = (n, sd) => ({ n, sd });
  const places = { bowAt: at(node(0, 0, 4.0), 0), portAt: at(node(0, 0, -2.6), -1), stbdAt: at(node(0, 0, -2.6), 1) };
  return { drift, sheet, ...places, throwFrom(p) { side = p.sd; sheet.emitter = p.n; } };
}

async function start() {
  scene = new Scene(engine);
  scene.clearColor = new Color4(0.1, 0.1, 0.12, 1);
  scene.skipPointerMovePicking = true;
  scene.autoClear = true;
  scene.fogMode = Scene.FOGMODE_EXP;
  root = new TransformNode('lake', scene);
  root.rotationQuaternion = Quaternion.Identity();
  air = createAir(); sea = createSea();
  const progress = (p) => { ui.pct.textContent = `${Math.round(p * 100)}%`; };
  progress(0.05);
  site = await loadSite(); progress(0.35);
  land = createLand(scene, site, air, root);
  const sky = createSky(scene, air); sky.parent = root;
  const kit = await loadBoat(scene); hull = kit.hull; progress(0.6);
  boat = createBoat(scene, kit, root, { name: 'boat', full: true });
  boat.wet = makeWet(kit.materials);
  others = [createBoat(scene, kit, root, { name: 'b2', full: false }), createBoat(scene, kit, root, { name: 'b3', full: false })];
  others.forEach((o, i) => { o.wet = () => {}; crewFor(scene, o.body, 5 + i, i * 3); });
  lake = createLake(scene, { air, sea, root, mask: lakeMask(scene), shadow: land.shadow, box: site.meta.box, hull });
  bilge = createBilge(scene, { air, boatNode: boat.body, hull, root });
  towns = createTowns(scene, site, air, root);
  people = await createPeople(scene, boat.body); progress(0.8);
  hemi = new HemisphericLight('sky', V(0, 1, 0), scene); hemi.specular = Color3.Black();
  sun = new DirectionalLight('sun', V(0, -1, 0), scene);
  geo = geography();
  shore = createShore(scene, land, air, root, geo.harbour.stand);
  walker = new UniversalCamera('walk', V(0, 2, 0), scene);
  Object.assign(walker, { minZ: 0.08, maxZ: 150000, fov: 0.9, angularSensibility: 2200, inertia: 0, keysUp: [], keysDown: [], keysLeft: [], keysRight: [] });
  scene.activeCamera = walker; walker.attachControl($('#scene'), true);
  onPhoneTurn((yaw, pitch) => { if (!inXr()) { walker.rotation.y += yaw; walker.rotation.x = Math.max(-1.5, Math.min(1.5, walker.rotation.x - pitch)); } });
  captions = createCaptions(scene, $('.verse'));
  spray = makeSpray();
  // the water's edge wins over land a hair above it at a distance (depth precision)
  lake.mesh.material.zOffset = -2;
  panel = createCard(scene, { name: 'galilee-card', height: 0.96 });
  let refreshBar = () => {};
  presence = createPresence(scene, {
    subject: 'galilee',
    getPose: () => (inXr() ? xrPose(rig, 0) : { area: 0, head: walker.position, forward: walker.getDirection(Vector3.Forward()) }),
    onChange: (state) => { refreshBar(state); if (inXr() && open && peopleCard) panel.setContent({ ...content(), onClose: close }); },
  });
  refreshBar = mountPresenceControls(presence, $('.presence-controls')); refreshBar(presence.state);
  await goTo(Number(params.get('stop') ?? 0) || 0);
  // floors you can stand on in the headset: the bow's ceiling, and a patch of ground at the shore stops
  const bowFloor = MeshBuilder.CreateBox('bow-floor', { width: 1.3, height: 0.02, depth: WALK.u1 - WALK.u0 }, scene);
  bowFloor.parent = boat.body; bowFloor.position.set(0, 0.25, (WALK.u0 + WALK.u1) / 2 - 4.415); bowFloor.visibility = 0; bowFloor.isPickable = true;
  try { if (await xrSupported()) rig = await createXr(scene, { floorMeshes: [bowFloor], start: { position: viewerEye().subtract(V(0, EYE, 0)), lookAt: V(0, 1.5, -10) }, resolution: null }); } catch (e) { console.warn('[galilee] VR unavailable', e); }
  if (rig) {
    ui.vr.hidden = false; document.body.classList.add('xr-ready');
    for (const p of panel.panels) rig.mirrorPanel(p, { interactive: true });
    // the sky dome is 200 km across and Hermon 60 km off: the headset's default 10 km would clip them
    rig.camera.maxZ = 150000; rig.camera.minZ = 0.08;
    let frames = -1;
    rig.onChange((entered) => {
      document.body.classList.toggle('in-xr', entered); frames = entered ? 0 : -1; lastEyeLift = 0;
      if (!entered) { placeViewer(true); render(); }
    });
    rig.xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
      if (frames < 0 || ++frames < 6) return;
      frames = -1; goTo(STOPS.indexOf(stop)); open = true; render();
    });
    presence.attachXr(rig.xr);
    createMenuControls(scene, rig, panel, { open: () => { open = true; render(); }, close });
  }
  scene.onBeforeRenderObservable.add(() => frame(Math.min(0.1, engine.getDeltaTime() / 1000)));
  continueInVr(rig, ui.vr);
  if (params.has('debug')) window.__galilee = { debug, root, scene, engine, goTo, walker, boat, sea, air, level, get stop() { return stop; }, set t(v) { stopT = v; }, people, where, site };
  ui.loading.hidden = true; ui.hint.hidden = false; ui.learn.disabled = false; ui.sound.hidden = false; render();
}

/** Wet wood darkens and shines (the storm), dry it is dull. */
function makeWet(m) {
  const dry = { pitchSp: m.pitch.specularColor.clone(), woodD: Color3.White(), woodSp: m.wood.specularColor.clone() };
  let last = -1;
  return (w) => {
    if (Math.abs(w - last) < 0.01) return; last = w;
    m.pitch.specularColor = dry.pitchSp.scale(1 + w * 2.5); m.pitch.specularPower = 24 + w * 40;
    m.wood.diffuseColor = dry.woodD.scale(1 - w * 0.38); m.wood.specularColor = dry.woodSp.add(new Color3(0.14, 0.13, 0.12).scale(w)); m.wood.specularPower = 16 + w * 30;
  };
}

ui.learn.addEventListener('click', () => { page = Math.max(0, STOPS.indexOf(stop)); open = true; goTo(page); render(); });
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setOn(!audio.on); render(); });
ui.vr.addEventListener('click', async () => { audio.unlock(); ui.vr.disabled = true; try { await rig.enter(); } catch (e) { console.warn('[galilee] Enter VR failed', e); } finally { ui.vr.disabled = false; } });
$('[data-retry]').addEventListener('click', () => location.reload());
$('.card-close').addEventListener('click', close);
addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const MOVES = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
window.addEventListener('keydown', (e) => { audio.unlock(); if (e.key === 'Escape') { close(); return; } const k = e.key.toLowerCase(); if (!e.ctrlKey && !e.metaKey && !e.altKey && MOVES.includes(k)) { e.preventDefault(); keys.add(k); } });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.move); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => keys.delete(b.dataset.move));
}
window.addEventListener('resize', () => engine.resize());
engine.runRenderLoop(() => scene?.activeCamera && scene.render());
start().catch((e) => { console.error('[galilee]', e); ui.pct.textContent = 'The lake could not load. Please try again.'; $('[data-retry]').hidden = false; });
void SEATED_EYE; void Texture;

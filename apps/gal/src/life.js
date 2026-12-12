// Where the animals are and what they do, as snorkellers and divers meet them (assets-src/galapagos/tuneles.md,
// darwin.md and animals.md):
// - Los Túneles: whitetip reef sharks resting on the sand in a cave, five or six together; green turtles grazing the
//   turf on the rock and coming up to breathe; spotted eagle rays in pairs through the channels; golden cownose rays in
//   a school over the sand; a sea lion that comes to look at you; penguins darting near the surface; surgeonfish
//   grazing in a school, barberfish and king angelfish about the rock.
// - Darwin: a school of scalloped hammerheads in the blue off the ledge, in two or three layers, a few coming close to
//   be cleaned; Galápagos sharks patrolling the slope; a whale shark passing a few metres off the ledge (July to
//   December); barberfish and king angelfish at the cleaning station over your head; turtles and eagle rays.
import { Vector3 } from '@babylonjs/core';
import { crowd } from './crowd.js';

const TAU = Math.PI * 2;
const rand = mulberry(7);

/** A closed path through points: position at any distance along it (Catmull-Rom). */
function loop(points) {
  const pts = points.map((p) => p.clone());
  const n = pts.length;
  const at = (i, t, out = new Vector3()) => {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    // Catmull-Rom.
    const t2 = t * t, t3 = t2 * t;
    const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    return out.set(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z));
  };
  const segs = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    let l = 0, prev = at(i, 0);
    for (let k = 1; k <= 12; k++) {
      const q = at(i, k / 12);
      l += Vector3.Distance(prev, q);
      prev = q;
    }
    segs.push(Math.max(l, 1e-3));
    total += Math.max(l, 1e-3);
  }
  function sample(d, out = new Vector3()) {
    d = ((d % total) + total) % total;
    let i = 0;
    while (i < n - 1 && d > segs[i]) d -= segs[i++];
    return at(i, Math.min(1, d / segs[i]), out);
  }
  return { total, sample };
}

const tmpA = new Vector3();
const tmpB = new Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Puts a node at distance d along a path, facing along it; returns how sharply it is turning (for the bend). */
function follow(node, path, d, lead = 0.6) {
  path.sample(d, node.position);
  path.sample(d + lead, tmpA);
  path.sample(d + 2 * lead, tmpB);
  const h0 = Math.atan2(tmpA.x - node.position.x, tmpA.z - node.position.z);
  const h1 = Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z);
  node.rotation.y = h0;
  node.rotation.x = -Math.atan2(tmpA.y - node.position.y, Math.hypot(tmpA.x - node.position.x, tmpA.z - node.position.z));
  return wrap(h1 - h0);
}

/** Points round a centre that stay in water at least `depth` under height y (bedAt null is lava), dropping any
 * whose way to the next crosses the lava. */
function waterRing(bedAt, cx, cz, r, y, count, depth, squash = 1, seed = 0) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const a = (k / count) * TAU + seed;
    for (const f of [1, 0.85, 1.15, 0.7, 1.3, 0.55, 1.5, 0.4]) {
      const x = cx + Math.sin(a) * r * f, z = cz + Math.cos(a) * r * f * squash;
      const b = bedAt(x, z);
      if (b !== null && b < y - depth) {
        out.push(new Vector3(x, y, z));
        break;
      }
    }
  }
  const kept = out.filter((p, i) => {
    const q = out[(i + 1) % out.length];
    for (let t = 0.2; t < 1; t += 0.2) if (bedAt(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t) === null) return false;
    return true;
  });
  if (kept.length >= 3) return kept;
  // Nowhere clear: a small circle on the spot.
  return [0, 1, 2, 3, 4, 5].map((k) => new Vector3(cx + Math.sin(k) * 2, y, cz + Math.cos(k) * 2));
}

// ------------------------------------------------------------------ Los Túneles

export function tunelesLife(scene, animals0, places, root) {
  const { bedAt } = places;
  const space = crowd(animals0, { floor: bedAt, ceiling: -0.05 });
  const animals = space.animals;
  const start = new Vector3(places.start.x, 0, places.start.z);
  const actors = [];
  const add = (f) => actors.push(f);

  // Whitetips resting on the sand in the cave, side by side, gills working (a slow ripple along the body).
  const cave = places.cave;
  const out = new Vector3(cave.out[0], 0, cave.out[1]);
  const side = new Vector3(out.z, 0, -out.x);
  const cues = {};
  const resting = [];
  for (let k = 0; k < 5; k++) {
    const a = animals.one('whitetip', { name: `whitetip-${k}`, scale: 0.85 + rand() * 0.3, parent: root });
    const across = [-1.24, -0.78, -0.21, 0.61, 1.09][k] + (rand() - 0.5) * 0.11;
    // Under the overhang, from the mouth to 2.5 m in, where a snorkeller looking down and in can see them.
    const back = cave.mouth - [1.8, 1.45, 0.52, 2.1, 0.88][k] - rand() * 0.22;
    const x = cave.x + side.x * across + out.x * back, z = cave.z + side.z * across + out.z * back;
    a.node.position.set(x, Math.max(cave.floor, bedAt(x, z) ?? cave.floor) + 0.125 * a.scale, z);
    // Heads into the cave, roughly parallel.
    a.node.rotation.y = Math.atan2(-out.x, -out.z) + [-0.23, -0.12, 0.35, -0.46, 0.14][k] + (rand() - 0.5) * 0.1;
    a.node.rotation.z = (rand() - 0.5) * 0.15;
    a.pace = 0.05;
    a.hz = 0.32 + 0.04 * k;
    a.beat = 0.045;
    a.bend = 0.56 * Math.sin(k * 2.4);
    resting.push(a);
    space.hold(a);
  }
  // Two more cruising slowly round the channels near the bottom.
  for (let k = 0; k < 2; k++) {
    const a = animals.one('whitetip', { name: `whitetip-c${k}`, parent: root });
    const path = loop(waterRing(bedAt, start.x + 3, start.z - 4, 9 + k * 5, -1.9, 10, 0.5, 0.8, k * 2));
    let d = rand() * path.total;
    add((dt) => {
      d += dt * 0.45;
      a.bend = follow(a.node, path, d) * 2;
      a.node.position.y = Math.max(a.node.position.y, (bedAt(a.node.position.x, a.node.position.z) ?? -2) + 0.35);
    });
  }

  // Green turtles: three grazing the turf, head down; two swimming, coming up now and then to breathe.
  const grazers = [];
  for (let k = 0; k < 3; k++) {
    const a = animals.one('turtle', { name: `turtle-g${k}`, scale: 0.85 + rand() * 0.2, parent: root });
    let x = start.x, z = start.z;
    for (let tries = 0; tries < 60; tries++) {
      const b = rand() * TAU, r = 3 + k * 3 + tries * 0.3;
      x = start.x + Math.sin(b) * r;
      z = start.z + Math.cos(b) * r;
      const bed = bedAt(x, z);
      if (bed !== null && bed < -1.4) break;
    }
    a.node.position.set(x, (bedAt(x, z) ?? -2) + 0.22, z);
    const base = rand() * TAU;
    a.node.rotation.set(0.35, base, 0);
    a.pace = 0.1;
    a.beat = 0.13;
    a.tint = [[1,1,1],[.76,.8,.74],[1.24,1.12,.93]][k];
    grazers.push(a);
    space.hold(a);
    let t = rand() * 10;
    add((dt) => {
      t += dt;
      a.node.rotation.y = base + 0.15 * Math.sin(t * 0.3);
      a.node.rotation.x = 0.31 + 0.037 * Math.sin(t * 1.7);
    });
  }
  // Keep a full flipper span clear of the lava through the bends, with
  // one swimmer on either side of the main channel.
  const routes = [
    [[23.7,-25.1],[24,-27.3],[22,-30],[19,-30.7],[18,-28.5],[20,-26.4]],
    [[25.4,-22.8],[25.5,-20.8],[23,-18.5],[19,-18.1],[16.5,-20],[18,-21.5],[21,-22.3]],
  ];
  const swimmers = [];
  for (let k = 0; k < routes.length; k++) {
    const a = animals.one('turtle', { name: `turtle-s${k}`, scale: 0.95, parent: root });
    swimmers.push(a.node);
    const path = loop(routes[k].map(([x,z]) => new Vector3(x, -1, z)));
    // The northern turtle glides into view as the snorkel visit begins.
    let d = rand() * path.total;
    let t = rand() * 60;
    if (k===0) { d = -3.45; t = 40; }
    add((dt) => {
      t += dt;
      const drive = .5+.5*Math.sin(t*.79+k*3);
      a.beat = .32+.68*drive;
      d += dt * (.29+.12*drive);
      const turn = follow(a.node, path, d, 0.8);
      // About once a minute, up to the surface for a breath and down again.
      const breath = Math.max(0, Math.sin((t / 70) * TAU)) ** 6;
      a.node.position.y = -1.0 + breath * 0.85;
      a.node.rotation.x -= breath * 0.3 * Math.cos((t / 70) * TAU);
      a.node.rotation.z = -turn * .6 + .065*Math.sin(t*1.38);
      a.pace = 0.6 + breath;
    });
  }

  const eagles = [];
  // A pair of spotted eagle rays flying the channels.
  {
    // A clear circuit inside the central basin, leaving room for the wings
    // and the trailing animal even at the narrow end of the channel.
    const path = loop([[19,-26],[22,-27],[24,-25],[24,-21],[21,-18],[18,-19],[17,-23]]
      .map(([x,z]) => new Vector3(x, -1.08, z)));
    let d = 10;
    cues.rays = (distance = 0) => { d = distance; };
    for (let k=0; k<2; k++) {
      eagles.push(animals.one('eagleray', { name: `eagleray-${k}`, scale: k ? .9 : 1, parent: root }));
    }
    let t = 0;
    add((dt) => {
      d += dt * 0.9;
      t += dt;
      eagles.forEach((a, k) => {
        a.beat = .74+.26*Math.cos(t*.93+2*k);
        a.pace = .89+.16*Math.sin(t*.6+k);
        const turn = follow(a.node, path, d - k * 2.4, 1.2);
        a.node.position.y += k*.31+.14*Math.sin(.8*t+k);
        a.node.rotation.x = -.12*Math.cos(.8*t+k);
        a.node.rotation.z = -turn * 1.2;
      });
    });
  }

  // Golden cownose rays: a school over the sand, wingtip to wingtip.
  {
    const n = 14;
    const school = animals.school('cownose', n, { parent: root, sizes: 0.1 });
    const path = loop([[18,-23],[19,-26],[22,-27],[23,-24],[23,-20],[20,-18],[18,-20]]
      .map(([x,z]) => new Vector3(x, -1.72, z)));
    // Stagger the rows and let individuals move independently within them.
    const offs = Array.from({ length:n }, (_,i) => ({
      across: (i%4-1.5)*.96 + (Math.floor(i/4)%2-.5)*.38,
      along: -Math.floor(i/4)*1.02 - Math.abs(i%4-1.5)*.34,
      phase: rand()*TAU,
    }));
    let time = 0;
    let d = 12;
    cues.golden = (distance = 3.6) => { d = distance; };
    const p = new Vector3();
    const node = { position: new Vector3(), rotation: new Vector3() };
    add((dt) => {
      d += dt * .55;
      time += dt;
      for (let i = 0; i < n; i++) {
        const o = offs[i], phase = time*.57 + o.phase;
        const turn = follow(node,path,d+o.along+.17*Math.sin(phase),.65);
        const h = node.rotation.y;
        const lane = o.across+.12*Math.cos(phase);
        p.set(node.position.x + Math.cos(h)*lane, node.position.y+.21*Math.sin(phase*.8),
              node.position.z - Math.sin(h)*lane);
        school.set(i,p,h-.115*Math.sin(phase),-.15*Math.cos(phase*.8),-turn*.8+.07*Math.sin(phase));
      }
      school.commit();
    });
  }

  // The sea lion: comes to look at you, circles, darts off and comes back.
  const sealion = animals.one('sealion', { name: 'sealion', parent: root });
  {
    const a = sealion;
    const vel = new Vector3();
    const want = new Vector3();
    let t = 0, encounter = false, visiting = true;
    cues.southernPool = () => {
      visiting = false;
      encounter = false;
      a.node.position.set(19.5, -1.0, -16);
      vel.setAll(0);
    };
    cues.sealion = () => {
      visiting = true;
      a.node.position.set(21.1, -0.91, -26.97);
      a.node.rotation.set(-0.13, -0.23, 0);
      vel.set(-0.27, 0.17, 1.15);
      a.bend = 0;
      encounter = true;
      t = 0;
    };
    cues.sealion();
    encounter = false;
    add((dt, eye) => {
      t += dt;
      const near = visiting && eye && eye.y < 1.5 && Vector3.Distance(eye, a.node.position) < 40;
      if (near) {
        const dash = Math.max(0, Math.sin(t * 0.21)) ** 8;
        const r = 2.2 + dash * 2.1;
        const ang = t * 0.9;
        want.set(eye.x + Math.sin(ang) * r, Math.min(-0.5, eye.y - 0.4 + 0.5 * Math.sin(t * 0.7)), eye.z + Math.cos(ang) * r);
      } else {
        want.set(19.5 + Math.sin(t * 0.42) * 2, -1.0, -16 + Math.cos(t * 0.42) * 2);
      }
      // A curious approach, then a broad turn past the snorkeller
      // before joining the usual circling behaviour.
      if (encounter && t < 7) {
        want.set(20.65 - 1.64 * Math.sin(t * 0.98 - 0.43), -0.87 + 0.26 * Math.sin(t), -25.88 + 0.78 * Math.cos(t * 0.98));
      } else encounter = false;
      const b = bedAt(want.x, want.z);
      if (b !== null) want.y = Math.max(want.y, b + 0.4);
      else want.set(21, -1, -23);
      // A spring toward where it wants to be: quick and smooth, as they are.
      tmpA.copyFrom(want).subtractInPlace(a.node.position).scaleInPlace(2.2 * dt);
      vel.addInPlace(tmpA);
      vel.scaleInPlace(Math.exp(-dt * 1.6));
      const sp = vel.length();
      if (sp > 3.5) vel.scaleInPlace(3.5 / sp);
      a.node.position.addInPlace(vel.scale(dt));
      if (sp > 0.05 && dt > 0) {
        const h = Math.atan2(vel.x, vel.z);
        const dh = wrap(h - a.node.rotation.y);
        a.node.rotation.y += dh * Math.min(1, dt * 6);
        a.node.rotation.x = -Math.atan2(vel.y, Math.hypot(vel.x, vel.z)) * 0.8;
        // They roll into turns, and spin belly up for fun.
        const smooth = 1 - Math.exp(-5 * dt);
        const bank = -Math.max(-0.8, Math.min(0.8, dh * 1.5));
        const roll = Math.max(0, Math.sin(t * 0.37)) ** 10 * Math.PI;
        a.node.rotation.z += (bank + roll - a.node.rotation.z) * smooth;
        a.bend += (Math.max(-0.95, Math.min(0.95, dh * 2)) - a.bend) * smooth;
      }
      a.beat = Math.min(1, 0.25 + sp * 0.44) * (0.6 + 0.4 * Math.cos(t * 2.65));
      a.pace = Math.min(1.55, 0.28 + sp * 0.57);
    });
  }

  // Penguins: dashes just under the surface, then a rest floating on it.
  for (let k = 0; k < 2; k++) {
    const a = animals.one('penguin', { name: `penguin-${k}`, parent: root });
    const path = loop([[17.6,-23],[18.75,-25.05],[20.6,-25.38],[22.4,-25.3],[23.4,-23],[22,-21],[19,-20],[16.5,-21.7]]
      .map(([x,z]) => new Vector3(x, -0.35, z + k * 0.36)));
    let d = rand() * path.total;
    let t = rand() * 20;
    cues['penguin' + k] = () => { d = 3.17 - 0.64 * k; t = 1 + k * 2; };
    add((dt) => {
      t += dt;
      // Ease through surfacing and diving. Always sample the path, including
      // on the first frame if this bird starts out resting.
      const u = Math.max(0, Math.min(1, (Math.sin(t / 24 * TAU) + 0.52) / 0.44));
      const swim = u * u * (3 - 2 * u);
      // A few strokes, then coast. Tip the bill along the dive and bank into the bend.
      const drive = 0.5 + 0.5 * Math.cos(t * 2.9);
      // Slow down along the near side of the loop on each pass.
      const fromPass = Math.abs(d % path.total - 3.55);
      const approach = Math.min(1, Math.max(0, (fromPass - 1.05) / 1.6));
      const speed = 0.035 + swim * (0.82 + 0.65 * approach + 0.16 * Math.cos(t * 1.48 + k * 3));
      d += dt * speed;
      const turn = follow(a.node, path, d, 0.42);
      const dive = t * 1.85;
      a.node.position.y = -0.055 - swim * (0.48 + 0.14 * Math.sin(dive));
      a.node.rotation.x = swim * Math.atan2(0.26 * Math.cos(dive), speed);
      a.node.rotation.z = -turn * swim;
      a.beat = 0.06 + swim * (0.17 + 0.77 * drive);
      a.pace = 0.15 + swim * (0.4 + 0.62 * drive);
    });
  }

  // Reef fish: yellowtail surgeonfish grazing along the rock in a school, barberfish and king angelfish near the cave.
  const reef = [[23.8,-24.6],[23.1,-27.8],[20.8,-30],[18.5,-28],[19,-25],[21,-22.5],[23.4,-22.2]];
  fishSchool(animals, add, root, 'surgeonfish', 26,
    loop(reef.map(([x,z]) => new Vector3(x, -1.23, z))), .32, 1.05, swimmers);
  fishCloud(animals, add, root, 'barberfish', 9, new Vector3(cave.x + out.x * (cave.mouth + 1.5), cave.floor + 1.0, cave.z + out.z * (cave.mouth + 1.5)), 1.4);
  fishCloud(animals, add, root, 'angelfish', 3, new Vector3(start.x - 3, -1.3, start.z + 3), 2.2);
  // Panamic sergeant majors: loose groups along the lava walls in the shallows (tuneles.md: 43 records in the reef-fish
  // counts, the commonest after parrotfish and wrasse).
  // They crowd round a rock in a tight group, closer than half a body length (iNat 10338919, Isabela).
  for (const [k, n] of [[0, 30], [1, 18]]) {
    const ring = waterRing(bedAt, start.x + [-4, 5][k], start.z + [4, 3][k], 2.0, -0.9, 6, 0.5, 1, k);
    const c = ring.reduce((a, b) => a.add(b), new Vector3()).scale(1 / ring.length);
    fishCloud(animals, add, root, 'sergeant', n, c, 0.9);
  }

  // A Pacific seahorse holding on to a red mangrove root with its tail, under the surface at the mangrove islet
  // (tuneles.md: "on mangrove roots", about 15 cm, one to a few a tour). It faces along the islet's edge, the root
  // running through the curl of its tail.
  let seahorse = null;
  if (places.perch) {
    const { at, dir } = places.perch;
    const a = animals.one('seahorse', { name: 'seahorse', parent: root });
    a.node.position.set(at.x, at.y + 0.049, at.z);
    a.node.rotation.y = Math.atan2(-dir.z, dir.x);
    seahorse = a;
    space.hold(a);
  }

  return {
    cue(name) {
      if (name !== 'sealion' && name !== 'start') cues.southernPool();
      if (name === 'start') cues.sealion();
      if (name === 'sealion') {
        cues.rays(10);
        cues.golden(12);
      }
      cues[name]?.();
      if (name === 'rays') cues.golden();
      if (name === 'penguins') {
        cues.penguin0();
        cues.penguin1();
      }
    },
    resting,
    grazers,
    swimmers,
    eagles,
    sealion,
    seahorse,
    crowd: space,
    update(dt, eye) {
      space.before();
      for (const f of actors) f(dt, eye);
      space.after(dt, eye);
    },
  };
}

// ------------------------------------------------------------------ Darwin

export function darwinLife(scene, animals0, places, root) {
  const { heightAt, eye } = places;
  const space = crowd(animals0, { floor: heightAt });
  const animals = space.animals;
  const t0 = places.theatre;
  const sea = new Vector3(t0.seaward[0], 0, t0.seaward[1]);
  const along = new Vector3(sea.z, 0, -sea.x);
  const actors = [];
  const add = (f) => actors.push(f);
  const ground = (q, over) => {
    const h = heightAt(q.x, q.z);
    if (h !== null) q.y = Math.max(q.y, h + over);
    return q;
  };

  // The hammerheads: a school in the blue off the ledge, milling on a long loop in two or three layers, each 2 to 8 m
  // from the next; a few turn in close over the ledge to the cleaners.
  const n = 36;
  const school = animals.school('hammerhead', n, { parent: root, sizes: 0.12 });
  const centre = eye.add(sea.scale(16));
  const fish = Array.from({ length: n }, (_, i) => ({
    lane: (rand() - 0.5) * 12,
    layer: [-1, 0, 1][i % 3] * 3.2 + (rand() - 0.5) * 1.5,
    phase: rand() * TAU,
    speed: 0.022 + rand() * 0.004,
    close: i < 3,
  }));
  const p = new Vector3();
  let t = 0;
  add((dt) => {
    t += dt;
    for (let i = 0; i < n; i++) {
      const f = fish[i];
      f.phase += dt * f.speed * (1 + 0.16 * Math.sin(t * 0.28 + i));
      // An ellipse 34 m along the ledge and 14 m out; the near side 6 m off the rock.
      const a = f.phase;
      const R = 17 + f.lane * 0.5, r = 7 + f.lane * 0.25;
      const x = Math.sin(a) * R;
      let z = Math.cos(a) * r;
      // Leave at least four metres between the diver and a cleaning pass.
      const approach = f.close ? 12 - r : 0;
      z -= Math.max(0, -Math.cos(a)) ** 4 * approach;
      p.set(centre.x + along.x * x + sea.x * z, centre.y + f.layer - 1 + Math.sin(a * 2 + i) * 0.8, centre.z + along.z * x + sea.z * z);
      ground(p, 1.5);
      // Turn with the tangent even on the close passes, where the loop bends inland.
      const dx = Math.cos(a) * R;
      const dz = -Math.sin(a) * (r + 4 * approach * Math.max(0, -Math.cos(a)) ** 3);
      const h = Math.atan2(along.x * dx + sea.x * dz, along.z * dx + sea.z * dz);
      // Adults swim rolled to one side much of the time (Royer et al. 2020).
      school.set(i, p, h, -Math.atan2(1.6 * Math.cos(2 * a + i), Math.hypot(dx, dz)), 0.35 * Math.sin(t * 0.05 + i));
    }
    school.commit();
  });

  // Galápagos sharks patrolling along the reef edge at about the divers' depth, crossing the view a few at a time
  // (darwin.md: 19 % of the shark biomass, "patrol along the slope"; frames 2021-2025 show them passing the ledge).
  for (let k = 0; k < 4; k++) {
    const a = animals.one('galapagos', { name: `galapagos-${k}`, scale: 0.85 + rand() * 0.25, parent: root });
    const pts = [];
    const reach = 24 + k * 7, out = 8 + k * 3.5, lift = [-1.2, 0.4, 1.6, -0.2][k];
    for (let j = 0; j < 8; j++) {
      const s = (j / 8) * TAU;
      const q = eye.add(along.scale(Math.sin(s) * reach)).add(sea.scale(out + Math.cos(s) * (3 + k)));
      q.y = eye.y + lift + Math.sin(s * 2 + k) * 0.8;
      pts.push(ground(q, 2));
    }
    const path = loop(pts);
    let d = rand() * path.total;
    add((dt) => {
      d += dt * 0.75;
      const turn = follow(a.node, path, d, 1.5);
      a.bend = turn * 2;
      a.node.rotation.z = -turn * 0.8;
    });
  }

  // Silky sharks out in the blue, higher in the water (darwin.md: "mostly in the blue / under the boat").
  if (animals.has('silky')) {
    for (let k = 0; k < 3; k++) {
      const a = animals.one('silky', { name: `silky-${k}`, scale: 0.9 + rand() * 0.2, parent: root });
      const pts = [];
      for (let j = 0; j < 7; j++) {
        const s = (j / 7) * TAU;
        const q = eye.add(along.scale(Math.sin(s) * (30 + k * 8))).add(sea.scale(20 + k * 5 + Math.cos(s) * 7));
        q.y = eye.y + 4 + k * 2.5 + Math.sin(s * 2) * 1.5;
        pts.push(q);
      }
      const path = loop(pts);
      let d = rand() * path.total;
      add((dt) => {
        d += dt * 0.95;
        const turn = follow(a.node, path, d, 1.5);
        a.bend = turn * 2;
        a.node.rotation.z = -turn * 0.8;
      });
    }
  }

  // The whale shark: a slow pass along the edge of the ledge, 8 m off, then away into the blue and round again
  // (one lap about six minutes).
  const whale = animals.one('whaleshark', { name: 'whaleshark', parent: root });
  const up = (h) => new Vector3(0, h, 0);
  const wpath = loop([
    eye.add(along.scale(-90)).add(sea.scale(12)),
    eye.add(along.scale(-30)).add(sea.scale(9)).add(up(1.5)),
    eye.add(sea.scale(8)).add(up(1.8)),
    eye.add(along.scale(30)).add(sea.scale(9.5)).add(up(2)),
    eye.add(along.scale(90)).add(sea.scale(15)),
    eye.add(along.scale(70)).add(sea.scale(75)).add(up(-6)),
    eye.add(along.scale(-70)).add(sea.scale(75)).add(up(-6)),
  ]);
  let wd = wpath.total * 0.9;
  add((dt) => {
    wd += dt * 0.9;
    const turn = follow(whale.node, wpath, wd, 4);
    whale.bend = turn / 4;
    whale.node.rotation.z = -turn * 0.3;
  });

  // Bigeye trevally: a slow mill out in the blue over the edge of the ledge, a ring 7 m across and 3 m deep, all going
  // round the same way about a body length apart (schools "sometimes over 1,500"; spacing about 1 BL; darwin.md and
  // animals.md B.3).
  {
    const nt = 90;
    const mill = animals.school('trevally', nt, { parent: root, sizes: 0.12 });
    const c = eye.add(sea.scale(13)).add(along.scale(-4)).add(up(3.2));
    const f = Array.from({ length: nt }, () => ({ r: 2.2 + rand() * 3.2, a: rand() * TAU, y: (rand() - 0.5) * 4.2, w: 0.09 + rand() * 0.03, ph: rand() * TAU }));
    const q = new Vector3();
    let tt = 0;
    add((dt) => {
      tt += dt;
      for (let i = 0; i < nt; i++) {
        const o = f[i];
        o.a += dt * o.w;
        const r = o.r + 0.4 * Math.sin(tt * 0.2 + o.ph);
        q.set(c.x + Math.sin(o.a) * r, c.y + o.y + 0.5 * Math.sin(o.a * 2 + o.ph), c.z + Math.cos(o.a) * r);
        const h = Math.atan2(Math.cos(o.a), -Math.sin(o.a));
        const bank = -.21+.11*Math.sin(tt*.53+o.ph);
        mill.set(i,q,h,-Math.atan2(Math.cos(o.a*2+o.ph),r),bank);
      }
      mill.commit();
    });
  }

  // The "wall of fish": Pacific creolefish hanging in the current over the ledge and up off the reef, picking plankton,
  // all facing into the water that comes from the south-east (darwin.md: schools "large enough to block out the sun",
  // 18 % of the fish biomass; the predominant current from the south-east).
  {
    const nc = 320;
    const wall = animals.school('creolefish', nc, { parent: root, sizes: 0.15 });
    const into = Math.atan2(0.707, -0.707);
    const f = Array.from({ length: nc }, () => {
      // Thickest a few metres off and just above the ledge, thinning upward and outward, as in the frames.
      const o = eye.add(along.scale((rand() - 0.5) * 22 * (0.6 + 0.4 * rand()))).add(sea.scale(3.5 + rand() ** 1.4 * 11)).add(up(-1 + rand() ** 1.5 * 9));
      ground(o, 1.2);
      return { o, ph: rand() * TAU, h: into + (rand() - 0.5) * 0.5 };
    });
    const q = new Vector3();
    let tt = 0;
    add((dt) => {
      tt += dt;
      for (let i = 0; i < nc; i++) {
        const o = f[i];
        // Holding station: small darts forward to pick, then drifting back.
        const dart = 0.25 * Math.max(0, Math.sin(tt * 0.4 + o.ph)) ** 6;
        q.set(o.o.x + Math.sin(o.h) * dart + 0.15 * Math.sin(tt * 0.3 + o.ph), o.o.y + 0.12 * Math.sin(tt * 0.5 + o.ph * 2), o.o.z + Math.cos(o.h) * dart);
        wall.set(i, q, o.h + 0.15 * Math.sin(tt * 0.2 + o.ph), 0.05 * Math.sin(tt * 0.6 + o.ph), 0);
      }
      wall.commit();
    });
  }

  // The cleaning station: barberfish and king angelfish round a boulder a few metres in front, where the hammerheads
  // come in to be cleaned, and more over the divers' heads (darwin.md: they "swarm right above the divers' heads").
  fishCloud(animals, add, root, 'barberfish', 14, ground(eye.add(sea.scale(3.2)).add(along.scale(1.5)).add(up(-0.4)), 0.8), 1.8);
  fishCloud(animals, add, root, 'barberfish', 8, eye.add(sea.scale(0.8)).add(up(1.6)), 1.6);
  fishCloud(animals, add, root, 'angelfish', 6, ground(eye.add(sea.scale(4)).add(along.scale(-2)).add(up(-0.6)), 0.9), 2.4);
  // Razor surgeonfish grazing the boulders in a school along the ledge in front.
  {
    const pts = [];
    for (let j = 0; j < 8; j++) {
      const s = (j / 8) * TAU;
      const q = eye.add(along.scale(Math.sin(s) * 11)).add(sea.scale(3.5 + Math.cos(s) * 2.5));
      q.y = -1000;
      pts.push(ground(q, 1.0));
    }
    fishSchool(animals, add, root, 'surgeonfish', 30, loop(pts), 0.35, 1.5);
  }
  // Mexican hogfish picking over the rock, and a moray with its head out of a gap between boulders.
  if (animals.has('hogfish')) {
    fishCloud(animals, add, root, 'hogfish', 3, ground(eye.add(sea.scale(2.6)).add(along.scale(-1)).add(up(-0.8)), 0.5), 2.2);
  }
  if (animals.has('moray')) {
    const a = animals.one('moray', { name: 'moray', parent: root });
    const at = eye.add(sea.scale(2.4)).add(along.scale(2.6));
    at.y = -1000;
    ground(at, 0.12);
    a.node.position.copyFrom(at);
    a.node.rotation.y = Math.atan2(-sea.x, -sea.z) + 0.6;
    a.node.rotation.x = -0.25;
    space.hold(a);
  }
  // Green turtles: one resting on the rubble in front, one swimming along the reef.
  {
    const a = animals.one('turtle', { name: 'turtle-0', parent: root });
    const at = eye.add(sea.scale(4.6)).add(along.scale(-3.4));
    at.y = -1000;
    ground(at, 0.2);
    a.node.position.copyFrom(at);
    a.node.rotation.set(0.12, Math.atan2(along.x, along.z) + 0.4, 0);
    a.pace = 0.1;
    a.beat = 0.12;
    space.hold(a);
  }
  {
    const a = animals.one('turtle', { name: 'turtle-1', parent: root });
    const pts = [];
    for (let j = 0; j < 6; j++) {
      const s = (j / 6) * TAU;
      const q = eye.add(along.scale(Math.sin(s) * 16)).add(sea.scale(4 + Math.cos(s) * 3));
      q.y = -1000;
      pts.push(ground(q, 1.8));
    }
    const path = loop(pts);
    let d = rand() * path.total;
    add((dt) => {
      const drive = .5+.5*Math.sin(t*.79);
      a.beat = .32+.68*drive;
      d += dt * (.29+.12*drive);
      const turn = follow(a.node, path, d, 1);
      a.node.rotation.z = -turn * .6 + .065*Math.sin(t*1.38);
    });
  }
  // Spotted eagle rays, three in a line, flying along the reef edge a little above the ledge.
  {
    const pts = [];
    for (let j = 0; j < 8; j++) {
      const s = (j / 8) * TAU;
      const q = eye.add(along.scale(Math.sin(s) * 26)).add(sea.scale(9 + Math.cos(s) * 6));
      q.y = eye.y + 1.2 + Math.sin(s * 2) * 1.2;
      pts.push(ground(q, 2));
    }
    const path = loop(pts);
    const rays = [0, 1, 2].map((k) => animals.one('eagleray', { name: `eagleray-${k}`, scale: 1 + k * 0.08, parent: root }));
    let d = 0;
    add((dt) => {
      d += dt * 0.9;
      rays.forEach((a, k) => {
        const turn = follow(a.node, path, d - k * 3, 1.5);
        a.node.position.y += k * 0.6;
        a.node.rotation.z = -turn * 1.2;
      });
    });
  }
  // Now and then a sea lion comes down from the surface, darts through the fish over the ledge and goes back up
  // (darwin.md: occasional, also at the safety stop). One round takes about two minutes, a quarter of it in sight.
  {
    const a = animals.one('sealion', { name: 'sealion', parent: root });
    const path = loop([
      eye.add(sea.scale(30)).add(along.scale(-20)).add(up(14)),
      eye.add(sea.scale(14)).add(along.scale(-10)).add(up(5)),
      eye.add(sea.scale(4)).add(along.scale(-3)).add(up(1.6)),
      eye.add(sea.scale(5)).add(along.scale(4)).add(up(0.8)),
      eye.add(sea.scale(9)).add(along.scale(8)).add(up(3)),
      eye.add(sea.scale(24)).add(along.scale(18)).add(up(12)),
      eye.add(sea.scale(60)).add(up(16)),
    ]);
    let d = path.total * 0.85, t = 0;
    add((dt) => {
      t += dt;
      d += dt * 2.2;
      const turn = follow(a.node, path, d, 1.2);
      a.bend = Math.max(-0.9, Math.min(0.9, turn * 3));
      a.node.rotation.z = -turn * 1.5 + Math.max(0, Math.sin(t * 0.37)) ** 10 * Math.PI;
      a.beat = 0.62 + 0.38 * Math.cos(t * 2.2);
      a.pace = 1.2;
    });
  }

  return {
    crowd: space,
    whale,
    school,
    cue(name) {
      if (name === 'ledge') {
        // One shark passes across the viewing gap as the diver settles.
        fish[1].phase = Math.PI - .065;
        fish[1].layer = 1.04;
        return;
      }
      if (name !== 'hammerheads') return;
      // A staggered approach to the cleaning station. The rest of the
      // school keeps milling in the distance.
      for (let i = 0; i < 3; i++) {
        fish[i].phase = Math.PI - [0.31, 0.08, -0.06][i];
        fish[i].layer = [-0.25, 0.65, 1.65][i];
      }
    },
    /** Sends the whale shark past now: it comes into sight and passes in about a minute. */
    whaleNow() {
      // Start roughly seven metres along the ledge from the diver. The
      // first waypoint is 90 m away and outside underwater visibility.
      wd = 84;
      // Send the close cleaning group down the ledge before the broad
      // side of the whale shark passes in front of the diver.
      for (let i=0;i<3;i++) fish[i].phase = Math.PI+.66+i*.23;
    },
    update(dt, at) {
      space.before();
      for (const f of actors) f(dt, at);
      space.after(dt, at);
    },
  };
}

// ------------------------------------------------------------------ shared

/** A school following a path: fish spread across and along it, each wandering a little. */
function fishSchool(animals, add, root, species, n, path, speed, spread, swimmers = []) {
  const school = animals.school(species, n, { parent: root, sizes: 0.15 });
  const offs = Array.from({ length: n }, () => new Vector3((rand() - 0.5) * spread * 2, (rand() - 0.5) * spread * 0.6, (rand() - 0.5) * spread * 3));
  const ph = offs.map(() => rand() * TAU);
  const node = { position: new Vector3(), rotation: new Vector3() };
  const p = new Vector3();
  let d = 0, t = 0;
  add((dt) => {
    d += dt * speed;
    t += dt;
    for (let i = 0; i < n; i++) {
      const o = offs[i];
      const turn = follow(node, path, d + o.z + .18*Math.sin(t*.52+ph[i]), 0.4);
      const h = node.rotation.y + 0.3 * Math.sin(t * 0.7 + ph[i]);
      const wx = o.x + 0.3 * Math.sin(t * 0.5 + ph[i]);
      p.set(node.position.x + Math.cos(node.rotation.y) * wx, node.position.y + o.y + 0.15 * Math.sin(t * 0.9 + ph[i]), node.position.z - Math.sin(node.rotation.y) * wx);
      // Dip under an approaching turtle and rise again behind it. Use the
      // horizontal distance so even a head-on pass stays continuous.
      let pitch = -.12*Math.cos(t*.9+ph[i]);
      for (const { position: q } of swimmers) {
        const dx = q.x-p.x, dz = q.z-p.z;
        const r = Math.hypot(dx,dz);
        if (r>=1.9) continue;
        const u = Math.min(1,(1.9-r)/1.17);
        const drop = Math.max(0,node.position.y-q.y+.87);
        p.y -= drop*u*u*(3-2*u);
        pitch += drop*3*u*(1-u)*(dx*Math.sin(h)+dz*Math.cos(h))/Math.max(.1,r);
      }
      school.set(i, p, h, pitch, -turn*.5+.095*Math.cos(t*.7+ph[i]));
    }
    school.commit();
  });
  return school;
}

/** Fish milling about one place (a cleaning station, a rock), each on its own slow wandering orbit. */
function fishCloud(animals, add, root, species, n, centre, radius) {
  const school = animals.school(species, n, { parent: root, sizes: 0.15 });
  const f = Array.from({ length: n }, () => ({ r: radius * (0.3 + rand() * 0.7), a: rand() * TAU, w: (0.15 + rand() * 0.2) * (rand() < 0.5 ? -1 : 1), y: (rand() - 0.5) * radius * 0.5, ph: rand() * TAU }));
  const p = new Vector3();
  let t = 0;
  add((dt) => {
    t += dt;
    for (let i = 0; i < n; i++) {
      const o = f[i];
      o.a += dt * o.w;
      const r = o.r * (1 + 0.2 * Math.sin(t * 0.3 + o.ph));
      p.set(centre.x + Math.sin(o.a) * r, centre.y + o.y + 0.2 * Math.sin(t * 0.6 + o.ph), centre.z + Math.cos(o.a) * r);
      // Along the circle, whichever way it goes round.
      const h = Math.atan2(Math.cos(o.a), -Math.sin(o.a)) + (o.w < 0 ? Math.PI : 0);
      school.set(i,p,h-.1*Math.sin(t*.3+o.ph),-.14*Math.cos(t*.6+o.ph),.11*Math.sin(t*.6+o.ph));
    }
    school.commit();
  });
  return school;
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

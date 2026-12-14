// The people on the causeway and the lake that morning: real bodies (bodies.js) in the dress the codices and the
// chroniclers give them, walking, standing and paddling. None of them is a portrait.
//
// Who was there (Díaz, ch. 88 and 83; Cortés; Sahagún, Book 12, ch. 15 and 16):
//   - "we did not even number four hundred soldiers", with about fifteen horses, greyhounds (lebreles) and about
//     a thousand Tlaxcalans carrying the baggage and the guns, in red and white, "the badge and livery" of Xicotencatl;
//   - "so crowded with people that there was hardly room for them all", "the towers and cues were full of people as
//     well as the canoes from all parts of the lake";
//   - Moctezuma, come "in a rich litter", walking the last stretch under "a marvellously rich canopy of green
//     coloured feathers", shod with gold-soled sandals, his arms held by great lords (Cuitlahuac and Cacama), "many
//     other Lords who walked before the Great Montezuma, sweeping the ground where he would tread and spreading
//     cloths on it"; about two hundred lords in all, barefoot (Cortés).
// Commoners wore capes of maguey fibre to the knee (Durán); lords cotton capes with woven designs (Sahagún, Book 8).
import { Effect, Mesh, VertexData } from '@babylonjs/core';
import { Builder } from './builder.js';
import { FAR, light, shaderMaterial, solidMaterial } from './shade.js';
import { view } from './bodies.js';
import { along, grid, ROUTE_S, seeded, ungrid } from './geo.js';
import { BRIDGES, TOP, WIDTH } from './causeway.js';
import { SC } from './city.js';
import { crowdCards } from './cards.js';

// --- Canoe hulls: dugouts of one trunk, about 6 m (Durán; the Florentine Codex), as thin instances. ---
Effect.ShadersStore.tenoHullVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
void main() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#else
  mat4 w = world;
#endif
  vColor = color;
  vec4 p = w * vec4(position, 1.0);
  // A slow roll on the water.
  p.y += sin(time * 1.3 + w[3].x * 0.7 + w[3].z * 0.3) * 0.02;
  vPos = p.xyz;
  vNormal = normalize(mat3(w) * normal);
  gl_Position = viewProjection * p;
  #include<tenoDepth>
}`;
Effect.ShadersStore.tenoHullFragmentShader = `
precision highp float;
#include<tenoLight>
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
void main() {
  vec3 c = lit(vColor.rgb, normalize(vNormal), vColor.a);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

class Hulls {
  constructor(scene, name, make, n) {
    const b = new Builder();
    make(b);
    const mat = shaderMaterial(scene, `${name}-mat`, { vertex: 'tenoHull', fragment: 'tenoHull' }, { attributes: ['position', 'normal', 'color'] });
    this.mesh = b.build(scene, name, mat);
    this.mesh.unfreezeWorldMatrix();
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.renderingGroupId = 1;
    this.n = n; this.m = new Float32Array(n * 16); this.count = 0;
    this.mesh.thinInstanceSetBuffer('matrix', this.m, 16, false);
    this.mesh.thinInstanceCount = 0;
  }
  begin() { this.count = 0; }
  add(x, y, z, yaw) {
    if (this.count >= this.n) return;
    const k = this.count++, c = Math.cos(yaw), s = Math.sin(yaw);
    this.m.set([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1], k * 16);
  }
  end() { this.mesh.thinInstanceCount = this.count; this.mesh.thinInstanceBufferUpdated('matrix'); }
}

const L_CANOE = 6.2;
/** A dugout (acalli): one log hollowed out, flat-bottomed and low, its ends rising a little to blunt points. */
function hull(b, cargo) {
  const L = L_CANOE, W = 0.72, wood = '#5a4430', inside = '#3e2e20', rim = '#6b543c';
  const N = 14, M = 6;
  const sec = (k, inner) => {
    const t = (k / N) * 2 - 1, z = (t * L) / 2;
    const w = Math.max(0.09, (W / 2) * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 3))) - (inner ? 0.05 : 0);
    const sheer = 0.3 + 0.08 * t ** 4, keel = inner ? 0.02 + 0.1 * t ** 6 : -0.14 + 0.25 * t ** 6;
    const pts = [];
    for (let j = 0; j <= M; j++) {
      const th = (j / M - 0.5) * Math.PI, x = w * Math.sin(th);
      // Flat across the bottom, turning up quickly at the bilge.
      const y = keel + (sheer - keel) * (1 - Math.cos(th) ** 0.35);
      pts.push([x, y, z]);
    }
    return pts;
  };
  const O = [], I = [];
  for (let k = 0; k <= N; k++) { O.push(sec(k, false)); I.push(sec(k, true)); }
  for (let k = 0; k < N; k++) for (let j = 0; j < M; j++) {
    b.poly([O[k][j], O[k + 1][j], O[k + 1][j + 1], O[k][j + 1]], wood, 0.85);
    b.poly([I[k][j], I[k][j + 1], I[k + 1][j + 1], I[k + 1][j]], inside, 0.55);
  }
  // The gunwales, and the solid ends where the log was left whole.
  for (let k = 0; k < N; k++) for (const j of [0, M]) {
    const q = j === 0 ? [O[k][j], I[k][j], I[k + 1][j], O[k + 1][j]] : [O[k][j], O[k + 1][j], I[k + 1][j], I[k][j]];
    b.poly(q, rim, 0.95);
  }
  b.poly([...O[0]].reverse(), wood, 0.8);
  b.poly([...O[N]], wood, 0.8);
  if (cargo) {
    // Maize in a heap, a bundle, a pot.
    b.box(0, 0.5, 0.05, 0.38, 0.42, 1.3, '#b39250', { ao: [0.7, 1] });
    b.box(0, -0.8, 0.05, 0.42, 0.4, 0.7, '#8f7656', { ao: [0.7, 1] });
    b.cylinder(0.1, 1.7, 0.05, 0.42, 0.15, 0.11, 7, '#8a5236');
  }
}
function hullFar(b) {
  // Seen from afar: a low hull tapering to its ends, dark inside.
  const L = L_CANOE;
  b.poly([[0, 0.3, -L / 2], [0.36, 0.3, -L / 4], [0.36, 0.3, L / 4], [0, 0.3, L / 2], [-0.36, 0.3, L / 4], [-0.36, 0.3, -L / 4]].reverse(), '#33261a', 0.6);
  for (const s of [-1, 1]) {
    b.poly(s > 0 ? [[0, 0.3, -L / 2], [0, -0.1, -L / 2 + 0.4], [0.36 * s, -0.1, -L / 4], [0.36 * s, 0.3, -L / 4]] : [[0.36 * s, 0.3, -L / 4], [0.36 * s, -0.1, -L / 4], [0, -0.1, -L / 2 + 0.4], [0, 0.3, -L / 2]], '#4e3b2a', 0.8);
    b.poly(s > 0 ? [[0.36 * s, 0.3, -L / 4], [0.36 * s, -0.1, -L / 4], [0.36 * s, -0.1, L / 4], [0.36 * s, 0.3, L / 4]] : [[0.36 * s, 0.3, L / 4], [0.36 * s, -0.1, L / 4], [0.36 * s, -0.1, -L / 4], [0.36 * s, 0.3, -L / 4]], '#4e3b2a', 0.8);
    b.poly(s > 0 ? [[0.36 * s, 0.3, L / 4], [0.36 * s, -0.1, L / 4], [0, -0.1, L / 2 - 0.4], [0, 0.3, L / 2]] : [[0, 0.3, L / 2], [0, -0.1, L / 2 - 0.4], [0.36 * s, -0.1, L / 4], [0.36 * s, 0.3, L / 4]], '#4e3b2a', 0.8);
  }
}

// --- Long shadows of the people on the causeway, the sun low in the east. ---
Effect.ShadersStore.tenoShadowVertexShader = `
precision highp float;
attribute vec3 position;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
varying vec2 vQ;
varying vec3 vPos;
varying float vDepth;
void main() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#else
  mat4 w = world;
#endif
  vQ = position.xz;
  vec4 p = w * vec4(position, 1.0);
  vPos = p.xyz;
  gl_Position = viewProjection * p;
  vDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.tenoShadowFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<tenoLight>
varying vec2 vQ;
varying vec3 vPos;
varying float vDepth;
void main() {
  // Depth per pixel, as the causeway's own (they lie on it).
  gl_FragDepthEXT = log2(vDepth) * ${(2 / Math.log2(FAR + 1)).toFixed(8)} * 0.5;
  // x across (-1..1), z along from the feet (0) to the head's shadow (1): a body's outline, narrower at the head.
  float z = vQ.y, x = vQ.x;
  float wdt = mix(1.0, 0.55, smoothstep(0.75, 1.0, z)) * mix(0.75, 1.0, smoothstep(0.0, 0.12, z));
  float a = smoothstep(1.0, 0.55, abs(x) / wdt) * smoothstep(1.0, 0.93, z) * smoothstep(-0.04, 0.03, z);
  float sunUp = smoothstep(0.0, 0.05, sunDir.y);
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * 0.58 * sunUp);
}`;

class Shadows {
  constructor(scene, n) {
    const b = new Builder();
    const m = new Mesh('people-shadows', scene), vd = new VertexData();
    vd.positions = [-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1]; vd.indices = [0, 2, 1, 0, 3, 2];
    vd.applyToMesh(m);
    const mat = shaderMaterial(scene, 'people-shadow', { vertex: 'tenoShadow', fragment: 'tenoShadow' }, { attributes: ['position'], needAlphaBlending: true });
    mat.disableDepthWrite = true; mat.backFaceCulling = false;
    m.material = mat; m.isPickable = false; m.renderingGroupId = 1; m.alwaysSelectAsActiveMesh = true;
    this.mesh = m; this.n = n; this.m = new Float32Array(n * 16); this.count = 0;
    m.thinInstanceSetBuffer('matrix', this.m, 16, false);
    m.thinInstanceCount = 0;
    void b;
  }
  begin() {
    this.count = 0;
    const d = light.sunDir, h = Math.max(d.y, 0.035);
    // Shadow direction on the ground (away from the sun) and length per metre of height.
    const L = Math.hypot(d.x, d.z) || 1;
    this.dx = -d.x / L; this.dz = -d.z / L; this.per = Math.min(Math.hypot(d.x, d.z) / h, 14);
  }
  /** A person of height h standing at (x, y, z), the shadow cut off `room` m away (the causeway's edge). */
  add(x, y, z, h, w = 0.24, room = 99) {
    if (this.count >= this.n || light.sunDir.y < 0) return;
    const len = Math.min(h * this.per, room), k = this.count++;
    const fx = this.dx * len, fz = this.dz * len, rx = this.dz * w, rz = -this.dx * w;
    // Columns: local x to (rx, rz), local z to (fx, fz); slightly above the ground.
    this.m.set([rx, 0, rz, 0, 0, 1, 0, 0, fx, 0, fz, 0, x, y + 0.015, z, 1], k * 16);
    this.full = len >= room;
  }
  /** How far the shadow of someone `o` m right of the causeway's middle (heading dx, dz) runs before the edge. */
  room(o, dx, dz) {
    const k = this.dx * dz - this.dz * dx;
    if (Math.abs(k) < 1e-3) return 99;
    return Math.max(0.05, (k > 0 ? WIDTH / 2 - o : WIDTH / 2 + o) / Math.abs(k));
  }
  end() { this.mesh.thinInstanceCount = this.count; this.mesh.thinInstanceBufferUpdated('matrix'); }
}

const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const MAGUEY = ['#e6dcc4', '#dcd0b2', '#ece4d0', '#d4c6a4', '#cbbc98'].map(lin);
const HUIPIL = ['#f0ebe0', '#ece4d4', '#e0b0a8', '#d8c48a', '#b8cec4', '#f2eee4'].map(lin);
const LORDLY = ['#9a4434', '#3f6e68', '#b08a44', '#f0ebe0', '#a8663a', '#4a6488', '#7a3e50', '#ddd0aa'].map(lin);
const DOUBLET = ['#6a5038', '#7a3e2c', '#3e3a34', '#8a7650', '#56603e', '#9a3428', '#4e4436'].map(lin);
const QUILT = ['#f0ece2', '#e8e2d4', '#ddd6c4'].map(lin);
const TURQ = lin('#3c8c8a');
const WHITE = [1, 1, 1];
/** Skin tones about the texture's own (Indigenous Mexican; Castilian). */
const tone = (r, spread = 0.13) => 1 + (r() - 0.5) * 2 * spread;

export function buildPeople(scene, bodies) {
  const has = (k) => bodies?.kinds.includes(k);
  const C = (name, kind, n) => (has(kind) ? bodies.crowd(name, kind, n) : null);
  const crowds = {
    man: C('men', 'man', 900), woman: C('women', 'woman', 600), lord: C('lords', 'lord', 300),
    tlax: C('tlaxcalans', 'tlax', 380), sword: C('swordsmen', 'sword', 300), pike: C('pikemen', 'pike', 90), bow: C('crossbowmen', 'bow', 60),
    paddler: C('paddlers', 'paddler', 1500),
    horse: C('horses', 'horse', 20), rider: has('horse') ? C('riders', 'sword', 20) : null,
  };
  const all = Object.values(crowds).filter(Boolean);
  const hulls = { near: new Hulls(scene, 'canoes', (b) => hull(b, false), 900), cargo: new Hulls(scene, 'canoes-cargo', (b) => hull(b, true), 400), far: new Hulls(scene, 'canoes-far', hullFar, 2600) };
  const shadows = new Shadows(scene, 1200);
  const solid = solidMaterial(scene, 'people-props');
  const walkSpeed = (k) => bodies?.manifest.bodies[bodies.manifest.types[k].body].clips.walk?.speed ?? 1.1;

  // The lake's canoes: thousands crossing between the towns and the city, at 0.7 to 1.6 m/s; and crowding in beside
  // the causeways to watch (Díaz: "the canoes from all parts of the lake").
  const rnd = seeded(1521);
  const boats = [];
  for (let k = 0; k < 2600; k++) {
    const r = 600 + Math.pow(rnd(), 1.6) * 9000, a = rnd() * Math.PI * 2;
    const cx = -400 + Math.cos(a) * r * 1.1, cz = -3500 + Math.sin(a) * r;
    const h = rnd() * Math.PI * 2, v = 0.7 + rnd() * 0.9;
    boats.push({ x: cx, z: cz, h, v, cargo: rnd() < 0.5, phase: rnd(), tint: MAGUEY[(rnd() * 5) | 0], tone: tone(rnd), turn: (rnd() - 0.5) * 0.004 });
  }

  let lastCrowdS = -1e9, lastEye = null;
  const watchers = [];
  /** People along the causeway's edges and canoes beside it, round distance s; redrawn as you go. */
  function layCrowd(s, levelAt) {
    lastCrowdS = s;
    watchers.length = 0;
    for (let d = -120; d < 220; d += 0.9) {
      const ss = Math.round((s + d) / 0.9) * 0.9;
      if (ss < 300 || ss > ROUTE_S[5] - 30) continue;
      if (BRIDGES.some((b) => Math.abs(ss - b.s) < b.gap / 2 + 1.5)) continue;
      const rr = seeded(Math.floor(ss * 13.7));
      const p = along(ss);
      // Thin near Iztapalapa, thicker towards the city.
      const dens = 0.22 + 0.55 * Math.min(1, ss / ROUTE_S[4]);
      for (const side of [-1, 1]) for (let row = 0; row < 2; row++) {
        if (rr() > dens * (row ? 0.5 : 1)) continue;
        // The second row stands in the gaps of the first, half a step along, so no two people share a spot.
        const o = side * (WIDTH / 2 - 0.45 - row * 0.85 - rr() * 0.12), pr = row ? along(ss + 0.45) : p;
        const x = pr.x + pr.dz * o + (rr() - 0.5) * 0.12, z = pr.z - pr.dx * o + (rr() - 0.5) * 0.12;
        // Turned to the column: across the causeway where it is passing them, back down it where it is still coming.
        const tp = along(Math.max(s - 190, Math.min(s + 48, ss)));
        const yaw = Math.atan2(tp.x - x, tp.z - z) + (rr() - 0.5) * 0.7;
        const q = rr();
        const kind = q < 0.5 ? 'man' : q < 0.85 ? 'woman' : 'lord';
        const tint = kind === 'man' ? MAGUEY[(rr() * 5) | 0] : kind === 'woman' ? HUIPIL[(rr() * 6) | 0] : LORDLY[(rr() * 8) | 0];
        watchers.push({ kind, x, y: TOP, z, yaw, tint, phase: rr(), tone: tone(rr), o, side, dx: p.dx, dz: p.dz });
      }
      // Canoes come in close on both sides, people standing in them to look.
      if (rr() < 0.1) for (const side of [-1, 1]) {
        if (rr() < 0.4) continue;
        const o = side * (WIDTH / 2 + 4 + rr() * 30);
        // Not inside the fort at Xoloc.
        if (Math.abs(ss - ROUTE_S[3] - 20) < 34 && Math.abs(o) < 18) continue;
        const x = p.x + p.dz * o, z = p.z - p.dx * o;
        const yaw = Math.atan2(p.dx, p.dz) + (rr() - 0.5) * 0.8 + (rr() < 0.5 ? Math.PI : 0);
        const y = levelAt(x, z) + 0.15;
        watchers.push({ canoe: true, x, y: y - 0.2, z, yaw });
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        for (const [at, kind] of [[-2.2, 'paddler'], [0.4, rr() < 0.5 ? 'woman' : 'man'], [1.6, 'man']]) {
          const tp = along(Math.max(s - 190, Math.min(s + 48, ss)));
          const look = kind === 'paddler' ? yaw : Math.atan2(tp.x - x, tp.z - z) + (rr() - 0.5) * 0.8;
          watchers.push({ kind: kind === 'paddler' ? 'man' : kind, x: x + fx * at, y, z: z + fz * at, yaw: look, tint: kind === 'woman' ? HUIPIL[(rr() * 6) | 0] : MAGUEY[(rr() * 5) | 0], phase: rr(), tone: tone(rr), water: true });
        }
      }
    }
  }

  function drawCrowd(eye) {
    for (const k of ['man', 'woman', 'lord']) crowds[k]?.begin();
    hulls.near.begin();
    for (const w of watchers) {
      if (w.canoe) { if (Math.hypot(w.x - eye.x, w.z - eye.z) < 90) hulls.near.add(w.x, w.y, w.z, w.yaw); continue; }
      crowds[w.kind]?.add(w.x, w.y, w.z, w.yaw, w.tint, { clip: 'idle', phase: w.phase, tone: w.tone, pace: 0.8 + w.phase * 0.4 });
      if (!w.water && Math.abs(w.x - eye.x) + Math.abs(w.z - eye.z) < 120) shadows.add(w.x, w.y, w.z, 1.6, 0.22, shadows.room(w.o, w.dx, w.dz));
    }
  }

  /** The column you walk in: ahead, scouts and horsemen; behind, the foot soldiers and then the Tlaxcalans. */
  function layColumn(s, speed) {
    const KINDS = ['sword', 'pike', 'bow', 'tlax', 'horse', 'rider'];
    for (const k of KINDS) crowds[k]?.begin();
    const moving = speed > 0.2;
    const put = (c, ds, o, tint, ph, tn = 1) => {
      // The horsemen ahead of you halt behind Cortés when he gets down to meet Moctezuma, closing up as they stop.
      const ss = ds > 0 ? Math.min(s + ds, ROUTE_S[5] - 9 - (52.6 - ds) * 0.6) : s + ds;
      if (ss < 0 || ss > ROUTE_S[5] - 3 || !crowds[c]) return;
      // (and draw aside towards the edges of the street when they do)
      if (ds > 0 && ss < s + ds - 0.5) o = Math.sign(o) * 3.4 + (o - Math.sign(o) * 1.6) * 0.5;
      const p = along(ss);
      const yaw = Math.atan2(p.dx, p.dz);
      const x = p.x + p.dz * o, z = p.z - p.dx * o;
      const opts = moving ? { clip: 'walk', pace: Math.min(1.8, speed / walkSpeed(c)), phase: ph, tone: tn } : { clip: 'idle', phase: ph, tone: tn };
      crowds[c].add(x, TOP, z, yaw, tint, opts);
      if (c === 'horse' && crowds.rider) crowds.rider.add(x, TOP + 0.62, z, yaw, DOUBLET[(ph * 7) | 0], { clip: 'ride', phase: ph, tone: tn });
      shadows.add(x, TOP, z, c === 'horse' ? 2.0 : 1.66, c === 'horse' ? 0.4 : 0.24, shadows.room(o, p.dx, p.dz));
    };
    const r = seeded(42);
    const horse = (ds, o) => put('horse', ds, o, [0.85 + r() * 0.3, 0.8 + r() * 0.3, 0.8 + r() * 0.3], r(), 1);
    // You walk near the head of the column. Ahead: four horsemen scouting (Sahagún, Book 12, ch. 15), then Cortés
    // and his captains, mounted.
    horse(52, -1.7); horse(52.6, 1.6); horse(46, -1.6); horse(46.4, 1.7);
    for (let k = 0; k < 4; k++) { horse(24 - k * 4, -1.5); horse(24.3 - k * 4, 1.5); }
    // Behind you the rest of the horse, then the foot in files of five, about four hundred in all.
    for (let k = 0; k < 2; k++) { horse(-5 - k * 4, -1.5); horse(-5.3 - k * 4, 1.5); }
    for (let k = 0; k < 64; k++) {
      const ds = -15 - k * 1.6;
      for (let f = -2; f <= 2; f++) {
        if (r() < 0.06) continue;
        const q = r(), kind = q < 0.68 ? 'sword' : q < 0.88 ? 'pike' : 'bow';
        put(kind, ds + (r() - 0.5) * 0.4, f * 1.55 + (r() - 0.5) * 0.3, DOUBLET[(r() * DOUBLET.length) | 0], r(), tone(r, 0.1));
      }
    }
    // The Tlaxcalans after them, carrying the baggage and hauling the guns, in red and white.
    for (let k = 0; k < 60; k++) for (let f = -3; f <= 3; f++) {
      if (r() < 0.16) continue;
      put('tlax', -122 - k * 1.25 + (r() - 0.5) * 0.5, f * 1.2 + (r() - 0.5) * 0.3, QUILT[(r() * 3) | 0], r(), tone(r));
    }
    for (const k of KINDS) crowds[k]?.end();
  }

  function layBoats(dt, eye, levelAt) {
    hulls.far.begin(); hulls.cargo.begin();
    // The watchers' canoes beyond 90 m, in the simple hull (the near ones are laid with the watchers).
    for (const w of watchers) if (w.canoe && Math.hypot(w.x - eye.x, w.z - eye.z) >= 90) hulls.far.add(w.x, w.y, w.z, w.yaw);
    for (const b of boats) {
      b.h += b.turn * dt * 60;
      b.x += Math.sin(b.h) * b.v * dt; b.z += Math.cos(b.h) * b.v * dt;
      const lv = levelAt(b.x, b.z);
      if (Math.hypot(b.x + 400, b.z + 3500) > 10500) { b.h += Math.PI; b.x += Math.sin(b.h) * 2; b.z += Math.cos(b.h) * 2; }
      const d = Math.hypot(b.x - eye.x, b.z - eye.z);
      if (d > 2500) continue;
      if (d < 90) (b.cargo ? hulls.cargo : hulls.near).add(b.x, lv - 0.05, b.z, b.h);
      else hulls.far.add(b.x, lv - 0.05, b.z, b.h);
      // The paddler standing at the stern, with a long paddle (the codices show both paddling and poling).
      if (d < 800) {
        const fx = Math.sin(b.h), fz = Math.cos(b.h);
        crowds.paddler?.add(b.x - fx * (L_CANOE / 2 - 0.9), lv + 0.15, b.z - fz * (L_CANOE / 2 - 0.9), b.h, b.tint, { clip: 'paddle', phase: b.phase, tone: b.tone, pace: 0.8 + b.v * 0.25 });
      }
    }
    hulls.far.end(); hulls.cargo.end();
  }

  return {
    crowds, boats, solid, hulls, shadows,
    /** Each frame: `s` where you are along the causeway (null off it), `speed` how fast you're walking (m/s). */
    update(dt, eye, s, speed, land) {
      shadows.begin();
      crowds.paddler?.begin();
      // Off the causeway (the city, Tlatelolco's top on another day): the column and its watchers are not drawn.
      if (s === null && !this._hidden) { this.hideColumn(); this.hideCrowd(); this._hidden = true; this._drawnFor = undefined; }
      if (s !== null) this._hidden = false;
      if (s !== null && Math.abs(s - lastCrowdS) > 12) layCrowd(s, land.levelAt);
      if (s !== null) layColumn(s, speed);
      // The crowd's levels of detail follow the eye; redraw when it has moved.
      if (s !== null && (!lastEye || view.dirty || Math.hypot(eye.x - lastEye.x, eye.y - lastEye.y, eye.z - lastEye.z) > 1.5 || lastCrowdS !== this._drawnFor)) {
        lastEye = eye.clone(); this._drawnFor = lastCrowdS;
        drawCrowd(eye);
        for (const k of ['man', 'woman', 'lord']) crowds[k]?.end();
        hulls.near.end();
        this._shadowCache = shadows.count;
      } else if (s !== null) {
        // Shadows are laid every frame (the column's move); the watchers' again with them.
        for (const w of watchers) if (!w.canoe && !w.water && Math.abs(w.x - eye.x) + Math.abs(w.z - eye.z) < 120) shadows.add(w.x, w.y, w.z, 1.6, 0.22, shadows.room(w.o, w.dx, w.dz));
      }
      layBoats(dt, eye, land.levelAt);
      crowds.paddler?.end();
      shadows.end();
    },
    hideColumn() { for (const k of ['sword', 'pike', 'bow', 'tlax', 'horse', 'rider']) { crowds[k]?.begin(); crowds[k]?.end(); } },
    hideCrowd() { for (const k of ['man', 'woman', 'lord']) { crowds[k]?.begin(); crowds[k]?.end(); } hulls.near.begin(); hulls.near.end(); watchers.length = 0; lastCrowdS = -1e9; lastEye = null; },
    all,
  };
}

/** People who stand in one place: laid again as the eye moves, so each is drawn at the right level of detail. */
class Standing {
  /** People in place; those with `move` {dx, dz, len, speed} walk to and fro along a lane `len` m long. */
  constructor(list) { this.list = list; this.at = null; this.on = true; this.moving = list.some((p) => p.move); }
  update(eye, t = 0) {
    if (!this.moving && !view.dirty && this.at && Math.hypot(eye.x - this.at.x, eye.y - this.at.y, eye.z - this.at.z) < 2) return;
    this.at = eye.clone();
    const used = new Set(this.list.map((p) => p.crowd));
    for (const c of used) c.begin();
    for (const p of this.list) {
      const m = p.move;
      if (!m) { p.crowd.add(p.x, p.y, p.z, p.yaw, p.tint, p.opts); continue; }
      // Up the lane and back: turn round at each end.
      const L = m.len, q = (t * m.speed + p.opts.phase * 2 * L) % (2 * L), back = q > L, d = (back ? 2 * L - q : q) - L / 2;
      const sx = back ? -m.dx : m.dx, sz = back ? -m.dz : m.dz;
      p.crowd.add(p.x + m.dx * d, p.y, p.z + m.dz * d, Math.atan2(sx, sz), p.tint, p.opts);
    }
    for (const c of used) c.end();
  }
  setEnabled(on) {
    if (on === this.on) return;
    this.on = on; this.at = null;
    if (!on) for (const c of new Set(this.list.map((p) => p.crowd))) { c.begin(); c.end(); }
  }
}

/**
 * The meeting at Huitzillan, standing still at the moment of it: Moctezuma, down from his litter, in the middle of the
 * street under the canopy, Cacama and Cuitlahuac holding his arms; lords sweeping the ground and laying cloths; the
 * rest "in two processions, very close to the walls of the street" (Cortés); Cortés facing him with Malintzin.
 * `at` is the distance along the route where they meet.
 */
export function buildMeeting(scene, people, bodies, at, front = []) {
  const one = (name, kind, n = 1) => bodies.crowd(name, kind, n);
  const moct = one('moctezuma', 'moctezuma'), cortes = one('cortes', 'cortes'), malin = one('malintzin', 'woman'), lords = one('meeting-lords', 'lord', 240);
  const p0 = along(at);
  const fx = p0.dx, fz = p0.dz, rx = fz, rz = -fx; // forward along the route (towards the city), and right
  const yawIn = Math.atan2(fx, fz), yawOut = Math.atan2(-fx, -fz);
  const P = (ds, o) => [p0.x + fx * ds + rx * o, p0.z + fz * ds + rz * o];
  const b = new Builder();
  const r = seeded(1108);
  const list = [];
  const put = (crowd, ds, o, yaw, tint, opts = {}) => { const [x, z] = P(ds, o); list.push({ crowd, x, y: TOP, z, yaw, tint, opts: { clip: 'idle', phase: r(), tone: tone(r), ...opts } }); };
  put(moct, 3.2, 0, yawOut, TURQ, { tone: 1 });
  put(cortes, -0.6, -0.2, yawIn, lin('#2a2622'), { tone: 1 });
  put(malin, -0.9, -1.4, yawIn + 0.5, lin('#f2eee4'), { tone: 1.05 });
  // Cacama and Cuitlahuac at his sides; the four who carry the canopy.
  for (const o of [-0.62, 0.62]) put(lords, 3.25, o, yawOut, LORDLY[o < 0 ? 0 : 1]);
  for (const [ds, o] of [[2.1, -1.25], [2.1, 1.25], [4.4, -1.25], [4.4, 1.25]]) put(lords, ds, o, yawOut, LORDLY[3]);
  // The two lines along the street's edges, reaching back towards the city.
  // Not drilled ranks: close to the walls but in clusters and gaps, two deep here and there, turned towards the
  // meeting (with eyes lowered: none might look him in the face, Díaz).
  const [mx, mz] = P(2, 0);
  for (let ds = 6; ds < 92; ds += 0.85 + r() * 0.5) for (const side of [-1, 1]) {
    if (r() < 0.16) continue;
    for (let row = 0; row < (r() < 0.3 ? 2 : 1); row++) {
      const d = ds + (r() - 0.5) * 0.6 + row * 0.4, o = side * (WIDTH / 2 - 0.75 - row * 0.75 - r() * 0.45);
      const [x, z] = P(d, o), toward = Math.atan2(mx - x, mz - z);
      put(lords, d, o, toward + (r() - 0.5) * 0.9 * Math.min(1, ds / 20), LORDLY[(r() * 8) | 0], { pace: 0.6 + r() * 0.8 });
    }
  }
  // The city watching: on the roofs and at the doors of the houses along the street, and in canoes on the canal
  // ("the roofs and the canoes on the lake were full of people": the Florentine Codex, Book 12; Cortés).
  const folk = { man: one('meeting-men', 'man', 260), woman: one('meeting-women', 'woman', 200) };
  const watcher = (x, y, z, look, spread = 0.7) => {
    const man = r() < 0.55;
    list.push({ crowd: man ? folk.man : folk.woman, x, y, z, yaw: look + (r() - 0.5) * spread, tint: (man ? MAGUEY : HUIPIL)[(r() * 5) | 0], opts: { clip: 'idle', phase: r(), tone: tone(r), pace: 0.6 + r() * 0.8 } });
  };
  const [mx0, mz0] = P(2, 0);
  for (const f of front) {
    if (f.s < at - 170 || f.s > at + 70) continue;
    const fx2 = Math.sin(f.yaw), fz2 = Math.cos(f.yaw), rx2 = fz2, rz2 = -fx2;
    const L = (lx, lz) => [f.x + rx2 * lx + fx2 * lz, f.z + rz2 * lx + fz2 * lz];
    // On the roof, behind the parapet over the street.
    for (let k = (3 + r() * 7) | 0; k > 0; k--) {
      const [x, z] = L((r() - 0.5) * f.w * 0.8, f.d / 2 - 1.3 - r() * 1.5);
      watcher(x, f.roof, z, Math.atan2(mx0 - x, mz0 - z));
    }
    // At the door and along the wall.
    for (let k = (r() * 4) | 0; k > 0; k--) {
      const [x, z] = L((r() - 0.5) * f.w * 0.8, f.d / 2 + 0.5 + r() * 0.8);
      watcher(x, f.y, z, Math.atan2(mx0 - x, mz0 - z));
    }
  }
  // Canoes drawn up on the canal near the meeting, people standing in them to see.
  const boats = new Builder();
  for (let ds = -150; ds < 60; ds += 7 + r() * 10) {
    if (Math.abs(ds) < 8) continue;
    const s = at + ds, p = along(s), o = SC.o0 + 2.6 + r() * (SC.o1 - SC.o0 - 5.2), yaw = Math.atan2(p.dx, p.dz) + (r() - 0.5) * 0.25;
    if (s < SC.s0 + 10 || s > SC.s1 - 10) continue;
    const x = p.x + p.dz * o, z = p.z - p.dx * o;
    boats.push(x, -0.12, z, yaw); hull(boats, false); boats.pop();
    const fx2 = Math.sin(yaw), fz2 = Math.cos(yaw);
    for (const a of [-1.6, 0.2, 1.7]) if (r() < 0.85) watcher(x + fx2 * a, 0.18, z + fz2 * a, Math.atan2(mx0 - x, mz0 - z), 1.0);
  }
  const standing = new Standing(list);
  // The canopy: green feathers worked with gold and silver, with pearls and chalchihuites hanging from it (Díaz),
  // on four gilded poles held by four lords.
  b.push(...P(3.3, 0).flatMap((v, k) => (k === 0 ? [v, TOP] : [v])), yawIn);
  for (const [x, z] of [[-1.25, -1.15], [1.25, -1.15], [-1.25, 1.15], [1.25, 1.15]]) {
    b.cylinder(x, z, 0.75, 2.62, 0.03, 0.028, 6, '#c9a043', { ao: [0.8, 1] });
    b.cylinder(x, z, 2.62, 2.72, 0.06, 0.04, 6, '#d8b04c');
  }
  const FEATHER = ['#1f6b45', '#23784c', '#1a5e3e', '#2b8656', '#17543a', '#2f7a4a'];
  b.box(0, 0, 2.6, 2.66, 2.66, 2.46, '#1c4a32', { ao: [0.7, 0.9] });
  // Rows of long quetzal feathers laid overlapping from the middle outwards, drooping over the edges.
  for (let i = 0; i < 12; i++) for (let j = 0; j < 11; j++) {
    const x = -1.35 + i * 0.245, z = -1.25 + j * 0.25, edge = Math.max(Math.abs(x) / 1.35, Math.abs(z) / 1.25);
    const y = 2.66 + 0.06 * (1 - edge) - 0.05 * Math.max(0, edge - 0.85) * 6;
    b.push(x, y, z, (r() - 0.5) * 0.5 + (x > 0 ? 0.15 : -0.15));
    b.tier(0, 0, 0, 0.03, 0.16, 0.34, 0.11, 0.3, FEATHER[(r() * FEATHER.length) | 0], { ao: [0.8, 1], top: FEATHER[(r() * FEATHER.length) | 0] });
    b.pop();
  }
  // The gold border, and what hangs from it all round.
  b.box(0, 0, 2.58, 2.62, 2.72, 2.52, '#c8a142', { noTop: true, ao: [0.85, 1] });
  // A fringe of feathers hanging over the edge all round.
  for (let side = 0; side < 4; side++) for (let k = 0; k < 22; k++) {
    const t = -1.33 + k * 0.127, along = side < 2;
    const x = along ? t : (side === 2 ? -1.38 : 1.38), z = along ? (side === 0 ? -1.28 : 1.28) : t * 0.93;
    b.push(x, 2.36 + r() * 0.05, z, along ? 0 : Math.PI / 2);
    b.tier(0, 0, 0, 0.26, 0.09, 0.012, 0.05, 0.012, FEATHER[(r() * FEATHER.length) | 0], { ao: [0.75, 1] });
    b.pop();
  }
  const HANG = ['#d9b54e', '#cfcfcf', '#f1ede4', '#3f8f6a'];
  for (let side = 0; side < 4; side++) for (let k = 0; k < 11; k++) {
    const t = -1.3 + k * 0.26, x = side < 2 ? t : (side === 2 ? -1.37 : 1.37), z = side < 2 ? (side === 0 ? -1.27 : 1.27) : t * 0.94;
    let y = 2.36;
    const n = 3 + (k % 3);
    for (let m = 0; m < n; m++) {
      const c = HANG[(k + m + side) % HANG.length], s2 = m === n - 1 ? 0.03 : 0.018;
      b.box(x, z, y - 0.035, y, 0.004, 0.004, '#b89a4a');
      b.cylinder(x, z, y - 0.035 - s2 * 1.3, y - 0.035, s2 * 0.6, s2 * 0.6, 6, c, { ao: [0.9, 1] });
      y -= 0.035 + s2 * 1.3;
    }
  }
  b.pop();
  // The litter, set down behind him.
  b.push(...P(11, 0).flatMap((v, k) => (k === 0 ? [v, TOP] : [v])), yawIn);
  // Carrying poles, a low seat with a high back, all faced with feathers and trimmed with gold.
  for (const x of [-0.65, 0.65]) b.box(x, 0, 0.5, 0.58, 0.08, 4.2, '#6a4a2a', { ao: [0.7, 1] });
  for (const [x, z] of [[-0.5, -0.65], [0.5, -0.65], [-0.5, 0.65], [0.5, 0.65]]) b.box(x, z, 0, 0.5, 0.07, 0.07, '#5a3f25');
  b.box(0, 0, 0.58, 0.72, 1.12, 1.5, '#c8a142', { ao: [0.7, 1], top: '#d9c79a' });
  b.box(0, 0.05, 0.72, 0.78, 0.95, 1.2, '#e8e1d0', { ao: [0.8, 1] });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
    b.push(-0.5 + i * 0.2, 0.8 + j * 0.15, -0.63, 0);
    b.box(0, 0, 0, 0.2, 0.18, 0.04, FEATHER[(i * 7 + j * 3) % FEATHER.length], { ao: [0.75, 1] });
    b.pop();
  }
  b.box(0, -0.66, 1.85, 1.9, 1.16, 0.08, '#c8a142', { ao: [0.9, 1] });
  b.pop();
  // Cloths spread on the ground before him.
  for (let k = 0; k < 4; k++) {
    b.push(...P(0.4 + k * 0.7, 0).flatMap((v, j) => (j === 0 ? [v, TOP + 0.01] : [v])), yawIn + (r() - 0.5) * 0.3);
    b.box(0, 0, 0, 0.012, 1.1, 0.9, ['#e8e1d0', '#c7543a', '#d8b860', '#e8e1d0'][k], { ao: [1, 1] });
    b.pop();
  }
  // Flowers: Moctezuma gave Cortés flowers, hung necklaces and garlands of flowers on him and set a wreath on his
  // head, and gave flowers and garlands to the others (Florentine Codex, Book 12, ch. 16). Here they are still in the
  // lords' baskets beside him, garlands coiled on top, and some have fallen on the cloths and the street. Which
  // flowers is not said: the colours are those of marigold, plumeria and magnolia, all grown in the valley.
  const FLOWER = ['#e39a1c', '#f0b52a', '#f3efe2', '#efd9d0', '#d9a3a8', '#f2e6b8', '#c8452e'];
  const flower = (bb, x, y, z, s = 1) => { const c = FLOWER[(r() * FLOWER.length) | 0]; bb.cylinder(x, z, y, y + 0.025 * s, 0.035 * s, 0.045 * s, 5, c, { ao: [0.85, 1], top: c }); };
  for (const [ds, o] of [[4.9, -1.9], [5.6, 2.0], [1.4, -2.3], [1.2, 2.4]]) {
    b.push(...P(ds, o).flatMap((v, k) => (k === 0 ? [v, TOP] : [v])), r() * 6);
    b.cylinder(0, 0, 0, 0.2, 0.3, 0.26, 10, '#a8865a', { ao: [0.6, 1], top: '#6a5638' });
    for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.27; flower(b, Math.cos(a) * d, 0.2 + (0.27 - d) * 0.4 + r() * 0.03, Math.sin(a) * d, 1.2); }
    // A garland coiled on top: flowers threaded close on a cord.
    for (let k = 0; k < 40; k++) { const a = k * 0.32, d = 0.06 + k * 0.004; flower(b, Math.cos(a) * d, 0.33 + k * 0.001, Math.sin(a) * d, 0.9); }
    b.pop();
  }
  // What lies on the street: fallen flowers near the meeting; a few maize husks (from food wrapped in them, carried
  // by the crowd) and flowers dropped all along. Sparse: the street had been swept. In 20 m pieces, drawn only near, so nothing small shimmers far off.
  const strewn = new Map(), STRAW = ['#d8c79c', '#cdb98a', '#e2d4ae', '#bfa878'];
  const piece = (ds) => { const k = Math.floor(ds / 20); if (!strewn.has(k)) strewn.set(k, new Builder()); return strewn.get(k); };
  for (let k = 0; k < 160; k++) {
    const ds = -1 + r() * 9, o = (r() - 0.5) * 4.5, [x, z] = P(ds, o);
    flower(piece(ds), x, TOP + 0.002, z);
  }
  for (let k = 0; k < 300; k++) {
    const ds = -150 + r() * 210, o = (r() - 0.5) * (WIDTH - 1.2) * (r() < 0.6 ? 1 : 0.5), [x, z] = P(ds, o), bb = piece(ds);
    if (r() < 0.12) { flower(bb, x, TOP + 0.002, z); continue; }
    bb.push(x, TOP + 0.002, z, r() * 6.28);
    bb.tier(0, 0, 0, 0.008, 0.05, 0.16 + r() * 0.08, 0.025, 0.12, STRAW[(r() * STRAW.length) | 0], { ao: [0.85, 1] });
    bb.pop();
  }
  const strewMat = solidMaterial(scene, 'meeting-strewn');
  const litter = [...strewn.values()].map((bb, i) => { const m = bb.build(scene, `meeting-strewn-${i}`, strewMat); m.addLODLevel(40, null); return m; });
  const props = b.build(scene, 'meeting', people.solid);
  const canoes = boats.build(scene, 'meeting-canoes', solidMaterial(scene, 'meeting-canoes', { detail: true }));
  canoes.addLODLevel(1500, null);
  props.addLODLevel(1800, null);
  return { moct, cortes, malin, lords, folk, props, canoes, litter, standing, list, centre: P(1.5, 0) };
}

/** Tlatelolco's market, as seen four days later: buyers and sellers among the stalls (Cortés: 60,000 a day). */
export function buildMarket(scene, people, bodies, [tx, tz]) {
  const men = bodies.crowd('market-men', 'man', 900), women = bodies.crowd('market-women', 'woman', 700);
  const r = seeded(60000);
  const [tu, tv] = ungrid(tx, tz);
  const list = [], cards = [];
  const g0 = grid(0, 0), g1 = grid(1, 0), g2 = grid(0, 1);
  const du = [g1[0] - g0[0], g1[1] - g0[1]], dv = [g2[0] - g0[0], g2[1] - g0[1]];
  const NEAR = 60;
  const person = (u, v, yaw, move) => {
    const [x, z] = grid(u, v), man = r() < 0.55;
    list.push({ crowd: man ? men : women, x, y: 1.5, z, yaw, tint: (man ? MAGUEY : HUIPIL)[(r() * 5) | 0], move,
      opts: { clip: move ? 'walk' : 'idle', phase: r(), tone: tone(r), pace: move ? move.speed / 1.02 : 0.7 + r() * 0.6, maxD: NEAR + 14 } });
  };
  const card = (u, v, w) => { const [x, z] = grid(u, v); cards.push([x, 1.5, z, w]); };
  // Sellers at their stalls, buyers stopping in front of them (the stalls are laid out in city.js's market()).
  for (let su = 0; su < 6; su++) for (let sv = 0; sv < 5; sv++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const u = tu - 140 + su * 47 + i * 10, v = tv - 104 - sv * 44 - j * 9.5;
    if (r() < 0.8) person(u + (r() - 0.5) * 1.5, v + 0.3, r() * 6.28);
    for (let k = (r() * 3) | 0; k > 0; k--) person(u + (r() - 0.5) * 3, v + 2.2 + r() * 1.2, Math.atan2(-dv[0], -dv[1]) + (r() - 0.5) * 1.2);
    // Seen from further off: the crowd in the lane in front of the stall, two or three deep.
    card(u + (r() - 0.5) * 2, v + 3 + r() * 1.5, 4 + r() * 3);
    if (r() < 0.6) card(u + 5 + (r() - 0.5) * 2, v + 1 + r() * 3, 3 + r() * 3);
  }
  // People walking the lanes between the stalls, both ways.
  for (let k = 0; k < 520; k++) {
    const alongU = r() < 0.5;
    const u = alongU ? tu - 140 + r() * 270 : tu - 140 + ((r() * 27) | 0) * 10 + 5, v = alongU ? tv - 99 - ((r() * 22) | 0) * 9.5 - 4.7 : tv - 102 - r() * 200;
    const dir = alongU ? du : dv;
    person(u + (r() - 0.5) * 1.2, v + (r() - 0.5) * 1.2, 0, { dx: dir[0], dz: dir[1], len: 20 + r() * 40, speed: 0.9 + r() * 0.5 });
  }
  // The lanes themselves, thick with people, and the open plaza round the stalls thinner (in cards only).
  for (let k = 0; k < 400; k++) {
    const alongU = r() < 0.5;
    card(alongU ? tu - 145 + r() * 280 : tu - 140 + ((r() * 27) | 0) * 10 + 5 + (r() - 0.5) * 2, alongU ? tv - 99 - ((r() * 22) | 0) * 9.5 - 4.7 + (r() - 0.5) * 2 : tv - 100 - r() * 212, 3 + r() * 5);
  }
  // Along the arcades round the square, people at the store rooms' doors and in the shade.
  for (let u = tu - 160; u < tu + 160; u += 3 + r() * 6) card(u, tv - 312 + r() * 2, 2 + r() * 4);
  for (const side of [-1, 1]) for (let v = tv - 305; v < tv - 50; v += 3 + r() * 6) card(tu + side * (162 - r() * 2), v, 2 + r() * 4);
  const mass = crowdCards(scene, 'market-crowd', cards, NEAR);
  // About 0.6 m a person along each card, two ranks deep.
  const count = Math.round(cards.reduce((a, c) => a + c[3], 0) * 3.2) + list.length;
  return { men, women, standing: new Standing(list), mass, count };
}

export { lin, LORDLY, MAGUEY, hull };

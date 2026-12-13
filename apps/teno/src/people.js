// The people on the causeway and the lake that morning, as simple figures in their real sizes and the dress the
// codices and chroniclers give them. They are seen from a few metres off at the closest, mostly in crowds and in
// motion: no faces are modelled, and none of them is a portrait.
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
import { Effect } from '@babylonjs/core';
import { Builder, CLOTH } from './builder.js';
import { shaderMaterial, solidMaterial } from './shade.js';
import { along, grid, ROUTE_S, seeded, ungrid } from './geo.js';
import { BRIDGES, TOP, WIDTH } from './causeway.js';

const LEG_L = 1, LEG_R = 2, ARM_L = 3, ARM_R = 4, PADDLE = 5, FORE = 6, HIND = 7;

Effect.ShadersStore.tenoPeopleVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
attribute vec4 tint;
attribute vec4 anim;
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
  vec4 c = color;
  float key = step(0.9, c.r) * step(c.g, 0.1) * step(0.9, c.b);
  c.rgb = mix(c.rgb, tint.rgb, key);
  vColor = c;
  vec3 p = position, n = normal;
  float limb = floor(uv.x + 0.5), pv = uv.y;
  float t = time * anim.y + anim.x;
  float s = sin(t) * anim.z;
  float a = 0.0;
  if (limb == 1.0) a = s * 0.42;
  else if (limb == 2.0) a = -s * 0.42;
  else if (limb == 3.0) a = -s * 0.32 - 0.04;
  else if (limb == 4.0) a = s * 0.32 - 0.04;
  else if (limb == 5.0) a = sin(t) * 0.55 - 0.15;
  else if (limb == 6.0) a = s * 0.5;
  else if (limb == 7.0) a = -s * 0.5;
  if (limb > 0.5) {
    float ca = cos(a), sa = sin(a);
    float y = p.y - pv;
    p = vec3(p.x, pv + y * ca - p.z * sa, y * sa + p.z * ca);
    n = vec3(n.x, n.y * ca - n.z * sa, n.y * sa + n.z * ca);
  }
  // A walker rises and falls a little with each step; one standing still breathes and shifts.
  p.y += abs(cos(t)) * 0.028 * anim.z;
  p.x += sin(time * 0.6 + anim.x * 3.0) * 0.012 * (1.0 - anim.z) * p.y;
  vec4 wp = w * vec4(p, 1.0);
  vPos = wp.xyz;
  vNormal = normalize(mat3(w) * n);
  gl_Position = viewProjection * wp;
  #include<tenoDepth>
}`;

Effect.ShadersStore.tenoPeopleFragmentShader = `
precision highp float;
#include<tenoLight>
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 c = lit(vColor.rgb, n, vColor.a);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

function material(scene, name) {
  const m = shaderMaterial(scene, name, { vertex: 'tenoPeople', fragment: 'tenoPeople' }, { attributes: ['position', 'normal', 'color', 'uv', 'tint', 'anim'] });
  m.backFaceCulling = true;
  return m;
}

const SKIN = '#74503a', SKIN2 = '#6c4734', HAIR = '#16110e', EURO = '#c4927a', BEARD = '#3b2a1e';

/** A head: neck, skull and hair (Mexica men a fringe and hair to the neck; women two twists over the brow). */
function head(b, y, skin, { hair = HAIR, horns = false, beard = null, helmet = null, diadem = null, plume = null, cap = null } = {}) {
  b.cylinder(0, 0, y - 0.08, y + 0.02, 0.05, 0.052, 5, skin, { noTop: true });
  // The skull: a rounded column, a little deeper than wide is beyond this; jaw narrower than the crown.
  b.cylinder(0, 0.012, y + 0.0, y + 0.07, 0.06, 0.082, 7, skin, { noTop: true, ao: [0.8, 1] });
  b.cylinder(0, 0.005, y + 0.07, y + 0.16, 0.082, 0.085, 5, skin, { noTop: true });
  b.cylinder(0, 0.0, y + 0.16, y + 0.235, 0.085, 0.03, 7, helmet || cap ? skin : hair, { top: hair });
  if (!helmet && !cap) b.cylinder(0, -0.006, y + 0.02, y + 0.17, 0.084, 0.09, 7, hair, { noTop: true, arc: Math.PI * 1.2, start: Math.PI * 0.9 });
  if (horns) for (const x of [-0.035, 0.035]) b.cylinder(x, 0.045, y + 0.19, y + 0.26, 0.022, 0.006, 5, hair);
  if (beard) b.cylinder(0, 0.03, y - 0.02, y + 0.08, 0.04, 0.072, 8, beard, { arc: Math.PI * 0.9, start: Math.PI * 0.05, noTop: true });
  if (helmet) {
    // A morion: a brimmed steel helmet with a comb.
    b.cylinder(0, 0, y + 0.135, y + 0.15, 0.15, 0.14, 8, helmet);
    b.cylinder(0, 0, y + 0.15, y + 0.27, 0.095, 0.035, 7, helmet);
    b.box(0, 0, y + 0.2, y + 0.3, 0.015, 0.17, helmet);
  }
  if (cap) b.cylinder(0, -0.005, y + 0.13, y + 0.21, 0.092, 0.08, 7, cap);
  if (diadem) b.tier(0, 0.02, y + 0.15, y + 0.3, 0.18, 0.18, 0.02, 0.05, diadem, { ao: [0.9, 1] });
  if (plume) for (const [x, r] of [[-0.05, -0.25], [0, 0], [0.05, 0.25]]) { b.push(x, y + 0.18, -0.04, r); b.tier(0, 0, 0, 0.3, 0.04, 0.02, 0.08, 0.015, plume); b.pop(); }
}

/** A standing figure about `h` m tall, facing +z. Proportions of an adult of the time (1.55 to 1.65 m). */
function figure(b, kind) {
  const P = {
    man: { h: 1.6, skin: SKIN, cape: CLOTH, legs: SKIN, capeTo: 0.55, torso: '#d9cfb6' },
    woman: { h: 1.5, skin: SKIN2, cape: null, legs: SKIN2, capeTo: 0.82, torso: CLOTH, skirt: '#ece5d5', huipil: true },
    lord: { h: 1.62, skin: SKIN, cape: CLOTH, legs: SKIN, capeTo: 0.4, torso: '#e8e0cc' },
    tlax: { h: 1.6, skin: SKIN, cape: CLOTH, legs: SKIN, capeTo: 0.75, torso: '#e6e0d2' },
    spaniard: { h: 1.65, skin: EURO, cape: null, legs: '#4a3f33', torso: CLOTH, sleeves: '#4a3a2c', boots: '#2a211a' },
    captain: { h: 1.68, skin: EURO, cape: '#2a2420', legs: '#3a3029', capeTo: 0.7, torso: '#7c7f82', sleeves: '#4a3a2c', boots: '#2a211a' },
    malintzin: { h: 1.52, skin: SKIN2, cape: null, legs: SKIN2, capeTo: 0.82, torso: '#efe9dc', skirt: '#ece5d5', huipil: true },
    moctezuma: { h: 1.66, skin: SKIN, cape: '#3d8f8a', legs: SKIN, capeTo: 0.3, torso: '#ece6d6', diadem: '#47a7a0', boots: '#c9a23c' },
  }[kind];
  const s = P.h / 1.6;
  b.push(0, 0, 0, 0, s);
  // Legs from the hip (0.84 m), each its own limb; feet bare or sandalled, Spaniards in boots.
  for (const [x, limb] of [[-0.08, LEG_L], [0.08, LEG_R]]) {
    b.mark = [limb, 0.84];
    b.cylinder(x, 0, 0.07, 0.46, 0.042, 0.052, 5, P.legs, { noTop: true, ao: [0.7, 0.9] });
    b.cylinder(x, 0, 0.46, 0.86, 0.054, 0.072, 5, P.legs, { noTop: true, ao: [0.9, 1] });
    if (P.boots) b.cylinder(x, 0, 0.06, 0.4, 0.05, 0.056, 5, P.boots, { noTop: true });
    b.box(x, 0.04, 0, 0.07, 0.085, 0.24, P.boots ?? '#7b5a3c', { ao: [0.6, 0.85] });
  }
  b.mark = [0, 0];
  // Hips and the loincloth (maxtlatl) with its end hanging in front, breeches, or the woman's skirt (cueitl).
  if (P.skirt) b.cylinder(0, 0, 0.12, 0.96, 0.22, 0.16, 7, P.skirt, { ao: [0.75, 1], noTop: true });
  else {
    b.cylinder(0, 0, 0.74, 0.98, 0.15, 0.155, 7, P.boots ? P.legs : '#ece6d6', { noTop: true });
    if (!P.boots) b.box(0, 0.12, 0.56, 0.8, 0.13, 0.02, '#e8e2d2', { ao: [0.8, 1] });
  }
  // The torso, wider at the shoulders than deep.
  b.tier(0, 0, 0.96, 1.4, 0.3, 0.2, 0.38, 0.22, P.torso, { ao: [0.8, 1], top: P.torso, front: P.torso });
  // A woman's huipil: a loose tunic to the hips over the skirt.
  if (P.huipil) b.tier(0, 0, 0.74, 1.4, 0.4, 0.26, 0.38, 0.23, P.torso, { ao: [0.8, 1], top: P.torso, front: P.torso });
  // The cape (tilmatli): knotted over one shoulder, hanging to the knee; lords' longer.
  if (P.cape) b.cylinder(0, -0.02, P.capeTo, 1.4, 0.27, 0.2, 7, P.cape, { ao: [0.7, 1], top: P.cape, arc: Math.PI * 1.45, start: Math.PI * 0.78 });
  // Arms, from the shoulder (1.36 m).
  for (const [x, limb] of [[-0.215, ARM_L], [0.215, ARM_R]]) {
    b.mark = [limb, 1.36];
    b.cylinder(x, 0, 1.06, 1.38, 0.04, 0.05, 5, P.sleeves ?? P.skin, { ao: [0.75, 1] });
    b.cylinder(x, 0.01, 0.8, 1.06, 0.032, 0.04, 5, P.sleeves ?? P.skin, { noTop: true, ao: [0.75, 0.95] });
    b.cylinder(x, 0.015, 0.7, 0.8, 0.028, 0.03, 5, P.skin, { ao: [0.7, 0.9] });
  }
  b.mark = [0, 0];
  head(b, 1.44, P.skin, {
    horns: !!P.huipil, beard: P.boots && kind !== 'moctezuma' ? BEARD : null, helmet: kind === 'spaniard' ? '#8d9194' : null,
    cap: kind === 'captain' ? '#1d1a18' : null, diadem: P.diadem ?? null, plume: P.plume ?? null,
  });
  b.pop();
}

/**
 * A Spanish soldier: most with sword and round shield (rodela), some with a pike, some with a crossbow or harquebus
 * on the shoulder. Many had taken to the quilted cotton armour of the country (Díaz); the torso is tinted per man.
 */
function soldier(b, kind) {
  figure(b, 'spaniard');
  b.mark = [ARM_R, 1.36];
  if (kind === 'pike') b.cylinder(0.25, 0.04, 0.1, 4.2, 0.016, 0.014, 5, '#6a5338', { top: '#b0b3b5' });
  if (kind === 'bow') { b.box(0.25, -0.12, 1.3, 1.36, 0.05, 0.8, '#4a3a28'); b.box(0.25, 0.22, 1.31, 1.35, 0.5, 0.03, '#3a2e22'); }
  b.mark = [0, 0];
  if (kind === 'sword') b.cylinder(-0.25, 0.02, 0.85, 0.87, 0.24, 0.24, 14, '#6b4a2e', { top: '#7a5636', ao: [0.8, 1] });
  b.box(-0.18, -0.06, 0.55, 0.95, 0.03, 0.04, '#8f9395'); // the sword at the hip
}

/** A horse with its rider, about 1.5 m at the withers (the small horses of 1519). Faces +z. */
function horse(b) {
  const coat = CLOTH, dark = '#2a1f18';
  b.box(0, 0, 0.85, 1.38, 0.5, 1.55, coat, { ao: [0.65, 1] });
  b.push(0, 1.25, 0.82, 0.0); b.tier(0, 0, 0, 0.5, 0.26, 0.34, 0.2, 0.28, coat); b.pop();
  b.push(0, 1.6, 1.05); b.box(0, 0, -0.12, 0.12, 0.2, 0.55, coat, { ao: [0.7, 1] }); b.pop();
  b.box(0, 0.68, 1.42, 1.72, 0.05, 0.4, dark);
  b.box(0, -0.85, 0.85, 1.3, 0.12, 0.12, dark); // tail
  for (const [x, z, limb] of [[-0.17, 0.62, FORE], [0.17, 0.62, HIND], [-0.17, -0.62, HIND], [0.17, -0.62, FORE]]) {
    b.mark = [limb, 0.95];
    b.box(x, z, 0.05, 0.95, 0.11, 0.13, coat, { ao: [0.6, 0.95], noTop: true });
    b.box(x, z, 0, 0.06, 0.12, 0.14, dark);
  }
  b.mark = [0, 0];
  // Saddle cloth and the rider.
  b.box(0, -0.05, 1.38, 1.46, 0.6, 0.6, '#5b2a22');
  b.push(0, 0.55, 0);
  b.box(0, 0.88, 0, 0.9, 0.36, 0.3, '#4a3f33');
  b.cylinder(0, 0.88, 0.9, 1.4, 0.17, 0.2, 8, '#3b3027');
  b.cylinder(0, 0.89, 0.94, 1.38, 0.19, 0.215, 8, '#8f9395');
  for (const x of [-0.17, 0.17]) b.box(x, 0.95, 0.35, 0.9, 0.11, 0.3, '#4a3f33', { ao: [0.7, 1] });
  for (const x of [-0.23, 0.23]) b.box(x, 1.0, 0.95, 1.38, 0.08, 0.09, '#3b3027');
  b.push(0, 0, 0.88); head(b, 1.45, EURO, { beard: BEARD, helmet: '#9a9da0' }); b.pop();
  b.cylinder(0.3, 0.6, 0.8, 4.0, 0.018, 0.015, 5, '#6a5338', { top: '#b0b3b5' });
  b.pop();
}

/** A greyhound (lebrel). */
function dog(b) {
  const c = '#b8a48a';
  b.box(0, 0, 0.42, 0.66, 0.2, 0.75, c);
  b.push(0, 0.62, 0.42); b.box(0, 0, 0, 0.16, 0.14, 0.32, c); b.pop();
  for (const [x, z, limb] of [[-0.06, 0.3, FORE], [0.06, 0.3, HIND], [-0.06, -0.3, HIND], [0.06, -0.3, FORE]]) {
    b.mark = [limb, 0.5]; b.box(x, z, 0, 0.5, 0.05, 0.06, c); }
  b.mark = [0, 0];
}

/** A dugout canoe (acalli), about 6 m by 0.7 m, flat-bottomed and square-ended, with `who` aboard. */
function canoe(b, who) {
  const L = 6.2, W = 0.72, wood = '#5a4430', inside = '#3e2e20';
  b.extrudeX([[-L / 2, -0.05], [-L / 2 + 0.15, 0.32], [L / 2 - 0.15, 0.32], [L / 2, -0.05], [L / 2 - 0.4, -0.2], [-L / 2 + 0.4, -0.2]], -W / 2, W / 2, wood, { ao: 0.8 });
  b.box(0, 0, 0.2, 0.33, W - 0.14, L - 0.5, inside, { ao: [0.5, 0.7], faces: [0, 0, 0, 0] });
  if (who === 'paddler' || who === 'cargo') {
    // Standing at the stern with a long paddle (the codices show both paddling and poling).
    b.push(0, 0.2, -L / 2 + 0.9, 0);
    figure(b, 'man');
    b.mark = [PADDLE, 1.3];
    b.box(0.3, 0.15, -0.3, 1.5, 0.05, 0.05, '#6a5338');
    b.box(0.3, 0.15, -0.55, -0.25, 0.04, 0.16, '#6a5338');
    b.mark = [0, 0];
    b.pop();
  }
  if (who === 'cargo') {
    // Maize, bundles, pots.
    b.box(0, 0.5, 0.2, 0.55, 0.5, 1.6, '#c9a85a', { ao: [0.7, 1] });
    b.box(0, -0.8, 0.2, 0.6, 0.45, 0.8, '#a58a66', { ao: [0.7, 1] });
    b.cylinder(0.1, 1.9, 0.2, 0.55, 0.16, 0.12, 7, '#9a5b3a');
  }
  if (who === 'watchers') {
    b.push(0, 0.2, -L / 2 + 0.9); figure(b, 'man');
    b.mark = [PADDLE, 1.3]; b.box(0.3, 0.15, -0.3, 1.5, 0.05, 0.05, '#6a5338'); b.mark = [0, 0];
    b.pop();
    b.push(0, 0.2, 0.4, Math.PI / 2 - 0.3); figure(b, 'woman'); b.pop();
    b.push(0, 0.2, 1.6, Math.PI / 2 + 0.2); figure(b, 'man'); b.pop();
  }
}

/** A canoe far off: the hull and one upright shape. */
function canoeFar(b) {
  b.box(0, 0, -0.15, 0.32, 0.72, 6.2, '#4e3b2a', { ao: [0.6, 0.9] });
  b.box(0, -2.2, 0.32, 1.85, 0.4, 0.3, '#b9ab8e', { ao: [0.8, 1] });
}

/** The same figure seen from further than about 35 m: a few blocks in its colours, no moving limbs. */
function figureFar(b, kind) {
  const lady = kind === 'woman', es = kind === 'spaniard' || kind === 'tlax-soldier';
  const skin = es ? EURO : lady ? SKIN2 : SKIN;
  b.box(0, 0, 0, 0.86, 0.26, 0.14, lady ? '#ece5d5' : es ? '#4a3f33' : skin, { ao: [0.75, 1] });
  b.tier(0, 0, 0.86, 1.4, 0.32, 0.2, 0.4, 0.22, kind === 'man' || kind === 'tlax' || kind === 'lord' ? '#d9cfb6' : CLOTH, { ao: [0.8, 1] });
  if (kind === 'man' || kind === 'tlax' || kind === 'lord') b.tier(0, -0.03, kind === 'lord' ? 0.45 : 0.6, 1.4, 0.44, 0.12, 0.42, 0.24, CLOTH, { ao: [0.75, 1] });
  b.box(0, 0.01, 1.38, 1.62, 0.17, 0.19, skin, { top: es ? '#8d9194' : HAIR });
  if (es) b.cylinder(0, 0, 1.57, 1.6, 0.15, 0.14, 6, '#8d9194');
}

/** A thin-instanced mesh of one kind, with room for `n` instances. */
class Crowd {
  constructor(scene, name, mat, make, n) {
    const b = new Builder();
    b.forceUV = true;
    make(b);
    this.mesh = b.build(scene, name, mat);
    this.mesh.unfreezeWorldMatrix();
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.n = n;
    this.m = new Float32Array(n * 16);
    this.tint = new Float32Array(n * 4).fill(1);
    this.anim = new Float32Array(n * 4);
    this.mesh.thinInstanceSetBuffer('matrix', this.m, 16, false);
    this.mesh.thinInstanceSetBuffer('tint', this.tint, 4, false);
    this.mesh.thinInstanceSetBuffer('anim', this.anim, 4, false);
    this.count = 0;
    this.mesh.thinInstanceCount = 0;
  }
  begin() { this.count = 0; }
  /** Adds one at (x, y, z) facing yaw, cloth `tint` [r, g, b], gait [phase, rate, amplitude]. */
  add(x, y, z, yaw, tint, phase = 0, rate = 0, amp = 0, scale = 1) {
    if (this.count >= this.n) return;
    const k = this.count++;
    const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    // Rotation about y by yaw: local +z goes to (sin yaw, cos yaw).
    this.m.set([c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, x, y, z, 1], k * 16);
    this.tint.set([tint[0], tint[1], tint[2], 1], k * 4);
    this.anim.set([phase, rate, amp, 0], k * 4);
  }
  end() {
    this.mesh.thinInstanceCount = this.count;
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.thinInstanceBufferUpdated('tint');
    this.mesh.thinInstanceBufferUpdated('anim');
  }
}

/** A near and a far crowd of the same people: each one goes to the near one within `R` m of `focus`. */
class Pair {
  constructor(scene, name, mat, kind, n, make = (b) => figure(b, kind)) {
    this.near = new Crowd(scene, name, mat, make, n);
    this.far = new Crowd(scene, `${name}-far`, mat, (b) => figureFar(b, kind === 'sword' || kind === 'pike' || kind === 'bow' ? 'spaniard' : kind), n);
    this.mesh = this.near.mesh;
    this.focus = [0, 0];
  }
  begin() { this.near.begin(); this.far.begin(); }
  add(x, y, z, ...rest) { (Math.hypot(x - this.focus[0], z - this.focus[1]) < 35 ? this.near : this.far).add(x, y, z, ...rest); }
  end() { this.near.end(); this.far.end(); }
  get meshes() { return [this.near.mesh, this.far.mesh]; }
}

const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const MAGUEY = ['#d8ceb4', '#cfc3a4', '#e0d8c4', '#c7b996', '#bfb08e'].map(lin);
const HUIPIL = ['#e8e1d2', '#e2d8c4', '#d9a3a0', '#c7b26e', '#a9c0b8'].map(lin);
const LORDLY = ['#8a3a2e', '#35615d', '#a07a3a', '#e2dccf', '#9a5a32', '#3e5574', '#6a3444', '#cfc3a0'].map(lin);
const TLAX = ['#b8342a', '#e8e2d4', '#c23d30'].map(lin);
const ARMOUR = ['#8a8e91', '#8a8e91', '#d9d2c0', '#cfc6b0', '#5a4632', '#6b3a2a'].map(lin);
const HORSES = ['#3e2c20', '#4a3426', '#2b211b', '#6f6a64', '#54402e'].map(lin);

export function buildPeople(scene) {
  const mat = material(scene, 'people');
  const crowds = {
    man: new Pair(scene, 'men', mat, 'man', 700),
    woman: new Pair(scene, 'women', mat, 'woman', 450),
    lord: new Pair(scene, 'lords', mat, 'lord', 260),
    tlax: new Pair(scene, 'tlaxcalans', mat, 'tlax', 360),
    sword: new Pair(scene, 'swordsmen', mat, 'sword', 300, (b) => soldier(b, 'sword')),
    pike: new Pair(scene, 'pikemen', mat, 'pike', 90, (b) => soldier(b, 'pike')),
    bow: new Pair(scene, 'crossbowmen', mat, 'bow', 60, (b) => soldier(b, 'bow')),
    horse: new Crowd(scene, 'horses', mat, horse, 20),
    dog: new Crowd(scene, 'dogs', mat, dog, 6),
    watchers: new Crowd(scene, 'canoes-watchers', mat, (b) => canoe(b, 'watchers'), 70),
    paddler: new Crowd(scene, 'canoes-paddled', mat, (b) => canoe(b, 'paddler'), 220),
    cargo: new Crowd(scene, 'canoes-cargo', mat, (b) => canoe(b, 'cargo'), 220),
    far: new Crowd(scene, 'canoes-far', mat, canoeFar, 2600),
  };
  for (const c of Object.values(crowds)) for (const m of c.meshes ?? [c.mesh]) m.renderingGroupId = 1;
  const solid = solidMaterial(scene, 'people-props');

  // The lake's canoes: thousands crossing between the towns and the city, at 0.7 to 1.6 m/s.
  const rnd = seeded(1521);
  const boats = [];
  for (let k = 0; k < 2600; k++) {
    // Most near the city and the causeway, thinning out across the lake.
    const r = 600 + Math.pow(rnd(), 1.6) * 9000, a = rnd() * Math.PI * 2;
    const cx = -400 + Math.cos(a) * r * 1.1, cz = -3500 + Math.sin(a) * r;
    const h = rnd() * Math.PI * 2, v = 0.7 + rnd() * 0.9;
    boats.push({ x: cx, z: cz, h, v, kind: rnd() < 0.5 ? 'cargo' : 'paddler', phase: rnd() * 6, turn: (rnd() - 0.5) * 0.004 });
  }

  let lastCrowdS = -1e9, lastT = 0;
  const crowdSpots = [];
  /** People along the causeway's edges and canoes beside it, round distance s; redrawn as you go. */
  function layCrowd(s, levelAt) {
    lastCrowdS = s;
    const fp = along(s);
    for (const c of [crowds.man, crowds.woman, crowds.lord]) c.focus = [fp.x, fp.z];
    crowds.man.begin(); crowds.woman.begin(); crowds.lord.begin(); crowds.watchers.begin();
    const r = seeded(Math.floor(s / 7));
    crowdSpots.length = 0;
    for (let d = -120; d < 200; d += 0.75) {
      const ss = Math.round((s + d) / 0.75) * 0.75;
      if (ss < 300 || ss > ROUTE_S[5] - 30) continue;
      if (BRIDGES.some((b) => Math.abs(ss - b.s) < b.gap / 2 + 1.5)) continue;
      const rr = seeded(Math.floor(ss * 13.7));
      const p = along(ss);
      // Thicker towards the city.
      const dens = 0.55 + 0.4 * Math.min(1, ss / ROUTE_S[4]);
      for (const side of [-1, 1]) for (let row = 0; row < 2; row++) {
        if (rr() > dens * (row ? 0.6 : 1)) continue;
        const o = side * (WIDTH / 2 - 0.45 - row * 0.65 - rr() * 0.2);
        const x = p.x + p.dz * o + (rr() - 0.5) * 0.25, z = p.z - p.dx * o + (rr() - 0.5) * 0.25;
        const yaw = Math.atan2(-p.dz * side, p.dx * side) + (rr() - 0.5) * 0.9;
        const q = rr();
        const ph = rr() * 6;
        if (q < 0.5) crowds.man.add(x, TOP, z, yaw, MAGUEY[(rr() * 5) | 0], ph, 0, 0);
        else if (q < 0.85) crowds.woman.add(x, TOP, z, yaw, HUIPIL[(rr() * 5) | 0], ph, 0, 0);
        else crowds.lord.add(x, TOP, z, yaw, LORDLY[(rr() * 8) | 0], ph, 0, 0);
      }
      // Canoes crowding in on both sides, people standing in them to look.
      if (rr() < 0.12) for (const side of [-1, 1]) {
        if (rr() < 0.4) continue;
        const o = side * (WIDTH / 2 + 4 + rr() * 30);
        const x = p.x + p.dz * o, z = p.z - p.dx * o;
        const yaw = Math.atan2(p.dx, p.dz) + (rr() - 0.5) * 0.8 + (rr() < 0.5 ? Math.PI : 0);
        crowds.watchers.add(x, levelAt(x, z) - 0.05, z, yaw, MAGUEY[(rr() * 5) | 0], rr() * 6, 0, 0);
      }
    }
    for (const c of [crowds.man, crowds.woman, crowds.lord, crowds.watchers]) c.end();
  }

  /** The column you walk in: ahead, scouts, dogs, horsemen and foot soldiers; behind, the Tlaxcalans. */
  function layColumn(s, moving, t) {
    const KINDS = ['sword', 'pike', 'bow', 'horse', 'dog', 'tlax'];
    const fp = along(s);
    for (const k of ['sword', 'pike', 'bow', 'tlax']) crowds[k].focus = [fp.x, fp.z];
    for (const k of KINDS) crowds[k].begin();
    const rate = moving ? 6.2 : 0, amp = moving ? 1 : 0;
    const put = (c, ds, o, tint, scale = 1, rt = rate) => {
      const ss = s + ds;
      if (ss < 0 || ss > ROUTE_S[5] - 3) return;
      const p = along(ss);
      const yaw = Math.atan2(p.dx, p.dz);
      const x = p.x + p.dz * o, z = p.z - p.dx * o;
      crowds[c].add(x, TOP, z, yaw, tint, (ds * 1.7 + o * 3.1) % 6.28, rt, rt ? amp : 0, scale);
    };
    const r = seeded(42);
    const horse = (ds, o) => put('horse', ds, o, HORSES[(r() * 5) | 0], 1, rate * 0.75);
    // You walk near the head of the column. Ahead: greyhounds and four horsemen scouting (Sahagún, Book 12, ch. 15),
    // then Cortés and his captains, mounted.
    put('dog', 62, -0.7, [1, 1, 1], 1, rate * 1.3); put('dog', 63.5, 0.8, [1, 1, 1], 1, rate * 1.3);
    horse(52, -1.7); horse(52.6, 1.6); horse(46, -1.6); horse(46.4, 1.7);
    for (let k = 0; k < 4; k++) { horse(24 - k * 4, -1.5); horse(24.3 - k * 4, 1.5); }
    // Behind you the rest of the horse, then the foot in files of five, about four hundred in all.
    for (let k = 0; k < 2; k++) { horse(-5 - k * 4, -1.5); horse(-5.3 - k * 4, 1.5); }
    for (let k = 0; k < 64; k++) {
      const ds = -15 - k * 1.6;
      for (let f = -2; f <= 2; f++) {
        if (r() < 0.06) continue;
        const q = r(), kind = q < 0.68 ? 'sword' : q < 0.88 ? 'pike' : 'bow';
        put(kind, ds + (r() - 0.5) * 0.4, f * 1.55 + (r() - 0.5) * 0.3, ARMOUR[(r() * ARMOUR.length) | 0]);
      }
    }
    // The Tlaxcalans after them, carrying the baggage and hauling the guns, in red and white.
    for (let k = 0; k < 60; k++) for (let f = -3; f <= 3; f++) {
      if (r() < 0.16) continue;
      put('tlax', -122 - k * 1.25 + (r() - 0.5) * 0.5, f * 1.2 + (r() - 0.5) * 0.3, TLAX[(r() * 3) | 0]);
    }
    for (const k of KINDS) crowds[k].end();
  }

  function layBoats(dt, eye, levelAt) {
    crowds.far.begin(); crowds.paddler.begin(); crowds.cargo.begin();
    for (const b of boats) {
      b.h += b.turn * dt * 60;
      b.x += Math.sin(b.h) * b.v * dt; b.z += Math.cos(b.h) * b.v * dt;
      // Keep them on the water near the city: turn back when they wander off or meet land or the causeway.
      const lv = levelAt(b.x, b.z);
      const away = Math.hypot(b.x + 400, b.z + 3500) > 10500;
      if (away || b.land) { b.h += Math.PI; b.x += Math.sin(b.h) * 2; b.z += Math.cos(b.h) * 2; b.land = false; }
      const d = Math.hypot(b.x - eye.x, b.z - eye.z);
      if (d > 4500) continue;
      if (d < 260) crowds[b.kind].add(b.x, lv - 0.05, b.z, b.h, MAGUEY[(b.phase * 10 | 0) % 5], b.phase, 1.5, 1);
      else crowds.far.add(b.x, lv - 0.05, b.z, b.h, [1, 1, 1], 0, 0, 0);
    }
    crowds.far.end(); crowds.paddler.end(); crowds.cargo.end();
  }

  return {
    crowds,
    boats,
    solid,
    /** Each frame: `s` where you are along the causeway (null off it), `moving` whether you're walking. */
    update(dt, eye, s, moving, land) {
      lastT += dt;
      if (s !== null && Math.abs(s - lastCrowdS) > 12) layCrowd(s, land.levelAt);
      if (s !== null) layColumn(s, moving, lastT);
      layBoats(dt, eye, land.levelAt);
    },
    hideColumn() { for (const k of ['sword', 'pike', 'bow', 'horse', 'dog', 'tlax']) { crowds[k].begin(); crowds[k].end(); } },
    hideCrowd() { for (const k of ['man', 'woman', 'lord', 'watchers']) { crowds[k].begin(); crowds[k].end(); } lastCrowdS = -1e9; },
  };
}

/**
 * The meeting at Huitzillan, standing still at the moment of it: Moctezuma, down from his litter, in the middle of the
 * street under the canopy, Cacama and Cuitlahuac holding his arms; lords sweeping the ground and laying cloths; the
 * rest "in two processions, very close to the walls of the street" (Cortés); Cortés facing him with Malintzin.
 * `at` is the distance along the route where they meet.
 */
export function buildMeeting(scene, people, at) {
  const mat = people.crowds.man.mesh.material;
  const one = (name, kind, n = 1) => { const c = new Crowd(scene, name, mat, (b) => figure(b, kind), n); c.mesh.renderingGroupId = 1; return c; };
  const moct = one('moctezuma', 'moctezuma'), cortes = one('cortes', 'captain'), malin = one('malintzin', 'malintzin'), lords = one('meeting-lords', 'lord', 240);
  const p0 = along(at);
  const fx = p0.dx, fz = p0.dz, rx = fz, rz = -fx; // forward along the route (towards the city), and right
  const yawIn = Math.atan2(fx, fz), yawOut = Math.atan2(-fx, -fz);
  const P = (ds, o) => [p0.x + fx * ds + rx * o, p0.z + fz * ds + rz * o];
  const b = new Builder();
  const r = seeded(1108);
  moct.begin(); cortes.begin(); malin.begin(); lords.begin();
  { const [x, z] = P(3.2, 0); moct.add(x, TOP, z, yawOut, [1, 1, 1], 0.4); }
  { const [x, z] = P(-0.6, -0.2); cortes.add(x, TOP, z, yawIn, [1, 1, 1], 1.1); }
  { const [x, z] = P(-0.9, -1.4); malin.add(x, TOP, z, yawIn + 0.5, [1, 1, 1], 2.3); }
  // Cacama and Cuitlahuac at his sides; the four who carry the canopy.
  for (const o of [-0.62, 0.62]) { const [x, z] = P(3.25, o); lords.add(x, TOP, z, yawOut, LORDLY[o < 0 ? 0 : 1], r() * 6); }
  for (const [ds, o] of [[2.1, -1.25], [2.1, 1.25], [4.4, -1.25], [4.4, 1.25]]) { const [x, z] = P(ds, o); lords.add(x, TOP, z, yawOut, LORDLY[3], r() * 6); }
  // Lords sweeping and laying cloths between him and Cortés, bent to the ground.
  for (const [ds, o] of [[1.1, -0.9], [1.3, 0.8]]) { const [x, z] = P(ds, o); lords.add(x, TOP - 0.25, z, yawOut + (r() - 0.5), LORDLY[(r() * 8) | 0], r() * 6, 0, 0, 0.84); }
  // The two lines along the street's edges, reaching back towards the city.
  for (let ds = 6; ds < 92; ds += 0.85) for (const side of [-1, 1]) {
    if (r() < 0.1) continue;
    const [x, z] = P(ds + (r() - 0.5) * 0.3, side * (WIDTH / 2 - 0.9 - r() * 0.25));
    lords.add(x, TOP, z, yawOut + side * 0.25 + (r() - 0.5) * 0.3, LORDLY[(r() * 8) | 0], r() * 6);
  }
  for (const c of [moct, cortes, malin, lords]) c.end();
  // The canopy: green feathers with gold, silver and pearls (Díaz), on four poles.
  b.push(...P(3.3, 0).flatMap((v, k) => (k === 0 ? [v, TOP] : [v])), yawIn);
  for (const [x, z] of [[-1.25, -1.15], [1.25, -1.15], [-1.25, 1.15], [1.25, 1.15]]) b.cylinder(x, z, 0.6, 2.75, 0.025, 0.025, 5, '#b8923a');
  b.box(0, 0, 2.6, 2.72, 2.7, 2.5, '#2c5a36', { ao: [0.75, 1], top: '#356a3f' });
  b.box(0, 0, 2.42, 2.6, 2.74, 2.54, '#a88a3e', { noTop: true, ao: [0.9, 1] });
  for (let k = 0; k < 18; k++) b.box(-1.3 + (k % 9) * 0.325, k < 9 ? -1.28 : 1.28, 2.32, 2.42, 0.05, 0.03, '#e8e4dc');
  b.pop();
  // The litter, set down behind him.
  b.push(...P(11, 0).flatMap((v, k) => (k === 0 ? [v, TOP] : [v])), yawIn);
  for (const x of [-0.65, 0.65]) b.box(x, 0, 0.5, 0.58, 0.08, 4.2, '#6a4a2a');
  b.box(0, 0, 0.58, 1.0, 1.1, 1.5, '#2f6e3a', { ao: [0.7, 1], top: '#c9a23c' });
  b.box(0, -0.6, 1.0, 1.9, 1.1, 0.2, '#3c8448', { ao: [0.7, 1] });
  b.pop();
  // Cloths spread on the ground before him.
  for (let k = 0; k < 4; k++) {
    b.push(...P(0.4 + k * 0.7, 0).flatMap((v, j) => (j === 0 ? [v, TOP + 0.01] : [v])), yawIn + (r() - 0.5) * 0.3);
    b.box(0, 0, 0, 0.012, 1.1, 0.9, ['#e8e1d0', '#c7543a', '#d8b860', '#e8e1d0'][k], { ao: [1, 1] });
    b.pop();
  }
  const props = b.build(scene, 'meeting', people.solid);
  return { moct, cortes, malin, lords, props, centre: P(1.5, 0) };
}

/** Tlatelolco's market, as seen four days later: buyers and sellers among the stalls (Cortés: 60,000 a day). */
export function buildMarket(scene, people, [tx, tz]) {
  const mat = people.crowds.man.mesh.material;
  const men = new Crowd(scene, 'market-men', mat, (b) => figureFar(b, 'man'), 900), women = new Crowd(scene, 'market-women', mat, (b) => figureFar(b, 'woman'), 700);
  for (const c of [men, women]) c.mesh.renderingGroupId = 1;
  const r = seeded(60000);
  const [tu, tv] = ungrid(tx, tz);
  men.begin(); women.begin();
  for (let k = 0; k < 1600; k++) {
    const u = tu - 125 + r() * 250, v = tv - 116 - r() * 196;
    const [x, z] = grid(u, v);
    const yaw = r() * 6.28, walking = false;
    (r() < 0.55 ? men : women).add(x, 1.5, z, yaw, (r() < 0.5 ? MAGUEY : HUIPIL)[(r() * 5) | 0], r() * 6, walking ? 5.5 : 0, walking ? 0.8 : 0);
  }
  men.end(); women.end();
  return { men, women };
}

export { figure, Crowd, lin, LORDLY, MAGUEY };

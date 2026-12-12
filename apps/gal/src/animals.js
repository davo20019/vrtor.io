// The animals: their bodies from models/animals.bin (assets-src/galapagos/animals.py), how each one swims, and its
// colours. Bodies are in their own frame: metres, +z the snout, +y the back, the middle of the body at x = 0.
//
// Three strokes, all in the vertex shader so nothing is skinned on the CPU:
// - fish and sharks: a wave runs back along the body, growing toward the tail (side to side);
// - rays: the wings flap, the wave running back across them;
// - turtles, sea lions and penguins: the flippers turn about their roots (parts 1 to 4 of the mesh), with a little
//   twist on each stroke; the body may undulate a little as well.
// Colours are worked out in the fragment shader from where on the body a point is, so spots stay sharp up close.
import { Matrix, Mesh, Quaternion, TransformNode, Vector3, Vector4 } from '@babylonjs/core';
import { COMMON, shader } from './water.js';

/**
 * How each one swims and looks. `wave`: the side-to-side amplitude along the body as a fraction of its length,
 * a0 + a1 s + a2 s² (s = 0 at the snout, 1 at the tail tip), and the wavelength in body lengths. `hz`: strokes a
 * second at cruising speed; `speed`: cruising speed in metres a second. Numbers: assets-src/galapagos/animals.md.
 */
export const SPECIES = {
  hammerhead: { mode: 'fish', wave: [0.02, -0.08, 0.17, 1.0], hz: 0.55, speed: 0.7 },
  whaleshark: { mode: 'fish', wave: [0.012, -0.05, 0.13, 1.1], hz: 0.22, speed: 0.9 },
  galapagos: { mode: 'fish', wave: [0.02, -0.08, 0.17, 1.0], hz: 0.6, speed: 0.75 },
  whitetip: { mode: 'fish', wave: [0.025, -0.09, 0.19, 0.95], hz: 0.75, speed: 0.55 },
  turtle: { mode: 'flipper', wave: [0, 0, 0, 1], hz: 0.32, speed: 0.4 },
  sealion: { mode: 'flipper', wave: [0.008, -0.02, 0.05, 1.2], hz: 0.9, speed: 2.0 },
  penguin: { mode: 'flipper', wave: [0, 0, 0, 1], hz: 2.2, speed: 1.6 },
  eagleray: { mode: 'ray', flap: 0.42, hz: 0.45, speed: 0.9 },
  cownose: { mode: 'ray', flap: 0.32, hz: 0.6, speed: 0.6 },
  seahorse: { mode: 'still', hz: 9, speed: 0 },
  barberfish: { mode: 'fish', wave: [0.02, -0.06, 0.12, 0.9], hz: 3, speed: 0.25 },
  angelfish: { mode: 'fish', wave: [0.02, -0.06, 0.12, 0.9], hz: 2.2, speed: 0.3 },
  surgeonfish: { mode: 'fish', wave: [0.02, -0.07, 0.14, 0.9], hz: 2.6, speed: 0.4 },
  trevally: { mode: 'fish', wave: [0.015, -0.07, 0.16, 1.0], hz: 2.4, speed: 0.8 },
  sergeant: { mode: 'fish', wave: [0.02, -0.06, 0.12, 0.9], hz: 3.2, speed: 0.3 },
  creolefish: { mode: 'fish', wave: [0.02, -0.06, 0.13, 0.9], hz: 3, speed: 0.3 },
};

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute float part;
#ifdef INSTANCES
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
attribute vec2 school;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;
uniform float phase;
uniform float beat;
uniform float bend;
uniform float len;
uniform float zHead;
uniform vec4 wave;
uniform float flap;
uniform float span;
uniform vec4 hinge[4];
uniform vec4 axis[4];
uniform vec4 reach[4];
varying vec3 vP;
varying vec3 vN;
varying vec3 vQ;
varying vec3 vM;

vec3 turn(vec3 v, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

void undulate(inout vec3 p, inout vec3 n, float ph, float amp) {
  float s = clamp((zHead - p.z) / len, 0.0, 1.0);
  float A = len * (wave.x + wave.y * s + wave.z * s * s) * amp;
  float k = 6.2831853 / wave.w;
  float th = ph - k * s;
  float dA = len * (wave.y + 2.0 * wave.z * s) * amp;
  float slope = -(dA * sin(th) - A * k * cos(th)) / len;
  // A turn bends the whole body into an arc.
  float zc = zHead - 0.4 * len;
  p.x += A * sin(th) + 0.5 * bend * (p.z - zc) * (p.z - zc);
  slope += bend * (p.z - zc);
  float a = atan(slope);
  n = vec3(n.x * cos(a) - n.z * sin(a), n.y, n.x * sin(a) + n.z * cos(a));
}

void main() {
  vec3 p = position, n = normal;
  float ph = phase, amp = beat;
#ifdef INSTANCES
  mat4 w4 = world * mat4(world0, world1, world2, world3);
  ph += school.x;
  amp *= school.y;
#else
  mat4 w4 = world;
#endif
  vQ = position;
  vM = normal;
#ifdef MODE_FISH
  undulate(p, n, ph, amp);
#endif
#ifdef MODE_RAY
  {
    // The wings rise and fall in a wave that runs back from the front of the disc.
    float u = clamp(abs(p.x) / span, 0.0, 1.0);
    float c = clamp((zHead - p.z) / len, 0.0, 1.0);
    float th = ph - 2.2 * c;
    float lift = span * flap * amp * pow(u, 1.7) * sin(th);
    float dl = span * flap * amp * 1.7 * pow(u, 0.7) * sin(th) / span * sign(p.x);
    p.y += lift;
    n = normalize(n - vec3(dl, 0.0, 0.0) * n.y);
    // The tail trails in a slow sway.
    float t = max(0.0, (zHead - len - p.z));
    p.x += 0.08 * t * t * sin(ph * 0.5 - t * 2.0) * amp;
  }
#endif
#ifdef MODE_FLIPPER
  undulate(p, n, ph, amp);
  int k = int(part + 0.5) - 1;
  if (k >= 0 && k < 4) {
    vec3 h = hinge[k].xyz;
    vec3 out_ = reach[k].xyz;
    float wgt = smoothstep(-0.01, abs(reach[k].w), dot(position - h, out_));
    float a = axis[k].w * sin(ph + hinge[k].w) * amp * wgt;
    // Twist (feathering) about the flipper's own length, a quarter stroke ahead; mirrored on the left.
    float tw = sign(reach[k].w) * 0.55 * axis[k].w * cos(ph + hinge[k].w) * amp * wgt;
    vec3 q = p - h;
    q = turn(q, out_, tw);
    n = turn(n, out_, tw);
    q = turn(q, axis[k].xyz, a);
    n = turn(n, axis[k].xyz, a);
    p = h + q;
  }
#endif
#ifdef MODE_STILL
  // Holding on: the body sways with the water, the little back fin flutters.
  float sway = 0.03 * sin(time * 0.9 + w4[3].x * 3.0);
  p.x += sway * (p.y - 0.0);
  if (part > 0.5) p.x += 0.0015 * sin(ph * 6.2831853 + p.y * 120.0);
#endif
  vec4 wp = w4 * vec4(p, 1.0);
  vP = wp.xyz;
  vN = normalize(mat3(w4) * n);
  gl_Position = viewProjection * wp;
}`;

const FRAGMENT = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vQ;
varying vec3 vM;
uniform float len;
uniform float zHead;
uniform vec3 tint;
${COMMON}

vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }
vec3 hex(float h) { return srgb(floor(h / 65536.0) / 255.0, mod(floor(h / 256.0), 256.0) / 255.0, mod(h, 256.0) / 255.0); }
/** Countershading: dark back, pale belly, over a soft line low on the flank. */
vec3 counter(vec3 back, vec3 belly, float line, float soft) {
  return mix(belly, back, smoothstep(line - soft, line + soft, vM.y));
}
/** Spots on a grid that wobbles, in the body's own coordinates: 1 inside a spot. */
float spots(vec2 q, float pitch, float r) {
  vec2 g = q / pitch;
  vec2 i = floor(g), f = fract(g) - 0.5;
  vec2 o = vec2(hash(i), hash(i + 7.1)) - 0.5;
  float d = length(f - o * 0.45);
  float rr = r * (0.75 + 0.5 * hash(i + 3.3));
  float aa = fwidth(d) * 1.2 + 0.002;
  return 1.0 - smoothstep(rr - aa, rr + aa, d);
}

vec3 pattern(vec3 q, float s) {
  vec3 c = vec3(0.5);
  float mottle = noise(q.xz * 6.0 + q.y * 3.0) * 0.5 + noise(q.zy * 23.0) * 0.5;
#ifdef SP_HAMMERHEAD
  c = counter(hex(8292463.0) * (0.9 + 0.2 * mottle), hex(15263459.0), -0.02 * len, 0.02 * len);
  // Dusky tips under the pectorals and on the lower lobe of the tail.
  c *= 1.0 - 0.35 * smoothstep(0.08 * len, 0.13 * len, abs(q.x)) * step(vM.y, 0.0);
#endif
#ifdef SP_WHALESHARK
  vec3 back = hex(3954791.0) * (0.85 + 0.25 * mottle);
  c = counter(back, hex(14738907.0), -0.06 * len, 0.03 * len);
  // A checkerboard of pale spots between pale lines: rows of spots, lines along and across the flank.
  float along = q.z, round_ = atan(q.x, q.y + 0.08 * len) * 0.32 * len;
  float sp = spots(vec2(along, round_), 0.085 * len * 0.62, 0.16);
  float lines = 1.0 - smoothstep(0.004 * len, 0.006 * len, abs(fract(round_ / (0.035 * len)) - 0.5) * 0.035 * len);
  float bars = 1.0 - smoothstep(0.004 * len, 0.007 * len, abs(fract(along / (0.05 * len)) - 0.5) * 0.05 * len);
  float onBack = smoothstep(-0.03 * len, 0.02 * len, vM.y + 0.3);
  float head = smoothstep(zHead - 0.22 * len, zHead - 0.30 * len, q.z);
  float pale = max(sp, max(lines * 0.8, bars * 0.7) * head) * onBack * smoothstep(-0.2, 0.2, vM.y + 0.15);
  float small = spots(vec2(along, round_) * 2.8, 0.085 * len * 0.62, 0.17) * (1.0 - head) * onBack;
  c = mix(c, hex(13751002.0), clamp(max(pale, small * 0.85), 0.0, 1.0) * step(-0.04 * len, q.y));
#endif
#ifdef SP_GALAPAGOS
  c = counter(hex(7039592.0) * (0.92 + 0.16 * mottle), hex(15921390.0), -0.035 * len, 0.012 * len);
  // A pale band runs back along the flank, over the pelvic fins.
  float band = smoothstep(0.02, 0.0, abs(vM.y + 0.15)) * smoothstep(zHead - 0.4 * len, zHead - 0.6 * len, q.z) * smoothstep(zHead - 0.85 * len, zHead - 0.7 * len, q.z);
  c = mix(c, hex(12500670.0), band * 0.5);
#endif
#ifdef SP_WHITETIP
  vec3 back = hex(7368816.0) * (0.92 + 0.16 * mottle);
  c = counter(back, hex(15461355.0), -0.03 * len, 0.015 * len);
  c *= 1.0 - 0.45 * spots(vec2(q.z, q.y + q.x * 0.5) * 1.0, 0.035 * len, 0.18) * step(-0.01 * len, q.y);
  // The white tips: the top of the first dorsal and of the upper tail lobe.
  float tip = smoothstep(0.075 * len, 0.095 * len, q.y) + smoothstep(zHead - 0.95 * len, zHead - 0.99 * len, q.z) * step(0.02 * len, q.y);
  c = mix(c, hex(16251388.0), clamp(tip, 0.0, 1.0));
#endif
#ifdef SP_TURTLE
  float shell = smoothstep(-0.02, 0.06, vM.y) * step(0.0, q.y - 0.02 * len);
  vec3 scute = mix(hex(3815472.0), hex(6973748.0), smoothstep(0.3, 0.8, noise(q.xz * 9.0)));
  // Streaks radiating on each scute.
  float ray = 0.5 + 0.5 * sin(atan(fract(q.x * 4.5) - 0.5, fract(q.z * 3.6) - 0.5) * 9.0);
  scute *= 0.8 + 0.35 * ray * noise(q.xz * 30.0);
  float seams = smoothstep(0.012, 0.0, min(abs(fract(q.x * 4.5 + 0.5) - 0.5) / 4.5, abs(fract(q.z * 3.6 + 0.5) - 0.5) / 3.6));
  scute *= 1.0 - 0.45 * seams;
  vec3 skin = mix(hex(4210238.0), hex(9408399.0), smoothstep(0.0, -0.5, vM.y)) * (0.85 + 0.3 * noise(q.xz * 40.0));
  vec3 plastron = hex(12171705.0);
  c = mix(mix(skin, plastron, smoothstep(-0.2, -0.7, vM.y) * step(abs(q.x), 0.3 * len)), scute, shell);
#endif
#ifdef SP_SEALION
  c = counter(hex(5260842.0) * (0.9 + 0.2 * mottle), hex(9073732.0), -0.1 * len, 0.06 * len);
  c *= 0.85 + 0.15 * smoothstep(zHead - 0.15 * len, zHead, q.z);
#endif
#ifdef SP_PENGUIN
  vec3 black = hex(2368548.0), white = hex(15724524.0);
  c = counter(black, white, -0.02 * len, 0.008 * len);
  // A white band from the eye round the face, and a black band over the chest.
  float head = smoothstep(zHead - 0.24 * len, zHead - 0.2 * len, q.z);
  float face = smoothstep(0.015, 0.0, abs(q.y - 0.05 * len + (zHead - q.z) * 0.15)) * head;
  float chest = smoothstep(0.012 * len, 0.0, abs(q.z - (zHead - 0.30 * len))) * step(vM.y, 0.0);
  c = mix(c, white, face);
  c = mix(c, black, chest);
#endif
#ifdef SP_EAGLERAY
  vec3 top = hex(2633521.0) * (0.85 + 0.3 * mottle);
  float on = smoothstep(-0.15, 0.15, vM.y);
  float ring = spots(q.xz, 0.075, 0.2);
  c = mix(hex(15724527.0), mix(top, hex(14672344.0), ring), on);
#endif
#ifdef SP_COWNOSE
  c = mix(hex(15327437.0), hex(10781540.0) * (0.85 + 0.3 * mottle), smoothstep(-0.15, 0.15, vM.y));
#endif
#ifdef SP_SEAHORSE
  c = mix(hex(13150278.0), hex(7690042.0), smoothstep(0.3, 0.7, noise(q.zy * 160.0))) * (0.8 + 0.4 * noise(q.xy * 400.0));
#endif
#ifdef SP_BARBERFISH
  c = mix(hex(15592148.0), hex(16303952.0), smoothstep(-0.2, 0.6, vM.y));
  float t = (zHead - q.z) / len;
  c = mix(c, hex(1315860.0), smoothstep(0.012, 0.0, abs(t - 0.13) - 0.035) * step(0.0, q.y));
  c = mix(c, hex(16634902.0), smoothstep(0.78, 0.82, t));
#endif
#ifdef SP_ANGELFISH
  float t = (zHead - q.z) / len;
  c = hex(3359058.0) * (0.85 + 0.3 * mottle);
  c = mix(c, hex(16119285.0), smoothstep(0.012, 0.0, abs(t - 0.36) - 0.015) * smoothstep(0.3 * len, 0.1 * len, abs(q.y)));
  c = mix(c, hex(16762388.0), smoothstep(0.82, 0.86, t));
  c = mix(c, hex(14714918.0), smoothstep(0.12, 0.06, t) * 0.6);
#endif
#ifdef SP_SURGEONFISH
  float t = (zHead - q.z) / len;
  c = hex(6514556.0) * (0.85 + 0.3 * mottle);
  c = mix(c, hex(16766243.0), smoothstep(0.83, 0.87, t));
  float plates = spots(vec2(q.z, q.y), 0.04 * len, 0.22) * smoothstep(0.62, 0.66, t) * smoothstep(0.84, 0.8, t);
  c = mix(c, hex(1381653.0), plates);
#endif
#ifdef SP_TREVALLY
  c = counter(hex(6847888.0), hex(14212331.0), 0.05 * len, 0.02 * len);
  c += 0.25 * pow(max(0.0, 1.0 - abs(vM.x)), 4.0) * vec3(0.6, 0.65, 0.7);
  c = mix(c, hex(13148716.0), smoothstep(0.85, 0.95, (zHead - q.z) / len) * 0.4);
#endif
#ifdef SP_SERGEANT
  float t = (zHead - q.z) / len;
  c = mix(hex(15067336.0), hex(15190853.0), smoothstep(-0.1, 0.5, vM.y));
  float bar = step(0.5, fract(t * 5.5 + 0.2)) * step(0.15, t) * step(t, 0.78) * smoothstep(-0.3 * len, 0.0, q.y);
  c = mix(c, hex(1710367.0), bar * 0.9);
#endif
#ifdef SP_CREOLEFISH
  c = mix(hex(13256754.0), hex(9381686.0), smoothstep(-0.2, 0.5, vM.y)) * (0.85 + 0.3 * mottle);
#endif
  return c * tint;
}

void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP);
  if (dot(n, v) < -0.2) n = -n;
  float s = clamp((zHead - vQ.z) / len, 0.0, 1.0);
  vec3 base = pattern(vQ, s);
  vec3 c = lit(base, n, vP);
  // Wet skin: a soft sheen toward the light, a dark rim at the edge.
  vec3 h = normalize(v + sunDir);
  c += sunColor * pow(max(dot(n, h), 0.0), 40.0) * 0.05 * exp(-absorb * max(surface - vP.y, 0.0));
  gl_FragColor = screen(through_(c, vP), 1.0);
}`;

let registered = false;
function register() {
  if (registered) return;
  registered = true;
  shader('galAnimal', VERTEX, FRAGMENT);
}

/**
 * Makes the materials and meshes for the animals of a place. `pack`: the loaded animals.bin; `look`: the place's water.
 */
export function createAnimals(scene, pack, look) {
  register();
  const materials = new Map();
  const geometry = new Map();
  const uniforms = ['phase', 'beat', 'bend', 'len', 'zHead', 'wave', 'flap', 'span', 'hinge', 'axis', 'reach', 'tint'];

  function material(species, instanced) {
    const key = `${species}${instanced ? ':school' : ''}`;
    if (materials.has(key)) return materials.get(key);
    const sp = SPECIES[species];
    const m = look.make('galAnimal', {
      attributes: ['position', 'normal', 'part', ...(instanced ? ['world0', 'world1', 'world2', 'world3', 'school'] : [])],
      uniforms,
      defines: [`#define MODE_${sp.mode.toUpperCase()}`, `#define SP_${species.toUpperCase()}`],
    });
    m.backFaceCulling = false;
    const e = pack.get(species).entry;
    const len = e.length ?? e.hi[2] - e.lo[2];
    m.setFloat('len', len);
    m.setFloat('zHead', e.hi[2]);
    m.setVector4('wave', vec4(sp.wave ?? [0, 0, 0, 1]));
    m.setFloat('flap', sp.flap ?? 0);
    m.setFloat('span', e.span ?? Math.max(-e.lo[0], e.hi[0]));
    // Flippers: hinge (xyz, phase offset), axis (xyz, amplitude in radians), reach (xyz direction, blend length).
    const hinges = e.hinges ?? [];
    const pad = (list, f) => [0, 1, 2, 3].flatMap((i) => (list[i] ? f(list[i]) : [0, 0, 0, 0]));
    m.setArray4('hinge', pad(hinges, (h) => [...h.at, h.offset ?? 0]));
    m.setArray4('axis', pad(hinges, (h) => [...h.axis, h.amp ?? 0]));
    m.setArray4('reach', pad(hinges, (h) => [...h.out, h.blend ?? 0.05]));
    m.setVector3('tint', new Vector3(1, 1, 1));
    m.setFloat('phase', 0);
    m.setFloat('beat', 1);
    m.setFloat('bend', 0);
    m.onBindObservable.add((mesh) => {
      const a = mesh.metadata?.animal;
      const fx = m.getEffect();
      if (!a || !fx) return;
      fx.setFloat('phase', a.phase);
      fx.setFloat('beat', a.beat);
      fx.setFloat('bend', a.bend);
      fx.setFloat3('tint', ...(a.tint ?? [1, 1, 1]));
    });
    materials.set(key, m);
    look.apply();
    return m;
  }

  function mesh(species, name) {
    let g = geometry.get(species);
    if (!g) {
      g = pack.get(species);
      geometry.set(species, g);
    }
    const m = new Mesh(name, scene);
    g.data.applyToMesh(m);
    m.setVerticesData('part', g.part, false, 1);
    m.isPickable = false;
    return m;
  }

  const all = [];

  /** One animal: a node you move about, and its stroke. `scale`: of its body as built. */
  function one(species, { name = species, scale = 1, tint = null, parent = null } = {}) {
    const sp = SPECIES[species];
    const node = new TransformNode(name, scene);
    node.parent = parent;
    const m = mesh(species, `${name}-body`);
    m.parent = node;
    m.scaling.setAll(scale);
    m.material = material(species, false);
    // The stroke carries it past its own box.
    m.alwaysSelectAsActiveMesh = true;
    const a = { species, node, mesh: m, phase: Math.random() * 6.28, beat: 1, bend: 0, tint, scale, hz: sp.hz, pace: 1 };
    m.metadata = { animal: a };
    all.push(a);
    return a;
  }

  /** Many of one kind, drawn at once: you move each through `set(i, position, heading, pitch, roll)`. */
  function school(species, count, { name = species, scale = 1, sizes = 0.12, parent = null } = {}) {
    const sp = SPECIES[species];
    const m = mesh(species, `${name}-school`);
    m.parent = parent;
    m.material = material(species, true);
    m.alwaysSelectAsActiveMesh = true;
    const matrices = new Float32Array(16 * count);
    const extra = new Float32Array(2 * count);
    const size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      extra[i * 2] = Math.random() * 6.28;
      extra[i * 2 + 1] = 0.8 + Math.random() * 0.4;
      size[i] = scale * (1 + (Math.random() * 2 - 1) * sizes);
      Matrix.IdentityToRef(tmp);
      tmp.copyToArray(matrices, i * 16);
    }
    m.thinInstanceSetBuffer('matrix', matrices, 16, false);
    m.thinInstanceRegisterAttribute('school', 2);
    m.thinInstanceSetBuffer('school', extra, 2, true);
    const a = { species, mesh: m, count, phase: 0, beat: 1, bend: 0, hz: sp.hz, size, tint: null };
    m.metadata = { animal: a };
    const q = new Quaternion();
    const scl = new Vector3();
    const pos = new Vector3();
    a.set = (i, p, heading, pitch = 0, roll = 0) => {
      Quaternion.FromEulerAnglesToRef(pitch, heading, roll, q);
      scl.setAll(size[i]);
      pos.copyFrom(p);
      Matrix.ComposeToRef(scl, q, pos, tmp);
      tmp.copyToArray(matrices, i * 16);
    };
    a.commit = () => m.thinInstanceBufferUpdated('matrix');
    all.push(a);
    return a;
  }

  /** Advances every stroke by dt seconds; `pace` (0 to 2) is how hard each one is swimming now. */
  function tick(dt) {
    for (const a of all) a.phase += dt * 6.2831853 * a.hz * (0.55 + 0.45 * (a.pace ?? 1));
  }

  return { one, school, tick, all, material };
}

const tmp = new Matrix();
const vec4 = (a) => new Vector4(a[0], a[1], a[2], a[3]);

/** Heading (about y) and pitch of a step from a to b, for an animal whose snout is +z. */
export function aim(node, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  node.rotation.y = Math.atan2(dx, dz);
  node.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
}

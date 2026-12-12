// The animals: their bodies from models/animals.bin (assets-src/galapagos/animals.py), how each one swims, and its
// colours. Bodies are in their own frame: metres, +z the snout, +y the back, the middle of the body at x = 0.
//
// Three strokes, all in the vertex shader so nothing is skinned on the CPU:
// - fish and sharks: a wave runs back along the body, growing toward the tail (side to side);
// - rays: the wings flap, the wave running back across them;
// - turtles, sea lions and penguins: the flippers turn about their roots (parts 1 to 4 of the mesh), with a little
//   twist on each stroke; the body may undulate a little as well.
// Colours are worked out in the fragment shader from where on the body a point is, so spots stay sharp up close.
import { Matrix, Mesh, Quaternion, RawTexture, Texture, TransformNode, Vector3, Vector4 } from '@babylonjs/core';
import { loadPack } from './pack.js';
import { REEF } from './reef.js';
import { SHARKS } from './sharks.js';
import { SWIMMERS } from './swimmers.js';
import { COMMON, REFRACTION, shader } from './water.js';

/**
 * How each one swims and looks. `wave`: the side-to-side amplitude along the body as a fraction of its length,
 * a0 + a1 s + a2 s² (s = 0 at the snout, 1 at the tail tip), and the wavelength in body lengths. `hz`: strokes a
 * second at cruising speed; `speed`: cruising speed in metres a second. Numbers: assets-src/galapagos/animals.md.
 */
export const SPECIES = {
  // Sharks: the snout yaws about 0.09 to 0.12 BL peak to peak and the tail 0.22 (wild Carcharhinus, Porter et al. 2020,
  // Kajiura et al. 2022), the least just behind the pectorals; adult hammerheads beat 0.42 to 0.50 Hz (Royer et al.
  // 2020), whitetips 0.89 Hz (Whitney et al. 2007), whale sharks 0.35 to 0.65 Hz at 4 to 7 m and slower when larger
  // (Meekan et al. 2015). animals.md A.1.4 to A.4.4.
  hammerhead: { mode: 'fish', wave: [0.045, -0.2, 0.265, 1.0], hz: 0.47, speed: 0.7 },
  whaleshark: { mode: 'fish', wave: [0.012, -0.05, 0.13, 1.1], hz: 0.28, speed: 0.9 },
  galapagos: { mode: 'fish', wave: [0.05, -0.21, 0.27, 1.0], hz: 0.6, speed: 0.75 },
  silky: { mode: 'fish', wave: [0.05, -0.21, 0.27, 1.0], hz: 0.65, speed: 0.8 },
  whitetip: { mode: 'fish', wave: [0.05, -0.2, 0.28, 0.9], hz: 0.85, speed: 0.55 },
  turtle: { mode: 'flipper', wave: [0, 0, 0, 1], hz: 0.26, speed: 0.4 },
  sealion: { mode: 'flipper', wave: [0.008, -0.02, 0.05, 1.2], hz: 0.9, speed: 2.0 },
  penguin: { mode: 'flipper', wave: [0, 0, 0, 1], hz: 2.2, speed: 1.6 },
  eagleray: { mode: 'ray', flap: 0.42, hz: 0.45, speed: 0.9 },
  // Cownose rays beat about 1 Hz (R. bonasus: Heine 1992, Rosenberger 2001, animals.md B.2); wild ones cruise a little slower.
  cownose: { mode: 'ray', flap: 0.3, hz: 0.85, speed: 0.6 },
  seahorse: { mode: 'still', hz: 9, speed: 0 },
  // Reef fish that swim on their pectorals (labriform, Fulton 2007): a small body wave, the fins rowing at the
  // stroke rate (pectoral beats of 1.2 to 2.1 Hz in deep-bodied perciforms, Gibb et al. 1994; faster when small).
  barberfish: { mode: 'fish', wave: [0.012, -0.04, 0.1, 0.9], hz: 2.4, speed: 0.25 },
  angelfish: { mode: 'fish', wave: [0.01, -0.035, 0.09, 0.9], hz: 1.8, speed: 0.3 },
  surgeonfish: { mode: 'fish', wave: [0.005, -0.028, 0.079, 0.95], hz: 1.85, speed: 0.4 },
  // Milling at about half a body length a second: 1.5 Hz (Hunter & Zweifel 1971 fit, animals.md B.3).
  trevally: { mode: 'fish', wave: [0.015, -0.07, 0.16, 1.05], hz: 1.5, speed: 0.33 },
  sergeant: { mode: 'fish', wave: [0.01, -0.03, 0.08, 0.9], hz: 2.6, speed: 0.3 },
  creolefish: { mode: 'fish', wave: [0.02, -0.06, 0.13, 0.9], hz: 3, speed: 0.3 },
  // A wrasse: rows with its pectorals, the tail kept for bursts (Walker & Westneat 1997).
  hogfish: { mode: 'fish', wave: [0.006, -0.02, 0.06, 1.0], hz: 1.6, speed: 0.35 },
  // In its crevice: the head and front third out, the jaw opening and closing as it breathes (FishBase: "constantly
  // opens and closes its mouth", for breathing). About one breath every two and a half seconds.
  moray: { mode: 'lurk', hz: 0.4, speed: 0 },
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
uniform vec3 eye;
${REFRACTION}
varying vec3 vP;
varying vec3 vN;
varying vec3 vQ;
varying vec3 vM;
varying float vPart;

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
  vPart = part;
#ifdef SP_SURGEONFISH
  if (part==4. || part==5.) {
    float side = part==4. ? 1. : -1.;
    vec3 pivot = len*vec3(side*.062,.040,.265);
    float stroke = smoothstep(.0,.13,(pivot.z-p.z)/len);
    vec3 k = vec3(0.,1.,0.);
    float angle = -side*stroke*(.23+.33*sin(ph));
    p = pivot + turn(p-pivot,k,angle);
    n = turn(n,k,angle);
  }
#endif
#ifdef MODE_FISH
  // Pectoral rowing (reef.py): the fins swing out from the flank about their bases and back, in time with the
  // stroke; parts 4 and 5 with a hinge each (none for the species that only steer with them).
  if (part > 3.5 && part < 5.5) {
    int k = int(part + 0.5) - 4;
    if (axis[k].w > 0.0) {
      vec3 h = hinge[k].xyz;
      float wgt = smoothstep(0.0, abs(reach[k].w), dot(position - h, reach[k].xyz));
      float a = axis[k].w * (0.5 + 0.5 * sin(ph + hinge[k].w)) * wgt;
      p = h + turn(p - h, axis[k].xyz, a);
      n = turn(n, axis[k].xyz, a);
    }
  }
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
#ifdef SP_TURTLE
  // A quick power stroke, a longer recovery and a pause at full extension.
  ph += .39*sin(ph);
  if (part>=6.) {
    float look = (.048*sin(ph*.49)+.035)*smoothstep(.24,.375,p.z/len);
    vec3 pivot = len*vec3(0.,0.,.284);
    p = pivot + turn(p-pivot,vec3(1,0,0),look);
    n = turn(n,vec3(1,0,0),look);
  }
#endif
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
#ifdef SP_TURTLE
    if (k<2) {
      float sweep = sign(h.x)*(.11-.29*cos(ph))*amp*wgt;
      q = turn(q,vec3(0,1,0),sweep);
      n = turn(n,vec3(0,1,0),sweep);
    }
#endif
    p = h + q;
  }
#endif
#ifdef MODE_LURK
  {
    // A moray in its hole (reef.py): the front third, out of the rock, sways and nods slowly; the lower jaw (part 8)
    // drops open about its hinge and closes with each breath, the throat swelling a little behind it.
    float sl = clamp((zHead - p.z) / len, 0.0, 1.0);
    float outside = 1.0 - smoothstep(0.12, 0.38, sl);
    float tt = time * 0.45 + w4[3].x * 1.7;
    float g = 0.5 + 0.5 * sin(ph + hinge[0].w);
    g = g * g * (3.0 - 2.0 * g);
    if (part > 7.5 && part < 8.5) {
      vec3 h = hinge[0].xyz;
      float a = axis[0].w * g * amp;
      p = h + turn(p - h, axis[0].xyz, a);
      n = turn(n, axis[0].xyz, a);
    }
    p.y -= len * 0.004 * g * smoothstep(0.06, 0.09, sl) * (1.0 - smoothstep(0.12, 0.2, sl)) * step(p.y, 0.0);
    p.x += len * 0.012 * outside * outside * sin(tt);
    p.y += len * 0.006 * outside * outside * sin(tt * 0.7 + 1.3);
  }
#endif
#ifdef MODE_STILL
  // Holding on: the body sways with the water, the little back fin flutters.
  float sway = 0.03 * sin(time * 0.9 + w4[3].x * 3.0);
  p.x += sway * (p.y - 0.0);
  if (part > 0.5) p.x += 0.0015 * sin(ph * 6.2831853 + p.y * 120.0);
#endif
  vec4 wp = w4 * vec4(p, 1.0);
#ifdef SP_SEALION
  // Whiskers (part 5) are a few millimetres thick: drawn only near enough to be wider than a pixel, and drawn back
  // into the muzzle further off, so they never shimmer.
  if (part > 4.5) {
    float near_ = smoothstep(2.4, 1.4, length(eye - wp.xyz));
    vec3 pad = vec3(0.0, -0.01 * len, zHead - 0.03 * len);
    wp = w4 * vec4(pad + (p - pad) * near_, 1.0);
  }
#endif
  vP = wp.xyz;
  vN = normalize(mat3(w4) * n);
  gl_Position = viewProjection * apparent(wp);
}`;

const FRAGMENT = `
varying vec3 vP;
varying vec3 vN;
varying vec3 vQ;
varying vec3 vM;
varying float vPart;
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
float spots(vec2 q, float pitch, float r, float footprint) {
  vec2 g = q / pitch;
  vec2 i = floor(g), f = fract(g) - 0.5;
  vec2 o = vec2(hash(i), hash(i + 7.1)) - 0.5;
  float d = length(f - o * 0.45);
  float rr = r * (0.75 + 0.5 * hash(i + 3.3));
  // Derivatives across fract() seams or inside the adaptive sampling
  // branch are unstable. Use the continuous body-space pixel width.
  float width = footprint / pitch;
  float aa = min(0.25, 0.5 * width) + 0.002;
  return mix(1.0 - smoothstep(rr - aa, rr + aa, d), 3.14 * r * r, smoothstep(0.2, 0.65, width));
}

${SWIMMERS}
${REEF}
${SHARKS}
vec3 pattern(vec3 q, float s, float footprint) {
  vec3 c = vec3(0.5);
  float mottle = noise(q.xz * 6.0 + q.y * 3.0) * 0.5 + noise(q.zy * 23.0) * 0.5;
#ifdef SHARK
  c = sharkSkin(q, s, footprint);
#endif
#ifdef RAY
  c = raySkin(q, s, footprint);
#endif
#ifdef SP_SEALION
  {
    // Wet adult female (animals.md 2.3): back #463a30 to a tan throat and belly #8a6e52, the fur streaked along the
    // body; muzzle and the ring round the eye paler; black flippers, nose and eyes; pale whiskers.
    float t = (zHead - q.z) / len;
    float streak = noise(vec2(q.z * 9.0, atan(q.x, q.y) * 6.0)) * 0.5 + noise(vec2(q.z * 30.0, atan(q.x, q.y) * 22.0)) * 0.5;
    vec3 back = hex(4602416.0) * (0.85 + 0.25 * streak);
    vec3 belly = hex(9072210.0) * (0.9 + 0.15 * streak);
    c = counter(back, belly, -0.35, 0.35);
    // Paler on the head and neck, darker toward the rump.
    c *= 0.88 + 0.22 * smoothstep(0.45, 0.12, t);
    vec3 tan_ = hex(10651230.0);
    float muzzle = smoothstep(0.065, 0.035, t);
    c = mix(c, tan_ * (0.9 + 0.2 * streak), muzzle * 0.8);
    // The eyes: large and dark, set high on the side of the head; a paler ring round each.
    vec3 E = vec3(sign(q.x) * 0.029 * len, 0.020 * len, zHead - 0.072 * len);
    float de = length(q - E) / len;
    c = mix(c, tan_, smoothstep(0.02, 0.012, de) * 0.3);
    c = mix(c, hex(1315860.0), smoothstep(0.0108, 0.0098, de));
    // A wet glint, up and forward on each eye.
    c = mix(c, vec3(0.75), smoothstep(0.0028, 0.0018, length(q - E - vec3(sign(q.x) * 0.004, 0.004, 0.004) * len) / len));
    // Nose pad and nostrils, and the line of the mouth along the muzzle's side.
    c = mix(c, hex(2763042.0), smoothstep(0.018, 0.01, t) * smoothstep(-0.016 * len, -0.004 * len, q.y));
    float mouth = smoothstep(0.0025 * len, 0.0, abs(q.y + 0.014 * len + 0.06 * (t - 0.02) * len)) * step(t, 0.055) * step(0.008, t);
    c = mix(c, hex(2104348.0), mouth);
    // Whisker pads: rows of dark pores.
    float pores = spots(vec2(q.z, q.y) * 1.0, 0.007 * len, 0.18, footprint) * smoothstep(0.012, 0.02, t) * smoothstep(0.05, 0.04, t) * step(q.y, 0.004 * len) * step(-0.02 * len, q.y);
    c *= 1.0 - 0.4 * pores;
    // Ears: dark.
    // Ears: the little pinnae stand out from the head's side; a shade darker.
    float ear = smoothstep(0.035 * len, 0.040 * len, abs(q.x)) * smoothstep(0.108, 0.116, t) * smoothstep(0.15, 0.14, t) * smoothstep(0.008 * len, 0.016 * len, q.y);
    c *= 1.0 - 0.35 * ear;
    float part_ = floor(vPart + 0.5);
    if (part_ > 0.5 && part_ < 4.5) c = hex(3025447.0) * (0.85 + 0.25 * noise(q.xz * 40.0));
    if (part_ > 4.5) c = hex(15789280.0);
  }
#endif
#ifdef SP_PENGUIN
  vec3 black = hex(2368548.0), white = hex(15724524.0);
  c = counter(black, white, -0.02 * len, 0.008 * len);
  // A white band from the eye round the face, and a black band over the chest.
  // The stripe starts over the beak's base, passes above and behind the eye and curves down to the throat.
  float sh = (zHead - q.z) / len;
  float head = smoothstep(0.085, 0.1, sh) * (1.0 - smoothstep(0.22, 0.25, sh));
  float face = smoothstep(0.009 * len + footprint, 0.0, abs(q.y - (0.07 - 0.45 * (sh - 0.1)) * len)) * head;
  float chest = smoothstep(0.012 * len, 0.0, abs(q.z - (zHead - 0.30 * len))) * step(vM.y, 0.0);
  c = mix(c, white, face);
  c = mix(c, black, chest);
#endif
#ifdef SP_SEAHORSE
  // The orange-ochre morph (animals.md C.1: trunk #c07040 to #c54d25, head shaded #965a27), darker saddles, and the
  // fine white specks of its papillae.
  // Specks in 3D, not along one axis (on the flanks they drew out into white dashes): mostly dark freckles, a few
  // pale ones (Ilyes, Alcala), both fading to the trunk's colour before they get under a pixel.
  c = mix(hex(12611648.0), hex(9853479.0), smoothstep(0.3, 0.7, noise(q.zy * 160.0)));
  float fn = noise3(q * 900.0);
  float kf = 1.0 - smoothstep(0.18, 0.6, footprint * 900.0);
  c *= 1.0 - 0.35 * kf * smoothstep(0.62, 0.8, fn);
  c = mix(c, hex(15526360.0), 0.45 * kf * smoothstep(0.86, 0.95, 1.0 - fn));
#endif
#ifdef SP_BARBERFISH
  c = barberfish(q / len, s, footprint / len);
#endif
#ifdef SP_ANGELFISH
  c = angelfish(q / len, s, footprint / len);
#endif
#ifdef SP_TREVALLY
  c = trevally(q / len, s, footprint / len);
#endif
#ifdef SP_SERGEANT
  c = sergeant(q / len, s, footprint / len);
#endif
#ifdef SP_CREOLEFISH
  c = creolefish(q / len, s, footprint / len);
#endif
#ifdef SP_HOGFISH
  c = hogfish(q / len, s, footprint / len);
#endif
#ifdef SP_MORAY
  c = moray(q / len, s, footprint / len);
#endif
  return c * tint;
}

void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP);
  if (dot(n, v) < -0.2) n = -n;
  float s = clamp((zHead - vQ.z) / len, 0.0, 1.0);
  // Spots, bars and lines a few millimetres wide fall under a pixel a few metres off, and sparkle as the head moves:
  // there the pattern is averaged over the pixel's footprint (four samples a third of a pixel out).
  vec3 dx = dFdx(vQ), dy = dFdy(vQ);
  float footprint = max(length(dx), length(dy));
  float foot = footprint / len;
#ifdef SP_TURTLE
  vec3 base = greenTurtle(vQ/len,s,foot)*tint;
#elif defined(SP_SURGEONFISH)
  vec3 base = yellowtail(vQ/len,s,foot)*tint;
#elif defined(SHARK) || defined(RAY)
  // Every marking here is box-filtered over the footprint already (sharks.js), so one sample is enough.
  vec3 base = pattern(vQ, s, footprint);
#else
  vec3 base = pattern(vQ, s, footprint);
#ifndef FAR
  if (foot > 0.001) {
    vec3 a = 0.33 * (dx + dy), b = 0.33 * (dx - dy);
    vec3 filtered = 0.25 * (pattern(vQ + a, s, footprint) + pattern(vQ - a, s, footprint)
                          + pattern(vQ + b, s, footprint) + pattern(vQ - b, s, footprint));
    base = mix(base, filtered, smoothstep(0.001, 0.003, foot));
  }
#endif
#endif
  // Fine, body-locked mottling dissolves before the markings get subpixel.
#ifdef FAR
  float skin = 0.0;
#else
  float skin = (noise3(vQ * 48.0) - 0.5) * (1.0 - smoothstep(0.003, 0.012, foot * len));
#endif
#if defined(SHARK) || defined(RAY)
  // The underside of a big animal is in its own shadow: little light comes up from below at depth, so a white belly
  // reads pale grey-blue, never as a glowing band (refs hh_cabo02, gs_revilla).
  base *= mix(0.78, 1.0, smoothstep(-0.9, 0.25, n.y));
  // Skin texture: the denticles' faint grain near, gone before it could sparkle.
  skin *= 0.55;
#endif
  vec3 c = lit(base * (1.0 + 0.24 * skin), n, vP);
  c += waterUp * 0.052 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0) * max(0.0, n.y);
  // Wet skin: a soft sheen toward the light, a dark rim at the edge.
  vec3 h = normalize(v + sunDir);
#if defined(SHARK) || defined(RAY)
  // Highlights widen with how fast the normal turns across the pixel, so a sharp one never lands on and off a pixel
  // as the head moves (notes on flicker: spread()).
  float spread = 0.5 * (length(dFdx(n)) + length(dFdy(n)));
  float rough = sqrt(2.0 / 42.0) + spread;
  float p40 = max(2.0 / (rough * rough) - 2.0, 1.0);
  c += sunColor * pow(max(dot(n, h), 0.0), p40) * 0.05 * (p40 / 40.0) * exp(-absorb * max(surface - vP.y, 0.0));
#else
  c += sunColor * pow(max(dot(n, h), 0.0), 40.0) * 0.05 * exp(-absorb * max(surface - vP.y, 0.0));
#endif
#if defined(SP_TURTLE) || defined(SP_SURGEONFISH)
  if (vPart>6.5) c += .46*waterUp*pow(max(dot(n,h),0.),58.);
#endif
#if defined(SHARK) || defined(RAY)
  {
    // Denticles give sharks a satin sheen, broad and soft; the eye a wet glint, as wide as the pixel needs it to be.
    float deep = exp(-absorb.g * max(surface - vP.y, 0.0));
    c += (sunColor * 0.5 + waterUp * 0.5) * pow(max(dot(n, h), 0.0), 9.0) * 0.045 * deep;
    float r2 = sqrt(2.0 / 62.0) + spread + footprint / max(eyeSize(), 1e-4) * 0.3;
    float pe = max(2.0 / (r2 * r2) - 2.0, 1.0);
    c += (sunColor * 0.6 + waterUp) * pow(max(dot(n, h), 0.0), pe) * 0.3 * (pe / 60.0) * eyeMask * deep;
  }
#endif
  gl_FragColor = screen(through_(c, vP), 1.0);
}`;

let registered = false;
function register() {
  if (registered) return;
  registered = true;
  shader('galAnimal', VERTEX, FRAGMENT);
}

// Start both transfers together and share one GPU texture between sites.
// If the image is unavailable, keep the turtles visible with olive shells.
export async function loadAnimals(scene, base, onProgress) {
  const texture = new Promise(resolve => {
    const map = new Texture(base + 'carapace.webp', scene, false, false, Texture.TRILINEAR_SAMPLINGMODE,
      () => resolve(map),
      () => resolve(RawTexture.CreateRGBATexture(new Uint8Array([101,83,61,255]), 1, 1, scene)));
    map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE;
  });
  const [pack, carapace] = await Promise.all([loadPack(base + 'animals.bin', onProgress), texture]);
  return { ...pack, carapace };
}

/**
 * Makes the materials and meshes for the animals of a place. `pack`: the loaded animals.bin; `look`: the place's water.
 */
export function createAnimals(scene, pack, look) {
  register();
  const materials = new Map();
  const geometry = new Map();
  const uniforms = ['phase', 'beat', 'bend', 'len', 'zHead', 'wave', 'flap', 'span', 'hinge', 'axis', 'reach', 'tint', 'eyeAt', 'gills', 'mouthAt'];

  function material(species, instanced, far = false) {
    const key = `${species}${instanced ? ':school' : ''}${far ? ':far' : ''}`;
    if (materials.has(key)) return materials.get(key);
    const sp = SPECIES[species];
    const m = look.make('galAnimal', {
      attributes: ['position', 'normal', 'part', ...(instanced ? ['world0', 'world1', 'world2', 'world3', 'school'] : [])],
      samplers: species === 'turtle' ? ['carapace'] : [],
      uniforms,
      defines: [`#define MODE_${sp.mode.toUpperCase()}`, `#define SP_${species.toUpperCase()}`, ...(far ? ['#define FAR'] : [])],
    });
    if (species === 'turtle') m.setTexture('carapace', pack.carapace);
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
    // Sharks: where the eye, gill slits and mouth are (animals.py marks()).
    const mk = e.marks ?? {};
    m.setVector4('eyeAt', vec4(mk.eye ?? [0, 0, 0, 0]));
    m.setVector4('gills', vec4(mk.gills ?? [0, 0, 0, 1]));
    m.setVector4('mouthAt', vec4(mk.mouth ?? [0, 0, 1, 0]));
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

  /**
   * Many of one kind, drawn at once: you move each through `set(i, position, heading, pitch, roll)`, then `commit()`.
   * Members further off than about 25 body lengths are drawn with the far body (`<species>.lo`, where the pack has one)
   * and a cheaper skin: they are a few dozen pixels there, and hundreds of full bodies cost the Quest more than
   * anything else in the sea. Small schools without a far body are drawn whole.
   */
  function school(species, count, { name = species, scale = 1, sizes = 0.12, parent = null } = {}) {
    const sp = SPECIES[species];
    const lo = pack.names.includes(species + '.lo');
    const lod = lo || count > 24;
    const make = (geo, label, isFar = false) => {
      const m = mesh(geo, label);
      m.parent = parent;
      m.material = material(species, true, isFar);
      m.alwaysSelectAsActiveMesh = true;
      return m;
    };
    const m = make(species, `${name}-school`);
    const far = lod ? make(lo ? species + '.lo' : species, `${name}-school-far`, true) : null;
    // Every member's own matrix and stroke (phase, strength), then what each mesh draws this frame.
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
    const buffers = (target) => {
      const mat = lod ? new Float32Array(16 * count) : matrices;
      const ex = lod ? new Float32Array(2 * count) : extra;
      if (lod) { mat.set(matrices); ex.set(extra); }
      target.thinInstanceSetBuffer('matrix', mat, 16, false);
      target.thinInstanceRegisterAttribute('school', 2);
      target.thinInstanceSetBuffer('school', ex, 2, !lod);
      return { mat, ex };
    };
    const nearBuf = buffers(m);
    const farBuf = far ? buffers(far) : null;
    if (far) far.thinInstanceCount = 0;
    const a = { species, mesh: m, far, count, phase: 0, beat: 1, bend: 0, hz: sp.hz, size, tint: null };
    m.metadata = { animal: a };
    if (far) far.metadata = { animal: a };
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
    const e = pack.get(species).entry;
    const reach = Math.min(16, Math.max(4, 18 * (e.length ?? e.hi[2] - e.lo[2]) * scale));
    const eye = new Vector3();
    a.commit = () => {
      if (!far) return m.thinInstanceBufferUpdated('matrix');
      const cam = scene.activeCamera;
      if (cam) eye.copyFrom(cam.globalPosition);
      if (parent) Vector3.TransformCoordinatesToRef(eye, parent.getWorldMatrix().clone().invert(), eye);
      let n = 0, f = 0;
      const r2 = reach * reach;
      for (let i = 0; i < count; i++) {
        const o = i * 16;
        const dx = matrices[o + 12] - eye.x, dy = matrices[o + 13] - eye.y, dz = matrices[o + 14] - eye.z;
        const into = dx * dx + dy * dy + dz * dz < r2 ? nearBuf : farBuf;
        const k = into === nearBuf ? n++ : f++;
        into.mat.set(matrices.subarray(o, o + 16), k * 16);
        into.ex[k * 2] = extra[i * 2];
        into.ex[k * 2 + 1] = extra[i * 2 + 1];
      }
      m.thinInstanceCount = n;
      far.thinInstanceCount = f;
      m.thinInstanceBufferUpdated('matrix');
      m.thinInstanceBufferUpdated('school');
      far.thinInstanceBufferUpdated('matrix');
      far.thinInstanceBufferUpdated('school');
    };
    all.push(a);
    return a;
  }

  /** Advances every stroke by dt seconds; `pace` (0 to 2) is how hard each one is swimming now. */
  function tick(dt) {
    for (const a of all) a.phase += dt * 6.2831853 * a.hz * (0.55 + 0.45 * (a.pace ?? 1));
  }

  /** The built body's numbers (length, bounds), how it swims and how fast: for keeping animals apart. */
  const entry = (species) => pack.get(species).entry;
  const mode = (species) => SPECIES[species].mode;
  const speed = (species) => SPECIES[species].speed ?? 0.5;

  /** Whether this pack has a body for the species (new ones may not be built yet). */
  const has = (species) => !!SPECIES[species] && pack.names.includes(species);

  return { one, school, tick, all, material, entry, mode, speed, has };
}

const tmp = new Matrix();
const vec4 = (a) => new Vector4(a[0], a[1], a[2], a[3]);

/** Heading (about y) and pitch of a step from a to b, for an animal whose snout is +z. */
export function aim(node, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  node.rotation.y = Math.atan2(dx, dz);
  node.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
}

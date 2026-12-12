// The plants' surface: one shader for the candelabra cactus, the prickly pear and the mangroves, each vertex saying
// which it is (`kind`) and where on its stem it lies (`uv`: x round the stem, 0 to 1; y along it in metres), so the
// ribs and areoles of a cactus land exactly where its own geometry says and stay sharp up close.
import { COMMON, REFRACTION, shader } from './water.js';

/** What each vertex is (the `kind` attribute). */
export const KIND = { stem: 0, pad: 1, bark: 2, root: 3, leaves: 4, rock: 5, fruit: 6, scrub: 7 };

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute float kind;
uniform mat4 world;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform float time;
${REFRACTION}
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying float vKind;
void main() {
  vec4 w = world * vec4(position, 1.0);
  // Leaves stir a little in the breeze.
  if (kind > 3.5 && kind < 4.5) w.xyz += 0.012 * vec3(sin(time * 1.3 + w.z * 2.1), 0.0, cos(time * 1.1 + w.x * 1.7));
  vP = w.xyz;
  vN = normalize(mat3(world) * normal);
  vUV = uv;
  vKind = kind;
  gl_Position = viewProjection * apparent(w);
}`;

const FRAGMENT = `
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying float vKind;
${COMMON}
vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
vec3 hex(float h) { return srgb(vec3(floor(h / 65536.0), mod(floor(h / 256.0), 256.0), mod(h, 256.0)) / 255.0); }

/** How much of a pattern with coordinate x to keep: 1 while a cycle spans a few pixels, 0 once it nears one (a head
 * never holds still, and finer detail lands on a different pixel every frame: notes on flicker). */
float keep(float x) { return 1.0 - smoothstep(0.18, 0.45, fwidth(x)); }
float keep2(vec2 x) { vec2 w = fwidth(x); return 1.0 - smoothstep(0.18, 0.45, max(w.x, w.y)); }
float keep3(vec3 x) { vec3 w = fwidth(x); return 1.0 - smoothstep(0.18, 0.45, max(w.x, max(w.y, w.z))); }

/** The normal tilted by a height field h over the surface (from screen derivatives). */
vec3 bumped(vec3 n, vec3 p, float h, float k) {
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - k * g);
}

void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(eye - vP);
  if (dot(n, v) < 0.0) n = -n;
  float far = length(vP - eye);
  float near_ = exp(-far * 0.12);
  float k = floor(vKind + 0.5);
  vec3 base;
  if (k < 0.5) {
    // Candelabra stem: STEM_RIBS ribs round it, each a rounded crest with a narrow groove between; areoles of grey
    // felt and spines every AREOLE m along each crest.
    float a = vUV.x * STEM_RIBS;
    float ribs = keep(a);
    float crest = mix(0.62, 1.0 - abs(fract(a) - 0.5) * 2.0, ribs);
    float h = pow(crest, 0.6) * 0.012;
    n = bumped(n, vP, h, near_ * ribs * smoothstep(0.1, 0.3, dot(n, v)));
    base = mix(hex(STEM_GROOVE), hex(STEM_CREST), smoothstep(0.2, 0.9, crest));
    base *= 1.0 + 0.3 * (noise(vec2(vUV.x * 40.0, vUV.y * 3.0)) - 0.5) * keep(vUV.x * 40.0);
    // Old joints go grey, low down and a joint at a time: green young joints above (photos at Cabo Rosa).
    float joint = floor(vUV.y / SEGMENT);
    float old = step(hash(vec2(joint, floor(vUV.y * 0.0 + vP.x * 3.0 + vP.z * 7.0))), smoothstep(2.2, 0.4, vUV.y));
    base = mix(base, hex(STEM_OLD) * (1.0 + 0.3 * (noise(vec2(vUV.x * 30.0, vUV.y * 6.0)) - 0.5) * keep(vUV.x * 30.0)), old * 0.85);
    vec2 g = vec2(fract(a) - 0.5, fract(vUV.y / AREOLE + floor(a) * 0.5) - 0.5);
    float areole = 1.0 - smoothstep(0.12, 0.2, length(g * vec2(1.0, 1.2)));
    // Too small to see, the felt and spines are just a paler sheen on the crests.
    float aw = min(ribs, keep(vUV.y / AREOLE));
    areole = mix(0.06, areole, aw);
    base = mix(base, hex(SPINE), areole * near_ * mix(0.7, smoothstep(0.6, 1.0, crest), aw));
  } else if (k < 1.5) {
    // Prickly pear pad: matt green with areoles in a diamond lattice, each with yellow spines.
    vec2 g = vUV * PAD_AREOLES;
    g.x += 0.5 * floor(g.y);
    vec2 f = fract(g) - 0.5;
    float areole = mix(0.05, 1.0 - smoothstep(0.08, 0.16, length(f)), keep2(g));
    base = hex(PAD) * (0.85 + 0.3 * noise(vUV * 12.0));
    base = mix(base, hex(PAD_SPINE), areole * near_);
  } else if (k < 2.5) {
    // Opuntia trunk: reddish-brown bark in flaking plates.
    float plate = noise(vec2(vUV.x * 12.0, vUV.y * 5.0));
    base = mix(hex(BARK_DARK), hex(BARK), smoothstep(0.35, 0.65, plate));
  } else if (k < 3.5) {
    // Mangrove stems and prop roots: grey-brown bark with fine lenticels; under water a furry skin of olive algae, and
    // patches of orange and red sponge and pale oysters and barnacles near the surface.
    vec2 s = vec2(vUV.x * 0.15, vUV.y);
    base = hex(ROOT) * (1.0 + 0.4 * (noise(s * vec2(60.0, 9.0)) - 0.5) * keep2(s * vec2(60.0, 9.0)));
    float wet = smoothstep(0.12, -0.08, vP.y - surface);
    vec3 algae = hex(ROOT_WET) * (1.0 + 0.5 * (noise(s * 70.0) - 0.5) * keep2(s * 70.0)) * (0.85 + 0.3 * noise(vP.xz * 3.0 + vP.y));
    base = mix(base, algae, wet);
    // Soft-edged by the pixel's footprint, so the patches don't twinkle as the head moves.
    float ws = fwidth(noise(s * 16.0 + 3.0)) * 1.5;
    float sponge = smoothstep(0.78 - ws, 0.82 + ws, noise(s * 16.0 + 3.0)) * wet * keep2(s * 16.0);
    base = mix(base, mix(hex(11815225.0), hex(9132841.0), noise(s * 30.0)), sponge * 0.8);
    float shell = smoothstep(0.75, 0.8, noise(s * 45.0 + 9.0)) * keep2(s * 45.0) * smoothstep(-0.7, -0.15, vP.y - surface) * wet;
    base = mix(base, hex(12895920.0), shell * 0.7);
  } else if (k < 4.5) {
    // The canopy: leaves 6 to 12 cm long, glossy yellow-green over darker gaps.
    // Each octave goes to its middle as it nears a pixel.
    float leaf = mix(0.5, noise3(vP * 18.0), keep3(vP * 18.0)) * 0.6 + mix(0.5, noise3(vP * 41.0), keep3(vP * 41.0)) * 0.4;
    float gap = smoothstep(0.35, 0.2, leaf);
    base = mix(hex(LEAF), hex(LEAF_YOUNG), smoothstep(0.55, 0.8, leaf)) * (1.0 - 0.6 * gap);
    // Shade inside and under the crown.
    float flush = noise3(vP * 2.2);
    base *= mix(vec3(0.56, 0.72, 0.74), vec3(1.32, 1.12, 0.78), flush);
    base *= mix(0.38, 1.0, smoothstep(-0.6, 0.6, n.y));
    base += hex(LEAF_YOUNG) * 0.24 * max(0.0, -dot(n, sunDir)) * leaf;
    n = bumped(n, vP, leaf * 0.05, near_ * keep3(vP * 18.0));
    base *= vec3(.55, .68, .54);
  } else if (k > 6.5) {
    float clump = noise3(vP * 3.6);
    float leaf = mix(.5, noise3(vP * 28.), keep3(vP * 28.));
    base = mix(vec3(.033,.029,.012), vec3(.169,.15,.067), clump);
    base *= (.25 + leaf) * (.54 + .46 * n.y);
  } else if (k > 5.5) {
    base = hex(FRUIT) * (0.95 + 0.3 * (noise(vUV * 60.0) - 0.5) * keep2(vUV * 60.0));
  } else {
    // The lava of an islet under the mangroves: dark and rough, grey with salt above the water.
    base = mix(hex(2763045.0), hex(5131595.0), noise3(vP * 2.0)) * (0.8 + 0.4 * noise3(vP * 9.0));
    base = mix(base, hex(4605510.0) * (0.8 + 0.4 * noise3(vP * 5.0)), smoothstep(0.1, -0.1, vP.y - surface));
  }
  vec3 c = lit(base, n, vP);
  // A waxy sheen on the cacti and leaves.
  if (k < 1.5 || (k > 3.5 && k < 4.5)) c += sunColor * pow(max(dot(n, normalize(v + sunDir)), 0.0), 24.0) * 0.06 * step(surface, vP.y);
  gl_FragColor = screen(through_(c, vP), 1.0);
}`;

let done = false;
/** The plants' material for a place's look. `numbers`: the colours (as 0xRRGGBB) and sizes the shader names (STEM_CREST and so on). */
export function plantMaterial(look, numbers) {
  if (!done) {
    let f = FRAGMENT;
    // Longest names first: PAD must not eat PAD_SPINE.
    for (const k of Object.keys(numbers).sort((a, b) => b.length - a.length)) f = f.replaceAll(k, Number(numbers[k]).toFixed(4));
    shader('galPlant', VERTEX, f);
    done = true;
  }
  const m = look.make('galPlant', { attributes: ['position', 'normal', 'uv', 'kind'], uniforms: [] });
  m.backFaceCulling = false;
  return m;
}

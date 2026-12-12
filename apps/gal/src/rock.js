// The lava, the sand and what grows on them, from where a point is (above the water, in the splash zone, under it)
// and which way it faces. Colours from photographs and video frames of Los Túneles (assets-src/galapagos/tuneles.md):
// - dry tops warm brown to rust, cracked into blocks 0.5 to 2 m; vertical faces crusted pale grey with salt and lichen;
//   white guano streaks on ledges;
// - the waterline: black, wet rock;
// - under water: green algal turf over most rock, darker brown-green on boulders, red algae in patches, orange cup
//   coral on cave ceilings; sand pale and rippled in the open, coarse and dark green-grey under ledges.
// Darwin: basalt boulders under olive turf, pink coralline crusts and hydroid tufts.
import { COASTAL_LIGHT } from './shore.js';
import { COMMON, REFRACTION, shader } from './water.js';

const VERTEX = `
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;
uniform vec3 eye;
${REFRACTION}
varying vec3 vP;
varying vec3 vN;
void main() {
  vec4 w = world * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(world) * normal);
  gl_Position = viewProjection * apparent(w);
}`;

const FRAGMENT = `
varying vec3 vP;
varying vec3 vN;
uniform float shade;
${COMMON}
#ifdef LAGOON
${COASTAL_LIGHT}
// The ledge is uneven. Project the silhouette along the sun ray onto the
// actual lava at each fragment to avoid a floating decal or a shadow map.
uniform vec4 perch0, perch1;
uniform vec3 grazing[3];
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 d = b-a;
  return length(p-a-d*clamp(dot(p-a,d)/max(.00001,dot(d,d)),0.,1.));
}
float birdShade(vec4 perch, float size) {
  vec3 delta = (vP - perch.xyz) / size;
  if (perch.y < 1. || abs(delta.y) > .24 || dot(delta.xz,delta.xz) > 1.) return 0.;
  vec2 f = vec2(sin(perch.w),cos(perch.w));
  vec2 slope = sunDir.xz/sunDir.y;
  vec2 p = delta.xz - slope*delta.y;
  vec2 breast = f*.052 - slope*.286;
  vec2 rump = -f*.165 - slope*.19;
  vec2 head = f*.117 - slope*.51;
  float body = 1.-smoothstep(.074,.17,segment(p,breast,rump));
  float tail = 1.-smoothstep(.024,.089,segment(p,rump,-f*.385-slope*.092));
  float neck = 1.-smoothstep(.028,.118,segment(p,breast,head));
  float bill = 1.-smoothstep(.0,.071,segment(p,head,f*.31-slope*.474));
  vec2 feet = vec2(abs(dot(delta.xz,vec2(f.y,-f.x)))-.06, (dot(delta.xz,f)-.05)*.63);
  float contact = 1.-smoothstep(.018,.078,length(feet));
  return 1.-(1.-.77*contact)*(1.-.73*max(max(body,tail),max(neck,bill*.68)));
}
#endif
vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }

/** Cracks between cooling blocks: 1 on a crack. */
float cracks(vec2 p, float size) {
  vec2 g = p / size;
  vec2 i = floor(g), f = fract(g);
  float best = 9.0, second = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 c = o + vec2(hash(i + o), hash(i + o + 5.3)) * 0.8 + 0.1;
    float d = length(c - f);
    if (d < best) { second = best; best = d; } else if (d < second) second = d;
  }
  float e = second - best;
  float aa = min(0.26, length(fwidth(g))) + 0.004;
  return 1.0 - smoothstep(0.02, 0.02 + aa + 0.03, e);
}

/** 1 while a pattern of coordinate x spans a few pixels a cycle, 0 as it nears one: finer detail sparkles as the head moves. */
float keep3(vec3 x) { vec3 w = fwidth(x); return 1.0 - smoothstep(0.18, 0.45, max(w.x, max(w.y, w.z))); }
float keep2(vec2 x) { vec2 w = fwidth(x); return 1.0 - smoothstep(0.18, 0.45, max(w.x, w.y)); }

vec3 rock(vec3 p, vec3 n) {
#ifdef CACTUS
  // Ribbed grey-green stems, paler on the ribs.
  float rib = 0.5 + 0.5 * sin(atan(n.x, n.z) * 9.0);
  return srgb(mix(vec3(0.30, 0.36, 0.25), vec3(0.44, 0.48, 0.36), rib * 0.6 + 0.3 * noise3(p * 6.0)));
#endif
  float y = p.y - surface + (noise3(p * 3.0) - 0.5) * 0.14;
  float up = n.y;
  float far = length(p - eye);
  float detail = exp(-far * 0.03);
  float m = fbm3(p * 0.9);
  float f = mix(0.5, noise3(p * 6.0), keep3(p * 6.0));
#ifdef DARWIN
  if (y > 0.4) {
    // The pillars above the water: layered tuff and lava, ochre to tan in the sun, grey-brown in shade, bands 0.5 to
    // 2 m, white guano down the faces from the ledges, dark and wet for the lowest few metres, green scrub on top.
    float band = (sin(p.y * 3.2 + 2.0 * sin(p.y * 0.37) + 5.0 * m + 0.08 * p.x) * 0.5 + 0.5) * (0.5 + 0.5 * noise(p.xz * 0.2 + p.y * 0.1));
    vec3 c = mix(srgb(vec3(0.42, 0.30, 0.20)), srgb(vec3(0.62, 0.47, 0.31)), band * 0.6 + 0.4 * m);
    float strata = fbm3(p * vec3(0.5, 0.19, 0.5) + 5.0);
    c *= 0.44 + 1.05 * strata;
    c *= 1.0 - 0.42 * cracks(p.xz + p.y * 0.17 + m * 0.65, 3.6) * keep2(p.xz / 3.6);
    c *= 0.8 + 0.35 * f * detail + 0.2 * (1.0 - detail);
    float guano = smoothstep(0.7, 0.85, noise(vec2(p.x * 0.5 + p.z * 0.5, p.y * 0.08) * 3.0)) * smoothstep(-0.2, 0.3, 1.0 - abs(up)) * smoothstep(10.0, 22.0, p.y) + smoothstep(0.55, 0.8, up) * smoothstep(0.4, 0.7, noise(p.xz * 0.7)) * 0.8;
    c = mix(c, srgb(vec3(0.85, 0.84, 0.80)), guano * 0.75);
    c = mix(c, srgb(vec3(0.30, 0.34, 0.22)) * (0.8 + 0.4 * f), smoothstep(0.75, 0.9, up) * smoothstep(8.0, 14.0, p.y));
    return c * mix(0.3, 1.0, smoothstep(0.4, 4.0, y));
  }
  if (y > -0.6) return srgb(vec3(0.06, 0.06, 0.06)) * (0.8 + 0.4 * f);
  // Rounded basalt boulders (refs yt_uw_encrusted_boulders, yt_uw_2025-02_divers_holding_on_boulders): crusted
  // purple-pink with coralline algae over grey-green turf, paler barnacle patches; pale sand only in the hollows.
  vec3 turf = srgb(vec3(0.34, 0.37, 0.30)) * (0.7 + 0.5 * m);
  vec3 coral = srgb(vec3(0.50, 0.36, 0.42)) * (0.8 + 0.4 * m);
  vec3 basalt = srgb(vec3(0.20, 0.20, 0.21));
  vec3 c = mix(basalt, turf, smoothstep(-0.5, 0.2, up) * 0.85);
  c = mix(c, coral, smoothstep(0.42, 0.62, fbm3(p * 0.6 + 7.0)) * 0.85);
  c = mix(c, srgb(vec3(0.55, 0.55, 0.50)), smoothstep(0.7, 0.8, fbm3(p * 2.3 + 1.0)) * 0.5);
  c *= 0.75 + 0.5 * f * detail + 0.25 * (1.0 - detail);
  vec3 sand = srgb(vec3(0.60, 0.60, 0.54)) * (0.85 + 0.25 * noise(p.xz * 3.0));
  // Shell grit and rubble at the sand's edge, against the rock.
  float s = (smoothstep(0.95, 0.99, up) * 0.4);
  sand = mix(sand, srgb(vec3(0.42, 0.42, 0.38)) * (1.0 + 0.6 * (noise(p.xz * 14.0) - 0.5) * keep2(p.xz * 14.0)), smoothstep(0.7, 0.2, s) * 0.6);
  return mix(c, sand, s);
#else
  if (y > 0.35) {
    // Dry: grey basalt, rust-brown in places on top, crusted pale grey-green with salt and lichen, pitted with holes.
    vec3 grey = mix(srgb(vec3(0.33, 0.32, 0.30)), srgb(vec3(0.42, 0.40, 0.37)), m);
    vec3 rust = srgb(vec3(0.40, 0.32, 0.26));
    vec3 c = mix(grey, rust, smoothstep(0.55, 0.8, fbm3(p * 0.25 + 4.0)) * smoothstep(0.4, 0.9, up) * 0.7);
    float lichen = smoothstep(0.45, 0.7, fbm3(p * 1.7 + 2.0) + 0.15 * (1.0 - abs(up)));
    c = mix(c, srgb(vec3(0.56, 0.57, 0.52)), lichen * 0.5);
    c *= 0.8 + 0.4 * f * detail + 0.2 * (1.0 - detail);
    // Gas holes and hollows: dark pits.
    float pit = smoothstep(0.72, 0.8, noise3(p * 3.0 + 9.0));
    c *= 1.0 - 0.6 * pit * detail;
    // Fractures wrap down the sides of the lava, with smaller chips at the edges.
    float chipsWarp = noise3(p * 8.0) * keep3(p * 8.0);
    vec2 plane = p.xz + p.y * vec2(0.67, -0.83) + 0.085 * vec2(f, m);
    c *= 1.0 - 0.52 * cracks(plane + 0.055 * chipsWarp, 0.94) * detail * keep2(plane);
    // Fine grey crystals and vesicles break up the smoother lava between fissures.
    vec3 stone = vec3(.8*p.x-.6*p.z, p.y, .6*p.x+.8*p.z);
    float grit = (noise3(stone*107.)-.5)*keep3(stone*107.);
    float vesicles = (noise3(stone*47.+.34*f)-.5)*keep3(stone*47.);
    c *= 1. + .84*grit + .41*vesicles - .46*smoothstep(.19,.34,vesicles-.29*grit);
    // Darker and wetter toward the waterline.
    return c * mix(0.27, 0.72, smoothstep(0.35, 0.9, y));
  }
  if (y > -0.35) {
    // The splash zone: black wet rock, a thin band of pale barnacles, green slime at the bottom of it.
    vec3 c = srgb(vec3(0.07, 0.07, 0.07)) * (0.8 + 0.4 * f);
    c = mix(c, srgb(vec3(0.38, 0.37, 0.34)), smoothstep(0.12, 0.0, abs(y - 0.15)) * smoothstep(0.5, 0.8, fbm3(p * 5.0)) * 0.5);
    c = mix(c, srgb(vec3(0.20, 0.32, 0.12)), smoothstep(-0.1, -0.3, y));
    return c;
  }
  // Under water: turf on rock, red algae in patches, sand where it's flat and low.
  vec3 turf = mix(srgb(vec3(0.20, 0.30, 0.13)), srgb(vec3(0.33, 0.37, 0.18)), m) * (0.7 + 0.6 * f * detail + 0.3 * (1.0 - detail));
  vec3 c = mix(srgb(vec3(0.16, 0.17, 0.13)), turf, smoothstep(-0.6, 0.2, up));
  c = mix(c, srgb(vec3(0.42, 0.14, 0.12)), smoothstep(0.7, 0.78, fbm3(p * 0.5 + 11.0)) * 0.7);
  // Cave ceilings: orange cup coral.
  c = mix(c, srgb(vec3(0.85, 0.42, 0.10)), smoothstep(-0.4, -0.8, up) * smoothstep(0.55, 0.75, noise3(p * 4.0)) * 0.9);
  float flat_ = smoothstep(0.80, 0.94, up);
  float low = smoothstep(-0.9, -1.3, y);
  vec3 sand = srgb(vec3(0.68, 0.68, 0.58)) * (0.85 + 0.2 * noise(p.xz * 2.0));
  // Ripples in the open sand.
  sand *= 0.92 + 0.08 * sin(dot(p.xz, vec2(2.6, 1.1)) * 3.0 + 2.0 * noise(p.xz * 0.6)) * detail;
  vec3 coarse = srgb(vec3(0.30, 0.33, 0.27)) * (1.0 + 0.6 * (noise(p.xz * 30.0) - 0.5) * detail * keep2(p.xz * 30.0));
  sand = mix(sand, coarse, shade);
  return mix(c, sand, flat_ * low * smoothstep(0.35, 0.6, fbm3(p * 0.35 + 3.0) + 0.25));
#endif
}

// Value noise and its analytic gradient. Differentiating a height field
// that already uses fwidth for filtering gave grid artifacts on mobile.
vec4 relief(vec3 p) {
  vec3 i = floor(p), t = fract(p), f = t*t*(3.-2.*t);
  vec4 a = vec4(hash3(i), hash3(i+vec3(0,1,0)), hash3(i+vec3(0,0,1)), hash3(i+vec3(0,1,1)));
  vec4 b = vec4(hash3(i+vec3(1,0,0)), hash3(i+vec3(1,1,0)), hash3(i+vec3(1,0,1)), hash3(i+vec3(1)));
  vec4 x = mix(a,b,f.x);
  vec2 y = mix(x.xz,x.yw,f.y);
  vec4 dx = b-a;
  vec3 g = vec3(mix(mix(dx.x,dx.y,f.y),mix(dx.z,dx.w,f.y),f.z),
                mix(x.y-x.x,x.w-x.z,f.z), y.y-y.x);
  return vec4(g*6.*t*(1.-t), mix(y.x,y.y,f.z)-.5) * keep3(p);
}

void main() {
  vec3 n0 = normalize(vN);
  float far = length(vP - eye);
#ifdef LAGOON
  float aerial = smoothstep(2.2, 11.0, eye.y);
  if (aerial >= 1.) {
    vec3 overview = coastalLight(vP, n0, 0.);
    if (vP.y > .5) overview *= 1. - columnAt(vP.xz).a;
    gl_FragColor = screen(overview, 1.);
    return;
  }
#endif
  // The lava's own relief, finer than the mesh: lumps, blisters and gas holes; faded out with distance before it
  // can shimmer.
  float sand = smoothstep(0.83, 0.96, n0.y) * (1.0 - smoothstep(-1.4, -0.7, vP.y));
#ifdef DARWIN
  sand *= smoothstep(0.95, 0.99, n0.y) * 0.4;
#endif
  vec4 fine = relief(vP * 32.), coarse = relief(vP * 13.);
#ifdef LAGOON
  // Irregular grazing patches break up the sand. Use the same mask for
  // the basalt relief and the algae so the stone reads in raking light.
  float dist = min(distance(vP,grazing[0]),min(distance(vP,grazing[1]),distance(vP,grazing[2])));
  vec2 at = mat2(.8,.6,-.6,.8)*vP.xz;
  float grit = (noise(at*117.)-.5)*keep2(at*117.);
  float turf = (1.-smoothstep(.75,2.9,dist))*(1.-smoothstep(-1.4,-.6,vP.y));
  float grassy = turf*smoothstep(.21,.61,noise(at*2.38)+.41*coarse.w+.33*fine.w+.18*grit);
  sand *= 1.-grassy;
#endif
  float pores = fine.w, chips = coarse.w;
  vec4 ridges = relief(vP * 5.3);
  vec3 g = .30 * relief(vP * 1.6).xyz + .53 * smoothstep(-.05,.05, ridges.w+.02) * ridges.xyz
         + .44 * coarse.xyz + .51 * fine.xyz;
  float ripple = dot(vP.xz, vec2(22.0, 8.0)) + 4.0 * noise(vP.xz * 1.5);
  g = mix(g, vec3(.132,0.,.048)*cos(ripple)*keep2(vP.xz*4.) + .128*fine.xyz, sand);
  float strength = exp(-far*.09)*smoothstep(.05,.25,abs(dot(n0,normalize(eye-vP))));
  vec3 n = normalize(n0-strength*(g-n0*dot(g,n0)));
  vec3 base = rock(vP, n0);
  float pit = smoothstep(0.12, 0.33, pores + 0.36 * chips);
  base *= mix(1.0 + 0.62 * chips - 0.49 * pit, 1.0 + 0.45 * pores, sand);
#ifdef LAGOON
  vec3 algae = mix(vec3(.039,.035,.031),vec3(.23,.217,.058),smoothstep(-.12,.32,chips+.38*pores));
  base = mix(base,algae*(1.+1.29*pores+grit*.64),grassy*.9);
  base *= 1.+.67*grit*smoothstep(.45,.9,n0.y)*(1.-smoothstep(-.9,-.4,vP.y));
#endif
  vec3 c = lit(base, n, vP);
#ifdef LAGOON
  vec4 column = columnAt(vP.xz);
  float clearance = abs(vP.y + column.b * 7.97);
  if (vP.y > 1.) c *= 1. - max(birdShade(perch0,1.), birdShade(perch1,.93));
  c *= 1.0 - column.a * (1.0 - smoothstep(0.16, 0.6, clearance));
#endif
  // Wet faces glint just above the waterline.
  float wet = step(surface, vP.y) * (1.0 - smoothstep(0.12, 0.65, vP.y - surface));
  vec3 halfDir = normalize(normalize(eye - vP) + sunDir);
  c += wet * sunColor * 0.16 * pow(max(0.0, dot(n, halfDir)), 24.0);
  // Overhangs and the insides of caves get little of the sky.
  float open = clamp(0.35 + 0.65 * n.y, 0.15, 1.0);
  c *= mix(1.0, open, step(vP.y, surface));
  c = through_(c, vP);
#ifdef LAGOON
  if (aerial > 0.) c = mix(c, coastalLight(vP, n0, 0.), aerial);
  if (vP.y > .5) c *= 1. - column.a;
#endif
  gl_FragColor = screen(c, 1.0);
}`;

let done = false;
export function rockMaterial(look, { darwin = false, shade = 0 } = {}) {
  if (!done) {
    shader('galRock', VERTEX, FRAGMENT);
    done = true;
  }
  const defines = [darwin && '#define DARWIN'].filter(Boolean);
  const m = look.make('galRock', { attributes: ['position', 'normal'], uniforms: ['shade','perch0','perch1','grazing'], defines });
  m.setFloat('shade', shade);
  return m;
}

// The lava, the sand and what grows on them, from where a point is (above the water, in the splash zone, under it)
// and which way it faces. Colours from photographs and video frames of Los Túneles (assets-src/galapagos/tuneles.md):
// - dry tops warm brown to rust, cracked into blocks 0.5 to 2 m; vertical faces crusted pale grey with salt and lichen;
//   white guano streaks on ledges;
// - the waterline: black, wet rock;
// - under water: green algal turf over most rock, darker brown-green on boulders, red algae in patches, orange cup
//   coral on cave ceilings; sand pale and rippled in the open, coarse and dark green-grey under ledges.
// Darwin: basalt boulders under olive turf, pink coralline crusts and hydroid tufts.
// The fine detail comes from one small tiling texture (crust.js) in two rotated scales and a third seen from above,
// filtered by its mipmaps far off: about 7 texture reads a pixel instead of a few hundred noise hashes (the lava
// covers most of the view at Los Túneles, and this shader was most of the cost of a frame there).
import { COASTAL_LIGHT } from './shore.js';
import { COMMON, REFRACTION, shader } from './water.js';
import { crustTexture } from './crust.js';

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
uniform sampler2D crust;
${COMMON}
#ifdef LAGOON
${COASTAL_LIGHT}
// The ledge is uneven. Project the silhouette along the sun ray onto the
// actual lava at each fragment to avoid a floating decal or a shadow map.
uniform vec4 perch0, perch1;
uniform vec3 grazing[3];
uniform vec4 swimmer[5];
// Soft silhouettes projected onto the lagoon floor. Penumbra grows
// with height above the sand and fades with distance under water.
float swimmerShade(vec4 pose,vec2 extent) {
  float height = pose.y-vP.y;
  vec2 d = vP.xz-pose.xz + height*.68*sunDir.xz/max(sunDir.y,.2);
  if (height<=0. || height>4. || dot(d,d)>2.25) return 0.;
  vec2 f = vec2(sin(pose.w),cos(pose.w));
  vec2 st = vec2(dot(d,vec2(f.y,-f.x)),dot(d,f));
  float blur = .075*height;
  float r = length(st/(extent+blur));
  return (1.-smoothstep(.28,1.24,r))*.36*exp(-height*.54)*smoothstep(.0,.2,height);
}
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
  // The top of the ledge rolls off into a vertical face. Fade the
  // projection across that shoulder before reaching the culling bounds.
  float ledge = (1.-smoothstep(.065,.24,abs(delta.y))) * (1.-smoothstep(.72,1.,dot(delta.xz,delta.xz)));
  float shadow = 1.-(1.-.77*contact)*(1.-.73*max(max(body,tail),max(neck,bill*.68)));
  return ledge * shadow;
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
float keep2(vec2 x) { vec2 w = fwidth(x); return 1.0 - smoothstep(0.18, 0.45, max(w.x, w.y)); }

vec4 tri(vec3 p, vec3 w) {
  return texture2D(crust, p.zy) * w.x + texture2D(crust, p.xz) * w.y + texture2D(crust, p.xy) * w.z;
}
vec3 weights(vec3 n) { vec3 w = n*n; w *= w; return w / dot(w, vec3(1.)); }

/**
 * The colour of the ground at p facing n. a: the crust texture at 0.6 m (R patches, G specks, B fuzz, A lumps);
 * b: at 2.4 m, turned; m: at 11 m, from above (which way the community goes over a few metres).
 */
vec3 rock(vec3 p, vec3 n, vec4 a, vec4 b, vec4 m) {
  float y = p.y - surface + (b.a - 0.5) * 0.2;
  float up = n.y;
#ifdef DARWIN
  // Long streaks down the faces (guano) and level bands (strata): the texture stretched one way.
  float streak = texture2D(crust, vec2((p.x + p.z) * 0.12, p.y * 0.012)).r;
  float strata = texture2D(crust, vec2((p.x - p.z) * 0.015, p.y * 0.11)).a;
  if (y > 0.4) {
    // The pillars above the water: layered tuff and lava, ochre to tan in the sun, grey-brown in shade, bands 0.5 to
    // 2 m, white guano down the faces from the ledges, dark and wet for the lowest few metres, green scrub on top.
    float band = (sin(p.y * 3.2 + 2.0 * sin(p.y * 0.37) + 5.0 * b.a + 0.08 * p.x) * 0.5 + 0.5) * (0.5 + 0.5 * m.b);
    vec3 c = mix(srgb(vec3(0.42, 0.30, 0.20)), srgb(vec3(0.62, 0.47, 0.31)), band * 0.6 + 0.4 * b.a);
    c *= 0.44 + 1.05 * strata;
    c *= 1.0 - 0.42 * cracks(p.xz + p.y * 0.17 + b.a * 0.65, 3.6) * keep2(p.xz / 3.6);
    c *= 0.8 + 0.35 * a.b;
    float guano = streak * smoothstep(-0.2, 0.3, 1.0 - abs(up)) * smoothstep(10.0, 22.0, p.y) + smoothstep(0.55, 0.8, up) * m.r * 0.8;
    c = mix(c, srgb(vec3(0.85, 0.84, 0.80)), guano * 0.75);
    c = mix(c, srgb(vec3(0.30, 0.34, 0.22)) * (0.8 + 0.4 * a.b), smoothstep(0.75, 0.9, up) * smoothstep(8.0, 14.0, p.y));
    return c * mix(0.3, 1.0, smoothstep(0.4, 4.0, y));
  }
  if (y > -0.6) return srgb(vec3(0.06, 0.06, 0.06)) * (0.8 + 0.4 * a.b);
  // Under water the pillars' walls (refs yt_uw_2024_vertical_rock_wall_Stanley): olive turf where it faces up,
  // pink coralline and maroon crust down the faces, crowded with barnacles.
  vec3 turf = vec3(0.10, 0.09, 0.04) * (0.8 + 0.4 * b.b);
  vec3 sides = mix(vec3(0.11, 0.075, 0.085), vec3(0.30, 0.10, 0.17), a.r);
  sides = mix(sides, vec3(0.13, 0.025, 0.035), b.r * 0.7);
  vec3 c = mix(sides, turf, smoothstep(-0.3, 0.55, up + 0.7 * (b.a - 0.5)));
  c = mix(c, vec3(0.46, 0.45, 0.41), a.g * 0.45);
  c *= 0.72 + 0.56 * a.a;
  vec3 sand = vec3(0.60, 0.57, 0.49) * (0.8 + 0.3 * a.b);
  return mix(c, sand, smoothstep(0.95, 0.99, up) * 0.4);
#else
  if (y > 0.35) {
    // Dry: grey basalt, rust-brown in places on top, crusted pale grey-green with salt and lichen, pitted with holes,
    // broken by fractures that wrap down the sides.
    vec3 grey = mix(srgb(vec3(0.33, 0.32, 0.30)), srgb(vec3(0.42, 0.40, 0.37)), b.a);
    vec3 rust = srgb(vec3(0.40, 0.32, 0.26));
    vec3 c = mix(grey, rust, smoothstep(0.45, 0.8, m.a) * smoothstep(0.4, 0.9, up) * 0.35);
    // Darker mottling a metre or so across, as the refs' lava is never one grey.
    c *= 1.0 - 0.3 * b.r - 0.15 * smoothstep(0.3, 0.7, m.r);
    float lichen = clamp(b.r + 0.4 * a.r, 0.0, 1.0) * (0.6 + 0.4 * (1.0 - abs(up)));
    c = mix(c, srgb(vec3(0.56, 0.57, 0.52)), lichen * 0.5);
    c *= 0.78 + 0.44 * a.b;
    // Gas holes: dark pits.
    c *= 1.0 - 0.5 * a.g - 0.7 * b.g;
    vec2 plane = p.xz + p.y * vec2(0.67, -0.83) + 0.085 * vec2(a.b, b.a);
    c *= 1.0 - 0.4 * cracks(plane, 0.94) * (1.0 - smoothstep(0.06, 0.16, length(fwidth(plane))));
    // Darker and wetter toward the waterline.
    return c * mix(0.27, 0.72, smoothstep(0.35, 0.9, y));
  }
  if (y > -0.35) {
    // The splash zone: black wet rock, a thin band of pale barnacles, green slime at the bottom of it.
    vec3 c = srgb(vec3(0.07, 0.07, 0.07)) * (0.8 + 0.4 * a.b);
    c = mix(c, srgb(vec3(0.38, 0.37, 0.34)), smoothstep(0.12, 0.0, abs(y - 0.15)) * a.g);
    c = mix(c, srgb(vec3(0.20, 0.32, 0.12)), smoothstep(-0.1, -0.3, y));
    return c;
  }
  // Under water (refs turtle-grazing-green-turf-02, reef-algae-boulders-fish-school-01, eagleray-over-algae-floor-01):
  // a carpet of short fuzzy turf over the lava, yellow-green to olive, dark in the gaps between tufts; darker and
  // browner on the sides; red algae in patches; orange cup coral on cave ceilings; pale sand where flat and low.
  vec3 tufts = mix(vec3(0.085, 0.11, 0.025), vec3(0.19, 0.21, 0.055), 0.6 * b.b + 0.4 * m.g);
  vec3 turf = mix(vec3(0.045, 0.058, 0.018), tufts, 0.35 + 0.65 * a.b) * (0.85 + 0.3 * m.b);
  vec3 c = mix(vec3(0.055, 0.058, 0.035) * (0.7 + 0.6 * a.b), turf, smoothstep(-0.6, 0.25, up));
  c = mix(c, vec3(0.30, 0.07, 0.06) * (0.7 + 0.6 * a.b), b.r * m.g * 0.6);
  c = mix(c, vec3(0.72, 0.28, 0.05), smoothstep(-0.4, -0.8, up) * a.r * 0.9);
  float flat_ = smoothstep(0.80, 0.94, up);
  float low = smoothstep(-0.9, -1.3, y);
  vec3 sand = vec3(0.58, 0.57, 0.47) * (0.82 + 0.22 * a.b);
  sand = mix(sand, vec3(0.74, 0.73, 0.65), a.g * 0.5);
  // Ripples in the open sand, about 0.7 m apart.
  sand *= 0.92 + 0.08 * sin(dot(p.xz, vec2(2.6, 1.1)) * 3.0 + 6.0 * m.a) * keep2(p.xz * 1.3);
  vec3 coarse = vec3(0.12, 0.14, 0.10) * (0.7 + 0.6 * a.b);
  sand = mix(sand, coarse, shade);
  return mix(c, sand, flat_ * low * smoothstep(0.35, 0.6, m.a + 0.25));
#endif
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
  mat3 turn = mat3(.80,.48,.36, -.60,.64,.48, 0.,-.60,.80);
  vec4 a = tri(vP / .6, weights(n0));
  vec4 b = tri(turn * vP / 2.4 + .3, weights(turn * n0));
  vec4 m = texture2D(crust, vP.xz / 11. + .5);
  float sand = smoothstep(0.83, 0.96, n0.y) * (1.0 - smoothstep(-1.4, -0.7, vP.y));
#ifdef DARWIN
  sand *= smoothstep(0.95, 0.99, n0.y) * 0.4;
#endif
#ifdef LAGOON
  // Thicker turf round where the turtles graze.
  float dist = min(distance(vP,grazing[0]),min(distance(vP,grazing[1]),distance(vP,grazing[2])));
  float turf = (1.-smoothstep(.75,2.9,dist))*(1.-smoothstep(-1.4,-.6,vP.y));
  float grassy = turf*smoothstep(.3,.62, .7*b.b + .3*m.b + .12*(a.b-.5));
  sand *= 1.-grassy;
#endif
  // The rock's own relief, finer than the mesh: lumps, blisters, tufts; the texture's mipmaps average it far off.
  vec3 g = vec3(a.a - .5, a.b - .5, b.a - .5) * .9 + vec3(b.b - .5, 0., a.r - .5) * .3;
  float ripple = dot(vP.xz, vec2(22.0, 8.0)) + 6.0 * m.b;
  g = mix(g, vec3(.132,0.,.048)*cos(ripple)*keep2(vP.xz*4.) + .25*(a.xyz - .5), sand);
  float strength = exp(-far*.09)*smoothstep(.05,.25,abs(dot(n0,normalize(eye-vP))));
  vec3 n = normalize(n0-strength*(g-n0*dot(g,n0)));
  vec3 base = rock(vP, n0, a, b, m);
  base *= mix(.78 + .44 * a.a, .9 + .2 * a.a, sand);
#ifdef LAGOON
  vec3 algae = mix(vec3(.05,.065,.02), vec3(.21,.23,.06), .3 + .7*a.b);
  base = mix(base, algae * (.85 + .3*b.b), grassy*.85);
#endif
  vec3 c = lit(base, n, vP);
#ifdef LAGOON
  vec4 column = columnAt(vP.xz);
  float clearance = abs(vP.y + column.b * 7.97);
  if (vP.y<-.18 && vP.y>-5. && n0.y>.0 && far<16.) {
    float shade_ = .34*(1.-smoothstep(.19,.61,dist));
    if (abs(vP.x-21.)<11. && abs(vP.z+24.)<11.) {
      for (int i=0;i<5;i++) {
        vec2 size = i<2 ? vec2(.32,.49) : i<4 ? vec2(.64,.32) : vec2(.18,.68);
        shade_ = max(shade_,swimmerShade(swimmer[i],size));
      }
    }
    c *= 1.-shade_*smoothstep(.0,.54,n0.y)*(1.-smoothstep(10.,16.,far));
  }
  if (vP.y > 1.) {
    float facing = smoothstep(-.08,.51,dot(n0,sunDir));
    c *= 1. - facing * max(birdShade(perch0,1.),birdShade(perch1,.93));
  }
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
  const m = look.make('galRock', { attributes: ['position', 'normal'], uniforms: ['shade','perch0','perch1','grazing','swimmer'], samplers: ['crust'], defines });
  m.setFloat('shade', shade);
  m.setTexture('crust', crustTexture(m.getScene()));
  return m;
}

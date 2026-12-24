// One light and one air for the whole street. The sun and the sky were worked out beforehand against the laser survey
// (assets-src/lombard/build.py), so nothing here casts a shadow live: the ground reads a picture of the light from above,
// everything else carries it at its corners. Depth is logarithmic, per vertex: your feet and the East Bay hills in one view.
import { Effect, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

export const NEAR = 0.05, FAR = 60000;
const LOGC = (2 / Math.log2(FAR + 1)).toFixed(8);
export const sun = new Vector3(0.68, 0.68, -0.27);
export const air = { eye: new Vector3(), time: 0 };

const LIGHT = `
uniform vec3 sunDir; uniform vec3 eye; uniform float time;
vec3 sky(vec3 d) {
  float up = max(d.y, 0.0), s = max(dot(d, sunDir), 0.0);
  vec3 c = mix(vec3(0.58, 0.72, 0.88), vec3(0.055, 0.19, 0.56), pow(up, 0.50));
  return c + vec3(1.0, 0.86, 0.66) * (pow(s, 8.0) * 0.16 + pow(s, 900.0) * 14.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Clear air near by, sea haze further off, and the summer fog lying over the Golden Gate to the west and north-west.
vec3 through(vec3 c, vec3 p) {
  vec3 v = p - eye; float d = length(v); vec3 dir = v / max(d, 0.001);
  float t = 1.0 - exp(-d * 0.000042);
  float west = smoothstep(-2600.0, -7000.0, p.x + p.z * -0.35) * smoothstep(300.0, 90.0, p.y);
  vec3 a = mix(c, sky(normalize(vec3(dir.x, 0.03, dir.z))), t);
  return mix(a, vec3(0.86, 0.89, 0.92), west * 0.92);
}
vec3 finish(vec3 c) { c = max(c, 0.0) * 0.80; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

Effect.ShadersStore.lombardVertexShader = `
precision highp float;
attribute vec3 position; attribute vec4 normal;
#ifdef UV
attribute vec2 uv;
#endif
attribute vec4 color;
#ifdef PLANTS
// place: x y z turn. look: size, sun, sky, colour packed 6 bits a channel.
attribute vec4 place; attribute vec4 look;
#ifdef SPRIG
attribute vec3 facing;
#endif
#else
uniform mat4 world;
#endif
uniform mat4 viewProjection; uniform vec3 eye; uniform float time;
varying vec3 vP; varying vec3 vN; varying vec2 vU; varying vec3 vC; varying vec2 vL;
void main() {
#ifdef PLANTS
  float c = cos(place.w), s = sin(place.w);
  vec3 q = position * look.x, m = normal.xyz; q = vec3(q.x * c + q.z * s, q.y, q.z * c - q.x * s); m = vec3(m.x * c + m.z * s, m.y, m.z * c - m.x * s);
  #ifdef SPRIG
  // A sprig stands along the surface it grows from: turn y onto that direction.
  vec3 o = normalize(facing), e = normalize(cross(abs(o.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), o)), f = cross(o, e); q = e * q.x + o * q.y + f * q.z; m = normalize(e * m.x + o * m.y + f * m.z + o * 0.8);
  #endif
  vP = place.xyz + q; vP.xz += vec2(sin(time * 1.3 + place.x), cos(time * 1.1 + place.z)) * 0.012 * q.y;
  vN = m;
  vC = color.rgb;
  #ifdef PETAL
  vec3 k = floor(vec3(mod(look.w, 64.0), mod(floor(look.w / 64.0), 64.0), floor(look.w / 4096.0))) / 63.0; vC *= k * k;
  #endif
  vL = vec2(look.y, look.z * mix(BASE, 1.0, clamp(position.y / 0.6, 0.0, 1.0))); vU = vec2(0.0);
#else
  vP = (world * vec4(position, 1.0)).xyz; vN = normal.xyz; vU = uv; vC = color.rgb * color.rgb;
#ifdef PAINTED
  vC = pow(vC, vec3(2.2));
#endif
  vL = vec2(color.a, normal.w);
#ifdef LAND
  vC *= 0.40;
#endif
#endif
#ifdef WIRE
  // Never thinner than a pixel; what it gains in width it gives back in darkness.
  float need = length(eye - vP) * 0.0008; vP += vN * max(need - 0.012, 0.0); vL.x = 0.012 / max(need, 0.012);
#endif
  gl_Position = viewProjection * vec4(vP, 1.0);
  gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w)) * ${LOGC} - 1.0) * gl_Position.w;
}`;

Effect.ShadersStore.lombardFragmentShader = `
precision highp float;
varying vec3 vP; varying vec3 vN; varying vec2 vU; varying vec3 vC; varying vec2 vL;
#ifdef TEX
uniform sampler2D tex; uniform float tile;
#endif
#ifdef GROUND
uniform sampler2D baked;
#endif
${LIGHT}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP); vec3 a = vC; float s = vL.x, o = vL.y; float d = length(eye - vP);
#ifdef THIN
  if (dot(n, v) < 0.0) n = -n;
#endif
#ifdef TEX
  #ifdef LEAF
  // Leaves are laid on from whichever side the surface faces, so they never stretch down a crown.
  vec3 w3 = abs(n); vec2 t = w3.y > max(w3.x, w3.z) ? vP.xz : w3.x > w3.z ? vP.zy : vP.xy; t /= tile; vec3 px = dFdx(vP) / tile, py = dFdy(vP) / tile; vec2 gx = w3.y > max(w3.x, w3.z) ? px.xz : w3.x > w3.z ? px.zy : px.xy, gy = w3.y > max(w3.x, w3.z) ? py.xz : w3.x > w3.z ? py.zy : py.xy;
  #else
  vec2 t = vU / tile, gx = dFdx(t), gy = dFdy(t);
  #endif
  vec3 x = textureGrad(tex, t, gx * ${TEXTURE_SPREAD.toFixed(3)}, gy * ${TEXTURE_SPREAD.toFixed(3)}).rgb;
  a *= x * x * GAIN;
#endif
#ifdef PAVER
  a *= vec3(0.72, 0.62, 0.56) * (0.88 + 0.24 * soft2(vP.xz * 0.9)) * (0.86 + 0.28 * soft2(vP.xz * 0.17 + 4.0)); // worn, stained and sooted by a century of cars
#endif
#ifdef ROAD
  a *= 0.74 * (0.84 + 0.32 * soft2(vP.xz * 0.23)) * (0.92 + 0.16 * soft2(vP.xz * 1.3));
#endif
#ifdef PAINT
  // Road paint, the only paint that lies flat: worn through to the stones by tyres.
  if (n.y > 0.8) { float gone = smoothstep(0.50, 0.80, soft2(vP.xz * 1.1) * 0.40 + soft2(vP.xz * mat2(0.8, -0.6, 0.6, 0.8) * 13.0) * 0.25 + soft2(vP.xz * mat2(0.6, 0.8, -0.8, 0.6) * 47.0) * 0.25 + soft2(vP.xz * 120.0) * 0.15); a = mix(a * vec3(0.80, 0.79, 0.76), vec3(0.085), gone * 0.85 * smoothstep(60.0, 8.0, d) + 0.12); }
#endif
#if defined(LEAF) && !defined(BLOOM)
  // The greens measured in the photographs are of leaves in full sun: in a crown, most aren't.
  { float l = dot(a, vec3(0.30, 0.59, 0.11)); a = mix(vec3(l), a, 0.80) * vec3(0.80, 0.72, 0.72); }
#endif
#ifdef RAGGED
  // A crown's outline is leaves, not a line.
  if (d < 900.0 && dot(n, v) < 0.62 * (1.0 - smoothstep(0.35, 0.75, x.g)) ) discard;
#endif
#ifdef LAND
  // Yards and slopes beyond the survey's streets: scrub, earth and roofs, by the metre near by.
  { float g = soft2(vP.xz * 0.11) * 0.5 + soft2(vP.xz * 0.47) * 0.3 + soft2(vP.xz * 2.3) * 0.2, near = smoothstep(420.0, 60.0, d) * smoothstep(0.97, 0.88, n.y); a = mix(a, mix(vec3(0.060, 0.075, 0.030), vec3(0.150, 0.125, 0.085), smoothstep(0.35, 0.68, g)) * (0.7 + 0.6 * soft2(vP.xz * 6.0)), near); }
#endif
#ifdef BED
  a = mix(a, vec3(0.10, 0.165, 0.040), smoothstep(4.0, 24.0, d) * 0.65);
#endif
#ifdef GROUND
  vec3 b = texture2D(baked, vec2((vP.x + 100.0) / 200.0, 1.0 - (48.0 - vP.z) / 96.0)).rgb; if (abs(vP.x) < 99.5 && abs(vP.z) < 47.5) { s = b.r; o = b.g; }
#endif
#ifdef WIRE
  gl_FragColor = vec4(finish(mix(vec3(0.24, 0.27, 0.30), vec3(0.03), s * 0.9)), 1.0); return;
#endif
#ifdef GLASS
  // The room behind is dark; the sky, or the house across the street, shows in the pane.
  vec3 r = reflect(-v, n); float f = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 seen = mix(vec3(0.20, 0.19, 0.17), sky(r), smoothstep(0.02, 0.22, r.y + 0.06)) * mix(0.55, 1.0, o);
  gl_FragColor = vec4(finish(through(vec3(0.022, 0.025, 0.028) + seen * (f + 0.13), vP)), 1.0); return;
#endif
#ifdef WATER
  vec3 r = reflect(-v, vec3(0.0, 1.0, 0.0)); float f = 0.03 + 0.97 * pow(1.0 - max(v.y, 0.0), 5.0);
  gl_FragColor = vec4(finish(through(mix(vec3(0.035, 0.085, 0.11), sky(normalize(vec3(r.x, max(r.y, 0.08), r.z))), f * 0.72), vP)), 1.0); return;
#endif
#ifdef CITY
  // Windows on houses beyond the block: one per bay and floor, averaged away before they get finer than a pixel.
  vec2 g = vec2(vU.x / 2.7, (vU.y + 0.5) / 3.05), w = fwidth(g), q = fract(g); vec2 e = max(w, vec2(0.02));
  float pane = smoothstep(0.24 - e.x, 0.24 + e.x, q.x) * smoothstep(0.76 + e.x, 0.76 - e.x, q.x) * smoothstep(0.30 - e.y, 0.30 + e.y, q.y) * smoothstep(0.78 + e.y, 0.78 - e.y, q.y);
  pane = mix(pane, 0.25, smoothstep(0.25, 0.7, max(w.x, w.y))) * step(vU.y, -0.2);
  float lit = hash(floor(g)); vec3 r = reflect(-v, n); a = mix(a, mix(vec3(0.05, 0.06, 0.07), sky(vec3(r.x, abs(r.y), r.z)) * 0.42, 0.35 + lit * 0.4), pane * 0.88);
#endif
#ifdef LEAF
  // Past a few metres leaves and florets are finer than the headset's pixels: they take the bed's own colour and light.
  float calm = smoothstep(6.0, 34.0, d); n = normalize(mix(n, vec3(n.x * 0.3, 1.0, n.z * 0.3), calm * CALM));
  #ifdef BUSH
  a = mix(a, vec3(0.115, 0.195, 0.042), calm * 0.55);
  #endif
  #ifdef BLOOM
  a = mix(a, vec3(0.36, 0.33, 0.25), calm * 0.35);
  #endif
  float back = max(dot(-n, sunDir), 0.0); vec3 sunny = vec3(3.3, 2.95, 2.45) * s * (max(dot(n, sunDir), 0.0) * 0.85 + 0.12) + vec3(1.5, 1.9, 0.6) * s * back * 0.55;
#else
  vec3 sunny = vec3(3.3, 2.95, 2.45) * s * max(dot(n, sunDir), 0.0);
#endif
  vec3 ambient = mix(vec3(0.30, 0.27, 0.23), vec3(0.50, 0.62, 0.80), n.y * 0.5 + 0.5) * o;
  vec3 c = a * (sunny + ambient);
#ifdef SHINE
  vec3 hv = normalize(v + sunDir); c += vec3(1.0, 0.92, 0.78) * s * pow(max(dot(n, hv), 0.0), 40.0) * 0.5 + sky(reflect(-v, n)) * 0.04 * o;
#endif
  gl_FragColor = vec4(finish(through(c, vP)), 1.0);
}`;

Effect.ShadersStore.lombardSkyVertexShader = `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 eye; varying vec3 vD;
void main() { vD = position; vec4 p = viewProjection * vec4(eye + position * 100.0, 1.0); gl_Position = vec4(p.xy, p.w * 0.999999, p.w); }`;
Effect.ShadersStore.lombardSkyFragmentShader = `precision highp float; varying vec3 vD; ${LIGHT}
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() { vec3 d = normalize(vD); vec3 c = sky(d);
  if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.12) * 1.6 + time * 0.002; float k = n2(p) * 0.5 + n2(p * 2.1) * 0.27 + n2(p * 4.3) * 0.15 + n2(p * 9.0) * 0.08; c = mix(c, vec3(0.95, 0.96, 0.98), max(smoothstep(0.60, 0.85, k) * 0.6 * smoothstep(0.05, 0.25, d.y), smoothstep(0.42, 0.66, k) * 0.75 * smoothstep(0.015, 0.05, d.y) * smoothstep(0.20, 0.09, d.y))); }
  float gate = smoothstep(0.35, -0.55, dot(normalize(d.xz), vec2(0.90, -0.43))) * smoothstep(0.10, 0.0, d.y + 0.015 * n2(d.xz * 14.0)); c = mix(c, vec3(0.88, 0.91, 0.94), gate * 0.9);
  gl_FragColor = vec4(finish(c), 1.0); }`;

/** kind -> [defines, texture, metres per tile, gain] */
const KINDS = {
  brick: [['GROUND', 'PAVER'], 'brick', 1.7, 1.02], stepbrick: [[], 'stepbrick', 1.4, 1.15], concrete: [['GROUND'], 'concrete', 2.4, 1.7], asphalt: [['GROUND', 'ROAD'], 'asphalt', 2.2, 2.0], soil: [['GROUND', 'BED'], 'soil', 1.5, 1.9],
  paint: [['PAINT']], stucco: [[], 'stucco', 2.6, 1.65], siding: [[], 'siding', 1.6, 1.6], slate: [[], 'siding', 2.0, 1.5], roof: [[], 'concrete', 3.2, 1.6], tile: [['SHINE']], blind: [[]], glass: [['GLASS']], metal: [['SHINE']], wire: [['WIRE']],
  bark: [[], 'bark', 0.7, 1.6], leaf: [['LEAF', 'THIN']], foliage: [['LEAF', 'RAGGED'], 'foliage', 1.5, 2.6], hedge: [['LEAF'], 'foliage', 0.75, 2.6], land: [['LAND']], landfar: [['LAND']], citytree: [['LEAF', 'RAGGED'], 'foliage', 3.0, 2.6], bank: [[], 'soil', 1.5, 1.9], city: [['CITY']], cityroof: [[]], plain: [[]], water: [['WATER']], sprig: [['LEAF', 'THIN', 'PLANTS', 'PETAL', 'SPRIG']], flower: [['LEAF', 'THIN', 'PLANTS', 'PETAL', 'BLOOM']], bush: [['LEAF', 'THIN', 'PLANTS', 'BUSH']],
};
export function createMaterials(scene, base) {
  const all = {}, textures = {}, baked = new Texture(`${base}data/ground-light.png`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE); baked.wrapU = baked.wrapV = Texture.CLAMP_ADDRESSMODE;
  const every = (m) => { m.setVector3('sunDir', sun); m.onBindObservable.add(() => { const e = m.getEffect(); if (!e) return; const c = scene.activeCamera; e.setVector3('eye', c.globalPosition); e.setFloat('time', air.time); }); return m; };
  function get(kind) {
    if (all[kind]) return all[kind];
    const [defs, file, tile = 1, gain = 1] = KINDS[kind] ?? KINDS.plain, inst = defs.includes('PLANTS');
    const m = new ShaderMaterial(`lombard-${kind}`, scene, 'lombard', {
      attributes: ['position', 'normal', 'color', ...(inst ? ['place', 'look', ...(defs.includes('SPRIG') ? ['facing'] : [])] : ['uv'])], uniforms: ['world', 'viewProjection', 'sunDir', 'eye', 'time', 'tile'], samplers: ['tex', 'baked'],
      defines: [`#define CALM ${defs.includes('PLANTS') && !defs.includes('SPRIG') ? '0.9' : kind === 'leaf' ? '0.45' : '0.0'}`, ...(defs.includes('LEAF') || defs.includes('LAND') ? [] : ['#define PAINTED']), ...defs.map((d) => `#define ${d}`), ...(inst ? [`#define BASE ${defs.includes('SPRIG') ? '0.85' : '0.45'}`] : ['#define UV']), ...(file ? ['#define TEX', `#define GAIN ${gain.toFixed(2)}`] : [])],
    });
    m.backFaceCulling = !defs.includes('THIN');
    if (file) { textures[file] ??= Object.assign(new Texture(`${base}tex/${file}.webp`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE), { anisotropicFilteringLevel: 8 }); m.setTexture('tex', textures[file]); m.setFloat('tile', tile); }
    if (defs.includes('GROUND')) m.setTexture('baked', baked);
    return (all[kind] = every(m));
  }
  const skyMat = every(new ShaderMaterial('lombard-sky', scene, 'lombardSky', { attributes: ['position'], uniforms: ['viewProjection', 'sunDir', 'eye', 'time'] })); skyMat.backFaceCulling = false; skyMat.disableDepthWrite = true;
  return { get, sky: skyMat };
}

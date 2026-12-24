// The causeways across the lake, Nezahualcoyotl's dike, the fort of Xoloc and the bridges.
//
// Cortés (Second Letter, MacNutt 1908): "This causeway is two lances broad, and so well built that eight horsemen can
// ride abreast"; at the junction with the Coyoacan causeway "another strong fortification, with two towers,
// surrounded by walls, twelve feet high with castellated tops", with "only two gates"; "a wooden bridge, ten paces
// broad, in the very outskirts of the city". Díaz (Maudslay): "eight paces in width", "in the Causeway were many
// bridges at intervals". The widths quoted run from about 7 m to 25 m (Tezozómoc's 15 brazas); 10 m is used here.
// How high it stood over the water, and where each bridge was, nobody wrote down: 1.4 m, and a bridge about every
// 1.2 km, are reconstructions. Built of stakes, stone and packed earth; wooden beams over each gap, which the
// Mexica could lift away.
import { Effect, Matrix, Mesh, MeshBuilder, Quaternion, Texture, Vector3, VertexData } from '@babylonjs/core';
import { earthUrl } from '@vrtor/nature';
import { Builder } from './builder.js';
import { FAR, shaderMaterial, solidMaterial } from './shade.js';
import { along, PLACES, ROUTE, ROUTE_S, xz } from './geo.js';

export const TOP = 1.4;           // the causeway's top over the Laguna de Mexico
export const WIDTH = 10;
const BED = -2.2;
/** Gaps in the causeway with a bridge of beams over them: distance along ROUTE and length of the gap. */
export const BRIDGES = (() => {
  const s = [1400, 2600, 4300];
  const t0 = ROUTE_S[2], t1 = ROUTE_S[4];
  for (let k = 1; k <= 5; k++) s.push(t0 + ((t1 - t0) * k) / 6.2);
  return s.map((v) => ({ s: v, gap: 7 })).concat([{ s: ROUTE_S[4] - 30, gap: 11 }]);
})();
const XOLOC_S = ROUTE_S[3];
const CITY_S = ROUTE_S[4];

/** A ribbon of cross-sections along a polyline of [x, z], each section [[offset, y], ...] left to right. */
function sweep(b, pts, section, colours, { from = 0, to = Infinity, step = 6, cuts = [] } = {}) {
  // Resample the line every `step` metres, leaving out the cuts.
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = Math.min(to, S[S.length - 1]);
  const at = (s) => {
    let i = 1;
    while (i < S.length - 1 && S[i] < s) i++;
    const a = pts[i - 1], c = pts[i], t = (s - S[i - 1]) / (S[i] - S[i - 1]);
    // Heading smoothed over the corner, so the ribbon bends instead of folding.
    const d0 = [c[0] - a[0], c[1] - a[1]], l0 = Math.hypot(...d0);
    let dx = d0[0] / l0, dz = d0[1] / l0;
    const near = 12;
    if (i < pts.length - 1 && S[i] - s < near) {
      const e = pts[i + 1], d1 = [e[0] - c[0], e[1] - c[1]], l1 = Math.hypot(...d1), k = 0.5 * (1 - (S[i] - s) / near);
      dx = dx * (1 - k) + (d1[0] / l1) * k; dz = dz * (1 - k) + (d1[1] / l1) * k;
    } else if (i > 1 && s - S[i - 1] < near) {
      const e = pts[i - 2], d1 = [a[0] - e[0], a[1] - e[1]], l1 = Math.hypot(...d1), k = 0.5 * (1 - (s - S[i - 1]) / near);
      dx = dx * (1 - k) + (d1[0] / l1) * k; dz = dz * (1 - k) + (d1[1] / l1) * k;
    }
    const l = Math.hypot(dx, dz);
    return { x: a[0] + (c[0] - a[0]) * t, z: a[1] + (c[1] - a[1]) * t, dx: dx / l, dz: dz / l };
  };
  const spans = [];
  let s0 = from;
  for (const c of [...cuts].sort((p, q) => p[0] - q[0])) { if (c[0] > s0) spans.push([s0, Math.min(c[0], L)]); s0 = Math.max(s0, c[1]); }
  if (s0 < L) spans.push([s0, L]);
  for (const [a, z] of spans) {
    const n = Math.max(1, Math.ceil((z - a) / step));
    const rows = [];
    for (let k = 0; k <= n; k++) {
      const p = at(a + ((z - a) * k) / n);
      // Right of travel is (dz, -dx).
      rows.push(section.map(([o, y]) => [p.x + p.dz * o, y, p.z - p.dx * o]));
    }
    for (let k = 0; k < n; k++) for (let j = 0; j < section.length - 1; j++) {
      const A = rows[k][j], B = rows[k][j + 1], C = rows[k + 1][j + 1], D = rows[k + 1][j];
      // Left to right across, forward along: counter-clockwise seen from above is A, B, C, D.
      b.poly([A, B, C, D], colours[j], colours.ao?.[j] ?? 1);
    }
    // Ends, where a bridge's gap begins: a stone face.
    for (const [ss, sign] of [[a, -1], [z, 1]]) {
      if ((ss <= from + 0.01 && sign < 0) || (ss >= L - 0.01 && sign > 0)) continue;
      const row = rows[sign < 0 ? 0 : n];
      const face = sign < 0 ? [...row].reverse() : [...row];
      b.poly(face, colours.end ?? colours[0], 0.8);
    }
  }
  return at;
}

export function buildCauseways(scene) {
  const b = new Builder();
  const mat = solidMaterial(scene, 'causeway', { detail: true });
  // Section, left to right: batter of stone into the water, the top of packed earth, the other batter.
  const W = WIDTH / 2;
  const section = [[-W - 1.6, BED], [-W - 0.4, 0.05], [-W, TOP - 0.1], [-W + 0.4, TOP], [W - 0.4, TOP], [W, TOP - 0.1], [W + 0.4, 0.05], [W + 1.6, BED]];
  const colours = ['#5a5348', '#7d7465', '#8f8573', '#a49580', '#8f8573', '#7d7465', '#5a5348'];
  colours.ao = [0.7, 0.85, 0.95, 1, 0.95, 0.85, 0.7];
  colours.end = '#6f675b';
  const cuts = BRIDGES.map(({ s, gap }) => [s - gap / 2, s + gap / 2]);
  const road = surface(scene, ROUTE, section, cuts);

  // The Coyoacan causeway, joining at Xoloc from the south-west; narrower.
  const xo = PLACES.xoloc, co = PLACES.coyoacan;
  const coy = [[xo[0], xo[1]], [xo[0] - 300, xo[1] - 900], co];
  const s7 = [[-5.1, BED], [-4, 0.05], [-3.5, TOP - 0.15], [3.5, TOP - 0.15], [4, 0.05], [5.1, BED]];
  const c7 = ['#5a5348', '#7d7465', '#a49580', '#7d7465', '#5a5348']; c7.ao = [0.7, 0.85, 1, 0.85, 0.7]; c7.end = '#6f675b';
  sweep(b, coy, s7, c7, { from: 25, step: 20, cuts: [[1500, 1507], [3200, 3207]] });

  // Nezahualcoyotl's dike (1449-50): about 16 km, almost straight from Atzacoalco to Iztapalapa, keeping Texcoco's
  // salt water off the city. Width 3.5 to 20 m in the sources; 8 m here, with stakes along both sides.
  const dike = [xz(19.496, -99.087), xz(19.444, -99.088), xz(19.36, -99.0905)];
  const sd = [[-5.5, BED], [-4.2, 0.0], [-4, 1.1], [4, 1.1], [4.2, 0.0], [5.5, BED]];
  const cd = ['#5a5348', '#6d6455', '#8a7f6c', '#6d6455', '#5a5348']; cd.ao = [0.7, 0.85, 1, 0.85, 0.7]; cd.end = '#6f675b';
  const dikeLen = 15400;
  const gates = [];
  for (let k = 1; k < 7; k++) { const s = (dikeLen * k) / 7; gates.push([s, s + 9]); }
  sweep(b, dike, sd, cd, { step: 40, cuts: gates });

  // The Tlacopan causeway west to the mainland, and the Tepeyac causeway north from Tlatelolco, seen from the temple.
  const west = [xz(19.4365, -99.1528), xz(19.4440, -99.1700), PLACES.tlacopan];
  sweep(b, west, s7, c7, { step: 30, cuts: [[300, 308], [1400, 1408], [2600, 2608]] });
  const north = [xz(19.4585, -99.1335), xz(19.472, -99.126), PLACES.tepeyac];
  sweep(b, north, s7, c7, { step: 30, cuts: [[400, 408], [1500, 1508]] });
  // The aqueduct from Chapultepec's springs: Cortés, "two conduits of masonry each two paces broad, and five feet deep",
  // along a causeway into the city (it met the Tlacopan causeway; its line here is a reconstruction).
  const aq = [PLACES.chapultepec, xz(19.4310, -99.1640), xz(19.4372, -99.1560)];
  const sa = [[-4.2, BED], [-3.2, 0.0], [-3, 1.2], [-2.9, 2.6], [-0.2, 2.6], [-0.2, 2.0], [0.2, 2.0], [0.2, 2.6], [2.9, 2.6], [3, 1.2], [3.2, 0.0], [4.2, BED]];
  const ca = ['#5a5348', '#6d6455', '#9b9282', '#c9c0ae', '#7c8a86', '#c9c0ae', '#7c8a86', '#c9c0ae', '#9b9282', '#6d6455', '#5a5348'];
  ca.ao = [0.7, 0.8, 0.9, 1, 0.7, 1, 0.7, 1, 0.9, 0.8, 0.7]; ca.end = '#6f675b';
  sweep(b, aq, sa, ca, { step: 30 });

  bridges(b);
  const fort = xoloc(b);
  const mesh = b.build(scene, 'causeways', mat);
  const stakes = palisade(scene);
  return { mesh, road, stakes, fort, walk: walkRibbon(scene) };
}

// --- The walked causeway's own surface: packed earth on top, dressed stone along the edges, rough stone down the
// sides into the water, wet where the lake laps it. Worked out per pixel from where it is, fading to plain colour
// with distance so nothing shimmers. ---
Effect.ShadersStore.tenoRoadVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 viewProjection;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying float vDepth;
void main() {
  vPos = position; vNormal = normal; vUv = uv;
  gl_Position = viewProjection * vec4(position, 1.0);
  // Depth per pixel (below): the causeway's long faces run right under your feet.
  vDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.tenoRoadFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<tenoLight>
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying float vDepth;
uniform sampler2D uEarth;
vec3 photo(vec2 uv) { vec3 c = texture2D(uEarth, uv, 0.5).rgb; return c * c * (0.7 + 0.3 * c) * 4.0; }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  float s = vUv.x, o = vUv.y, ao = abs(o);
  float dist = length(vPos - eye);
  // Fine detail fades out before it is smaller than a pixel.
  float fine = 1.0 - smoothstep(12.0, 70.0, dist), mid = 1.0 - smoothstep(60.0, 400.0, dist);
  // Wrapped, so the noise keeps its precision kilometres along.
  s = mod(s, 512.0);
  vec2 q = vec2(s, o);
  vec3 c;
  float wet = 0.0;
  if (ao < ${(WIDTH / 2 - 0.42).toFixed(2)}) {
    // Packed earth and gravel: lighter and smoother down the middle where everyone walks.
    float n = fbm(q * 0.9) * mid + 0.5 * (1.0 - mid);
    float grit = (vnoise(q * 14.0) - 0.5) * fine;
    float pebble = smoothstep(0.8, 0.86, vnoise(q * 17.0 + 3.1)) * fine;
    float worn = 1.0 - smoothstep(1.5, 4.2, ao);
    c = mix(srgb(vec3(0.55, 0.5, 0.42)), srgb(vec3(0.68, 0.63, 0.54)), n * 0.8 + worn * 0.25);
    c *= 1.0 + grit * 0.22;
    c = mix(c, srgb(vec3(0.62, 0.6, 0.56)), pebble * 0.5);
    // The earth itself, photographed: grit, cracks and small stones, at two sizes so that it doesn't repeat.
    vec3 e = photo(vUv / 2.3) * mix(vec3(1.0), photo(mat2(0.8, -0.6, 0.6, 0.8) * vUv / 9.1), 0.7);
    c *= mix(vec3(dot(e, vec3(0.333))), e, 0.5);
    // Ruts of feet and scattered stones at the sides, dust drifted to the edges.
    c *= 1.0 - 0.08 * smoothstep(3.0, 4.4, ao) * mid;
    // Mottling at the scale of a few metres, so the road doesn't read as one flat colour from a distance.
    c *= 1.0 + (fbm(q * 0.11 + 5.0) - 0.5) * 0.28;
    if (vUv.x > ${ROUTE_S[4].toFixed(1)}) {
      // In the city the street was laid with lime stucco, patched and worn through to the earth; swept, with dust
      // banked where the broom stops; damp where water was thrown down to lay the dust.
      float st = smoothstep(0.47, 0.53, fbm(q * vec2(0.06, 0.11) + 13.0));
      float crack = (1.0 - smoothstep(0.0, 0.015, abs(vnoise(q * 1.3 + 2.0) - 0.5))) * st * fine * smoothstep(0.55, 0.75, vnoise(q * 0.4 + 9.0));
      vec3 stucco = srgb(vec3(0.74, 0.71, 0.645)) * (1.0 + (vnoise(q * 3.0) - 0.5) * 0.12 * fine);
      c = mix(c, stucco * (1.0 - crack * 0.22), st * 0.85);
      float dust = smoothstep(0.55, 0.8, vnoise(q * vec2(0.5, 0.25) + 31.0)) * (1.0 - st * 0.6);
      c = mix(c, srgb(vec3(0.6, 0.53, 0.42)), dust * 0.35);
      float damp = smoothstep(0.74, 0.8, fbm(q * 0.09 + 41.0));
      c = mix(c, c * vec3(0.62, 0.62, 0.64), damp * 0.8);
      wet = max(wet, damp * 0.6);
      // Swept: fans of broom strokes a couple of metres across, the dust lying in the arcs between them (the lords
      // swept the ground before Moctezuma, Díaz). Each fan's strokes run round its own centre.
      vec2 cell = floor(q / vec2(2.6, 2.2)), cf = fract(q / vec2(2.6, 2.2));
      vec2 cen = vec2(h21(cell), h21(cell + 7.7)) * 0.6 + 0.2;
      float rr = length((cf - cen) * vec2(2.6, 2.2));
      float fan = (1.0 - smoothstep(0.6, 1.3, rr)) * step(0.35, h21(cell + 3.3));
      // Strokes in short broken arcs, not whole rings: on only over part of the circle and where the broom pressed.
      vec2 dv = (cf - cen) * vec2(2.6, 2.2);
      float ang = atan(dv.y, dv.x), a0 = h21(cell + 5.5) * 6.2832;
      float arc = smoothstep(0.9, 0.3, abs(mod(ang - a0 + 3.1416, 6.2832) - 3.1416));
      float strokes = (0.5 + 0.5 * sin(rr * 34.0 + vnoise(q * 3.0) * 4.0 + vnoise(vec2(ang * 3.0, rr * 9.0)) * 3.0)) * vnoise(vec2(ang * 7.0, rr * 4.0) + 3.0);
      c *= 1.0 + fan * (0.04 * mid + (strokes - 0.25) * 0.05 * fine * arc);
      c = mix(c, srgb(vec3(0.6, 0.54, 0.44)), smoothstep(1.15, 1.35, rr) * (1.0 - smoothstep(1.35, 1.6, rr)) * step(0.35, h21(cell + 3.3)) * 0.25 * mid);
      // Bare feet in the dust: small prints, thicker down the middle where the crowds walked.
      vec2 fc = floor(q / vec2(0.55, 0.3)), ff = fract(q / vec2(0.55, 0.3)) - 0.5;
      vec2 fo = vec2(h21(fc + 4.0), h21(fc + 9.0)) - 0.5;
      float print = 1.0 - smoothstep(0.7, 1.0, length((ff - fo * 0.5) * vec2(0.55, 0.3) / vec2(0.12, 0.05)));
      c *= 1.0 - print * step(0.55 - worn * 0.25, h21(fc + 2.0)) * 0.12 * fine * (1.0 - st * 0.5);
    }
  } else if (ao < ${(WIDTH / 2 + 0.02).toFixed(2)}) {
    // Dressed stone kerb: blocks about 0.9 m long.
    float id = floor(s / 0.9), j = fract(s / 0.9);
    float joint = (1.0 - smoothstep(0.0, 0.03, j) * smoothstep(1.0, 0.97, j)) * fine;
    float tone = h21(vec2(id, 7.0));
    c = srgb(mix(vec3(0.6, 0.57, 0.52), vec3(0.7, 0.66, 0.6), tone));
    c *= 1.0 - joint * 0.5 + (vnoise(q * 9.0) - 0.5) * 0.15 * fine;
  } else {
    // Rough stone down the batter in courses, wet near the water, green where it stays wet.
    float y = vPos.y;
    float row = floor(y / 0.34), off = fract(row * 0.37) * 0.8;
    float id = floor((s + off) / 0.75), jx = fract((s + off) / 0.75), jy = fract(y / 0.34);
    float joint = (1.0 - smoothstep(0.0, 0.05, jx) * smoothstep(1.0, 0.95, jx) * smoothstep(0.0, 0.08, jy) * smoothstep(1.0, 0.92, jy)) * mid;
    float tone = h21(vec2(id, row));
    c = srgb(mix(vec3(0.42, 0.4, 0.37), vec3(0.58, 0.54, 0.48), tone)) * (1.0 - joint * 0.45);
    float lap = 0.05 * sin(time * 1.6 + s * 0.45) + 0.03 * sin(time * 2.7 - s * 0.9);
    wet = 1.0 - smoothstep(lap + 0.06, lap + 0.4, y);
    c = mix(c, c * vec3(0.55, 0.62, 0.5), wet);
    c = mix(c, srgb(vec3(0.3, 0.34, 0.22)), wet * smoothstep(0.3, 0.0, y - lap) * 0.5);
    // A line of foam where the water breaks on the stone.
    float foam = smoothstep(0.05, 0.0, abs(y - lap - 0.02)) * fine * (0.6 + 0.4 * vnoise(vec2(s * 3.0, time)));
    c = mix(c, vec3(0.75), foam * 0.6);
  }
  vec3 n = normalize(vNormal);
  vec3 col = lit(c, n, ao > ${(WIDTH / 2).toFixed(2)} ? 0.85 : 1.0);
  // Wet stone shines towards the sun.
  vec3 v = normalize(vPos - eye);
  col += sunColor * pow(max(dot(reflect(v, n), sunDir), 0.0), 40.0) * wet * 0.3;
  gl_FragColor = vec4(finish(aerial(col, vPos)), 1.0);
  gl_FragDepthEXT = log2(vDepth) * ${(2 / Math.log2(FAR + 1)).toFixed(8)} * 0.5;
}`;

/** The walked causeway as one mesh with (s, offset) for the shader: its top, kerbs and sides. */
function surface(scene, pts, section, cuts) {
  const pos = [], nor = [], uv = [], ind = [];
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = S[S.length - 1];
  const spans = [];
  let s0 = 0;
  for (const c of [...cuts].sort((p, q) => p[0] - q[0])) { if (c[0] > s0) spans.push([s0, c[0]]); s0 = c[1]; }
  if (s0 < L) spans.push([s0, L]);
  // Each section corner twice (flat-shaded strips), with its offset across.
  const across = [];
  for (let j = 0; j < section.length - 1; j++) across.push([section[j], section[j + 1]]);
  for (const [a, z] of spans) {
    // The route is straight between its points, and the shader works the surface out per pixel from (s, offset), so
    // 25 m steps lose nothing; the route's own corners are kept exactly.
    const n = Math.max(1, Math.ceil((z - a) / 25));
    const ss = [...new Set([...Array.from({ length: n + 1 }, (_, k) => a + ((z - a) * k) / n), ...S.filter((v) => v > a && v < z)])].sort((p, q) => p - q);
    for (const [[o0, y0], [o1, y1]] of across) {
      const base = pos.length / 3;
      for (let k = 0; k < ss.length; k++) {
        const s = ss[k], p = along(s);
        // The face's normal: across (dz, -dx) and up, tilted by the section's slope.
        const ox = p.dz, oz = -p.dx, d = Math.hypot(o1 - o0, y1 - y0);
        const nx = (-(y1 - y0) / d) * ox, ny = (o1 - o0) / d, nz = (-(y1 - y0) / d) * oz;
        for (const [o, y] of [[o0, y0], [o1, y1]]) {
          pos.push(p.x + ox * o, y, p.z + oz * o); nor.push(nx, ny, nz); uv.push(s, o);
        }
        if (k) { const v = base + 2 * (k - 1); ind.push(v, v + 2, v + 3, v, v + 3, v + 1); }
      }
    }
  }
  const m = new Mesh('causeway-road', scene), vd = new VertexData();
  Object.assign(vd, { positions: pos, normals: nor, uvs: uv, indices: ind }); vd.applyToMesh(m);
  const mat = shaderMaterial(scene, 'causeway-road', { vertex: 'tenoRoad', fragment: 'tenoRoad' }, { attributes: ['position', 'normal', 'uv'], samplers: ['uEarth'] });
  const earth = new Texture(earthUrl, scene); earth.anisotropicFilteringLevel = 8; mat.setTexture('uEarth', earth);
  mat.backFaceCulling = false;
  m.material = mat; m.isPickable = false; m.renderingGroupId = 1; m.freezeWorldMatrix();
  return m;
}

/** Each gap's bridge: beams laid side by side across it on two sills, with a little room under for canoes. */
function bridges(b) {
  for (const { s, gap } of BRIDGES) {
    const p = along(s), yaw = Math.atan2(p.dx, p.dz);
    b.push(p.x, 0, p.z, yaw);
    const L = gap + 1.6;
    // Sills on the stone ends.
    for (const z of [-gap / 2 - 0.4, gap / 2 + 0.4]) b.box(0, z, TOP - 0.25, TOP, WIDTH - 0.4, 0.6, '#5d4630', { ao: [0.6, 0.9] });
    // Beams, 30 cm wide, laid with small gaps: they can be lifted away one by one.
    const n = Math.floor((WIDTH - 0.8) / 0.33);
    for (let k = 0; k < n; k++) {
      const x = -WIDTH / 2 + 0.4 + 0.165 + k * 0.33, h = 0.22 + ((k * 7919) % 5) * 0.012;
      b.box(x, 0, TOP - 0.02, TOP - 0.02 + h * 0.5, 0.3, L, k % 3 ? '#6e5539' : '#7a6044', { ao: [0.6, 1] });
    }
    // Stone faces of the abutments run down into the water (the sweep's ends); posts at the corners.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(sx * (WIDTH / 2 - 0.2), sz * (gap / 2 + 0.3), -1, TOP + 0.6, 0.16, 0.14, 7, '#4c3a28');
    b.pop();
  }
}

/** Xoloc: walls twelve feet (3.4 m) high with merlons round the junction, two gates, and two tower-shrines. */
function xoloc(b) {
  const p = along(XOLOC_S + 20), yaw = Math.atan2(p.dx, p.dz);
  b.push(p.x, TOP, p.z, yaw);
  const WALL = '#ddd5c4', BASE = '#a89c88', W2 = 15, L2 = 26, H = 3.4, T = 1.1;
  // Walls along both sides, and across the ends with a gate 5 m wide in each.
  b.box(-W2, 0, -0.6, H, T, 2 * L2, WALL, { ao: [0.7, 1] });
  b.box(W2, 0, -0.6, H, T, 2 * L2, WALL, { ao: [0.7, 1] });
  for (const z of [-L2, L2]) for (const sx of [-1, 1]) b.box(sx * (W2 + 2.5) / 2, z, -0.6, H, W2 - 2.5, T, WALL, { ao: [0.7, 1] });
  // Merlons along the tops.
  for (let z = -L2 + 0.8; z < L2; z += 1.6) for (const x of [-W2, W2]) b.box(x, z, H, H + 0.6, T, 0.8, WALL, { ao: [0.9, 1] });
  for (const z of [-L2, L2]) for (let x = -W2 + 0.8; x < W2; x += 1.6) if (Math.abs(x) > 3) b.box(x, z, H, H + 0.6, 0.8, T, WALL, { ao: [0.9, 1] });
  // The ground inside widens the causeway to the walls.
  // (In small squares: a few large ones would let the lake show through them near the eye.)
  b.floor(-W2, -L2, W2, L2, 0.02, '#a49580', 2.5);
  for (const sx of [-1, 1]) b.box(sx * (W2 - WIDTH / 2) / 2 + sx * WIDTH / 4, 0, -TOP - 2, -0.02, W2 - WIDTH / 2 + 2, 2 * L2 + 2, '#5a5348', { ao: [0.6, 0.9], noTop: true });
  // Two tower-shrines ("some buildings like towers, which are their oratories"), one each side, facing the road.
  for (const sx of [-1, 1]) temple(b, sx * 9.5, 8, 7, 6, -sx * Math.PI / 2);
  b.pop();
  return { x: p.x, z: p.z, yaw };
}

/** A small stepped temple with a shrine on top, base w x w, `tiers` high, facing local +z turned by yaw. Exported for the city. */
export function temple(b, x, z, w, tiers, yaw = 0, { stucco = '#e6dfd0', shrine = '#e9e2d4', band = '#8c3a2c', h = 1.25, lite = false } = {}) {
  b.push(x, 0, z, yaw);
  let s = w;
  for (let k = 0; k < tiers; k++) {
    b.tier(0, 0, k * h, (k + 1) * h, s, s, s - 0.5, s - 0.5, stucco, { ao: [0.75 + k * 0.03, 0.95] });
    s -= w * 0.11;
  }
  const top = tiers * h;
  // A stair up the front (+z), the alfardas beside it.
  const run = Math.min(top * 0.9, w * 0.55), sw = w * 0.32;
  // (Far off, the stair is a ramp of the same colour: its steps are under a pixel.)
  if (lite) b.poly([[sw / 2, 0, w / 2 + 0.3], [-sw / 2, 0, w / 2 + 0.3], [-sw / 2, top, w / 2 + 0.3 - run], [sw / 2, top, w / 2 + 0.3 - run]], '#d4ccbb', 0.9);
  else b.stairs(0, w / 2 - run / 2 + 0.3, 0, top, sw, run, Math.max(4, Math.round(top / 0.3)), '#d8d0bf', { riser: '#c9c0ae' });
  // The shrine: walls, a band of paint, a flat roof and a crest.
  const sz = s * 0.7, cz = -s * 0.12, fz = cz + sz * 0.4;
  b.box(0, cz, top, top + 2.8, sz, sz * 0.8, shrine, { ao: [0.66, 1] });
  // Doorway with a wooden lintel, a painted band, the roof and a crest of two stages with stepped merlons.
  b.box(0, fz + 0.01, top + 0.1, top + 2.0, sz * 0.32, 0.05, '#1c1713', { ao: [0.4, 0.5], noTop: true, faces: [0, 0, 1, 0] });
  b.box(0, fz + 0.06, top + 2.0, top + 2.22, sz * 0.32 + 0.6, 0.12, '#5a4230', { ao: [0.7, 0.9] });
  b.box(0, cz, top + 2.4, top + 2.8, sz + 0.06, sz * 0.8 + 0.06, band, { ao: [0.85, 1], noTop: true });
  b.box(0, cz, top + 2.8, top + 3.05, sz + 0.4, sz * 0.8 + 0.4, '#ddd5c4', { ao: [0.8, 1] });
  b.tier(0, cz - 0.2, top + 3.05, top + 4.2, sz * 0.8, sz * 0.45, sz * 0.75, sz * 0.4, band, { ao: [0.85, 1], top: '#e2dacb' });
  const m = lite ? 0 : Math.max(3, Math.round(sz * 0.8 / 0.9));
  for (let k = 0; k < m; k++) {
    const mx = -sz * 0.38 + (sz * 0.76 * (k + 0.5)) / m;
    b.box(mx, cz - 0.2 + sz * 0.2, top + 4.2, top + 4.5, 0.55, 0.22, '#ece6da', { ao: [0.9, 1] });
    b.box(mx, cz - 0.2 + sz * 0.2, top + 4.5, top + 4.75, 0.28, 0.22, '#ece6da', { ao: [0.9, 1] });
  }
  b.pop();
  return top;
}

/** Stakes along the causeway's sides where you are: a few hundred, moved along as you walk. */
function palisade(scene) {
  const base = MeshBuilder.CreateCylinder('stake', { height: 2.4, diameterTop: 0.13, diameterBottom: 0.16, tessellation: 4, cap: Mesh.CAP_END }, scene);
  const cols = [];
  const pos = base.getVerticesData('position');
  for (let k = 0; k < pos.length / 3; k++) { const top = pos[k * 3 + 1] > 0; cols.push(...(top ? [0.18, 0.13, 0.09, 1] : [0.08, 0.07, 0.05, 0.6])); }
  base.setVerticesData('color', cols, false, 4);
  base.material = solidMaterial(scene, 'stakes', { instanced: true });
  base.isPickable = false; base.renderingGroupId = 1;
  const N = 900, buf = new Float32Array(N * 16), tint = new Float32Array(N * 4).fill(1);
  base.thinInstanceSetBuffer('matrix', buf, 16, false);
  base.thinInstanceSetBuffer('tint', tint, 4, true);
  let last = -1e9;
  const m = new Matrix(), q = new Quaternion(), sc = new Vector3(), t = new Vector3();
  return {
    mesh: base,
    /** Lays the stakes round distance `s` along the causeway. */
    update(s) {
      if (Math.abs(s - last) < 25) return;
      last = s;
      let k = 0;
      for (let d = -110; d < 110 && k < N; d += 0.5) {
        const ss = s + d;
        if (ss < 0 || ss > CITY_S) continue;
        if (BRIDGES.some((br) => Math.abs(ss - br.s) < br.gap / 2 + 0.3)) continue;
        const p = along(ss);
        for (const side of [-1, 1]) {
          if (k >= N) break;
          const j = Math.sin(ss * 12.9898 + side * 78.233) * 43758.5453, r = j - Math.floor(j);
          const o = side * (WIDTH / 2 + 0.55 + r * 0.15);
          sc.set(1, 0.85 + r * 0.3, 1);
          q.copyFrom(Quaternion.RotationYawPitchRoll(r * 6, (r - 0.5) * 0.08, side * 0.05));
          t.set(p.x + p.dz * o, -0.75 + r * 0.25, p.z - p.dx * o);
          Matrix.ComposeToRef(sc, q, t, m);
          m.copyToArray(buf, k * 16);
          k++;
        }
      }
      for (; k < N; k++) { Matrix.ScalingToRef(0, 0, 0, m); m.copyToArray(buf, k * 16); }
      base.thinInstanceBufferUpdated('matrix');
      base.thinInstanceRefreshBoundingInfo(false);
    },
  };
}

/** The surface you walk on along the causeway and over its bridges: an invisible ribbon. */
function walkRibbon(scene) {
  const pos = [], ind = [];
  const step = 8, W = WIDTH / 2 - 0.3, END = ROUTE_S[ROUTE_S.length - 1];
  const n = Math.ceil(END / step);
  for (let k = 0; k <= n; k++) {
    const p = along((END * k) / n);
    pos.push(p.x - p.dz * W, TOP, p.z + p.dx * W, p.x + p.dz * W, TOP, p.z - p.dx * W);
    if (k) { const a = 2 * (k - 1); ind.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
  const m = new Mesh('walk-causeway', scene), vd = new VertexData();
  Object.assign(vd, { positions: pos, indices: ind }); vd.applyToMesh(m);
  m.isVisible = false; m.isPickable = true; m.freezeWorldMatrix();
  return m;
}

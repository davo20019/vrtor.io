// The Giza plateau around the Great Pyramid: the sky, the sun at Giza's latitude, the desert floor, and the other
// pyramids at their published sizes and places (survey.js, NEIGHBOURS).
import {
  Color3,
  Effect,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  ShaderMaterial,
  Texture,
  Vector3,
  Vector4,
} from '@babylonjs/core';
import { Geo, fbm, hash, noise2 } from './geom.js';
import { NEIGHBOURS } from './survey.js';

const BASE = import.meta.env.BASE_URL;

/** A stone, sand or wood material from the photographed surfaces (assets-src/giza/photo_textures.py). */
export function stone(scene, name, { albedo, normal = null, roughMap = null, tile = 1, rough = 1, bump = 1, tint = null }) {
  const m = new PBRMaterial(name, scene);
  const tex = (file, gamma) => {
    const t = new Texture(`${BASE}tex/${file}`, scene, { noMipmap: false, gammaSpace: gamma });
    t.uScale = t.vScale = 1 / tile;
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  m.albedoTexture = tex(albedo, true);
  if (normal) {
    m.bumpTexture = tex(normal, false);
    m.bumpTexture.level = bump;
  }
  if (roughMap) {
    // Roughness from the scan, in the green channel of a grey map.
    m.metallicTexture = tex(roughMap, false);
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = false;
    m.useRoughnessFromMetallicTextureAlpha = false;
  }
  if (tint) m.albedoColor = Color3.FromHexString(tint);
  m.metallic = 0;
  m.roughness = rough;
  m.environmentIntensity = 0.6;
  // Dry stone: no wet gleam towards a low sun.
  m.specularIntensity = 0.35;
  m.maxSimultaneousLights = 2;
  return m;
}

// ---------------------------------------------------------------- the sky

Effect.ShadersStore.gizaSkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
  gl_Position.z = gl_Position.w * 0.99999;
}`;

// The sky over Giza: blue overhead, paling fast into the dust that hangs over Cairo, thin high cloud (its shapes from a
// photographed sky, assets-src/giza/plateau_textures.py), the sun and the glow round it. Colours are linear light, put
// through the same exposure and ACES curve as Babylon gives the ground, so the haze on the ground and the sky's foot meet.
Effect.ShadersStore.gizaSkyFragmentShader = `
precision highp float;
varying vec3 vDir;
uniform vec3 toSun;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 haze;
uniform vec3 sunColor;
uniform vec3 glow;
uniform vec3 cityGlow;
uniform vec4 params; // haze depth, cloud, disc size, exposure
uniform sampler2D cloud;
vec3 aces(vec3 c) {
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b);
  return clamp(c, 0.0, 1.0);
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = clamp(h, 0.0, 1.0);
  float c = dot(d, toSun);
  float near = max(c, 0.0);
  vec3 col = mix(horizon, zenith, 1.0 - exp(-up * 3.2));
  // High cloud: lit by the sun, brightest looking towards it.
  float w = texture2D(cloud, vec2(atan(d.x, d.z) / 6.2831853 + 0.5, 0.0 + asin(up) / 1.5707963)).r * params.y * smoothstep(0.03, 0.2, h);
  col = mix(col, sunColor * (0.75 + 0.6 * near * near) + horizon * 0.35, clamp(w, 0.0, 0.85));
  // The dust: thickest at the horizon, glowing under the sun.
  float dust = exp(-up / params.x);
  col = mix(col, haze, dust);
  float g = pow(near, 5.0);
  col += glow * (g * 0.30 + pow(near, 40.0) * 0.55) * (0.35 + 0.65 * (1.0 - dust * 0.35)) * smoothstep(-0.12, 0.02, h + 0.06);
  col += cityGlow * exp(-up * 9.0) * (0.35 + 0.65 * clamp(dot(normalize(d.xz + 1e-5), vec2(0.75, 0.66)) * 0.5 + 0.5, 0.0, 1.0));
  float disc = smoothstep(params.z, params.z + (1.0 - params.z) * 0.35, c);
  col = mix(col, sunColor * 14.0 + glow * 6.0, disc * smoothstep(-0.01, 0.015, h));
  // Below the horizon the haze carries on, for what shows past the edge of the ground.
  col = mix(col, haze, smoothstep(0.0, -0.015, h));
  gl_FragColor = vec4(pow(aces(col * params.w), vec3(1.0 / 2.2)), 1.0);
}`;

const lin = (hex) => Color3.FromHexString(hex).toLinearSpace();

export function createSky(scene) {
  const sky = MeshBuilder.CreateSphere('sky', { diameter: 9000, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = new ShaderMaterial('sky', scene, { vertex: 'gizaSky', fragment: 'gizaSky' }, {
    attributes: ['position'],
    uniforms: ['worldViewProjection', 'toSun', 'zenith', 'horizon', 'haze', 'sunColor', 'glow', 'cityGlow', 'params'],
    samplers: ['cloud'],
  });
  const cloud = new Texture(`${BASE}tex/site_cloud.jpg`, scene, { noMipmap: true });
  cloud.wrapV = Texture.CLAMP_ADDRESSMODE;
  mat.setTexture('cloud', cloud);
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  sky.material = mat;
  sky.infiniteDistance = true;
  sky.isPickable = false;
  sky.applyFog = false;
  const params = new Vector4(0.1, 0.6, 0.99995, 1.5);
  const put = ({ toSun, zenith, horizon, haze, sunColor, glow, cityGlow, depth, clouds }) => {
    mat.setVector3('toSun', toSun);
    mat.setColor3('zenith', zenith);
    mat.setColor3('horizon', horizon);
    mat.setColor3('haze', haze);
    mat.setColor3('sunColor', sunColor);
    mat.setColor3('glow', glow);
    mat.setColor3('cityGlow', cityGlow);
    // The sun's disc is half a degree across; drawn a little larger, as the eye's glare does.
    params.set(depth, clouds, Math.cos(0.0075), scene.imageProcessingConfiguration.exposure);
    mat.setVector4('params', params);
  };
  return {
    mesh: sky,
    /** Colours in linear light: what setAtmosphere uses. */
    put,
    /** The sky by a few colours as they look on screen (sunDir: the way the light travels). */
    set(sunDir, { zenith, horizon, warmth }) {
      put({
        toSun: sunDir.scale(-1), zenith: zenith.toLinearSpace().scale(0.8), horizon: horizon.toLinearSpace().scale(0.8),
        haze: scene.fogColor.toLinearSpace(), sunColor: new Color3(1, 0.96, 0.88), glow: new Color3(1, 0.8, 0.5).scale(0.3 + 0.7 * warmth),
        cityGlow: Color3.Black(), depth: 0.1, clouds: 0.6,
      });
    },
  };
}

/**
 * The light and the air at each time of day, 21 March. Colours on screen are these through the scene's exposure and
 * ACES curve; the sky's are radiance, judged against photographs of the plateau at these hours.
 */
export const TIMES = [
  { id: 'dawn', hour: 6.22, name: 'Dawn', zenith: '#4c6688', horizon: '#c2a48e', haze: '#bd9a7e', sun: '#ff9a62', power: 1.7, sky: '#aea3a6', fill: 0.42, bounce: '#8a6a58', glow: '#ff9650', glowPower: 0.5, fog: 0.00024, clouds: 0.75, exposure: 1.35 },
  { id: 'morning', hour: 8.2, name: 'Morning', zenith: '#2f5d9f', horizon: '#93a9bd', haze: '#b3aea2', sun: '#ffe6c4', power: 3.7, sky: '#cdd3de', fill: 0.6, bounce: '#c4a376', glow: '#ffd9a0', glowPower: 0.3, fog: 0.0002, clouds: 0.55, exposure: 1.4 },
  { id: 'noon', hour: 12.3, name: 'Noon', zenith: '#295fae', horizon: '#93b2d0', haze: '#bcbfbd', sun: '#fff5e6', power: 4.3, sky: '#d6dbe4', fill: 0.62, bounce: '#cdb189', glow: '#fff0d8', glowPower: 0.22, fog: 0.00016, clouds: 0.6, exposure: 1.35 },
  { id: 'afternoon', hour: 15.8, name: 'Afternoon', zenith: '#335f9b', horizon: '#9faebb', haze: '#bcb09c', sun: '#ffe0b4', power: 3.8, sky: '#cdd0da', fill: 0.58, bounce: '#c4a376', glow: '#ffd290', glowPower: 0.36, fog: 0.0002, clouds: 0.6, exposure: 1.4 },
  { id: 'sunset', hour: 17.55, name: 'Sunset', zenith: '#4d6789', horizon: '#c6a98a', haze: '#c89872', sun: '#ff9c55', power: 2.6, sky: '#b8a598', fill: 0.42, bounce: '#9a7450', glow: '#ff8a3c', glowPower: 0.75, fog: 0.00026, clouds: 0.8, exposure: 1.4 },
  // The moon four days past full, high in the south-east; the city's sodium and LED glow on the dust.
  { id: 'night', hour: 21.5, name: 'Night', night: true, zenith: '#0a1024', horizon: '#121a30', haze: '#14192a', sun: '#a9bfe6', power: 0.6, sky: '#46567c', fill: 0.2, bounce: '#1c2030', glow: '#8090b0', glowPower: 0.1, fog: 0.00018, clouds: 0.12, exposure: 1.5, city: '#4a3a2c', cityHaze: '#262225' },
];

/** The way moonlight travels at night: the moon 47 degrees up, south-east. */
const MOON = new Vector3(-0.5, -0.73, 0.46).normalize();

/**
 * Sets the sun, the sky's fill light, the fog and the sky for TIMES[i]. `lights`: { sky, sun, fill } (createSky's
 * return, a DirectionalLight, a HemisphericLight). era: 'today' or 'built' (no city: clearer air, dark nights).
 * The caller redraws its shadow map and sky probe after. Returns { night, dir, alt }.
 */
export function setAtmosphere(scene, { sky, sun, fill }, i, era = 'today') {
  const t = TIMES[i], today = era !== 'built';
  const { dir: sunDir, alt } = sunAt(t.hour);
  const dir = t.night ? MOON.clone() : sunDir;
  scene.imageProcessingConfiguration.exposure = t.exposure;
  sun.direction = dir;
  sun.position = dir.scale(-450);
  sun.diffuse = lin(t.sun);
  sun.intensity = t.power;
  fill.diffuse = Color3.FromHexString(t.sky);
  fill.groundColor = Color3.FromHexString(t.bounce);
  fill.intensity = t.fill;
  const city = t.city && today ? lin(t.city) : Color3.Black();
  const haze = lin(t.night && today ? t.cityHaze : t.haze);
  scene.fogDensity = t.fog * (today ? 1 : 0.75);
  scene.fogColor = haze.add(city.scale(0.55)).toGammaSpace();
  sky.put({
    toSun: dir.scale(-1), zenith: lin(t.zenith), horizon: lin(t.horizon), haze, sunColor: t.night ? new Color3(0.1, 0.1, 0.095) : lin(t.sun),
    glow: lin(t.glow).scale(t.glowPower), cityGlow: city, depth: today ? 0.085 : 0.06, clouds: t.clouds,
  });
  return { night: !!t.night, dir, alt };
}

/**
 * The sun over Giza (29.98° N) at a time of day, on 21 March: the direction light travels. Solar time; the sun
 * rises due east at the equinox.
 */
export function sunAt(hour, lat = 29.979, decl = 0) {
  const H = ((hour - 12) * 15 * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180, d = (decl * Math.PI) / 180;
  const alt = Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H));
  // Azimuth from north, clockwise (east = 90°).
  const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(phi) * Math.sin(d) - Math.sin(phi) * Math.cos(d) * Math.cos(H));
  // Toward the sun: x east, z north.
  const to = new Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt));
  return { dir: to.scale(-1), alt };
}

// ---------------------------------------------------------------- the ground

/**
 * The desert floor: a grid of sand, tinted in broad patches so the texture's repeat doesn't show from the top of the
 * pyramid, fading into haze at its edge.
 */
/** The plateau's height: level round Khufu, rising under each neighbour to its base (survey.js, baseY). */
export function groundY(x, z) {
  let y = 0;
  for (const n of NEIGHBOURS) {
    const d = Math.max(Math.abs(x - n.centre[0]), Math.abs(z - n.centre[1])) - n.base / 2 - 25;
    const k = Math.max(0, Math.min(1, 1 - d / 220));
    y = Math.max(y, n.baseY * k * k * (3 - 2 * k));
  }
  return y;
}

export function createGround(scene, material) {
  const g = new Geo();
  const R = 2400, N = 96, step = (2 * R) / N;
  const tint = (x, z) => {
    const v = 0.88 + 0.2 * (fbm(x, z, 140, 3) - 0.5) + 0.08 * (fbm(x, z, 31, 4) - 0.5);
    return [v * 1.0, v * 0.97, v * 0.93];
  };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x0 = -R + i * step, z0 = -R + j * step, x1 = x0 + step, z1 = z0 + step;
      const q = [[x0, groundY(x0, z0), z0], [x1, groundY(x1, z0), z0], [x1, groundY(x1, z1), z1], [x0, groundY(x0, z1), z1]];
      // Counter-clockwise seen from above.
      g.quad(q[0], q[3], q[2], q[1], [q[0], q[3], q[2], q[1]].map((p) => [p[0] / 6, p[2] / 6]),
        [q[0], q[3], q[2], q[1]].map((p) => tint(p[0], p[2])));
    }
  }
  const m = g.mesh('plateau', scene);
  m.material = material;
  m.receiveShadows = true;
  m.isPickable = true;
  m.freezeWorldMatrix();
  return m;
}

/**
 * The rock round the foot: where the pavement was, its bed cut in the bedrock reaches 13 to 16 m out (P §27), grey
 * and littered, fading into the sand. A band of the core stone, darker at the foot.
 */
export function createApron(scene, material, half, y) {
  const g = new Geo();
  const reach = 22, steps = 6, under = 3;
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
    for (let k = 0; k < steps; k++) {
      const r0 = half - under + ((reach + under) * k) / steps, r1 = half - under + ((reach + under) * (k + 1)) / steps;
      const q = [[ax * r0, 0.08, az * r0], [bx * r0, 0.08, bz * r0], [bx * r1, 0.08, bz * r1], [ax * r1, 0.08, az * r1]];
      // Grey rock and grit at the foot, fading into the plain sand.
      const shade = (p) => {
        const d = Math.max(0, Math.max(Math.abs(p[0]), Math.abs(p[2])) - half);
        const t = Math.min(1, d / reach) ** 0.7;
        const v = 0.64 + 0.26 * t + 0.1 * (fbm(p[0], p[2], 5, 81) - 0.5) * (1 - t);
        return [v * (0.97 + 0.03 * t), v * (0.95 + 0.05 * t), v * (0.9 + 0.1 * t)];
      };
      const f = (p) => [p[0] / 6, p[2] / 6];
      const pts = Math.sign(ax * bz - az * bx) > 0 ? q : [q[1], q[0], q[3], q[2]];
      g.face(pts, [0, 1, 0], f, shade);
    }
  }
  const m = g.mesh('apron', scene);
  m.position.y = y;
  m.material = material;
  m.isPickable = true;
  m.receiveShadows = true;
  m.freezeWorldMatrix();
  return m;
}

// ---------------------------------------------------------------- the other pyramids

/**
 * A pyramid seen from afar: its stepped courses in runs, with the casing that still stands (Khafre's cap,
 * Menkaure's granite foot) smooth. `p`: centre [x, z], base, height, course height, `turn` (radians clockwise seen
 * from above, relative to Khufu's sides), cased: [[y0, y1, material, faces?]] with faces as 'nesw' letters.
 */
export function farPyramid(scene, p, coreMat, casedMats) {
  const g = new Geo();
  const caps = new Map();
  const half = p.base / 2;
  const tan = p.height / half;
  const halfAt = (y) => (p.height - y) / tan;
  const top = p.top ?? p.height;
  // As built the casing's edges are courses; today they are whatever the stone robbers left.
  const broken = !/-built$/.test(p.name);
  // From 300 m off and more, two courses read as one.
  const step = p.course * 1.9;
  const faces = [[0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]];
  const W = (nx, nz, tx, tz, u, s, y) => [nx * s + tx * u, y, nz * s + tz * u];
  for (let fi = 0; fi < 4; fi++) {
    const [nx, nz, tx, tz] = faces[fi];
    const stands = (u, y) => (p.cased ?? []).find((c) => {
      if (c[3] && !c[3].includes('nesw'[fi])) return false;
      if (!broken) return y >= c[0] && y <= c[1];
      const bite = 9 * (fbm(u + 400 * fi, 0, 34, p.seed) - 0.5) + 4 * (noise2(u + 400 * fi, y, 6, p.seed + 5) - 0.5);
      return y >= (c[0] > 0 ? c[0] + bite : -1) && y <= (c[1] < top - 1 ? c[1] + bite * 0.5 : top + 1);
    });
    const wholly = !broken && (p.cased ?? []).length;
    for (let y0 = 0, k = 0; y0 < top - 0.01; k++) {
      const y1 = Math.min(top, y0 + step);
      const h0 = halfAt(y0), h1 = halfAt(y1);
      const runs = wholly ? 1 : Math.max(1, Math.round((2 * h1) / 6.5));
      for (let r = 0; r < runs; r++) {
        const f0 = -1 + (2 * r) / runs, f1 = -1 + (2 * (r + 1)) / runs;
        const um = ((f0 + f1) / 2) * h0;
        const cased = stands(um, (y0 + y1) / 2);
        if (cased) {
          const geo = caps.get(cased[2]) ?? caps.set(cased[2], new Geo()).get(cased[2]);
          const q = [W(nx, nz, tx, tz, f0 * h0, h0, y0), W(nx, nz, tx, tz, f1 * h0, h0, y0), W(nx, nz, tx, tz, f1 * h1, h1, y1), W(nx, nz, tx, tz, f0 * h1, h1, y1)];
          // Weathered: streaked down the slope, a little different block to block.
          const v = 0.42 + 0.24 * noise2(um + 300 * fi, y0 * 0.15, 7, p.seed) + 0.08 * hash(fi, k, r, 2);
          const t = broken ? Array(4).fill([v * 1.04, v * 0.98, v * 0.88]) : 0.95 + 0.05 * hash(fi, k, 2);
          geo.quad(q[0], q[1], q[2], q[3], q.map((v) => [(v[0] * tx + v[2] * tz) / 2, v[1] / 2]), t);
          // The broken edge shows its thickness.
          if (broken && y0 > 1 && !stands(um, y0 - step / 2)) geo.face([q[0], q[1], W(nx, nz, tx, tz, f1 * (h0 - 2.2), h0 - 2.2, y0), W(nx, nz, tx, tz, f0 * (h0 - 2.2), h0 - 2.2, y0)], [0, -1, 0], (v) => [v[0] / 2, v[2] / 2], () => 0.35);
          continue;
        }
        // A step: the riser at the line of the casing less a recess, its tread back to the next riser.
        const s = h1 - p.recess, u0 = s * f0, u1 = s * f1;
        const rec = 0.5 * hash(fi, k, r, p.seed) ** 2 + (hash(fi, k, r, p.seed + 1) > 0.93 ? 0.9 : 0);
        const ss = s - rec, b = Math.max(0, halfAt(y1 + step) - p.recess - 1.4);
        const t = (0.98 + 0.28 * hash(fi, k, r, p.seed + 2)) * (0.86 + 0.28 * fbm(um + 300 * fi, y0, 16, p.seed));
        const drop = step * 0.25 * hash(fi, k, r, p.seed + 3) ** 2;
        const cl = (u, d) => Math.max(-d, Math.min(d, u));
        const fq = [W(nx, nz, tx, tz, u0, ss, y0), W(nx, nz, tx, tz, u1, ss, y0), W(nx, nz, tx, tz, u1, ss, y1 - drop), W(nx, nz, tx, tz, u0, ss, y1 - drop)];
        g.quad(fq[0], fq[1], fq[2], fq[3], fq.map((v) => [(v[0] * tx + v[2] * tz) / 2, v[1] / 2]), [t * 0.6, t * 0.6, t, t]);
        const tq = [W(nx, nz, tx, tz, cl(u0, ss), ss, y1 - drop), W(nx, nz, tx, tz, cl(u1, ss), ss, y1 - drop), W(nx, nz, tx, tz, cl(u1, b), b, y1), W(nx, nz, tx, tz, cl(u0, b), b, y1)];
        g.quad(tq[0], tq[1], tq[2], tq[3], tq.map((v) => [(v[0] * tx + v[2] * tz) / 2, (v[0] * nx + v[2] * nz) / 2]), [t * 1.04, t * 1.04, t * 0.7, t * 0.7]);
      }
      y0 = y1;
    }
  }
  // Dark behind the gaps between the stones.
  if (broken) {
    for (let fi = 0; fi < 4; fi++) {
      const [nx, nz, tx, tz] = faces[fi], b = half - p.recess - 3.2, c = Math.max(0, halfAt(top) - p.recess - 3.2), hi = top - (halfAt(top) > 4 ? 1 : 5);
      const q = [W(nx, nz, tx, tz, -b, b, 0), W(nx, nz, tx, tz, b, b, 0), W(nx, nz, tx, tz, c, c, hi), W(nx, nz, tx, tz, -c, c, hi)];
      g.quad(q[0], q[1], q[2], q[3], q.map((v) => [(v[0] * tx + v[2] * tz) / 2, v[1] / 2]), 0.4);
    }
  }
  const meshes = [];
  const core = g.mesh(`${p.name}-core`, scene);
  core.material = coreMat;
  meshes.push(core);
  for (const [key, geo] of caps) {
    const m = geo.mesh(`${p.name}-casing-${key}`, scene);
    m.material = casedMats[key];
    meshes.push(m);
  }
  for (const m of meshes) {
    m.position.set(p.centre[0], p.baseY ?? 0, p.centre[1]);
    m.rotation.y = p.turn ?? 0;
    m.isPickable = false;
    m.receiveShadows = true;
    m.freezeWorldMatrix();
  }
  return meshes;
}

export { NEIGHBOURS };

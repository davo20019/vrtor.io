// The lake's surface: a sum of Gerstner waves, the same in the shader and in JavaScript (the boats ride them), with
// fine ripples from a tiling normal map, whitecaps where crests crowd together, the sky reflected, and the
// lake's olive-green body (spring: the yearly Peridinium bloom, lake.md).
//
// Waves (storm.md): an easterly at about 20 m/s over a 3 to 8 km fetch raises a short, steep sea, Hs 0.6 to 1.1 m,
// peak period 2.6 to 3.3 s, wavelength 11 to 17 m, steepness Hs/L 0.08 to 0.10, running toward the west. Here
// Hs 1.1 m (the top of that range: a violent storm), peak 14 m (3.0 s). In the scene the sea builds in about 20 s instead of the 45 to 90 minutes a real
// one takes: time is shortened, and the card says so. The dusk breeze is the dying westerly, Hs about 0.1 m.
import { Effect, Mesh, RawTexture, ShaderMaterial, Texture, Vector3, VertexData, Constants, Matrix } from '@babylonjs/core';
import { AIR_UNIFORMS } from './sky.js';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

const G = 9.81, NW = 10, NB = 3;
const deg = (d) => (d * Math.PI) / 180;
/** [wavelength m, direction off the wind deg, weight] */
const STORM = [[14, 0, 1.0], [10, -18, 0.75], [18, 12, 0.55], [7.5, 25, 0.5], [5.2, -30, 0.35], [3.6, 8, 0.25]];
const BREEZE = [[4.2, 0, 1.0], [2.7, 22, 0.7], [1.8, -26, 0.5], [1.15, 10, 0.4]];
const HS_STORM = 1.1, HS_BREEZE = 0.16;
const Q = 1.5;

function component(list, hs) {
  const w2 = list.reduce((s, [, , w]) => s + w * w, 0);
  const scale = Math.sqrt((hs * hs) / 8 / w2);
  return list.map(([L, off, w], i) => ({ L, off, a: w * scale, k: (2 * Math.PI) / L, omega: Math.sqrt(G * ((2 * Math.PI) / L)), phase: (i * 2.399 + L * 0.77) % (2 * Math.PI) }));
}
const STORM_W = component(STORM, HS_STORM), BREEZE_W = component(BREEZE, HS_BREEZE);

/** The sea's state: storm and breeze levels (0..1) and where each wind blows from (bearing, deg). */
export function createSea() {
  const sea = {
    storm: 0, breeze: 0, stormFrom: 80, breezeFrom: 270, time: 0,
    /** Per wave: [dirX, dirZ, k, omega] and [amp, Q, phase, L]. */
    waves() {
      const out = [];
      const add = (set, from, level) => {
        for (const w of set) {
          const b = deg(from + 180 + w.off);             // travel direction (bearing)
          out.push({ dx: Math.sin(b), dz: Math.cos(b), k: w.k, omega: w.omega, a: w.a * level, phase: w.phase, L: w.L });
        }
      };
      add(STORM_W, sea.stormFrom, Math.pow(sea.storm, 1.2));
      add(BREEZE_W, sea.breezeFrom, sea.breeze);
      return out;
    },
    /** Surface height (m) at lake-frame x, z, now. */
    height(x, z, list = sea.waves()) {
      let y = 0, sx = 0, sz = 0;
      // one step of inverting the horizontal shift, so a floating point sits where its crest is
      for (const w of list) {
        const th = w.k * (w.dx * x + w.dz * z) - w.omega * sea.time + w.phase;
        sx += Q * w.a * w.dx * Math.cos(th); sz += Q * w.a * w.dz * Math.cos(th);
      }
      for (const w of list) {
        const th = w.k * (w.dx * (x - sx) + w.dz * (z - sz)) - w.omega * sea.time + w.phase;
        y += w.a * Math.sin(th);
      }
      return y;
    },
  };
  return sea;
}

/** A tiling normal map of fine ripples: plane waves with whole cycles across the tile, so it has no seams. */
function rippleTexture(scene) {
  const N = 256, h = new Float32Array(N * N);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 40; k++) {
    const fx = Math.round((rnd() - 0.5) * 18), fz = Math.round((rnd() - 0.5) * 18);
    if (!fx && !fz) continue;
    const amp = 1 / Math.pow(Math.hypot(fx, fz), 1.4), ph = rnd() * 6.283;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] += amp * Math.sin((2 * Math.PI * (fx * i + fz * j)) / N + ph);
  }
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gx = h[j * N + ((i + 1) % N)] - h[j * N + ((i + N - 1) % N)], gz = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i];
    const n = new Vector3(-gx * 6, 1, -gz * 6).normalize();
    const o = (j * N + i) * 4;
    data[o] = (n.x * 0.5 + 0.5) * 255; data[o + 1] = (n.z * 0.5 + 0.5) * 255; data[o + 2] = n.y * 255; data[o + 3] = 255;
  }
  const t = new RawTexture(data, N, N, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 4;
  return t;
}

const WAVE_GLSL = /* glsl */ `
uniform vec4 uW[${NW}]; uniform vec4 uA[${NW}]; uniform float uTime;
// returns displacement; n gets the normal, j how crowded the crests are (1 open, under 0.5 folding)
vec3 gerstner(vec2 p, float dist, out vec3 n, out float j) {
  vec3 d = vec3(0.0); vec3 t = vec3(0.0); j = 1.0;
  float nx = 0.0, nz = 0.0, ny = 1.0;
  for (int i = 0; i < ${NW}; i++) {
    vec4 w = uW[i], a = uA[i];
    float fade = 1.0 - smoothstep(a.w * 7.0, a.w * 28.0, dist);
    float A = a.x * fade;
    float th = w.z * dot(w.xy, p) - w.w * uTime + a.z;
    float s = sin(th), c = cos(th);
    d.xz += a.y * A * w.xy * c;
    d.y += A * s;
    float wa = w.z * A;
    nx -= w.x * wa * c; nz -= w.y * wa * c; ny -= a.y * wa * s;
    j -= a.y * wa * s;
  }
  n = normalize(vec3(nx, ny, nz));
  return d;
}`;
Effect.IncludesShadersStore.galileeWaves = WAVE_GLSL;

/**
 * The lake: a disc of rings round the viewer (fine near, coarse far), drawn in the lake's frame and carried into
 * the world by `root`. `boats()` gives up to three lake-to-boat matrices: the water is kept out of their hulls.
 */
export function createLake(scene, { air, sea, root, mask, shadow, box, hull }) {
  const rings = [], R0 = 0.35, F = 1.065, SEG = 144;
  for (let r = R0; r < 40000; r *= F) rings.push(r);
  const pos = [0, 0, 0], idx = [];
  for (let i = 0; i < rings.length; i++) for (let s = 0; s < SEG; s++) {
    const a = (s / SEG) * Math.PI * 2 + (i % 2) * (Math.PI / SEG);
    pos.push(Math.cos(a) * rings[i], 0, Math.sin(a) * rings[i]);
  }
  for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < SEG; s++) {
    const a = 1 + i * SEG + s, b = 1 + i * SEG + ((s + 1) % SEG), c = a + SEG, d = b + SEG;
    idx.push(a, b, c, b, d, c);
  }
  const mesh = new Mesh('lake', scene);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.applyToMesh(mesh);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const ripples = rippleTexture(scene);
  const sheer = hull.sheer.map((s) => s[2]);
  const mat = new ShaderMaterial('lake', scene, {
    vertexSource: /* glsl */ `precision highp float;
      attribute vec3 position;
      uniform mat4 world, viewProjection; uniform vec3 uEye;
      varying vec3 vP; varying vec3 vN; varying float vJ; varying float vDist;
      #include<galileeWaves>
      void main() {
        vec2 p = uEye.xz + position.xz;
        float dist = length(position.xz);
        vec3 n; float j;
        vec3 d = gerstner(p, dist, n, j);
        vP = vec3(p.x, 0.0, p.y) + d; vN = n; vJ = j; vDist = dist;
        gl_Position = viewProjection * world * vec4(vP, 1.0);
      }`,
    fragmentSource: /* glsl */ `precision highp float;
      varying vec3 vP; varying vec3 vN; varying float vJ; varying float vDist;
      uniform vec3 uEye; uniform vec4 uBox; uniform sampler2D uMask, uShadow, uRipple, uSkyline;
      uniform float uTime, uRough, uFoam, uSpread, uLoa;
      uniform vec2 uDrift;
      uniform mat4 uBoat[${NB}]; uniform float uBoats; uniform float uSheer[23];
      #include<galileeAir>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float sheerAt(float u) { float x = clamp(u / uLoa, 0.0, 1.0) * 22.0; int i = int(floor(x)); float f = fract(x);
        float a = 0.0, b = 0.0; for (int k = 0; k < 23; k++) { if (k == i) a = uSheer[k]; if (k == i + 1) b = uSheer[k]; } return mix(a, b, f); }
      void main() {
        vec2 uv = vec2((vP.x - uBox.x) / (uBox.y - uBox.x), (uBox.w - vP.z) / (uBox.w - uBox.z));
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || texture2D(uMask, uv).r < 0.02) discard;
        for (int b = 0; b < ${NB}; b++) {
          if (float(b) >= uBoats) break;
          vec3 q = (uBoat[b] * vec4(vP, 1.0)).xyz;
          float u = q.z + uLoa * 0.5;
          if (u > 0.05 && u < uLoa - 0.05 && abs(q.x) < sheerAt(u) - 0.035 && q.y < 2.4) discard;
        }
        vec3 v = vP - uEye; float dist = length(v); vec3 vd = v / dist;
        // fine ripples, two scales drifting with the wind, flattened as they shrink under a pixel
        vec2 r1 = vP.xz / 5.3 + uDrift * uTime * 0.09, r2 = vP.xz / 1.7 - uDrift.yx * uTime * 0.17;
        vec3 a1 = texture2D(uRipple, r1).xzy * 2.0 - 1.0, a2 = texture2D(uRipple, r2).xzy * 2.0 - 1.0;
        float fw = (fwidth(vP.x) + fwidth(vP.z)) * uSpread;
        float k1 = (1.0 - smoothstep(0.25, 1.4, fw)) * uRough, k2 = (1.0 - smoothstep(0.08, 0.45, fw)) * uRough;
        float chop = 0.55 + 0.4 * uFoam;
        vec3 n = normalize(vN + vec3(a1.x, 0.0, a1.z) * chop * k1 + vec3(a2.x, 0.0, a2.z) * 0.35 * k2);
        vec3 nv = normalize(vec3(n.x * 0.6, n.y, n.z * 0.6));
        float cosv = max(dot(-vd, nv), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
        // ripples too small to see still tilt the surface: far off, less of the sky comes back
        // (only where there are ripples to lose: a glassy lake keeps all of its mirror)
        float k2f = 1.0 - smoothstep(0.08, 0.45, fw);
        fres *= (1.0 - 0.32 * uRough * (1.0 - k2f)) * (1.0 - 0.35 * uFoam);
        vec3 rd = reflect(vd, nv); rd.y = abs(rd.y);
        vec3 sky = cloudsOver(rd, skyColor(rd));
        // the hills round the lake, mirrored: their skyline seen from here (setSkyline), edge kept a pixel soft
        float az = atan(rd.x, rd.z);
        vec4 sk = texture2D(uSkyline, vec2(az / 6.2831853 + 0.5, 0.5));
        float tanR = rd.y / max(length(rd.xz), 1e-3), tanE = sk.r * 0.25;
        float edge = fwidth(tanR) * 1.5 + 0.002;
        float hill = (1.0 - smoothstep(tanE - edge, tanE + edge, tanR)) * sk.a;
        // low in the mirror the shore hills (near, dark), deeper down the far ridges (hazier), as they stand above it
        float tq = clamp(tanR / max(tanE, 1e-4), 0.0, 1.0);
        vec3 hd = normalize(vec3(rd.x, tanR * length(rd.xz), rd.z));
        vec3 hillC = vec3(0.05, 0.055, 0.04) * (uAmb * 1.3 + uSunCol * 0.3 * max(uSunDir.y + 0.05, 0.0));
        sky = mix(sky, airOver(hillC, hd, mix(sk.b, sk.g, tq) * 32000.0), hill);
        float sh = (uv.x > 0.0) ? texture2D(uShadow, uv).r : 1.0;
        // water body: olive green (spring bloom), lit from above and by the sky
        vec3 body = vec3(0.026, 0.046, 0.034) * (uAmb * 2.2 + uSunCol * max(uSunDir.y, 0.0) * sh * 0.6);
        vec3 c = mix(body, sky, fres);
        // sun glitter, widened by how much the normal turns within the pixel (flicker rule)
        vec3 hv = normalize(uSunDir - vd);
        float spread = 0.5 * (length(dFdx(n)) + length(dFdy(n))) * uSpread;
        float rough = 0.025 + spread * 0.6 + 0.04 * uRough;
        float spec = pow(max(dot(nv, hv), 0.0), 2.0 / (rough * rough)) / (rough * 40.0);
        c += uSunCol * spec * sh * fres * 6.0;
        // whitecaps where the crests fold, broken up, streaked along the wind
        vec2 sw = vec2(dot(vP.xz, uDrift), dot(vP.xz, vec2(-uDrift.y, uDrift.x)));
        float streak = vnoise(sw * vec2(0.35, 1.6) + uTime * 0.2) * vnoise(vP.xz * 0.9 - uDrift * uTime * 0.6);
        // breaking: where the crests crowd and fold, and on the highest crests in patches that come and go
        // (whitecap cover about 10 to 22% at 20 to 25 m/s, Monahan and O'Muircheartaigh 1980)
        float patchN = vnoise(sw * vec2(0.12, 0.3) + vec2(-uTime * 0.5, uTime * 0.07));
        float crest = smoothstep(0.2, 0.75, vP.y) * smoothstep(0.35, 0.7, patchN);
        float foam = max(smoothstep(0.95, 0.5, vJ), crest) * uFoam;
        // torn into lace: finer noise, faded to its mean as it nears a pixel
        vec2 lp = vP.xz * 1.9 - uDrift * uTime * 0.8;
        float lace = mix(smoothstep(0.3, 0.7, vnoise(lp) * 0.6 + vnoise(lp * 2.7) * 0.4), 0.5, smoothstep(0.2, 0.7, fw * 2.7));
        foam = clamp(foam * (0.35 + streak * 1.1) * (0.4 + 1.2 * lace), 0.0, 1.0) + uFoam * 0.3 * smoothstep(0.45, 0.8, streak);
        // spume: long thin streaks blown along the wind, faded to their average as they near a pixel (flicker rule)
        vec2 sp = sw * vec2(0.05, 1.3) + vec2(-uTime * 0.35, 0.0);
        float spw = (fwidth(sp.x) + fwidth(sp.y)) * uSpread;
        float spume = mix(smoothstep(0.6, 0.78, vnoise(sp)), 0.12, smoothstep(0.3, 0.9, spw)) * uFoam * 0.55;
        foam = max(foam, spume);
        // far off, foam patches shrink under a pixel: settle to their average cover (flicker rule)
        foam = mix(foam, 0.16 * uFoam, smoothstep(0.3, 1.6, fw));
        foam *= 1.0 - smoothstep(90.0, 400.0, vDist) * 0.6;
        // foam scatters the whole sky's light: as bright as the sky overhead and round about, far above the dark water
        vec3 white = vec3(0.85) * (uAmb * 2.4 + uZenith * 0.45 + uHorizon * 0.55 + uSunCol * max(uSunDir.y, 0.0) * sh);
        c = mix(c, white, clamp(foam, 0.0, 0.85));
        gl_FragColor = vec4(toScreen(airOver(c, vd, dist)), 1.0);
      }`,
  }, {
    attributes: ['position'],
    uniforms: ['world', 'viewProjection', 'uEye', 'uW', 'uA', 'uTime', 'uBox', 'uRough', 'uFoam', 'uSpread', 'uDrift', 'uBoat', 'uBoats', 'uSheer', 'uLoa', ...AIR_UNIFORMS],
    samplers: ['uMask', 'uShadow', 'uRipple', 'uSkyline'],
  });
  mat.setTexture('uMask', mask);
  mat.setTexture('uShadow', shadow);
  mat.setTexture('uRipple', ripples);
  const SKY_N = 512, skyData = new Uint8Array(SKY_N * 4);
  const skyline = new RawTexture(skyData, SKY_N, 1, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  skyline.wrapU = Texture.WRAP_ADDRESSMODE; skyline.wrapV = Texture.CLAMP_ADDRESSMODE;
  mat.setTexture('uSkyline', skyline);
  mat.backFaceCulling = false;
  let boats = [];
  const W = new Float32Array(NW * 4), A = new Float32Array(NW * 4), B = new Float32Array(NB * 16);
  mat.onBindObservable.add(() => {
    const e = mat.getEffect();
    air.bind(e);
    const list = sea.waves();
    W.fill(0); A.fill(0);
    list.slice(0, NW).forEach((w, i) => { W.set([w.dx, w.dz, w.k, w.omega], i * 4); A.set([w.a, Q, w.phase, w.L], i * 4); });
    e.setArray4('uW', W); e.setArray4('uA', A);
    e.setFloat('uTime', sea.time);
    e.setVector3('uEye', air.eye);
    e.setFloat4('uBox', box.x0, box.x1, box.z0, box.z1);
    const wind = Math.max(sea.storm, sea.breeze * 0.5);
    e.setFloat('uRough', 0.004 + 0.996 * wind);   // glassy when there is no wind: a mirror
    e.setFloat('uFoam', Math.max(0, sea.storm - 0.25) / 0.75);
    e.setFloat('uSpread', TEXTURE_SPREAD ?? 1);
    const from = deg((sea.storm > sea.breeze * 0.4 ? sea.stormFrom : sea.breezeFrom) + 180);
    e.setFloat2('uDrift', Math.sin(from), Math.cos(from));
    B.fill(0);
    boats.slice(0, NB).forEach((m, i) => m.copyToArray(B, i * 16));
    e.setMatrices('uBoat', B);
    e.setFloat('uBoats', Math.min(NB, boats.length));
    e.setArray('uSheer', sheer);
    e.setFloat('uLoa', hull.loa);
  });
  mesh.material = mat;
  return {
    mesh,
    setBoats(list) { boats = list; },
    /** The skyline round lake-frame x, z for the hills' reflection: per direction, how high the hills stand. */
    setSkyline(site, x0, z0) {
      // per direction: the skyline's height (tan), how far its summit is, and how far the shore is; then smoothed
      // round the circle so that no direction jumps from its neighbour (a jump showed as a light band in the mirror)
      const tan = new Float32Array(SKY_N), far = new Float32Array(SKY_N), near = new Float32Array(SKY_N);
      for (let i = 0; i < SKY_N; i++) {
        const az = (i / SKY_N - 0.5) * 2 * Math.PI, dx = Math.sin(az), dz = Math.cos(az);
        let best = 0, bd = 0, shore = 0;
        for (let r = 60; r < 32000; r = r * 1.025 + 15) {
          const h = site.at(x0 + dx * r, z0 + dz * r);
          if (!Number.isFinite(h)) continue;
          if (!shore && h > 1) shore = r;
          const t = (h - (r * r) / 12.74e6) / r;
          if (t > best) { best = t; bd = r; }
        }
        tan[i] = best; far[i] = bd || 20000; near[i] = shore || far[i];
      }
      const K = [1, 4, 6, 4, 1], sm = (a, i) => K.reduce((s, k, j) => s + k * a[(i + j - 2 + SKY_N) % SKY_N], 0) / 16;
      for (let i = 0; i < SKY_N; i++) {
        const t = sm(tan, i);
        skyData.set([Math.min(255, Math.round(t * 4 * 255)), Math.round((Math.min(sm(far, i), 39999) / 40000) * 255),
          Math.round((Math.min(sm(near, i), 39999) / 40000) * 255), Math.round(255 * Math.min(1, t / 0.004))], i * 4);
      }
      skyline.update(skyData);
    },
  };
}

/**
 * Water inside the boat: a level sheet (it stays level as the boat rolls, so it runs from side to side), cut to the
 * inside of the planking at its height, `depth` metres over the ceiling boards.
 */
export function createBilge(scene, { air, boatNode, hull, root }) {
  const mesh = MeshPlane(scene);
  const nu = hull.utab.length, nh = hull.htab.length;
  const data = new Float32Array(nu * nh * 4);
  for (let a = 0; a < nu; a++) for (let b = 0; b < nh; b++) data[(b * nu + a) * 4] = hull.inner[a][b];
  const tab = new RawTexture(data, nu, nh, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_FLOAT);
  tab.wrapU = tab.wrapV = Texture.CLAMP_ADDRESSMODE;
  const mat = new ShaderMaterial('bilge', scene, {
    vertexSource: /* glsl */ `precision highp float;
      attribute vec3 position; uniform mat4 world, viewProjection; varying vec3 vW;
      void main() { vec4 w = world * vec4(position, 1.0); vW = w.xyz; gl_Position = viewProjection * w; }`,
    fragmentSource: /* glsl */ `precision highp float;
      varying vec3 vW;
      uniform mat4 uInv; uniform sampler2D uTab; uniform float uLoa, uHmax, uTime, uChurn; uniform vec3 uEyeW;
      #include<galileeAir>
      void main() {
        vec3 q = (uInv * vec4(vW, 1.0)).xyz;
        float u = q.z + uLoa * 0.5;
        float b = texture2D(uTab, vec2(clamp(u / uLoa, 0.0, 1.0), clamp(q.y / uHmax, 0.0, 1.0))).r;
        if (u < 1.75 || u > 7.3 || abs(q.x) > b) discard;
        vec3 vd = normalize(vW - uEyeW);
        // water thrown about: a slow slosh from side to side and short choppy ripples, more as the boat labours
        float k = 0.12 + 0.35 * uChurn;
        float r1 = sin(q.x * 7.0 + uTime * 3.1) * sin(q.z * 5.0 - uTime * 2.3);
        float r2 = sin(q.x * 3.1 - q.z * 4.3 + uTime * 4.7) * 0.6;
        vec3 n = normalize(vec3((r1 + r2) * k, 1.0, (r1 - r2) * k * 0.8));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-vd, n), 0.0), 5.0);
        vec3 rd = reflect(vd, n); rd.y = abs(rd.y);
        // murky: lake water stirred with the silt off the boat's floor
        vec3 body = vec3(0.055, 0.05, 0.034) * (uAmb * 2.2 + uSunCol * 0.3);
        vec3 c = mix(body, skyColor(rd), fres * 0.75);
        // froth where it slaps against the planking and round the frames
        float edgeF = smoothstep(b - 0.12, b, abs(q.x)) * (0.5 + 0.5 * sin(q.z * 11.0 + uTime * 5.0));
        c = mix(c, vec3(0.55) * (uAmb * 2.0 + uSunCol * 0.2), clamp(edgeF * uChurn * 0.7, 0.0, 0.7));
        gl_FragColor = vec4(toScreen(c), 0.9);
      }`,
  }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'uInv', 'uLoa', 'uHmax', 'uTime', 'uEyeW', ...AIR_UNIFORMS], samplers: ['uTab'], needAlphaBlending: true });
  mat.setTexture('uTab', tab);
  mat.backFaceCulling = false;
  const inv = new Matrix();
  let level = 0, time = 0, eyeW = new Vector3();
  mat.onBindObservable.add(() => {
    const e = mat.getEffect();
    air.bind(e);
    boatNode.getWorldMatrix().invertToRef(inv);
    e.setMatrix('uInv', inv);
    e.setFloat('uLoa', hull.loa); e.setFloat('uHmax', hull.htab[hull.htab.length - 1]); e.setFloat('uTime', time);
    e.setVector3('uEyeW', eyeW);
    e.setFloat('uChurn', churn);
  });
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  let churn = 0;
  const tilt = { x: 0, z: 0, vx: 0, vz: 0 };
  return {
    mesh,
    /** `depth` over the ceiling (m); the sheet is put level through the boat's middle at that height. */
    update(depth, t, eye, motion = null, storm = 0, dt = 0.016) {
      time = t; eyeW = eye; level = depth; churn = storm;
      // sloshing: the sheet lags the hull's roll and pitch and overshoots (a damped spring), so it runs to one side
      // and back; it stays near level, as water does
      if (motion) {
        const kz = -motion.rollV * 0.35, kx = motion.pitchV * 0.25;
        tilt.vz += ((kz - tilt.z) * 18 - tilt.vz * 3) * dt; tilt.z += tilt.vz * dt;
        tilt.vx += ((kx - tilt.x) * 18 - tilt.vx * 3) * dt; tilt.x += tilt.vx * dt;
        tilt.z = Math.max(-0.12, Math.min(0.12, tilt.z)); tilt.x = Math.max(-0.08, Math.min(0.08, tilt.x));
        const f = Vector3.TransformNormal(new Vector3(0, 0, 1), boatNode.getWorldMatrix());
        mesh.rotation.set(tilt.x, Math.atan2(f.x, f.z), tilt.z);
      }
      mesh.setEnabled(depth > 0.005);
      if (depth <= 0.005) return;
      const m = boatNode.getWorldMatrix();
      const c = Vector3.TransformCoordinates(new Vector3(0, 0.235 + depth, 0.3), m);
      mesh.position.copyFrom(c);
    },
    get level() { return level; },
  };
}
function MeshPlane(scene) {
  const m = new Mesh('bilge', scene);
  const vd = new VertexData();
  vd.positions = [-6, 0, -6, 6, 0, -6, 6, 0, 6, -6, 0, 6];
  vd.indices = [0, 2, 1, 0, 3, 2];
  vd.applyToMesh(m);
  return m;
}

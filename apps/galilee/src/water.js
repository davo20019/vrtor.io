// The lake's surface: a sum of Gerstner waves, the same in the shader and in JavaScript (the boats ride them), with
// fine ripples from a tiling normal map, whitecaps where crests crowd together, the sky reflected, and the
// lake's olive-green body (spring: the yearly Peridinium bloom, lake.md).
//
// Waves (storm.md): an easterly at about 20 m/s over a 3 to 8 km fetch raises a short, steep sea, Hs 0.6 to 1.1 m,
// peak period 2.6 to 3.3 s, wavelength 11 to 17 m, steepness Hs/L 0.08 to 0.10, running toward the west. Here
// Hs 0.95 m, peak 14 m (3.0 s). In the scene the sea builds in about 20 s instead of the 45 to 90 minutes a real
// one takes: time is shortened, and the card says so. The dusk breeze is the dying westerly, Hs about 0.1 m.
import { Effect, Mesh, RawTexture, ShaderMaterial, Texture, Vector3, VertexData, Constants, Matrix } from '@babylonjs/core';
import { AIR_UNIFORMS } from './sky.js';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

const G = 9.81, NW = 10, NB = 3;
const deg = (d) => (d * Math.PI) / 180;
/** [wavelength m, direction off the wind deg, weight] */
const STORM = [[14, 0, 1.0], [10, -18, 0.75], [18, 12, 0.55], [7.5, 25, 0.5], [5.2, -30, 0.35], [3.6, 8, 0.25]];
const BREEZE = [[4.2, 0, 1.0], [2.7, 22, 0.7], [1.8, -26, 0.5], [1.15, 10, 0.4]];
const HS_STORM = 0.95, HS_BREEZE = 0.16;
const Q = 1.25;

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
      uniform vec3 uEye; uniform vec4 uBox; uniform sampler2D uMask, uShadow, uRipple;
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
        float k1 = (1.0 - smoothstep(0.6, 3.0, fw)) * uRough, k2 = (1.0 - smoothstep(0.15, 1.0, fw)) * uRough;
        vec3 n = normalize(vN + vec3(a1.x, 0.0, a1.z) * 0.55 * k1 + vec3(a2.x, 0.0, a2.z) * 0.35 * k2);
        vec3 nv = normalize(vec3(n.x * 0.6, n.y, n.z * 0.6));
        float cosv = max(dot(-vd, nv), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
        // ripples too small to see still tilt the surface: far off, less of the sky comes back
        fres *= 0.68 + 0.32 * k2;
        vec3 rd = reflect(vd, nv); rd.y = abs(rd.y);
        vec3 sky = skyColor(rd);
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
        float foam = smoothstep(0.85, 0.4, vJ) * uFoam;
        foam = clamp(foam * (0.5 + streak * 1.6), 0.0, 1.0) + uFoam * 0.35 * smoothstep(0.45, 0.8, streak);
        foam *= 1.0 - smoothstep(60.0, 260.0, vDist);
        vec3 white = vec3(0.8) * (uAmb * 2.4 + uSunCol * max(uSunDir.y, 0.0) * sh) + sky * 0.25;
        c = mix(c, white, clamp(foam, 0.0, 0.85));
        gl_FragColor = vec4(toScreen(airOver(c, vd, dist)), 1.0);
      }`,
  }, {
    attributes: ['position'],
    uniforms: ['world', 'viewProjection', 'uEye', 'uW', 'uA', 'uTime', 'uBox', 'uRough', 'uFoam', 'uSpread', 'uDrift', 'uBoat', 'uBoats', 'uSheer', 'uLoa', ...AIR_UNIFORMS],
    samplers: ['uMask', 'uShadow', 'uRipple'],
  });
  mat.setTexture('uMask', mask);
  mat.setTexture('uShadow', shadow);
  mat.setTexture('uRipple', ripples);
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
    e.setFloat('uRough', 0.12 + 0.88 * wind);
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
  return { mesh, setBoats(list) { boats = list; } };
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
      uniform mat4 uInv; uniform sampler2D uTab; uniform float uLoa, uHmax, uTime; uniform vec3 uEyeW;
      #include<galileeAir>
      void main() {
        vec3 q = (uInv * vec4(vW, 1.0)).xyz;
        float u = q.z + uLoa * 0.5;
        float b = texture2D(uTab, vec2(clamp(u / uLoa, 0.0, 1.0), clamp(q.y / uHmax, 0.0, 1.0))).r;
        if (u < 1.75 || u > 7.3 || abs(q.x) > b) discard;
        vec3 vd = normalize(vW - uEyeW);
        float ripple = sin(q.x * 9.0 + uTime * 3.1) * sin(q.z * 7.0 - uTime * 2.3) * 0.12;
        vec3 n = normalize(vec3(ripple, 1.0, ripple * 0.7));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-vd, n), 0.0), 5.0);
        vec3 c = mix(vec3(0.03, 0.035, 0.028) * (uAmb * 2.0 + uSunCol * 0.3), skyColor(abs(reflect(vd, n)) * vec3(sign(reflect(vd, n).x), 1.0, sign(reflect(vd, n).z))), fres * 0.8);
        gl_FragColor = vec4(toScreen(c), 0.88);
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
  });
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  return {
    mesh,
    /** `depth` over the ceiling (m); the sheet is put level through the boat's middle at that height. */
    update(depth, t, eye) {
      time = t; eyeW = eye; level = depth;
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

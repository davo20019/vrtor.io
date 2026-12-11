// The air seen from the top of it. Small molecules scatter blue (Rayleigh), haze in the valleys scatters everything forward
// (Mie), ozone takes out orange; sunlight that grazes the Earth comes through red. The sums are done once for each hour,
// into two small pictures: the sky all round, and the light a full depth of air would add in each direction.
import { Engine, RawTexture, Texture, ToHalfFloat, Vector3 } from '@babylonjs/core';

const RE = 6371;                                                   // km
export const RAY = [5.802e-3, 13.558e-3, 33.1e-3], OZONE = [0.65e-3, 1.881e-3, 0.085e-3];   // per km at the sea
export const HAZE = 0.020, HR = 8, HM = 2.3;
const CEIL = 70;

// ---- sunlight at a height (km) with the Sun's sine `mu` there: worked out once
const TW = 160, TH = 40, table = new Float32Array(TW * TH * 3);
function through(h, mu) {
  const r = RE + h, b = r * mu, c = r * r - (RE + CEIL) ** 2;
  if (mu < 0 && r * Math.sqrt(1 - mu * mu) < RE + 1) return [0, 0, 0];
  const to = -b + Math.sqrt(Math.max(0, b * b - c));
  const n = 34, sum = [0, 0, 0];
  let was = 0;
  for (let i = 1; i <= n; i++) {
    const s = to * (i / n) ** 1.6, mid = (s + was) / 2, len = s - was;
    was = s;
    const at = Math.max(0, Math.sqrt(r * r + mid * mid + 2 * mid * b) - RE);
    sum[0] += Math.exp(-at / HR) * len;
    sum[1] += Math.exp(-at / HM) * len;
    sum[2] += Math.max(0, 1 - Math.abs(at - 25) / 15) * len;
  }
  return [0, 1, 2].map((k) => Math.exp(-(RAY[k] * sum[0] + HAZE * 0.45 * sum[1] + OZONE[k] * sum[2])));
}
const muOf = (s) => Math.sign(s) * s * s;
for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) through((j / (TH - 1)) ** 2 * CEIL, muOf((i / (TW - 1)) * 1.4 - 0.4)).forEach((v, k) => { table[(j * TW + i) * 3 + k] = v; });
const lookup = [0, 0, 0];
function sunlight(h, mu) {
  const s = Math.sign(mu) * Math.sqrt(Math.abs(mu));
  const u = Math.min(TW - 1.001, Math.max(0, ((s + 0.4) / 1.4) * (TW - 1))), v = Math.min(TH - 1.001, Math.sqrt(Math.min(1, Math.max(0, h) / CEIL)) * (TH - 1));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = (j * TW + i) * 3, q = o + TW * 3;
  for (let k = 0; k < 3; k++) lookup[k] = (table[o + k] * (1 - a) + table[o + 3 + k] * a) * (1 - b) + (table[q + k] * (1 - a) + table[q + 3 + k] * a) * b;
  return lookup;
}

// ---- the pictures: across, the angle from the Sun's side (0 to 180 degrees); up, the height above level
const W = 72, H = 128, STEPS = 22;
const elevation = (j) => { const q = (j / (H - 1)) * 2 - 1; return Math.sign(q) * q * q * (Math.PI / 2); };
const around = (i) => (i / (W - 1)) ** 2 * Math.PI;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createAir(scene) {
  const make = (name) => {
    const t = new RawTexture(new Uint16Array(W * H * 4), W, H, Engine.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Engine.TEXTURETYPE_HALF_FLOAT);
    t.name = name;
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    return t;
  };
  const sky = make('sky'), veil = make('veil');
  const skyData = new Uint16Array(W * H * 4).fill(ToHalfFloat(1)), veilData = new Uint16Array(W * H * 4).fill(ToHalfFloat(1));
  const light = { sunHigh: new Vector3(), sunLow: new Vector3(), up: new Vector3(), level: new Vector3(), glow: new Vector3(), exposure: 1 };
  let job = null;

  /** Row `j` of both pictures. */
  function row(j, o, acc) {
    const { eyeKm, sun } = o, r0 = RE + eyeKm, e = elevation(j), se = Math.sin(e), ce = Math.cos(e), sunE = Math.asin(sun[1]), ss = Math.sin(sunE), cs = Math.cos(sunE);
    // where the line of sight ends: the ground (about 3 km up here) or the top of the air
    const b = r0 * se, gr = RE + 2.6, dg = b * b - (r0 * r0 - gr * gr);
    const hits = se < 0 && dg > 0, end = hits ? -b - Math.sqrt(dg) : -b + Math.sqrt(b * b - (r0 * r0 - (RE + CEIL) ** 2));
    const near = Math.max(0, Math.min(end, -b));
    for (let i = 0; i < W; i++) {
      const a = around(i), c = se * ss + ce * cs * Math.cos(a);       // the cosine of the angle to the Sun
      const pr = 0.0597 * (1 + c * c), g = 0.74, pm = (0.0796 * (1 - g * g)) / (1 + g * g - 2 * g * c) ** 1.5;
      let l0 = 0, l1 = 0, l2 = 0, t0 = 1, t1 = 1, t2 = 1, was = 0;
      for (let s = 1; s <= STEPS; s++) {
        const q = s / STEPS;
        // finer steps by the eye and by the lowest point of a line that dips
        const at = near > 1 ? (q < 0.5 ? near * (1 - (1 - 2 * q) ** 1.5) : near + (end - near) * (2 * q - 1) ** 1.7) : end * q ** 1.7;
        const mid = (at + was) / 2, len = at - was;
        was = at;
        const r = Math.sqrt(r0 * r0 + mid * mid + 2 * mid * b), h = Math.max(0, r - RE);
        const dr = Math.exp(-h / HR) * len, dm = Math.exp(-h / HM) * len * HAZE, dz = Math.max(0, 1 - Math.abs(h - 25) / 15) * len;
        // how high the Sun stands there
        const mu = (r0 * ss + mid * c) / r, T = sunlight(h, mu), soft = smooth(-0.15, 0.3, mu), ms = 0.0796 * soft;
        const o0 = Math.exp(-0.5 * (RAY[0] * dr + dm + OZONE[0] * dz)), o1 = Math.exp(-0.5 * (RAY[1] * dr + dm + OZONE[1] * dz)), o2 = Math.exp(-0.5 * (RAY[2] * dr + dm + OZONE[2] * dz));
        t0 *= o0; t1 *= o1; t2 *= o2;
        const P = Math.PI, dmS = dm * 0.9;
        l0 += t0 * P * (T[0] * (RAY[0] * dr * pr + dmS * pm) + ms * (0.22 * RAY[0] * dr + 0.16 * dmS));
        l1 += t1 * P * (T[1] * (RAY[1] * dr * pr + dmS * pm) + ms * (0.32 * RAY[1] * dr + 0.20 * dmS));
        l2 += t2 * P * (T[2] * (RAY[2] * dr * pr + dmS * pm) + ms * (0.44 * RAY[2] * dr + 0.25 * dmS));
        t0 *= o0; t1 *= o1; t2 *= o2;
      }
      const k = (j * W + i) * 4;
      skyData[k] = ToHalfFloat(l0); skyData[k + 1] = ToHalfFloat(l1); skyData[k + 2] = ToHalfFloat(l2);
      veilData[k] = ToHalfFloat(l0 / Math.max(0.02, 1 - t0)); veilData[k + 1] = ToHalfFloat(l1 / Math.max(0.02, 1 - t1)); veilData[k + 2] = ToHalfFloat(l2 / Math.max(0.02, 1 - t2));
      // the light on an upward face, and from all round
      const w = 2 * ((i + 0.5) / W) * (1 / W) * Math.PI * 2;             // this column's share of the turn
      const band = Math.abs(elevation(Math.min(H - 1, j + 1)) - elevation(Math.max(0, j - 1))) / 2;
      if (e > 0) { acc.up[0] += l0 * w * band * ce * se; acc.up[1] += l1 * w * band * ce * se; acc.up[2] += l2 * w * band * ce * se; }
      if (e > -0.06 && e < 0.35) { const m = w * band; acc.side[0] += l0 * m; acc.side[1] += l1 * m; acc.side[2] += l2 * m; acc.n += m; }
    }
  }

  function finish(o, acc) {
    const { eyeKm, sun } = o;
    const s = sunlight(eyeKm, sun[1] + 0.004);
    // sunlight on the ground, the bare Sun being pi (a white face square to it shines at 1)
    light.sunHigh.set(s[0], s[1], s[2]).scaleInPlace(1.12);
    const l = sunlight(4.2, sun[1] + 0.004 + 0.012 * Math.max(0, 1 - sun[1] * 8));
    light.sunLow.set(l[0], l[1], l[2]).scaleInPlace(1.12);
    light.up.set(acc.up[0], acc.up[1], acc.up[2]).scaleInPlace(1 / Math.PI * 1.0);
    light.level.set(acc.side[0], acc.side[1], acc.side[2]).scaleInPlace(1 / acc.n);
    const lum = 0.35 * s[0] + 0.5 * s[1] + 0.15 * s[2], amb = light.up.x * 0.3 + light.up.y * 0.5 + light.up.z * 0.2 + light.level.y * 0.5;
    light.exposure = (0.88 - 0.08 * Math.min(1, Math.max(0, sun[1]))) / (0.10 + 0.90 * Math.min(1, lum * 1.05 + amb * 1.6));
    sky.update(skyData);
    veil.update(veilData);
  }

  return {
    sky, veil, light,
    /** All at once. `eyeKm`: how high the eye is; `sun`: the vector to the Sun. */
    set(o) {
      const acc = { up: [0, 0, 0], side: [0, 0, 0], n: 0 };
      for (let j = 0; j < H; j++) row(j, o, acc);
      job = null;
      finish(o, acc);
    },
    /** A few rows each frame, while time runs: true when a whole new sky is in place. */
    step(o, rows = 11) {
      job ??= { o, j: 0, acc: { up: [0, 0, 0], side: [0, 0, 0], n: 0 } };
      for (let n = 0; n < rows && job.j < H; n++) row(job.j++, job.o, job.acc);
      if (job.j < H) return null;
      const done = job;
      job = null;
      finish(done.o, done.acc);
      return done.o;
    },
  };
}

/** For the shaders: skyIn(dir), and air(): what the air between the eye and a place adds and lets through. */
export const AIR = `
uniform sampler2D skyTex;
uniform sampler2D veilTex;
uniform sampler2D shadeTex;
uniform vec3 sunDir;
// sunSide (level, to the Sun's right) and sunUp make the plane the mountain's shadow is cast from
uniform vec3 sunSide;
uniform vec3 sunUp;
uniform float shadeOn;
uniform vec3 eyeAt;
uniform float exposure;
vec2 skyUv(vec3 d) {
  float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
  vec2 a = normalize(d.xz + vec2(1e-6)), s = normalize(sunDir.xz);
  float t = acos(clamp(dot(a, s), -1.0, 1.0)) / 3.14159265;
  vec2 uv = vec2(sqrt(t), 0.5 + 0.5 * sign(e) * sqrt(abs(e)));
  return uv * (vec2(${W}.0, ${H}.0) - 1.0) / vec2(${W}.0, ${H}.0) + 0.5 / vec2(${W}.0, ${H}.0);
}
float altitude(vec3 p) { return p.y + 8848.86 + dot(p.xz, p.xz) / 14300000.0; }
/** Whether a place lies in the mountain's long shadow. */
float shadowAt(vec3 p) {
  vec2 q = vec2(dot(p, sunSide), dot(p, sunUp));
  float back = -dot(p, sunDir), soft = 40.0 + back * 0.006;
  return shadeOn * smoothstep(-soft, soft, textureLod(shadeTex, vec2(q.x / 40000.0 + 0.5, 0.5), 0.0).r - q.y) * smoothstep(1000.0, 4000.0, back) * smoothstep(20000.0, 15000.0, abs(q.x));
}
/** How much of the air along a line of sight lies in the mountain's own shadow (at sunrise and sunset). */
float inShadow(vec3 dir, float far) {
  float back = smoothstep(-0.72, -0.90, dot(dir, sunDir)) * shadeOn * smoothstep(7000.0, 16000.0, far);
  if (back < 0.005) return 0.0;
  float sum = 0.0, all = 0.0, s = 6500.0;
#ifdef LITE
  float grow = pow(far / 6500.0, 0.2);
  for (int i = 0; i < 5; i++) {
#else
  float grow = pow(far / 6500.0, 0.1);
  for (int i = 0; i < 10; i++) {
#endif
    s *= grow;
    vec3 p = eyeAt + dir * s;
    float h = altitude(p);
    float w = exp(-max(h, 1500.0) / 5200.0) * s;
    vec2 q = vec2(dot(p, sunSide), dot(p, sunUp));
    float t = textureLod(shadeTex, vec2(q.x / 40000.0 + 0.5, 0.5), 0.0).r;
    float soft = 40.0 + s * 0.005;
    sum += w * smoothstep(-soft, soft, t - q.y) * smoothstep(-2000.0, -7000.0, dot(p, sunDir));
    all += w;
  }
  return all > 0.0 ? back * sum / all : 0.0;
}
const vec3 RAYLEIGH = vec3(${RAY.map((v) => (v / 1000).toExponential(4)).join(', ')});
float airBetween(float a, float b, float H) {
  float ea = exp(-a / H), eb = exp(-b / H), d = (b - a) / H;
  return abs(d) < 0.02 ? (ea + eb) * 0.5 : (ea - eb) / d;
}
vec3 throughAir(float far, float ha, float hb) {
  // a long line of sight sags toward the Earth between its ends
  float sag = far * far / 1.0e8;
  vec3 tau = RAYLEIGH * far * airBetween(ha, hb, ${(HR * 1000).toFixed(1)}) * exp(sag / ${(HR * 1000).toFixed(1)});
  tau += ${(HAZE / 1000).toExponential(4)} * far * (1.0 + 3.0 * shadeOn) * min(0.5, airBetween(max(ha, 2000.0), max(hb, 2000.0), ${(HM * 1000).toFixed(1)}) * exp(sag / ${(HM * 1000).toFixed(1)} * 0.5));
  return exp(-tau);
}
vec3 withAir(vec3 c, vec3 p) {
  vec3 v = p - eyeAt;
  float far = length(v);
  vec3 dir = v / far;
  vec3 T = throughAir(far, altitude(eyeAt), altitude(p));
  vec3 J = textureLod(veilTex, skyUv(dir), 0.0).rgb;
  return c * T + J * (1.0 - T) * (1.0 - 0.68 * inShadow(dir, far));
}
vec3 developed(vec3 c) {
  c *= exposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

// The sky round the station: the Earth below (one real day's satellite pictures, sharp along the way it flies), its
// air, the Sun, the stars. All drawn first, centred on your head, so it never seems near; turned as the station is.
import { Constants, Effect, KhronosTextureContainer2, Mesh, MeshBuilder, Quaternion, ShaderMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { AIR, sunTable, sunThrough } from './air.js';
import { ALT, DIP, EDGE, R, RE } from './orbit.js';
import { TONE } from './tone.js';

const BASE = import.meta.env.BASE_URL;
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
};
/** A kilometre is drawn as a metre: the ground 420 m down is far enough that both eyes agree on it. */
const FAR = 6000;
/** How fast the ground goes by below (km/s). */
const KMS = 7.03;
const mat3 = (rows) => new Float32Array([rows[0][0], rows[1][0], rows[2][0], rows[0][1], rows[1][1], rows[2][1], rows[0][2], rows[1][2], rows[2][2]]);
const transpose = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);

// ---------------------------------------------------------------- the ground
const GROUND_VERTEX = (tile) => `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat3 toStation;
uniform mat3 toEarth;
uniform vec3 sun;
uniform vec2 span;
uniform float since;
varying vec3 vUp;
varying vec3 vEarth;
varying vec3 vAdds;
varying vec3 vLets;
varying vec2 vUv;
varying vec4 vShift;
#define STEPS 10
${AIR}
void main() {
  ${tile ? 'vec3 up = toStation * position; vEarth = position;' : 'vec3 up = position; vEarth = toEarth * position;'}
  vec3 p = up * ${RE.toFixed(1)};
  vec3 at = p - vec3(0.0, ${R.toFixed(1)}, 0.0);
  float far = length(at);
  air(vec3(0.0, ${R.toFixed(1)}, 0.0), at / far, sun, far, vAdds, vLets);
  vUp = up;
  vUv = uv;
  ${tile ? `// How far off, across the picture, the top of a tall cloud is seen (9 km up, and carried by the wind since or until it
  // is straight below); and how far off the cloud is that the Sun shines through to get here.
  vec3 right = normalize(vec3(1.0, 0.0, 0.0) - up * up.x), ahead = cross(right, up);
  vec3 eye = -at / far, east = toStation * normalize(cross(vec3(0.0, 0.0, 1.0), position));
  float wind = mix(-0.007, 0.018, smoothstep(0.25, 0.65, abs(position.z)));
  vec3 seen = (eye - up * dot(eye, up)) / max(dot(eye, up), 0.05), lit = (sun - up * dot(sun, up)) / max(dot(sun, up), 0.12);
  seen *= 8.0 * min(1.0, 2.0 / max(length(seen), 1e-3));
  seen -= east * wind * since;
  lit *= 6.0 * min(1.0, 4.0 / max(length(lit), 1e-3));
  vShift = vec4(dot(seen, right) / span.x, -dot(seen, ahead) / span.y, dot(lit, right) / span.x, -dot(lit, ahead) / span.y);` : 'vShift = vec4(0.0);'}
  gl_Position = viewProjection * (world * vec4(at, 1.0));
}`;
const GROUND_FRAGMENT = (tile) => `
precision highp float;
varying vec3 vUp;
varying vec3 vEarth;
varying vec3 vAdds;
varying vec3 vLets;
varying vec2 vUv;
varying vec4 vShift;
uniform vec4 flash[3];
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D seaMap;
${tile ? 'uniform sampler2D tileMap;\nuniform float night;\nuniform float alpha;\nuniform vec4 feather;' : ''}
uniform vec3 sun;
uniform float exposure;
#define STEPS 2
${AIR}
${TONE}
float whiteness(vec3 c) { return smoothstep(0.32, 0.72, min(c.r, min(c.g, c.b))); }
void main() {
  vec3 up = normalize(vUp);
  ${tile ? `if (up.y < ${Math.cos(EDGE).toFixed(6)}) discard;` : ''}
  vec3 e = normalize(vEarth);
  float ua = atan(e.y, e.x) / 6.2831853 + 0.5;
  float ub = fract(ua + 0.5) - 0.5;
  vec2 uv = vec2(fwidth(ua) <= fwidth(ub) + 1e-4 ? ua : ub, 0.5 - asin(clamp(e.z, -1.0, 1.0)) / 3.14159265);
  vec3 day = texture2D(dayMap, uv).rgb;
  vec3 lights = texture2D(nightMap, uv).rgb;
  ${tile ? 'float shadow = 0.0;\n  if (night > 0.5) lights = texture2D(tileMap, vUv).rgb;\n  else {\n    vec3 soft = texture2DLodEXT(tileMap, vUv, 5.0).rgb;\n    vec2 near = min(vUv, 1.0 - vUv);\n    float k = smoothstep(0.0, 0.09, min(near.x, near.y));\n    vec2 at = vUv + vShift.xy * k * whiteness(soft);\n    day = texture2D(tileMap, at).rgb;\n    shadow = k * max(0.0, whiteness(texture2D(tileMap, at + vShift.zw, 1.5).rgb) - whiteness(day));\n  }' : 'float shadow = 0.0;'}
  float low = min(day.r, min(day.g, day.b));
  float cloud = smoothstep(0.32, 0.72, low);
  vec3 albedo = pow(day, vec3(2.35)) * 0.86;
  float mu = dot(up, sun);
  // The pictures have had the colour of the air taken out already, by day: so less of it goes back in.
  float noon = 0.7 * smoothstep(0.05, 0.4, mu);
  vec3 sunlight = sunAt(1.0 + 7.0 * cloud, mu + 0.03 * cloud);
  sunlight = mix(sunlight, vec3(dot(sunlight, vec3(0.3333))), noon) * max(mu + 0.02, 0.0);
  vec3 lets = mix(vLets, vec3(dot(vLets, vec3(0.3333))), noon * 0.8);
  vec3 skylight = vec3(0.05, 0.075, 0.12) * smoothstep(-0.12, 0.3, mu);
  // The Sun on the sea.
  vec3 toEye = normalize(vec3(0.0, ${R.toFixed(1)}, 0.0) - up * ${RE.toFixed(1)});
  float sea = texture2D(seaMap, uv).r * (1.0 - smoothstep(0.25, 0.62, low));
  float spec = pow(max(dot(normalize(toEye + sun), up), 0.0), 150.0);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(toEye, up), 0.0), 5.0);
  sunlight *= 1.0 - 0.55 * shadow;
  vec3 c = albedo * (sunlight + skylight) + sunAt(0.5, mu) * sea * spec * fres * 4.5 * step(0.0, mu);
  // The cities, dim through cloud; and everything by a little starlight.
  float dark = 1.0 - smoothstep(-0.20, -0.06, mu);
  lights = pow(lights, vec3(1.7)) * vec3(1.15, 0.92, 0.66);
  c += dark * (lights * (1.0 - 0.8 * cloud) * 0.17 + day * day * vec3(0.0014, 0.0018, 0.0028));
  // Lightning, lighting its cloud from inside.
  if (dark > 0.0) for (int i = 0; i < 3; i++) {
    vec3 d = e - flash[i].xyz;
    c += flash[i].w * dark * (0.15 + 0.85 * cloud) * vec3(0.78, 0.86, 1.0) * exp(-dot(d, d) * 180000.0);
  }
  c = c * lets + vAdds;
  ${tile ? `vec2 edge = smoothstep(vec2(0.0), vec2(0.10), vUv) * mix(vec2(1.0), vec2(1.0), vUv);
  float a = alpha;
  if (feather.x > 0.5) a *= smoothstep(0.0, 0.14, vUv.x);
  if (feather.y > 0.5) a *= smoothstep(0.0, 0.14, 1.0 - vUv.x);
  if (feather.z > 0.5) a *= smoothstep(0.0, 0.2, 1.0 - vUv.y);
  if (feather.w > 0.5) a *= smoothstep(0.0, 0.2, vUv.y);
  gl_FragColor = vec4(show(c, exposure), a);` : 'gl_FragColor = vec4(show(c, exposure), 1.0);'}
}`;
Effect.ShadersStore.groundVertexShader = GROUND_VERTEX(false);
Effect.ShadersStore.groundFragmentShader = GROUND_FRAGMENT(false);
Effect.ShadersStore.groundTileVertexShader = GROUND_VERTEX(true);
Effect.ShadersStore.groundTileFragmentShader = GROUND_FRAGMENT(true);

// ---------------------------------------------------------------- the edge: the air seen against space
Effect.ShadersStore.limbVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = viewProjection * (world * vec4(position * 2600.0, 1.0));
}`;
Effect.ShadersStore.limbFragmentShader = `
precision highp float;
varying vec3 vDir;
uniform vec3 sun;
uniform float exposure;
#define STEPS 16
${AIR}
${TONE}
void main() {
  vec3 d = normalize(vDir);
  vec3 eye = vec3(0.0, ${R.toFixed(1)}, 0.0);
  float b = dot(eye, d);
  float low = sqrt(max(0.0, dot(eye, eye) - b * b)) - ${RE.toFixed(1)};
  vec3 adds, lets;
  air(eye, d, sun, 1e6, adds, lets);
  // At dusk most of what you see has been scattered many times over, which these sums leave out.
  float dusk = dot(normalize(eye - d * b), sun);
  adds *= 1.0 + 2.2 * exp(-pow(dusk / 0.16, 2.0));
  // Airglow: the air's own light, a thin green shell 95 km up, seen edge on; fainter and redder below and above it.
  vec3 at = normalize(eye - d * b);
  float dark = 1.0 - smoothstep(-0.22, -0.02, dot(at, sun));
  float glow = exp(-pow((low - 93.0) / 5.0, 2.0));
  float under = smoothstep(0.0, 60.0, low) * (1.0 - smoothstep(88.0, 96.0, low));
  float over = smoothstep(94.0, 102.0, low) * exp(-max(0.0, low - 100.0) / 22.0);
  adds += dark * 0.0040 * (glow * vec3(0.62, 1.0, 0.34) + under * vec3(0.30, 0.42, 0.20) * 0.55 + over * vec3(0.55, 0.22, 0.16) * 0.30);
  vec3 c = show(adds, exposure);
  float a = clamp(1.0 - dot(lets, vec3(0.333)), 0.0, 1.0);
  gl_FragColor = vec4(c, a);
}`;

// ---------------------------------------------------------------- the stars
Effect.ShadersStore.starsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat3 toStation;
uniform float scale;
uniform float light;
varying vec3 vColor;
varying vec2 vSoft;
void main() {
  vColor = color.rgb * light;
  gl_Position = viewProjection * (world * vec4(toStation * position * ${FAR.toFixed(1)}, 1.0));
  // A star smaller than a pixel would blink from pixel to pixel as your head moves: it is drawn over a few, and fainter.
  float px = 8.0 * color.a * scale;
  gl_PointSize = max(px, 3.2);
  vSoft = vec2(0.5 - min(0.5, 1.6 / gl_PointSize), pow(px / gl_PointSize, 0.65));
}`;
Effect.ShadersStore.starsFragmentShader = `
precision highp float;
varying vec3 vColor;
varying vec2 vSoft;
void main() {
  float a = smoothstep(0.5, vSoft.x, length(gl_PointCoord - 0.5)) * vSoft.y;
  gl_FragColor = vec4(vColor * a, 1.0);
}`;
Effect.ShadersStore.milkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = viewProjection * (world * vec4(position, 1.0));
}`;
Effect.ShadersStore.milkyFragmentShader = `
precision highp float;
varying vec3 vDir;
uniform mat3 toIcrf;
uniform float light;
uniform sampler2D map;
void main() {
  vec3 d = normalize(toIcrf * vDir);
  float ua = 0.5 - atan(d.y, d.x) / 6.2831853;
  float ub = fract(ua + 0.5) - 0.5;
  vec2 uv = vec2(fwidth(ua) < fwidth(ub) + 1e-4 ? ua : ub, 0.5 - asin(clamp(d.z, -1.0, 1.0)) / 3.14159265);
  vec3 c = texture2D(map, uv).rgb;
  gl_FragColor = vec4(c * c * light, 1.0);
}`;

// ---------------------------------------------------------------- the Sun, and its glare in the visor
Effect.ShadersStore.sunVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
uniform vec3 dir;
uniform float size;
varying vec2 vAt;
void main() {
  vec3 a = normalize(cross(abs(dir.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), dir));
  vec3 b = cross(dir, a);
  vAt = position.xy * size;
  gl_Position = viewProjection * (world * vec4((dir + (a * position.x + b * position.y) * size) * 3000.0, 1.0));
}`;
Effect.ShadersStore.sunFragmentShader = `
precision highp float;
varying vec2 vAt;
uniform vec3 tint;
void main() {
  float r = length(vAt);
  float disc = smoothstep(0.0052, 0.0044, r);
  gl_FragColor = vec4(tint * disc, disc);
}`;
Effect.ShadersStore.sunglareFragmentShader = `
precision highp float;
varying vec2 vAt;
uniform vec3 tint;
uniform float size;
uniform float shows;
void main() {
  float r = length(vAt);
  float a = atan(vAt.y, vAt.x);
  float rays = 0.55 + 0.45 * pow(abs(sin(a * 4.0 + 0.4)), 10.0) + 0.16 * pow(abs(sin(a * 11.0 + 1.3)), 6.0);
  float core = exp(-r * 60.0) * 2.2;
  float halo = 0.02 / (r + 0.02) * 0.95;
  float veil = exp(-r * 5.5) * 0.10;
  float fade = 1.0 - smoothstep(0.35, 1.0, r / size);
  vec3 c = (vec3(core) + vec3(1.0, 0.95, 0.86) * halo * rays + vec3(0.82, 0.9, 1.0) * veil) * fade * tint * shows;
  gl_FragColor = vec4(c, 1.0);
}`;

function starTint(bv) {
  const t = (4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))) / 100;
  const c = (x) => Math.min(255, Math.max(0, x));
  const r = t <= 66 ? 255 : c(329.7 * Math.pow(t - 60, -0.1332));
  const g = c(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : c(138.52 * Math.log(t - 10) - 305.04);
  const m = Math.max(r, g, b);
  return [r, g, b].map((x) => 0.45 + 0.55 * (x / m));
}

export function createSky(scene) {
  const engine = scene.getEngine();
  const root = new TransformNode('sky', scene);
  root.rotationQuaternion = Quaternion.Identity();
  const table = sunTable(scene);
  const aniso = Math.min(8, engine.getCaps().maxAnisotropy || 4);
  const use = (mesh, mat, order, group = 0) => {
    mesh.material = mat;
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.renderingGroupId = group;
    mesh.isSky = true;      // Babylon tells of new meshes a moment late: main.js leaves these where they are
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.alphaIndex = order;
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.depthFunction = Constants.ALWAYS;
    return mesh;
  };
  const texture = (url, { mips = true, wrap = false } = {}) => new Promise((resolve, reject) => {
    const t = new Texture(`${BASE}${url}`, scene, { noMipmap: !mips, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, onLoad: () => resolve(t), onError: (m) => reject(new Error(`${url}: ${m}`)) });
    t.wrapU = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = aniso;
  });
  const shader = (name, vertex, fragment, uniforms, samplers = []) => {
    const m = new ShaderMaterial(name, scene, { vertex, fragment }, { attributes: ['position', 'uv', 'color'], uniforms: ['world', 'viewProjection', ...uniforms], samplers, needAlphaBlending: true });
    if (samplers.includes('sunTable')) m.setTexture('sunTable', table);
    return m;
  };
  const made = (name, positions, indices, uvs) => {
    const m = new Mesh(name, scene), d = new VertexData();
    d.positions = positions;
    d.indices = indices;
    if (uvs) d.uvs = uvs;
    d.applyToMesh(m);
    return m;
  };
  /** A grid of points, `rows` by `cols`, joined up. */
  const grid = (rows, cols) => {
    const idx = [];
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); }
    return idx;
  };

  const milkyMat = shader('milky', 'milky', 'milky', ['toIcrf', 'light'], ['map']);
  const milky = use(MeshBuilder.CreateSphere('milky', { diameter: 2 * FAR, segments: 12 }, scene), milkyMat, 0);
  const starMat = shader('stars', 'stars', 'stars', ['toStation', 'scale', 'light']);
  starMat.pointsCloud = true;
  starMat.alphaMode = Constants.ALPHA_ADD;
  const stars = use(new Mesh('stars', scene), starMat, 1);

  const square = (name) => made(name, [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]);
  const sunMat = shader('sun', 'sun', 'sun', ['dir', 'size', 'tint']);
  sunMat.setFloat('size', 0.0056);
  use(square('sun'), sunMat, 2);
  const glareMat = shader('glare', 'sun', 'sunglare', ['dir', 'size', 'tint', 'shows']);
  glareMat.alphaMode = Constants.ALPHA_ADD;
  glareMat.setFloat('size', 0.6);
  const glare = use(square('glare'), glareMat, 100000, 1);

  // The ground you can see: rings round the point below, closer together towards the edge.
  const groundMat = shader('ground', 'ground', 'ground', ['toEarth', 'sun', 'exposure', 'flash'], ['dayMap', 'nightMap', 'seaMap', 'sunTable']);
  {
    const rows = 84, cols = 193, p = [];
    for (let i = 0; i < rows; i++) {
      const a = DIP * (1 - (1 - i / (rows - 1)) ** 1.7);
      // Where a line of sight that far up from straight down meets the ground.
      const th = i === rows - 1 ? EDGE : Math.asin(Math.min(1, (Math.sin(a) * R) / RE)) - a;
      for (let j = 0; j < cols; j++) {
        const f = (j / (cols - 1)) * 2 * Math.PI;
        p.push(Math.sin(th) * Math.sin(f), Math.cos(th), Math.sin(th) * Math.cos(f));
      }
    }
    use(made('ground', p, grid(rows, cols)), groundMat, 10);
  }
  const limbMat = shader('limb', 'limb', 'limb', ['sun', 'exposure'], ['sunTable']);
  limbMat.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  {
    const rows = 14, cols = 257, p = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = DIP + (i / (rows - 1)) * 0.085, f = (j / (cols - 1)) * 2 * Math.PI;
      p.push(Math.sin(a) * Math.sin(f), -Math.cos(a), Math.sin(a) * Math.cos(f));
    }
    use(made('limb', p, grid(rows, cols)), limbMat, 30);
  }

  // ---- the sharp pictures along the way
  let plan = null, frame = null;
  const tiles = new Map();
  function ground(s, a, info) {
    // As assets-src/iss/earth.py: `s` seconds along the lap, `a` radians to starboard.
    const r = info(s), r2 = info(s + 1);
    let v = [r2[0] - r[0], r2[1] - r[1], r2[2] - r[2]];
    const k = Math.hypot(...v);
    v = v.map((x) => x / k);
    const right = [v[1] * r[2] - v[2] * r[1], v[2] * r[0] - v[0] * r[2], v[0] * r[1] - v[1] * r[0]];
    return r.map((x, i) => x * Math.cos(a) + right[i] * Math.sin(a));
  }
  function makeTile(def, up) {
    const n = 25, p = [], uv = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const t = i / (n - 1), x = j / (n - 1);
      p.push(...ground(def.s0 + (1 - t) * (def.s1 - def.s0), def.a0 + x * (def.a1 - def.a0), up));
      uv.push(x, t);
    }
    const mat = shader('tile', 'groundTile', 'groundTile', ['toStation', 'toEarth', 'sun', 'exposure', 'alpha', 'night', 'feather', 'span', 'since', 'flash'], ['dayMap', 'nightMap', 'seaMap', 'tileMap', 'sunTable']);
    mat.setFloat('night', def.kind === 'night' ? 1 : 0);
    mat.setVector2('span', { x: (def.a1 - def.a0) * RE, y: (def.s1 - def.s0) * KMS });
    mat.setVector4('feather', { x: def.left, y: def.right, z: def.first, w: def.last });
    mat.setTexture('dayMap', maps[0]);
    mat.setTexture('nightMap', maps[1]);
    mat.setTexture('seaMap', maps[2]);
    const mesh = use(made(`tile-${def.name}`, p, grid(n, n), uv), mat, def.kind === 'night' ? 13 : 12);
    const tile = { mesh, mat, alpha: 0, tex: null, gone: false };
    mesh.setEnabled(false);
    texture(`earth/${def.name}.ktx2`).then((t) => {
      if (tile.gone) return t.dispose();
      tile.tex = t;
      mat.setTexture('tileMap', t);
      mesh.setEnabled(true);
    }).catch((err) => console.warn('[iss] no tile', err));
    return tile;
  }
  let up = null;
  function stream(t, lap, dt) {
    if (!plan || !up) return;
    for (const def of plan) {
      // How long until it is below (or since), either side of the lap's end.
      const mid = (def.s0 + def.s1) / 2;
      let off = mid - t;
      off -= Math.round(off / lap) * lap;
      const reach = def.kind === 'day' ? 330 : 420;
      const want = Math.abs(off) < reach;
      let tile = tiles.get(def.name);
      if (want && !tile) tiles.set(def.name, (tile = makeTile(def, up)));
      else if (!want && tile && Math.abs(off) > reach + 60) {
        tile.gone = true;
        tile.mesh.dispose();
        tile.mat.dispose();
        tile.tex?.dispose();
        tiles.delete(def.name);
        continue;
      }
      if (!tile?.tex) continue;
      tile.alpha = Math.min(1, tile.alpha + dt * 1.2);
      tile.mat.setFloat('alpha', tile.alpha);
      tile.mat.setFloat('since', -off);
    }
  }

  // ---- lightning: storms where the day's picture has great bright clouds, on the dark side; each flickers now and then
  let storms = [];
  const flashes = [0, 1, 2].map(() => ({ at: null, left: 0.5, strokes: 0, power: 0 })), flashed = new Float32Array(12);
  function thunder(o, dt) {
    const above = o.axes[1], sun = [0, 1, 2].map((k) => o.axes[0][k] * o.sun[0] + o.axes[1][k] * o.sun[1] + o.axes[2][k] * o.sun[2]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let seen = null;
    flashes.forEach((f, i) => {
      f.left -= dt;
      f.power *= Math.exp(-dt * 16);
      if (f.left <= 0) {
        if (f.strokes > 0) {
          f.strokes--;
          f.power = 0.25 + Math.random() * 0.9;
          f.left = f.strokes ? 0.04 + Math.random() * 0.13 : 0.5 + Math.random() * Math.random() * 6;
        } else {
          seen ??= storms.filter((s) => dot(s, above) > 0.955 && dot(s, sun) < -0.16);
          const s = seen.length ? seen[Math.floor(Math.random() * seen.length)] : null;
          f.at = s && s.map((x) => x + (Math.random() - 0.5) * 0.012);
          f.strokes = s ? 1 + Math.floor(Math.random() * 4) : 0;
          f.left = s ? 0 : 1;
        }
      }
      if (f.at) flashed.set(f.at, i * 4);
      flashed[i * 4 + 3] = f.at ? f.power * 0.35 : 0;
    });
  }

  let maps = [];
  return {
    root,
    async load(upAt) {
      up = upAt;
      const [day, night, sea, sky, buf, earth] = await Promise.all([
        texture('earth/day.ktx2', { wrap: true }), texture('earth/night.ktx2', { wrap: true }), texture('earth/sea.png', { wrap: true }), texture('maps/sky.jpg', { wrap: true }),
        fetch(`${BASE}maps/stars.bin`).then((r) => r.arrayBuffer()), fetch(`${BASE}earth/earth.json`).then((r) => r.json()),
      ]);
      maps = [day, night, sea];
      groundMat.setTexture('seaMap', sea);
      groundMat.setTexture('dayMap', day);
      groundMat.setTexture('nightMap', night);
      milkyMat.setTexture('map', sky);
      const v = new DataView(buf), ce = Math.cos(0.40909280422), se = Math.sin(0.40909280422), pos = [], col = [];
      for (let o = 0; o + 10 <= buf.byteLength; o += 10) {
        const x = v.getInt16(o, true) / 32767, ez = v.getInt16(o + 2, true) / 32767, ey = v.getInt16(o + 4, true) / 32767;
        const mag = v.getInt16(o + 6, true) / 100, tint = starTint(v.getInt16(o + 8, true) / 1000);
        const b = Math.min(1, Math.max(0.42, Math.pow(10, -0.12 * (mag - 2))));
        pos.push(x, ey * ce - ez * se, ey * se + ez * ce);
        col.push(tint[0] * b, tint[1] * b, tint[2] * b, Math.min(8, Math.max(2.6, 2.9 + (3.5 - mag) * 1.0)) / 8);
      }
      const d = new VertexData();
      d.positions = pos;
      d.colors = col;
      d.applyToMesh(stars);
      const across = Math.max(...earth.tiles.map((x) => x.a1));
      for (const kind of ['day', 'night']) {
        const of = earth.tiles.filter((x) => x.kind === kind);
        const first = Math.min(...of.map((x) => x.s0)), last = Math.max(...of.map((x) => x.s1));
        for (const x of of) Object.assign(x, { left: x.a0 <= -across + 1e-4 ? 1 : 0, right: x.a1 >= across - 1e-4 ? 1 : 0, first: x.s0 <= first + 0.1 ? 1 : 0, last: x.s1 >= last - 0.1 ? 1 : 0 });
      }
      plan = earth.tiles;
      storms = earth.storms ?? [];
    },
    get tiles() { return tiles.size; },
    get lightning() { return Math.max(flashed[3], flashed[7], flashed[11]); },
    /** `o`: orbit(t); `shows`: how much of the Sun your eye can see past the station, 0 to 1; `exposure`; `night`: 0 to 1, how far your eyes have opened to the dark. */
    update(o, { dt, head, turn, exposure, night, shows, points, lap }) {
      root.position.copyFrom(head);
      root.rotationQuaternion.copyFrom(turn);
      const sun = new Vector3(...o.sun);
      const toEarth = mat3(transpose(o.axes)), toStation = mat3(o.axes);
      groundMat.setMatrix3x3('toEarth', toEarth);
      for (const m of [groundMat, limbMat]) { m.setVector3('sun', sun); m.setFloat('exposure', exposure); }
      stream(o.t, lap, dt);
      thunder(o, dt);
      groundMat.setArray4('flash', flashed);
      for (const { mat } of tiles.values()) {
        mat.setMatrix3x3('toStation', toStation);
        mat.setArray4('flash', flashed);
        mat.setVector3('sun', sun);
        mat.setFloat('exposure', exposure);
      }
      starMat.setMatrix3x3('toStation', mat3(o.starAxes));
      starMat.setFloat('scale', points);
      starMat.setFloat('light', night);
      stars.setEnabled(night > 0.02);
      milky.setEnabled(night > 0.05);
      milkyMat.setMatrix3x3('toIcrf', mat3(transpose(o.starAxes)));
      milkyMat.setFloat('light', 0.85 * night);
      // The Sun through whatever air is in the way, until the ground hides it.
      const tint = sunThrough(ALT, o.sun[1]);
      const most = Math.max(...tint);
      const c = new Vector3(...tint.map((x) => Math.pow(x, 0.6)));
      for (const m of [sunMat, glareMat]) { m.setVector3('dir', sun); m.setVector3('tint', c); }
      sunMat.getScene().getMeshByName('sun').setEnabled(most > 0.004);
      glare.setEnabled(most > 0.004 && shows > 0.01);
      glareMat.setFloat('shows', shows * Math.min(1, 0.35 + most));
      return tint;
    },
  };
}

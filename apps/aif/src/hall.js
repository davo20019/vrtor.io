// Where it all happens: a round stage of dark stone at night, edged and inlaid with thin brass lines,
// under a deep blue sky. A warm lamp hangs over the stage for real things; the rest is lit by itself.
import {
  Color3, Constants, CubeMapToSphericalPolynomialTools, DefaultRenderingPipeline, DirectionalLight, HDRFiltering, HemisphericLight, Mesh, MeshBuilder, RawCubeTexture,
  ShaderMaterial, ShadowGenerator, SpotLight, Texture, ToHalfFloat, Vector3,
} from '@babylonjs/core';

export const STAGE = { center: new Vector3(0, 0, 1.1), radius: 4.6 };

const SKY_V = `precision highp float; attribute vec3 position; uniform mat4 world, viewProjection; varying vec3 vP;
void main() { vP = position; gl_Position = viewProjection * world * vec4(position, 1.); }`;
// The band of cloudy light across the sky is worked out at the sphere's corners only: it's soft, and a
// headset would pay for it at every pixel.
const NIGHT_V = `precision highp float; attribute vec3 position; uniform mat4 world, viewProjection; varying vec3 vP; varying vec3 vCloud;
float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1., 0., 0.)), f.x), mix(hash(i + vec3(0., 1., 0.)), hash(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(hash(i + vec3(0., 0., 1.)), hash(i + vec3(1., 0., 1.)), f.x), mix(hash(i + vec3(0., 1., 1.)), hash(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
void main() { vP = position; vec3 d = normalize(position); d.y = abs(d.y);
  float b = dot(d, normalize(vec3(.80, .50, -.33))) + (noise(d * 3.) - .5) * .28; float band = exp(-b * b * 11.);
  float n = noise(d * 4.) * .5 + noise(d * 9. + 3.) * .32 + noise(d * 19. + 7.) * .18;
  float gap = smoothstep(.02, .2, abs(b + (noise(d * 6. + 11.) - .5) * .2));
  vCloud = band * smoothstep(.3, .85, n) * mix(.35, 1., gap) * mix(vec3(.16, .21, .40), vec3(.34, .22, .38), noise(d * 2. + 5.));
  gl_Position = viewProjection * world * vec4(position, 1.); }`;
// The stage stands over still water, so below the horizon is the sky again, dimmer the steeper you look.
// Bands would show in so dark a gradient: a little noise hides them.
const SKY_F = `precision highp float; varying vec3 vP; varying vec3 vCloud;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float stars(vec3 d, float s, float few) { vec3 p = d * s, i = floor(p); vec3 r = hash3(i); vec3 o = (r - .5) * .5;
  float w = length(fwidth(p)) * .75 + .035; float x = length(p - i - .5 - o); return step(few, r.z) * (1. - smoothstep(w * .25, w, x)) * (.25 + .75 * r.x * r.x); }
void main() { vec3 d = normalize(vP); float under = step(d.y, 0.); float h = abs(d.y); float ahead = smoothstep(-.4, 1., d.z);
  vec3 c = mix(vec3(.030, .052, .112), vec3(.010, .014, .038), smoothstep(.0, .55, h));
  c += vec3(.045, .120, .200) * exp(-h * 8.) * (.5 + .5 * ahead);
  c += (vec3(.50, .25, .10) * exp(-h * 34.) + vec3(.10, .06, .13) * exp(-h * 9.)) * ahead * ahead * .75;
  c += vCloud * smoothstep(.0, .2, h);
  vec3 m = vec3(d.x, h, d.z); float st = stars(m, 46., .72) + .6 * stars(m + 3.1, 85., .66);
  c += vec3(.78, .86, 1.) * st * smoothstep(.02, .28, h) * (1. - under * .75);
  float mirror = mix(.66, .22, smoothstep(.0, .5, h)); c = mix(c, c * mirror + vec3(.004, .007, .016), under);
  c += (hash(gl_FragCoord.xy) - .5) / 255. * 1.6;
  gl_FragColor = vec4(c, 1.); }`;

const FLOOR_V = `precision highp float; attribute vec3 position; uniform mat4 world, viewProjection, view; varying vec3 vP; varying vec3 vV;
void main() { vec4 w = world * vec4(position, 1.); vP = w.xyz; vV = (view * w).xyz; gl_Position = viewProjection * w; }`;
const FLOOR_F = `precision highp float; varying vec3 vP; varying vec3 vV; uniform vec2 centre; uniform float radius; uniform vec3 lamp; uniform float warm, cool;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float ring(float r, float at, float w) { float aa = max(fwidth(r), .0005) * 1.2; return 1. - smoothstep(w, w + aa, abs(r - at)); }
void main() { vec2 q = vP.xz - centre; float r = length(q); if (r > radius) discard;
  float n = noise(vP.xz * 2.1) * .5 + noise(vP.xz * 6.7) * .3 + noise(vP.xz * 23.) * .2;
  float vein = 1. - smoothstep(.0, .045, abs(noise(vP.xz * 1.3 + n * .8) - .5));
  vec3 c = vec3(.036, .048, .082) * (.72 + .55 * n) + vec3(.030, .036, .052) * vein * .55;
  float pool = exp(-dot(vP.xz - lamp.xz, vP.xz - lamp.xz) * .42);
  c += vec3(.36, .25, .15) * pool * warm * (.55 + .5 * n) + vec3(.06, .12, .24) * pool * cool;
  float lines = ring(r, radius * .985, .012) + .65 * ring(r, radius * .93, .004) + .5 * ring(r, radius * .62, .004) + .4 * ring(r, radius * .34, .004);
  float a = atan(q.y, q.x) * 12. / 6.2831853; float spoke = (1. - smoothstep(.0, fwidth(a) * 1.6 + .006 / max(r, .1), abs(fract(a + .5) - .5))) * step(radius * .62, r) * step(r, radius * .93);
  c += vec3(.92, .66, .33) * (lines * .55 + spoke * .16) * (.45 + .55 * pool + .25);
  float graze = pow(1. - abs(normalize(vV).y), 5.); c += vec3(.07, .09, .16) * graze;
  c += (hash(gl_FragCoord.xy) - .5) / 255. * 1.6;
  gl_FragColor = vec4(c, 1.); }`;

// The light real things stand in, as they reflect it: a warm box overhead, a tall cool strip at either side, night all round.
const BOXES = [
  { az: -25, el: 66, w: 34, h: 16, color: [9, 6.8, 4.6] },
  { az: -78, el: 16, w: 8, h: 34, color: [1.4, 1.9, 3.2] },
  { az: 82, el: 22, w: 7, h: 34, color: [1.9, 2.3, 3.4] },
  { az: 176, el: 30, w: 24, h: 10, color: [2.6, 2.2, 1.9] },
];
const FACES = [(s, t) => [1, -t, -s], (s, t) => [-1, -t, s], (s, t) => [s, 1, t], (s, t) => [s, -1, -t], (s, t) => [s, -t, 1], (s, t) => [-s, -t, -1]];
async function lightCube(scene) {
  const N = 64;
  const deg = 180 / Math.PI;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const floats = [];
  const halves = [];
  for (const dir of FACES) {
    const f = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [x, y, z] = dir(((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1);
      const l = Math.hypot(x, y, z);
      const el = Math.asin(y / l) * deg;
      const az = Math.atan2(x, z) * deg;
      const o = (j * N + i) * 4;
      const up = sm(-30, 60, el);
      const p = [0.05 + 0.10 * up, 0.06 + 0.12 * up, 0.09 + 0.19 * up];
      for (const b of BOXES) {
        let da = Math.abs(az - b.az);
        if (da > 180) da = 360 - da;
        const k = (1 - sm(b.w - 5, b.w + 5, da)) * (1 - sm(b.h - 5, b.h + 5, Math.abs(el - b.el)));
        for (let c = 0; c < 3; c++) p[c] += b.color[c] * k;
      }
      f.set([...p, 1], o);
    }
    floats.push(f);
    halves.push(Uint16Array.from(f, (v) => ToHalfFloat(v)));
  }
  const tex = new RawCubeTexture(scene, halves, N, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_HALF_FLOAT, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.gammaSpace = false;
  const poly = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({ size: N, right: floats[0], left: floats[1], up: floats[2], down: floats[3], front: floats[4], back: floats[5], format: Constants.TEXTUREFORMAT_RGBA, type: Constants.TEXTURETYPE_FLOAT, gammaSpace: false });
  tex.sphericalPolynomial = poly;
  await new HDRFiltering(scene.getEngine(), { quality: Constants.TEXTURE_FILTERING_QUALITY_MEDIUM }).prefilter(tex);
  tex.sphericalPolynomial = poly;
  scene.environmentTexture = tex;
}

export async function createHall(scene, { phone = false } = {}) {
  const sky = MeshBuilder.CreateSphere('sky', { diameter: 120, segments: 56, sideOrientation: Mesh.BACKSIDE }, scene);
  sky.material = new ShaderMaterial('sky', scene, { vertexSource: NIGHT_V, fragmentSource: SKY_F }, { attributes: ['position'], uniforms: ['world', 'viewProjection'] });
  sky.material.backFaceCulling = false;
  sky.isPickable = false;
  sky.infiniteDistance = true;

  const floor = MeshBuilder.CreateDisc('floor', { radius: STAGE.radius, tessellation: 96 }, scene);
  floor.rotation.x = Math.PI / 2;
  floor.position.copyFrom(STAGE.center);
  floor.bakeCurrentTransformIntoVertices();
  const fm = new ShaderMaterial('floor', scene, { vertexSource: FLOOR_V, fragmentSource: FLOOR_F }, { attributes: ['position'], uniforms: ['world', 'view', 'viewProjection', 'centre', 'radius', 'lamp', 'warm', 'cool'] });
  fm.setVector2('centre', { x: STAGE.center.x, y: STAGE.center.z });
  fm.setFloat('radius', STAGE.radius);
  fm.setVector3('lamp', new Vector3(0, 0, 1.3));
  fm.setFloat('warm', 1);
  fm.setFloat('cool', 0);
  fm.backFaceCulling = false;
  floor.material = fm;
  // The stage's edge, so it has a thickness from the side.
  const rim = MeshBuilder.CreateCylinder('stage-rim', { diameter: STAGE.radius * 2, height: 0.16, tessellation: 96, cap: Mesh.NO_CAP }, scene);
  rim.position.copyFrom(STAGE.center);
  rim.position.y = -0.081;
  const rm = new ShaderMaterial('rim', scene, { vertexSource: SKY_V, fragmentSource: 'precision highp float; varying vec3 vP; void main() { float y = smoothstep(-.08, .08, vP.y); gl_FragColor = vec4(mix(vec3(.01, .014, .03), vec3(.20, .15, .10), y * y), 1.); }' }, { attributes: ['position'], uniforms: ['world', 'viewProjection'] });
  rim.material = rm;
  rim.isPickable = false;

  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemi.diffuse = Color3.FromHexString('#8fa8d8');
  hemi.groundColor = Color3.FromHexString('#1a2236');
  hemi.specular = Color3.Black();
  hemi.intensity = 0.28;
  // The lamp over the stage.
  const lamp = new SpotLight('lamp', new Vector3(-0.9, 3.3, -0.1), new Vector3(0.32, -1, 0.5).normalize(), 1.1, 9, scene);
  lamp.diffuse = Color3.FromHexString('#ffd9a8');
  lamp.intensity = 46;
  const shadows = new ShadowGenerator(phone ? 1024 : 2048, lamp);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias = 0.0006;
  shadows.normalBias = 0.004;
  lamp.shadowMinZ = 1.2;
  lamp.shadowMaxZ = 6;
  const rimLight = new DirectionalLight('rim-light', new Vector3(0.5, -0.35, -0.8).normalize(), scene);
  rimLight.diffuse = Color3.FromHexString('#6f95ff');
  rimLight.intensity = 0.9;
  await lightCube(scene);
  scene.environmentIntensity = 0.75;

  // A soft bloom round what's lit, on flat screens (a headset has no frame time to spare for it).
  let pipeline = null;
  return {
    floor,
    floors: [floor],
    shadows,
    lamp,
    hemi,
    bloom(camera) {
      pipeline = new DefaultRenderingPipeline('bloom', false, scene, [camera]);
      pipeline.imageProcessingEnabled = false;
      pipeline.samples = phone ? 2 : 4;
      pipeline.bloomEnabled = true;
      pipeline.bloomThreshold = 0.5;
      pipeline.bloomWeight = phone ? 0.35 : 0.5;
      pipeline.bloomScale = phone ? 0.35 : 0.5;
      pipeline.bloomKernel = 72;
      return pipeline;
    },
    /** The lamp's light (for real things) or the machine's cool one. */
    mood(warm) {
      fm.setFloat('warm', warm);
      fm.setFloat('cool', 1 - warm);
      lamp.setEnabled(warm > 0.05);
    },
  };
}

// The bow of the wreck, about 3,800 m down: our own reconstruction (assets-src/rms/wreck.py). The submersibles' pools
// of light are baked on the vertices; you carry a lamp of your own; the water takes the red first, then the rest.
import { Color3, Color4, Effect, MaterialPluginBase, Mesh, MeshBuilder, ShaderMaterial, SpotLight, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { decodeColors, loadModel, material } from './load.js';

const RUST = { tex: 'wreck', size: 2.9, bump: 'rust_b_n', bumpSize: 1.9, rough: 0.95, two: true, lights: 1 };
const MATS = {
  rust: RUST,
  hull: { tex: 'bow', bump: 'bow_n', level: 1.25, rough: 0.82, two: true, lights: 1 },
  glass: { color: '#8fa3a0', rough: 0.12, lights: 1, spec: 1 },
  rusticle: { ...RUST, size: 0.5, rough: 0.9 },
  silt: { ...RUST, size: 2.4, bump: 'mud_n', level: 0.7 },
  mud: { tex: 'mudgrey', bump: 'mud_n', size: 1, rough: 1, lights: 1 },
  clay: { tex: 'mudgrey', bump: 'mud_n', size: 0.7, rough: 1, lights: 1 },
  dark: { color: '#010101', rough: 1, two: true, lights: 1 },
  bronze: { rough: 0.5, two: true, lights: 1 },
  telemotor: { rough: 0.42, two: true, lights: 1 },
  life: { rough: 0.6, two: true, lights: 1 },
};

/** Sea water between the eye and things. */
class Deep extends MaterialPluginBase {
  constructor(m) {
    super(m, 'Deep', 210, { DEEP: false });
    this._enable(true);
  }
  prepareDefines(defines) { defines.DEEP = true; }
  getClassName() { return 'Deep'; }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FOG: `
  float deepD = length(vEyePosition.xyz - vPositionW);
  finalColor.rgb = finalColor.rgb * exp(-deepD * vec3(0.056, 0.032, 0.028)) + vec3(0.0018, 0.0090, 0.0140) * (1.0 - exp(-deepD * 0.06));
`,
    };
  }
}

Effect.ShadersStore.rmsSnowVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform vec3 look;
uniform float time;
uniform float height;
varying float vA;
void main() {
  const float B = 13.0;
  vec3 p = position * B;
  p += vec3(sin(time * 0.11 + color.r * 6.3) * 0.35 + time * 0.035, -time * (0.018 + 0.03 * color.g), cos(time * 0.09 + color.b * 6.3) * 0.35);
  p = mod(p - eye + B * 0.5, B) - B * 0.5;
  float d = length(p);
  gl_Position = viewProjection * vec4(eye + p, 1.0);
  float px = (0.006 + 0.012 * color.b * color.b) * height / max(gl_Position.w, 0.15);
  gl_PointSize = clamp(px, 2.6, 12.0);
  float beam = 0.30 + 0.70 * smoothstep(0.55, 0.95, dot(p / max(d, 0.01), look));
  vA = min(1.0, px / 2.6) * smoothstep(6.4, 2.0, d) * smoothstep(0.35, 1.0, d) * beam * (0.35 + 0.8 * color.r);
}`;
Effect.ShadersStore.rmsSnowFragmentShader = `
precision highp float;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vec3(0.42, 0.55, 0.58) * vA * smoothstep(1.0, 0.25, r), 1.0);
}`;

function buildSnow(scene) {
  const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = Math.random();
    for (let k = 0; k < 4; k++) col[i * 4 + k] = Math.random();
  }
  const mesh = new Mesh('snow', scene);
  const data = new VertexData();
  data.positions = pos;
  data.colors = col;
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const mat = new ShaderMaterial('snow', scene, { vertex: 'rmsSnow', fragment: 'rmsSnow' }, { attributes: ['position', 'color'], uniforms: ['viewProjection', 'eye', 'look', 'time', 'height'], needAlphaBlending: true });
  mat.alphaMode = 1;
  mat.pointsCloud = true;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  mesh.setEnabled(false);
  return { mesh, mat };
}

/** A grenadier, the long-tailed fish that lives this deep: grey, 60 cm, sculling slowly. */
function buildFish(scene, mat) {
  const n = 22, m = 10, pos = [], col = [], idx = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const h = 0.062 * Math.sin(Math.PI * Math.min(1, t * 2.1 + 0.16)) ** 0.7 * (t < 0.4 ? 1 : 1) * (t < 0.38 ? 1 : Math.max(0.05, 1 - (t - 0.38) * 1.5));
    const hh = t < 0.38 ? h : 0.062 * Math.max(0.06, 1 - (t - 0.38) / 0.62) ** 1.1;
    for (let j = 0; j < m; j++) {
      const a = (j / m) * 2 * Math.PI;
      pos.push(Math.cos(a) * hh * 0.62, Math.sin(a) * hh * (Math.sin(a) > 0 ? 1.0 : 1.15), 0.2 - t * 0.6);
      const g = 0.10 + 0.05 * Math.sin(a) + 0.03 * Math.sin(t * 40);
      col.push(g, g * 0.96, g * 0.9, 1);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + ((j + 1) % m);
    idx.push(a, b, a + m, b, b + m, a + m);
  }
  // the fin along the back, and the eyes
  const base = pos.length / 3;
  for (const [y, z] of [[0.06, 0.06], [0.125, 0.03], [0.06, -0.02]]) { pos.push(0, y, z); col.push(0.06, 0.06, 0.055, 1); }
  idx.push(base, base + 1, base + 2);
  const data = new VertexData();
  data.positions = pos;
  data.indices = idx;
  data.colors = col;
  const nr = [];
  VertexData.ComputeNormals(pos, idx, nr);
  data.normals = nr;
  const mesh = new Mesh('fish', scene);
  data.applyToMesh(mesh, true);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.metadata = { mat: 'fish', rest: Float32Array.from(pos) };
  mesh.setEnabled(false);
  return mesh;
}

const SWIMS = [
  { c: [-6, 9.6, 139], r: 5, h: 0.4, w: 0.045, ph: 0 },
  { c: [5, 16.9, 118], r: 4.5, h: 0.3, w: -0.05, ph: 2 },
  { c: [-6, 21.2, 66], r: 4, h: 0.3, w: 0.05, ph: 4 },
];

export function createWreck(scene) {
  const place = {
    id: 'wreck', root: null, floors: [], loaded: null, day: false, dry: false,
    load(onProgress) {
      place.loaded ??= (async () => {
        const { root, meshes, walk } = await loadModel(scene, 'wreck', onProgress);
        const mats = {};
        for (const m of meshes) {
          m.isPickable = false;
          const n = m.metadata.mat;
          m.material = mats[n] ??= make(n);
          const c = decodeColors(m);
          if (c) m.setVerticesData(VertexBuffer.ColorKind, c);
          m.freezeWorldMatrix();
        }
        mats.fish = make('life');
        place.fish = SWIMS.map(() => buildFish(scene, mats.fish));
        // the water itself, where nothing is
        const water = MeshBuilder.CreateSphere('water', { diameter: 900, segments: 8, sideOrientation: Mesh.BACKSIDE }, scene);
        water.material = make('dark');
        water.material.backFaceCulling = true;
        water.infiniteDistance = true;
        water.isPickable = false;
        water.alwaysSelectAsActiveMesh = true;
        place.water = water;
        const lamp = new SpotLight('lamp', Vector3.Zero(), new Vector3(0, 0, 1), 2.7, 7, scene);
        lamp.diffuse = new Color3(1, 0.97, 0.9);
        lamp.specular = new Color3(0.35, 0.35, 0.33);
        lamp.range = 40;
        lamp.intensity = 9;
        place.lamp = lamp;
        place.snow = buildSnow(scene);
        Object.assign(place, { root, floors: walk, meshes, mats });
        show(false);
      })();
      return place.loaded;
    },
    enter() {
      show(true);
      scene.clearColor = new Color4(0.004, 0.02, 0.03, 1);
      scene.imageProcessingConfiguration.exposure = 1.5;
    },
    leave() { show(false); },
    update(dt, eye, cam) {
      const t = (place.time = (place.time ?? 0) + dt);
      const f = cam.getDirection(Vector3.Forward());
      // The lamp hangs a little above and beside the head, and follows it softly.
      place.dir = place.dir ? Vector3.Lerp(place.dir, f, Math.min(1, dt * 5)).normalize() : f.clone();
      const side = Vector3.Cross(Vector3.Up(), place.dir);
      place.lamp.position.copyFrom(eye).addInPlace(side.scale(0.7)).addInPlaceFromFloats(0, 0.55, 0);
      place.lamp.direction.copyFrom(place.dir);
      const m = place.snow.mat;
      m.setFloat('time', t);
      m.setVector3('eye', eye);
      m.setVector3('look', place.dir);
      m.setFloat('height', scene.getEngine().getRenderHeight());
      place.fish.forEach((fish, i) => {
        const s = SWIMS[i], a = s.ph + t * s.w;
        fish.position.set(s.c[0] + Math.cos(a) * s.r, s.c[1] + Math.sin(t * 0.21 + i) * s.h, s.c[2] + Math.sin(a) * s.r * 0.8);
        const dx = -Math.sin(a) * Math.sign(s.w), dz = Math.cos(a) * 0.8 * Math.sign(s.w);
        fish.rotation.y = Math.atan2(dx, dz);
        if (Vector3.DistanceSquared(fish.position, eye) > 400) return;
        const rest = fish.metadata.rest, p = (fish.metadata.now ??= rest.slice());
        for (let k = 0; k < rest.length; k += 3) {
          const along = Math.max(0, 0.1 - rest[k + 2]);
          p[k] = rest[k] + Math.sin(t * 3.2 + rest[k + 2] * 11 + i) * 0.10 * along;
        }
        fish.updateVerticesData(VertexBuffer.PositionKind, p);
      });
    },
    setDay() {}, setDry() {},
  };

  function make(n) {
    const m = material(scene, `wreck-${n}`, MATS[n] ?? MATS.rust);
    m.usePhysicalLightFalloff = false;
    m.environmentIntensity = 0;
    m.ambientColor = Color3.White();
    // what the baked lamps show, without any light of the app's own
    new Deep(m);
    new Lit(m);
    return m;
  }

  function show(on) {
    place.root.setEnabled(on);
    place.water.setEnabled(on);
    place.lamp.setEnabled(on);
    place.snow.mesh.setEnabled(on);
    for (const f of place.fish) f.setEnabled(on);
  }
  return place;
}

/** Shows the baked light by itself: colour as painted, before the lamp you carry is added. */
class Lit extends MaterialPluginBase {
  constructor(m) {
    super(m, 'WreckLit', 205, { WRECKLIT: false });
    this._enable(true);
  }
  prepareDefines(defines) { defines.WRECKLIT = true; }
  getClassName() { return 'WreckLit'; }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return { CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#if defined(WRECKLIT) && defined(VERTEXCOLOR)
  finalEmissive += surfaceAlbedo * 1.1;
#endif
` };
  }
}

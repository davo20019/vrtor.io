// The ship at sea: by night as she was on 14 April 1912 (no moon, no wind, every star out), or by day to see her well.
// The lamps' light and the sky's are baked on the vertices (assets-src/rms/ship.py); the sun's shadow is drawn once.
import {
  Color3, Color4, CubeTexture, DirectionalLight, Effect, HemisphericLight, Mesh, MeshBuilder, ReflectionProbe, ShaderMaterial, ShadowGenerator, SphericalPolynomial, Vector3, VertexBuffer, VertexData,
} from '@babylonjs/core';
import { evenLight, loadModel, material } from './load.js';

const BASE = import.meta.env.BASE_URL;
const PLATE = { bump: 'plate_n', size: 1, rough: 0.5 };
const MATS = {
  white: { color: '#f0ece2', rough: 0.55 },
  deck: { tex: 'deck', size: 1, bump: 'deck_n', level: 0.6, rough: 0.8 },
  roof: { color: '#b9b3a4', rough: 0.85 },
  black: { color: '#1b1c20', ...PLATE, rough: 0.42 },
  red: { color: '#6d2c22', ...PLATE, rough: 0.75 },
  gold: { color: '#d8ab4a', rough: 0.45 },
  buff: { color: '#cf9a56', ...PLATE, rough: 0.55 },
  funnelblack: { color: '#191919', ...PLATE, rough: 0.6 },
  mast: { color: '#b98a50', rough: 0.6 },
  teak: { color: '#6d4226', rough: 0.55 },
  boat: { color: '#efeae0', rough: 0.5 },
  canvas: { color: '#cfc8b6', rough: 0.95 },
  rope: { color: '#a08a62', rough: 1 },
  wire: { color: '#2a2a2a', rough: 0.7 },
  brass: { color: '#b98d45', rough: 0.35, metal: 0.5 },
  bronze: { color: '#a77a40', rough: 0.3, metal: 0.7 },
  dark: { color: '#050505', rough: 1 },
  cowlred: { color: '#8e2f22', rough: 0.6, two: true },
  buoy: { color: '#efeae0', rough: 0.6 },
  dial: { color: '#f2eee2', rough: 0.4 },
  glass: { color: '#10161c', rough: 0.12 },
  lit: { color: '#15181b', rough: 0.12, glow: ['#ffc67a', 1.5] },
  promglass: { color: '#151a1e', rough: 0.12, glow: ['#ffb765', 0.38] },
  domeglass: { color: '#9fa7a8', rough: 0.2, glow: ['#ffd69a', 0.7] },
  lampglow: { color: '#f4efe0', rough: 0.4, glow: ['#ffd9a0', 4] },
  greenlight: { color: '#0c3a22', rough: 0.2, glow: ['#26ff86', 3] },
  redlight: { color: '#3a0c0c', rough: 0.2, glow: ['#ff2a1c', 3] },
};

// ---------- the sky: one dome, day or night

Effect.ShadersStore.rmsSkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main() { vDir = position; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
const SKY = `
vec3 rmsSky(vec3 d, float day, vec3 sun) {
  float h = max(d.y, 0.0);
  float s = max(dot(d, sun), 0.0);
  vec3 dayc = mix(vec3(0.62, 0.73, 0.82), vec3(0.10, 0.25, 0.55), pow(h, 0.5));
  dayc += vec3(1.0, 0.85, 0.6) * (0.20 * pow(s, 8.0) + 0.5 * pow(s, 90.0));
  dayc += vec3(60.0, 54.0, 44.0) * smoothstep(0.99994, 0.99998, dot(d, sun)) * step(0.0, d.y);
  // a moonless night at sea: a little airglow low down
  vec3 night = mix(vec3(0.0105, 0.0145, 0.023), vec3(0.0024, 0.0042, 0.0095), pow(h, 0.4));
  return mix(night, dayc, day);
}`;
Effect.ShadersStore.rmsSkyFragmentShader = `
precision highp float;
varying vec3 vDir;
uniform float day;
uniform vec3 sun;
${SKY}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = aces(rmsSky(normalize(vDir), day, sun));
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

Effect.ShadersStore.rmsStarsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec4 vColor;
void main() {
  vColor = color;
  gl_Position = worldViewProjection * vec4(position, 1.0);
  gl_PointSize = 8.0 * color.a;
}`;
Effect.ShadersStore.rmsStarsFragmentShader = `
precision highp float;
varying vec4 vColor;
void main() {
  float a = smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vColor.rgb * a, 1.0);
}`;

// ---------- the sea: flat calm, the long slow swell there always is, and (by night) her lights lying on it

Effect.ShadersStore.rmsSeaVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vW;
void main() { vec4 w = world * vec4(position, 1.0); vW = w.xyz; gl_Position = viewProjection * w; }`;
Effect.ShadersStore.rmsSeaFragmentShader = `
precision highp float;
varying vec3 vW;
uniform vec3 eye;
uniform vec3 sun;
uniform float day;
uniform float time;
${SKY}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// how near a horizontal ray passes a lit row of her side: x across, z along; a box 14 m by 120 m
vec3 hullLights(vec3 p, vec3 r) {
  // where the mirrored view ray crosses the plane of her side
  float s = sign(p.x);
  float t = (s * 13.6 - p.x) / (abs(r.x) < 1e-4 ? -s * 1e-4 : r.x);
  if (t < 0.0 || abs(p.x) < 13.0) return vec3(0.0);
  vec3 h = p + r * t;
  float lz = smoothstep(128.0, 100.0, abs(h.z));
  if (h.y < 0.0 || h.y > 42.0 || abs(h.z) > 134.0) return vec3(0.0);
  float sh = h.z > 0.0 ? 2.6 * h.z * h.z / 18098.0 : 1.2 * abs(h.z * h.z * h.z) / 2434700.0;
  float y = h.y - sh;
  float row = 0.0;
  row += 0.55 * exp(-pow((y - 6.3) / 0.8, 2.0)) + 0.8 * exp(-pow((y - 9.2) / 0.8, 2.0)) + 0.9 * exp(-pow((y - 12.3) / 0.8, 2.0));
  float mid = smoothstep(-84.0, -78.0, h.z) * smoothstep(78.0, 72.0, h.z);
  row += mid * (1.5 * exp(-pow((y - 14.9) / 0.9, 2.0)) + 2.4 * exp(-pow((y - 17.9) / 0.8, 2.0)) + 1.2 * exp(-pow((y - 20.6) / 0.9, 2.0)));
  float dots = 0.45 + 0.55 * noise(vec2(h.z * 0.8, floor(y / 3.0) * 7.0));
  return vec3(1.0, 0.66, 0.32) * row * lz * dots * 0.22;
}
void main() {
  vec3 v = vW - eye;
  float dist = length(v);
  v /= dist;
  vec2 p = vW.xz;
  float f = 1.0 / (1.0 + dist * dist * 0.00004);
  vec3 n = vec3(0.0, 1.0, 0.0);
  float a = time * 0.35;
  n.x += 0.010 * cos(p.x * 0.07 + p.y * 0.04 + a) * f;
  n.z += 0.012 * cos(p.y * 0.06 - p.x * 0.03 + a * 1.1) * f;
  vec2 q = p * 0.35 + vec2(a * 0.35, -a * 0.28);
  vec2 q2 = p * 1.3 - vec2(a * 0.5, a * 0.3);
  n.x += ((noise(q) - noise(q + vec2(0.5, 0.0))) * 0.050 + (noise(q2) - noise(q2 + vec2(0.5, 0.0))) * 0.028) * f;
  n.z += ((noise(q + 17.0) - noise(q + vec2(17.0, 17.5))) * 0.050 + (noise(q2 + 9.0) - noise(q2 + vec2(9.0, 9.5))) * 0.028) * f;
  n = normalize(n);
  vec3 r = reflect(v, n);
  r.y = abs(r.y);
  float c = max(dot(-v, n), 0.0);
  float fr = 0.02 + 0.98 * pow(1.0 - c, 5.0);
  vec3 sky = rmsSky(r, day, sun);
  float gl = pow(max(dot(r, sun), 0.0), 900.0);
  vec3 deep = mix(vec3(0.0012, 0.002, 0.0035), vec3(0.010, 0.048, 0.075), day);
  // her own dark shape, mirrored
  float s = sign(p.x);
  float t = (s * 13.6 - vW.x) / (abs(r.x) < 1e-4 ? -s * 1e-4 : r.x);
  vec3 h = vW + r * t;
  float ship = t > 0.0 && abs(vW.x) > 12.0 ? smoothstep(136.0, 128.0, abs(h.z)) * smoothstep(mix(17.0, 24.0, smoothstep(90.0, 70.0, abs(h.z))), mix(16.0, 22.0, smoothstep(90.0, 70.0, abs(h.z))), h.y) : 0.0;
  vec3 hull = mix(vec3(0.004, 0.005, 0.007), h.y > 11.0 ? vec3(0.42, 0.43, 0.42) : vec3(0.02, 0.022, 0.026), day);
  vec3 col = mix(deep, mix(sky, hull, ship), fr);
  col += vec3(1.0, 0.9, 0.7) * gl * 4.0 * day;
  col += (1.0 - day) * hullLights(vW, r) * (0.10 + fr * 1.2);
  // light spilling on the water close alongside
  col += (1.0 - day) * vec3(1.0, 0.66, 0.34) * 0.0035 * exp(-max(abs(p.x) - 14.0, 0.0) / 9.0) * smoothstep(110.0, 70.0, abs(p.y));
  // out to the horizon it becomes the sky
  vec3 hor = rmsSky(normalize(vec3(v.x, 0.004, v.z)), day, sun);
  col = mix(col, hor, 1.0 - exp(-dist * mix(0.00022, 0.00042, day)));
  gl_FragColor = vec4(pow(aces(col), vec3(1.0 / 2.2)), 1.0);
}`;

function starTint(bv) {
  const t = (4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))) / 100;
  const clamp = (x) => Math.min(255, Math.max(0, x));
  const r = t <= 66 ? 255 : clamp(329.7 * Math.pow(t - 60, -0.1332));
  const g = clamp(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : clamp(138.52 * Math.log(t - 10) - 305.04);
  const m = Math.max(r, g, b);
  return [r, g, b].map((c) => 0.5 + 0.5 * (c / m));
}

// The stars over 41 deg 46 min N, 50 deg 14 min W at 11:40 pm ship's time, 14 April 1912 (about 03:15 GMT on the 15th).
// The ship heads a little south of west (266 degrees true), so +z is the west.
const LAT = (41.77 * Math.PI) / 180;
const LST = (() => {
  // Greenwich sidereal time at 1912-04-15 03:15 UT, then west to 50.23
  const d = 2419507.5 + 3.25 / 24 + 0.0 - 2451545.0 + 0.0;
  const gmst = 280.46061837 + 360.98564736629 * d;
  return (((gmst - 50.23) % 360) + 360) % 360 * (Math.PI / 180);
})();
const HEADING = (266 * Math.PI) / 180;
const OBL = (23.4393 * Math.PI) / 180;

/** An ecliptic direction (J2000) to the ship's frame: x starboard, y up, z the bow. */
function toShip(x, y, z) {
  // to the equator
  const ex = x, ey = y * Math.cos(OBL) - z * Math.sin(OBL), ez = y * Math.sin(OBL) + z * Math.cos(OBL);
  // to the local sky: hour angle
  const c = Math.cos(LST), s = Math.sin(LST);
  const mx = ex * c + ey * s, my = -ex * s + ey * c;      // mx toward the meridian on the equator, my east
  const up = mx * Math.cos(LAT) + ez * Math.sin(LAT);
  const north = -mx * Math.sin(LAT) + ez * Math.cos(LAT);
  const east = my;
  const fwd = north * Math.cos(HEADING) + east * Math.sin(HEADING);
  const stb = -north * Math.sin(HEADING) + east * Math.cos(HEADING);
  return new Vector3(stb, up, fwd);
}

function buildStars(scene) {
  const mesh = new Mesh('stars', scene);
  mesh.isPickable = false;
  mesh.infiniteDistance = true;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.alphaIndex = 1;
  const mat = new ShaderMaterial('stars', scene, { vertex: 'rmsStars', fragment: 'rmsStars' }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection'], needAlphaBlending: true });
  mat.alphaMode = 1; // add
  mat.pointsCloud = true;
  mat.disableDepthWrite = true;
  mesh.material = mat;
  mesh.setEnabled(false);
  const ready = fetch(`${BASE}sky/stars.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`stars.bin: ${r.status}`)))).then((buf) => {
    const v = new DataView(buf);
    const pos = [], col = [];
    for (let o = 0; o + 10 <= buf.byteLength; o += 10) {
      const d = toShip(v.getInt16(o, true) / 32767, v.getInt16(o + 2, true) / 32767, v.getInt16(o + 4, true) / 32767);
      if (d.y < -0.01) continue;
      const mag = v.getInt16(o + 6, true) / 100;
      const t = starTint(v.getInt16(o + 8, true) / 1000);
      // the air dims them low down
      const b = Math.min(1, Math.max(0.16, Math.pow(10, -0.17 * (mag - 1.2)))) * Math.min(1, 0.25 + d.y * 5);
      pos.push(d.x * 4000, d.y * 4000, d.z * 4000);
      col.push(t[0] * b, t[1] * b, t[2] * b, Math.min(8, Math.max(1.3, 1.4 + (3.2 - mag) * 0.9)) / 8);
    }
    const data = new VertexData();
    data.positions = pos;
    data.colors = col;
    data.applyToMesh(mesh);
  }).catch((err) => console.warn('[rms] no stars', err));
  return { mesh, ready };
}

export function createShip(scene) {
  const sunDir = new Vector3(0.62, 0.62, 0.30).normalize();
  const place = {
    id: 'ship', root: null, floors: [], loaded: null, day: false, dry: false,
    load(onProgress) {
      place.loaded ??= (async () => {
        const stars = buildStars(scene);
        const { root, meshes, walk } = await loadModel(scene, 'ship', onProgress);
        const mats = {};
        place.meshes = meshes;
        place.mats = mats;
        for (const m of meshes) {
          const n = m.metadata.mat;
          const def = MATS[n] ?? { color: '#ff00ff' };
          m.material = mats[n] ??= material(scene, `ship-${n}`, def);
          const c = m.getVerticesData(VertexBuffer.ColorKind);
          if (def.glow || !c) m.useVertexColors = false;
          else {
            const k = c.length / m.getTotalVertices();
            const night = new Float32Array(m.getTotalVertices() * 4).fill(1), day = new Float32Array(night);
            for (let i = 0, j = 0; i < c.length; i += k, j += 4) {
              for (let q = 0; q < 3; q++) night[j + q] = c[i + q] * c[i + q];
              // a little starlight on what the lamps don't reach
              const ao = k > 3 ? c[i + 3] : 1;
              night[j] += 0.010 * ao; night[j + 1] += 0.013 * ao; night[j + 2] += 0.020 * ao;
              day[j] = day[j + 1] = day[j + 2] = 0.25 + 0.75 * ao;
            }
            m.metadata.night = night;
            m.metadata.daylight = day;
            m.setVerticesData(VertexBuffer.ColorKind, night, true);
          }
          m.isPickable = true;
          m.freezeWorldMatrix();
        }
        place.root = root;
        place.floors = walk;

        // sky and sea
        const sky = MeshBuilder.CreateSphere('sky', { diameter: 8400, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
        sky.infiniteDistance = true;
        sky.isPickable = false;
        sky.alwaysSelectAsActiveMesh = true;
        const skyMat = new ShaderMaterial('sky', scene, { vertex: 'rmsSky', fragment: 'rmsSky' }, { attributes: ['position'], uniforms: ['worldViewProjection', 'day', 'sun'] });
        skyMat.setVector3('sun', sunDir);
        skyMat.disableDepthWrite = true;
        sky.material = skyMat;
        // drawn first, under everything
        sky.alphaIndex = 0;
        const sea = MeshBuilder.CreateDisc('sea', { radius: 8000, tessellation: 64 }, scene);
        sea.rotation.x = Math.PI / 2;
        sea.isPickable = false;
        const seaMat = new ShaderMaterial('sea', scene, { vertex: 'rmsSea', fragment: 'rmsSea' }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'eye', 'sun', 'day', 'time'] });
        seaMat.setVector3('sun', sunDir);
        sea.material = seaMat;
        Object.assign(place, { sky, sea, skyMat, seaMat, stars: stars.mesh });

        // daylight: the sun and the open sky; its shadow is drawn once
        const sun = new DirectionalLight('sun', sunDir.scale(-1), scene);
        sun.position = sunDir.scale(200);
        sun.diffuse = Color3.FromHexString('#fff2dd');
        sun.intensity = 3.4;
        sun.autoCalcShadowZBounds = true;
        const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), scene);
        fill.diffuse = Color3.FromHexString('#a9c4e6');
        fill.groundColor = Color3.FromHexString('#4a5f70');
        fill.specular = Color3.Black();
        fill.intensity = 0.9;
        Object.assign(place, { sun, fill });

        // by night nothing lights her but her lamps: an even light for the baked colours to shape
        const probe = new ReflectionProbe('ship-sky', 64, scene, true, true, true);
        probe.position = new Vector3(0, 40, 0);
        probe.renderList.push(sky);
        probe.cubeTexture._shouldRender = () => false;
        place.probe = probe;
        for (const m of Object.values(mats)) m.reflectionTexture = probe.cubeTexture;
        await stars.ready;
        show(false);
      })();
      return place.loaded;
    },
    enter() {
      show(true);
      apply();
      scene.fogMode = 0;
    },
    leave() {
      show(false);
    },
    setDay(on) {
      place.day = on;
      apply();
    },
    setDry(on) {
      place.dry = on;
      place.sea.setEnabled(!on);
    },
    update(dt, eye) {
      place.time = (place.time ?? 0) + dt;
      place.seaMat.setFloat('time', place.time);
      place.seaMat.setVector3('eye', eye);
    },
  };

  function show(on) {
    place.root.setEnabled(on);
    place.sky.setEnabled(on);
    place.sea.setEnabled(on && !place.dry);
    place.stars.setEnabled(on && !place.day);
    place.sun.setEnabled(on && place.day);
    place.fill.setEnabled(on && place.day);
  }

  async function apply() {
    const day = place.day;
    place.skyMat.setFloat('day', day ? 1 : 0);
    place.seaMat.setFloat('day', day ? 1 : 0);
    place.stars.setEnabled(!day);
    place.sun.setEnabled(day);
    place.fill.setEnabled(day);
    scene.clearColor = day ? new Color4(0.6, 0.7, 0.8, 1) : new Color4(0.005, 0.007, 0.012, 1);
    scene.imageProcessingConfiguration.exposure = day ? 0.85 : 1.15;
    for (const m of place.meshes) {
      const c = day ? m.metadata.daylight : m.metadata.night;
      if (c) m.updateVerticesData(VertexBuffer.ColorKind, c);
    }
    for (const [n, m] of Object.entries(place.mats)) {
      const g = MATS[n]?.glow;
      m.unfreeze();
      if (g) m.emissiveColor = day ? Color3.Black() : Color3.FromHexString(g[0]).toLinearSpace().scale(g[1]);
      m.environmentIntensity = day ? 0.55 : 1;
      m.specularIntensity = day ? 1 : 0.35;
    }
    if (day && !place.shadows) {
      const sg = (place.shadows = new ShadowGenerator(4096, place.sun));
      sg.usePercentageCloserFiltering = true;
      sg.bias = 0.0012;
      sg.normalBias = 0.02;
      for (const m of place.meshes) {
        if (!['wire', 'rope', 'glass', 'lit', 'gold', 'dial'].includes(m.metadata.mat)) sg.addShadowCaster(m, false);
        m.receiveShadows = true;
      }
      sg.getShadowMap().refreshRate = 0;
    }
    // the sky as the glass and the paint see it
    place.sky.setEnabled(true);
    await new Promise((r) => scene.onAfterRenderObservable.addOnce(() => setTimeout(r)));
    if (!place.root.isEnabled()) return;
    place.probe.cubeTexture.render();
    evenLight(place.probe.cubeTexture, day ? 0.5 : 1);
  }
  return place;
}

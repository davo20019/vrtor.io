// Everything there is to see, by scale: the stars, the Milky Way, the neighbours, our part of the universe, the web,
// the edge. Each comes and goes as the map's scale passes through it.
import { Color3, Constants, Effect, Matrix, Mesh, MeshBuilder, ShaderMaterial, Texture, Vector3, Vector4, VertexData } from '@babylonjs/core';
import { createSoftLines } from '@vrtor/xr-shell';
import { bytes, FLOAT3, pointMesh, pointsMaterial, SHORT3, words } from './points.js';
import { smooth } from './map.js';

const DATA = `${import.meta.env.BASE_URL}data/`;
const ZERO = [0, 0, 0];
/** Bytes, as they come. `progress(part)` is called with 0 to 1. */
async function load(name, progress = null, size = 0) {
  const r = await fetch(DATA + name);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  if (!progress || !r.body) return new Uint8Array(await r.arrayBuffer());
  const out = new Uint8Array(size);
  let at = 0;
  for (const reader = r.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.set(value, at);
    at += value.length;
    progress(at / size);
  }
  return out;
}
const json = async (name) => (await fetch(DATA + name)).json();

/** Yellow galaxies close by, orange ones farther out, young blue ones farther still, then quasars; and those measured one by one. */
const PALETTE = [new Vector4(1, 0.87, 0.62, 1), new Vector4(1, 0.47, 0.24, 1.1), new Vector4(0.36, 0.58, 1, 1), new Vector4(0.42, 1, 0.82, 1.15), new Vector4(0.72, 0.86, 1, 1)];

Effect.ShadersStore.uniPhotoVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec2 vUV;
void main() {
  vUV = uv;
  gl_Position = viewProjection * (world * vec4(position, 1.0));
  gl_Position.z = gl_Position.w * 0.9999;
}`;
Effect.ShadersStore.uniPhotoFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D map;
uniform float gain;
void main() {
  gl_FragColor = vec4(texture2D(map, vUV).rgb * gain, 1.0);
}`;
Effect.ShadersStore.uniEdgeVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vDir;
varying vec3 vPos;
void main() {
  vDir = position;
  vPos = (world * vec4(position, 1.0)).xyz;
  gl_Position = viewProjection * vec4(vPos, 1.0);
  gl_Position.z = gl_Position.w * 0.99995;
}`;
// The first light: Planck's map, hot and cold. Longitude 0 is +z here, 90 is -x.
Effect.ShadersStore.uniEdgeFragmentShader = `
precision highp float;
varying vec3 vDir;
varying vec3 vPos;
uniform sampler2D map;
uniform float gain;
void main() {
  vec3 d = normalize(vDir);
  float lon = atan(-d.x, d.z) / 6.2831853;
  float ua = 0.5 - lon, ub = fract(ua + 0.5) - 0.5;
  vec2 uv = vec2(fwidth(ua) < fwidth(ub) + 1e-4 ? ua : ub, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  float t = texture2D(map, uv).r * 4.0;
  vec3 c = mix(vec3(0.02, 0.07, 0.34), vec3(0.10, 0.26, 0.50), clamp(t, 0.0, 1.0));
  c = mix(c, vec3(0.42, 0.38, 0.32), clamp(t - 1.0, 0.0, 1.0));
  c = mix(c, vec3(0.72, 0.40, 0.12), clamp(t - 2.0, 0.0, 1.0));
  c = mix(c, vec3(0.62, 0.16, 0.04), clamp(t - 3.0, 0.0, 1.0));
  gl_FragColor = vec4(c * gain, 1.0);
}`;

function photoMaterial(scene, name, texture) {
  const m = new ShaderMaterial(name, scene, { vertex: 'uniPhoto', fragment: 'uniPhoto' }, { attributes: ['position', 'uv'], uniforms: ['world', 'viewProjection', 'gain'], samplers: ['map'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.disableDepthWrite = true;
  m.backFaceCulling = false;
  m.setTexture('map', texture);
  m.setFloat('gain', 1);
  return m;
}
/** Squares as one mesh: each { p: middle, u, v: half-sides, uv: [u0, v0, u1, v1] }. */
function quads(scene, name, list, material) {
  const pos = [], uv = [], idx = [];
  for (const { p, u, v, uv: [a, b, c, d] } of list) {
    const o = pos.length / 3;
    for (const [s, t, x, y] of [[-1, -1, a, b], [1, -1, c, b], [1, 1, c, d], [-1, 1, a, d]]) {
      pos.push(p[0] + u[0] * s + v[0] * t, p[1] + u[1] * s + v[1] * t, p[2] + u[2] * s + v[2] * t);
      uv.push(x, y);
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const mesh = new Mesh(name, scene);
  const d = new VertexData();
  d.positions = pos;
  d.uvs = uv;
  d.indices = idx;
  d.applyToMesh(mesh);
  mesh.material = material;
  return setUp(mesh);
}
function setUp(mesh) {
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.metadata = { sky: true };
  mesh.renderingGroupId = 0;
  return mesh;
}
/** Something the map carries about. */
function carried(mesh, unit, origin = ZERO) {
  const matrix = Matrix.Identity();
  mesh.freezeWorldMatrix(matrix);
  return {
    mesh, matrix, unit, origin, count: 0,
    moved() {
      matrix.markAsUpdated();
      if (mesh._worldMatrix !== matrix) mesh.freezeWorldMatrix(matrix);
    },
    part() {},
  };
}

export function createLayers(scene, map) {
  const layers = [];
  const add = (layer) => { layers.push(layer); return layer; };
  const texture = (file) => {
    const t = new Texture(DATA + file, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  const info = { named: [], figures: [], near: [], photos: [], globulars: [], web: null, catalogue: 0 };
  /** How much of each cloud to draw (1: all): less on a machine that can't keep up. */
  let share = 1;
  /** Bright or faint: the thin fan along the equator, against all the rest. */
  let fanOnly = 1;
  /** The first light, shown close to as well as from afar (0 to 1). */
  let here = 0, edgeOn = false;

  // ---- near to far; each has `shows(log)`: how bright at that scale (0: not drawn)
  async function begin(progress) {
    const [starBytes, starInfo, milkyBytes, milkyInfo] = await Promise.all([load('stars.bin'), json('stars.json'), load('milky.bin'), json('milky.json')]);
    progress?.(1);
    // The stars.
    const starMat = pointsMaterial(scene, 'stars', 'uniStar', 'star');
    const stars = pointMesh(scene, 'stars', starBytes, 16, { position: FLOAT3, star: words(12, 2) }, starMat);
    const starF = new Float32Array(starBytes.buffer), starW = new Uint16Array(starBytes.buffer);
    info.named = starInfo.named.map((s) => ({ ...s, p: [starF[s.i * 4], starF[s.i * 4 + 1], starF[s.i * 4 + 2]] }));
    info.figures = starInfo.figures;
    const starAt = (i) => [starF[i * 4], starF[i * 4 + 1], starF[i * 4 + 2]];
    add({
      id: 'stars', parts: [{ ...stars, unit: 1, origin: ZERO }], mat: starMat, size: 0, biggest: 15, near: 0.03, gain: 1.7,
      shows: (l) => 1 - smooth(2.4, 3.5, l), share: () => 1,
      set(m, g, scale) {
        starMat.setVector2('eyes', { x: scale, y: 5 * Math.log10(Math.max(1, scale / 9)) });
      },
      at: starAt, n: stars.count, magnitude: (i) => (starW[i * 8 + 7] / 65535) * 30 - 10, kind: 'star',
      colour: (i) => (starW[i * 8 + 6] / 65535) * 3 - 0.5,
    });
    // The constellations' lines, from star to star.
    const lines = [], colours = [];
    for (const f of starInfo.figures) for (const l of f.lines) {
      lines.push(l.map((i) => Vector3.FromArray(starAt(i))));
      colours.push(l.map(() => (f.id === 'Ori' ? [1, 0.82, 0.45, 1] : [0.30, 0.42, 0.75, 0.3])));
    }
    const figures = createSoftLines(scene, 'figures', lines, { color: Color3.White(), alpha: 0.5, colors: colours, add: true });
    setUp(figures.mesh);
    add({ id: 'figures', parts: [carried(figures.mesh, 1)], shows: (l) => 1 - smooth(1.4, 2.3, l), set: (m, g) => figures.setColor(Color3.White(), 0.6 * g) });

    // The Milky Way.
    const gc = [0, -0.0046 * milkyInfo.gc, milkyInfo.gc];
    info.centre = gc;
    const discMat = pointsMaterial(scene, 'milky', 'uniDisc', 'tint');
    const disc = pointMesh(scene, 'milky', milkyBytes, 12, { position: SHORT3, tint: bytes(8, 4) }, discMat);
    const milkyGain = (l) => Math.max(0.45 * (1 - smooth(0.5, 3.2, l)), smooth(2.5, 4, l)) * (1 - smooth(4.9, 5.8, l));
    add({ id: 'milky', parts: [{ ...disc, unit: milkyInfo.scale, origin: gc }], mat: discMat, size: 300, biggest: 30, near: 0.12, shows: milkyGain, gain: 0.07, sizeOf: (l) => 1100 - 800 * smooth(2, 3.6, l), soft: 2600, share: (s) => s });
    const R = milkyInfo.half, soft = photoMaterial(scene, 'milky-glow', texture('milky.webp'));
    // Four sheets through its thickness, so it has some from the side.
    const sheet = (y, k = 1) => ({ p: [0, y, 0], u: [R * k, 0, 0], v: [0, 0, R * k], uv: [0, 1, 1, 0] });
    const glow = quads(scene, 'milky-glow', [sheet(-420), sheet(420)], soft);
    add({ id: 'glow', parts: [carried(glow, 1, gc)], shows: (l) => smooth(2.9, 4.1, l) * (1 - smooth(6.6, 7.8, l)), set: (m, g) => soft.setFloat('gain', 0.2 * g) });
    // Star clusters and globular clusters where they've been measured to be.
    const tiny = (list, rgb, size) => {
      const u8 = new Uint8Array(list.length * 16), f = new Float32Array(u8.buffer);
      list.forEach((p, i) => {
        f.set([p[0], p[1], p[2]], i * 4);
        const c = typeof rgb === 'function' ? rgb(p) : rgb;
        u8.set([...c, size], i * 16 + 12);
      });
      return u8;
    };
    const dots = (id, list, rgb, size, o) => {
      const m = pointsMaterial(scene, id, 'uniDisc', 'tint');
      const mesh = pointMesh(scene, id, tiny(list, rgb, 255), 16, { position: FLOAT3, tint: bytes(12, 4) }, m);
      return add({ id, parts: [{ ...mesh, unit: 1, origin: ZERO }], mat: m, size, biggest: 14, near: 0.1, at: (i) => list[i].slice(0, 3), n: list.length, ...o });
    };
    dots('clusters', milkyInfo.clusters, (p) => (p[3] < 7.5 ? [120, 180, 255] : [200, 205, 220]), 90, { kind: 'cluster', gain: 0.4, shows: (l) => smooth(1.8, 2.8, l) * (1 - smooth(5, 5.8, l)) });
    dots('globulars', milkyInfo.globulars, [255, 196, 120], 240, { kind: 'globular', gain: 1.1, names: milkyInfo.globularNames, shows: (l) => smooth(2.8, 3.8, l) * (1 - smooth(5.8, 6.6, l)) });
  }

  async function rest(progress) {
    const [near, photos, farBytes, webInfo] = await Promise.all([json('near.json'), json('photos.json'), load('far.bin'), json('web.json')]);
    // The neighbours: every galaxy of the Local Volume Database, and photographs of the great ones.
    info.near = near.map(([n, x, y, z, m]) => ({ n, p: [x, y, z], m }));
    const nearBytes = new Uint8Array(near.length * 16), nf = new Float32Array(nearBytes.buffer);
    near.forEach(([, x, y, z, m], i) => {
      nf.set([x, y, z], i * 4);
      const k = Math.max(0.12, Math.min(1, (-m - 5) / 14));
      nearBytes.set([255 * (0.5 + 0.5 * k) * 0.9, 225 * (0.45 + 0.55 * k), 200 * (0.5 + 0.5 * k), 255 * k * k], i * 16 + 12);
    });
    const nearMat = pointsMaterial(scene, 'near', 'uniDisc', 'tint');
    const nearMesh = pointMesh(scene, 'near', nearBytes, 16, { position: FLOAT3, tint: bytes(12, 4) }, nearMat);
    add({ id: 'near', parts: [{ ...nearMesh, unit: 1, origin: ZERO }], mat: nearMat, size: 8000, biggest: 11, near: 0.25, gain: 1.1, kind: 'near', at: (i) => near[i].slice(1, 4), n: near.length, shows: (l) => smooth(4.4, 5.3, l) * (1 - smooth(7.6, 8.4, l)) });
    info.photos = photos;
    const photoMat = photoMaterial(scene, 'photos', texture('galaxies.webp'));
    const tile = (cell) => {
      const x = cell % 4, y = Math.floor(cell / 4), e = 0.002;
      return [x / 4 + e, 1 - (y + 1) / 4 + e, (x + 1) / 4 - e, 1 - y / 4 - e];
    };
    // invertY is off: the file's top row is v = 0.
    const flip = ([a, b, c, d]) => [a, 1 - b, c, 1 - d];
    const M = 1e6, less = (v) => v.map((x) => x / M);
    const pictures = quads(scene, 'photos', photos.map((g) => ({ p: less(g.p), u: less(g.u), v: less(g.v), uv: flip(tile(g.cell)) })), photoMat);
    add({ id: 'photos', parts: [carried(pictures, M)], shows: (l) => smooth(3.6, 4.6, l) * (1 - smooth(7.8, 8.6, l)), set: (m, g) => photoMat.setFloat('gain', 1.25 * g) });

    // Our part of the universe, all round: Cosmicflows-4.
    const galaxies = () => {
      const m = pointsMaterial(scene, 'galaxies', 'uniGalaxy', 'kind');
      m.setArray4('palette', PALETTE.flatMap((c) => [c.x, c.y, c.z, c.w]));
      return m;
    };
    const kinds = { position: SHORT3, kind: bytes(6, 2) };
    const farMat = galaxies(), far = pointMesh(scene, 'far', farBytes, 8, kinds, farMat);
    const farS = new Int16Array(farBytes.buffer), FAR = 1.7e9;
    add({
      id: 'far', parts: [{ ...far, unit: FAR, origin: ZERO }], mat: farMat, room: 0.0055, biggest: 18, near: 0.25, gain: 1.15, kind: 'galaxy',
      at: (i) => [0, 1, 2].map((k) => (farS[i * 4 + k] / 32767) * FAR), n: far.count, shows: (l) => smooth(5.6, 6.8, l) * (1 - 0.88 * smooth(8.3, 8.8, l)) * (1 - 0.8 * smooth(9.3, 10, l)),
    });

    // The first light.
    const edgeMat = new ShaderMaterial('edge', scene, { vertex: 'uniEdge', fragment: 'uniEdge' }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'gain'], samplers: ['map'], needAlphaBlending: true });
    edgeMat.alphaMode = Constants.ALPHA_ADD;
    edgeMat.disableDepthWrite = true;
    edgeMat.setTexture('map', texture('cmb.webp'));
    const edge = setUp(MeshBuilder.CreateSphere('edge', { diameter: 2, segments: 48, sideOrientation: Mesh.BACKSIDE }, scene));
    edge.alphaIndex = -1;
    edge.material = edgeMat;
    add({ id: 'edge', parts: [carried(edge, 45.27e9)], shows: (l) => Math.max(smooth(9.95, 10.5, l), here * smooth(9, 9.8, l)), set: (m, g) => edgeMat.setFloat('gain', 0.6 * g) });

    // The cosmic web: DESI.
    info.web = webInfo;
    const webBytes = await load('web.bin', progress, webInfo.count * 8);
    const fanMat = galaxies(), restMat = galaxies();
    const parts = [];
    let o = 0;
    for (const [i, c] of webInfo.chunks.entries()) {
      const slice = new Uint8Array(webBytes.buffer, o * 8, c.n * 8);
      const mesh = pointMesh(scene, `web-${i}`, slice, 8, kinds, i < webInfo.fan ? fanMat : restMat);
      parts.push({ ...mesh, unit: c.h, origin: c.o, radius: c.h * 1.74, fan: i < webInfo.fan, shorts: new Int16Array(webBytes.buffer, o * 8, c.n * 4), kinds: slice });
      o += c.n;
    }
    // Seen whole from far off, they pile up on a few pixels: fewer of them look the same, and a headset keeps up.
    const thin = () => 1 - 0.5 * smooth(10.25, 10.5, map.log);
    const web = { room: 0.0042, biggest: 22, near: 0.2, share: (s) => s * thin(), kind: 'galaxy' };
    const shows = (l) => smooth(8.2, 8.55, l);
    // Dimmer as it's drawn smaller, as there are more to every pixel.
    const gain = (k) => (l) => k * Math.min(1.5, 10 ** (0.04 - 0.5 * (l - 8.5) - 1.0 * Math.max(0, l - 9.85)));
    add({ id: 'fan', parts: parts.filter((p) => p.fan), mat: fanMat, ...web, gain: gain(1), shows });
    add({ id: 'web', parts: parts.filter((p) => !p.fan), mat: restMat, ...web, share: (s) => s * thin() * (1 - 0.6 * fanOnly), gain: gain(0.75), shows: (l) => shows(l) * (1 - 0.9 * fanOnly * smooth(8.3, 9.3, l)) });
  }

  // ---------------------------------------------------------------- every frame
  const sun = new Vector3(), tmp = new Vector3();
  const shell = new Vector4(0, 1, 0, 1), slab = new Vector4(0, 1, 0, 0), slice = { x: 1e6, y: 1 };
  /** Light's shell, in light years (0: none), and the slice (null: none), in the room. */
  let shellLy = 0, cut = null;
  function update(camera, dt) {
    here += ((edgeOn ? 1 : 0) - here) * (1 - Math.exp(-dt * 2));
    map.toRoom(ZERO, sun);
    const r = shellLy / map.scale;
    shell.set(r, 1 / Math.max(0.012, r * 0.05), shellLy > 0 ? 3.6 : 0, 0.4);
    if (cut) {
      slab.set(cut.n.x, cut.n.y, cut.n.z, -Vector3.Dot(cut.n, cut.p));
      slice.x = cut.half;
      slice.y = 0.04;
    } else {
      slice.x = 1e6;
      slice.y = 1;
    }
    const eye = camera.globalPosition, ahead = camera.getForwardRay ? camera.getDirection(Vector3.Forward()) : null;
    // The middle of the map, where it's thickest, is dimmed as it shrinks, or it would be one white blaze.
    even.x = 8e9 / map.scale;
    even.y = smooth(8.9, 9.7, map.log);
    for (const l of layers) {
      const g = l.off ? 0 : l.shows(map.log);
      const on = g > 0.012;
      l.bright = g;
      for (const p of l.parts) {
        if (!on) { if (p.mesh.isVisible) p.mesh.isVisible = false; continue; }
        map.matrix(p.unit, p.origin, p.matrix);
        p.moved();
        let seen = true;
        if (p.radius && ahead) {
          // Out of view altogether: well behind, or well to the side.
          tmp.set(p.matrix.m[12] - eye.x, p.matrix.m[13] - eye.y, p.matrix.m[14] - eye.z);
          const far = tmp.length(), wide = p.radius / map.scale;
          if (far > wide) seen = Vector3.Dot(tmp, ahead) / far > Math.cos(Math.min(Math.PI, 1.08 + Math.asin(wide / far)));
        }
        if (p.mesh.isVisible !== seen) p.mesh.isVisible = seen;
        p.seen = seen;
        if (seen && l.share) p.part(l.share(share));
      }
      if (!on) continue;
      if (l.mat) {
        const s = l.share ? l.share(share) : 1;
        const look = (l.look ??= new Vector4());
        const gain = typeof l.gain === 'function' ? l.gain(map.log) : l.gain ?? 1;
        look.set(l.room ?? ((l.sizeOf?.(map.log) ?? l.size) / map.scale), gain * g * s ** -0.6 * (cut && l.kind === 'galaxy' ? 1.6 : 1), l.biggest, Math.max(l.near, (l.soft ?? 0) / map.scale));
        l.mat.setVector4('look', look);
        if (l.kind === 'galaxy') l.mat.setVector2('even', even);
        l.mat.setVector3('sun', sun);
        l.mat.setVector4('shell', shell);
        l.mat.setVector4('slab', slab);
        l.mat.setVector2('slice', l.kind === 'galaxy' ? slice : NO_SLICE);
      }
      l.set?.(l.mat, g, map.scale);
    }
  }
  const even = { x: 1, y: 0 };
  const NO_SLICE = { x: 1e6, y: 1 };
  // Pixels in a radian, as each eye is drawn.
  scene.onBeforeDrawPhaseObservable.add(() => {
    const camera = scene.activeCamera;
    if (!camera) return;
    const px = 0.5 * scene.getProjectionMatrix().m[5] * scene.getEngine().getRenderHeight() * (camera.viewport?.height ?? 1);
    for (const l of layers) if (l.mat) l.mat.setFloat('px', px);
  });

  return {
    begin, rest, update, info, list: layers,
    get: (id) => layers.find((l) => l.id === id),
    set shell(ly) { shellLy = ly; },
    get shell() { return shellLy; },
    set slice(v) { cut = v; },
    get slice() { return cut; },
    set fanOnly(v) { fanOnly = v; },
    get fanOnly() { return fanOnly; },
    set edge(v) { edgeOn = v; },
    set share(v) { share = v; },
    get share() { return share; },
  };
}

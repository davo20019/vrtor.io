// The station: NASA's own model, 108 m across, cut into 9 m squares (assets-src/iss). Each square is drawn in full
// when you are beside it, and simpler the farther off it is. Lit by the Sun (with one shadow map of the whole station),
// by the Earth below, and by the lamps on your helmet.
import { BoundingInfo, Constants, Effect, Matrix, Mesh, RenderTargetTexture, ShaderMaterial, Texture, TransformNode, Vector3, VertexBuffer, Buffer, Quaternion } from '@babylonjs/core';
import { MeshoptDecoder } from 'meshoptimizer';
import { createParts } from './parts.js';
import { TONE } from './tone.js';

const BASE = `${import.meta.env.BASE_URL}station/`;
const SHADOW = 4096;
/** A shadow's map is in front of the camera's way: only the shadow pass sees these meshes. */
const SHADOW_LAYER = 0x10000000;

export async function fetchPacked(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const b = new Uint8Array(await res.arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

Effect.ShadersStore.stationVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 world;
uniform mat4 viewProjection;
uniform mat4 toStation;
uniform float size;
uniform mat4 shadowMatrix;
uniform vec3 sun;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vShadow;
void main() {
  // In the station's axes: some parts turn.
  vec4 w = world * vec4(position * size, 1.0);
  vec3 p = (toStation * w).xyz, n = mat3(toStation) * (mat3(world) * normal);
  vP = p;
  vN = n;
  vUv = uv * UVS;
  // On a part that turns, how much of the Earth a face sees is by which way it faces now.
  vLight = vec2(color.a > 0.5 ? color.r : color.g * 0.88 * pow(max(0.0, (0.94 - n.y) / 1.94), 1.6), color.g);
  vec4 s = shadowMatrix * vec4(p + sun * 0.11 + n * 0.02, 1.0);
  vShadow = s.xyz * 0.5 + 0.5;
  gl_Position = viewProjection * w;
}`;
export const LIGHT = `
uniform highp sampler2DShadow shadowMap;
uniform vec3 sun;
uniform vec3 sunColor;
uniform vec3 earthColor;
uniform vec3 eye;
uniform vec3 lampDir;
uniform float lamp;
uniform float exposure;
uniform float ready;
float sunlit(vec3 s) {
  if (ready < 0.5 || s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0) return 1.0;
  float k = ${(1 / SHADOW).toFixed(8)};
  return 0.25 * (texture(shadowMap, s + vec3(-0.4 * k, -0.9 * k, 0.0)) + texture(shadowMap, s + vec3(0.9 * k, -0.4 * k, 0.0)) + texture(shadowMap, s + vec3(0.4 * k, 0.9 * k, 0.0)) + texture(shadowMap, s + vec3(-0.9 * k, 0.4 * k, 0.0)));
}
vec3 lit(vec3 P, vec3 N, vec3 albedo, float rough, float metal, float below, float around, float shade) {
  vec3 V = normalize(eye - P);
  float nv = max(dot(N, V), 0.02);
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 diff = albedo * (1.0 - metal);
  float a2 = rough * rough; a2 *= a2;
  float nl = max(dot(N, sun), 0.0);
  vec3 H = normalize(sun + V);
  float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  vec3 spec = F * (a2 / (d * d)) * 0.25 / (max(nl, nv) * mix(nl + 0.1, 1.0, rough) + 0.05);
  vec3 c = (diff + min(spec, vec3(14.0))) * sunColor * nl * shade;
  // The Earth: a great lamp underneath, and what shiny things mirror.
  c += diff * earthColor * below;
  vec3 R = reflect(-V, N);
  float down = smoothstep(-0.347 + 0.02 + rough * 0.6, -0.347 - 0.02 - rough * 0.6, R.y);
  vec3 Fr = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  c += Fr * earthColor * down * mix(1.0, below + 0.25, 0.5) * around;
  // Sunlight off the rest of the station, and the lamps on the helmet.
  c += diff * (sunColor * 0.03 + earthColor * 0.06) * around;
  vec3 L = eye + vec3(0.0, 0.12, 0.0) - P;
  float ld = length(L);
  L /= ld;
  float beam = smoothstep(0.80, 0.965, dot(-L, lampDir)) * 1.0 + 0.05;
  vec3 Hl = normalize(L + V);
  float sl = pow(max(dot(N, Hl), 0.0), mix(120.0, 8.0, rough)) * (1.0 - rough);
  c += lamp * beam / (1.0 + 0.35 * ld * ld) * (diff * max(dot(N, L), 0.0) + F0 * sl * 2.0) * vec3(0.95, 0.98, 1.0);
  return c;
}
`;
Effect.ShadersStore.stationFragmentShader = `
precision highp float;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vShadow;
uniform sampler2D map;
#ifdef BUMP
uniform sampler2D bump;
#endif
#ifdef SURF
uniform sampler2D surfMap;
#endif
uniform vec4 tint;
uniform vec2 surface;
${TONE}
${LIGHT}
void main() {
#ifdef MAP
  vec4 t = texture2D(map, vUv);
#ifdef CUT
  if (t.a < 0.42) discard;
#endif
  vec3 albedo = min(pow(t.rgb, vec3(2.2)) * tint.rgb, vec3(0.8));
#else
  vec3 albedo = tint.rgb;
#endif
  vec3 V = eye - vP;
  vec3 N = normalize(vN);
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec3 face = normalize(cross(dx, dy));
  if (dot(face, V) < 0.0) face = -face;
  // A thin sheet seen from behind.
  if (dot(N, face) < -0.2) N = -N;
#ifdef BUMP
  vec3 b = texture2D(bump, vUv).xyz * 2.0 - 1.0;
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 px = cross(dy, N), py = cross(N, dx);
  vec3 T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
  float inv = max(dot(T, T), dot(B, B));
  if (inv > 1e-14) N = normalize(N * max(b.z, 0.3) * sign(1.0) + (T * b.x - B * b.y) * inversesqrt(inv) * sign(dot(cross(dx, dy), N)) * 0.5);
#endif
  float rough = surface.x, metal = surface.y;
#ifdef SURF
  vec3 s = texture2D(surfMap, vUv).rgb;
  rough = s.g;
  metal = s.b;
#endif
  rough = clamp(rough, 0.16, 1.0);
  vec3 c = lit(vP, N, albedo, rough, metal * 0.85, vLight.x, vLight.y, sunlit(vShadow));
  gl_FragColor = vec4(show(c, exposure), 1.0);
}`;
Effect.ShadersStore.stationDepthVertexShader = `
precision highp float;
attribute vec3 position;
uniform float size;
uniform mat4 world;
uniform mat4 toStation;
uniform mat4 shadowMatrix;
void main() { gl_Position = shadowMatrix * (toStation * (world * vec4(position * size, 1.0))); }`;
Effect.ShadersStore.stationDepthFragmentShader = `
precision highp float;
void main() { gl_FragColor = vec4(1.0); }`;

const ATTRIBUTES = ['position', 'normal', 'uv', 'color'];
export const LIGHT_UNIFORMS = ['sun', 'sunColor', 'earthColor', 'eye', 'lampDir', 'lamp', 'exposure', 'ready', 'shadowMatrix'];

export function createStation(scene) {
  const engine = scene.getEngine();
  const root = new TransformNode('station', scene);
  root.rotationQuaternion = Quaternion.Identity();
  const aniso = Math.min(8, engine.getCaps().maxAnisotropy || 4);
  const mats = new Set();
  let index, surfaces, parts = null, SIZE = 52;
  const toStation = Matrix.Identity();

  // ---- the shadow map
  const shadow = new RenderTargetTexture('station-shadow', SHADOW, scene, { generateMipMaps: false, doNotChangeAspectRatio: true, generateDepthBuffer: true, noColorAttachment: true });
  shadow.createDepthStencilTexture(Constants.LESS, true, false, 1, Constants.TEXTUREFORMAT_DEPTH24);
  shadow.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  shadow.renderList = [];
  shadow.ignoreCameraViewport = true;
  const depthMat = new ShaderMaterial('station-depth', scene, { vertex: 'stationDepth', fragment: 'stationDepth' }, { attributes: ['position'], uniforms: ['world', 'toStation', 'size', 'shadowMatrix'] });
  depthMat.backFaceCulling = false;
  let shadowMatrix = Matrix.Identity(), shadowSun = new Vector3(0, 0, 0), drawn = false, queued = 0;
  // Drawn again until its shader is ready and it has truly been drawn.
  shadow.onAfterRenderObservable.add(() => {
    if (!queued) return;
    if (shadow.renderList.every((m) => depthMat.isReady(m))) {
      queued--;
      drawn = true;
      if (!queued) for (const c of cells) c.proxy?.setEnabled(false);
    }
  });
  scene.onBeforeRenderObservable.add(() => { if (queued) shadow.resetRefreshCounter(); });

  // Babylon looks at every mesh there is, for each frame: most of the station's are put by, and not worth asking.
  const ours = new Set(), candidates = { data: [], length: 0 };
  let counted = -1, changed = true;
  scene.getActiveMeshCandidates = () => {
    if (changed || scene.meshes.length !== counted) {
      counted = scene.meshes.length;
      changed = false;
      candidates.data = scene.meshes.filter((m) => !ours.has(m) || m.showing);
      candidates.length = candidates.data.length;
    }
    return candidates;
  };
  const show = (m, on) => {
    if (!m || m.showing === on) return;
    m.showing = on;
    m.setEnabled(on);
    changed = true;
  };

  const texture = (name) => {
    const t = new Texture(`${BASE}${name}.ktx2`, scene, { invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = aniso;
    return t;
  };
  function shared(m) {
    m.setFloat('size', SIZE);
    m.onBindObservable.add(() => m.getEffect()?.setDepthStencilTexture('shadowMap', shadow.renderTarget));
    mats.add(m);
    return m;
  }
  function material(name, defines, samplers) {
    const m = new ShaderMaterial(name, scene, { vertex: 'station', fragment: 'station' }, {
      attributes: ATTRIBUTES, uniforms: ['world', 'viewProjection', 'toStation', 'size', 'tint', 'surface', ...LIGHT_UNIFORMS], samplers: [...samplers, 'shadowMap'], defines,
    });
    m.backFaceCulling = true;
    m.sideOrientation = Constants.MATERIAL_ClockWiseSideOrientation;
    return shared(m);
  }
  const bySet = new Map();
  let waiting = [];
  function setMaterial(i) {
    let m = bySet.get(i);
    if (m) return m;
    const s = surfaces[i], defines = ['#define UVS 3.99993896'], samplers = [];
    if (s.c) { defines.push('#define MAP'); samplers.push('map'); if (s.cut) defines.push('#define CUT'); }
    if (s.n) { defines.push('#define BUMP'); samplers.push('bump'); }
    if (s.s) { defines.push('#define SURF'); samplers.push('surfMap'); }
    m = material(`set-${i}`, defines, samplers);
    const tex = [];
    if (s.c) tex.push(['map', texture(`c${i}`)]);
    if (s.n) tex.push(['bump', texture(`n${i}`)]);
    if (s.s) tex.push(['surfMap', texture(`s${i}`)]);
    for (const [n, t] of tex) m.setTexture(n, t);
    m.textures = tex.map(([, t]) => t);
    m.setVector4('tint', s.c ? { x: 1.12, y: 1.12, z: 1.12, w: 1 } : { x: 0.7, y: 0.7, z: 0.68, w: 1 });
    m.setVector2('surface', { x: s.surf[0], y: s.surf[1] });
    bySet.set(i, m);
    return m;
  }
  let sheetMat = null;

  function geometry(name, bytes, g, cell) {
    const box = cell.box;
    const v = new Uint8Array(g.v * 20), idx = new Uint8Array(g.i * 4);
    MeshoptDecoder.decodeVertexBuffer(v, g.v, 20, bytes.subarray(g.vb[0], g.vb[0] + g.vb[1]));
    MeshoptDecoder.decodeIndexBuffer(idx, g.i, 4, bytes.subarray(g.ib[0], g.ib[0] + g.ib[1]));
    const m = new Mesh(name, scene);
    const buffer = new Buffer(engine, v, false, 20, false, false, true);
    const add = (kind, offset, size, type) => m.setVerticesBuffer(new VertexBuffer(engine, buffer, kind, { stride: 20, offset, size, type, normalized: true, useBytes: true }), false, g.v);
    m.setIndices(g.v < 65536 ? new Uint16Array(new Uint32Array(idx.buffer)) : new Uint32Array(idx.buffer), g.v);
    add('position', 0, 3, VertexBuffer.SHORT);
    add('normal', 8, 3, VertexBuffer.BYTE);
    add('uv', 12, 2, VertexBuffer.UNSIGNED_SHORT);
    add('color', 16, 4, VertexBuffer.UNSIGNED_BYTE);
    m.setBoundingInfo(new BoundingInfo(new Vector3(box[0], box[1], box[2]), new Vector3(box[3], box[4], box[5])));
    m.useVertexColors = false;
    m.hasVertexAlpha = false;
    m.isPickable = false;
    m.parent = parts.list[cell.part].node;
    m.renderingGroupId = 1;
    m.showing = false;
    m.setEnabled(false);
    ours.add(m);
    return m;
  }

  const cells = [];
  let loading = 0;
  async function loadNear(cell) {
    cell.state = 'loading';
    loading++;
    try {
      const bytes = await fetchPacked(`${BASE}${cell.file}.bin`);
      cell.near = cell.def.near.map((g, i) => {
        const m = geometry(`${cell.file}-${i}`, bytes, g, cell);
        m.material = setMaterial(g.set);
        return m;
      });
      cell.state = 'ready';
    } catch (err) {
      console.warn('[iss] no detail', cell.file, err);
      cell.state = 'failed';
      setTimeout(() => { cell.state = null; }, 8000);
    }
    loading--;
  }
  const gap = (b, p) => Math.hypot(Math.max(b[0] - p.x, 0, p.x - b[3]), Math.max(b[1] - p.y, 0, p.y - b[4]), Math.max(b[2] - p.z, 0, p.z - b[5]));
  const isReady = (m) => m.textures.every((t) => t.isReady());

  return {
    root, mats, shadow, cells, get parts() { return parts; },
    get drawing() { return { near: cells.filter((c) => c.level === 0).length, mid: cells.filter((c) => c.level === 1).length, far: cells.filter((c) => c.level === 2).length, loading }; },
    LIGHT, shared,
    async load(progress = () => {}) {
      await MeshoptDecoder.ready;
      const get = (f) => fetch(`${BASE}${f}`).then((r) => r.json());
      [index, surfaces] = await Promise.all([get('station.json'), get('surfaces.json')]);
      SIZE = index.scale;
      parts = createParts(index.parts, root, scene);
      depthMat.setFloat('size', SIZE);
      for (const m of mats) m.setFloat('size', SIZE);
      sheetMat = material('sheet', ['#define UVS 1.0', '#define MAP', '#define CUT'], ['map']);
      const sheet = texture('sheet');
      sheetMat.setTexture('map', sheet);
      sheetMat.setVector4('tint', { x: 1.12, y: 1.12, z: 1.12, w: 1 });
      sheetMat.setVector2('surface', { x: 0.55, y: 0.2 });
      progress('Station in sight');
      const [far, mid] = await Promise.all([fetchPacked(`${BASE}far.bin`), fetchPacked(`${BASE}mid.bin`)]);
      index.cells.forEach((def, i) => {
        const cell = { def, i, part: def.part, box: def.box, file: def.nearFile, near: null, state: null, level: -1 };
        for (const [level, bytes, g] of [['farMesh', far, def.far], ['midMesh', mid, def.mid]]) {
          if (!g) continue;
          const m = geometry(`${level}-${i}`, bytes, g, cell);
          m.material = sheetMat;
          cell[level] = m;
        }
        // The same shape again for the shadow pass alone.
        const s = cell.midMesh ?? cell.farMesh;
        if (s) {
          const proxy = s.clone(`shadow-${i}`, s.parent);
          ours.add(proxy);
          proxy.material = depthMat;
          proxy.layerMask = SHADOW_LAYER;
          proxy.setEnabled(false);
          proxy.alwaysSelectAsActiveMesh = true;
          shadow.renderList.push(proxy);
          cell.proxy = proxy;
        }
        cells.push(cell);
      });
    },
    /** Moves the shadow map's lamp to `sun` (station axes), once it has moved enough to see. Drawn over the following frame. */
    aim(sun, always = false) {
      if (!cells.length || (!always && Vector3.DistanceSquared(sun, shadowSun) < 0.004 * 0.004)) return;
      shadowSun.copyFrom(sun);
      // As wide as the station is from there.
      const back = sun.scale(-1), side = Math.abs(sun.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
      const view = Matrix.LookAtLH(sun.scale(90), Vector3.Zero(), side);
      const lo = new Vector3(1e9, 1e9, 1e9), hi = new Vector3(-1e9, -1e9, -1e9), p = new Vector3(), corner = new Vector3();
      for (const c of cells) for (let k = 0; k < 8; k++) {
        corner.set(c.box[k & 1 ? 3 : 0], c.box[k & 2 ? 4 : 1], c.box[k & 4 ? 5 : 2]);
        Vector3.TransformCoordinatesToRef(parts.now(c.part, corner, p), view, p);
        lo.minimizeInPlace(p);
        hi.maximizeInPlace(p);
      }
      const proj = Matrix.OrthoOffCenterLH(lo.x - 0.5, hi.x + 0.5, lo.y - 0.5, hi.y + 0.5, lo.z - 1, hi.z + 1, engine.isNDCHalfZRange);
      shadowMatrix = view.multiply(proj);
      depthMat.setMatrix('shadowMatrix', shadowMatrix);
      for (const m of mats) m.setMatrix('shadowMatrix', shadowMatrix);
      if (!scene.customRenderTargets.includes(shadow)) scene.customRenderTargets.push(shadow);
      shadow.resetRefreshCounter();
      queued = Math.max(queued, 2);
      for (const c of cells) if (c.proxy) { c.proxy.setEnabled(true); c.proxy.computeWorldMatrix(true); }
    },
    /** Picks how finely each part is drawn from `p`, your eye in the station's axes. */
    detail(p, { near = 9, mid = 32 } = {}) {
      let best = null, bestAt = 1e9;
      const at = new Vector3();
      for (const c of cells) {
        const d = gap(c.box, parts.rest(c.part, p, at));
        const stay = 1.15;
        let want = d < near * (c.level === 0 ? stay : 1) ? 0 : d < mid * (c.level >= 0 && c.level <= 1 ? stay : 1) ? 1 : 2;
        if (d < near * 1.8 && c.state === null && d < bestAt) { best = c; bestAt = d; }
        if (want === 0 && !(c.state === 'ready' && c.near.every((m) => isReady(m.material)))) want = 1;
        if (want === 1 && !c.midMesh) want = 2;
        if (want === c.level) continue;
        c.level = want;
        c.near?.forEach((m) => show(m, want === 0));
        show(c.midMesh, want === 1);
        show(c.farMesh, want === 2);
      }
      if (best && loading < 3) loadNear(best);
    },
    update(set) {
      root.getWorldMatrix().invertToRef(toStation);
      depthMat.setMatrix('toStation', toStation);
      for (const m of mats) {
        m.setVector3('sun', set.sun);
        m.setVector3('sunColor', set.sunColor);
        m.setVector3('earthColor', set.earthColor);
        m.setVector3('eye', set.eye);
        m.setVector3('lampDir', set.lampDir);
        m.setFloat('lamp', set.lamp);
        m.setFloat('exposure', set.exposure);
        m.setFloat('ready', drawn ? 1 : 0);
        m.setMatrix('toStation', toStation);
        m.setMatrix('shadowMatrix', shadowMatrix);
        // Once it can be drawn, it isn't asked again at every one.
        if (!m.isFrozen && m.isReady()) m.freeze();
      }
    },
  };
}

/** How far the nearest solid thing is (assets-src/iss/prep.py), to keep out of it. `parts()`: what turns (parts.js). */
export async function loadSolid(parts) {
  const [meta, data] = await Promise.all([fetch(`${BASE}grid.json`).then((r) => r.json()), fetchPacked(`${BASE}sdf.bin`)]);
  const h = meta.step, FAR = 2.55;
  const grids = meta.solids.map(({ part, lo, size, at }) => ({
    part, lo, size, at, mid: lo.map((x, k) => x + (size[k] * h) / 2), r2: (Math.hypot(...size) * h * 0.5) ** 2,
  }));
  const l = (p, q, t) => p + (q - p) * t, mid = new Vector3();
  function inGrid(g, x, y, z) {
    const a = (x - g.lo[0]) / h - 0.5, b = (y - g.lo[1]) / h - 0.5, c = (z - g.lo[2]) / h - 0.5;
    const i = Math.floor(a), j = Math.floor(b), k = Math.floor(c), [nx, ny, nz] = g.size;
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return FAR;
    const u = a - i, v = b - j, w = c - k, o = g.at + (k * ny + j) * nx + i, up = nx * ny;
    return l(l(l(data[o], data[o + 1], u), l(data[o + nx], data[o + nx + 1], u), v), l(l(data[o + up], data[o + up + 1], u), l(data[o + up + nx], data[o + up + nx + 1], u), v), w) / 100;
  }
  const p = new Vector3(), q = new Vector3();
  let part = 0;
  /** Metres from (x, y, z), station axes, to the nearest solid: 2.55 or more reads 2.55. */
  function distance(x, y, z) {
    let best = FAR;
    part = 0;
    for (const g of grids) {
      let d;
      if (!g.part) d = inGrid(g, x, y, z);
      else {
        mid.set(g.mid[0], g.mid[1], g.mid[2]);
        parts().now(g.part, mid, q);
        if ((q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2 > g.r2) continue;
        parts().rest(g.part, p.set(x, y, z), q);
        d = inGrid(g, q.x, q.y, q.z);
      }
      if (d < best) { best = d; part = g.part; }
    }
    return best;
  }
  return {
    distance,
    /** Which part the last `distance` found nearest. */
    get part() { return part; },
    /** Which way is out, at (x, y, z). */
    out(x, y, z) {
      const e = 0.2;
      const g = new Vector3(distance(x + e, y, z) - distance(x - e, y, z), distance(x, y + e, z) - distance(x, y - e, z), distance(x, y, z + e) - distance(x, y, z - e));
      return g.lengthSquared() > 1e-8 ? g.normalize() : g;
    },
    /** How clear the way is from `p` along `d`, out to `far` metres: 1 clear, 0 blocked, soft at an edge. */
    clear(p, d, far = 110) {
      let s = 0.35, least = 1;
      for (let i = 0; i < 160 && s < far; i++) {
        const near = distance(p.x + d.x * s, p.y + d.y * s, p.z + d.z * s);
        if (near < 0.04) return 0;
        least = Math.min(least, (near / s) * 22);
        s += Math.max(0.08, near * 0.95);
      }
      return Math.min(1, least);
    },
  };
}

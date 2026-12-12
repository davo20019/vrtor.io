// Fair-weather cumulus over the valley: flat bases about 3,100 m above the sea, where the thermals rising off the sunny
// slopes run out (lift.js), tops a few hundred metres higher; the peaks stand up through some of them.
//
// Each cloud is a heap of soft puffs turned to the eye, drawn far to near in one go, lit by the sun from its side and
// grey underneath. Their shadows on the ground are one small texture the terrain reads (terrain.js).
import { Constants, DynamicTexture, Effect, Mesh, MeshBuilder, RawTexture, ShaderMaterial, StandardMaterial, Color3, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, SUN, bindAir } from './air.js';

/** Cloud bases, metres above the scene's reference (set by createClouds). */
let BASE = 2230;
/** The square the shadow texture covers, centred on the landing (m). */
export const SHADE_EXTENT = 24000;

Effect.ShadersStore.jumpCloudVertexShader = `
precision highp float;
attribute vec3 position;   // the puff's middle
attribute vec4 uv2;        // corner x, y (-1..1), size, turn
attribute vec4 color;      // its place in the cloud: toward the sun, height 0..1, opacity, its base (m)
uniform mat4 viewProjection;
uniform vec3 eyeAt;
varying vec2 vUv;
varying vec2 vCorner;
varying vec4 vPuff;
varying vec3 vPos;
varying float vBase;
varying float vFragmentDepth;
void main() {
  vec3 to = position - eyeAt;
  float d = length(to);
  vec3 f = to / max(d, 0.01);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0001), f));
  vec3 u = cross(f, r);
  float c = cos(uv2.w), s = sin(uv2.w);
  vec2 q = vec2(c * uv2.x - s * uv2.y, s * uv2.x + c * uv2.y);
  vec3 p = position + (r * q.x + u * q.y) * uv2.z;
  vCorner = q;
  vUv = uv2.xy * 0.5 + 0.5;
  vPuff = color;
  // Near you a puff thins out: you go through mist, not a card.
  vPuff.z *= smoothstep(0.15, 1.1, d / uv2.z);
  vPos = p;
  vBase = color.w;
  gl_Position = viewProjection * vec4(p, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;
Effect.ShadersStore.jumpCloudFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
uniform sampler2D puff;
varying vec2 vUv;
varying vec2 vCorner;
varying vec4 vPuff;
varying vec3 vPos;
varying float vBase;
varying float vFragmentDepth;
void main() {
  vec2 t = texture2D(puff, vUv).rg;
  float a = t.r * vPuff.z;
  if (a < 0.004) discard;
  // Sunlit on top and toward the sun, blue-grey below; the billows shade themselves.
  float lit = clamp(0.46 + 0.26 * vPuff.x + 0.5 * (vPuff.y - 0.35) + 0.26 * vCorner.y + 0.24 * (t.g - 0.5), 0.0, 1.0);
  vec3 c = mix(vec3(0.63, 0.69, 0.765), vec3(1.0, 0.993, 0.975), smoothstep(0.05, 0.8, lit));
  // The base is level, where the rising air's water starts to show.
  a *= smoothstep(vBase - 12.0, vBase + 55.0, vPos.y);
  c = throughAir(c, vPos);
  gl_FragColor = vec4(c, a);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;

/** A soft lumpy puff: opacity in red, its own light and shade in green. */
function puffTexture(scene) {
  const n = 128;
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  const fbm = (x, y) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * noise(x, y); x = x * 2.03 + 7; y = y * 2.03 + 3; a *= 0.5; } return s; };
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v);
      const f = fbm(x / 38, y / 38), f2 = fbm(x / 38 + 0.1, y / 38 + 0.35);
      const edge = 1 - r - (0.56 - f) * 1.25;
      const a = Math.max(0, Math.min(1, edge / 0.55)) * Math.max(0, Math.min(1, (1 - r) / 0.14));
      data.set([a * a * (3 - 2 * a) * 255, Math.max(0, Math.min(1, 0.5 + (f2 - f) * 2.2)) * 255, 0, 255], (y * n + x) * 4);
    }
  }
  const tex = RawTexture.CreateRGBATexture(data, n, n, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

export function createClouds(scene, terrain, base = BASE) {
  BASE = base;
  const MAX = 420;
  const mesh = new Mesh('terrain-clouds', scene);
  const centre = new Float32Array(MAX * 12), corner = new Float32Array(MAX * 16), tint = new Float32Array(MAX * 16);
  const index = new Uint16Array(MAX * 6);
  for (let i = 0; i < MAX; i++) index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
  const data = new VertexData();
  data.positions = centre;
  data.indices = index;
  data.applyToMesh(mesh, true);
  mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), corner, VertexBuffer.UV2Kind, true, false, 4));
  mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), tint, VertexBuffer.ColorKind, true, false, 4));
  const mat = new ShaderMaterial('clouds', scene, { vertex: 'jumpCloud', fragment: 'jumpCloud' }, {
    attributes: ['position', 'uv2', 'color'], uniforms: ['viewProjection', 'eyeAt', ...AIR_UNIFORMS], samplers: ['puff'], needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_COMBINE;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setTexture('puff', puffTexture(scene));
  // Puffs face the middle of the head, not each eye: the same turn for both, so they fuse.
  bindAir(mat, scene, (effect) => effect.setVector3('eyeAt', facing));
  const facing = new Vector3();
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.renderingGroupId = 1;
  mesh.hasVertexAlpha = false;
  mesh.doNotSyncBoundingInfo = true;
  mesh.freezeWorldMatrix();

  const shade = new DynamicTexture('cloud-shade', { width: 512, height: 512 }, scene, true);
  shade.wrapU = shade.wrapV = Texture.CLAMP_ADDRESSMODE;
  // Uploaded once now: a texture never drawn would hold the scene's readiness forever.
  shade.update(false);
  let puffs = [];
  /** White all round you as you go through the edge of the wisp. */
  const mist = MeshBuilder.CreateSphere('cloud-mist', { diameter: 0.7, segments: 8, sideOrientation: Mesh.BACKSIDE }, scene);
  const mistMat = new StandardMaterial('cloud-mist', scene);
  mistMat.disableLighting = true;
  mistMat.emissiveColor = new Color3(0.9, 0.93, 0.96);
  mistMat.alpha = 0;
  mistMat.disableDepthWrite = true;
  mist.material = mistMat;
  mist.isPickable = false;
  mist.alwaysSelectAsActiveMesh = true;
  mist.renderingGroupId = 1;
  mist.alphaIndex = 1000;
  mist.setEnabled(false);

  function heap(x, z, width, tall, count, opacity = 1, base = BASE) {
    const turn = Math.random() * Math.PI, long = 0.8 + Math.random() * 0.7;
    // A few towers, each a stack of puffs that get smaller as they go up, on a broad low bed.
    const towers = Array.from({ length: 2 + Math.floor(Math.random() * 2) }, () => ({ x: (Math.random() - 0.5) * width * 0.5, z: (Math.random() - 0.5) * width * 0.4, t: 0.55 + Math.random() * 0.45 }));
    const bed = Math.ceil(count * 0.45);
    for (let i = 0; i < count; i++) {
      let px, pz, h, size;
      if (i < bed) {
        const a = (i / bed) * Math.PI * 2 + Math.random(), r = (0.35 + 0.65 * Math.random()) * width * 0.42;
        px = Math.cos(a) * r; pz = Math.sin(a) * r * 0.75;
        size = width * (0.2 + 0.1 * Math.random()) * (1 - 0.35 * (r / (width * 0.42)));
        h = 0;
      } else {
        const t = towers[i % towers.length], k = Math.floor((i - bed) / towers.length) / Math.max(1, (count - bed) / towers.length - 1);
        px = t.x + (Math.random() - 0.5) * width * 0.16; pz = t.z + (Math.random() - 0.5) * width * 0.16;
        size = width * (0.25 - 0.11 * k) * (0.85 + 0.3 * Math.random());
        h = k * tall * t.t;
      }
      px *= long; pz /= long;
      const ox = px * Math.cos(turn) - pz * Math.sin(turn), oz = px * Math.sin(turn) + pz * Math.cos(turn);
      puffs.push({
        p: new Vector3(x + ox, base + size * 0.42 + h, z + oz), size, turn: (Math.random() - 0.5) * 1.2,
        sun: Math.max(-1, Math.min(1, (ox * SUN.x + oz * SUN.z) / (width * 0.4))), high: Math.min(1, (h + size * 0.3) / Math.max(1, tall)),
        opacity, base, far: 0,
      });
    }
  }

  /** New weather round `spot` (a Vector3), with a cloud capping each thermal ({ x, z, width }). */
  function scatter(spot, thermals = []) {
    puffs = [];
    const taken = [];
    const free = (x, z, w) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > (t.w + w) * 0.6) && terrain.groundAt(x, z) < BASE - 250;
    const ring = (count, r0, r1, w0, w1, n) => {
      for (let i = 0, tries = 0; i < count && tries < 60; tries++) {
        const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0), w = w0 + Math.random() * (w1 - w0);
        const x = spot.x + Math.sin(a) * r, z = spot.z + Math.cos(a) * r;
        if (!free(x, z, w)) continue;
        taken.push({ x, z, w });
        heap(x, z, w, w * (0.32 + Math.random() * 0.3), n);
        i++;
      }
    };
    // Over the thermals, leaning downwind as they do (lift.js): a cloud on top of most.
    for (const th of thermals) {
      if (Math.random() < 0.3) continue;
      const lean = (BASE - th.ground) * 0.18, x = th.x + 0.94 * lean * 0.33, z = th.z + 0.34 * lean * 0.33;
      if (!free(x, z, 300)) continue;
      const w = 320 + Math.random() * 380;
      taken.push({ x, z, w });
      heap(x, z, w, w * (0.35 + Math.random() * 0.3), 18);
    }
    ring(6, 2500, 7000, 450, 950, 20);
    ring(10, 7000, 16000, 900, 2000, 18);
    puffs.length = Math.min(puffs.length, MAX);

    const ctx = shade.getContext();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of puffs) {
      // Where its shadow falls, on the valley floor or the slopes.
      let y = 0;
      for (let i = 0; i < 3; i++) y = terrain.groundAt(f.p.x - (SUN.x / SUN.y) * (f.p.y - y), f.p.z - (SUN.z / SUN.y) * (f.p.y - y));
      const x = f.p.x - (SUN.x / SUN.y) * (f.p.y - y), z = f.p.z - (SUN.z / SUN.y) * (f.p.y - y);
      const u = (x / SHADE_EXTENT + 0.5) * 512, v = (0.5 - z / SHADE_EXTENT) * 512, r = Math.max(1.5, (f.size / SHADE_EXTENT) * 512);
      const g = ctx.createRadialGradient(u, v, 0, u, v, r);
      g.addColorStop(0, `rgba(255,255,255,${0.42 * f.opacity})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(u - r, v - r, 2 * r, 2 * r);
    }
    shade.update(false);
    sorted = -1;
  }

  let sorted = -1;
  let mistAt = 0;
  return {
    shade, scatter,
    get puffs() { return puffs; },
    /** Turns the puffs to the eye; puts them in order, far to near, a few times a second. */
    update(eye, time, dt, carrier) {
      facing.copyFrom(eye);
      let thick = 0;
      for (const f of puffs) {
        f.far = Vector3.DistanceSquared(f.p, eye);
        const k = Math.sqrt(f.far) / f.size;
        if (k < 0.9) thick += (0.9 - k) * 0.9 * f.opacity;
      }
      mistAt += (Math.min(0.5, thick) - mistAt) * Math.min(1, dt * 5);
      mist.setEnabled(mistAt > 0.01);
      mistMat.alpha = mistAt;
      if (mist.parent !== carrier) mist.parent = carrier;
      if (sorted >= 0 && time - sorted < 0.2) return;
      sorted = time;
      puffs.sort((a, b) => b.far - a.far);
      puffs.forEach((f, i) => {
        for (let c = 0; c < 4; c++) {
          const v = i * 4 + c;
          centre[v * 3] = f.p.x; centre[v * 3 + 1] = f.p.y; centre[v * 3 + 2] = f.p.z;
          corner[v * 4] = c === 0 || c === 3 ? -1 : 1; corner[v * 4 + 1] = c < 2 ? -1 : 1; corner[v * 4 + 2] = f.size; corner[v * 4 + 3] = f.turn;
          tint[v * 4] = f.sun; tint[v * 4 + 1] = f.high; tint[v * 4 + 2] = 0.92 * f.opacity; tint[v * 4 + 3] = f.base;
        }
      });
      for (let i = puffs.length * 4; i < MAX * 4; i++) corner[i * 4 + 2] = 0;
      mesh.updateVerticesData(VertexBuffer.PositionKind, centre, false, false);
      mesh.getVertexBuffer(VertexBuffer.UV2Kind).update(corner);
      mesh.getVertexBuffer(VertexBuffer.ColorKind).update(tint);
    },
  };
}

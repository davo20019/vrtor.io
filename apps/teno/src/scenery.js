// Smoke and reeds.
//
// Popocatépetl was smoking in 1519: Cortés (Second Letter) saw a great volume of smoke rise from it by day and by
// night, "as straight as a staff"; Díaz de Ordaz climbed towards its crater on that march. The plume here rises about
// 1.5 km and then leans east with the winter westerlies aloft (the lean is inferred). Over the city, thin smoke from the
// fires kept burning before the temples (Sahagún, Book 2) and from morning hearths (inferred).
// Tule reeds (Schoenoplectus) grew in the lake's shallows; they stand here in patches off the causeway, in their
// November colour, green going to straw at the tips.
import { Effect, Matrix, Mesh, Quaternion, Vector3, VertexData } from '@babylonjs/core';
import { shaderMaterial } from './shade.js';
import { ISLAND, PLACES, ROUTE_S, along, grid, inside, seeded, ungrid } from './geo.js';
import { WIDTH } from './causeway.js';

Effect.ShadersStore.tenoPlumeVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 viewProjection;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vPos = position; vNormal = normal; vUv = uv;
  gl_Position = viewProjection * vec4(position, 1.0);
  #include<tenoDepth>
}`;
Effect.ShadersStore.tenoPlumeFragmentShader = `
precision highp float;
#include<tenoLight>
uniform float density;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // uv.x round the tube, uv.y up it (0 at the source, 1 at the top).
  vec3 v = normalize(eye - vPos), n = normalize(vNormal);
  float edge = pow(abs(dot(v, n)), 1.4);
  float t = vUv.y;
  vec2 q = vec2(vUv.x * 6.0, t * 7.0 - time * 0.02);
  float nz = vnoise(q) * 0.65 + vnoise(q * 2.3 + 4.0) * 0.35;
  // The thin city smoke breaks into puffs (a smooth thin tube reads as a streak drawn across the sky).
  float billow = density < 0.3 ? smoothstep(0.35, 0.85, nz) : 0.55 + 0.45 * nz;
  float a = edge * billow * density * smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.55, 1.0, t));
  // Lit on the sun's side, the shadow side taking the sky.
  float lit_ = 0.55 + 0.45 * max(dot(n, sunDir), 0.0);
  vec3 c = mix(skyLight * 0.75, sunColor * 0.42, lit_) * vec3(0.92, 0.9, 0.88);
  gl_FragColor = vec4(finish(aerial(c, vPos)), clamp(a, 0.0, 1.0));
}`;

/** A bending tube from p0 up through `pts` (x, y, z, radius), its normals out from the axis. */
function tube(pts, seg = 14) {
  const pos = [], nor = [], uv = [], ind = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y, z, r] = pts[i];
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      pos.push(x + cx * r, y, z + cz * r); nor.push(cx, 0, cz); uv.push(k / seg, i / (pts.length - 1));
      if (i && k < seg) { const b = (i - 1) * (seg + 1) + k, c = b + seg + 1; ind.push(b, c, c + 1, b, c + 1, b + 1); }
    }
  }
  return { pos, nor, uv, ind };
}

function plumeMesh(scene, name, tubes, density) {
  const all = { pos: [], nor: [], uv: [], ind: [] };
  for (const t of tubes) { const o = all.pos.length / 3; all.pos.push(...t.pos); all.nor.push(...t.nor); all.uv.push(...t.uv); all.ind.push(...t.ind.map((i) => i + o)); }
  const m = new Mesh(name, scene), vd = new VertexData();
  Object.assign(vd, { positions: all.pos, normals: all.nor, uvs: all.uv, indices: all.ind }); vd.applyToMesh(m);
  const mat = shaderMaterial(scene, name, { vertex: 'tenoPlume', fragment: 'tenoPlume' }, { attributes: ['position', 'normal', 'uv'], uniforms: ['density'], needAlphaBlending: true });
  mat.onBindObservable.add(() => mat.getEffect()?.setFloat('density', density));
  mat.setFloat('density', density);
  mat.backFaceCulling = false; mat.disableDepthWrite = true;
  m.material = mat; m.isPickable = false; m.renderingGroupId = 1; m.alphaIndex = 10; m.freezeWorldMatrix();
  m.alwaysSelectAsActiveMesh = true;
  return m;
}

function plumes(scene) {
  // Popocatépetl: the crater's rim about 5,400 m, the lake 2,236 m.
  const [px, pz] = PLACES.popocatepetl, top = 5426 - 2236 - 60;
  const P = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, h = t * 3200;
    const lean = Math.max(0, h - 1300);
    P.push([px + lean * 0.9 + 60 * Math.sin(t * 5), top + h - lean * 0.25, pz + lean * 0.25, 160 + 900 * t * t + 120 * t]);
  }
  const popo = plumeMesh(scene, 'plume-popocatepetl', [tube(P, 16)], 0.55);
  // Temple and hearth fires over the city: thin wisps, spreading as they rise and drift.
  const r = seeded(77);
  const [tx, tz] = PLACES.tlatelolco;
  const fires = [[3, 37, 4], [-3, 37, 4], [tx, 31, tz]];
  for (let k = 0; fires.length < 19 && k < 200; k++) {
    const x = (r() - 0.5) * 3600, z = (r() - 0.5) * 3800 + 600;
    if (inside(x, z, ISLAND)) fires.push([x, 4, z]);
  }
  // Cooking fires in Tlatelolco's market, where food was sold ready to eat (Sahagún, Book 10; Díaz): low, thin smoke.
  const [tu, tv] = ungrid(tx, tz);
  for (let k = 0; k < 9; k++) { const [x, z] = grid(tu - 130 + r() * 260, tv - 110 - r() * 190); fires.push([x, 1.9, z, 'cook']); }
  const wisps = fires.map(([fx, fy, fz, kind]) => {
    const cook = kind === 'cook', H = cook ? 22 + r() * 16 : fy > 10 ? 140 : 60 + r() * 50, S = [];
    // Rising, then drifting a little east and spreading out (not bending over in an arc).
    for (let i = 0; i <= 8; i++) { const t = i / 8; S.push([fx + t * t * H * 0.25, fy + t * H, fz + t * t * H * 0.08, (cook ? 0.4 : 0.8) + t * (cook ? 6 : fy > 10 ? 34 : 22) + t * t * 6]); }
    return tube(S, 8);
  });
  const city = plumeMesh(scene, 'plume-fires', wisps, 0.12);
  return [popo, city];
}

// --- Reeds: one clump of tapering blades, thin-instanced in patches within reach of where you are. ---
Effect.ShadersStore.tenoReedVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
void main() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#else
  mat4 w = world;
#endif
  vec4 p = w * vec4(position, 1.0);
  // They sway a little, more at the tips.
  float k = position.y * position.y * 0.02;
  p.x += k * sin(time * 1.3 + p.z * 0.3); p.z += k * cos(time * 1.1 + p.x * 0.3);
  vPos = p.xyz; vNormal = mat3(w) * normal; vColor = color;
  gl_Position = viewProjection * p;
  #include<tenoDepth>
}`;
Effect.ShadersStore.tenoReedFragmentShader = `
precision highp float;
#include<tenoLight>
varying vec3 vPos;
varying vec3 vNormal;
varying vec4 vColor;
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  // Light through the blades as well as on them.
  vec3 c = lit(vColor.rgb, n, vColor.a) + vColor.rgb * sunColor * 0.12 * max(dot(-n, sunDir), 0.0);
  gl_FragColor = vec4(finish(aerial(c, vPos)), 1.0);
}`;

function clump(seed) {
  const r = seeded(seed), pos = [], nor = [], col = [], ind = [];
  const lin = (h) => { const v = parseInt(h.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((c) => c ** 2.2); };
  const G = lin('#5f6a38'), T = lin('#b09a62'), B = lin('#3e4426');
  for (let k = 0; k < 14; k++) {
    const a = r() * Math.PI * 2, d = r() * 0.5, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 1.4 + r() * 1.3, lean = 0.15 + r() * 0.35, la = a + (r() - 0.5);
    const w = 0.035, bx = -Math.sin(la), bz = Math.cos(la);
    const o = pos.length / 3;
    const tipx = x + Math.cos(la) * lean * h * 0.5, tipz = z + Math.sin(la) * lean * h * 0.5;
    pos.push(x - bx * w, -0.3, z - bz * w, x + bx * w, -0.3, z + bz * w, (x + tipx) / 2, h * 0.55, (z + tipz) / 2, tipx, h, tipz);
    for (let i = 0; i < 4; i++) nor.push(Math.cos(la), 0.3, Math.sin(la));
    const tip = r() < 0.6 ? T : G;
    col.push(...B, 0.7, ...B, 0.7, ...G, 0.95, ...tip, 1);
    ind.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  }
  return { pos, nor, col, ind };
}

class Reeds {
  constructor(scene) {
    const c = clump(5);
    const m = new Mesh('reeds', scene), vd = new VertexData();
    Object.assign(vd, { positions: c.pos, normals: c.nor, colors: c.col, indices: c.ind }); vd.applyToMesh(m);
    const mat = shaderMaterial(scene, 'reeds', { vertex: 'tenoReed', fragment: 'tenoReed' }, { attributes: ['position', 'normal', 'color'] });
    mat.backFaceCulling = false;
    m.material = mat; m.isPickable = false; m.renderingGroupId = 1; m.alwaysSelectAsActiveMesh = true;
    this.mesh = m;
    // Patches beside the causeway from the start to the city's edge: their centres and sizes.
    const r = seeded(31);
    this.spots = [];
    for (let s = 200; s < ROUTE_S[4] - 60; s += 30 + r() * 90) {
      const p = along(s), side = r() < 0.5 ? -1 : 1, off = side * (WIDTH / 2 + 4 + r() * 60);
      const n = 3 + ((r() * 14) | 0), R = 3 + r() * 9;
      for (let k = 0; k < n; k++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R;
        let o = off + Math.cos(a) * d;
        if (Math.abs(o) < WIDTH / 2 + 2.2) o = Math.sign(o) * (WIDTH / 2 + 2.2 + r());
        this.spots.push([p.x + p.dz * o + p.dx * Math.sin(a) * d, p.z - p.dx * o + p.dz * Math.sin(a) * d, r() * 6.283, 0.7 + r() * 0.6]);
      }
    }
    this.buf = new Float32Array(16 * 4000);
    m.thinInstanceSetBuffer('matrix', this.buf, 16, false);
    m.thinInstanceCount = 0;
    this.last = null;
  }
  update(eye) {
    if (this.last && Math.abs(this.last[0] - eye.x) + Math.abs(this.last[1] - eye.z) < 20) return;
    this.last = [eye.x, eye.z];
    let n = 0;
    const M = new Matrix();
    for (const [x, z, yaw, s] of this.spots) {
      if (Math.abs(x - eye.x) > 450 || Math.abs(z - eye.z) > 450 || n >= 4000) continue;
      Matrix.ComposeToRef(new Vector3(s, s, s), Quaternion.RotationAxis(Vector3.Up(), yaw), new Vector3(x, 0, z), M);
      M.copyToArray(this.buf, n * 16); n++;
    }
    this.mesh.thinInstanceCount = n;
    this.mesh.thinInstanceBufferUpdated('matrix');
    this.mesh.setEnabled(n > 0);
  }
}

export function buildScenery(scene) {
  const plume = plumes(scene);
  const reeds = new Reeds(scene);
  return { plume, reeds, update: (eye) => reeds.update(eye) };
}

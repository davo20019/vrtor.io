// What you ride down on: an open steel deck with a rail, lamps and a gauge. It is ours, not a real machine's: something
// still to stand on while the water goes by. Its axes: +z is the front.
import { DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, VertexData, Texture } from '@babylonjs/core';
import { SCREEN, WATER, seaMaterial } from './water.js';

const R = 1.3, PI = Math.PI;

export function createLander(scene) {
  const root = new TransformNode('lander', scene);
  const pos = [], nor = [], col = [], aux = [], idx = [];
  const v = (p, n, c, a = 0) => { pos.push(...p); nor.push(...n); col.push(...c, 1); aux.push(a); return pos.length / 3 - 1; };
  const tube = (path, r, c, { closed = false, seg = 8, a = 0 } = {}) => {
    const rings = [];
    for (let i = 0; i < path.length; i++) {
      const q = Vector3.FromArray(path[i]), f = Vector3.FromArray(path[Math.min(i + 1, path.length - 1)]).subtract(Vector3.FromArray(path[Math.max(i - 1, 0)]));
      if (closed && (i === 0 || i === path.length - 1)) f.copyFrom(Vector3.FromArray(path[1]).subtract(Vector3.FromArray(path[path.length - 2])));
      f.normalize();
      const up = Math.abs(f.y) > 0.9 ? new Vector3(1, 0, 0) : Vector3.Up(), s = Vector3.Cross(up, f).normalize(), u = Vector3.Cross(f, s);
      rings.push(Array.from({ length: seg }, (_, j) => { const g = (j / seg) * 2 * PI, n = s.scale(Math.cos(g)).add(u.scale(Math.sin(g))); return v(q.add(n.scale(r)).asArray(), n.asArray(), c, a); }));
    }
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < seg; j++) { const A = rings[i], B = rings[i + 1], k = (j + 1) % seg; idx.push(A[j], B[j], B[k], A[j], B[k], A[k]); }
  };
  const ringPath = (r, y, n = 56, from = 0, to = 2 * PI) => Array.from({ length: n + 1 }, (_, i) => { const a = from + (i / n) * (to - from); return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  const steel = [0.23, 0.235, 0.23], yellow = [0.62, 0.36, 0.02], dark = [0.035, 0.037, 0.04];
  // the floor: a grating (drawn by the shader), the hoop round it, beams and feet under it
  const mid = v([0, 0, 0], [0, 1, 0], [0.12, 0.125, 0.125], 1);
  const rim = ringPath(R, 0).map((p) => v(p, [0, 1, 0], [0.12, 0.125, 0.125], 1));
  for (let i = 0; i + 1 < rim.length; i++) idx.push(mid, rim[i], rim[i + 1]);
  tube(ringPath(R, -0.02), 0.045, yellow, { closed: true });
  tube(ringPath(R * 0.62, -0.07), 0.03, steel, { closed: true });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * 2 * PI + PI / 3, s = Math.sin(a), c = Math.cos(a);
    tube([[-s * R, -0.07, -c * R], [s * R, -0.07, c * R]], 0.03, steel);
    tube([[s * R, -0.05, c * R], [s * (R + 0.22), -0.40, c * (R + 0.22)]], 0.035, steel);
    tube([[s * (R + 0.22), -0.40, c * (R + 0.22)], [s * (R + 0.22), -0.44, c * (R + 0.22)]], 0.14, dark, { seg: 16 });
  }
  // the rail, open at the front to step off
  const gap = 0.42;
  tube(ringPath(R, 1.02, 60, gap, 2 * PI - gap), 0.021, yellow);
  tube(ringPath(R, 0.54, 60, gap, 2 * PI - gap), 0.014, steel);
  for (let k = 0; k <= 8; k++) {
    const a = gap + (k / 8) * (2 * PI - 2 * gap), s = Math.sin(a) * R, c = Math.cos(a) * R;
    tube([[s, 0, c], [s, 1.02, c]], 0.018, yellow);
  }
  // two lamps on the rail, at the front
  const lampAt = [];
  for (const side of [-1, 1]) {
    const s = Math.sin(gap) * R * side, c = Math.cos(gap) * R;
    tube([[s, 0.95, c], [s * 1.04, 1.14, c * 1.06]], 0.018, steel);
    tube([[s * 1.04, 1.19, c * 1.03], [s * 1.04, 1.15, c * 1.14]], 0.052, dark, { seg: 14 });
    const p = new Vector3(s * 1.04, 1.1485, c * 1.1445), ax = new Vector3(0, -0.342, 0.94);
    const o = v(p.asArray(), ax.asArray(), [1, 1, 1], 2), u = Vector3.Cross(ax, Vector3.Right()).normalize(), w = Vector3.Cross(ax, u);
    const ring = Array.from({ length: 15 }, (_, j) => { const g = (j / 14) * 2 * PI; return v(p.add(u.scale(Math.cos(g) * 0.046)).add(w.scale(Math.sin(g) * 0.046)).asArray(), ax.asArray(), [1, 1, 1], 2); });
    for (let j = 0; j < 14; j++) idx.push(o, ring[j], ring[j + 1]);
    lampAt.push(p);
  }
  // the gauge's stand
  const ga = 0.86, gx = Math.sin(ga) * (R - 0.06), gz = Math.cos(ga) * (R - 0.06);
  tube([[gx, 0, gz], [gx, 1.10, gz]], 0.028, dark);

  const mesh = new Mesh('lander', scene), d = new VertexData();
  d.positions = pos; d.normals = nor; d.colors = col; d.indices = idx;
  d.applyToMesh(mesh);
  mesh.setVerticesData('aux', aux, false, 1);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  const mat = seaMaterial(scene, 'deepLander', {
    attributes: ['position', 'normal', 'color', 'aux'], uniforms: ['on'], haze: 2,
    vertex: `
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute float aux;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
varying vec3 vC;
varying vec2 vQ;
varying float vA;
void main() {
  vec4 w = world * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(world) * normal;
  vC = color.rgb;
  vQ = position.xz;
  vA = aux;
  gl_Position = viewProjection * w;
}`,
    fragment: `
varying vec3 vP;
varying vec3 vN;
varying vec3 vC;
varying vec2 vQ;
varying float vA;
uniform float on;
${WATER}
${SCREEN}
float bars(vec2 q, float w) {
  vec2 f = fwidth(q) * 0.75, e = abs(fract(q) - 0.5);
  vec2 k = smoothstep(w + f, w - f, e);
  vec2 far = smoothstep(0.25, 0.7, f);
  k = mix(k, vec2(2.0 * w), far);
  return max(k.x, k.y);
}
void main() {
  vec3 V = eye - vP;
  float D = length(V);
  V /= D;
  vec3 N = normalize(vN), albedo = vC;
  if (dot(N, V) < 0.0) N = -N;
  float ao = 1.0;
  if (vA > 0.5 && vA < 1.5) { float b = bars(vQ * vec2(26.0, 9.0), 0.16); albedo *= mix(0.10, 1.0, b); ao = mix(0.5, 1.0, b); }
  vec3 light = day[0] * (0.4 + 0.6 * N.y), shine = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    vec3 L;
    vec3 e = lampAt(i, vP, L);
    light += e * max(dot(N, L), 0.0);
    shine += e * pow(max(dot(N, normalize(L + V)), 0.0), 30.0);
  }
  // The rail and floor catch a little of the lamps' light thrown back by the water.
  for (int i = 0; i < LAMPS; i++) light += lampTint[i] * 0.004 * (0.6 + 0.4 * N.y);
  vec3 c = (albedo * light * ao + shine * 0.05) * exp(-sigma * D) + daylight(-V) * (1.0 - exp(-D * 0.06));
  if (vA > 1.5) c = vec3(5.0, 5.2, 5.0) * on + 0.02 * on;
  gl_FragColor = screen(c, 1.0);
}`,
  });
  mat.backFaceCulling = false;
  mesh.material = mat;

  const floor = MeshBuilder.CreateDisc('lander-floor', { radius: R - 0.12, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene);
  floor.rotation.x = PI / 2;
  floor.position.y = 0.005;
  floor.parent = root;
  floor.isVisible = false;

  // ---- the gauge
  const W = 640, H = 480;
  const tex = new DynamicTexture('gauge', { width: W, height: H }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.anisotropicFilteringLevel = 8;
  const face = MeshBuilder.CreatePlane('gauge', { width: 0.36, height: 0.27 }, scene);
  const fm = new StandardMaterial('gauge', scene);
  fm.disableLighting = true;
  fm.emissiveTexture = tex;
  fm.backFaceCulling = true;
  face.material = fm;
  face.isPickable = false;
  face.parent = root;
  face.position.set(gx, 1.19, gz);
  // turned to someone standing in the middle, and tilted up to them
  face.rotationQuaternion = Quaternion.RotationYawPitchRoll(ga, 0.5, 0);
  const g = tex.getContext();
  function gauge({ depth, pressure, temp }) {
    g.fillStyle = '#05090b';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#20343a';
    g.lineWidth = 6;
    g.strokeRect(3, 3, W - 6, H - 6);
    const row = (y, name, value, unit, size) => {
      g.fillStyle = '#7fa0a6';
      g.font = '600 24px system-ui, sans-serif';
      g.fillText(name, 216, y);
      g.fillStyle = '#f3e7c8';
      g.font = `700 ${size}px system-ui, sans-serif`;
      g.fillText(value, 214, y + size * 0.86 + 8);
      const w = g.measureText(value).width;
      g.fillStyle = '#7fa0a6';
      g.font = '600 30px system-ui, sans-serif';
      g.fillText(unit, 226 + w, y + size * 0.86 + 8);
    };
    row(56, 'DEPTH', Math.round(depth).toLocaleString('en-US'), 'm', 100);
    row(206, 'PRESSURE', Math.round(pressure).toLocaleString('en-US'), 'times the air’s', 78);
    row(336, 'WATER', temp.toFixed(1), '°C', 78);
    // how far down that is: the whole sea, to its deepest place
    const top = 30, span = H - 64, y = (m) => top + (m / 11000) * span;
    g.fillStyle = '#16303a';
    g.fillRect(30, top, 12, span);
    g.fillStyle = '#e9b64a';
    g.fillRect(30, top, 12, Math.max(2, y(depth) - top));
    g.beginPath(); g.moveTo(58, y(depth)); g.lineTo(44, y(depth) - 9); g.lineTo(44, y(depth) + 9); g.fill();
    g.fillStyle = '#7fa0a6';
    g.font = '500 19px system-ui, sans-serif';
    for (const [m, n] of [[0, 'Surface'], [3800, 'Titanic'], [8849, 'Everest, upside down'], [10935, 'Mariana Trench']]) {
      g.fillRect(24, y(m) - 1, 24, 2);
      const words = n === 'Everest, upside down' ? ['Everest’s', 'height'] : [n];
      words.forEach((q, i) => g.fillText(q, 62, y(m) + 6 + i * 18));
    }
    tex.update();
  }
  return { root, mesh, mat, floor, face, screen: tex, gauge, lampAt, R };
}

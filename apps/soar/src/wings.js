// Your wings: from each shoulder along your arm to your hand, and the long flight feathers beyond it, as a large bird of
// prey has them (a golden eagle's colours: dark brown, the coverts over the arm a warm gold-brown, pale at the bases
// underneath). They go where your arms go: spread, folded, swept back, beating; turning your hand turns the feathers at
// its end. Seen out of the corners of your eyes they are also what stays still while the land moves, which helps the
// stomach as a cockpit does.
//
// Every feather is solid (no cut-out textures, which shimmer in a headset), each a little above the one under it.
import { Effect, Mesh, Quaternion, ShaderMaterial, Matrix, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { SUN } from './air.js';

/** Shoulder to the controller's grip, for the drawn wing (m); a longer or shorter arm stretches it. */
const ARM = 0.6;

Effect.ShadersStore.soarWingVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vNormal;
varying vec4 vColor;
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vec4 p = world * vec4(position, 1.0);
  vPos = p.xyz;
  vNormal = normalize(mat3(world) * normal);
  vColor = color;
  vUv = uv;
  gl_Position = viewProjection * p;
}`;
Effect.ShadersStore.soarWingFragmentShader = `
precision highp float;
uniform vec3 sunDir;
uniform vec3 eye;
varying vec3 vNormal;
varying vec4 vColor;
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(eye - vPos);
  // Both faces are drawn: the one toward you is lit.
  if (dot(n, v) < 0.0) n = -n;
  // The shaft down the middle of each feather, and the vane's grain across it: soft, never thinner than a pixel.
  float w = max(fwidth(vUv.x) * 1.5, 0.035);
  float shaft = 1.0 - smoothstep(0.0, w, abs(vUv.x - 0.5) - 0.015);
  float grain = 0.5 + 0.5 * sin(vUv.y * 90.0 + abs(vUv.x - 0.5) * 40.0);
  float fine = 1.0 - smoothstep(0.02, 0.08, fwidth(vUv.y * 90.0));
  // Underneath (color.a < 0.5) paler toward the base.
  vec3 c = vColor.rgb * (1.0 + 0.12 * (grain - 0.5) * fine);
  // Faint darker bars across the flight feathers, as a golden eagle's have; the shaft a shade paler than the vane.
  c *= 0.93 + 0.07 * sin(vUv.y * 13.0);
  c = mix(c, c * 1.45 + 0.02, shaft * 0.45);
  // The vane's edge is a little darker and softer.
  c *= 0.86 + 0.14 * smoothstep(0.0, 0.25, 0.5 - abs(vUv.x - 0.5));
  float sun = max(dot(n, sunDir), 0.0);
  float sky = 0.55 + 0.3 * n.y;
  vec3 lit = c * (0.4 * sky + 0.72 * sun);
  // Sheen at a slant, as feathers have.
  lit += vec3(0.07, 0.065, 0.05) * pow(1.0 - abs(dot(n, v)), 3.0) * (0.4 + sun);
  gl_FragColor = vec4(lit, 1.0);
}`;

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const DARK = rgb('#251b13'), BROWN = rgb('#3a2a1d'), GOLD = rgb('#6b4b2a'), PALE = rgb('#8f8170'), TIP = rgb('#17110c');

/**
 * One wing, for the right side: x out along the arm, y up, z forward. Feathers are tapered quads with a little curve.
 * Returns VertexData with colors (a = 1 on top, 0 underneath) and uvs (across, along each feather).
 */
function wingData() {
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  /** A feather from root (x, z) toward (dx, dz) of length len, width at root w0 and tip w1, at height y. */
  let count = 0;
  function feather(x, z, dx, dz, len, w0, w1, y, top, under, droop = 0.03) {
    // No two alike: a little longer or shorter, wider or narrower, lighter or darker.
    const k = count++;
    const j = (n) => Math.sin(k * 12.9898 + n * 78.233) * 0.5;
    len *= 1 + 0.05 * j(1);
    w0 *= 1 + 0.12 * j(2);
    w1 *= 1 + 0.12 * j(3);
    const shade = 1 + 0.16 * j(4);
    top = top.map((v) => v * shade);
    const l = Math.hypot(dx, dz);
    dx /= l; dz /= l;
    const sx = -dz, sz = dx;          // across the feather
    const SEG = 8;
    for (const face of [1, -1]) {
      const at = positions.length / 3;
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG;
        // Tapered to a rounded tip, curved down a little at the end.
        const half = (w0 + (w1 - w0) * t) * 0.5 * (t > 0.7 ? Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)) * 0.85 + 0.15 : 1);
        const cx = x + dx * len * t, cz = z + dz * len * t, cy = y - droop * t * t + face * 0.0015;
        for (const side of [-1, 1]) {
          positions.push(cx + sx * half * side, cy, cz + sz * half * side);
          normals.push(0, face, 0);
          const c = face > 0 ? (t > 0.8 ? mix(top, TIP, (t - 0.8) * 2.5) : top) : mix(under, top, t * 0.7);
          colors.push(c[0], c[1], c[2], face > 0 ? 1 : 0);
          uvs.push(side < 0 ? 0 : 1, t * len * 3);
        }
      }
      for (let i = 0; i < SEG; i++) {
        const a = at + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));
  const jitter = (i, k) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
  // Secondaries along the arm, trailing back.
  for (let i = 0; i < 11; i++) {
    const x = 0.04 + i * 0.058;
    feather(x, 0.02, 0.05 - i * 0.004, -1, 0.46 - i * 0.006, 0.075, 0.06, -0.004 * i * 0, BROWN, PALE, 0.02);
  }
  // Primaries from the hand, fanning out to separate fingertips.
  for (let i = 0; i < 8; i++) {
    const a = (-0.12 - i * 0.135) * (1 + 0.05 * Math.abs(jitter(i, 1)));
    const len = 0.88 - Math.abs(i - 1.5) * 0.06 - (i > 5 ? (i - 5) * 0.05 : 0);
    feather(0.6 + i * 0.012, 0.05 - i * 0.03, Math.cos(a), Math.sin(a), len, 0.085, 0.07, 0.006 + i * 0.0035, DARK, PALE, 0.05);
  }
  // Coverts: shorter feathers over the bases, in rows, raised above them.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 13 - row * 2; i++) {
      const x = 0.03 + i * (0.68 / (13 - row * 2));
      const len = 0.24 - row * 0.06;
      feather(x, 0.06 - row * 0.015, 0.04, -1, len, 0.07, 0.065, 0.012 + row * 0.008, row === 0 ? GOLD : mix(GOLD, BROWN, 0.5), PALE, 0.01);
    }
  }
  // Leading edge: the arm itself, a soft rounded bar of small feathers.
  feather(0.0, 0.07, 1, 0, 0.72, 0.09, 0.05, 0.03, GOLD, PALE, 0.0);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.colors = colors;
  data.uvs = uvs;
  data.indices = indices;
  return data;
}

export function createWings(scene) {
  const mat = new ShaderMaterial('wings', scene, { vertex: 'soarWing', fragment: 'soarWing' }, {
    attributes: ['position', 'normal', 'color', 'uv'], uniforms: ['world', 'viewProjection', 'sunDir', 'eye'],
  });
  mat.backFaceCulling = false;
  mat.setVector3('sunDir', SUN);
  mat.onBindObservable.add(() => {
    const cam = scene.activeCamera;
    mat.getEffect()?.setVector3('eye', cam.globalPosition ?? cam.position);
  });
  const right = wingData();
  // The left wing is the right one mirrored, out along -x.
  const left = new VertexData();
  left.positions = right.positions.map((v, i) => (i % 3 === 0 ? -v : v));
  left.normals = right.normals;
  left.colors = right.colors;
  left.uvs = right.uvs;
  left.indices = right.indices;
  const wings = ['left', 'right'].map((side) => {
    const node = new TransformNode(`wing-${side}`, scene);
    node.rotationQuaternion = new Quaternion();
    const mesh = new Mesh(`wing-${side}-mesh`, scene);
    (side === 'left' ? left : right).applyToMesh(mesh);
    mesh.material = mat;
    mesh.parent = node;
    mesh.isPickable = false;
    mesh.renderingGroupId = 2;
    mesh.alwaysSelectAsActiveMesh = true;
    node.setEnabled(false);
    return { side, node, mesh };
  });

  const x = new Vector3(), y = new Vector3(), z = new Vector3(), m = new Matrix();
  /**
   * Puts a wing from `shoulder` to `hand` (world positions), its feathers facing `forward` (a direction the leading
   * edge points), stretched to the arm's length.
   */
  function pose(wing, shoulder, hand, forward) {
    hand.subtractToRef(shoulder, x);
    const len = x.length();
    if (len < 0.05) return;
    x.scaleInPlace(1 / len);
    // The node's x is always to your right: out along the arm for the right wing, in along it for the left.
    if (wing.side === 'left') x.scaleInPlace(-1);
    // Forward, made square to the arm.
    z.copyFrom(forward).subtractInPlace(x.scale(Vector3.Dot(forward, x)));
    if (z.lengthSquared() < 1e-6) z.set(0, 0, 1);
    z.normalize();
    Vector3.CrossToRef(z, x, y);
    Matrix.FromXYZAxesToRef(x, y, z, m);
    Quaternion.FromRotationMatrixToRef(m, wing.node.rotationQuaternion);
    wing.node.position.copyFrom(shoulder);
    const k = Math.max(0.75, Math.min(1.35, len / ARM));
    wing.node.scaling.set(k, 1, 1);
    wing.node.setEnabled(true);
  }
  return {
    /** sides: { left: { shoulder, hand, forward }, right: ... }, or null to hide. */
    update(sides) {
      for (const wing of wings) {
        const s = sides?.[wing.side];
        if (!s) { wing.node.setEnabled(false); continue; }
        pose(wing, s.shoulder, s.hand, s.forward);
      }
    },
  };
}

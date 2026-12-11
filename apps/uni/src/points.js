// Stars and galaxies as soft points: one draw call a chunk. A point is never smaller than 3.2 pixels (a smaller one
// blinks as your head moves), it is drawn fainter instead (apps/moon/src/sky.js).
import { Buffer, Constants, Effect, Material, Matrix, Mesh, ShaderMaterial, SubMesh, Vector3, Vector4, VertexBuffer } from '@babylonjs/core';

const COMMON = `
precision highp float;
uniform mat4 world;
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
uniform float px;       // pixels in a radian
uniform vec4 look;      // size (m), gain, biggest (px), and how near the eye they fade (m)
uniform vec3 sun;       // where we are, in the room
uniform vec4 shell;     // light's shell: radius (m), 1 / thickness (1/m), how much it lights, how much is left of the rest
uniform vec4 slab;      // the slice: a plane in the room
uniform vec2 slice;     // its half thickness (m), and how much is left of the rest
varying vec3 vTint;
// How much a point at p is lit, by light's shell and the slice.
float lit(vec3 p) {
  float r = length(p - sun);
  float k = (r - shell.x) * shell.y;
  float on = shell.z > 0.0 ? mix(shell.w, shell.z, exp(-k * k)) : 1.0;
  float off = abs(dot(slab.xyz, p) + slab.w);
  return on * mix(1.0, slice.y, smoothstep(slice.x * 0.8, slice.x * 1.25, off));
}
void put(vec3 p, float size, vec3 tint) {
  float d = max(1e-4, length(p - cameraPosition));
  float want = size / d * px;
  float fine = max(1.0, px / 1150.0), least = 3.2 * fine;
  gl_PointSize = clamp(want, least, look.z * fine);
  float k = min(1.0, want / least);
  vTint = tint * (0.16 + 0.84 * k) * smoothstep(look.w * 0.3, look.w, d);
  gl_Position = viewProjection * vec4(p, 1.0);
  gl_Position.z = gl_Position.w * 0.9999;
  if (max(vTint.r, max(vTint.g, vTint.b)) < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

Effect.ShadersStore.uniGalaxyVertexShader = `${COMMON}
attribute vec3 position;
uniform vec2 even;      // the middle of the map dimmed: out to where (m), and how far
attribute vec2 kind;    // 0: what it is (in 255ths), 1: its own chance
uniform vec4 palette[5];
void main() {
  vec3 p = (world * vec4(position, 1.0)).xyz;
  int t = int(kind.x * 255.0 + 0.5);
  vec4 c = t == 0 ? palette[0] : t == 1 ? palette[1] : t == 2 ? palette[2] : t == 3 ? palette[3] : palette[4];
  float h = kind.y;
  if (t > 3) c.rgb = mix(vec3(1.0, 0.82, 0.6), vec3(0.62, 0.8, 1.0), smoothstep(0.3, 0.7, fract(h * 7.31)));
  put(p, look.x * (0.6 + 1.1 * h * h) * c.a, c.rgb * look.y * (0.45 + 0.85 * h) * lit(p) * mix(1.0, 0.22 + 1.1 * smoothstep(0.0, 1.0, length(p - sun) / even.x), even.y));
}`;
Effect.ShadersStore.uniDiscVertexShader = `${COMMON}
attribute vec3 position;
attribute vec4 tint;
void main() {
  vec3 p = (world * vec4(position, 1.0)).xyz;
  put(p, look.x * (0.3 + 1.6 * tint.a), tint.rgb * look.y * lit(p));
}`;
Effect.ShadersStore.uniStarVertexShader = `${COMMON}
attribute vec3 position;
attribute vec2 star;    // colour index and absolute magnitude
uniform vec2 eyes;      // light years in a metre, how much fainter the eye can see (magnitudes)
vec3 starTint(float bv) {
  vec3 blue = vec3(0.62, 0.74, 1.0), white = vec3(1.0, 0.98, 0.96), yellow = vec3(1.0, 0.88, 0.66), red = vec3(1.0, 0.66, 0.38);
  return bv < 0.15 ? mix(blue, white, clamp((bv + 0.3) / 0.45, 0.0, 1.0)) : bv < 0.8 ? mix(white, yellow, (bv - 0.15) / 0.65) : mix(yellow, red, clamp((bv - 0.8) / 0.9, 0.0, 1.0));
}
void main() {
  vec3 p = (world * vec4(position, 1.0)).xyz;
  float ly = max(0.05, length(p - cameraPosition) * eyes.x);
  float m = star.y * 30.0 - 10.0 + 2.1715 * log(ly / 32.616) - eyes.y;
  // Brighter than it would be through the naked eye's limit: the faint are drawn faint, the bright wider.
  float s = px / 1150.0;
  float want = s * (2.8 + 2.4 * max(0.0, 4.4 - m));
  gl_PointSize = clamp(want, 3.2, 24.0 * s);
  float glow = look.y * min(1.5, pow(10.0, -0.13 * (m - 2.0))) * (1.0 - smoothstep(5.6, 8.2, m)) * min(1.0, pow(want / 3.2, 0.5));
  vTint = starTint(star.x * 3.0 - 0.5) * glow * lit(p);
  gl_Position = viewProjection * vec4(p, 1.0);
  gl_Position.z = gl_Position.w * 0.9999;
  if (glow < 0.006) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
Effect.ShadersStore.uniPointFragmentShader = `
precision highp float;
varying vec3 vTint;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = 1.0 - 4.0 * dot(q, q);
  if (r <= 0.0) discard;
  gl_FragColor = vec4(vTint * r * r, 1.0);
}`;
Effect.ShadersStore.uniStarFragmentShader = `
precision highp float;
varying vec3 vTint;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r = 1.0 - 4.0 * dot(q, q);
  if (r <= 0.0) discard;
  float a = r * r;
  gl_FragColor = vec4(vTint * (0.35 * a + pow(a, 6.0) * 1.6), 1.0);
}`;

const UNIFORMS = ['world', 'viewProjection', 'cameraPosition', 'px', 'look', 'sun', 'shell', 'slab', 'slice', 'palette', 'eyes', 'even'];

/** `shader`: 'uniGalaxy', 'uniDisc' or 'uniStar'; `attribute`: what it reads besides the place. */
export function pointsMaterial(scene, name, shader, attribute) {
  const m = new ShaderMaterial(name, scene, { vertex: shader, fragment: shader === 'uniStar' ? 'uniStar' : 'uniPoint' }, { attributes: ['position', attribute], uniforms: UNIFORMS, needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD;
  m.fillMode = Material.PointFillMode;
  m.disableDepthWrite = true;
  m.backFaceCulling = false;
  m.setFloat('px', 1000);
  const look = new Vector4(0.004, 1, 24, 0.2), shell = new Vector4(0, 1, 0, 1), slab = new Vector4(0, 1, 0, 0), sun = new Vector3();
  m.setVector4('look', look);
  m.setVector4('shell', shell);
  m.setVector4('slab', slab);
  m.setVector3('sun', sun);
  m.setVector2('slice', { x: 1e6, y: 1 });
  return m;
}

/** Points straight from a file's bytes: `layout` says what each attribute is. */
export function pointMesh(scene, name, bytes, stride, layout, material) {
  const engine = scene.getEngine();
  const n = bytes.byteLength / stride;
  const mesh = new Mesh(name, scene);
  const buffer = new Buffer(engine, bytes, false, stride, false, false, true);
  for (const [kind, o] of Object.entries(layout)) {
    mesh.setVerticesBuffer(new VertexBuffer(engine, buffer, kind, { stride, useBytes: true, ...o }));
  }
  mesh.isUnIndexed = true;
  mesh.subMeshes = [];
  new SubMesh(0, 0, n, 0, n, mesh, undefined, false).setBoundingInfo(mesh.getBoundingInfo());
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.material = material;
  mesh.metadata = { sky: true };
  mesh.renderingGroupId = 0;
  const matrix = Matrix.Identity();
  mesh.freezeWorldMatrix(matrix);
  return {
    mesh,
    count: n,
    /** Its place in the room: fill it in, then call moved(). */
    matrix,
    moved() {
      matrix.markAsUpdated();
      if (mesh._worldMatrix !== matrix) mesh.freezeWorldMatrix(matrix);
    },
    /** Draws only the first part of it (they're in no order, so it's a fair sample). */
    part(f) {
      mesh.subMeshes[0].verticesCount = Math.max(1, Math.floor(n * Math.min(1, f)));
    },
  };
}
export const SHORT3 = { offset: 0, size: 3, type: VertexBuffer.SHORT, normalized: true };
export const bytes = (offset, size) => ({ offset, size, type: VertexBuffer.UNSIGNED_BYTE, normalized: true });
export const words = (offset, size) => ({ offset, size, type: VertexBuffer.UNSIGNED_SHORT, normalized: true });
export const FLOAT3 = { offset: 0, size: 3, type: VertexBuffer.FLOAT, normalized: false };

// The little Suns on the ground under the tree: every gap between its leaves is a pinhole, so each patch of light is a
// picture of the Sun, upside down, with the Moon's bite out of it.
import { Constants, Effect, Mesh, ShaderMaterial, Vector3, Vector4, VertexData } from '@babylonjs/core';
import { SHEET, TREE } from './site.js';
import { SUN_DEG } from './eclipse.js';
import { light } from './air.js';

Effect.ShadersStore.patchVertexShader = `
precision highp float;
attribute vec3 position;   // x and z, the middle of the patch, and y, how high the gap is
attribute vec2 uv;         // the corner, -1 to 1
attribute vec4 color;      // how bright, how ragged
uniform mat4 viewProjection;
uniform vec3 sun;
varying vec2 vAt;
varying vec4 vC;
void main() {
  // The gap is in the tree, towards the Sun, and its picture moves over the ground with the Sun.
  float R = ${Math.sin((SUN_DEG * Math.PI) / 180).toFixed(6)} * position.y;
  vec2 c = position.xz - sun.xz / sun.y * position.y * 0.12;
  vec2 o = uv * R * 1.25;
  vAt = -o / R;
  vC = color;
  gl_Position = viewProjection * vec4(c.x + o.x, 0.045, c.y + o.y, 1.0);
}`;
Effect.ShadersStore.patchFragmentShader = `
precision highp float;
varying vec2 vAt;
varying vec4 vC;
uniform vec3 east;
uniform vec3 north;
uniform vec3 moon;
uniform vec4 lum;
void main() {
  vec2 p = vec2(dot(vAt, east.xz), dot(vAt, north.xz));
  float soft = vC.y;
  float s = smoothstep(1.0 + soft, 1.0 - soft, length(p));
  float m = smoothstep(moon.z - soft, moon.z + soft, length(p - moon.xy));
  vec3 c = lum.rgb * s * m * vC.x;
  gl_FragColor = vec4(pow(1.0 - exp(-c * lum.a), vec3(0.4545)) , 1.0);
}`;

export function createPatches(scene) {
  let mesh = null, mat = null;
  const sun = new Vector3(), east = new Vector3(), north = new Vector3(), moon = new Vector3(), lum = new Vector4();
  return {
    build() {
      let seed = 3;
      const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const P = [], U = [], C = [], I = [];
      const put = (x, z, h, b, soft) => {
        const n = P.length / 3;
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, h, z); U.push(u, v); C.push(b, soft, 0, 1); }
        I.push(n, n + 1, n + 2, n, n + 2, n + 3);
      };
      for (let i = 0; i < 64; i++) put(SHEET.x + (r() - 0.5) * 1.9, SHEET.z + (r() - 0.5) * 1.9, 8 + r() * 7, 0.45 + 0.5 * r(), 0.06 + 0.10 * r());
      for (let i = 0; i < 150; i++) {
        const a = r() * 6.283, d = 2.9 * Math.sqrt(r());
        put(TREE.x + Math.cos(a) * d, TREE.z + Math.sin(a) * d, 7 + r() * 8, 0.25 + 0.5 * r(), 0.12 + 0.16 * r());
      }
      mesh = new Mesh('little-suns', scene);
      Object.assign(new VertexData(), { positions: P, uvs: U, colors: C, indices: I }).applyToMesh(mesh);
      mat = new ShaderMaterial('little-suns', scene, 'patch', { attributes: ['position', 'uv', 'color'], uniforms: ['viewProjection', 'sun', 'east', 'north', 'moon', 'lum'], needAlphaBlending: true });
      mat.alphaMode = Constants.ALPHA_ADD;
      mat.backFaceCulling = false;
      mat.disableDepthWrite = true;
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.hasVertexAlpha = false;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.freezeWorldMatrix();
    },
    update(e, exposure, glasses) {
      if (!mesh) return;
      const on = !glasses && !e.total && e.flux > 1e-4;
      mesh.setEnabled(on);
      if (!on) return;
      sun.set(...e.sun); east.set(...e.east); north.set(...e.north);
      moon.set(e.moon[0], e.moon[1], e.ratio);
      // Each is as bright as a share of the disc itself, whatever of it is left.
      const k = 0.36 / Math.max(e.flux, 1e-4);
      lum.set(light.sun[0] * k, light.sun[1] * k, light.sun[2] * k, exposure);
      mat.setVector3('sun', sun); mat.setVector3('east', east); mat.setVector3('north', north);
      mat.setVector3('moon', moon); mat.setVector4('lum', lum);
    },
  };
}

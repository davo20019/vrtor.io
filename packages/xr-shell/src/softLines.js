// Lines that hold still in a headset. The GPU's own lines are one hard pixel wide, so they break into crawling dashes
// as your head moves. These are ribbons turned to the eye, always the same width on the retina, with soft edges.
import { Color3, Constants, Effect, Mesh, ShaderMaterial, VertexData } from '@babylonjs/core';

/** Half a line's width, in radians: about two and a half pixels across in a Quest 3, soft edges included. */
const HALF_WIDTH = 0.0016;

Effect.ShadersStore.softLineVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal; // along the line here
attribute vec2 uv;     // x: which side, -1 or 1
attribute vec4 color;
uniform mat4 world;
uniform mat4 view;
uniform mat4 projection;
uniform float halfWidth;
varying float vSide;
varying vec4 vTint;
void main() {
  vec4 p = view * world * vec4(position, 1.0);
  vec3 along = mat3(view) * mat3(world) * normal;
  vec3 across = cross(along, p.xyz);
  float l = length(across);
  p.xyz += (l > 1e-9 ? across / l : vec3(0.0)) * uv.x * halfWidth * length(p.xyz);
  vSide = uv.x;
  vTint = color;
  gl_Position = projection * p;
}`;

Effect.ShadersStore.softLineFragmentShader = `
precision highp float;
varying float vSide;
varying vec4 vTint;
uniform vec4 tint;
void main() {
  gl_FragColor = vec4(tint.rgb * vTint.rgb, tint.a * vTint.a * smoothstep(1.0, 0.25, abs(vSide)));
}`;

/**
 * Draws `lines` (each a list of Vector3). Returns { mesh, update(lines), setColor(color, alpha) }; update takes the same
 * number of points in each line as before. `width` scales the usual thickness; `colors` gives each point its own
 * [r, g, b, a], as `lines` gives their places; `add` shines the lines on what's behind them.
 */
export function createSoftLines(scene, name, lines, { color = Color3.White(), alpha = 1, width = 1, colors = null, add = false } = {}) {
  const mesh = new Mesh(name, scene);
  mesh.isPickable = false;
  const mat = new ShaderMaterial(`${name}-line`, scene, { vertex: 'softLine', fragment: 'softLine' }, {
    attributes: ['position', 'normal', 'uv', 'color'],
    uniforms: ['world', 'view', 'projection', 'halfWidth', 'tint'],
    needAlphaBlending: true,
  });
  mat.alphaMode = add ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setFloat('halfWidth', HALF_WIDTH * width);
  mesh.material = mat;

  const count = lines.reduce((n, l) => n + l.length, 0);
  const positions = new Float32Array(count * 6), tangents = new Float32Array(count * 6), sides = new Float32Array(count * 4), indices = [];
  const fill = (list) => {
    let v = 0;
    for (const line of list) {
      for (let i = 0; i < line.length; i++, v += 2) {
        const p = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
        for (let s = 0; s < 2; s++) {
          positions.set([p.x, p.y, p.z], (v + s) * 3);
          tangents.set([b.x - a.x, b.y - a.y, b.z - a.z], (v + s) * 3);
        }
      }
    }
  };
  fill(lines);
  let v = 0;
  for (const line of lines) {
    for (let i = 0; i < line.length; i++, v += 2) {
      sides.set([-1, 0, 1, 0], v * 2);
      if (i) indices.push(v - 2, v - 1, v, v - 1, v + 1, v);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = tangents;
  data.uvs = sides;
  const tints = new Float32Array(count * 8).fill(1);
  colors?.flat().forEach((c, i) => { tints.set(c, i * 8); tints.set(c, i * 8 + 4); });
  data.colors = tints;
  data.indices = indices;
  data.applyToMesh(mesh, true);

  const setColor = (c, a = alpha) => mat.setColor4('tint', { r: c.r, g: c.g, b: c.b, a });
  setColor(color, alpha);
  return {
    mesh,
    material: mat,
    setColor,
    update(list) {
      fill(list);
      mesh.updateVerticesData('position', positions);
      mesh.updateVerticesData('normal', tangents);
      mesh.refreshBoundingInfo();
    },
  };
}

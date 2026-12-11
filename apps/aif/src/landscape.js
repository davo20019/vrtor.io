// Step 4: the error landscape, a block of glowing ground on the table. Its two directions are the
// neuron's two dials, its height the error: the real one, for the fruit that was sorted.
import { Color3, Mesh, MeshBuilder, ShaderMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { TABLE, brass } from './lab.js';
import { createSolids, createSprites, glowTexture, makeLabel, orbSource } from './fx.js';
import { AMBER, AQUA, GREEN, MIST, rgb } from './theme.js';
import { DIAL_MAX, errorFill } from './machine.js';

const HALF = 0.6;
const HEIGHT = 0.35;
const FLOOR = 0.05;
const BALL = 0.085;
const CELLS = 80;

const V = `precision highp float; attribute vec3 position, normal; uniform mat4 world, view, projection; varying vec3 vP, vN, vV;
void main() { vP = position; vec4 p = view * world * vec4(position, 1.); vN = mat3(view) * normal; vV = -p.xyz; gl_Position = projection * p; }`;
const F = `precision highp float; varying vec3 vP, vN, vV; uniform float high, low, half_;
void main() { float h = clamp((vP.y - low) / high, 0., 1.);
  vec3 c = mix(vec3(.16, .78, .70), vec3(.12, .30, .58), smoothstep(.0, .30, h)); c = mix(c, vec3(.42, .20, .52), smoothstep(.24, .58, h)); c = mix(c, vec3(.96, .38, .32), smoothstep(.5, 1., h));
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.) n = -n;
  float f = pow(1. - max(0., dot(n, v)), 2.5); float l = .5 + .5 * dot(n, normalize(vec3(-.4, .8, .45)));
  float k = h * 14.; float w = fwidth(k); float line = 1. - smoothstep(w * .6, w * 1.7, abs(fract(k - .5) - .5));
  vec2 g = vP.xz / half_ * 6.; vec2 gw = fwidth(g); vec2 gl = 1. - smoothstep(gw * .5, gw * 1.4, abs(fract(g - .5) - .5)); float grid = max(gl.x, gl.y);
  vec3 col = c * (.30 + .55 * l * l) + c * f * .5 + c * line * .42 + vec3(.6, .7, 1.) * grid * .05;
  gl_FragColor = vec4(col, 1.); }`;
const WALL_F = `precision highp float; varying vec3 vP, vN, vV; uniform float high, low, half_;
void main() { float h = clamp(vP.y / (high + low), 0., 1.); float k = h * 14.; float w = fwidth(k); float line = 1. - smoothstep(w * .6, w * 1.7, abs(fract(k - .5) - .5)); gl_FragColor = vec4(mix(vec3(.025, .045, .10), vec3(.13, .20, .40), h * h) + vec3(.10, .16, .30) * line * .5, 1.); }`;

export function createLandscape(scene) {
  const root = new TransformNode('landscape', scene);
  root.position.copyFrom(TABLE.center);
  root.position.y = TABLE.top;
  const material = (name, fragmentSource) => {
    const m = new ShaderMaterial(name, scene, { vertexSource: V, fragmentSource }, { attributes: ['position', 'normal'], uniforms: ['world', 'view', 'projection', 'high', 'low', 'half_'] });
    m.setFloat('high', HEIGHT);
    m.setFloat('low', FLOOR);
    m.setFloat('half_', HALF);
    m.backFaceCulling = false;
    return m;
  };
  const ground = MeshBuilder.CreateGround('terrain', { width: HALF * 2, height: HALF * 2, subdivisions: CELLS, updatable: true }, scene);
  ground.parent = root;
  ground.material = material('terrain', F);
  ground.metadata = { terrain: true };
  // Its four sides, so it's a block and not a sheet.
  const wall = new Mesh('terrain-wall', scene);
  wall.parent = root;
  wall.material = material('terrain-wall', WALL_F);
  wall.isPickable = false;
  const tray = MeshBuilder.CreateBox('terrain-tray', { width: HALF * 2 + 0.05, depth: HALF * 2 + 0.05, height: 0.014 }, scene);
  tray.parent = root;
  tray.position.y = 0.007;
  tray.material = brass(scene);
  tray.isPickable = false;

  const ball = MeshBuilder.CreateSphere('ball', { diameter: BALL, segments: 24 }, scene);
  ball.material = brass(scene).clone('ball');
  ball.material.albedoColor = Color3.FromHexString('#ffb838').toLinearSpace();
  ball.material.roughness = 0.16;
  ball.material.emissiveColor = new Color3(0.28, 0.16, 0.02);
  ball.metadata = { ball: true };
  const glow = createSprites(scene, 'ball-glow', glowTexture(scene), 2);
  glow.paint(0, rgb(AMBER), 0.75);
  glow.paint(1, rgb(GREEN), 0.8);
  const steps = createSolids(scene, 'ball-steps', orbSource(scene, 'ball-steps', 6), 260);
  steps.count(0);

  const flag = makeLabel(scene, 'lowest error', { w: 0.26, h: 0.06, size: 0.8, px: 384, color: '#8ff0b4' });
  flag.mesh.setEnabled(false);
  const names = [
    [makeLabel(scene, 'size dial', { w: 0.4, h: 0.07, size: 0.72, color: MIST }), [0, 0.03, -HALF - 0.09], [Math.PI / 4, 0, 0]],
    [makeLabel(scene, 'colour dial', { w: 0.4, h: 0.07, size: 0.72, color: MIST }), [-HALF - 0.09, 0.03, 0], [Math.PI / 4, Math.PI / 2, 0]],
    [makeLabel(scene, 'error ↑', { w: 0.24, h: 0.07, size: 0.75, color: '#ff9a8f' }), [-HALF - 0.1, 0.4, -HALF - 0.02], [0, 0, 0]],
  ];
  for (const [l, p, r] of names) {
    l.mesh.parent = root;
    l.mesh.position.set(...p);
    l.mesh.rotation.set(...r);
  }

  let errorAt = () => 0;
  const trail = [];
  let low = null;
  let on = true;
  const world = (w, up) => new Vector3(root.position.x + (w[0] / DIAL_MAX) * HALF, root.position.y + FLOOR + HEIGHT * errorFill(errorAt(w)) + up, root.position.z + (w[1] / DIAL_MAX) * HALF);

  return {
    ball,
    ground,
    meshes: [ground, ball],
    setEnabled(v) {
      on = v;
      root.setEnabled(v);
      ball.setEnabled(v);
      glow.setEnabled(v);
      steps.setEnabled(v);
      flag.mesh.setEnabled(v && !!low);
    },
    /** Shapes the ground from `error(w)` (the neuron's error with the dials at w). */
    build(error) {
      errorAt = error;
      const pos = ground.getVerticesData(VertexBuffer.PositionKind);
      for (let i = 0; i < pos.length; i += 3) pos[i + 1] = FLOOR + HEIGHT * errorFill(error([(pos[i] / HALF) * DIAL_MAX, (pos[i + 2] / HALF) * DIAL_MAX]));
      ground.updateVerticesData(VertexBuffer.PositionKind, pos);
      ground.createNormals(true);
      ground.refreshBoundingInfo();
      const p = [];
      const idx = [];
      const corners = [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]];
      for (const [x0, z0, x1, z1] of corners) {
        const at = p.length / 3;
        for (let i = 0; i <= CELLS; i++) {
          const t = i / CELLS;
          const x = (x0 + (x1 - x0) * t) * HALF;
          const z = (z0 + (z1 - z0) * t) * HALF;
          p.push(x, 0.01, z, x, FLOOR + HEIGHT * errorFill(error([(x / HALF) * DIAL_MAX, (z / HALF) * DIAL_MAX])), z);
          if (i < CELLS) idx.push(at + i * 2, at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 1, at + i * 2 + 3, at + i * 2 + 2);
        }
      }
      const vd = new VertexData();
      vd.positions = p;
      vd.indices = idx;
      vd.normals = p.map((_, i) => (i % 3 === 1 ? 1 : 0));
      vd.applyToMesh(wall, true);
    },
    /** Puts the ball on the ground at dials `w`. */
    place(w) {
      ball.position.copyFrom(world(w, BALL * 0.46));
    },
    /** Adds the ball's place to its trail (and starts a new trail with `fresh`). */
    mark(w, fresh = false) {
      if (fresh) trail.length = 0;
      trail.push(world(w, 0.006));
      if (trail.length > 250) trail.shift();
      trail.forEach((p, i) => {
        steps.place(i, p, 0.017);
        steps.paint(i, [1, 0.86, 0.5], 1);
      });
      steps.count(trail.length);
      steps.flush();
    },
    /** Marks the lowest point (or hides the mark with null). */
    showLowest(w) {
      low = w ? world(w, 0) : null;
      flag.mesh.setEnabled(on && !!low);
      if (low) flag.mesh.position.copyFrom(low.add(new Vector3(0, 0.14, 0)));
    },
    tick() {
      if (!on) return;
      glow.at(0, ball.position, 0.42);
      if (low) glow.at(1, low.add(new Vector3(0, 0.03, 0)), 0.18);
      else glow.at(1, ball.position, 0);
      glow.flush();
    },
    /** The dials under a point in the world (a click on the ground, or where a hand let go of the ball). */
    dialsAt(p) {
      const c = (v) => Math.max(-DIAL_MAX, Math.min(DIAL_MAX, (v / HALF) * DIAL_MAX));
      return [c(p.x - root.position.x), c(p.z - root.position.z)];
    },
  };
}
export const TINT = AQUA;

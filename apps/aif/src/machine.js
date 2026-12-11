// The neuron's two dials: brass handles on a slim console, sliding along lit tracks, and beside it the
// glass column that fills with its error. Each handle can be dragged (mouse, touch, or a controller's
// ray and trigger) or grabbed with a controller's grip.
import { Color3, Mesh, MeshBuilder, PBRMaterial, PointerDragBehavior, ShaderMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { brass, iron } from './lab.js';
import { createSolids, cellSource, makeLabel } from './fx.js';
import { AMBER, MINUS, MIST, PAPER, PLUS, rgb } from './theme.js';

export const DIAL_MAX = 6;
/** Half the length a handle slides, m. */
const TRACK = 0.3;
/** How tall the error column is, m, and the error that fills it. */
const TUBE = 0.85;
export const errorFill = (loss) => 1 - Math.exp(-loss / 1.2);
const AT = new Vector3(0, 0, 1.05);
const TOP = 0.96;
const TILT = 0.42;

export function createMachine(scene, { onDial }) {
  const root = new TransformNode('machine', scene);
  root.position.copyFrom(AT);
  // A post and a tilted desk.
  const foot = MeshBuilder.CreateLathe('machine-foot', { shape: [[0.001, 0.02], [0.24, 0.02], [0.26, 0], [0.26, 0.025], [0.09, 0.06], [0.045, 0.12], [0.035, TOP - 0.06]].map(([x, y]) => new Vector3(x, y, 0)), tessellation: 48, sideOrientation: Mesh.DOUBLESIDE }, scene);
  foot.material = iron(scene);
  foot.parent = root;
  foot.isPickable = false;
  const desk = new TransformNode('machine-desk', scene);
  desk.parent = root;
  desk.position.y = TOP;
  desk.rotation.x = -TILT;
  const slab = MeshBuilder.CreateBox('machine-slab', { width: 0.94, depth: 0.36, height: 0.03 }, scene);
  slab.parent = desk;
  slab.material = iron(scene);
  slab.isPickable = false;
  const trim = MeshBuilder.CreateBox('machine-trim', { width: 0.96, depth: 0.38, height: 0.012 }, scene);
  trim.parent = desk;
  trim.position.y = -0.012;
  trim.material = brass(scene);
  trim.isPickable = false;

  // The tracks, drawn as light: from the middle out to the handle, amber for plus and blue for minus.
  const tracks = createSolids(scene, 'tracks', cellSource(scene, 'tracks'), 6);
  tracks.mesh.parent = desk;
  const dials = [];
  ['size dial', 'colour dial'].forEach((name, i) => {
    const z = i === 0 ? 0.08 : -0.08;
    const label = makeLabel(scene, name, { w: 0.2, h: 0.045, size: 0.8, px: 256, color: MIST });
    label.mesh.parent = desk;
    label.mesh.position.set(-TRACK + 0.02, 0.0165, z + 0.05);
    label.mesh.rotation.x = Math.PI / 2;
    const handle = MeshBuilder.CreateLathe(`dial-${i}-handle`, { shape: [[0, 0.07], [0.02, 0.068], [0.026, 0.055], [0.022, 0.03], [0.03, 0.012], [0.03, 0], [0, 0]].map(([x, y]) => new Vector3(x, y, 0)), tessellation: 32, sideOrientation: Mesh.DOUBLESIDE }, scene);
    handle.parent = desk;
    handle.position.set(0, 0.016, z);
    handle.material = brass(scene);
    handle.metadata = { dial: i };
    const value = makeLabel(scene, '0.0', { w: 0.13, h: 0.055, size: 0.85, px: 256, color: PAPER });
    value.mesh.parent = desk;
    value.mesh.rotation.x = Math.PI / 2;
    const drag = new PointerDragBehavior({ dragAxis: new Vector3(1, 0, 0) });
    drag.useObjectOrientationForDragging = false;
    drag.moveAttached = false;
    drag.onDragObservable.add((e) => onDial(i, (Math.max(-TRACK, Math.min(TRACK, handle.position.x + e.delta.x)) / TRACK) * DIAL_MAX));
    handle.addBehavior(drag);
    dials.push({ handle, value, drag, z });
  });

  // The error column.
  const tube = new TransformNode('error', scene);
  tube.parent = root;
  tube.position.set(0.78, 0.62, 0.35);
  const glassMat = new PBRMaterial('error-glass', scene);
  glassMat.albedoColor = new Color3(0.6, 0.75, 1);
  glassMat.alpha = 0.14;
  glassMat.metallic = 0;
  glassMat.roughness = 0.05;
  const glass = MeshBuilder.CreateCylinder('error-glass', { diameter: 0.13, height: TUBE, tessellation: 40, cap: Mesh.CAP_END }, scene);
  glass.position.y = TUBE / 2;
  glass.material = glassMat;
  const caps = [0, TUBE].map((y) => {
    const c = MeshBuilder.CreateCylinder('error-cap', { diameter: 0.155, height: 0.025, tessellation: 40 }, scene);
    c.position.y = y;
    c.material = brass(scene);
    return c;
  });
  const post = MeshBuilder.CreateCylinder('error-post', { diameter: 0.03, height: 0.62 }, scene);
  post.position.y = -0.31;
  post.material = iron(scene);
  const base = MeshBuilder.CreateCylinder('error-base', { diameterBottom: 0.3, diameterTop: 0.26, height: 0.025, tessellation: 40 }, scene);
  base.position.y = -0.607;
  base.material = iron(scene);
  const fill = MeshBuilder.CreateCylinder('error-fill', { diameter: 0.108, height: 1, tessellation: 32 }, scene);
  fill.material = new ShaderMaterial('error-fill', scene, {
    vertexSource: 'precision highp float; attribute vec3 position, normal; uniform mat4 world, view, projection; varying vec3 vN, vV; varying float vY; void main() { vec4 p = view * world * vec4(position, 1.); vN = normalize(mat3(view) * normal); vV = -p.xyz; vY = position.y; gl_Position = projection * p; }',
    fragmentSource: 'precision highp float; varying vec3 vN, vV; varying float vY; void main() { float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(.75, .10, .10), vec3(1., .42, .34), f) * (.6 + .5 * (vY + .5)); gl_FragColor = vec4(c, 1.); }',
  }, { attributes: ['position', 'normal'], uniforms: ['world', 'view', 'projection'] });
  const best = MeshBuilder.CreateTorus('error-best', { diameter: 0.15, thickness: 0.01, tessellation: 40 }, scene);
  const bestMat = new PBRMaterial('error-best', scene);
  bestMat.albedoColor = new Color3(0.1, 0.5, 0.25);
  bestMat.emissiveColor = new Color3(0.1, 0.65, 0.28);
  bestMat.metallic = 0;
  best.material = bestMat;
  const name = makeLabel(scene, 'error', { w: 0.26, h: 0.08, size: 0.8, color: '#ff9a8f' });
  name.mesh.position.y = TUBE + 0.085;
  for (const m of [glass, ...caps, post, base, fill, best, name.mesh]) {
    m.parent = tube;
    m.isPickable = false;
  }

  const p = new Vector3();
  let level = 0;
  let levelTo = 0;
  return {
    root,
    handles: dials.map((d) => d.handle),
    meshes: [slab, foot, ...dials.map((d) => d.handle)],
    /** Moves the handles to the dials' values and fills the column. */
    show({ w, loss, showError, bestLoss = null }) {
      dials.forEach((d, i) => {
        const x = (w[i] / DIAL_MAX) * TRACK;
        d.handle.position.x = x;
        d.value.set(w[i].toFixed(1).replace('-', '−'), w[i] >= 0 ? '#ffd27a' : '#9cc0ff');
        d.value.mesh.position.set(TRACK + 0.1, 0.017, d.z);
        p.set(0, 0.0165, d.z);
        tracks.place(i * 2, p, [TRACK * 2 + 0.04, 0.004, 0.012]);
        tracks.paint(i * 2, [0.2, 0.27, 0.42], 0.4);
        p.set(x / 2, 0.018, d.z);
        tracks.place(i * 2 + 1, p, [Math.max(0.002, Math.abs(x)), 0.005, 0.016]);
        tracks.paint(i * 2 + 1, rgb(w[i] >= 0 ? PLUS : MINUS), 1);
        p.set(0, 0.0175, d.z);
        tracks.place(4 + i, p, [0.004, 0.005, 0.034]);
        tracks.paint(4 + i, rgb(PAPER), 0.6);
      });
      tracks.count(6);
      tracks.flush();
      tube.setEnabled(showError);
      levelTo = errorFill(loss) * TUBE;
      name.set(`error ${loss.toFixed(2)}`);
      best.setEnabled(bestLoss != null);
      if (bestLoss != null) best.position.y = errorFill(bestLoss) * TUBE + 0.012;
    },
    tick(dt) {
      level += (levelTo - level) * Math.min(1, dt * 10);
      const h = Math.max(0.005, level);
      fill.scaling.y = h;
      fill.position.y = h / 2 + 0.012;
    },
    /** Where a grabbing hand puts a dial, from its place in the world. */
    dialFromHand(i, world) {
      return (Math.max(-TRACK, Math.min(TRACK, world.x - root.position.x)) / TRACK) * DIAL_MAX;
    },
    setEnabled(on) {
      root.setEnabled(on);
      tracks.setEnabled(on);
    },
    /** Stops the orbit camera turning while a handle is dragged. */
    onDragging(cb) {
      for (const d of dials) {
        d.drag.onDragStartObservable.add(() => cb(true));
        d.drag.onDragEndObservable.add(() => cb(false));
      }
    },
  };
}
export const GOLD = AMBER;

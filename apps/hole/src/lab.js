// The beam table: a model of the hole over the rail, seen from above, to shoot light past. Point at the table to aim.
// From where you hover you couldn't see a beam bend (the light you'd see it by bends the same way), so this is a map:
// Schwarzschild's r and angle drawn flat, the beams timed by a far clock.
import { Color3, Matrix, Mesh, MeshBuilder, PointerEventTypes, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { createSoftLines } from '@vrtor/xr-shell';
import { R_ISCO, R_PHOTON, beam, deflection } from './schwarzschild.js';

/** Metres per rs, the table's radius and where the beams start, in rs. */
const SCALE = 0.031;
const RIM = 11.5;
const START = 10;
/** A beam crosses the table in about this long (s); near the horizon a far clock sees it slow and stop. */
const SECONDS = 2.6;
const MAX_BEAMS = 14;

const glowing = (scene, name, hex, alpha = 1) => {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveColor = Color3.FromHexString(hex);
  m.alpha = alpha;
  return m;
};

export function createLab(scene, onFire) {
  const root = new TransformNode('lab', scene);
  root.position.set(0, 1.04, 0.8);
  root.rotation.x = -0.42;
  const parts = [];
  const keep = (m, pickable = false) => {
    m.parent = root;
    m.isPickable = pickable;
    m.renderingGroupId = 1;
    parts.push(m);
    return m;
  };
  const top = keep(MeshBuilder.CreateDisc('beam-table', { radius: RIM * SCALE, tessellation: 96, sideOrientation: Mesh.DOUBLESIDE }, scene), true);
  top.rotation.x = Math.PI / 2;
  const glass = glowing(scene, 'glass', '#0a0e18', 0.82);
  top.material = glass;
  const ring = (r, hex, thickness = 0.0022) => {
    const t = keep(MeshBuilder.CreateTorus('ring', { diameter: r * SCALE * 2, thickness, tessellation: 96 }, scene));
    t.position.y = 0.002;
    t.material = glowing(scene, `ring-${r}`, hex);
    return t;
  };
  ring(RIM, '#c98518', 0.008);
  ring(R_ISCO, '#1a8fb8');
  ring(R_PHOTON, '#e08a18');
  const hole = keep(MeshBuilder.CreateSphere('model-hole', { diameter: 2 * SCALE, segments: 24 }, scene));
  hole.material = glowing(scene, 'black', '#000000');
  const rim = keep(MeshBuilder.CreateSphere('model-rim', { diameter: 2 * SCALE + 0.003, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene));
  rim.material = glowing(scene, 'rim', '#6b7280');
  const lamp = keep(MeshBuilder.CreateSphere('lamp', { diameter: 0.018, segments: 12 }, scene));
  lamp.position.set(-START * SCALE, 0.006, 0);
  lamp.material = glowing(scene, 'lamp', '#ffffff');
  const pulse = MeshBuilder.CreateSphere('pulse', { diameter: 0.012, segments: 10 }, scene);
  keep(pulse).setEnabled(false);
  pulse.material = glowing(scene, 'pulse-mat', '#ffffff');
  const gold = glowing(scene, 'away', '#ffd27a'), red = glowing(scene, 'caught', '#ff4a3a');
  const aimLine = { mesh: null };

  let aim = 4;
  let beams = [];
  let last = null;

  function drawAim() {
    // Straight on, as light would go with no hole there.
    const pts = [];
    const tilt = Math.asin(Math.max(-0.999, Math.min(0.999, aim / START)));
    for (let i = 0; i <= 24; i++) {
      const d = (i / 24) * 2 * START * Math.cos(tilt);
      pts.push(new Vector3((-START + d * Math.cos(tilt)) * SCALE, 0.003, d * Math.sin(tilt) * SCALE));
    }
    aimLine.mesh?.dispose();
    const dashes = Array.from({ length: 40 }, (_, i) => [0, 0.5].map((e) => Vector3.Lerp(pts[0], pts[24], (i + e) / 40)));
    aimLine.mesh = keep(createSoftLines(scene, 'aim', dashes, { color: Color3.FromHexString('#8fa0b8') }).mesh);
    parts.splice(parts.indexOf(aimLine.mesh), 1);
  }

  function fire(b = aim, quiet = false) {
    const side = b < 0 ? -1 : 1;
    const path = beam(START, Math.max(0.02, Math.abs(b)), { reach: RIM });
    // Every few hundredths of an rs is plenty.
    const pts = [], ts = [];
    let prev = null;
    for (const p of path.points) {
      const v = new Vector3(p.x * SCALE, 0.006, side * p.y * SCALE);
      if (prev && Vector3.Distance(v, prev) < 0.004 && p !== path.points.at(-1)) continue;
      pts.push(v);
      ts.push(p.t);
      prev = v;
    }
    const tube = keep(MeshBuilder.CreateTube('beam', { path: pts, radius: 0.0019, tessellation: 6 }, scene));
    parts.splice(parts.indexOf(tube), 1);
    tube.material = path.end === 'caught' ? red : gold;
    const total = tube.getTotalIndices();
    tube.subMeshes[0].indexCount = 0;
    beams.push({ tube, total, pts, ts, t: 0, speed: 22 / SECONDS, done: false });
    if (beams.length > MAX_BEAMS) beams.shift().tube.dispose();
    const bend = path.end === 'away' ? deflection(Math.abs(b)) : null;
    last = { b: Math.abs(b), end: path.end, bend };
    if (!quiet) onFire?.(last);
    return last;
  }

  scene.onPointerObservable.add((info) => {
    const hit = info.pickInfo;
    if (!root.isEnabled() || !hit?.hit || hit.pickedMesh !== top) return;
    const p = Vector3.TransformCoordinates(hit.pickedPoint, Matrix.Invert(root.computeWorldMatrix(true)));
    const x = p.x / SCALE + START, z = p.z / SCALE;
    if (x < 0.3) return;
    aim = Math.max(-9.5, Math.min(9.5, (START * z) / Math.hypot(x, z)));
    drawAim();
    fire();
  }, PointerEventTypes.POINTERTAP);

  root.setEnabled(false);
  drawAim();
  return {
    root,
    fire,
    get last() { return last; },
    /** Nine beams at once, from a near miss to a wide one. */
    fan() {
      for (const b of [1.4, 2.2, 2.55, 2.61, 2.75, 3.2, 4.2, 6, 8]) fire(b, true);
      last = null;
    },
    clear() {
      for (const b of beams) b.tube.dispose();
      beams = [];
      last = null;
      pulse.setEnabled(false);
    },
    show(on) {
      root.setEnabled(on);
    },
    update(dt) {
      if (!root.isEnabled()) return;
      let lead = null;
      for (const b of beams) {
        if (b.done) continue;
        b.t += dt * b.speed;
        let i = b.at ?? 0;
        while (i < b.ts.length - 1 && b.ts[i + 1] <= b.t) i++;
        b.at = i;
        b.tube.subMeshes[0].indexCount = Math.floor((b.total * i) / (b.pts.length - 1) / 36) * 36;
        lead = b.pts[i];
        if (i >= b.ts.length - 1) {
          b.done = true;
          b.tube.subMeshes[0].indexCount = b.total;
        }
      }
      pulse.setEnabled(!!lead);
      if (lead) pulse.position.copyFrom(lead);
    },
  };
}

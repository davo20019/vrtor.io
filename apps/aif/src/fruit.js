// Real-size fruit. An apple is a lathe-turned outline with a dip at each end and a stalk; its red is
// streaked and turns yellow round the stalk. An orange is a ball with pitted peel and a green button.
// Each mesh carries its fruit in metadata, so a click or a grab finds it.
import { Mesh, MeshBuilder, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { skinColor } from './data.js';
import { drawn, pbr } from './lab.js';

const lin = (c) => c.map((v) => v ** 2.2);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const bump = (x, w) => Math.exp(-((x / w) ** 2));
const wave = (a, b) => Math.sin(a * 12.9 + b * 4.1) * 0.5 + Math.sin(a * 31.7 - b * 2.3) * 0.3 + Math.sin(a * 57.1 + b * 7.7) * 0.2;

/** A ball of `rows` by `cols`, shaped by at(a, b) => [radius out, height], painted by paint(a, b) => rgb. a: 0 top .. pi bottom. */
function turned(scene, name, rows, cols, at, paint) {
  const pos = [];
  const col = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= rows; j++) {
    const a = (j / rows) * Math.PI;
    for (let i = 0; i <= cols; i++) {
      const b = (i / cols) * Math.PI * 2;
      const [x, y] = at(a, b);
      pos.push(Math.cos(b) * x, y, Math.sin(b) * x);
      col.push(...lin(paint(a, b)), 1);
      uv.push(i / cols, j / rows);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * (cols + 1) + i;
    idx.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
  }
  const nor = [];
  VertexData.ComputeNormals(pos, idx, nor);
  // The seam: both its sides get the same normal.
  for (let j = 0; j <= rows; j++) {
    const p = j * (cols + 1) * 3;
    const q = p + cols * 3;
    for (let c = 0; c < 3; c++) nor[p + c] = nor[q + c] = (nor[p + c] + nor[q + c]) / 2;
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.normals = nor;
  vd.colors = col;
  vd.uvs = uv;
  const m = new Mesh(name, scene);
  vd.applyToMesh(m);
  return m;
}
function tinted(mesh, c) {
  const n = mesh.getTotalVertices();
  const col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) col.set([...lin(c), 1], i * 4);
  mesh.setVerticesData(VertexBuffer.ColorKind, col);
  return mesh;
}

let mats = null;
function materials(scene) {
  if (mats) return mats;
  const apple = pbr(scene, 'apple', '#ffffff', { rough: 0.38 });
  apple.clearCoat.isEnabled = true;
  apple.clearCoat.intensity = 0.55;
  apple.clearCoat.roughness = 0.18;
  const orange = pbr(scene, 'orange', '#ffffff', { rough: 0.46 });
  orange.bumpTexture = drawn(scene, 'peel', 512, (ctx, n) => {
    ctx.fillStyle = '#999';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * n;
      const y = Math.random() * n;
      const r = 2 + Math.random() * 3.4;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { bump: 1.1 });
  orange.bumpTexture.uScale = 2;
  return (mats = { apple, orange });
}

export function makeFruit(scene, fruit, id) {
  const R = fruit.size / 200;
  const base = skinColor(fruit);
  const { apple, orange } = materials(scene);
  const turn = (fruit.size * 7.3 + fruit.hue) % 6.28;
  let body;
  let rest;
  if (fruit.kind === 'orange') {
    body = turned(scene, `fruit-${id}`, 28, 40, (a) => [R * Math.sin(a), R * (0.95 * Math.cos(a) - 0.05 * bump(a, 0.16))], (a, b) => {
      const c = mix(base, base.map((v) => v * 0.86), 0.5 + 0.5 * wave(b, a * 3));
      return mix(c, [0.28, 0.36, 0.1], 0.9 * bump(a, 0.085));
    });
    body.material = orange;
    rest = R * 0.95;
  } else {
    const pale = fruit.kind === 'green' ? [0.86, 0.88, 0.42] : [0.9, 0.72, 0.28];
    const skin = turned(scene, `fruit-${id}`, 32, 44, (a, b) => {
      const lobes = 1 + 0.022 * Math.cos(5 * b) * Math.max(0, -Math.cos(a)) ** 2;
      return [R * Math.sin(a) * (1 + 0.07 * Math.cos(a)) * lobes, R * (0.92 * Math.cos(a) - 0.44 * bump(a, 0.4) + 0.17 * bump(Math.PI - a, 0.3))];
    }, (a, b) => {
      const streak = Math.max(0, wave(b, 0)) * (0.35 + 0.65 * Math.abs(Math.cos(a)));
      const c = mix(base, mix(base, pale, 0.45), fruit.kind === 'green' ? streak * 0.4 : streak * 0.55);
      return mix(mix(c, pale, 0.75 * bump(a, 0.34)), [0.3, 0.24, 0.1], 0.8 * bump(a, 0.1) + 0.8 * bump(Math.PI - a, 0.1));
    });
    const path = Array.from({ length: 6 }, (_, i) => new Vector3(Math.sin(i * 0.22) * R * 0.14, R * (0.44 + i * 0.1), 0));
    const stalk = tinted(MeshBuilder.CreateTube('stalk', { path, radiusFunction: (i) => 0.0016 + i * 0.00025, tessellation: 7, cap: Mesh.CAP_END }, scene), [0.27, 0.17, 0.09]);
    body = Mesh.MergeMeshes([skin, stalk], true, true);
    body.name = `fruit-${id}`;
    body.material = apple;
    rest = R * 0.83;
  }
  body.rotation.y = turn;
  body.metadata = { fruit: id };
  return {
    id,
    fruit,
    root: body,
    meshes: [body],
    turn,
    radius: rest,
    /** Where it sits when it's not being held (a spot on the table, or in a basket). */
    home: new Vector3(),
    /** Its label once sorted: 'apple', 'orange', or null. */
    label: null,
    highlight(on) {
      body.renderOverlay = on;
      body.overlayColor.set(1, 0.85, 0.45);
      body.overlayAlpha = 0.28;
    },
  };
}

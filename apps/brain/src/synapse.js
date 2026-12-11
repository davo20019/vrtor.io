// One synapse: the two cells that meet at it, everything round them, and the microscope's pictures.
import { TransformNode } from '@babylonjs/core';
import { loadPack, tileMesh, unpack } from './load.js';
import { createCellMaterial, createTable } from './shaders.js';
import { createSlicer } from './slicer.js';

export async function createSynapse(scene, parent) {
  const root = new TransformNode('synapse', scene);
  root.parent = parent;
  root.setEnabled(false);
  const pack = await loadPack('synapse/mesh.bin'), head = pack.head;
  const table = createTable(scene);
  const mat = createCellMaterial(scene, table, { fog: 0.05, least: 0, alongScale: 0.01, tail: [0.15, 0.9] });
  table.color(1, '#8db8ea');
  table.color(2, '#f2bb6c');
  for (let i = 3; i < 256; i++) {
    const a = (i * 0.618) % 1, b = (i * 0.381) % 1;
    const c = [0.42 + a * 0.16, 0.38 + b * 0.16, 0.48 + ((a + b) % 1) * 0.16];
    table.color(i, `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`);
  }
  const meshes = {};
  for (const [name, t] of Object.entries(head.meshes)) {
    t.hi ??= t.lo.map((v) => v + t.s);
    meshes[name] = tileMesh(scene, `syn ${name}`, t, unpack(pack, t), mat, root);
  }
  meshes.rest.setEnabled(false);
  const [hx, hy] = head.half;
  const slicer = createSlicer(scene, root, { zs: head.zs, name: (i) => `synapse/em/${String(i).padStart(3, '0')}.avif`, box: [0, 0, hx * 2, hy * 2], px: [1200, 1000], bright: 0.5 });
  slicer.k = 0.9;
  let t = -1;
  const p = mat.pulses;
  return {
    root, mat, table, meshes, slicer, half: head.half,
    fire() { t = 0; },
    update(dt) {
      for (let i = 0; i < 24; i += 4) { p[i] = -99; p[i + 1] = p[i + 2] = -900; p[i + 3] = 0; }
      if (t >= 0) {
        t += dt;
        p[0] = 2; p[1] = Math.max(-800, 4 - t * 3);
        p[4] = 1; p[6] = t > 1.75 ? (t - 1.75) * 2.2 : -900;
        if (t > 7) t = -1;
      }
      table.flush();
    },
  };
}

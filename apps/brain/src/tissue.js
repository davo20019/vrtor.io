// The sample: real cells at three levels of detail, every cell body as a soft dot, and what's done with them:
// finding the one you point at, lifting one out, sending a signal along it.
import { Buffer, Mesh, MeshBuilder, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import { loadJson, loadPack, tileMesh, unpack, url } from './load.js';
import { createCellMaterial, createSpotMaterial, createTable } from './shaders.js';

/** Colours: the neurons that excite by how deep they lie, and the rest by kind. */
const LAYER = ['#e8a36a', '#f0c98c', '#f3c583', '#efa868', '#ea8d60', '#e0726a', '#c8688a', '#a878b8'];
export const KINDS = {
  pyramidal: { name: 'Pyramidal neuron', color: '#efa868' },
  spiny: { name: 'Spiny neuron', color: '#cf7f9a' },
  interneuron: { name: 'Interneuron', color: '#5fc9ae' },
  astrocyte: { name: 'Astrocyte', color: '#7f86bd' },
  microglia: { name: 'Microglia or OPC', color: '#c9d27c' },
  oligo: { name: 'Oligodendrocyte', color: '#86aebf' },
  vessel: { name: 'Blood vessel', color: '#c24a40' },
};
const DOTS = ['#f0a868', '#5fc9ae', '#8a96dd', '#c9d27c', '#7fa6b8', '#d0524a', '#999999'];
const VESSEL = 255;
/** Which tiles are drawn how (um from your eye). */
const MID_WITHIN = 85, NEAR_WITHIN = 16;

const gap = (v, lo, hi) => Math.max(lo - v, 0, v - hi);

export async function createTissue(scene, parent, progress) {
  const engine = scene.getEngine();
  const root = new TransformNode('tissue', scene);
  root.parent = parent;
  const table = createTable(scene);
  const mat = createCellMaterial(scene, table, { fog: 0.09 });
  const [cells, sample, farPack, bodies] = await Promise.all([
    loadJson('cells/cells.json'), loadJson('cells/sample.json'),
    loadPack('cells/far.bin', (got, total) => progress?.(total ? `${Math.round((got / total) * 100)}%` : `${(got / 1e6).toFixed(1)} MB`)),
    loadBodies(),
  ]);
  const byId = new Map(cells.map((c) => [c.id, c]));
  const colorOf = (c) => (c.kind === 'pyramidal' ? LAYER[c.layer] : KINDS[c.kind].color);
  for (const c of cells) table.color(c.id, colorOf(c));
  table.color(VESSEL, KINDS.vessel.color);
  table.color(0, '#ffffff');

  async function loadBodies() {
    const res = await fetch(url('cells/bodies.bin'));
    let raw = new Uint8Array(await res.arrayBuffer());
    if (raw[0] === 0x1f) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const n = new DataView(raw.buffer).getUint32(0, true);
    const at = new Int16Array(raw.buffer, 4, n * 3), kind = new Uint8Array(raw.buffer, 4 + n * 6, n);
    const out = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = k < 3 ? at[i * 3 + k] / 8 : kind[i];
    return out;
  }

  // ---- every cell body
  const dots = MeshBuilder.CreatePlane('bodies', { size: 2 }, scene);
  dots.parent = root;
  dots.isPickable = false;
  dots.alwaysSelectAsActiveMesh = true;
  dots.material = createSpotMaterial(scene, DOTS, { size: 6.5, fog: 0.06, hide: [4, 8], strength: 0.16 });
  dots.setVerticesBuffer(new Buffer(engine, bodies, false, 4, false, true).createVertexBuffer('spot', 0, 4));
  dots.forcedInstanceCount = bodies.length / 4;

  // ---- the tiles
  const tiers = { far: [], mid: null, near: null };
  const key = (q) => `${q[0]},${q[1]}`;
  let packs = { far: farPack };
  for (const t of farPack.head.tiles) {
    const u = unpack(farPack, t), mesh = tileMesh(scene, `far ${key(t.q)}`, t, u, mat, root);
    tiers.far.push({ t, mesh });
  }
  const FAR = farPack.head.tile;

  // For finding the cell you point at: some of each tile's points.
  const points = { xyz: [], cell: [] };
  const kept = new Map();      // mid tiles' vertices and triangles, for lifting a cell out
  async function loadMore() {
    for (const name of ['mid', 'near']) {
      const pack = await loadPack(`cells/${name}.bin`);
      const list = [];
      let slice = performance.now();
      for (const t of pack.head.tiles) {
        const u = unpack(pack, t), mesh = tileMesh(scene, `${name} ${key(t.q)}`, t, u, mat, root);
        mesh.setEnabled(false);
        list.push({ t, mesh });
        if (name === 'mid') {
          kept.set(key(t.q), { t, ...u });
          const at = new Uint16Array(u.verts.buffer);
          for (let i = 0; i < t.nv; i += 7) {
            const c = u.verts[i * 16 + 11];
            if (c === VESSEL) continue;
            for (let k = 0; k < 3; k++) points.xyz.push(t.lo[k] + (at[i * 8 + k] / 65535) * t.s);
            points.cell.push(c);
          }
        }
        // Not all in one go: the picture keeps moving.
        if (performance.now() - slice > 8) {
          await new Promise((r) => setTimeout(r, 16));
          slice = performance.now();
        }
      }
      if (name === 'mid') { points.xyz = new Float32Array(points.xyz); points.cell = new Uint8Array(points.cell); }
      tiers[name] = new Map(list.map((m) => [key(m.t.q), m]));
      last.x = 1e9;
    }
  }

  const last = new Vector3(1e9, 0, 0);
  let fine = 1, whole = true;
  const midOf = new Map();
  /** Shows the right tiles for an eye at `p` (um). `all`: the whole sample is in view, so only the coarsest. */
  function detail(p, { all = false, reach = 620 } = {}) {
    if (all !== whole) last.x = 1e9;
    whole = all;
    if (Vector3.DistanceSquared(p, last) < 9) return;
    last.copyFrom(p);
    const near = NEAR_WITHIN * fine, mid = MID_WITHIN * fine;
    const wanted = new Set(), wantedNear = new Set();
    for (const f of tiers.far) {
      const [a, b] = f.t.q;
      const d = Math.max(gap(p.x, a * FAR, (a + 1) * FAR), gap(p.y, b * FAR, (b + 1) * FAR));
      const split = !all && tiers.mid && d < mid;
      f.mesh.setEnabled(all || (!split && d < reach));
      if (!split) continue;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const q = `${a * 4 + i},${b * 4 + j}`, x = (a * 4 + i) * 75, y = (b * 4 + j) * 75;
        const dn = Math.hypot(gap(p.x, x, x + 75), gap(p.y, y, y + 75));
        (tiers.near?.has(q) && dn < near ? wantedNear : wanted).add(q);
      }
    }
    if (tiers.mid) for (const [q, m] of tiers.mid) m.mesh.setEnabled(wanted.has(q));
    if (tiers.near) for (const [q, m] of tiers.near) m.mesh.setEnabled(wantedNear.has(q));
  }

  /** The cell a ray (um) points at: the nearest with a point within `slack` (um) plus `cone` times the distance. */
  function find(o, d, { reach = 500, slack = 1.2, cone = 0.012 } = {}) {
    const { xyz, cell } = points;
    let best = null, bestT = reach;
    for (let i = 0, j = 0; i < cell.length; i++, j += 3) {
      const x = xyz[j] - o.x, y = xyz[j + 1] - o.y, z = xyz[j + 2] - o.z;
      const t = x * d.x + y * d.y + z * d.z;
      if (t < 1 || t > bestT) continue;
      const r = slack + cone * t;
      if (x * x + y * y + z * z - t * t < r * r && !hidden.has(cell[i])) { bestT = t; best = cell[i]; }
    }
    return best ? { cell: byId.get(best), at: bestT } : null;
  }

  // ---- one cell by itself
  const hidden = new Set();
  function lift(c, parentNode) {
    const pos = [], nor = [], along = [], tag = [], idx = [];
    for (const { t, verts, index } of kept.values()) {
      if (t.lo[0] > c.box[1][0] || t.hi[0] < c.box[0][0] || t.lo[1] > c.box[1][1] || t.hi[1] < c.box[0][1]) continue;
      const at = new Uint16Array(verts.buffer), n8 = new Int8Array(verts.buffer), map = new Map();
      for (let i = 0; i < index.length; i += 3) {
        if (verts[index[i] * 16 + 11] !== c.id) continue;
        for (let k = 0; k < 3; k++) {
          const v = index[i + k];
          let w = map.get(v);
          if (w === undefined) {
            w = pos.length / 3;
            map.set(v, w);
            for (let a = 0; a < 3; a++) { pos.push(t.lo[a] + (at[v * 8 + a] / 65535) * t.s - c.at[a]); nor.push(n8[v * 16 + 8 + a] / 127); }
            along.push(at[v * 8 + 3] / 65535);
            tag.push(0, verts[v * 16 + 12], verts[v * 16 + 13]);
          }
          idx.push(w);
        }
      }
    }
    if (!idx.length) return null;
    const mesh = new Mesh('lifted', scene, parentNode);
    mesh.setVerticesData('position', new Float32Array(pos));
    mesh.setVerticesData('normal', new Float32Array(nor));
    mesh.setVerticesData('along', new Float32Array(along), false, 1);
    mesh.setVerticesData('tag', new Float32Array(tag), false, 3);
    mesh.setIndices(idx);
    mesh.isPickable = false;
    table.color(0, colorOf(c));
    return mesh;
  }
  function hide(c, on) {
    if (on) hidden.add(c.id); else hidden.delete(c.id);
    table.show(c.id, !on);
  }

  // ---- its synapses
  let syn = null;
  async function synapsesOf(c) {
    syn ??= (async () => {
      let raw = new Uint8Array(await (await fetch(url('cells/synapses.bin'))).arrayBuffer());
      if (raw[0] === 0x1f) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const n = new Uint32Array(raw.buffer, 0, 256), at = new Int16Array(raw.buffer, 1024), first = new Uint32Array(257);
      for (let i = 0; i < 256; i++) first[i + 1] = first[i] + n[i];
      return { at, first };
    })();
    const { at, first } = await syn, a = first[c.id], n = first[c.id + 1] - a;
    if (!n) return null;
    const out = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = at[(a + i) * 3 + k] / 8 - c.at[k];
    return out;
  }

  // ---- signals
  const running = [];
  /** A signal on cell `c`: in along the branches, the cell body answers, and out along the axon. */
  function signal(c, id = c.id, { slow = 1 } = {}) {
    if (running.some((r) => r.id === id) || running.length >= 6) return;
    running.push({ id, t: 0, far: Math.min(420, c.reach ?? 200), slow });
  }
  function runSignals(dt, material = mat) {
    const p = material.pulses;
    for (let i = 0; i < 24; i += 4) { p[i] = -99; p[i + 1] = p[i + 2] = -900; p[i + 3] = 0; }
    for (let i = running.length - 1; i >= 0; i--) {
      const r = running[i];
      r.t += dt / r.slow;
      const speed = 80, back = r.far / speed, s = r.t - back;
      const a = r.far - r.t * speed, b = (s - 0.25) * speed;
      p[i * 4] = r.id;
      p[i * 4 + 1] = Math.max(-800, a);
      p[i * 4 + 2] = b > 0 ? b : -900;
      p[i * 4 + 3] = s > -0.1 ? Math.min(1, (s + 0.1) * 8) * Math.exp(-Math.max(0, s - 0.1) * 2.2) : 0;
      if (b > 1000) running.splice(i, 1);
    }
  }

  return {
    root, mat, table, cells, byId, sample, dots, tiers, find, lift, hide, synapsesOf, signal, runSignals, running, detail, loadMore, colorOf, points,
    get ready() { return !!tiers.mid; },
    set fine(k) { if (Math.abs(k - fine) > 0.04) { fine = k; last.x = 1e9; } },
    get fine() { return fine; },
    layerAt(x, y) {
      const i = Math.round((x - sample.x) / sample.step), j = Math.round((y - sample.y) / sample.step);
      return i >= 0 && j >= 0 && i < sample.w && j < sample.h ? sample.grid[j * sample.w + i] : 0;
    },
    /** One cell bright, the rest dim; or null. */
    focus(id) {
      for (const c of cells) table.bright(c.id, id === null || id === undefined ? 1 : c.id === id ? 1.35 : 0.42);
      table.bright(VESSEL, id === null || id === undefined ? 1 : 0.42);
      table.bright(0, 1.2);
    },
  };
}

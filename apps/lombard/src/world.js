// The block as built from the survey and the photos (assets-src/lombard), unpacked onto the graphics card: a few hundred
// pieces by material and place, the flower beds as one bush drawn thousands of times, and the floor you can walk on.
import { Buffer, Color3, Color4, CreateBox, CreatePlane, CreateSphere, DynamicTexture, Mesh, Scene, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { FAR, createMaterials, sun, air } from './shade.js';

export const V = (x, y, z) => new Vector3(x, y, z);
const BASE = import.meta.env.BASE_URL, NEAR_PLANTS = 13;

async function bytes(url, onPart) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const total = Number(r.headers.get('content-length')) || 15e6, reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onPart(Math.min(1, n / total)); }
  const zip = new Blob(parts), head = new Uint8Array(await zip.slice(0, 2).arrayBuffer());
  // Some servers unzip .gz files on the way; only do it here if it still is one.
  return head[0] === 0x1f && head[1] === 0x8b ? new Response(zip.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : zip.arrayBuffer();
}

export async function buildWorld(engine, onProgress) {
  const scene = new Scene(engine); scene.skipPointerMovePicking = true; scene.clearColor = new Color4(0.6, 0.7, 0.82, 1); scene.autoClear = true;
  // The sky (0), the street with its logarithmic depth (1), then what is on you: cards, hands, pointers (2).
  scene.onNewMeshAddedObservable.add((m) => { if (m.renderingGroupId === 0 && m.name !== 'sky') m.renderingGroupId = 2; });
  scene.setRenderingAutoClearDepthStencil(1, true); scene.setRenderingAutoClearDepthStencil(2, true);
  const [meta, protos, tw, raw] = await Promise.all([fetch(`${BASE}data/block.json`).then((r) => r.json()), fetch(`${BASE}data/plants.json`).then((r) => r.json()), fetch(`${BASE}data/twigs.bin`).then((r) => r.arrayBuffer()).then((b) => new Float32Array(b)), bytes(`${BASE}data/block.bin.gz`, (p) => onProgress(p * 0.9))]);
  sun.set(...meta.sun); const mats = createMaterials(scene, BASE), meshes = [];
  const own = (m) => { m.renderingGroupId = 1; m.isPickable = false; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; meshes.push(m); return m; };
  for (const p of meta.patches) {
    const m = new Mesh(`${p.m}-${p.at}`, scene), vb = new Uint8Array(raw, p.at, p.v * 24), ib = p.b ? new Uint32Array(raw, p.at + p.v * 24, p.i) : new Uint16Array(raw, p.at + p.v * 24, p.i), buf = new Buffer(engine, vb, false, 24, false, false, true);
    const add = (kind, off, size, type, normalized) => m.setVerticesBuffer(new VertexBuffer(engine, buf, kind, { stride: 24, offset: off, size, type, normalized, useBytes: true }));
    add('position', 0, 3, VertexBuffer.UNSIGNED_SHORT, true); add('normal', 8, 4, VertexBuffer.BYTE, true); add('uv', 12, 2, VertexBuffer.FLOAT, false); add('color', 20, 4, VertexBuffer.UNSIGNED_BYTE, true);
    m.setIndices(ib, p.v); m.position.set(...p.o); m.scaling.set(...p.s); m.computeWorldMatrix(true); m.setBoundingInfo(new (m.getBoundingInfo().constructor)(V(0, 0, 0), V(1, 1, 1), m.getWorldMatrix())); m.material = mats.get(p.m); own(m);
  }
  const water = new Mesh('water', scene), wd = new VertexData(), N = 40, S = 44000; wd.positions = []; wd.indices = []; wd.normals = []; wd.colors = []; wd.uvs = [];
  // Rings, closer together near the city, so the per-vertex depth stays true.
  for (let i = 0; i <= N; i++) for (let j = 0; j < 48; j++) { const r = 300 * (S / 300) ** (i / N), a = (j / 48) * Math.PI * 2; wd.positions.push(Math.cos(a) * r, 0, Math.sin(a) * r); wd.normals.push(0, 1, 0); wd.colors.push(1, 1, 1, 1); wd.uvs.push(0, 0); if (i < N) { const k = i * 48 + j, n = i * 48 + ((j + 1) % 48); wd.indices.push(k, n, n + 48, k, n + 48, k + 48); } }
  wd.applyToMesh(water); water.material = mats.get('water'); water.material.backFaceCulling = false; own(water);
  const dome = CreateSphere('sky', { diameter: 2, segments: 16 }, scene); dome.material = mats.sky; dome.isPickable = false; dome.alwaysSelectAsActiveMesh = true; dome.renderingGroupId = 0;

  // Flower beds: near bushes with every leaf and floret, far ones a tenth of that, sorted again as you walk.
  const sets = protos.filter((p) => p.part !== 'sprig').map((p) => {
    const m = new Mesh(`plant-${p.part}-${p.k}-${p.far ?? 0}`, scene), d = new VertexData(), n = p.p.length / 3; d.positions = p.p; d.normals = p.n; d.indices = p.i; d.applyToMesh(m);
    const c = new Float32Array(n * 4); for (let i = 0; i < n; i++) { c.set(p.c.slice(i * 3, i * 3 + 3), i * 4); c[i * 4 + 3] = 1; } m.setVerticesData('color', c, false, 4);
    const nn = new Float32Array(n * 4); for (let i = 0; i < n; i++) nn.set(p.n.slice(i * 3, i * 3 + 3), i * 4); m.setVerticesData('normal', nn, false, 4);
    const buf = new Buffer(engine, new Float32Array(meta.inst.length * 8), true, 8, false, true); m.setVerticesBuffer(buf.createVertexBuffer('place', 0, 4)); m.setVerticesBuffer(buf.createVertexBuffer('look', 4, 4));
    m.material = mats.get(p.part === 'petal' ? 'flower' : 'bush'); m.alwaysSelectAsActiveMesh = true; own(m); return { ...p, m, buf, data: new Float32Array(meta.inst.length * 8) };
  });
  const six = (v) => Math.max(0, Math.min(63, Math.round(v * 63))); let last = null;
  // Sprigs of leaves over hedges and crowns, near by only, picked from two-metre squares: past that the painted leaves do.
  const sp = protos.find((p) => p.part === 'sprig'), MAX = 5200, SPRIG = 16, cells = new Map(), sm = new Mesh('sprigs', scene), sd = new VertexData(); sd.positions = sp.p; sd.indices = sp.i; sd.applyToMesh(sm);
  const four = (a, last4) => { const n = a.length / 3, o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o.set(a.slice(i * 3, i * 3 + 3), i * 4); o[i * 4 + 3] = last4; } return o; }; sm.setVerticesData('color', four(sp.c, 1), false, 4); sm.setVerticesData('normal', four(sp.n, 0), false, 4);
  const sa = new Float32Array(MAX * 11), sb = new Buffer(engine, sa, true, 11, false, true); sm.setVerticesBuffer(sb.createVertexBuffer('place', 0, 4)); sm.setVerticesBuffer(sb.createVertexBuffer('look', 4, 4)); sm.setVerticesBuffer(sb.createVertexBuffer('facing', 8, 3)); sm.material = mats.get('sprig'); sm.alwaysSelectAsActiveMesh = true; own(sm);
  for (let i = 0; i < tw.length; i += 12) { const k = `${Math.floor(tw[i] / 2)},${Math.floor(tw[i + 2] / 2)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  const near = [...cells].map(([k, list]) => { const [x, z] = k.split(',').map((v) => v * 2 + 1); return { x, z, list }; });
  function sprigs(eye, dir) {
    let n = 0; const on = []; for (const c of near) { const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz); if (d < SPRIG && (d < 5 || dx * dir.x + dz * dir.z > d * 0.1)) on.push([d, c.list]); }
    on.sort((a, b) => a[0] - b[0]);
    for (const [, list] of on) for (const i of list) { if (n >= MAX) break; sa.set([tw[i], tw[i + 1], tw[i + 2], (i * 0.37) % 6.28, tw[i + 6], tw[i + 10], tw[i + 11], six(tw[i + 7]) + six(tw[i + 8]) * 64 + six(tw[i + 9]) * 4096, tw[i + 3], tw[i + 4], tw[i + 5]], n++ * 11); }
    sm.setEnabled(n > 0); if (n) { sb.updateDirectly(sa, 0, n); sm.forcedInstanceCount = n; }
  }
  function plants(eye, dir) {
    if (last && Vector3.DistanceSquared(last.e, eye) < 1.5 && Vector3.Dot(last.d, dir) > 0.94) return; last = { e: eye.clone(), d: dir.clone() }; sprigs(eye, dir);
    const count = sets.map(() => 0);
    for (const i of meta.inst) {
      const dx = i[0] - eye.x, dz = i[2] - eye.z, d = Math.hypot(dx, dz); if (d > 6 && (dx * dir.x + dz * dir.z) < d * 0.18) continue; // behind you
      sets.forEach((s, k) => { if (s.k !== i[5] || !!s.far !== d > NEAR_PLANTS || (s.part === 'petal' && i[9] < 0.5)) return; s.data.set([i[0], i[1], i[2], i[3], i[4], i[10], i[11], six(i[6]) + six(i[7]) * 64 + six(i[8]) * 4096], count[k]++ * 8); });
    }
    sets.forEach((s, k) => { s.m.setEnabled(count[k] > 0); if (count[k]) { s.buf.updateDirectly(s.data, 0, count[k]); s.m.forcedInstanceCount = count[k]; } });
  }

  // The floor: half-metre squares wherever the plan says street, drive, pavement or steps.
  const H = meta.heights, nz = H.y.length / H.nx, at = (i, j) => H.y[j * H.nx + i], img = await createImageBitmap(await (await fetch(`${BASE}data/walk.png`)).blob()), cv = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, img.width, img.height).data;
  const kind = (x, z) => { const u = Math.floor((x + 100) * 10), v = Math.floor((48 - z) * 10); return u < 0 || v < 0 || u >= img.width || v >= img.height ? 0 : Math.round(px[(v * img.width + u) * 4] / 80); };
  const height = (x, z) => { const u = (x - H.x0) / H.step, v = (z - H.z0) / H.step, i = Math.max(0, Math.min(H.nx - 2, Math.floor(u))), j = Math.max(0, Math.min(nz - 2, Math.floor(v))), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  const LIMIT = 88, open = (x, z) => Math.abs(x) < LIMIT && Math.abs(z) < 44 && kind(x, z) > 0, floors = [];
  for (let cx = -90; cx < 90; cx += 12) for (let cz = -48; cz < 48; cz += 12) {
    const p = [], ix = []; for (let x = cx; x < cx + 12; x += 0.5) for (let z = cz; z < cz + 12; z += 0.5) { if (!open(x + 0.25, z + 0.25)) continue; const k = p.length / 3; for (const [a, b] of [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]) p.push(x + a, height(x + a, z + b), z + b); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    if (!ix.length) continue; const m = new Mesh(`floor-${cx}-${cz}`, scene), d = new VertexData(); d.positions = p; d.indices = ix; d.applyToMesh(m); m.isVisible = false; m.isPickable = true; m.freezeWorldMatrix(); floors.push(m);
  }
  function walk(from, x, z) { for (const [a, b] of [[x, z], [x, from.z], [from.x, z]]) if (open(a, b) && Math.abs(height(a, b) - from.y) < 0.6) return V(a, height(a, b), b); return from; }
  signs(scene, meta.signs, own);

  const c = meta.centre, place = (x, z, ax, az, ay = 1.5) => ({ stand: V(x, height(x, z), z), at: V(ax, height(ax, az) + ay, az) });
  const spots = { top: place(-65.2, -15.5, -20, -8, 3), view: place(-68.6, -18.2, 90, 4, 6), bend: place(-25.5, -1.6, 10, -6), blue: place(1.2, 2.2, 5.6, 12, 3.2), middle: place(17, -6.6, 45, 4), foot: place(57.2, 5.2, 10, 0, 6), below: place(70.5, 3.5, 0, -6, 8), hyde: place(-77, -24, -84.5, 40, 1) };
  let ready = false; scene.executeWhenReady(() => { ready = true; }); onProgress(1);
  return { scene, floors, spots, start: spots.top, walk, height, kind, open, centre: c, meshes, plants, ready: () => ready, tick(dt, eye, dir) { air.time += dt; plants(eye, dir); } };
}

/** The street's signs, drawn as they are painted. */
function signs(scene, list, own) {
  const draw = {
    noentry: [512, 512, (g) => { g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#b5121b'; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.fill(); g.fillStyle = '#f4f3ef'; g.fillRect(74, 220, 364, 72); g.font = '700 74px Overpass, Arial, sans-serif'; g.fillText('DO NOT', 256, 178); g.fillText('ENTER', 256, 390); }],
    curve: [512, 512, (g) => { g.clearRect(0, 0, 512, 512); g.translate(256, 256); g.rotate(Math.PI / 4); g.fillStyle = '#f0b010'; g.fillRect(-176, -176, 352, 352); g.strokeStyle = '#17150f'; g.lineWidth = 9; g.strokeRect(-164, -164, 328, 328); g.rotate(-Math.PI / 4); g.lineWidth = 26; g.beginPath(); g.moveTo(0, 130); g.bezierCurveTo(0, 70, -70, 70, -70, 25); g.bezierCurveTo(-70, -20, 60, -15, 60, -62); g.lineTo(60, -92); g.stroke(); g.fillStyle = '#17150f'; g.beginPath(); g.moveTo(60, -150); g.lineTo(98, -84); g.lineTo(22, -84); g.fill(); }],
    montclair: [1024, 220, (g) => { g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, 1024, 220); g.strokeStyle = g.fillStyle = '#1b1a18'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 200); g.font = '600 128px Overpass, Arial, sans-serif'; g.fillText('Montclair', 512, 116); }],
    welcome: [768, 512, (g) => { g.fillStyle = '#1d4a35'; g.fillRect(0, 0, 768, 512); g.strokeStyle = '#e8e2cf'; g.lineWidth = 8; g.strokeRect(18, 18, 732, 476); g.fillStyle = '#f0ead8'; g.font = '600 58px Georgia, serif'; g.fillText('Welcome to', 384, 130); g.font = '700 76px Georgia, serif'; g.fillText('Lombard Street', 384, 240); g.fillText('and Gardens', 384, 340); }],
    keepoff: [640, 512, (g) => { g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, 640, 512); g.fillStyle = '#17563a'; g.font = '700 86px Arial, sans-serif'; g.fillText('KEEP OFF', 320, 130); g.font = '600 62px Arial, sans-serif'; g.fillText('walls', 320, 246); g.fillText('and roadway', 320, 344); }],
  };
  const mats = {};
  for (const s of list) {
    const [w, h, paint] = draw[s.tex];
    if (!mats[s.tex]) { const t = new DynamicTexture(`sign-${s.tex}`, { width: w, height: h }, scene, true, Texture.TRILINEAR_SAMPLINGMODE), g = t.getContext(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); paint(g); g.restore(); t.update(); t.hasAlpha = s.tex === 'curve'; t.anisotropicFilteringLevel = 8; const m = new StandardMaterial(`sign-${s.tex}`, scene); m.emissiveTexture = t; m.diffuseTexture = t; m.disableLighting = true; m.useLogarithmicDepth = true; m.specularColor = Color3.Black(); m.emissiveColor = Color3.White(); mats[s.tex] = m; }
    // The painted face looks the way of its yaw; a sign's plane faces -z before it is turned.
    const f = CreatePlane(`sign-${s.x}`, { width: s.w, height: s.h }, scene); f.material = mats[s.tex]; f.rotation.y = s.yaw + Math.PI; f.position.set(s.x + Math.sin(s.yaw) * 0.045, s.y, s.z + Math.cos(s.yaw) * 0.045); own(f);
    if (s.tex === 'curve') continue; const b = CreateBox(`signback-${s.x}`, { width: s.w, height: s.h, depth: 0.012 }, scene); const m = mats.back ??= Object.assign(new StandardMaterial('signback', scene), { emissiveColor: new Color3(0.42, 0.43, 0.43), disableLighting: true, useLogarithmicDepth: true }); b.material = m; b.rotation.y = s.yaw; b.position.set(s.x + Math.sin(s.yaw) * 0.034, s.y, s.z + Math.cos(s.yaw) * 0.034); own(b);
  }
}
export { FAR };

// Orion and its European service module, ours, from published sizes (crew module 5.02 m across and 3.3 m high;
// service module about 4 m high and 4.1 m across; four wings of three 2 m panels, 19 m tip to tip). Plain: no
// insignia. The nose points along +Z here. A few meshes, merged by material.
import { Color3, DynamicTexture, Mesh, Matrix, MeshBuilder, PBRMaterial, TransformNode, Vector3, Vector4 } from '@babylonjs/core';

/** A lathe about Z from [radius, z] pairs. */
function lathe(name, pts, scene, tess = 48) {
  const m = MeshBuilder.CreateLathe(name, { shape: pts.map(([r, z]) => new Vector3(r, z, 0)), tessellation: tess, sideOrientation: Mesh.DOUBLESIDE, closed: true }, scene);
  m.rotation.x = Math.PI / 2;
  m.bakeCurrentTransformIntoVertices();
  return m;
}
const R = (n) => { let s = n; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

function tileTexture(scene) {
  // The back shell: silvered thermal tape over tiles, with its rows of fasteners.
  const t = new DynamicTexture('tiles', { width: 1024, height: 512 }, scene, true);
  const g = t.getContext();
  const rnd = R(7);
  g.fillStyle = '#7f97a4';
  g.fillRect(0, 0, 1024, 512);
  for (let x = 0; x < 1024; x += 64) {
    for (let y = 0; y < 512; y += 64) {
      const k = rnd();
      g.fillStyle = `hsl(${190 + 50 * rnd()}, ${14 + 18 * rnd()}%, ${46 + 22 * k}%)`;
      g.fillRect(x, y, 64, 64);
    }
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${rnd() < .5 ? '200,225,235' : '70,95,125'},0.10)`;
    g.fillRect(rnd() * 1024, rnd() * 512, 10 + rnd() * 50, 90 + rnd() * 220);
  }
  g.strokeStyle = 'rgba(40,55,70,0.55)';
  g.lineWidth = 1.5;
  for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (let y = 0; y <= 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.fillStyle = 'rgba(245,250,255,0.9)';
  for (let x = 8; x < 1024; x += 64) for (let y = 8; y < 512; y += 16) if (rnd() < .5) g.fillRect(x, y, 3, 3);
  t.update(true);
  return t;
}
function blanketTexture(scene) {
  const t = new DynamicTexture('blanket', { width: 512, height: 256 }, scene, true);
  const g = t.getContext();
  const rnd = R(11);
  g.fillStyle = '#e4e2dc';
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '150,145,138'},${0.03 + .05 * rnd()})`;
    g.fillRect(rnd() * 512, rnd() * 256, 6 + rnd() * 40, 2 + rnd() * 8);
  }
  g.strokeStyle = 'rgba(110,105,98,0.45)';
  for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  for (const y of [40, 128, 216]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  t.update(true);
  return t;
}
function cellTexture(scene) {
  const t = new DynamicTexture('cells', { width: 512, height: 512 }, scene, true);
  const g = t.getContext();
  g.fillStyle = '#3a2d26';
  g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) {
    g.fillStyle = (x * 7 + y * 3) % 5 ? '#1a1620' : '#211b24';
    g.fillRect(x * 32 + 2, y * 64 + 2, 28, 60);
  }
  g.fillStyle = '#a9785a';
  for (const y of [0, 170, 340, 508]) g.fillRect(0, y, 512, 4);
  for (const x of [0, 508]) g.fillRect(x, 0, 4, 512);
  t.update(true);
  return t;
}

export function createOrion(scene) {
  const root = new TransformNode('orion', scene);
  const mat = (name, color, rough, metal, tex, emissive) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.roughness = rough;
    m.metallic = metal;
    m.environmentIntensity = 0;
    m.maxSimultaneousLights = 3;
    if (tex) m.albedoTexture = tex;
    if (emissive) m.emissiveColor = emissive;
    return m;
  };
  const tape = mat('tape', '#ffffff', 0.34, 0.25, tileTexture(scene));
  const white = mat('white', '#ffffff', 0.75, 0, blanketTexture(scene));
  const metal = mat('metal', '#8b8680', 0.5, 0.4);
  const dark = mat('dark', '#1b1a1c', 0.8, 0);
  const bronze = mat('bronze', '#7a4b30', 0.6, 0.1);
  const cells = mat('cells', '#ffffff', 0.4, 0.1, cellTexture(scene));
  const glass = mat('glass', '#07080a', 0.12, 0, null, new Color3(0.3, 0.22, 0.12));
  const parts = new Map([[tape, []], [white, []], [metal, []], [dark, []], [bronze, []], [cells, []], [glass, []]]);
  const add = (m, mesh) => { parts.get(m).push(mesh); return mesh; };
  /** Placed on a ring: at angle a round Z, radius r, height z. */
  const ring = (mesh, a, r, z) => { mesh.position.set(Math.cos(a) * r, Math.sin(a) * r, z); mesh.rotation.z = a; return mesh; };

  // ---- crew module: z 0 (heat shield's edge) to 3.3 m
  const slope = (z) => 2.51 - (z - 0.45) * Math.tan((32.5 * Math.PI) / 180);
  add(tape, lathe('cone', [[2.44, 0.18], [2.51, 0.45], [slope(1.4), 1.4], [slope(2.55), 2.55]], scene, 72));
  add(tape, lathe('bay', [[slope(2.55), 2.55], [0.98, 2.95], [0.86, 3.22], [0.80, 3.3]], scene, 48));
  add(bronze, lathe('edge', [[2.46, 0.02], [2.5, 0.1], [2.46, 0.2]], scene, 72));
  add(metal, lathe('hatchRing', [[0.82, 3.28], [0.8, 3.36], [0.62, 3.36], [0.6, 3.2], [0, 3.2]], scene, 40));
  // Windows: four round the cone toward the crew's up side, two of them larger; a hatch.
  const out = new Vector3(Math.cos((32.5 * Math.PI) / 180), 0, Math.sin((32.5 * Math.PI) / 180));
  const onCone = (w, h, a, z, m, lift = 0.02) => {
    const p = MeshBuilder.CreateBox('p', { width: w, height: h, depth: 0.05 }, scene);
    const x = slope(z) + out.x * lift, y = z + out.z * lift;
    // Its width round the cone, its height up it, its face outward; then turned round to a.
    p.bakeTransformIntoVertices(Matrix.FromValues(0, 1, 0, 0, -out.z, 0, out.x, 0, out.x, 0, out.z, 0, x, 0, y, 1).multiply(Matrix.RotationZ(a)));
    return add(m, p);
  };
  for (const [a, z, w, h] of [[-0.55, 1.45, 0.46, 0.34], [0.55, 1.45, 0.46, 0.34], [-0.25, 1.95, 0.3, 0.42], [0.25, 1.95, 0.3, 0.42]]) {
    onCone(w + 0.2, h + 0.2, a + 2.2, z, dark, 0.0);
    onCone(w, h, a + 2.2, z, glass, 0.02);
  }
  onCone(0.95, 1.05, 3.6, 1.25, metal, -0.005);
  onCone(0.38, 0.38, 3.6, 1.25, dark, 0.01);
  // Thruster ports.
  for (const a of [0.2, 1.0, 2.9, 4.5, 5.3, 6.0]) { onCone(0.34, 0.26, a, 0.8, metal, 0); onCone(0.2, 0.14, a, 0.8, dark, 0.01); }

  // ---- crew module adapter and service module: z 0 to -4.6
  add(white, lathe('adapter', [[2.3, 0.05], [2.58, 0.0], [2.58, -0.95], [2.45, -1.0]], scene, 72));
  add(bronze, lathe('seam', [[2.6, -0.02], [2.6, -0.08], [2.57, -0.08]], scene, 72));
  add(metal, lathe('waist', [[2.45, -1.0], [2.3, -1.12], [2.05, -1.25]], scene, 60));
  add(white, lathe('esm', [[2.05, -1.25], [2.05, -4.3], [1.95, -4.45], [0, -4.5]], scene, 60));
  // The umbilical housing from the crew module down to the adapter.
  const umb = MeshBuilder.CreateBox('umb', { width: 0.35, height: 0.9, depth: 1.5 }, scene);
  add(white, ring(umb, -1.4, 2.62, -0.25));
  const rnd = R(5);
  for (let i = 0; i < 26; i++) {
    const b = MeshBuilder.CreateBox('box', { width: 0.12 + rnd() * 0.14, height: 0.2 + rnd() * 0.45, depth: 0.15 + rnd() * 0.5 }, scene);
    add(rnd() < 0.6 ? white : metal, ring(b, rnd() * Math.PI * 2, 2.08, -1.5 - rnd() * 2.6));
  }
  // Radiators' seams, then engines: the big one, eight auxiliaries, six pods of four.
  for (const z of [-2.2, -3.3]) add(metal, lathe('band', [[2.07, z], [2.07, z - 0.04]], scene, 60));
  add(metal, lathe('nozzle', [[0.28, -4.5], [0.34, -4.8], [0.62, -5.3], [0.82, -5.85], [0.86, -6.1]], scene, 40));
  for (let i = 0; i < 8; i++) {
    const a = (Math.floor(i / 2) * Math.PI) / 2 + (i % 2 ? 0.22 : -0.22) + Math.PI / 4;
    const n = lathe('aux', [[0.08, 0], [0.13, -0.18], [0.24, -0.62]], scene, 20);
    n.position.set(Math.cos(a) * 1.5, Math.sin(a) * 1.5, -4.42);
    add(metal, n);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.26;
    add(white, ring(MeshBuilder.CreateBox('pod', { width: 0.42, height: 0.5, depth: 0.55 }, scene), a, 2.2, -4.15));
    for (const s of [-1, 1]) {
      const n = lathe('rcs', [[0.04, 0], [0.11, -0.3]], scene, 14);
      n.position.set(Math.cos(a) * 2.3 - Math.sin(a) * 0.16 * s, Math.sin(a) * 2.3 + Math.cos(a) * 0.16 * s, -4.4);
      add(metal, n);
    }
  }
  // ---- four wings in an X, tip to tip 19 m, each of three panels, swept back a little
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const u = new Vector3(Math.cos(a), Math.sin(a), 0);
    const strut = MeshBuilder.CreateTube('strut', { path: [u.scale(2.0).add(new Vector3(0, 0, -3.9)), u.scale(3.0).add(new Vector3(0, 0, -4.15))], radius: 0.07, tessellation: 10 }, scene);
    add(metal, strut);
    for (let k = 0; k < 3; k++) {
      const p = MeshBuilder.CreateBox('wing', { width: 2.08, height: 2.0, depth: 0.04, faceUV: [new Vector4(0, 0, 1, 1), new Vector4(0, 0, 1, 1), new Vector4(0, 0, .01, .01), new Vector4(0, 0, .01, .01), new Vector4(0, 0, .01, .01), new Vector4(0, 0, .01, .01)] }, scene);
      ring(p, a, 3.0 + 1.1 + k * 2.14, -4.2);
      add(cells, p);
    }
    for (const r of [3.02, 5.18, 7.32, 9.46]) {
      const bar = MeshBuilder.CreateBox('bar', { width: 0.05, height: 2.04, depth: 0.08 }, scene);
      add(metal, ring(bar, a, r, -4.2));
    }
  }
  for (const [m, list] of parts) {
    const mesh = Mesh.MergeMeshes(list, true, true);
    mesh.name = `orion-${m.name}`;
    mesh.material = m;
    mesh.parent = root;
    mesh.isPickable = false;
  }
  return { root, glass };
}

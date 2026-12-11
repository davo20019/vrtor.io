// What lies about on the ground: chips and lumps of limestone round wherever you stand, a few dark flints, and fallen
// blocks, thickest by the ruins. Scattered by place, so the same stones are always in the same spots.
import { Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, DynamicTexture, Color3, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { hash, noise2 } from './geom.js';

/** A broken stone: a ball or a box knocked out of shape, its faces flat. */
function rock(scene, name, block, seed, material) {
  const m = block ? MeshBuilder.CreateBox(name, { size: 1.5 }, scene) : MeshBuilder.CreateIcoSphere(name, { radius: 1, subdivisions: 1, flat: true }, scene);
  const p = m.getVerticesData(VertexBuffer.PositionKind);
  for (let i = 0; i < p.length; i += 3) {
    const k = [Math.round(p[i] * 50), Math.round(p[i + 1] * 50), Math.round(p[i + 2] * 50)];
    for (let a = 0; a < 3; a++) p[i + a] += (hash(...k, a, seed) - 0.5) * (block ? 0.42 : 0.55);
  }
  const idx = m.getIndices(), n = [], uv = [], c = [];
  m.setVerticesData(VertexBuffer.PositionKind, p);
  VertexData.ComputeNormals(p, idx, n);
  for (let i = 0; i < p.length; i += 3) {
    const a = Math.abs(n[i]), b = Math.abs(n[i + 1]), d = Math.abs(n[i + 2]);
    uv.push(...(b > a && b > d ? [p[i] * 0.3, p[i + 2] * 0.3] : a > d ? [p[i + 2] * 0.3, p[i + 1] * 0.3] : [p[i] * 0.3, p[i + 1] * 0.3]));
    // Darker underneath, where it meets the ground.
    const v = 0.55 + 0.45 * Math.max(0, Math.min(1, (p[i + 1] + 0.6) / 1.1));
    c.push(v, v, v, 1);
  }
  m.setVerticesData(VertexBuffer.NormalKind, n);
  m.setVerticesData(VertexBuffer.UVKind, uv);
  m.setVerticesData(VertexBuffer.ColorKind, c);
  m.material = material;
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true;
  m.receiveShadows = true;
  return m;
}

/** A soft dark patch, for the shadow a stone throws. */
function shade(scene) {
  const t = new DynamicTexture('stone-shade', 64, scene, true);
  const c = t.getContext();
  const g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  t.hasAlpha = true;
  t.update();
  const m = new StandardMaterial('stone-shade', scene);
  m.diffuseTexture = t;
  m.useAlphaFromDiffuseTexture = true;
  m.diffuseColor = m.specularColor = Color3.Black();
  m.emissiveColor = Color3.FromHexString('#2a2118');
  m.disableLighting = true;
  m.zOffset = -2;
  return m;
}

// [cell size, reach, most stones, chance per cell, sizes]
const CHIPS = { cell: 0.85, reach: 17, most: 800, chance: 0.95, min: 0.016, max: 0.15, pow: 4 };
const BLOCKS = { cell: 5, reach: 75, most: 170, chance: 0.13, min: 0.16, max: 0.75, pow: 2.2 };

/**
 * ground(x, z): height; open(x, z): { bare, ruin } 0 to 1 (bare: where stones have been cleared; ruin: how near
 * stonework is). Returns { update(eye, dirOfLight), meshes }.
 */
export function createStones(scene, ground, place, material) {
  const chip = rock(scene, 'stone-chips', false, 4, material), block = rock(scene, 'stone-blocks', true, 9, material);
  const dark = new Mesh('stone-shades', scene);
  const vd = new VertexData();
  vd.positions = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1];
  vd.indices = [0, 1, 2, 0, 2, 3];
  vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  vd.applyToMesh(dark);
  dark.material = shade(scene);
  dark.material.backFaceCulling = false;
  dark.isPickable = false;
  dark.alwaysSelectAsActiveMesh = true;
  const q = new Quaternion(), s = new Vector3(), t = new Vector3(), M = new Matrix();
  let at = null, sun = null, shown = true;
  function fill(mesh, o, eye, seed, shades) {
    const mats = [], cols = [];
    const R = Math.ceil(o.reach / o.cell), cx = Math.floor(eye.x / o.cell), cz = Math.floor(eye.z / o.cell);
    const found = [];
    for (let i = -R; i <= R; i++) {
      for (let j = -R; j <= R; j++) {
        const a = cx + i, b = cz + j;
        const x = (a + hash(a, b, seed)) * o.cell, z = (b + hash(a, b, seed + 1)) * o.cell;
        const d = Math.hypot(x - eye.x, z - eye.z);
        if (d > o.reach) continue;
        const { bare, ruin } = place(x, z);
        const thick = o.chance * (0.25 + 1.5 * noise2(x, z, 14, seed) ** 2) * (1 - bare) * (1 + 3 * ruin);
        if (hash(a, b, seed + 2) > thick) continue;
        found.push([d, a, b, x, z]);
      }
    }
    found.sort((u, v) => u[0] - v[0]);
    for (const [d, a, b, x, z] of found.slice(0, o.most)) {
      const y = ground(x, z);
      if (y === null) continue;
      const h = (k) => hash(a, b, seed + k);
      // Shrinks to nothing at the edge of the patch, so none pops in.
      const size = (o.min + (o.max - o.min) * h(3) ** o.pow) * Math.min(1, (o.reach - d) / (o.reach * 0.25));
      s.set(size * (0.8 + 0.7 * h(4)), size * (0.45 + 0.4 * h(5)), size * (0.8 + 0.6 * h(6)));
      Quaternion.RotationYawPitchRollToRef(h(7) * 6.3, (h(8) - 0.5) * 0.7, (h(9) - 0.5) * 0.7, q);
      t.set(x, y + s.y * 0.35, z);
      Matrix.ComposeToRef(s, q, t, M);
      M.copyToArray(mats, mats.length);
      const v = 0.62 + 0.34 * h(10), flint = h(11) > 0.94 ? 0.32 : 1, red = h(11) < 0.03 ? 0.5 : 1;
      cols.push(v * flint, v * flint * (0.5 + 0.5 * red) * 0.91, v * flint * red * 0.75, 1);
      if (size > 0.03) shades.push([x, y, z, (s.x + s.z) / 2, s.y]);
    }
    mesh.thinInstanceSetBuffer('matrix', new Float32Array(mats), 16, false);
    mesh.thinInstanceSetBuffer('color', new Float32Array(cols), 4, false);
    mesh.setEnabled(shown && mats.length > 0);
  }
  return {
    meshes: [chip, block, dark],
    setVisible(v) {
      shown = v;
      for (const m of [chip, block, dark]) m.setEnabled(v && m.thinInstanceCount > 0);
    },
    /** Call now and then with where the visitor is and the way the light travels; does nothing until either moves. */
    update(eye, light) {
      if (!shown) return;
      if (at && Math.hypot(eye.x - at.x, eye.z - at.z) < 3.5 && (!light || (sun && Vector3.DistanceSquared(sun, light) < 1e-4))) return;
      at = eye.clone();
      sun = light?.clone() ?? sun;
      // From high on the pyramid none can be made out.
      const g = ground(eye.x, eye.z);
      if (g === null || eye.y - g > 25) {
        for (const m of [chip, block, dark]) m.setEnabled(false);
        return;
      }
      const shades = [];
      fill(chip, CHIPS, eye, 71, shades);
      fill(block, BLOCKS, eye, 171, shades);
      const mats = [];
      const l = sun ?? new Vector3(0, -1, 0), flat = Math.hypot(l.x, l.z), long = Math.min(2, flat / Math.max(0.12, -l.y));
      const yaw = Math.atan2(l.x, l.z);
      for (const [x, y, z, r, h] of shades) {
        const reach = long * h;
        s.set(r * 1.15, 1, r * 1.15 + reach * 0.6);
        Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, q);
        t.set(x + (l.x / (flat || 1)) * reach * 0.4, y + 0.012, z + (l.z / (flat || 1)) * reach * 0.4);
        Matrix.ComposeToRef(s, q, t, M);
        M.copyToArray(mats, mats.length);
      }
      dark.thinInstanceSetBuffer('matrix', new Float32Array(mats), 16, false);
      dark.setEnabled(mats.length > 0 && l.y < -0.03);
    },
  };
}

/** Where stonework and roads lie, from a small drawing of the plateau: place(x, z) → { bare, ruin }. */
export function groundPlan(site) {
  const W = 1024, H = 1152, X0 = -1150, Z1 = 1290, k = W / 2300;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  const path = (flat, from) => {
    c.beginPath();
    for (let i = from; i + 1 < flat.length; i += 2) c.lineTo((flat[i] / 10 - X0) * k, (Z1 - flat[i + 1] / 10) * k);
  };
  // Red: near ruins. Green: road. Blue: in or on stonework.
  c.globalCompositeOperation = 'lighter';
  c.filter = 'blur(2.5px)';
  for (const r of site.ruins) {
    path(r, 2);
    c.closePath();
    c.fillStyle = '#e00000';
    if (r[0] === 2) { c.strokeStyle = '#e00000'; c.lineWidth = 2; c.stroke(); } else c.fill();
  }
  c.filter = 'none';
  for (const r of site.ruins) {
    if (r[0] === 2) continue;
    path(r, 2);
    c.closePath();
    c.fillStyle = '#0000ff';
    c.fill();
  }
  for (const r of site.roads) {
    path(r, 2);
    c.strokeStyle = r[1] ? '#00ff00' : '#007000';
    c.lineWidth = (r[0] / 10) * k + 0.5;
    c.stroke();
  }
  const d = c.getImageData(0, 0, W, H).data;
  const out = { bare: 0, ruin: 0, inside: 0 };
  return (x, z) => {
    const u = Math.round((x - X0) * k), v = Math.round((Z1 - z) * k);
    out.bare = out.ruin = out.inside = 0;
    if (u < 0 || v < 0 || u >= W || v >= H) return out;
    const i = (v * W + u) * 4;
    out.bare = Math.max(d[i + 1], d[i + 2]) / 255;
    out.ruin = d[i] / 255;
    out.inside = d[i + 2] / 255;
    // The pyramid's own foot.
    if (Math.max(Math.abs(x), Math.abs(z)) < 117) out.bare = 1;
    return out;
  };
}

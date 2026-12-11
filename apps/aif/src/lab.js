// The real things of the first chapter: a walnut table, two woven baskets and their brass name plates.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import { makeSign } from './fx.js';
import { BODY } from './theme.js';

export const TABLE = { center: new Vector3(0, 0, 1.3), top: 0.8, radius: 0.92 };

export function pbr(scene, name, hex, { rough = 0.6, metal = 0, emissive = null } = {}) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(hex).toLinearSpace();
  m.roughness = rough;
  m.metallic = metal;
  if (emissive) m.emissiveColor = Color3.FromHexString(emissive).toLinearSpace();
  return m;
}
export const brass = (scene) => scene.getMaterialByName('brass') ?? pbr(scene, 'brass', '#c8963e', { rough: 0.28, metal: 1 });
export const iron = (scene) => scene.getMaterialByName('iron') ?? pbr(scene, 'iron', '#20242c', { rough: 0.45, metal: 0.85 });

/** A picture drawn on a canvas, as a texture (`bump`: as a normal map from its brightness). */
export function drawn(scene, name, size, fn, { bump = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  fn(ctx, size);
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const out = tex.getContext();
  if (!bump) out.drawImage(c, 0, 0);
  else {
    const src = ctx.getImageData(0, 0, size, size).data;
    const img = out.createImageData(size, size);
    const at = (x, y) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * bump;
      const dy = (at(x, y - 1) - at(x, y + 1)) * bump;
      const l = Math.hypot(dx, dy, 1);
      img.data.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * size + x) * 4);
    }
    out.putImageData(img, 0, 0);
  }
  tex.update();
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

/** Wood: long wavering grain, a few knots, planks. */
function woodGrain(ctx, n) {
  const planks = 5;
  for (let p = 0; p < planks; p++) {
    const y0 = (p * n) / planks;
    const h = n / planks;
    const l = 25 + ((p * 37) % 11);
    ctx.fillStyle = `hsl(${21 + (p % 3) * 2} 44% ${l}%)`;
    ctx.fillRect(0, y0, n, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, n, h);
    ctx.clip();
    for (let k = 0; k < 70; k++) {
      const y = y0 + Math.random() * h;
      ctx.strokeStyle = `hsla(${18 + Math.random() * 10} 50% ${Math.random() < 0.6 ? 12 : 40}% / ${0.05 + Math.random() * 0.22})`;
      ctx.lineWidth = 0.6 + Math.random() * 2.2;
      ctx.beginPath();
      const f = 0.004 + Math.random() * 0.006;
      const a = 2 + Math.random() * 6;
      for (let x = 0; x <= n; x += 12) ctx.lineTo(x, y + Math.sin(x * f + p * 2 + k) * a);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, y0, n, 2);
  }
}
/** Wicker, over and under. */
function weave(ctx, n, flat) {
  const k = 16;
  const s = n / k;
  ctx.fillStyle = flat ? '#1a1008' : '#000';
  ctx.fillRect(0, 0, n, n);
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
    const over = (i + j) % 2 === 0;
    const x = i * s;
    const y = j * s;
    const g = over ? ctx.createLinearGradient(x, y, x + s, y) : ctx.createLinearGradient(x, y, x, y + s);
    const c = flat ? [['#6b4420', 0], ['#c08a4a', 0.5], ['#6b4420', 1]] : [['#222', 0], ['#fff', 0.5], ['#222', 1]];
    for (const [col, at] of c) g.addColorStop(at, col);
    ctx.fillStyle = g;
    if (over) ctx.fillRect(x - s * 0.1, y + s * 0.12, s * 1.2, s * 0.76);
    else ctx.fillRect(x + s * 0.2, y - s * 0.1, s * 0.6, s * 1.2);
  }
}

export function createLab(scene) {
  const root = new TransformNode('lab', scene);
  const walnut = pbr(scene, 'walnut', '#ffffff', { rough: 0.42 });
  walnut.albedoTexture = drawn(scene, 'walnut', 1024, woodGrain);
  walnut.clearCoat.isEnabled = true;
  walnut.clearCoat.intensity = 0.35;
  walnut.clearCoat.roughness = 0.3;
  const edge = pbr(scene, 'walnut-edge', '#4a2a17', { rough: 0.4 });

  const table = new TransformNode('table', scene);
  table.parent = root;
  table.position.copyFrom(TABLE.center);
  const R = TABLE.radius;
  const T = TABLE.top;
  const top = MeshBuilder.CreateDisc('table-top', { radius: R - 0.012, tessellation: 96 }, scene);
  top.rotation.x = Math.PI / 2;
  top.position.y = T;
  top.material = walnut;
  // The turned edge and the foot, one outline spun round.
  const lip = [];
  for (let a = 0; a <= 10; a++) {
    const t = (a / 10) * Math.PI;
    lip.push(new Vector3(R - 0.014 + Math.sin(t) * 0.02, T - 0.02 + Math.cos(t) * 0.02, 0));
  }
  lip.push(new Vector3(R - 0.12, T - 0.06, 0), new Vector3(0.08, T - 0.075, 0));
  const side = MeshBuilder.CreateLathe('table-edge', { shape: lip, tessellation: 96, closed: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
  side.material = edge;
  const leg = [[0.10, T - 0.07], [0.075, T - 0.14], [0.055, T - 0.2], [0.07, T - 0.26], [0.05, 0.42], [0.045, 0.24], [0.085, 0.16], [0.06, 0.11], [0.3, 0.045], [0.36, 0.02], [0.36, 0]].map(([x, y]) => new Vector3(x, y, 0));
  const foot = MeshBuilder.CreateLathe('table-foot', { shape: leg, tessellation: 48, closed: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
  foot.material = edge;
  for (const m of [top, side, foot]) {
    m.parent = table;
    m.isPickable = false;
    m.receiveShadows = true;
  }

  const wicker = pbr(scene, 'wicker', '#ffffff', { rough: 0.75 });
  wicker.albedoTexture = drawn(scene, 'wicker', 512, (c, n) => weave(c, n, true));
  wicker.bumpTexture = drawn(scene, 'wicker-bump', 512, (c, n) => weave(c, n, false), { bump: 3 });
  for (const t of [wicker.albedoTexture, wicker.bumpTexture]) {
    t.uScale = 3;
    t.vScale = 0.8;
  }
  wicker.backFaceCulling = false;
  const basketsRoot = new TransformNode('baskets', scene);
  basketsRoot.parent = root;
  const baskets = {};
  const meshes = [];
  for (const [kind, x, text, tint] of [['apple', -0.56, 'Apples', '#e5484d'], ['orange', 0.56, 'Oranges', '#f7931e']]) {
    const b = new TransformNode(`basket-${kind}`, scene);
    b.parent = basketsRoot;
    b.position.set(TABLE.center.x + x, T, TABLE.center.z + 0.02);
    const shape = [[0.001, 0.006], [0.15, 0.006], [0.165, 0.02], [0.19, 0.07], [0.205, 0.12]].map(([px, py]) => new Vector3(px, py, 0));
    const bowl = MeshBuilder.CreateLathe(`basket-${kind}-bowl`, { shape, tessellation: 56, closed: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
    bowl.material = wicker;
    const rim = MeshBuilder.CreateTorus(`basket-${kind}-rim`, { diameter: 0.415, thickness: 0.03, tessellation: 56 }, scene);
    rim.position.y = 0.122;
    rim.material = wicker;
    const sign = makeSign(scene, `plate-${kind}`, { w: 0.26, h: 0.085, px: 384 });
    sign.draw((ctx, W, H) => {
      ctx.beginPath();
      ctx.roundRect(4, 4, W - 8, H - 8, 26);
      ctx.fillStyle = 'rgba(9,14,26,0.9)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = tint;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `700 66px ${BODY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, W / 2, H / 2 + 4);
    });
    sign.mesh.parent = b;
    sign.mesh.position.set(0, 0.05, -0.3);
    sign.mesh.rotation.x = 0.6;
    for (const m of [bowl, rim]) {
      m.parent = b;
      m.metadata = { basket: kind };
      m.receiveShadows = true;
      meshes.push(m);
    }
    baskets[kind] = { root: b, at: b.position.clone() };
  }
  // Pointing anywhere into a basket takes it, not just its rim.
  for (const kind of ['apple', 'orange']) {
    const c = MeshBuilder.CreateCylinder(`basket-${kind}-catch`, { diameter: 0.44, height: 0.16 }, scene);
    c.parent = baskets[kind].root;
    c.position.y = 0.07;
    c.visibility = 0;
    c.metadata = { basket: kind };
  }
  return {
    root,
    baskets,
    casters: [top, side, foot, ...meshes],
    setTable: (on) => table.setEnabled(on),
    setBaskets: (on) => basketsRoot.setEnabled(on),
  };
}

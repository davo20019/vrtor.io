// Things of the visit's own: the torch you carry, the platform that takes you up the face, and the rain of muons.
import { Color3, Color4, DynamicTexture, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { Geo, hash } from './geom.js';

/** A box, its wood grain running along its longest side. */
function beam(g, [x0, y0, z0], [x1, y1, z1], k = 1) {
  const d = [x1 - x0, y1 - y0, z1 - z0];
  const long = d.indexOf(Math.max(...d));
  const off = hash(Math.round(x0 * 50), Math.round(y0 * 50), Math.round(z0 * 50));
  for (let a = 0; a < 3; a++) {
    const [b, c] = [0, 1, 2].filter((i) => i !== a);
    const grain = a === long ? b : long;
    const other = [b, c].find((i) => i !== grain);
    for (const side of [0, 1]) {
      const n = [0, 0, 0];
      n[a] = side ? 1 : -1;
      const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
        const p = [x0, y0, z0];
        p[a] += side * d[a];
        p[b] += u * d[b];
        p[c] += v * d[c];
        return p;
      });
      const tone = k * (0.82 + 0.3 * off);
      g.face(pts, n, (p) => [p[other] + off * 7, p[grain] + off * 3], () => (a === 1 && !side ? tone * 0.6 : tone));
    }
  }
}

/** The platform: a deck of planks with a rail you can hold, its middle the origin. */
export function buildPlatform(scene, material) {
  const g = new Geo();
  const w = 1.5, d = 1.25;
  for (let i = 0; i < 12; i++) {
    const x = -w + (i * 2 * w) / 12;
    beam(g, [x + 0.006, -0.05, -d], [x + (2 * w) / 12 - 0.006, 0, d]);
  }
  for (const z of [-d + 0.15, 0, d - 0.15]) beam(g, [-w, -0.17, z - 0.07], [w, -0.05, z + 0.07], 0.8);
  const posts = [[-w, -d], [0, -d], [w, -d], [-w, d], [0, d], [w, d], [-w, 0], [w, 0]];
  for (const [x, z] of posts) beam(g, [x - 0.045, -0.15, z - 0.045], [x + 0.045, 1.08, z + 0.045], 0.9);
  for (const y of [0.55, 1.05]) {
    for (const z of [-d, d]) beam(g, [-w - 0.1, y - 0.03, z - 0.03], [w + 0.1, y + 0.03, z + 0.03]);
    for (const x of [-w, w]) beam(g, [x - 0.03, y - 0.03, -d - 0.1], [x + 0.03, y + 0.03, d + 0.1]);
  }
  const m = g.mesh('platform', scene);
  m.material = material;
  m.isPickable = false;
  m.setEnabled(false);
  return m;
}

/** The torch: a stick, its wrapped head and a flame that always faces you. Its light is the interior's. */
export function buildTorch(scene) {
  const root = new TransformNode('torch', scene);
  const wood = new PBRMaterial('torch-wood', scene);
  wood.albedoColor = Color3.FromHexString('#3a2515');
  wood.roughness = 0.9;
  wood.metallic = 0;
  const stick = MeshBuilder.CreateCylinder('torch-stick', { height: 0.46, diameterTop: 0.034, diameterBottom: 0.026, tessellation: 10 }, scene);
  stick.position.y = 0.05;
  const head = MeshBuilder.CreateCylinder('torch-head', { height: 0.12, diameterTop: 0.06, diameterBottom: 0.04, tessellation: 12 }, scene);
  head.position.y = 0.32;
  const cloth = wood.clone('torch-cloth');
  cloth.albedoColor = Color3.FromHexString('#140d08');
  cloth.emissiveColor = Color3.FromHexString('#1c0802');
  stick.material = wood;
  head.material = cloth;

  // The flame: sixteen frames of a burning shape, drawn once and stepped through. The tongue's edge is pushed about by
  // noise that climbs, and the frames loop because the noise repeats after sixteen.
  const W = 96, H = 192, N = 4;
  const tex = new DynamicTexture('flame', { width: W * N, height: H * N }, scene, true);
  tex.hasAlpha = true;
  const c = tex.getContext();
  const px = c.createImageData(W * N, H * N);
  const lattice = (i, j, k) => hash(((i % 8) + 8) % 8, ((j % 8) + 8) % 8, k);
  const noise = (x, y, k) => {
    const i = Math.floor(x), j = Math.floor(y);
    const f = (x - i) ** 2 * (3 - 2 * (x - i)), g = (y - j) ** 2 * (3 - 2 * (y - j));
    const top = lattice(i, j, k) * (1 - f) + lattice(i + 1, j, k) * f;
    const low = lattice(i, j + 1, k) * (1 - f) + lattice(i + 1, j + 1, k) * f;
    return (top * (1 - g) + low * g) * 2 - 1;
  };
  for (let fr = 0; fr < N * N; fr++) {
    const ox = (fr % N) * W, oy = Math.floor(fr / N) * H, p = fr / (N * N);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = 1 - y / (H - 1), u = (x / (W - 1)) * 2 - 1;
        const push = v ** 1.2 * (0.34 * noise(u * 1.2 + 3, v * 2.4 - p * 8, 1) + 0.18 * noise(u * 3 + 1, v * 5 - p * 16, 2));
        const wide = 0.62 * Math.sqrt(Math.min(1, v * 7)) * Math.max(0, 1 - v * (1.22 + 0.22 * noise(0, -p * 8, 3))) ** 0.8;
        const r = wide > 0.01 ? Math.abs(u + push) / wide : 9;
        const heat = Math.max(0, 1 - r * r);
        const body = heat * Math.min(1, v * 9) * Math.min(1, (1 - v) * 2.2);
        // A real flame: blue and thin at its root, near white in the heart, orange only at the edges and the tip.
        const i = ((oy + y) * W * N + ox + x) * 4;
        const core = Math.min(1, body * 1.7);
        px.data[i] = 255;
        px.data[i + 1] = 70 + 150 * core * (1 - v * 0.55);
        px.data[i + 2] = 18 + 150 * Math.max(0, core - 0.45) * (1 - v * 0.7);
        px.data[i + 3] = 255 * Math.min(1, body * 1.1) * (0.45 + 0.55 * Math.min(1, v * 5));
      }
    }
  }
  c.putImageData(px, 0, 0);
  tex.update();
  tex.uScale = 1 / N;
  tex.vScale = 1 / N;
  const mat = new StandardMaterial('flame', scene);
  mat.emissiveTexture = tex;
  mat.opacityTexture = tex;
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  mat.disableDepthWrite = true;
  mat.fogEnabled = false;
  mat.alphaMode = 1; // additive: it only ever adds light
  const flame = MeshBuilder.CreatePlane('torch-flame', { width: 0.17, height: 0.34 }, scene);
  flame.material = mat;
  flame.billboardMode = 2; // turns about its own height only
  for (const m of [stick, head, flame]) {
    m.isPickable = false;
    // The flame is the world's, not the torch's: however the torch is held, fire goes straight up.
    if (m !== flame) m.parent = root;
  }
  root.setEnabled(false);
  flame.setEnabled(false);
  let t = 0;
  return {
    root,
    meshes: [stick, head, flame],
    /** Flickers; returns how bright, about 1. */
    tick(dt) {
      t += dt;
      const k = 1 + 0.09 * Math.sin(t * 11.3) * Math.sin(t * 4.1) + 0.05 * Math.sin(t * 23.7) + 0.04 * Math.sin(t * 2.3);
      const f = Math.floor(t * 18) % (N * N);
      tex.uOffset = (f % N) / N;
      tex.vOffset = 1 - (Math.floor(f / N) + 1) / N;
      flame.position.copyFrom(this.light());
      flame.position.y += 0.06;
      flame.scaling.y = k;
      return k;
    },
    setEnabled(on) {
      root.setEnabled(on);
      flame.setEnabled(on);
    },
    /** Where the light of it is. */
    light() {
      return Vector3.TransformCoordinates(new Vector3(0, 0.44, 0), root.computeWorldMatrix(true));
    },
  };
}

/** Muons: thin streaks raining down through the pyramid, for the view through the stone. */
export function buildMuons(scene) {
  const N = 420, FALL = 260;
  const lines = [], colors = [];
  for (let i = 0; i < N; i++) {
    const x = (hash(i, 1) - 0.5) * 300, z = (hash(i, 2) - 0.5) * 300, y = hash(i, 3) * FALL;
    // Most come down within 40 degrees of straight; each streak's head brighter than its tail.
    const tilt = 0.7 * hash(i, 4) ** 1.5, az = hash(i, 5) * Math.PI * 2, l = 5 + 8 * hash(i, 6);
    const dx = Math.sin(tilt) * Math.cos(az) * l, dz = Math.sin(tilt) * Math.sin(az) * l, dy = Math.cos(tilt) * l;
    for (const up of [0, FALL]) {
      lines.push([new Vector3(x + dx, y + up + dy, z + dz), new Vector3(x, y + up, z)]);
      colors.push([new Color4(0.3, 0.6, 1, 0), new Color4(0.7, 0.9, 1, 0.75)]);
    }
  }
  const m = MeshBuilder.CreateLineSystem('muons', { lines, colors, useVertexAlpha: true }, scene);
  m.isPickable = false;
  m.applyFog = false;
  m.renderingGroupId = 2;
  m.alwaysSelectAsActiveMesh = true;
  m.setEnabled(false);
  let t = 0;
  return {
    mesh: m,
    tick(dt) {
      if (!m.isEnabled()) return;
      t = (t + dt * 150) % FALL;
      m.position.y = -30 - t;
    },
  };
}

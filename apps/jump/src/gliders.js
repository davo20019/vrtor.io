// Paragliders over Interlaken: on a fine day the sky here is full of them, off the slopes to the north and down to the same
// meadow you land on. Each circles in its own patch of rising air.
import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, VertexData } from '@babylonjs/core';

/** Middle of the circle (east, north), height (m above the landing), its radius, and colours. */
const FLIGHTS = [
  [-180, 640, 640, 75, '#e8412c', '#f6f2e8'],
  [420, 720, 900, 95, '#f2b81c', '#23408f'],
  [760, 480, 520, 70, '#2aa2c9', '#f6f2e8'],
  [-620, 520, 780, 85, '#6fae3a', '#f2d63a'],
  [150, 380, 330, 60, '#d8368a', '#f6f2e8'],
  [330, 90, 150, 55, '#f07a1c', '#2b2f3a'],
  [-380, 130, 470, 80, '#7a4bb5', '#f2d63a'],
  [1150, 900, 1120, 110, '#f6f2e8', '#c4232b'],
];

function wing(a, b) {
  const S = 22, C = 7, SPAN = 11, CHORD = 2.9, ARC = 0.62;
  const ca = Color3.FromHexString(a), cb = Color3.FromHexString(b);
  const positions = [], colors = [], indices = [];
  const radius = SPAN / 2 / ARC;
  for (const top of [1, 0]) {
    const at = positions.length / 3;
    for (let i = 0; i <= S; i++) {
      const s = (i / S) * 2 - 1, t = s * ARC, chord = CHORD * Math.sqrt(Math.max(0.06, 1 - 0.86 * s * s));
      const c = Math.abs(s) > 0.55 ? cb : ca;
      for (let k = 0; k <= C; k++) {
        const x = k / C;
        const thick = (top ? 0.36 : -0.1) * Math.sqrt(x) * (1 - x) * chord * 0.9 + (i % 2 ? 0.03 : 0);
        const r = radius + thick;
        positions.push(Math.sin(t) * r, Math.cos(t) * r - radius + 7, (0.35 - x) * chord);
        const shade = top ? 1 : 0.78;
        colors.push(c.r * shade, c.g * shade, c.b * shade, 1);
      }
    }
    for (let i = 0; i < S; i++) for (let k = 0; k < C; k++) {
      const p = at + i * (C + 1) + k;
      indices.push(p, p + 1, p + C + 1, p + 1, p + C + 2, p + C + 1);
    }
  }
  const normals = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  Object.assign(data, { positions, colors, indices, normals });
  return data;
}

export function createGliders(scene, terrain) {
  const material = (name) => {
    const m = new StandardMaterial(name, scene);
    m.specularColor = Color3.Black();
    m.backFaceCulling = false;
    // Drawn with the terrain, so hills and clouds hide them.
    m.useLogarithmicDepth = true;
    return m;
  };
  const cloth = material('glider-cloth');
  cloth.twoSidedLighting = true;
  // Sun through the cloth.
  cloth.diffuseColor = new Color3(0.34, 0.34, 0.34);
  cloth.emissiveColor = new Color3(0.12, 0.12, 0.12);
  const dark = material('glider-pilot');
  dark.diffuseColor = new Color3(0.05, 0.055, 0.07);
  const line = material('glider-lines');
  line.disableLighting = true;
  line.emissiveColor = new Color3(0.85, 0.86, 0.88);
  line.alpha = 0.13;
  const own = (mesh, parent, mat) => {
    mesh.parent = parent;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    return mesh;
  };
  const list = FLIGHTS.map(([x, z, height, radius, a, b], i) => {
    const root = new TransformNode(`glider-${i}`, scene);
    const w = own(new Mesh('terrain-glider-wing', scene), root, cloth);
    wing(a, b).applyToMesh(w);
    // Pilot and passenger, sitting back in their harnesses.
    const seat = own(MeshBuilder.CreateCapsule('terrain-glider-seat', { radius: 0.26, height: 1.25, tessellation: 8, capSubdivisions: 3 }, scene), root, dark);
    seat.rotation.x = 1.0;
    const front = own(MeshBuilder.CreateCapsule('terrain-glider-seat', { radius: 0.22, height: 1.15, tessellation: 8, capSubdivisions: 3 }, scene), root, dark);
    front.rotation.x = 1.0;
    front.position.set(0, -0.1, 0.5);
    // The lines, too fine to see one by one, as a faint sheet each side.
    const fan = own(new Mesh('terrain-glider-lines', scene), root, line);
    const p = [];
    for (const s of [-1, 1]) p.push(s * 0.2, 0.3, 0, s * 1.2, 6.9, 0.8, s * 4.4, 5.3, 0.4, s * 1.2, 6.9, -1.2, s * 4.4, 5.3, -0.7);
    const data = new VertexData();
    data.positions = p;
    data.indices = [0, 1, 2, 0, 3, 4, 5, 6, 7, 5, 8, 9];
    data.normals = p.map(() => 0);
    data.applyToMesh(fan);
    const floor = Math.max(...[0, 1, 2, 3, 4, 5].map((k) => terrain.groundAt(x + Math.cos(k) * radius, z + Math.sin(k) * radius)));
    return { root, x, z, radius, height: Math.max(height, floor + 90), phase: i * 1.9, way: i % 3 === 0 ? -1 : 1 };
  });
  return {
    update(time) {
      for (const g of list) {
        // About 10 m/s through the air, rising and sinking a little.
        const a = g.phase + (g.way * time * 10) / g.radius;
        g.root.position.set(g.x + Math.cos(a) * g.radius, g.height + Math.sin(time * 0.05 + g.phase) * 28, g.z + Math.sin(a) * g.radius);
        g.root.rotation.y = Math.atan2(-Math.sin(a) * g.way, Math.cos(a) * g.way);
        g.root.rotation.z = (g.way > 0 ? 1 : -1) * Math.atan(100 / (9.81 * g.radius));
      }
    },
    setEnabled: (on) => list.forEach((g) => g.root.setEnabled(on)),
  };
}

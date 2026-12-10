// The real stars, in the ecliptic frame the planets use, with the Milky Way faint behind them.
import { Mesh, MeshBuilder, Vector3, VertexData } from '@babylonjs/core';
import { pointsMaterial, skyMaterial } from './shaders.js';

const BASE = import.meta.env.BASE_URL;
const FAR = 600;

/** A cloud of points: `points` is [[x, y, z, r, g, b, size (px)]]. */
export function pointCloud(scene, name, points) {
  const mesh = new Mesh(name, scene);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.material = pointsMaterial(scene, name);
  const set = (list) => {
    const positions = new Float32Array(list.length * 3), colors = new Float32Array(list.length * 4);
    list.forEach(([x, y, z, r, g, b, size], i) => {
      positions.set([x, y, z], i * 3);
      colors.set([r, g, b, size / 8], i * 4);
    });
    const d = new VertexData();
    d.positions = positions;
    d.colors = colors;
    d.applyToMesh(mesh, true);
  };
  set(points);
  return { mesh, set };
}

export function createSky(scene) {
  const milky = MeshBuilder.CreateIcoSphere('milky-way', { radius: FAR * 1.1, subdivisions: 8 }, scene);
  milky.material = skyMaterial(scene, `${BASE}sky/milkyway.jpg`);
  const stars = pointCloud(scene, 'stars', [[0, -FAR, 0, 0, 0, 0, 1]]);
  for (const m of [milky, stars.mesh]) {
    m.metadata = { sky: true };
    m.renderingGroupId = 0;
    m.isPickable = false;
    m.infiniteDistance = true;
    m.alwaysSelectAsActiveMesh = true;
  }
  fetch(`${BASE}sky/stars.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`stars.bin: ${r.status}`))))
    .then((buf) => {
      const v = new DataView(buf), list = [];
      for (let o = 0; o + 10 <= buf.byteLength; o += 10) {
        const p = new Vector3(v.getInt16(o, true), v.getInt16(o + 2, true), v.getInt16(o + 4, true)).scaleInPlace(FAR / 32767);
        const mag = v.getInt16(o + 6, true) / 100;
        const [r, g, b] = tint(v.getInt16(o + 8, true) / 1000);
        const k = Math.min(1, Math.max(0.2, 10 ** (-0.15 * (mag - 1.5))));
        list.push([p.x, p.y, p.z, r * k, g * k, b * k, Math.min(7, Math.max(1.3, 1.3 + (3.5 - mag) * 0.8))]);
      }
      stars.set(list);
    })
    .catch((err) => console.warn('[sol] no stars', err));
}

/** A star's colour from its B-V index (Ballesteros 2012), softened towards white as the eye sees it. */
function tint(bv) {
  const t = (4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))) / 100;
  const clamp = (x) => Math.min(255, Math.max(0, x));
  const r = t <= 66 ? 255 : clamp(329.7 * (t - 60) ** -0.1332);
  const g = clamp(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : clamp(138.52 * Math.log(t - 10) - 305.04);
  const m = Math.max(r, g, b);
  return [r, g, b].map((c) => 0.45 + 0.55 * (c / m));
}

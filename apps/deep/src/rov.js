// MBARI's robot Doc Ricketts, hanging in the water with its lamps on, its cable going up into the dark.
import { Color3, Mesh, MeshBuilder, Quaternion, RawTexture, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { createScanMesh, scanMaterial } from './site.js';

const BASE = import.meta.env.BASE_URL;
export async function createRov(scene) {
  const [head, bin] = await Promise.all([fetch(`${BASE}sites/rov.json`).then((r) => r.json()), fetch(`${BASE}sites/rov.bin`).then((r) => r.arrayBuffer())]);
  const root = new TransformNode('rov', scene);
  const map = new Texture(`${BASE}sites/rov_c.webp`, scene, { invertY: false });
  map.anisotropicFilteringLevel = 8;
  const bump = RawTexture.CreateRGBATexture(new Uint8Array([128, 128, 255, 255]), 1, 1, scene, false);
  const mat = scanMaterial(scene, map, bump, 0.4);
  const body = createScanMesh(scene, 'rov', new Uint8Array(bin), head);
  body.material = mat;
  body.parent = root;
  // its lamps: four small bright discs, and the cable
  const bulb = new StandardMaterial('rov-lamp', scene);
  bulb.disableLighting = true;
  bulb.emissiveColor = new Color3(0.9, 1, 1);
  const bulbs = Mesh.MergeMeshes([[-0.75, 1.1], [-0.35, 0.75], [0.35, 0.75], [0.75, 1.1]].map(([x, y]) => {
    const m = MeshBuilder.CreateSphere('b', { diameter: 0.11, segments: 8 }, scene);
    m.position.set(x, y, -1.62);
    m.scaling.z = 0.5;
    return m;
  }), true);
  bulbs.material = bulb;
  bulbs.parent = root;
  const cable = MeshBuilder.CreateTube('cable', { path: Array.from({ length: 16 }, (_, i) => { const t = i / 15; return new Vector3(Math.sin(t * 2.2) * 1.4 * t, 1.95 + t * 16, 0.3 + t * t * 5); }), radius: 0.012, tessellation: 6 }, scene);
  cable.material = mat;
  cable.setVerticesData('color', Array.from({ length: cable.getTotalVertices() * 4 }, () => 0.125));
  cable.setVerticesData('lit', Array.from({ length: cable.getTotalVertices() * 4 }, () => 1), false, 4);
  cable.scaling.setAll(1);
  // the site's shader reads places as 16-bit numbers scaled up by 32.767 m
  const p = cable.getVerticesData('position').map((x) => x / 32.767);
  cable.setVerticesData('position', p);
  cable.parent = root;
  for (const m of [body, bulbs, cable]) { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; }
  const home = new Vector3(), q = new Quaternion();
  let yaw = 0;
  root.setEnabled(false);
  return {
    root,
    place(at, aim) {
      home.set(at[0], at[1] - 0.9, at[2]);
      yaw = Math.atan2(aim[0] - at[0], aim[2] - at[2]) + Math.PI;   // its front is -z
    },
    show(on) { root.setEnabled(on); },
    lamps(k) { bulb.emissiveColor.set(0.9 * k, k, k); },
    update(t) {
      root.position.set(home.x + Math.sin(t * 0.21) * 0.05, home.y + Math.sin(t * 0.33) * 0.06, home.z + Math.cos(t * 0.17) * 0.05);
      Quaternion.RotationYawPitchRollToRef(yaw + Math.sin(t * 0.13) * 0.02, Math.sin(t * 0.27) * 0.012, 0, q);
      root.rotationQuaternion ??= new Quaternion();
      root.rotationQuaternion.copyFrom(q);
    },
  };
}

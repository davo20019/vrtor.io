// Cacti on the lava at Los Túneles: candelabra cactus (Jasminocereus thouarsii), 2 to 5 m, a trunk branching into
// upright ribbed arms; prickly pear (Opuntia) lower and padded. Where they stand comes from the site's places.
import { Mesh, MeshBuilder, TransformNode, Vector3 } from '@babylonjs/core';

export function buildPlants(scene, look, places, root) {
  const node = new TransformNode('plants', scene);
  node.parent = root;
  const rand = mulberry(31);
  const parts = [];
  for (const c of places.cacti ?? []) {
    const h = 2 + (c.size ?? 0.5) * 3;
    const base = new Vector3(c.x, c.y ?? 1, c.z);
    if ((c.kind ?? 'candelabra') === 'candelabra') {
      // The trunk, then 2 to 5 arms bending up from about a third of the way.
      const trunk = MeshBuilder.CreateCylinder('cactus', { height: h * 0.45, diameterTop: 0.22, diameterBottom: 0.28, tessellation: 9 }, scene);
      trunk.position.copyFrom(base).addInPlaceFromFloats(0, h * 0.225, 0);
      parts.push(trunk);
      const arms = 3 + Math.floor(rand() * 4);
      for (let k = 0; k < arms; k++) {
        const a = (k / arms) * Math.PI * 2 + rand();
        const out = 0.25 + rand() * 0.3;
        const ah = h * (0.45 + rand() * 0.5);
        const elbow = MeshBuilder.CreateCylinder('cactus', { height: out, diameter: 0.2, tessellation: 8 }, scene);
        elbow.rotation.z = Math.PI / 2;
        elbow.rotation.y = -a;
        elbow.position.copyFrom(base).addInPlaceFromFloats(Math.cos(a) * out * 0.5, h * 0.4, Math.sin(a) * out * 0.5);
        const arm = MeshBuilder.CreateCylinder('cactus', { height: ah, diameterTop: 0.17, diameterBottom: 0.21, tessellation: 9 }, scene);
        arm.position.copyFrom(base).addInPlaceFromFloats(Math.cos(a) * out, h * 0.4 + ah / 2, Math.sin(a) * out);
        parts.push(elbow, arm);
      }
    } else {
      const s = 0.8 + rand() * 0.6;
      for (let k = 0; k < 7; k++) {
        const pad = MeshBuilder.CreateSphere('pad', { diameterX: 0.32 * s, diameterY: 0.42 * s, diameterZ: 0.07, segments: 5 }, scene);
        pad.position.copyFrom(base).addInPlaceFromFloats((rand() - 0.5) * 0.5 * s, (0.2 + rand() * 0.8) * s, (rand() - 0.5) * 0.5 * s);
        pad.rotation.set(rand() - 0.5, rand() * Math.PI, rand() - 0.5);
        parts.push(pad);
      }
    }
  }
  if (!parts.length) return { node };
  const merged = Mesh.MergeMeshes(parts, true, true);
  // Grey-green, dusty: the candelabra's colour on the lava in photographs; lit by the place's own sun.
  merged.material = look.make('galRock', { attributes: ['position', 'normal'], uniforms: ['shade'], defines: ['#define CACTUS'] });
  merged.parent = node;
  merged.isPickable = false;
  return { node, mesh: merged };
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

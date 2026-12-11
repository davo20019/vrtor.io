// The landing area on the Hohematte: an X of orange cloth pegged to the grass, as drop zones lay out for students, and a
// striped windsock that shows the jump's wind. Drawn with the terrain (its logarithmic depth), so trees and houses hide them.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';

export function createDropzone(scene, { target, groundAt }) {
  const root = new TransformNode('dropzone', scene);
  const matte = (name, hex) => {
    const m = new StandardMaterial(name, scene);
    // (The scene's sun is bright, for the metal and cloth lit another way.)
    m.diffuseColor = Color3.FromHexString(hex).scale(0.36);
    m.specularColor = Color3.Black();
    m.useLogarithmicDepth = true;
    m.backFaceCulling = false;
    return m;
  };
  const add = (mesh, material, parent = root) => {
    mesh.material = material;
    mesh.parent = parent;
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    return mesh;
  };

  // The X: two strips of cloth that follow the ground, not quite flat.
  const weave = new DynamicTexture('target-cloth', { width: 1024, height: 128 }, scene, true);
  const ctx = weave.getContext();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 90; i++) {
    const v = 190 + Math.random() * 60, x = Math.random() * 1024;
    ctx.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.lineWidth = 2 + Math.random() * 14;
    ctx.beginPath();
    ctx.moveTo(x, -10);
    ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 90, 64, x + (Math.random() - 0.5) * 120, 138);
    ctx.stroke();
  }
  // A hem, and pegs.
  ctx.strokeStyle = 'rgba(120,120,120,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 1012, 116);
  ctx.fillStyle = '#555';
  for (let x = 14; x < 1024; x += 142) for (const y of [14, 114]) ctx.fillRect(x - 4, y - 4, 8, 8);
  weave.update();
  const cloth = matte('target-x', '#ff5f0f');
  cloth.diffuseTexture = weave;
  cloth.emissiveColor = new Color3(0.12, 0.03, 0);
  cloth.zOffset = -2;
  for (const [n, angle] of [[0, Math.PI / 4], [1, -Math.PI / 4]]) {
    const strip = MeshBuilder.CreateGround('terrain-target-x', { width: 13, height: 1.5, subdivisionsX: 26, subdivisionsY: 3, updatable: true }, scene);
    const p = strip.getVerticesData(VertexBuffer.PositionKind);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] * c - p[i + 2] * s + target.x, z = p[i] * s + p[i + 2] * c + target.z;
      const ripple = 0.018 * Math.sin(p[i] * 2.3 + n) * Math.sin(p[i + 2] * 2.1 + p[i]);
      p[i] = x;
      p[i + 1] = groundAt(x, z) + 0.06 + n * 0.02 + ripple;
      p[i + 2] = z;
    }
    const normals = [];
    VertexData.ComputeNormals(p, strip.getIndices(), normals);
    strip.updateVerticesData(VertexBuffer.PositionKind, p);
    strip.updateVerticesData(VertexBuffer.NormalKind, normals);
    strip.refreshBoundingInfo();
    add(strip, cloth);
  }

  // Windsock on a pole beside the target: it lifts and swings with the wind.
  const sockAt = new Vector3(target.x + 22, groundAt(target.x + 22, target.z - 8), target.z - 8);
  const pole = add(MeshBuilder.CreateCylinder('terrain-windsock-pole', { diameterBottom: 0.11, diameterTop: 0.06, height: 6, tessellation: 12 }, scene), matte('pole', '#b9bbbd'));
  pole.position.set(sockAt.x, sockAt.y + 3, sockAt.z);
  const hoop = add(MeshBuilder.CreateTorus('terrain-windsock-hoop', { diameter: 0.6, thickness: 0.025, tessellation: 24 }, scene), pole.material);
  const orange = matte('windsock-orange', '#ff5410');
  const white = matte('windsock-white', '#f1eee6');
  for (const m of [orange, white]) {
    m.twoSidedLighting = true;
    m.emissiveColor = m.diffuseColor.scale(0.5);
  }
  const pivot = new TransformNode('windsock-pivot', scene);
  pivot.position.set(sockAt.x, sockAt.y + 5.9, sockAt.z);
  pivot.parent = root;
  hoop.parent = pivot;
  hoop.rotation.x = Math.PI / 2;
  // Five rings of cloth, each hanging from the one before.
  const rings = [];
  let parent = pivot;
  for (let i = 0; i < 5; i++) {
    const joint = new TransformNode('windsock-joint', scene);
    joint.parent = parent;
    if (i) joint.position.z = 0.48;
    const ring = add(MeshBuilder.CreateCylinder('terrain-windsock', { diameterTop: 0.58 - 0.065 * (i + 1), diameterBottom: 0.58 - 0.065 * i, height: 0.5, tessellation: 20, cap: Mesh.NO_CAP }, scene), i % 2 ? white : orange, joint);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = 0.25;
    rings.push(joint);
    parent = joint;
  }

  return {
    root,
    /** Points the sock downwind; it flies level in a fresh wind and hangs in a light one. */
    update(wind, time) {
      const speed = Math.hypot(wind.x, wind.z);
      pivot.rotation.y = Math.atan2(wind.x, wind.z) + Math.sin(time * 0.9) * 0.1 + Math.sin(time * 2.3) * 0.04;
      const droop = (1 - Math.min(1, speed / 7)) * 1.35;
      rings.forEach((r, i) => {
        r.rotation.x = droop * [0.3, 0.3, 0.2, 0.12, 0.08][i] + Math.sin(time * 5.2 - i * 1.1) * 0.045;
        r.rotation.y = Math.sin(time * 4.1 - i * 0.9) * 0.05;
      });
    },
  };
}

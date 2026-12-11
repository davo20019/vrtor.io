// The things that help you find your way: the ring round where we are, the ruler, the mark on what you pick.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import { createSoftLines, faceViewer } from '@vrtor/xr-shell';

const circle = (n, f) => Array.from({ length: n + 1 }, (_, i) => f((i / n) * Math.PI * 2));

/** A circle (or three, for a ball) of radius 1. */
export function createRing(scene, name, { ball = false, color = new Color3(1, 0.72, 0.3), alpha = 0.6, width = 1 } = {}) {
  const lines = [circle(128, (a) => new Vector3(Math.cos(a), 0, Math.sin(a)))];
  if (ball) lines.push(circle(128, (a) => new Vector3(Math.cos(a), Math.sin(a), 0)), circle(128, (a) => new Vector3(0, Math.cos(a), Math.sin(a))));
  const l = createSoftLines(scene, name, lines, { color, alpha, width, add: true });
  l.mesh.alwaysSelectAsActiveMesh = true;
  l.mesh.rotationQuaternion ??= l.mesh.rotation.toQuaternion();
  return {
    mesh: l.mesh,
    place(at, radius, turn) {
      l.mesh.position.copyFrom(at);
      l.mesh.scaling.setAll(Math.max(1e-4, radius));
      l.mesh.rotationQuaternion.copyFrom(turn);
    },
    strength: (a) => l.setColor(color, a),
    show: (on) => l.mesh.setEnabled(on),
  };
}

/** A small bright ring that faces you, round something. */
export function createMark(scene, name, rgb = '255,190,80') {
  const N = 256, tex = new DynamicTexture(name, N, scene, true);
  const c = tex.getContext();
  c.clearRect(0, 0, N, N);
  c.lineWidth = 16;
  c.strokeStyle = `rgba(${rgb},1)`;
  c.beginPath();
  c.arc(N / 2, N / 2, N / 2 - 22, 0, 7);
  c.stroke();
  tex.update();
  tex.hasAlpha = true;
  const plane = MeshBuilder.CreatePlane(name, { size: 1 }, scene);
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveTexture = m.opacityTexture = tex;
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  plane.material = m;
  plane.isPickable = false;
  plane.setEnabled(false);
  faceViewer(plane);
  return {
    plane,
    at(pos, eye, size = 0.03) {
      plane.position.copyFrom(pos);
      plane.scaling.setAll(Math.max(0.012, Vector3.Distance(pos, eye) * size));
    },
    show: (on) => plane.setEnabled(on),
  };
}

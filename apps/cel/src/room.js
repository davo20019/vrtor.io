// The room: a dim, cool lab with the two cells floating side by side over lit rings on the floor. Drawn here, a
// few thousand triangles.
//
// Frame: metres, up +y, the viewer starting at +z looking at -z, the floor at y = 0.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, VertexBuffer, VertexData } from '@babylonjs/core';

// Bigger than the furthest the orbit camera goes (main.js upperRadiusLimit), so it never ends up outside the room.
const ROOM_R = 45;

function matte(scene, name, color, specular = 0.03) {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.specularColor = new Color3(specular, specular, specular);
  return mat;
}

function glow(scene, name, color) {
  const mat = new StandardMaterial(name, scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.FromHexString(color);
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  return mat;
}

function dome(scene) {
  const mesh = MeshBuilder.CreateSphere('room-dome', { diameter: ROOM_R * 2, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const low = Color3.FromHexString('#0b1219');
  const mid = Color3.FromHexString('#14212c');
  const high = Color3.FromHexString('#20323f');
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  const colors = [];
  for (let i = 0; i < pos.length; i += 3) {
    const h = pos[i + 1] / ROOM_R;
    const c = h < 0.1 ? low : h < 0.4 ? Color3.Lerp(low, mid, (h - 0.1) / 0.3) : Color3.Lerp(mid, high, (h - 0.4) / 0.6);
    colors.push(c.r, c.g, c.b, 1);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  const mat = new StandardMaterial('room-dome', scene);
  mat.disableLighting = true;
  mat.diffuseColor = Color3.White();
  mat.emissiveColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.isPickable = false;
  return mesh;
}

/**
 * The lit ring round a pad: a flat band on the floor, bright along its middle and fading to nothing at both edges, read
 * from a mipmapped picture. (A thin glowing tube was a pixel or two high seen across the floor, and sparkled.)
 */
function band(scene, name, { x, z, r }, width = 0.05, n = 160) {
  const positions = [], uvs = [], indices = [], normals = [];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
    for (const [j, d] of [[0, -width / 2], [1, width / 2]]) {
      positions.push(x + (r + d) * c, 0.012, z + (r + d) * q);
      normals.push(0, 1, 0);
      uvs.push(k / n * 64, j);
    }
    if (k < n) indices.push(2 * k, 2 * k + 2, 2 * k + 1, 2 * k + 1, 2 * k + 2, 2 * k + 3);
  }
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, normals, uvs, indices }).applyToMesh(mesh);
  return mesh;
}

let fadeTexture = null;
/** Opaque along the middle, clear at both edges. */
function fade(scene) {
  if (fadeTexture) return fadeTexture;
  const t = new DynamicTexture('ring-fade', { width: 4, height: 64 }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const ctx = t.getContext();
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.35, 'rgba(255,255,255,1)');
  g.addColorStop(0.65, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.clearRect(0, 0, 4, 64);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  t.update();
  t.hasAlpha = true;
  t.wrapV = Texture.CLAMP_ADDRESSMODE;
  fadeTexture = t;
  return t;
}

/** `spots`: where each cell floats, { x, z, r } (the ring under it). */
export function createRoom(scene, spots) {
  const walls = dome(scene);
  const floor = MeshBuilder.CreateDisc('room-floor', { radius: ROOM_R - 0.5, tessellation: 64 }, scene);
  floor.rotation.x = Math.PI / 2;
  floor.material = matte(scene, 'room-floor', '#111a22', 0.08);
  floor.isPickable = true;
  const env = [walls, floor];
  for (const [i, s] of spots.entries()) {
    const pad = MeshBuilder.CreateDisc(`pad-${i}`, { radius: s.r, tessellation: 72 }, scene);
    pad.rotation.x = Math.PI / 2;
    pad.position.set(s.x, 0.004, s.z);
    pad.material = matte(scene, `pad-${i}`, '#16232e', 0.1);
    pad.isPickable = false;
    const ring = band(scene, `ring-${i}`, s);
    ring.material = glow(scene, `ring-${i}`, '#5fb3c9');
    ring.material.opacityTexture = fade(scene);
    ring.isPickable = false;
    env.push(pad, ring);
  }
  return { floors: [floor], envMeshes: env };
}

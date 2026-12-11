// The studio the Roadster is shown in, as in Tesla's film: a seamless pale grey sweep, floor into wall with no
// corner, under one very large soft light. With the lights out it goes nearly black, the car drawn by its own
// lamps and one hard light from the side. The only file it loads is the car's soft shadow on the floor, baked in
// Blender from the model itself (assets-src/roadster/assemble.py).
//
// Frame: metres, Babylon's (the glTF loader's root turns the model into it). Up +y, the car's nose +z,
// the car's left -x, the floor at y = 0.
import { Color3, Constants, Mesh, MeshBuilder, PBRMaterial, RawCubeTexture, Texture, ToHalfFloat, TransformNode, VertexBuffer } from '@babylonjs/core';

const ROOM_R = 20;
/** The patch of floor the baked shadow covers, metres (across, along the car): SHADOW in assemble.py. */
const SHADOW = [5, 8];

/** A material that only glows: its vertex colours or `color`, `power` times over. */
function glow(scene, name, color = '#ffffff', power = 1) {
  const mat = new PBRMaterial(name, scene);
  mat.unlit = true;
  mat.albedoColor = Color3.FromHexString(color).toLinearSpace().scale(power);
  mat.backFaceCulling = false;
  return mat;
}
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** A colour from [[at, '#hex'], ...], eased between. Linear light. */
function ramp(stops, v) {
  let k = 1;
  while (k < stops.length - 1 && v > stops[k][0]) k++;
  const [a, b] = [stops[k - 1], stops[k]];
  return Color3.Lerp(Color3.FromHexString(a[1]).toLinearSpace(), Color3.FromHexString(b[1]).toLinearSpace(), smooth((v - a[0]) / (b[0] - a[0])));
}
function paint(mesh, colorAt) {
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  const colors = [];
  for (let i = 0; i < pos.length; i += 3) {
    const c = colorAt(pos[i], pos[i + 1], pos[i + 2]);
    colors.push(c.r, c.g, c.b, 1);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
}

const WALL = '#c3c2c6';
const ROOM = [[-1, '#8d8c90'], [-0.05, '#a9a8ac'], [0.0, WALL], [0.2, '#cccbcf'], [0.48, '#7c7c80'], [0.7, '#262628'], [1, '#1c1c1e']];
const GROUND = [[0, '#a3a2a6'], [3, '#a6a5a9'], [8, '#bab9bd'], [ROOM_R, WALL]];

/**
 * What the car mirrors, worked out in HDR rather than rendered: the room, the shade under the car, and the
 * soft lights, which nobody sees except in the paint and the glass. Returns a cube texture still to be filtered (main.js).
 */
export function reflections(scene, size = 256) {
  const eye = [0, 0.9, 0];                  // where the mirrored world is seen from
  const steps = 512;                        // the ramps, looked up
  const table = (stops, lo, hi) => Array.from({ length: steps + 1 }, (_, i) => ramp(stops, lo + ((hi - lo) * i) / steps));
  const room = table(ROOM, -1, 1);
  const ground = table(GROUND, 0, ROOM_R);
  const box = (a, b, half, soft) => smooth((half[0] - Math.abs(a)) / soft + 0.5) * smooth((half[1] - Math.abs(b)) / soft + 0.5);
  const radiance = (x, y, z) => {
    let c;
    let k = 1;
    if (y < -0.001) {
      const t = eye[1] / -y;
      const gx = x * t;
      const gz = z * t;
      const r = Math.hypot(gx, gz);
      c = ground[Math.min(steps, Math.round((Math.min(r, ROOM_R) / ROOM_R) * steps))];
      k = 1 - 0.9 * box(gx, gz, [1.25, 2.6], 1.4);
    } else c = room[Math.round(((y + 1) / 2) * steps)];
    let l = 0;
    if (y > 0.05) {
      const t = (6.5 - eye[1]) / y;
      l += 1.7 * box(x * t, z * t - 0.5, [3.4, 5.6], 0.7);
      // and a smaller one out to each side
      l += 1.7 * box(Math.abs(x * t) - 6.6, z * t + 2.2, [2.0, 3.4], 0.7);
    }
    if (x < -0.05) {
      const t = 10 / -x;
      l += 0.9 * box(z * t, y * t + eye[1] - 4.4, [6.5, 1.1], 0.8);
    }
    return [c.r * k + l, c.g * k + l * 0.985, c.b * k + l * 0.965];
  };
  const faces = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];
  const one = ToHalfFloat(1);
  const data = faces.map(([n, u, v]) => {
    const out = new Uint16Array(size * size * 4);
    for (let j = 0, o = 0; j < size; j++) for (let i = 0; i < size; i++, o += 4) {
      const a = ((i + 0.5) / size) * 2 - 1;
      const b = ((j + 0.5) / size) * 2 - 1;
      const d = [0, 1, 2].map((q) => n[q] + a * u[q] + b * v[q]);
      const len = Math.hypot(...d);
      const c = radiance(d[0] / len, d[1] / len, d[2] / len);
      out[o] = ToHalfFloat(c[0]);
      out[o + 1] = ToHalfFloat(c[1]);
      out[o + 2] = ToHalfFloat(c[2]);
      out[o + 3] = one;
    }
    return out;
  });
  const cube = new RawCubeTexture(scene, data, size, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_HALF_FLOAT, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  cube.gammaSpace = false;
  cube.name = 'studio-reflections';
  return cube;
}

export function createStudio(scene, base) {
  // The room: the wall's pale grey at the horizon, darker overhead.
  const walls = MeshBuilder.CreateSphere('studio-walls', { diameter: ROOM_R * 2, segments: 64, sideOrientation: Mesh.BACKSIDE }, scene);
  paint(walls, (x, y) => ramp(ROOM, y / ROOM_R));
  walls.material = glow(scene, 'studio-walls');
  walls.isPickable = false;

  // The floor: brightest under the light, the wall's colour where they meet.
  const floor = new Mesh('studio-floor', scene);
  {
    const RINGS = 48;
    const SEG = 72;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++) {
      const r = (ROOM_R - 0.01) * (i / RINGS);
      const a = (j / SEG) * Math.PI * 2;
      pos.push(r * Math.cos(a), 0, r * Math.sin(a));
    }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
      const a = i * (SEG + 1) + j;
      idx.push(a, a + 1, a + SEG + 1, a + 1, a + SEG + 2, a + SEG + 1);
    }
    floor.setVerticesData(VertexBuffer.PositionKind, pos);
    floor.setVerticesData(VertexBuffer.NormalKind, pos.map((_, i) => (i % 3 === 1 ? 1 : 0)));
    floor.setIndices(idx);
  }
  paint(floor, (x, y, z) => ramp(GROUND, Math.hypot(x, z)));
  floor.material = glow(scene, 'studio-floor');

  // The car stands on `table`, which turns (main.js).
  const table = new TransformNode('turntable', scene);
  const shade = MeshBuilder.CreateGround('car-shadow', { width: SHADOW[0], height: SHADOW[1] }, scene);
  shade.material = glow(scene, 'car-shadow', '#000000');
  shade.material.opacityTexture = new Texture(`${base}models/shadow.webp?v=20261210a`, scene);
  shade.material.opacityTexture.getAlphaFromRGB = true;
  shade.material.disableDepthWrite = true;
  shade.position.y = 0.003;
  shade.isPickable = false;
  shade.parent = table;

  return {
    table,
    floors: [floor],
    /** 1: lights on; 0: out. */
    dim(k) {
      const v = 0.004 + 0.996 * k;
      walls.material.albedoColor.set(v, v, v);
      floor.material.albedoColor.set(v, v, v);
    },
  };
}

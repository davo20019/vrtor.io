// The House of the Vettii's paintings, hung on the walls they are painted on (public/fresco/frescoes.json).
// Each picture is a photograph of the wall today, straightened and cut to its real size. An entry gives the room,
// the wall (two ends in the plan's pixels, the frame of vettii-plan.js), where along it the picture's left edge is
// as seen from inside the room, how high its bottom edge is above the floor, and its width and height in metres.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Texture } from '@babylonjs/core';
import { ENTRANCE, M, ROOMS, WALLS } from './vettii-plan.js';
import { FL } from './vettii.js';

const BASE = import.meta.env.BASE_URL;

// The photographs were scaled taking room n's back wall as 3.86 m wide; the plan, fitted to the house's mapped
// outline, makes it 3.17 m. The plan rules, so rooms n and p are scaled by the ratio (dado and pictures together).
const SCALE = { n: 0.82, p: 0.884 };   // p: its east wall, 3.86 m in the photographs, is 3.41 m between the plan's walls
// Places that are not rooms in the plan's list: a point inside each, to tell which face of a wall is theirs.
const INSIDE = { fauces: [(ENTRANCE[0][0] + ENTRANCE[1][0]) / 2, ENTRANCE[0][1]] };

/** A graffito: letters scratched through the whitewash, so a little lighter and greyer than the wall. */
function scratched(scene, lines, w, h) {
  const W = 1024, H = Math.round((W * h) / w);
  const t = new DynamicTexture('graffito', { width: W, height: H }, scene, true);
  const g = t.getContext();
  g.clearRect(0, 0, W, H);
  let size = Math.floor(H / (lines.length + 0.6));
  g.font = `italic 400 ${size}px Georgia, serif`;
  const widest = Math.max(...lines.map((l, i) => g.measureText(l).width + i * size * 0.15));
  if (widest > W * 0.92) { size = Math.floor((size * W * 0.92) / widest); g.font = `italic 400 ${size}px Georgia, serif`; }
  g.textBaseline = 'middle';
  lines.forEach((line, i) => {
    const y = (i + 0.8) * size;
    g.strokeStyle = 'rgba(70,64,56,0.55)'; g.lineWidth = Math.max(2, size / 22); g.strokeText(line, W * 0.04 + i * size * 0.15, y + 2);
    g.strokeStyle = 'rgba(235,230,218,0.9)'; g.lineWidth = Math.max(1.5, size / 30); g.strokeText(line, W * 0.04 + i * size * 0.15, y);
  });
  t.hasAlpha = true;
  t.update();
  return t;
}

/** The wall in WALLS nearest the segment given, so a picture lies on that wall's face. */
function nearestWall([x1, y1, x2, y2]) {
  let best = null;
  for (const w of WALLS) {
    if (!w[4]) continue;
    const [a, b, c, d] = w, ux = c - a, uy = d - b, L = Math.hypot(ux, uy);
    const along = (x, y) => ((x - a) * ux + (y - b) * uy) / L, off = (x, y) => Math.abs((x - a) * uy - (y - b) * ux) / L;
    const cos = Math.abs(((x2 - x1) * ux + (y2 - y1) * uy) / (Math.hypot(x2 - x1, y2 - y1) * L));
    if (cos < 0.95) continue;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, t = along(mx, my);
    const d2 = off(mx, my) + Math.max(0, -t, t - L);
    if (!best || d2 < best.d) best = { w, d: d2 };
  }
  return best && best.d < 30 ? best.w : null;
}

// Scratched, not painted: CIL IV 4592, on the white plaster of the vestibule's left wall as you come in, 0.13 m
// long, just above the socle (Sogliano); how far along the wall is not published.
const GRAFFITI = [
  { room: 'fauces', wall: [925, 635, 847, 635], from: 1.4, y0: 1.08, w: 0.13, h: 0.075, text: ['EVTYCHIS', 'GRAECA A II', 'MORIBVS BELLIS'],
    title: 'Scratched by the door, CIL IV 4592', en: '"Eutychis, a Greek woman, of pleasant ways, 2 asses": an advertisement for a woman selling sex, for the price of about two cups of ordinary wine.' },
];

export async function hangFrescoes(scene) {
  let list = [];
  try {
    const r = await fetch(`${BASE}fresco/frescoes.json`);
    if (r.ok) list = await r.json();
  } catch { /* no paintings yet */ }
  list = [...list, ...GRAFFITI];
  const meshes = [], captions = [];
  for (const f of list) {
    const k = SCALE[f.room] ?? 1, w = f.w * k, h = f.h * k, from = f.from * k, y0 = f.y0 * k;
    const room = ROOMS[f.room], inside = INSIDE[f.room];
    const wall = nearestWall(f.wall) ?? [...f.wall, 0];
    const [a, b, c, d, t] = wall;
    // The face toward the room: half the wall's thickness from its middle line, on the room's side.
    const [cx, cy] = inside ?? (room ? [(room.box[0] + room.box[2]) / 2, (room.box[1] + room.box[3]) / 2] : [(f.wall[0] + f.wall[2]) / 2, (f.wall[1] + f.wall[3]) / 2]);
    const L = Math.hypot(c - a, d - b), nx0 = -(d - b) / L, ny0 = (c - a) / L, side = Math.sign((cx - a) * nx0 + (cy - b) * ny0) || 1;
    // The picture's wall stretch is the one the entry gives, moved onto the wall's face.
    const half = t / 2, onLine = (x, y) => { const k = ((x - a) * (c - a) + (y - b) * (d - b)) / (L * L); return [a + (c - a) * k, b + (d - b) * k]; };
    const [e0x, e0y] = onLine(f.wall[0], f.wall[1]), [e1x, e1y] = onLine(f.wall[2], f.wall[3]);
    const [p0x, p0z] = M(e0x + nx0 * side * half, e0y + ny0 * side * half), [p1x, p1z] = M(e1x + nx0 * side * half, e1y + ny0 * side * half);
    const [wx, wz] = M(a, b), [ix, iz] = M(a + nx0 * side * 10, b + ny0 * side * 10);
    let nx = ix - wx, nz = iz - wz; const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;   // into the room, in the world
    // As seen facing the wall: right is (f.z, -f.x) with f = -n.
    const rx = -nz, rz = nx;
    const s0 = p0x * rx + p0z * rz, s1 = p1x * rx + p1z * rz;
    const [lx, lz] = s0 < s1 ? [p0x, p0z] : [p1x, p1z];
    const x = lx + rx * (from + w / 2) + nx * (f.text ? 0.008 : 0.012), z = lz + rz * (from + w / 2) + nz * (f.text ? 0.008 : 0.012);
    const plane = MeshBuilder.CreatePlane(`fresco-${f.file ?? 'graffito'}`, { width: w, height: h }, scene);
    plane.position.set(x, FL + y0 + h / 2, z);
    plane.rotation.y = Math.atan2(-nx, -nz);
    const m = new StandardMaterial(`fresco-${f.file ?? 'graffito'}`, scene);
    const tex = f.text ? scratched(scene, f.text, w, h) : new Texture(`${BASE}fresco/${f.file}`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
    tex.anisotropicFilteringLevel = 8;
    tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    m.diffuseTexture = tex;
    // Graffiti, and walls whose lost parts are cut out (webp with alpha), show the painted wall behind.
    if (f.text || /\.(webp|png)$/.test(f.file ?? '')) { tex.hasAlpha = true; m.useAlphaFromDiffuseTexture = true; m.transparencyMode = 1; m.alphaCutOff = 0.4; }
    m.specularColor = new Color3(0.06, 0.06, 0.05);
    m.specularPower = 12;
    plane.material = m;
    plane.isPickable = false;
    plane.receiveShadows = true;
    plane.freezeWorldMatrix();
    meshes.push(plane);
    if (f.en) captions.push({ x, y: FL + y0 + h / 2, z, nx, nz, w, h, title: f.title, en: f.en, small: f.text });
  }
  return { meshes, captions };
}

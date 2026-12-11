// What you are pointing at, out of a million and more points: whichever lies nearest the line you point along.
import { Matrix, Vector3 } from '@babylonjs/core';

const inv = new Matrix(), o = new Vector3(), d = new Vector3();

/** `origin`, `dir` in the room; `cone`: how wide of the mark still counts (rad). Returns { layer, i, part, p, off } or null. */
export function pickPoint(layers, map, origin, dir, cone) {
  let best = null;
  const take = (off, layer, part, i, p) => {
    if (off < (best?.off ?? cone)) best = { layer, part, i, p, off };
  };
  for (const l of layers.list) {
    if (!l.kind || !(l.bright > 0.1)) continue;
    if (l.at) {
      // One by one.
      const p = map.toMap(origin), dirMap = map.toMap(origin.add(dir)).map((x, k) => (x - p[k]) / map.scale);
      for (let i = 0; i < l.n; i++) {
        const q = l.at(i);
        const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2];
        const along = x * dirMap[0] + y * dirMap[1] + z * dirMap[2];
        if (along <= 0.12 * map.scale) continue;
        const r2 = x * x + y * y + z * z, off = Math.sqrt(Math.max(0, r2 - along * along)) / along;
        if (off >= cone) continue;
        if (l.kind === 'star') {
          const m = l.magnitude(i) + 5 * Math.log10(Math.sqrt(r2) / 32.616) - 5 * Math.log10(Math.max(1, map.scale / 9));
          if (m > 6.3) continue;
          take(off + Math.max(0, m) * 0.0012, l, null, i, q);
        } else take(off, l, null, i, q);
      }
      continue;
    }
    for (const part of l.parts) {
      if (!part.seen) continue;
      part.matrix.invertToRef(inv);
      Vector3.TransformCoordinatesToRef(origin, inv, o);
      Vector3.TransformNormalToRef(dir, inv, d);
      if (part.radius) {
        // A whole chunk well off the line has nothing to offer.
        const t = Vector3.Dot(o, d) / d.lengthSquared();
        const gap = t > 0 ? o.length() : Math.hypot(o.x - d.x * t, o.y - d.y * t, o.z - d.z * t);
        const r = part.radius / part.unit;
        if (gap > r + cone * (o.length() + r)) continue;
      }
      const len = d.length(), s = 1 / len;
      const dx = d.x * s, dy = d.y * s, dz = d.z * s, K = 1 / 32767;
      const a = part.shorts, n = Math.floor(part.count * (l.share ? l.share(layers.share) : 1)), near = 0.12 * len;
      for (let i = 0, k = 0; i < n; i++, k += 4) {
        const x = a[k] * K - o.x, y = a[k + 1] * K - o.y, z = a[k + 2] * K - o.z;
        const along = x * dx + y * dy + z * dz;
        if (along <= near) continue;
        const px = x - dx * along, py = y - dy * along, pz = z - dz * along;
        const off2 = (px * px + py * py + pz * pz) / (along * along);
        if (off2 >= cone * cone) continue;
        // Of two as near the line, the one nearer you.
        const off = Math.sqrt(off2) + 0.004 * Math.min(1, along / len / 8);
        if (off < (best?.off ?? cone)) take(off, l, part, i, [0, 1, 2].map((j) => part.origin[j] + a[k + j] * K * part.unit));
      }
    }
  }
  return best;
}

// The Valley of the Kings round KV62, simplified: a gravel floor about 50 m across running north and south, the
// hillside rising just west of the stair (Carter: the stair was cut "in the side of a small hillock"), scree slopes and
// cliffs on both sides. Heights in metres above the stair's top. Not surveyed: a stand-in for the real valley's shape.
import { fbm } from './geo.js';

export function valley(x, z) {
  // Flat round the stair's mouth, whatever the cells of the terrain mesh do.
  if (x > 12.5 && x < 24 && Math.abs(z - 4.3) < 5) return 0;
  const centre = 40 + 14 * Math.sin(z / 70) + 6 * Math.sin(z / 23 + 2);
  const half = 27 + 6 * Math.sin(z / 41 + 1) + (z < -60 ? -6 : 0);
  const d = Math.abs(x - centre) - half;
  if (d <= 0) return 0;
  // Scree at about 30°, then the cliff, then a broken plateau.
  const scree = Math.min(d, 26) * 0.58;
  const cliff = d > 26 ? Math.min(d - 26, 22) * 2.8 : 0;
  const top = d > 48 ? (d - 48) * 0.25 : 0;
  const rough = (1 + fbm(x * 0.04, 0, z * 0.04, 3) * 0.5) * Math.min(1, d / 10);
  return (scree + cliff + top) * rough + Math.max(0, fbm(x * 0.12, 1, z * 0.12, 2)) * Math.min(3, d * 0.2);
}

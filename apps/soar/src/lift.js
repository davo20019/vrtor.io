// The air over the valley on a fine summer day, around noon: a light breeze from the west-southwest over the ridges,
// almost still down in the valley; the breeze rising where it meets a slope (ridge lift) and sinking behind it; and
// columns of warm air coming off the sunny meadows and slopes (thermals), which is what birds and paragliders circle in
// to climb. Choughs and kites circle in these (birds.js), and the fair-weather cumulus sit on top of them.

/** Breeze above the ridges: from 250 degrees, 3 m/s. */
const FROM = (250 * Math.PI) / 180;
const BREEZE = 3;
/** Cloud base, metres above the valley floor at Lauterbrunnen (about 3,100 m above the sea). */
export const CLOUD_BASE = 2305;

/**
 * Thermals: where they rise from (LV95 east, north), how strong at their core (m/s), and how wide (m).
 * Sunny meadows and slopes that pilots fly from: the terraces of Mürren, Gimmelwald and Wengen, Isenfluh, the slopes under
 * Männlichen and Kleine Scheidegg, the Schilthorn's flank, the meadows above Stechelberg.
 */
const SOURCES = [
  [2634900, 1156300, 3.0, 120], [2634350, 1157150, 2.6, 110], [2634500, 1155250, 2.4, 100], [2637300, 1161650, 3.2, 130],
  [2635000, 1163050, 2.5, 110], [2638600, 1162050, 3.4, 140], [2640050, 1159750, 3.0, 130], [2632700, 1156900, 2.8, 120],
  [2636850, 1158250, 2.2, 90], [2636150, 1154300, 2.4, 100], [2639200, 1160700, 2.8, 120],
];

export function createAir(terrain) {
  const [E0, N0] = terrain.meta.center.lv95;
  const toX = Math.sin(FROM + Math.PI), toZ = Math.cos(FROM + Math.PI);
  const thermals = SOURCES.map(([e, n, core, width]) => {
    const x = e - E0, z = n - N0;
    return { x, z, core, width, ground: terrain.groundAt(x, z) };
  });
  const g = terrain.groundAt;
  /** The air's own movement at a point (m/s), into out. */
  function at(x, y, z, t, out) {
    const ground = g(x, z);
    const h = Math.max(0, y - ground);
    // The breeze: weak in the valley's lee, full above the ridges.
    const exposed = Math.min(1, Math.max(0.2, (y - 900) / 1200));
    const w = BREEZE * exposed;
    out.x = toX * w;
    out.z = toZ * w;
    // Ridge lift: the breeze's climb over the ground ahead of it, fading with height above the slope.
    const ahead = g(x + toX * 25, z + toZ * 25), behind = g(x - toX * 25, z - toZ * 25);
    const slope = Math.max(-1.5, Math.min(2.5, (ahead - behind) / 50));
    let up = w * slope * Math.exp(-h / 220) * 0.9;
    up = Math.max(-1.2, Math.min(3.2, up));
    // Thermals: each leaning downwind with height, strongest in its middle, fading out at its base and at cloud base.
    for (const th of thermals) {
      const above = y - th.ground;
      if (above < 0 || y > CLOUD_BASE + 80) continue;
      const lean = above * 0.18;
      const dx = x - (th.x + out.x * lean / BREEZE), dz = z - (th.z + out.z * lean / BREEZE);
      const r2 = (dx * dx + dz * dz) / (th.width * th.width);
      if (r2 > 9) continue;
      // Some breathe: a thermal comes and goes over a few minutes.
      const breath = 0.75 + 0.25 * Math.sin(t / 47 + th.x * 0.01);
      const base = Math.min(1, above / 60), top = Math.min(1, Math.max(0, (CLOUD_BASE - y) / 250));
      // Rising in the middle, a ring of sinking air round it.
      up += th.core * breath * base * top * (Math.exp(-r2) - 0.18 * Math.exp(-r2 / 4));
    }
    // A little general sink in still air, as there always is between the lifting places.
    out.y = up - 0.15;
    return out;
  }
  return { at, thermals };
}

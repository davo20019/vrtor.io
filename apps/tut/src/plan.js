// KV62 in numbers. Metres; x east, y up, z north; origin at the Antechamber's inner south-west corner on its floor.
//
// Sizes are the Theban Mapping Project's (KV62 chamber table and plan sheet KV62_1, drawn by Walton Chan), checked
// against Carter and Mace, The Tomb of Tut.ankh.Amen I (1923). Heights come from the TMP plan's spot heights:
// stair top 170.550, stair foot 166.745, Antechamber floor 163.365, ceiling 166.123 (so the stair drops 3.805 m and
// the passage 3.380 m). Inside the Antechamber, objects stand where the 1:10 plan by Lindsley Hall and Walter Hauser
// (Griffith Institute, Carter MSS i.G.11) draws them, read at 172 px/m (about ±5 to 10 cm).
export const ROOM = { w: 3.55, l: 7.86, h: 2.75 };

/** The second doorway (TMP Gate I, Carter no. 13), in the east wall: 1.53 wide, 1.97 high, 0.91 deep. */
export const GATE_I = { x0: ROOM.w, x1: ROOM.w + 0.91, z0: 3.55, z1: 3.55 + 1.53, h: 1.97 };
export const AXIS_Z = (GATE_I.z0 + GATE_I.z1) / 2; // the passage's centre line, 4.315

/** The descending passage (TMP Corridor B): 7.67 long, 1.66 wide, 1.98 high measured vertically. */
export const PASSAGE = { x0: GATE_I.x1, x1: GATE_I.x1 + 7.67, w: 1.66, h: 1.98, drop: 3.38 };

/** The first doorway (TMP Gate B, Carter no. 4): 1.57 wide, 2.18 high, 0.99 deep, its floor at the stair's foot. */
export const GATE_B = { x0: PASSAGE.x1, x1: PASSAGE.x1 + 0.99, w: 1.57, h: 2.18, y: PASSAGE.drop };

/**
 * The stair (TMP Entryway A): sixteen steps, 1.66 wide, 5.61 long in all, dropping 3.805 m. The TMP section scales
 * at about 0.24 rise and 0.27 to 0.28 tread; here 16 risers of 0.2378 and treads of 0.29 over 4.64 m, with the rest a
 * landing in front of the doorway. The west end is roofed by the rock "10 feet high" (Carter), from about 1.3 m
 * east of the doorway (TMP section).
 */
export const STAIR = { x0: GATE_B.x1, landing: 0.97, n: 16, rise: 3.805 / 16, tread: 0.29, w: 1.66, roofTo: GATE_B.x1 + 1.3, roofH: 3.05 };
STAIR.x1 = STAIR.x0 + STAIR.landing + STAIR.n * STAIR.tread; // 18.74
export const GROUND = GATE_B.y + 3.805; // 7.185

/** Floor height of the passage at x. */
export const passageFloor = (x) => (PASSAGE.drop * (x - PASSAGE.x0)) / (PASSAGE.x1 - PASSAGE.x0);
/** Floor height of the stair at x (top of the tread you stand on). */
export function stairFloor(x) {
  const t = x - STAIR.x0 - STAIR.landing;
  if (t <= 0) return GATE_B.y;
  const k = Math.min(STAIR.n - 1, Math.floor(t / STAIR.tread));
  return GATE_B.y + (k + 1) * STAIR.rise;
}

/** The second doorway's blocking: where it stands in the doorway, and Carter's breach "in the upper left hand corner". */
export const BLOCK13 = { x0: GATE_I.x1 - 0.34, x1: GATE_I.x1 };
export const BREACH = { z: GATE_I.z0 + 0.27, y: 1.58 };
/** The breach as it grew: the testing-rod's hole, the candle's, then "so that we both could see". [half-width, half-height] */
export const BREACH_SIZES = { rod: [0.03, 0.025], candle: [0.09, 0.075], torch: [0.16, 0.13] };

/** The first doorway's blocking, in the outer part of the doorway; Carter's peephole of 5 November was refilled. */
export const BLOCK4 = { x0: GATE_B.x1 - 0.45, x1: GATE_B.x1 };

/** The north wall: a plastered rubble partition, its doorway 1.38 wide (i.G.11, E 1.13 to 2.52). No height was ever recorded: 1.9 here. */
export const DOOR28 = { x0: 1.13, x1: 2.52, h: 1.9, z: ROOM.l };

/** The Annexe doorway (TMP Gate Ia; Carter 171): in the west wall at its south end, 1.00 wide, 1.44 high (TMP; Carter gives 37 by 51 inches). */
export const DOOR171 = { z0: 0.93, z1: 1.9, h: 1.44 };

/** The Valley of the Kings, KV62: 25.7402 N, 32.6014 E. The stair's axis is 271.7°: it runs down almost due west. */
export const SITE = { lat: 25.7402, lon: 32.6014 };
/**
 * The sun at half past two on 26 November 1922 (UTC+2), NOAA's equations: 27.3° up, 226.1° round from north. Carter
 * found the second doorway "in the middle of the afternoon"; one reading of his pocket diary has "about 2pm", another a
 * corrected hour. The breach itself came later, after the last debris was cleared, but no daylight reaches it.
 */
export const SUN = { alt: (27.3 * Math.PI) / 180, az: (226.1 * Math.PI) / 180 };

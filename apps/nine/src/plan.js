// The Kärntnertortheater as it stood on 7 May 1824, in metres. Every number says where it comes from:
//   [C57] Contant and de Filippi, Parallèle des principaux théâtres modernes de l'Europe (Paris 1860), pl. 57, the plan,
//         measured off its metre bar (60.0 px/m; its Vienna-foot bar reads 2.2% longer).
//   [C58] the same, pl. 58, the long section (57.85 px/m), for heights.
//   [E20] the interior engraving of about 1820, Austrian National Library 77.012A (tiers, parapets, chandelier).
//   [S21] Franz Xaver Stöber, Orchester im k.k. Hoftheater nächst dem Kärnthnerthore (Wiener Zeitschrift, 1821).
//   [inf] inferred: no drawing or text gives it.
// Axes: x across the house (+x is the right hand of someone in the parterre facing the stage), y up from the front
// parterre floor, z along the axis from the curtain line (0) to the stage (+z) and the back of the house (-z).

export const STAGE = {
  depth: 20.88,          // back wall to curtain line [C57]
  halfWidth: 10.27,      // 20.53 wall to wall [C57]
  floor: 1.56,           // stage floor above the front parterre at the curtain line [C58]
  rake: 1 / 21,          // 58 px over 1240 px [C58]
  apron: 1.28,           // curtain line to the curved stage edge on the axis [C57]
  apronSide: 0.55,       // the edge's depth at the proscenium jambs [C57, read off the curve]
  set: 11.5,             // the closed set's back cloth, about half way up the stage [inf]
};
export const stageY = (z) => STAGE.floor + Math.max(0, z) * STAGE.rake;

export const PROSC = {
  half: 6.76,            // 13.52 wide at the curtain line [C57]
  halfFace: 7.6,         // 15.20 at the auditorium face: the jambs are splayed [C57]
  thick: 1.25,           // wall thickness [C57]
  top: STAGE.floor + 12.45, // soffit 12.45 above the stage [C58]
};

export const PIT = {        // the railed orchestra space, at parterre level [C57]
  front: -STAGE.apron,      // it starts at the stage edge
  depth: 3.0,
  half: 6.86,               // 13.72 between the rail lines
  rail: 0.95,               // rail height [S21: about hip height] [inf]
};

export const HOUSE = {
  innerHalf: 10.17,      // 20.33 between the main side walls [C57]
  back: -21.03,          // curtain line to the rear wall on the axis [C57]
  apex: -16.03,          // curtain line to the rear box front [C57]
  ceiling: 17.44,        // flat, on joists [C58]
  cornice: 16.94,        // [C58]
};

/** The box fronts on the right-hand side, from the proscenium round to the axis at the back [C57]: parallel at first
 *  (15.17 m apart 3.9 m from the curtain line), converging in straight lines (13.00 apart 10.5 m in), then closing in a
 *  shallow arc to the rear apex 16.03 m from the curtain line. The left side is the mirror. */
export const FRONT = (() => {
  const pts = [[PROSC.halfFace, -PROSC.thick], [7.585, -3.88], [6.5, -10.5], [6.05, -13.25]];
  // Arc: a quadratic curve leaving the straight line along its own direction and arriving square to the axis.
  const D = pts[3], Q = [D[0] - 0.163 * (D[1] - HOUSE.apex), HOUSE.apex], A = [0, HOUSE.apex];
  for (let i = 1; i <= 14; i++) {
    const t = i / 14, u = 1 - t;
    pts.push([u * u * D[0] + 2 * u * t * Q[0] + t * t * A[0], u * u * D[1] + 2 * u * t * Q[1] + t * t * A[1]]);
  }
  return pts;
})();

/** Floor heights of the levels of boxes, and their parapet tops. Ground boxes and tier 1 are measured [C58]; the
 *  engraving of about 1820 [E20] shows five tiers above the ground boxes where the 1860 section has four, so the
 *  upper four are spaced evenly under the cornice [inf]. Patterns of the parapet fronts are read off [E20]. */
export const TIERS = [
  { floor: 1.6, top: 2.51, pattern: 'plain', ground: true },   // ground boxes, sides only [C57, C58]
  { floor: 4.6, top: 5.5, pattern: 'swags' },                  // [C58] floor 4.60, parapet 5.50; swags [E20]
  { floor: 7.15, top: 8.0, pattern: 'scrolls' },               // [inf] spacing; scrolls [E20]
  { floor: 9.7, top: 10.55, pattern: 'arcade' },               // arcade [E20]
  { floor: 12.25, top: 13.1, pattern: 'lattice' },             // lattice [E20]
  { floor: 14.75, top: 15.6, pattern: 'rings' },               // rings [E20]; the gallery under the ceiling
];
export const BOX = {
  pitch: 1.63,           // mean partition pitch of the ground boxes [C57]
  depth: 1.9,            // 0.9 to 2.0 at ground level [C57]; upper tiers [inf]
  groundFrom: -3.88, groundTo: -12.05, // ground boxes along the sides only [C57]
};

/** The parterre floor rises toward the back [C58]: level under the first rows, then about 12% near the back. */
export const parterreY = (z) => (z > -4.3 ? 0 : z > -11.6 ? (-4.3 - z) * 0.04 : 0.292 + (-11.6 - z) * 0.12);

/** Gesperrte Sitze: 13 rows each side of a 0.92 m aisle, 0.61 m apart, the first right behind the orchestra rail,
 *  each half row 5.5 m long; standing rails behind [C57]. */
export const SEATS = { rows: 13, first: -4.65, pitch: 0.61, aisle: 0.46, half: 5.5, seat: 0.55 };
export const STANDING = { rails: 6, first: -12.6, pitch: 0.95 };

/** The court box: the old house's plan of 1748 puts it at the back in the middle (ÖNB LW 72849-C); here on tier 1,
 *  three bays wide [inf]. Empty on 7 May 1824: the Emperor had left for Linz and Prague on 5 May (Wiener Zeitung). */
export const COURT = { tier: 1, bays: 2 };

/** The chandelier of the engraving [E20]: a crown with a ring of lights over the middle of the house. Size and fuel
 *  are not recorded; candles are assumed (gas came to Vienna's streets in 1818, nobody dates it in this house). */
export const CHANDELIER = { x: 0, z: -9.2, y: 10.2, radius: 1.35, lights: 32, tiers: 2 };

/** Risers for the back of the orchestra: the "Gerüst" Stubenrauch's stage carpenters put up for concerts [inf: no plan
 *  of the evening survives; height and extent are conjecture]. Three arcs about the point the players face. */
export const RISERS = { cx: -0.2, cz: 0.25, a0: -82, a1: 96, bands: [[4.2, 5.05, 0.22], [5.05, 5.8, 0.44], [5.8, 7.1, 0.66]] };
export function riserY(x, z) {
  const dx = x - RISERS.cx, dz = z - RISERS.cz, r = Math.hypot(dx, dz), a = (Math.atan2(dx, dz) * 180) / Math.PI;
  if (a < RISERS.a0 || a > RISERS.a1) return 0;
  for (const [r0, r1, h] of RISERS.bands) if (r >= r0 && r < r1) return h;
  return 0;
}

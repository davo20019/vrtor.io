// The House of the Vettii (VI.15.1), traced wall by wall from Mau's plan (Pompeii, its Life and Art, 1899, fig. 158,
// in its pixels: about 25.2 to the metre) and laid on OpenStreetMap's outline of the house by its four corners
// (within 0.4 m). Letters are Mau's room letters.

/** Plan pixels to the scene: x east, z north (metres). */
export const M = (px, py) => [0.03577 * px + 0.017109 * py - 43.128, 0.017109 * px - 0.03577 * py + 308.4];
export const PX = 0.03965;

/** Walls: [x1, y1, x2, y2, thickness px]. Doorways are the gaps between them. */
export const WALLS = [
  // Outer walls (the east one broken by the entrance, the south by the back door).
  [119, 48, 119, 1030, 15], [112, 82, 505, 82, 14], [933, 58, 927, 576, 15], [926, 642, 918, 982, 15],
  [115, 1030, 765, 977, 15], [820, 980, 925, 975, 15],
  // North: the big rooms r and q off the peristyle, the small peristyle s.
  [231, 90, 231, 288, 13], [386, 90, 386, 318, 12], [207, 313, 253, 313, 14], [352, 313, 415, 313, 14], [450, 313, 722, 313, 14],
  [503, 55, 503, 150, 12], [503, 195, 503, 235, 12], [503, 293, 503, 313, 12],
  // Service quarters: u, t, x', the kitchen court w, x and y.
  [503, 136, 688, 136, 12], [611, 136, 611, 205, 12], [681, 136, 681, 205, 12], [611, 204, 652, 204, 12], [530, 216, 637, 216, 12], [637, 205, 637, 312, 12],
  [681, 207, 925, 207, 12], [729, 82, 729, 180, 12], [778, 207, 778, 322, 12], [835, 207, 835, 322, 12],
  // The court v with its lararium; z.
  [729, 300, 729, 500, 12], [712, 500, 792, 500, 12], [878, 345, 878, 410, 12], [878, 405, 925, 405, 12],
  // p (open west to the peristyle), i and g, between the peristyle and the atrium.
  [590, 412, 725, 412, 12], [562, 400, 562, 420, 14], [562, 462, 562, 500, 14], [667, 412, 667, 500, 12], [562, 500, 590, 500, 12], [640, 500, 667, 500, 12],
  [712, 412, 712, 500, 12],
  // Around the atrium c: piers to the peristyle, k, the entrance passage b and a, d, e, h, f, the stair γ.
  [556, 547, 568, 565, 0], [556, 660, 568, 682, 0],
  [847, 505, 925, 505, 12], [847, 505, 847, 545, 12], [847, 576, 925, 576, 14], [847, 642, 925, 642, 14],
  [847, 642, 847, 690, 12], [845, 735, 930, 735, 12], [800, 735, 800, 862, 12], [800, 862, 925, 862, 12],
  [555, 712, 590, 712, 12], [640, 712, 680, 712, 12], [555, 712, 555, 822, 14], [680, 712, 680, 822, 12], [555, 822, 680, 822, 12],
  [712, 712, 712, 870, 12], [790, 712, 790, 870, 12],
  // n and o on the peristyle; β and δ; the back corridor.
  [562, 822, 562, 840, 14], [562, 895, 562, 940, 14], [562, 975, 562, 1000, 14], [683, 822, 683, 985, 12], [562, 914, 683, 914, 12],
  [683, 870, 790, 870, 12], [830, 893, 918, 893, 12], [830, 893, 830, 945, 12],
];
/** Thickness 0 above: a free-standing pier, given as its bounding box. */

/** Rooms: bounding box [x0, y0, x1, y1] in plan pixels, and what they are. */
export const ROOMS = {
  c: { box: [562, 500, 847, 712], name: 'Atrium', h: 7.9 },
  m: { box: [210, 418, 458, 895], name: 'Garden', open: true },
  l: { box: [119, 313, 562, 1000], name: 'Peristyle', h: 5.6 },
  n: { box: [562, 822, 683, 914], name: 'Room n (Hercules, Pentheus, Dirce)' },
  o: { box: [562, 914, 683, 990], name: 'Room o' },
  p: { box: [562, 313, 725, 412], name: 'Room p (Ixion, Daedalus and Pasiphae, Ariadne)' },
  q: { box: [231, 82, 386, 313], name: 'Room q (the Cupids)' },
  r: { box: [119, 82, 231, 313], name: 'Room r' },
  i: { box: [562, 412, 667, 500], name: 'Room i' },
  h: { box: [555, 712, 680, 822], name: 'Room h' },
  e: { box: [800, 735, 925, 862], name: 'Room e' },
  d: { box: [847, 642, 925, 735], name: 'Room d' },
  k: { box: [847, 505, 925, 576], name: 'Room k' },
  x1: { box: [611, 136, 681, 204], name: "The cook's room (x')" },
  s: { box: [386, 82, 503, 313], name: 'Small peristyle', open: [400, 130, 452, 270] },
  v: { box: [729, 313, 925, 500], name: 'Kitchen court', open: [740, 330, 860, 480] },
};

/** The peristyle's eighteen columns. */
export const COLUMNS = [
  ...[418, 487, 564, 640, 727, 814, 895].flatMap((y) => [[210, y], [458, y]]),
  [280, 418], [365, 418], [280, 895], [365, 895],
];
/** The impluvium (basin) under the atrium's opening: outer rim and basin. */
export const IMPLUVIUM = { rim: [672, 574, 762, 660], basin: [683, 585, 750, 648] };
/** The atrium's roof opening, a little larger than the basin. */
export const COMPLUVIUM = [668, 570, 766, 664];
/** The lararium in the kitchen court v: a shrine on a podium against the court's west wall (Pompeii in Pictures VI.15.1). */
export const LARARIUM = [735, 405, 750, 450];
/** Entrance from Vicolo dei Vettii, and the back door. */
export const ENTRANCE = [[927, 609], [847, 609]];

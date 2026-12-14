// Where things are. One frame for the whole city: x east, z north, metres; y is metres above sea level.
// The origin is the middle of the Holy of Holies, on the Rock (es-Sakhra), after Ritmeyer; positions of today's
// features are OpenStreetMap's (ODbL). Everything about the Temple is in cubits of 0.525 m (Ritmeyer's royal cubit,
// the only value measured on the Mount itself: his 500-cubit square is 262.5 m a side).
import { Vector3 } from '@babylonjs/core';

export const LAT0 = 31.7780290, LON0 = 35.2352942;
const R = 6371008.8, K = (Math.PI / 180) * R, COS0 = Math.cos((LAT0 * Math.PI) / 180);
/** [x, z] of a latitude and longitude. */
export const ll = (lat, lon) => [(lon - LON0) * COS0 * K, (lat - LAT0) * K];
export const V = (x, y, z) => new Vector3(x, y, z);
export const C = 0.525;

/** The Temple's axis points east, 84.2 degrees from north: square to the platform's east wall (OSM). */
const AZ = (84.2 * Math.PI) / 180;
export const AX = [Math.sin(AZ), Math.cos(AZ)];           // east along the axis
export const AN = [-Math.cos(AZ), Math.sin(AZ)];          // north across it
/** A point in the Temple's own frame, in cubits: u east along the axis from the Holy of Holies, v north. */
export const T = (u, v) => [(u * AX[0] + v * AN[0]) * C, (u * AX[1] + v * AN[1]) * C];
/** The yaw (about y, Babylon's sense) that turns a box's +x along the Temple's axis. */
export const TYAW = -(Math.PI / 2 - AZ);

/** The platform's outer corners (OSM relation 5862584, outer face of the walls). */
export const PLATFORM = {
  sw: ll(31.7756683, 35.2346228), se: ll(31.7760818, 35.2375555),
  ne: ll(31.7802965, 35.2370561), nw: ll(31.7800306, 35.2336977),
};

/** Levels, m above sea level. */
export const LEVEL = {
  court: 737.6,            // the Temple Mount's open court (Warren, SWP 1884: 2,420 ft)
  rock: 743.7,             // es-Sakhra's summit (Warren; IAA)
  streetRobinson: 714.8,   // the Herodian street under Robinson's Arch (Warren)
  streetSW: 716.3,         // the same street at the SW corner
  streetWilson: 718.4,     // the street under Wilson's Arch
  huldah: 725.4,           // the Double and Triple Gates' sills and the plaza along the south wall (Warren; Caspi 725.9)
  stepsFoot: 718.7,        // foot of the southern steps: 30 steps, 6.7 m (Ritmeyer; Mazar)
  antonia: 749.8,          // top of the Antonia's rock (Warren)
};
// The inner courts, from the outer court: 12 steps of half a cubit up to the hel (Middot 2:3), 5 to the gates of the
// Court of the Women (Josephus, War 5.195-198), 15 to the Nicanor Gate (Middot 2:5), 2.5 cubits to the Priests'
// court (Middot 2:6), 12 to the porch (Middot 3:6). The Court of Israel comes out 16 cubits over the outer court,
// close to Josephus's 15 (War 5.196: the wall 40 cubits high outside, 25 inside).
LEVEL.hel = LEVEL.court + 12 * 0.5 * C;
LEVEL.women = LEVEL.hel + 5 * 0.5 * C;
LEVEL.israel = LEVEL.women + 15 * 0.5 * C;
LEVEL.priests = LEVEL.israel + 2.5 * C;
LEVEL.sanctuary = LEVEL.priests + 12 * 0.5 * C;

/** Points of today's map (OSM) used to place things. */
export const PLACES = {
  robinson: ll(31.77582, 35.23459), wilson: ll(31.77707, 35.23432),
  phasael: ll(31.77640, 35.22844), hippicus: ll(31.77651, 35.22775),
  siloamNW: ll(31.77072, 35.23466), siloamNE: ll(31.77048, 35.23515), siloamSE: ll(31.76990, 35.23520), siloamSW: ll(31.76985, 35.23455),
  gihon: ll(31.77324, 35.23683),
  bethesda: ll(31.78148, 35.23598),
  burntHouse: ll(31.77559, 35.23270), wohl: ll(31.77520, 35.23214), cenacle: ll(31.77195, 35.22926),
  absalom: ll(31.77725, 35.23889), hezir: ll(31.77679, 35.23887), zechariah: ll(31.77663, 35.23899),
  allNations: ll(31.77930, 35.23977), grotto: ll(31.78016, 35.23981),
  dominusFlevit: ll(31.77799, 35.24191), bethphage: ll(31.77722, 35.25120), olivesTop: ll(31.77891, 35.24503),
  golgotha: ll(31.77835, 35.22976), edicule: ll(31.77846, 35.22951),
  shushan: ll(31.77896, 35.23709),
};

/** The road over the Mount of Olives from Bethphage to Gethsemane (OSM's ways today, which follow the old line). */
export const OLIVES_ROAD = [
  [31.777222, 35.251203], [31.777405, 35.250554], [31.777622, 35.250090], [31.777686, 35.249066], [31.777556, 35.248021],
  [31.777590, 35.247366], [31.777966, 35.246194], [31.778381, 35.245438], [31.778365, 35.244364], [31.778281, 35.243809],
  [31.778318, 35.243172], [31.778468, 35.242292], [31.778691, 35.241765], [31.779029, 35.241332], [31.779410, 35.240953],
  [31.779621, 35.240638], [31.779820, 35.240111], [31.7793, 35.2389],
].map(([a, b]) => ll(a, b));

/** The Pilgrimage Road from the Pool of Siloam to Robinson's Arch (OSM's trace of the drain it runs over). */
export const PILGRIM_ROAD = [
  [31.770718, 35.234659], [31.770954, 35.234477], [31.771050, 35.234460], [31.771928, 35.234300], [31.772323, 35.234349],
  [31.772855, 35.234416], [31.773466, 35.234487], [31.774408, 35.234764], [31.774612, 35.234802], [31.775400, 35.234600],
].map(([a, b]) => ll(a, b));

/** The First Wall (Josephus, War 5.142-145), north line then west and south: [lat, lon, excavated?]. */
export const FIRST_WALL_NORTH = [
  [31.77651, 35.22775, 0], [31.77640, 35.22844, 1], [31.77630, 35.22900, 0], [31.77625, 35.23000, 0], [31.77619, 35.23101, 1],
  [31.77655, 35.23250, 0], [31.77690, 35.23400, 0], [31.77707, 35.23415, 1],
].map(([a, b, e]) => [...ll(a, b), e]);
export const FIRST_WALL_SOUTH = [
  [31.77651, 35.22775, 0], [31.77516, 35.22780, 1], [31.77392, 35.22771, 1], [31.77291, 35.22774, 1], [31.77160, 35.22760, 0],
  [31.77010, 35.22860, 1], [31.76990, 35.22960, 1], [31.76900, 35.23150, 0], [31.76880, 35.23320, 0], [31.76950, 35.23450, 0],
  [31.76970, 35.23509, 1], [31.77050, 35.23600, 0], [31.77200, 35.23660, 0], [31.77350, 35.23700, 0], [31.77480, 35.23720, 0],
  [31.77608, 35.23756, 1],
].map(([a, b, e]) => [...ll(a, b), e]);
/** The Second Wall: no part of it is securely excavated. The short course (Gennath to the Antonia, east of Golgotha). */
export const SECOND_WALL = [
  [31.7762, 35.2310], [31.7778, 35.2312], [31.7795, 35.2318], [31.7800, 35.2330], [31.7801, 35.2339],
].map(([a, b]) => ll(a, b));

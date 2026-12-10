// What the truck reflects: one cube map for the showroom and one for the coast, worked out here from a
// brightness for every direction and filtered for roughness on the GPU once. Brushed stainless is all
// reflection, so these are what makes it look like steel: they're in linear light with the lamps and the sky
// several times brighter than the walls (a photo of the hall isn't: anything over white is cut off, and the
// steel comes out flat grey), and smooth everywhere, so nothing shows as a patch or a seam on the body.
//
// Directions are the world's: up +y, the showroom's truck facing +z; on the coast north +z and the sea to the west (-x).
import { Constants, CubeMapToSphericalPolynomialTools, HDRFiltering, RawCubeTexture, ToHalfFloat, Vector3 } from '@babylonjs/core';

const SIZE = 128;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

/** The hall the truck stands in, as it reflects it: metres, seen from 1 m up over the turntable. */
const HALL = { x: 8, z: 10, h: 6, eye: 1 };

/** The showroom: a big soft light overhead, pale walls washed from above, a mid-grey floor. */
export const STUDIO_ROOM = { size: new Vector3(2 * HALL.x, 2 * (HALL.h - HALL.eye), 2 * HALL.z), middle: new Vector3(0, HALL.eye, 0) };
export function studioLight(x, y, z, out) {
  // Where the ray meets the hall: its nearest wall, ceiling or floor.
  const tx = HALL.x / Math.max(1e-4, Math.abs(x)), tz = HALL.z / Math.max(1e-4, Math.abs(z));
  const ty = y > 0 ? (HALL.h - HALL.eye) / Math.max(1e-4, y) : HALL.eye / Math.max(1e-4, -y);
  const t = Math.min(tx, tz, ty);
  const px = x * t, pz = z * t, py = HALL.eye + y * t;
  // The light over the truck: two long softboxes with a dimmer gap between, falling off over a metre and a half.
  const along = 1 - smooth(3.6, 6.4, Math.abs(pz));
  const boxes = (1 - smooth(0.5, 1.9, Math.abs(Math.abs(px) - 1.9))) * along;
  const ceiling = 0.62 + 2.9 * boxes + 0.5 * (1 - smooth(2, 7, Math.hypot(px, pz)));
  // Walls: lit from the ceiling down, in tall bands of light and shade all round. The steel's grain runs along the
  // truck, so it smears what it reflects up and down and keeps it apart sideways: real ones are all soft upright streaks.
  const up = py / HALL.h;
  const az = Math.atan2(x, z);
  const band = 1 + 0.44 * Math.cos(6 * az + 0.9) + 0.24 * Math.cos(11 * az + 2.4) + 0.1 * Math.cos(23 * az + 4);
  const wall = mix(0.36, 0.86, smooth(0, 1, up)) * mix(1, band, 1 - smooth(0.9, 1.1, up));
  // Floor: light where the softboxes fall on it, dimmer towards the walls.
  const floor = mix(0.3, 0.46, 1 - smooth(1.5, 8, Math.hypot(px, pz)));
  // The three meet softly: real coves, and no line across a door.
  const toCeil = smooth(0.86, 1, up) * (y > 0 ? 1 : 0), toFloor = y < 0 ? 1 - smooth(0, 0.14, up) : 0;
  const l = ty <= Math.min(tx, tz) ? (y > 0 ? mix(wall, ceiling, 1 - 0.15 * smooth(0.8, 1, Math.max(Math.abs(px) / HALL.x, Math.abs(pz) / HALL.z))) : floor)
    : mix(mix(wall, 0.62, toCeil), floor, toFloor);
  out[0] = l * 1.0;
  out[1] = l * 0.995;
  out[2] = l * 0.975;
}

const SUN = [-0.602, 0.622, -0.5];

/** Smooth noise of a point on the sky's plane, 0 to 1. */
function cloudNoise(x, y) {
  const at = (i, j) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  let sum = 0, w = 0.5;
  for (let o = 0; o < 5; o++, x = x * 2.03 + 7.1, y = y * 2.03 + 3.7, w *= 0.5) {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    sum += w * mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  }
  return sum;
}

/** The coast's sky in linear light (1 is paper white): white haze low down, blue overhead, the glow round the sun, and
 *  thin cloud drawn out by the wind. */
export function coastSky(x, y, z, out) {
  const up = Math.max(0, y);
  const k = smooth(0, 0.7, up);
  const cos = Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]);
  const aura = 0.1 * cos ** 4 + 0.4 * cos ** 40 + 6 * cos ** 1500;
  // Cloud on a sheet high over you, seen flatter and flatter toward the horizon.
  const far = 1 / (up + 0.12);
  const streak = cloudNoise(x * far * 0.5 + z * far * 0.25 + 40, z * far * 1.5 - x * far * 0.5 + 40);
  const cloud = 0.55 * smooth(0.5, 0.78, streak) * smooth(0.03, 0.3, up);
  const blue = [mix(0.6, 0.16, k), mix(0.71, 0.32, k), mix(0.8, 0.6, k)];
  for (let c = 0; c < 3; c++) out[c] = mix(blue[c], [0.86, 0.88, 0.9][c], cloud) + aura * [1, 0.95, 0.84][c];
}
/** Highway 1 at Big Sur: afternoon sky, hazy at the horizon; the sea to the west, hills to the east, asphalt under. */
export function coastLight(x, y, z, out) {
  const west = smooth(-0.25, 0.35, -x);
  const hills = Math.max(0, 0.03 + 0.2 * smooth(0.1, 0.9, x) * (0.8 + 0.2 * Math.sin(Math.atan2(z, x) * 5)));
  const h = y - hills;
  const sky = [0, 0, 0];
  coastSky(x, y, z, sky);
  // Half its colour: your eyes take the sky's blue out of what it lights, as a camera's white balance does.
  const grey = 0.21 * sky[0] + 0.72 * sky[1] + 0.07 * sky[2];
  for (let c = 0; c < 3; c++) sky[c] = mix(grey, sky[c], 0.5) * 1.5 + 0.1;
  // Below: the sea, the hills' dry grass and chaparral, and the road right underneath.
  // (The road fills most of what's below: seen from a door, it hides all the land but a strip under the skyline.)
  const down = smooth(0.04, 0.3, -y);
  const sea = [0.22, 0.27, 0.3], land = [0.235, 0.235, 0.22], road = [0.21, 0.21, 0.21];
  const t = smooth(-0.03, 0.03, h);
  for (let c = 0; c < 3; c++) out[c] = mix(mix(mix(land[c], sea[c], west), road[c], down), sky[c], t);
}

/**
 * A cube map of `light(x, y, z, out)`, filtered for every roughness. With a `room` (its size and middle, metres) the
 * walls it shows are that far away, so their light slides along the steel as you walk; without, they're at infinity.
 */
export async function createEnvironment(scene, name, light, room = null) {
  const n = SIZE, out = [0, 0, 0];
  // The cube's faces as the GPU lays them out: +x, -x, +y, -y, +z, -z, each from its top left.
  const dirs = [
    (u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v],
    (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1],
  ];
  const faces = dirs.map((dir) => {
    const data = new Float32Array(n * n * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const [x, y, z] = dir(((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1);
        const l = Math.hypot(x, y, z), k = (j * n + i) * 4;
        light(x / l, y / l, z / l, out);
        data[k] = out[0];
        data[k + 1] = out[1];
        data[k + 2] = out[2];
        data[k + 3] = 1;
      }
    }
    return data;
  });
  const [right, left, upFace, down, front, back] = faces;
  const poly = CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size: n, right, left, up: upFace, down, front, back,
    format: Constants.TEXTUREFORMAT_RGBA, type: Constants.TEXTURETYPE_FLOAT, gammaSpace: false,
  });
  // Half floats: every headset filters those smoothly.
  const tex = new RawCubeTexture(scene, faces.map((f) => Uint16Array.from(f, ToHalfFloat)), n, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_HALF_FLOAT, true, false, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  tex.name = name;
  tex.gammaSpace = false;
  if (room) {
    tex.boundingBoxSize = room.size;
    tex.boundingBoxPosition = room.middle;
  }
  await new HDRFiltering(scene.getEngine()).prefilter(tex);
  tex.sphericalPolynomial = poly;
  return tex;
}

// What the cards say, and where each stop stands you. `at` picks the place (assets-src/peak/ground.py), `stand` is metres
// east and north of its middle, `look` a compass heading and an angle up or down, `t` the hour in Nepal.
export const SOURCES = 'Shape: Pléiades satellite heights (E. Berthier, CC BY 4.0) and Copernicus DEM. Colour: Sentinel-2. Press About for what is real and what is made up.';

// `ms`: the usual wind, m/s. `air`: kg of it to a cubic metre. `g`: how hard things fall, m/s². `thin`: how hard you breathe at rest, 0 to 1.
// `pace`, `stride`: how fast you can walk, m/s, and how long each step is. `far`: where ice and stone come down, [heading, metres].
export const PLACES = {
  top: { name: 'Summit', set: 'top', height: 8849, hpa: 337, ms: 9, wind: 0.75, cloth: 1, drift: true, air: 0.475, g: 9.765, thin: 0.55, pace: 0.75, stride: 0.48, snow: true, cold: true },
  south: { name: 'South Summit', set: 'top', height: 8749, hpa: 341, ms: 8, wind: 0.65, cloth: 0.2, drift: true, air: 0.48, g: 9.765, thin: 0.55, pace: 0.75, stride: 0.48, snow: true, cold: true },
  col: { name: 'South Col', set: 'col', height: 7906, hpa: 383, ms: 12, wind: 0.9, cloth: 0.7, drift: true, air: 0.53, g: 9.767, thin: 0.45, pace: 0.9, stride: 0.55, snow: true, cold: true, stony: true, far: [[300, 2500], [150, 1800]] },
  kala: { name: 'Kala Patthar', set: 'kala', height: 5644, hpa: 515, ms: 5, wind: 0.4, cloth: 0.8, drift: false, air: 0.67, g: 9.774, thin: 0.22, pace: 1.1, stride: 0.62, cold: true, stony: true, far: [[95, 4000], [75, 3500], [20, 5000]] },
  rong: { name: 'Rongbuk Glacier', set: 'rong', height: 5405, hpa: 531, ms: 5.5, wind: 0.45, cloth: 0.8, drift: false, air: 0.69, g: 9.775, thin: 0.20, pace: 1.15, stride: 0.64, cold: true, stony: true, far: [[142, 9000], [200, 3000], [70, 3500]] },
};

export const START = { at: 'top', stand: [-0.1, -1.0], look: [158, -7], t: 6.6 };

export const INTRO = {
  kicker: 'Nepal and Tibet · 8,849 m', title: 'The summit of Everest',
  text: 'You are standing on the highest ground on Earth, at its real size. Nothing is above you. The snow you stand on is about two metres wide, and it drops away on both sides.',
  fact: 'On a clear day you can see about 340 km, far enough to see that the Earth is round.',
};

export const ABOUT = {
  kicker: 'About', title: 'What is real here',
  text: 'Real: the shape of every mountain, from satellites; the colours, from photographs taken from space in clear weather; where the Sun stands and what it shades on 16 May; the round Earth; how things fall, and how thin air slows them. '
    + 'Made up: the snow at your feet, the footprints, the flags and ropes, the tents, the stones, the clouds, the wind and every sound. Satellites cannot see things that small, and they change every day.',
  fact: 'From the satellites, the top few metres are a blur. We shaped them from climbers’ photographs and the 2020 survey height, 8,848.86 m.',
  source: 'Pléiades DEM © E. Berthier, LEGOS/CNES, CC BY 4.0. Copernicus DEM GLO-30 © DLR and Airbus, provided under Copernicus by the EU and ESA. Contains modified Copernicus Sentinel data 2023 to 2025. Snow and rock textures: Poly Haven, CC0.',
};

export const STOPS = [
  {
    at: 'top', stand: [-0.1, -1.4], look: [166, -11], t: 7.2, kicker: 'The summit', title: 'The way up',
    text: 'You are looking south, down the ridge most people climb. The last hour of it is this narrow crest: Nepal on your right, Tibet on your left. The big dark wall beyond is Lhotse, the fourth highest mountain on Earth.',
    fact: 'Edmund Hillary and Tenzing Norgay came up this ridge first, on 29 May 1953.',
  },
  {
    at: 'top', stand: [0.55, -1.2], look: [112, -20], t: 6.4, kicker: 'The summit, east', title: 'The Kangshung Face',
    text: 'Step up to the edge. The ice falls more than three kilometres to the glacier below. Makalu stands to the right, and on the skyline to its left is Kangchenjunga, 125 km away in India and Nepal.',
    fact: 'Makalu is the fifth highest mountain on Earth. From here you look down on it.',
  },
  {
    at: 'top', stand: [-0.5, 0.2], look: [250, -3], t: 5.42, clouds: true, kicker: 'The summit, dawn', title: 'The mountain’s shadow',
    text: 'For a few minutes after sunrise, Everest throws its shadow on the clouds and the air itself, a dark pyramid reaching to the edge of the Earth. It points exactly away from the Sun.',
    fact: 'Any mountain’s dawn shadow looks like a pyramid, whatever its shape. A shadow that long narrows to a point, as a road does.',
  },
  {
    at: 'top', stand: [-0.2, 1.0], look: [345, -9], t: 9.2, kicker: 'The summit, north', title: 'Tibet',
    text: 'To the north the mountains stop and the dry plateau begins, brown to the horizon and more than four kilometres high. The long white road below is the Rongbuk Glacier.',
    fact: 'The Himalaya keep the summer rains on the other side. That is why this one is a desert.',
  },
  {
    at: 'south', stand: [-0.3, 0.2], look: [354, 8], t: 10.5, kicker: 'South Summit · 8,749 m', title: 'The Hillary Step',
    text: 'You are 100 m lower, looking back up at the top. On the ridge between is the Hillary Step, the last hard climb, too small for the satellites to show sharply. It was a wall of rock until the 2015 earthquake, or the years around it, knocked it apart.',
    fact: 'Tom Bourdillon and Charles Evans reached this spot on 26 May 1953, three days before Hillary and Tenzing, and had to turn back.',
  },
  {
    at: 'col', stand: [0, 0], look: [336, 9], t: 14.6, kicker: 'South Col · 7,906 m', title: 'The last camp',
    text: 'Climbers rest a few hours here and leave for the top in the middle of the night. Straight ahead is the slope they climb in the dark, by the light of a headlamp.',
    fact: 'Above about 8,000 m nobody gets used to the air. The body runs down faster than it can recover.',
  },
  {
    at: 'kala', stand: [0, 0], look: [97, 10], fov: 0.85, t: 18.2, kicker: 'Kala Patthar · 5,644 m', title: 'Sunset on Everest',
    text: 'The dark pyramid behind is Everest. The sharp white one in front of it, which looks higher, is Nuptse. Below them the Khumbu Icefall spills down to Base Camp, from where the top cannot be seen at all.',
    fact: 'The summit catches the last light because it is the highest thing the Sun can still reach.',
  },
  {
    at: 'rong', stand: [0, 0], look: [142, 9], fov: 0.8, t: 8.6, kicker: 'Rongbuk Glacier, Tibet · 5,405 m', title: 'The north side',
    text: 'Everest from the Tibetan side, 12 km away: one huge wall at the head of the glacier. The first expeditions all came this way, because Nepal was closed to them.',
    fact: 'George Mallory and Andrew Irvine were last seen high on its left-hand ridge on 8 June 1924. Nobody knows if they reached the top.',
  },
];

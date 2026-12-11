// What each place and stop says, and where the named things are. Places: J2000 right ascension and declination, and
// distance in light years (assets-src/uni/spec.md has the sources).
import { sky } from './map.js';

/** The galaxy clusters, walls and voids you can find by name. `z` distances: Planck 2018 cosmology. */
export const PLACES = [
  { n: 'Virgo cluster', p: sky(187.7, 12.39, 53.5e6), d: 'About 1,500 galaxies. Our own is falling slowly towards it.', from: 6.3, to: 8.0 },
  { n: 'Fornax cluster', p: sky(54.6, -35.45, 63e6), d: 'A small, rich cluster in the southern sky.', from: 6.5, to: 7.7 },
  { n: 'Great Attractor', p: sky(243.6, -60.9, 222e6), d: 'The Norma cluster. Everything near us is drifting this way.', from: 7.1, to: 8.3 },
  { n: 'Perseus cluster', p: sky(49.95, 41.51, 250e6), d: 'More than a thousand galaxies, soaked in hot gas.', from: 7.1, to: 8.4 },
  { n: 'Coma cluster', p: sky(194.95, 27.98, 336e6), d: 'Over a thousand galaxies. Here, in 1933, dark matter was first suspected.', from: 7.1, to: 8.8 },
  { n: 'Hercules cluster', p: sky(241.3, 17.75, 530e6), d: 'Rich in spiral galaxies, many of them colliding.', from: 7.6, to: 8.6 },
  { n: 'Shapley Supercluster', p: sky(201.98, -31.5, 690e6), d: 'The heaviest gathering of galaxies in our part of the universe.', from: 7.4, to: 8.9 },
  { n: 'Boötes Void', p: sky(222.5, 46, 750e6), d: 'A hole over 300 million light years across, with hardly a galaxy in it.', from: 7.5, to: 9.1 },
  { n: 'Sloan Great Wall', p: sky(195, 0.5, 1.07e9), d: 'A wall of galaxies 1.4 billion light years long.', from: 8.0, to: 9.6 },
];
/** The farthest quasar anyone has found (Euclid, announced 24 November 2026): J1504+6252, redshift 8.13. */
export const FARTHEST = { n: 'J1504+6252', p: sky(226.0, 62.87, 29.9e9), d: 'Euclid found it in 2026.' };

/** The Milky Way's arms, for the names: the Sagittarius and Scutum ones where M17 and the Scutum tangent are, Perseus from the arm's fitted curve (Reid and others 2019). */
export const ARMS = [
  { n: 'Perseus Arm', p: [-14700, 0, 1200] }, { n: 'Sagittarius Arm', p: [-1700, 0, 6300] }, { n: 'Scutum-Centaurus Arm', p: [-10300, 0, 17100] },
];

export const KINDS = {
  0: ['A galaxy', 'one of DESI’s bright ones'], 1: ['A giant old galaxy', 'red with old stars'], 2: ['A young galaxy', 'blue with newborn stars'], 3: ['A quasar', 'a black hole feeding, brighter than its whole galaxy'], 4: ['A galaxy', 'its distance measured on its own'],
};

export const ABOUT = {
  body: 'The stars: HYG catalogue 4.4 (CC BY-SA 4.0). Constellation lines: Stellarium (CC BY-SA). The galaxies of the web: DESI Data Release 1 (CC BY 4.0). Nearer galaxies: Cosmicflows-4 (Tully and others 2023, CC BY 4.0) and the Local Volume Database (Pace 2025, CC0). Star clusters: Hunt and Reffert 2023 (CC BY 4.0). Photographs: NASA/JPL-Caltech, ESA/Hubble, ESO (CC BY 4.0). First light: ESA and the Planck Collaboration (CC BY-SA 3.0 IGO). Milky Way: a drawing by NASA/JPL-Caltech/R. Hurt.',
  fact: 'Real: where everything is. Not real: the galaxies’ colours on the map (they say what kind each is), how bright and how big their dots are, and the far side of the Milky Way, which nobody has seen. The map’s fans and gaps are only where DESI has looked.',
};

export const STEPS = [
  { id: 'stars', name: 'Stars' }, { id: 'milky', name: 'Milky Way' }, { id: 'near', name: 'Neighbours' }, { id: 'web', name: 'Cosmic web' }, { id: 'edge', name: 'The edge' },
];

/** What each place says when you're there on your own. */
export const SAY = {
  stars: {
    kicker: 'The stars near the Sun', title: 'Fly, and the sky comes apart',
    body: 'Every star is at its true distance. Fly towards Orion and watch what happens to it. Point at any star to see when its light set out.',
    fact: 'Brightness is as you would see it from where you are.',
  },
  milky: {
    kicker: 'The Milky Way', title: 'Home, from outside',
    body: 'Some 100,000 light years of stars. Every star you have ever seen by eye is inside a dot around the mark. Nobody has been out here, so the shape is a careful guess.',
    fact: 'The blue specks by the Sun and the golden dots all round are real star clusters, where they have been measured to be.',
  },
  near: {
    kicker: 'The neighbours', title: 'The nearest galaxies',
    body: 'Andromeda, the Milky Way and about a hundred small ones hold together. Each photograph is real, at its true size, place and tilt.',
    fact: 'Andromeda’s light set out 2.5 million years ago, when the first stone tools were being made. Fly up to a galaxy, or pick one.',
  },
  web: {
    kicker: 'The cosmic web', title: 'Every dot is a galaxy',
    body: 'We are at the point of the two fans. Galaxies gather in threads and walls with great empty rooms between. Point at any dot to see how old its light is.',
    fact: 'DESI’s map. Yellow: near. Orange: giant old galaxies. Blue: young ones. Green: quasars. The gaps between the fans are just where it has not looked.',
  },
  edge: {
    kicker: 'The edge', title: 'As far as light can come from',
    body: 'All round is the first light there ever was, let go 13.8 billion years ago when the universe turned clear. Nothing can be seen beyond it.',
    fact: 'Orange is warmer and blue is cooler, by about one part in 100,000. Those specks grew into the web.',
  },
};

export const TOUR = [
  { step: 'stars', view: 'orion', title: 'The sky, from home', body: 'This is the night sky from the Sun, with every star at its true distance. The golden lines are Orion. He looks like one thing: a man with a belt.', fact: 'Next: step to one side.' },
  { step: 'stars', view: 'aside', title: 'Orion falls to pieces', body: 'You have gone 700 light years sideways. The belt’s middle star is nearly 2,000 light years out; his shoulder is only 250. The figure was only ever there from home.', fact: 'Drag to look round. The thin blue lines are other constellations.' },
  { step: 'stars', view: 'age', title: 'The light of your life', body: 'Light from every star inside this ring set out since you were born. Change the age to match yours.', fact: 'The stars that shine brightest just now are on the ring: their light left the year you were born.' },
  { step: 'milky', view: 'milky', title: 'The Milky Way', body: 'A hundred thousand light years across. All you have just flown through is a speck by the mark. The light from its middle set out deep in the last ice age.', fact: 'The spiral is a model. The golden dots are real: 155 balls of old stars, mapped one by one.' },
  { step: 'near', view: 'near', title: 'The neighbours', body: 'Andromeda is on its way. It may run into us billions of years from now, or just miss. Far off behind it is home.', fact: 'Real photographs, at true size. Nobody has seen the sides that face away from us. Every dot is a small galaxy.' },
  { step: 'near', view: 'virgo', title: 'Our part of the universe', body: '56,000 galaxies with distances measured one by one. They gather in clumps and threads. The Virgo cluster is close by; Coma is far out.', fact: 'The empty wedge is hidden from us by the Milky Way’s own dust.' },
  { step: 'web', view: 'web', title: 'The cosmic web', body: 'The largest 3D map yet made of the universe. Every dot is a galaxy or a quasar. We are where the fans meet, and farther out is longer ago.', fact: () => null },
  { step: 'web', view: 'walls', title: 'Walls and empty rooms', body: 'Closer in, the threads show. The Sloan Great Wall is 1.4 billion light years long. Few things ever found are bigger.', fact: 'Press “Slice it” and wave your pointer, or your hand, to cut through.' },
  { step: 'web', view: 'ruler', title: 'A ruler 480 million light years long', body: 'Sound ran through the young universe and stopped. Galaxies still like to sit this far apart. DESI uses it to measure how fast space has grown.', fact: 'The blue bubble is that ruler, to scale.' },
  { step: 'edge', view: 'edge', title: 'The first light', body: 'Everything is inside this. The wall is the afterglow of the beginning, as the Planck telescope mapped it, and its light has come 13.8 billion years.', fact: 'It is a horizon, not a wall. Anyone out there would have one of their own, with us on it.' },
];

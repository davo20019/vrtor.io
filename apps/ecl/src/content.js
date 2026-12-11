// The words, and the moments they go with. Times are seconds of 2 August 2027, UT; Luxor's clocks are three hours ahead.
import { CONTACT, TOTAL } from './eclipse.js';

const { C1, MAX, C4 } = CONTACT;
const A = TOTAL.from, B = TOTAL.to;

/** Never left out: this one is about eyes. */
export const SAFETY = 'At the real one, never look at the Sun without certified eclipse glasses. Only while it is completely covered may you take them off.';

/** `look`: what you face (statues, sun, shadow, tree, behind). `low`: the Sun brought down. `big`: the Sun ten times too large. */
export const TOUR = [
  {
    t: C1 - 45, rate: 1, look: 'statues', low: 0, big: 1, glasses: false,
    kicker: 'Luxor, Egypt, 2 August 2027', title: 'Eleven thirty-nine in the morning',
    body: 'You are standing in front of the Colossi of Memnon, on the plain of Thebes. They have looked east for 3,400 years. Today the Moon is going to cross the Sun, and at two minutes past one this bright day will go dark for 6 minutes and 21 seconds.',
    fact: SAFETY,
  },
  {
    t: C1 + 24 * 60, rate: 60, look: 'sun', low: 1, big: 10, glasses: true,
    kicker: '12:04 pm', title: 'The first bite',
    body: 'These are your eclipse glasses. They take away everything but the Sun itself. The Moon comes in from one side, dark and round, and you cannot see it coming any other way. It takes 80 minutes to cover the Sun.',
    fact: 'The Sun is drawn ten times too large here, and brought down from overhead. Both can be put right with the buttons.',
  },
  {
    t: A - 22 * 60, rate: 10, look: 'tree', at: 'tree', low: 0, big: 1, glasses: false,
    kicker: '12:40 pm', title: 'Look down',
    body: 'You do not need to look up. Every gap between the leaves throws a small picture of the Sun, and now each of them is a crescent. They are on the white sheet under the tree, and all over the ground round it.',
    fact: 'Each crescent is upside down, as in any pinhole. A colander does it too.',
  },
  {
    t: A - 150, rate: 1, look: 'statues', low: 0, big: 1, glasses: false,
    kicker: 'Two and a half minutes to go', title: 'The light goes wrong',
    body: 'It is the middle of the day, and it feels like a storm is near, but the shadows are sharp. Only a thin sliver of Sun is left. The colours go thin and grey. The air cools. Faint ripples of shadow may run over the ground.',
    fact: 'Those ripples, shadow bands, are real but do not always show. These are drawn as a guess.',
  },
  {
    t: A - 50, rate: 1, look: 'shadow', low: 0, big: 1, glasses: false,
    kicker: 'Fifty seconds to go', title: 'Here it comes',
    body: 'Watch the sky behind the statues. The Moon\'s shadow is coming from there, over the desert, 257 km wide and faster than 2,000 km an hour. The sky goes dark from that side first.',
    fact: 'The sky here is worked out from the air and the shadow, not painted.',
  },
  {
    t: A - 11, rate: 1, look: 'sun', low: 1, big: 10, glasses: false,
    kicker: 'Two minutes past one', title: 'The diamond ring',
    body: 'The last of the Sun burns through one valley on the edge of the Moon. Then it breaks into beads, and goes out.',
    fact: 'The edge of the Moon is its real one, as it will be turned that day, from the heights NASA\'s orbiter measured.',
  },
  {
    t: A + 75, rate: 1, look: 'sun', low: 1, big: 1, glasses: false,
    kicker: 'Totality', title: 'Night at one in the afternoon',
    body: 'Now you can look. There is a hole where the Sun was, and the orange of sunset lies all the way round the horizon: that is daylight, outside the shadow. Turn right round and see.',
    fact: 'The Sun has been brought down over the statues, so you need not look straight up. It is its true size.',
  },
  {
    t: MAX - 40, rate: 1, look: 'sun', low: 1, big: 10, glasses: false,
    kicker: 'Totality', title: 'The corona',
    body: 'This is the Sun\'s own outer air, a million degrees hot and always there, but a million times too faint to be seen beside the Sun. Pink flames stand at the edge of the Moon near the start and the end.',
    fact: 'Nobody can know its shape before the day. This one is a guess, for a Sun three years past its busiest.',
  },
  {
    t: MAX + 70, rate: 1, look: 'planets', low: 0, big: 1, glasses: false, names: true,
    kicker: 'Totality', title: 'Straight up, as it will be',
    body: 'This is where it really happens: almost overhead, 82 degrees up. Lie back if you can. Venus is right beside the Sun, Mercury is a little further out, and Jupiter lies to the south-east.',
    fact: 'Bring a mat. People lie down for this one.',
  },
  {
    t: B - 12, rate: 1, look: 'sun', low: 1, big: 10, glasses: false,
    kicker: '1:08 pm', title: 'The second diamond',
    body: 'A red line grows along one edge, and then the Sun comes back, all at once. Glasses on again.',
    fact: SAFETY,
  },
];

export const MOMENTS = [
  { name: 'First bite', t: C1 + 180, rate: 60, look: 'sun', low: 1, big: 10, glasses: true },
  { name: 'Half covered', t: C1 + 41 * 60, rate: 60, look: 'tree', at: 'tree', low: 0, big: 1, glasses: false },
  { name: 'Last two minutes', t: A - 120, rate: 1, look: 'shadow', low: 0, big: 1, glasses: false },
  { name: 'Diamond ring', t: A - 11, rate: 1, look: 'sun', low: 1, big: 10, glasses: false },
  { name: 'Totality', t: A + 12, rate: 1, look: 'sun', low: 1, big: 1, glasses: false },
  { name: 'Middle of it', t: MAX, rate: 1, look: 'sun', low: 1, big: 10, glasses: false },
  { name: 'Second diamond', t: B - 11, rate: 1, look: 'sun', low: 1, big: 10, glasses: false },
  { name: 'Last bite', t: C4 - 240, rate: 60, look: 'sun', low: 1, big: 10, glasses: true },
];

export const REAL = {
  kicker: 'For the real one', title: 'Where to be on 2 August 2027',
  body: `In Luxor the Moon touches the Sun at 11:40 am. The Sun is completely covered from 1:02:00 to 1:08:21 pm, and the Moon is gone at 2:26 pm. The shadow also crosses Cádiz, Málaga, Gibraltar, Tangier, Oran, Sfax, Benghazi, Siwa, Jeddah, Mecca and Sanaa. It misses Cairo, Aswan and Hurghada. ${SAFETY}`,
  fact: 'Luxor in August is about 41 °C at midday, and hardly ever cloudy.',
  source: 'Times worked out here from JPL\'s DE421 and the Moon\'s measured edge. timeanddate gives 6 min 22 s.',
};
export const ABOUT = {
  kicker: 'About', title: 'What is real, and what is not',
  body: 'Real: the times, the Sun, Moon, planets and stars (JPL DE421, Yale Bright Star Catalogue), the Moon\'s edge (NASA LOLA), the hills (Copernicus), the colours of the land (Sentinel-2, 2 August 2026) and the south Colossus, a laser scan by INSIGHT (CC BY 4.0). Colours of both from photos by Diego Delso (CC BY-SA). Map: OpenStreetMap.',
  fact: 'Guessed: the corona, the flames, the shadow bands, the temperature, the trees and the houses\' looks. The north Colossus is the south one\'s scan, reshaped to photos. The crowd has been left out.',
  source: 'Ground: Poly Haven (CC0). Full list: vrtor.io/ecl/CREDITS.md',
};

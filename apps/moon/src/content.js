// The words: the tour, the moments on the time line, and the names on the Moon. Times are minutes UTC after
// 2026-04-06 00:00 (EDT = UTC - 4 h). Facts are from NASA's mission pages; assets-src/moon/spec.md lists them.
const at = (h, m) => (h + 4) * 60 + m;   // EDT on 6 April, 24-hour
const NASA = 'NASA. Positions: NASA/JPL Horizons.';

/**
 * `t` the moment, `rate` how fast time then runs (0: stopped), `zoom` the lens, `look` what to face on a flat
 * screen ('moon' | 'earth' | 'orion' | 'sun'), `names` the Moon's names on.
 */
export const TOUR = [
  {
    t: at(17, 45), rate: 60, zoom: 1, look: 'moon', kicker: '6 April 2026', title: 'Around the Moon',
    body: 'You are floating beside Orion, the ship four people rode round the Moon. Everything you see is where it was: the ship\'s real path, the Moon and Earth at their true sizes, and the Sun lighting them from its true direction.',
    fact: 'This is the first crewed trip to the Moon since Apollo 17 in 1972.',
    source: `${NASA} Orion's model, the ring under you and its place here are ours.`,
  },
  {
    t: at(17, 45), rate: 0, zoom: 1, look: 'orion', kicker: 'The ship', title: 'Orion, named Integrity',
    body: 'On your left. Reid Wiseman commanded, Victor Glover flew as pilot, with Christina Koch and Canada\'s Jeremy Hansen. They lived in the cone, 5 metres wide. Behind it, Europe\'s service module spreads four solar wings 19 metres tip to tip.',
    fact: 'They lifted off from Florida on 1 April at 6:35 p.m. and splashed down on 10 April.',
    source: 'Our own simplified model, to NASA and ESA sizes.',
  },
  {
    t: at(13, 57), rate: 0, zoom: 1, look: 'earth', kicker: '1:56 p.m. EDT', title: 'Farther than anyone before',
    body: 'Look to your right and find Earth. At this moment the crew passed Apollo 13\'s record of 248,655 miles (400,171 km), set in 1970. Five hours later they reached their farthest point: 252,756 miles (406,771 km).',
    fact: 'From here Earth is under 2 degrees wide: your thumb at arm\'s length covers it.',
    source: NASA,
  },
  {
    t: at(16, 0), rate: 0, zoom: 1, look: 'moon', names: true, kicker: '4:00 p.m. EDT', title: 'The side Earth never sees',
    body: 'The Moon keeps one face to Earth, on your right here. To the left is the far side: craters on craters. The bullseye is Orientale, nearly 600 miles (930 km) across. Theirs, NASA says, were the first human eyes to see all of it.',
    fact: 'The crew proposed two new crater names: Integrity, for their ship, and Carroll, for Wiseman\'s late wife.',
    source: 'NASA. Those two are placed approximately.',
  },
  {
    t: at(18, 20), rate: 0, zoom: 3, look: 'terminator', kicker: '6:20 p.m. EDT', title: 'Where day meets night',
    body: 'You\'re looking through a 3x lens. Along the line where the Sun is setting, every crater rim throws a long shadow and the ground stands up. The crew spent much of the flyby photographing this edge.',
    fact: 'The relief and the shadows come from heights measured by lasers on Lunar Reconnaissance Orbiter.',
    source: 'NASA CGI Moon Kit (LRO colour and elevation).',
  },
  {
    t: at(18, 38), rate: 30, zoom: 8, look: 'earth', kicker: '6:41 p.m. EDT', title: 'Earthset',
    body: 'Through an 8x lens, Earth goes down behind the Moon as a thin crescent, its night side toward us. Watch the edge: those are the Moon\'s own mountains.',
    fact: 'The clouds are the real ones of 6 April 2026, from a weather satellite.',
    source: `${NASA} Clouds: NASA GIBS, NOAA-20 VIIRS.`,
  },
  {
    t: at(18, 44), rate: 60, zoom: 1, look: 'moon', kicker: '6:44 p.m. EDT', title: 'Out of touch',
    body: 'Radio travels in straight lines, and now the Moon stands between the ship and every antenna on Earth. For about 40 minutes the four of them were on their own. This was planned: the path swings round the Moon and falls back to Earth without needing the engine.',
    fact: null, source: NASA,
  },
  {
    t: at(19, 0), rate: 0, zoom: 1, look: 'moon', kicker: '7:00 p.m. EDT', title: 'Closest: 4,067 miles',
    body: 'The nearest they came: 4,067 miles (6,545 km) above the far side. Apollo skimmed about 70 miles up, so its crews saw a strip at a time. This crew saw the whole globe at once, poles and all, as big as a basketball at arm\'s length.',
    fact: 'They passed the Moon at about 3,100 mph (5,000 km/h).',
    source: NASA,
  },
  {
    t: at(19, 20) + 0.6, rate: 30, zoom: 8, look: 'earth', kicker: '7:24 p.m. EDT', title: 'Earthrise',
    body: 'Earth comes back on the other side, and the signal with it. The Moon here is in darkness: you see its edge only as Earth clears it.',
    fact: 'In the 8x lens the bright crescent is the only part of Earth in daylight.',
    source: NASA,
  },
  {
    t: at(20, 25), rate: 120, zoom: 1, look: 'moon', kicker: '8:35 p.m. EDT', title: 'An eclipse of their own',
    body: 'The Moon slides in front of the Sun. What is left is a black disc in a halo: the Sun\'s outer air, the corona, and beyond it sunlit dust between the planets. The stars come out. Look for Venus, Mars and Saturn along the halo\'s line.',
    fact: 'The Moon\'s dim face is lit by Earth alone.',
    source: `${NASA} The halo's shape and brightness are our estimate, set by the crew's photographs.`,
  },
  {
    t: at(21, 0), rate: 0, zoom: 1, look: 'moon', kicker: '9:00 p.m. EDT', title: 'Why it lasted 54 minutes',
    body: 'On Earth the Moon and Sun look the same size, so an eclipse is total for a few minutes at most. From here the Moon looks over 30 times as wide as the Sun and takes most of an hour to get out of the way.',
    fact: 'In the dark, the crew saw six flashes: small rocks hitting the Moon.',
    source: NASA,
  },
  {
    t: at(22, 30), rate: 60, zoom: 1, look: 'earth', kicker: 'Heading home', title: 'What comes next',
    body: 'Four days later they splashed down. Artemis III, in 2027, stays near Earth: its crew will dock with test versions of the landers being built by SpaceX and Blue Origin. Artemis IV, planned for 2028, is to land people near the Moon\'s south pole.',
    fact: 'Take the controls now: move time, zoom in, and turn on the names.',
    source: 'NASA, as of October 2026.',
  },
];

/** The moments to jump to. `at` is when to land (a little before), `t` when it happens. */
export const MOMENTS = [
  { name: 'Entering the Moon\'s pull', t: at(0, 37), from: at(0, 37), rate: 1200, look: 'moon' },
  { name: 'Distance record', t: at(13, 56), from: at(13, 56), rate: 0, look: 'earth' },
  { name: 'Far side in view', t: at(16, 0), from: at(16, 0), rate: 300, look: 'moon' },
  { name: 'Earthset', t: at(18, 41), from: at(18, 38), rate: 30, zoom: 8, look: 'earth' },
  { name: 'Closest approach', t: at(19, 0), from: at(18, 58), rate: 60, look: 'moon' },
  { name: 'Earthrise', t: at(19, 24), from: at(19, 20) + 0.6, rate: 30, zoom: 8, look: 'earth' },
  { name: 'Eclipse', t: at(20, 35), from: at(20, 25), rate: 120, look: 'moon' },
  { name: 'Sun returns', t: at(21, 29), from: at(21, 25), rate: 60, look: 'moon' },
];

/** Names on the Moon: IAU gazetteer positions, degrees east and north; the most worth naming first. */
export const FEATURES = [
  ['Mare Orientale', 265.33, -19.87], ['Integrity (proposed)', 255.1, 2.7], ['Carroll (proposed)', 273.5, 18.8],
  ['Hertzsprung', 231.34, 1.37], ['Apollo', 208.52, -35.69], ['South Pole-Aitken basin', 191, -53], ['Tsiolkovskiy', 128.97, -20.38],
  ['Korolev', 202.59, -4.19], ['Mare Moscoviense', 148.12, 27.28], ['Mare Imbrium', 345.09, 34.72], ['Oceanus Procellarum', 303.32, 20.67],
  ['Tycho', 348.78, -43.3], ['Copernicus', 339.92, 9.62], ['Grimaldi', 291.64, -5.38], ['Birkhoff', 214.35, 58.45], ['Mare Crisium', 59.1, 16.18],
  ['Mare Smythii', 87.05, -1.71], ['Aristarchus', 312.51, 23.73], ['Lorentz', 262.81, 34.59], ['Ohm', 246.22, 18.32], ['Vavilov', 221.23, -0.87],
  ['Jackson', 196.68, 22.05], ['Schickard', 304.89, -44.38], ['Mare Humorum', 321.43, -24.48], ['Mach', 210.76, 18.13], ['Byrgius', 294.62, -24.73],
  ['Reiner Gamma', 301.04, 7.39], ['Kepler', 321.99, 8.12], ['Glushko', 282.33, 8.11], ['Mendeleev', 141.17, 5.38], ['Mare Ingenii', 164.83, -33.25],
].map(([name, lon, lat]) => ({ name, lon, lat }));

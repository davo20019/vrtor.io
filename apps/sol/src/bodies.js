// The worlds: sizes and figures from NASA's planetary fact sheets (nssdc.gsfc.nasa.gov/planetary/factsheet),
// spin axes from the IAU, words our own. `R` is the radius at the equator (km), `f` the poles' radius over it,
// `spin` the hours of one turn (negative: backwards, east to west), `tilt` how far the axis leans as it is shown
// in your hand, `pole` where the axis points (right ascension and declination), `g` gravity (m/s²).

export const AU_KM = 149597870.7;
export const C_KM_S = 299792.458;

export const BODIES = {
  sun: {
    name: 'Sun', kind: 'Star', R: 695700, f: 1, spin: 609, tilt: 7.25, pole: [286.13, 63.87], g: 274, color: '#ffd89a',
    day: '25 Earth days at its equator', temp: '5,500 °C at the surface',
    text: 'Almost everything there is: 99.8% of the mass of the whole Solar System. The grain on its face is gas boiling up and sinking back, each grain wider than France. The dark spots are cooler patches held down by magnetism.',
    note: 'Shown far dimmer than it is. Never look at the real one.',
  },
  mercury: {
    name: 'Mercury', kind: 'Planet', R: 2439.7, f: 1, spin: 1407.6, tilt: 0.03, pole: [281.01, 61.41], g: 3.7, map: 'mercury', slope: ['mercury', 0.55], gain: 1.5, warm: 0.9, shade: 'rock',
    day: '176 Earth days, sunrise to sunrise', year: '88 Earth days', temp: '430 °C by day, −180 °C by night',
    text: 'Its day lasts two of its years. With no air to hold the heat, one side roasts while the other freezes, and ice survives in craters at the poles that never see the Sun.',
  },
  venus: {
    name: 'Venus', kind: 'Planet', R: 6051.8, f: 1, spin: -5832.5, tilt: 2.64, pole: [272.76, 67.16], g: 8.9, map: 'venus', shade: 'cloud', air: { tau: [0.05, 0.06, 0.075], color: [1.0, 0.95, 0.82], hug: 0.8, height: 0.004, lift: 7, veil: 0 }, switchTo: { map: 'venus-radar', shade: 'rock', label: 'See under the clouds', back: 'Clouds back on', note: 'What radar saw through the clouds: NASA\'s Magellan, 1990 to 1994. The orange is added; radar sees no colour.' },
    day: '117 Earth days', year: '225 Earth days', temp: '464 °C, day and night',
    text: 'The hottest planet, hot enough to melt lead, under clouds of acid and air 90 times as heavy as ours. It turns backwards, so slowly that you could outwalk the sunset.',
    note: 'To the eye it is a blank cream ball; the faint streaks show in ultraviolet.',
  },
  earth: {
    name: 'Earth', kind: 'Planet', R: 6378.1, f: 0.99665, spin: 23.93, tilt: 23.4, pole: [0, 90], g: 9.8, map: 'earth', extra: 'earth-extra', shade: 'earth', air: { tau: [0.045, 0.105, 0.25], color: [1, 1, 1], hug: 0.08, height: 0.005, lift: 26 }, moons: ['moon'],
    day: '24 hours', year: '365.25 days', temp: '15 °C on average',
    text: 'The only world known to have anyone on it. All the air you could breathe is the thin blue line at the edge. Turn the light behind it and find your city.',
  },
  moon: {
    name: 'The Moon', kind: 'Moon of Earth', R: 1737.4, f: 1, spin: 655.7, tilt: 6.7, pole: [270, 66.5], g: 1.62, map: 'moon', gain: 1.2, slope: ['moon', 0.9], shade: 'rock', of: 'earth',
    day: '29.5 Earth days', year: '27.3 days round the Earth', temp: '120 °C by day, −130 °C by night',
    text: 'It always shows us the same face. Turn it round: the far side, which nobody saw until 1959, has almost none of the dark seas of old lava.',
  },
  mars: {
    name: 'Mars', kind: 'Planet', R: 3396.2, f: 0.99411, spin: 24.6, tilt: 25.2, pole: [317.68, 52.89], g: 3.7, map: 'mars', gain: 1.45, face: -78, lean: 55, slope: ['mars', 0.3], shade: 'rock', air: { tau: [0.05, 0.055, 0.06], color: [0.95, 0.86, 0.76], hug: 0.35, height: 0.007, lift: 2.2 },
    day: '24 hours 40 minutes', year: '687 Earth days', temp: '−65 °C on average',
    text: 'A cold desert coloured by rust. Find Olympus Mons, a volcano two and a half times as high as Everest, and Valles Marineris, a canyon as long as the United States is wide.',
  },
  ceres: {
    name: 'Ceres', kind: 'Dwarf planet', R: 469.7, f: 0.95, spin: 9.07, tilt: 4, pole: [291.4, 66.8], g: 0.28, map: 'ceres', slope: ['ceres', 0.8], gain: 1.35, shade: 'rock',
    day: '9 hours', year: '4.6 Earth years', temp: '−105 °C',
    text: 'The biggest thing in the asteroid belt, and still smaller across than Texas. The bright specks in one crater are salt, left by brine that welled up from below.',
  },
  jupiter: {
    name: 'Jupiter', kind: 'Planet', R: 71492, f: 0.93513, spin: 9.93, tilt: 3.1, pole: [268.06, 64.5], g: 23.1, map: 'jupiter', shade: 'gas', moons: ['io', 'europa', 'ganymede', 'callisto'],
    day: '9 hours 56 minutes', year: '11.9 Earth years', temp: '−110 °C at the cloud tops',
    text: 'Heavier than all the other planets together, with no ground to stand on. It spins so fast that it bulges. The Great Red Spot is a storm wider than the Earth that has blown for well over 150 years.',
  },
  io: {
    name: 'Io', kind: 'Moon of Jupiter', R: 1821.6, f: 1, spin: 42.46, tilt: 0, g: 1.8, map: 'io', slope: ['io', 0.05], gain: 1.5, warm: 0.97, shade: 'rock', of: 'jupiter',
    day: '42 hours', year: '1.8 days round Jupiter', temp: '−130 °C, lava at 1,600 °C',
    text: 'The most volcanic place known. Jupiter squeezes it like a rubber ball, and the heat drives hundreds of volcanoes that paint it with sulphur. The red ring is fresh fallout round the volcano Pele.',
  },
  europa: {
    name: 'Europa', kind: 'Moon of Jupiter', R: 1560.8, f: 1, spin: 85.2, tilt: 0, g: 1.31, map: 'europa', slope: ['europa', 0.1], shade: 'ice', of: 'jupiter',
    day: '3.6 Earth days', year: '3.6 days round Jupiter', temp: '−160 °C',
    text: 'A shell of cracked ice over an ocean with about twice as much water as all of Earth\'s seas. It is one of the best places to look for life. NASA\'s Europa Clipper gets there in 2030.',
    note: 'Colour added to a black and white mosaic.',
  },
  ganymede: {
    name: 'Ganymede', kind: 'Moon of Jupiter', R: 2631.2, f: 1, spin: 171.7, tilt: 0, g: 1.43, map: 'ganymede', slope: ['ganymede', 0.28], shade: 'rock', of: 'jupiter',
    day: '7.2 Earth days', year: '7.2 days round Jupiter', temp: '−160 °C',
    text: 'The biggest moon of all, bigger than Mercury, and the only one with a magnetic field of its own. Dark old ground is cut by bands of younger, grooved ice.',
    note: 'Colour added to a black and white mosaic; the smooth parts near the poles are filled in.',
  },
  callisto: {
    name: 'Callisto', kind: 'Moon of Jupiter', R: 2410.3, f: 1, spin: 400.5, tilt: 0, g: 1.24, map: 'callisto', slope: ['callisto', 0.28], gain: 1.5, shade: 'rock', of: 'jupiter',
    day: '16.7 Earth days', year: '16.7 days round Jupiter', temp: '−140 °C',
    text: 'The most cratered face in the Solar System. Nothing has resurfaced it in four billion years. The pale bullseye is Valhalla, an impact whose rings spread 3,800 km across.',
    note: 'Colour added to a black and white mosaic; the smooth parts near the poles are filled in.',
  },
  saturn: {
    name: 'Saturn', kind: 'Planet', R: 60268, f: 0.90204, spin: 10.66, tilt: 26.7, pole: [40.59, 83.54], g: 9, map: 'saturn', shade: 'gas', rings: true, lean: 62, moons: ['enceladus', 'titan'],
    day: '10 hours 40 minutes', year: '29.4 Earth years', temp: '−140 °C at the cloud tops',
    text: 'The rings are lumps of almost pure water ice, from dust to houses. They reach 280,000 km from edge to edge, but most are only about 10 metres thick. Turn the light and look at their dark side: the thin rings glow and the thick one goes black.',
  },
  enceladus: {
    name: 'Enceladus', kind: 'Moon of Saturn', R: 252.1, f: 1, spin: 32.9, tilt: 0, g: 0.113, map: 'enceladus', shade: 'ice', of: 'saturn',
    day: '33 hours', year: '1.4 days round Saturn', temp: '−200 °C',
    text: 'Small enough to fit inside Arizona, and the whitest world there is. From the blue cracks near its south pole, jets of sea water spray out into space. They feed one of Saturn\'s rings.',
    note: 'Colours strengthened, including a little infrared and ultraviolet.',
  },
  titan: {
    name: 'Titan', kind: 'Moon of Saturn', R: 2574.7, f: 1, spin: 382.7, tilt: 0, g: 1.35, color: '#d79a45', shade: 'cloud', air: { tau: [0.16, 0.14, 0.13], color: [0.92, 0.66, 0.36], hug: 0.75, height: 0.016, lift: 3.5, veil: 0, top: 1.16, layer: [0.10, 0.10, 0.2, 0.075] }, of: 'saturn', switchTo: { map: 'titan-ground', shade: 'cloud', label: 'See under the haze', back: 'Haze back on', note: 'What Cassini saw through the haze in infrared. The orange is added.' },
    day: '16 Earth days', year: '16 days round Saturn', temp: '−179 °C',
    text: 'The only other world with rain, rivers and seas, but they are liquid natural gas. Its air is thicker than ours and the pull is so weak that you could strap on wings and fly.',
  },
  uranus: {
    name: 'Uranus', kind: 'Planet', R: 25559, f: 0.97707, spin: -17.24, tilt: 82.2, pole: [257.31, -15.18], g: 8.7, map: 'uranus', shade: 'gas', air: { tau: [0.03, 0.035, 0.04], color: [0.9, 1, 1], hug: 0.2, height: 0.005, lift: 2.5 },
    day: '17 hours', year: '84 Earth years', temp: '−195 °C at the cloud tops',
    text: 'It lies on its side, so each pole gets 42 years of sunlight and then 42 of night. A collision long ago may have knocked it over.',
    note: 'Its true colour, worked out in 2024 from Hubble and the Very Large Telescope. Its thin dark rings are left out.',
  },
  neptune: {
    name: 'Neptune', kind: 'Planet', R: 24764, f: 0.98292, spin: 16.11, tilt: 28.3, pole: [299.36, 43.46], g: 11, map: 'neptune', shade: 'gas', air: { tau: [0.035, 0.05, 0.07], color: [0.85, 0.96, 1], hug: 0.2, height: 0.005, lift: 2.5 }, moons: ['triton'],
    day: '16 hours', year: '164 Earth years', temp: '−200 °C at the cloud tops',
    text: 'The deep blue you know was never real. Voyager\'s pictures were darkened in 1989 to bring out the clouds, and the warning got lost. In 2024 astronomers put it right: nearly the same pale blue as Uranus. Winds here pass 2,000 km/h.',
    note: 'Its bands are drawn a little stronger than they are; the wisps of cloud are as Voyager 2 saw them in 1989.',
  },
  triton: {
    name: 'Triton', kind: 'Moon of Neptune', R: 1353.4, f: 1, spin: 141, tilt: 0, g: 0.78, map: 'triton', shade: 'ice', of: 'neptune',
    day: '5.9 Earth days', year: '5.9 days round Neptune, backwards', temp: '−235 °C',
    text: 'It goes round Neptune the wrong way, so it was probably captured. Geysers of nitrogen leave dark streaks across its pink southern ice.',
    note: 'Only Voyager 2 has been there. The smooth grey north has never been seen.',
  },
  pluto: {
    name: 'Pluto', kind: 'Dwarf planet', R: 1188.3, f: 1, spin: 153.3, tilt: 20, lean: 90, pole: [132.99, -6.16], g: 0.62, map: 'pluto', slope: ['pluto', 0.6], shade: 'ice', air: { tau: [0.006, 0.011, 0.022], color: [0.75, 0.88, 1.0], hug: 0.9, height: 0.02, lift: 11, top: 1.14 }, moons: ['charon'],
    day: '6.4 Earth days', year: '248 Earth years', temp: '−225 °C',
    text: 'The heart is a sea of frozen nitrogen a thousand kilometres wide, slowly churning. In the time since Pluto was found, in 1930, it has not yet been once round the Sun.',
    note: 'Shown with its north up; it really lies tipped right over. The blurry side was seen only from far off, and the smooth grey south has never been seen.',
  },
  charon: {
    name: 'Charon', kind: 'Moon of Pluto', R: 606, f: 1, spin: 153.3, tilt: 0, g: 0.29, map: 'charon', slope: ['charon', 0.55], shade: 'rock', of: 'pluto',
    day: '6.4 Earth days', year: '6.4 days round Pluto', temp: '−220 °C',
    text: 'Half as wide as Pluto, and each always shows the other the same face. The rust on its north pole is gas that leaked from Pluto, froze there and was tanned by sunlight.',
    note: 'The blurry side was seen only from far off, and the smooth grey south has never been seen.',
  },
};

export const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'ceres', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
export const MOONS = ['moon', 'io', 'europa', 'ganymede', 'callisto', 'enceladus', 'titan', 'triton', 'charon'];
/** Average distance from the Sun, AU (fact sheets). */
export const DISTANCE = { mercury: 0.387, venus: 0.723, earth: 1, mars: 1.524, ceres: 2.77, jupiter: 5.203, saturn: 9.573, uranus: 19.165, neptune: 30.18, pluto: 39.48 };

const km = (n) => `${Math.round(n).toLocaleString('en-US')} km`;

export function bodyCard(id) {
  const b = BODIES[id];
  const w = b.g / 9.8;
  const pull = id === 'sun' ? 'You would weigh 28 times as much'
    : Math.abs(w - 1) < 0.02 ? 'You weigh what you weigh'
      : w > 1.05 ? `You would weigh ${w.toFixed(1)} times as much`
        : w > 0.85 ? `You would weigh ${Math.round(w * 100)}% of what you do now`
          : `A 70 kg person would feel like ${w * 70 < 10 ? (w * 70).toFixed(1) : Math.round(w * 70)} kg`;
  return {
    kicker: `${b.kind} · ${km(b.R * 2)} across`,
    title: b.name,
    body: b.text,
    fact: [`Day: ${b.day}`, b.year && `Year: ${b.year}`, b.temp.replaceAll('−', '−\u2060').replaceAll(' °C', '\u00a0°C'), pull].filter(Boolean).join(' · '),
    note: b.note,
  };
}

export const SOURCES = 'Maps: NASA, JPL, USGS, SwRI, ASU, SSI spacecraft images, with Venus\'s and the Earth\'s clouds, Saturn and Neptune\'s detail from Solar System Scope (CC BY 4.0), some recoloured. Rings: Cassini UVIS. Orbits: JPL. Stars: Yale Bright Star Catalogue; Milky Way: NASA/GSFC SVS. Figures: NASA fact sheets.';

export const TOUR = [
  { mode: 'orrery', title: 'Our neighbourhood, now', body: 'This is where the planets really are today. They all go round the same way, nearly on one flat sheet, because they all formed from one spinning disc of gas and dust.', fact: 'Sizes and distances are squeezed to fit the room. You will see the true ones.' },
  { mode: 'hold', id: 'sun' },
  { mode: 'hold', id: 'earth' },
  { mode: 'size', id: 'jupiter', title: 'How big, really', body: 'Every world at one scale: the Earth is a ball you could carry, and Jupiter is taller than two people. The wall at the end of the row is the edge of the Sun. A hundred and nine Earths would line up across it.', fact: 'One metre here is 32,000 km.' },
  { mode: 'hold', id: 'saturn', light: 2 },
  { mode: 'hold', id: 'neptune' },
  { mode: 'hold', id: 'pluto' },
  { mode: 'distance', title: 'How far, really', body: 'Now the true distances. The Sun is a ball the size of a grapefruit. At that size the Earth is a grain of sand 15 metres down the line, and Neptune is 450 metres away. Almost all of it is nothing at all.', fact: 'One step here is about 10 million km. Ride a beam of light to feel it.' },
];

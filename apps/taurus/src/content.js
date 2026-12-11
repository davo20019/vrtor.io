// The stops. `place`: the stretch of ground (its folder of baked ground); `at`, `look`: metres east and north of its
// middle; `from`: where Challenger is from there, for the Rover's dials; `up`: how high to look (degrees), when that isn't where the thing is.
export const PLACES = {
  // Challenger's middle, 20.1909 N 30.7717 E. Evening walk of 11 December 1972, Houston time.
  lm: {
    name: 'Challenger', date: '11 Dec 1972', far: 'You are here', objects: [
      { model: 'lm', x: 0, z: 0, yaw: 278, round: 3.6, core: 1.5, pads: 4.42 },
      { model: 'rover', x: -9.0, z: 9.6, yaw: 330, round: 1.7, lift: 0 },
      { kind: 'flag', x: -5.5, z: 18.3, yaw: 221 },
    ],
    shadow: { x: -6, z: 6, half: 26 },
  },
  // The central station of the experiments, 185 m west of Challenger.
  alsep: {
    from: [192, -36], name: 'The experiments', date: '11 Dec 1972', far: '195 m', objects: [
      { model: 'alsep-cs', x: 0, z: 0, yaw: 8, round: 0.6 },
      { model: 'alsep-rtg', x: 3.0, z: 1.5, yaw: 30, round: 0.4 },
      { model: 'alsep-leam', x: 6.5, z: -5.4, yaw: 5, round: 0.35 },
      { model: 'alsep-lace', x: 12.5, z: 5.2, yaw: 0, round: 0.3 },
      { model: 'alsep-lsg', x: -8.3, z: 3.7, yaw: 0, round: 0.35 },
      { model: 'alsep-lsp', x: -8.0, z: 8.2, yaw: 0 },
      { model: 'alsep-hfe', x: 1.4, z: 9.5, yaw: 0, round: 0.35 },
      { model: 'alsep-gm', x: 0.7, z: -9.7, yaw: 20 },
      { kind: 'cables' },
      { model: 'georock', x: -1.7, z: -47, yaw: 40, rock: true, round: 3 },
      { model: 'rover', x: 18, z: 3.6, yaw: 268, round: 1.7 },
      { model: 'lm', x: 192.1, z: -35.7, yaw: 278 },
    ],
    shadow: { x: 4, z: 0, half: 24 },
  },
  shorty: {
    from: [4195, -740], name: 'Shorty crater', date: '12 Dec 1972', far: '4 km', exposure: 2.8, objects: [
      { model: 'rover', x: 0, z: 0, yaw: 285, round: 1.7 },
      { model: 'gnomon', x: -7.1, z: 5.75, yaw: 150 },
      { model: 'shortyrock', x: -12.3, z: 8.7, yaw: 20, rock: true, round: 2.4, lift: -0.3 },
    ],
    shadow: { x: -4, z: 3, half: 22 },
  },
  st6: {
    from: [-805, -3003], name: 'Station 6', date: '13 Dec 1972', far: '3 km', exposure: 2.6, objects: [
      { model: 'rover', x: 0, z: 0, yaw: 330, round: 1.7 },
      { model: 'tracy2', x: 11.3, z: 9.5, yaw: 29, rock: true, round: 4.2, lift: -0.2 },
      { model: 'tracy1', x: 17.5, z: 14, yaw: 7, rock: true, round: 3, lift: -0.2 },
      { model: 'tracy4', x: 10.4, z: 1.4, yaw: 60, rock: true, round: 2.2, lift: -0.35 },
      { model: 'tracy5', x: 13.8, z: -0.4, yaw: -35, rock: true, round: 2.5, lift: -0.35 },
      { model: 'tracy3', x: 7.5, z: -5.5, yaw: 0, rock: true, round: 1 },
    ],
    shadow: { x: 10, z: 4, half: 26 },
  },
};

export const STOPS = [
  {
    place: 'lm', at: [10.5, 13.5], look: [-7, 3.6], up: 3, phone: { look: [-0.6, 1.2] }, name: 'Taurus-Littrow',
    radio: ['step', 'Gene Cernan, as he stepped onto the Moon here'],
    title: 'You are on the Moon', how: true,
    body: 'It is December 1972, and Apollo 17 is down in a valley deeper than the Grand Canyon. The bright hill ahead is the South Massif, 2.3 km high and 8 km away. With no air to soften it, nothing tells your eye how far.',
  },
  {
    place: 'lm', at: [-9.6, 3.4], look: [-0.6, -0.2], up: 9, name: 'The lunar module',
    radio: ['stroll', 'Harrison Schmitt and Gene Cernan, singing on the way back to Challenger'],
    title: 'Challenger',
    body: 'Two men lived three days in this, with walls in places as thin as a few sheets of kitchen foil. The gold legs stay here for good. Only the top half flew home.',
    fact: 'The ladder is in the shade on purpose: they landed with the morning Sun behind them, so the ground ahead showed its shadows.',
  },
  {
    place: 'lm', at: [-4.1, 19.9], look: [-5.6, 18.5], up: 22, phone: { at: [-4.95, 18.95], look: [-6.4, 17.7], up: 25 }, name: 'The flag',
    radio: ['flag', 'Gene Cernan, with the flag just planted here'],
    title: 'The Earth does not move',
    body: 'Look up past the flag. Earth hangs in the same part of the sky all day and all night, and only turns and changes shape. This is the side that faced the Moon that evening: the Pacific, two thirds lit.',
    fact: 'This flag had hung in Mission Control since Apollo 11. A rod along the top holds it out, as there is no wind.',
  },
  {
    place: 'lm', at: [-6.2, 12.6], look: [-9.0, 9.6], up: -9, name: 'The Rover',
    radio: ['fender', 'Gene Cernan, as he knocked the fender off'],
    title: 'A car for the Moon',
    body: 'It came folded against Challenger\'s side. Electric, about 210 kg, wheels of woven wire. They drove it 36 km in three days, at up to 18 km/h. Now you can.', drive: true,
    fact: 'A hammer tore off part of a rear fender, so they taped four maps together and clamped them on to keep the dust off.',
  },
  {
    place: 'alsep', at: [-5.2, -4.2], look: [1.2, 1.0], up: -4, name: 'The experiments',
    radio: ['wizard', 'the crew, setting off for this spot with the experiments'],
    title: 'Left running',
    body: 'A small power station of plutonium, and cables to instruments that listened for moonquakes, felt for heat, sniffed for gas and weighed the ground. They sent their readings to Earth until 1977.',
    fact: 'Turn to the Sun to find Challenger, 195 m off. It looks much closer.',
  },
  {
    place: 'shorty', at: [-5.6, 9.8], look: [12, 60], up: -8, name: 'Shorty crater',
    radio: ['rim', 'Harrison Schmitt, describing a rock on this rim'],
    title: 'The edge of Shorty',
    body: 'A crater 110 m wide and 14 m deep, four kilometres from Challenger. They parked on its rim and had about half an hour here.',
    fact: 'They could go no farther than they could walk home: had the Rover died, their oxygen had to last the way back.',
  },
  {
    place: 'shorty', at: [-7.6, 3.2], look: [-6.4, 5], up: -31, name: 'The orange soil',
    radio: ['orange', 'the moment they saw it'],
    title: 'It\'s orange!',
    body: 'Harrison Schmitt, the only geologist to walk on the Moon, scuffed the ground here and saw colour. It is glass: tiny beads thrown out by a fountain of lava 3.6 billion years ago, then buried.',
    fact: 'He dug the trench to see how deep it went.',
  },
  {
    place: 'st6', at: [19.5, 25], look: [13.4, 11], up: 1, phone: { at: [21.2, 28.6], look: [13.9, 11] }, name: 'Station 6',
    radio: ['slope', 'the crew, parked on the slope by this boulder'],
    title: 'Tracy\'s Rock',
    body: 'This boulder rolled half a kilometre down the North Massif, left a furrow you can still see up the slope, and broke into five. Gene Cernan later said he wished he had written his daughter Tracy\'s name in the dust on it.',
    fact: 'Painters have since shown the name there. It never was.',
  },
  {
    place: 'st6', at: [5.5, 10.5], look: [-2.5, -9], up: -7, name: 'The way home',
    radio: ['last', 'Gene Cernan\'s last words before he climbed the ladder'],
    title: 'The valley below',
    body: 'Challenger is 3 km off down there, too small to pick out. The next day Cernan climbed its ladder, and nobody has walked on the Moon since.',
  },
];

/** At the Rover's controls. */
export const DRIVING = {
  kicker: 'The Rover',
  title: 'You have the controls',
  body: 'You are in the commander\'s seat, on the left. It tops out at 13 km/h, takes its time to steer, and floats over bumps: it is heavy to turn, yet a sixth of its weight holds it down. Look back at your tracks.',
  how: {
    xr: 'Either stick drives and steers. Or squeeze the grip on the T between the seats, and push it on, back or sideways. B or Y brakes.',
    flat: 'W or the up arrow goes, S brakes and backs up, A and D steer, Space brakes hard. Drag to look round.',
    touch: 'The stick, or the arrows, drive and steer. Drag to look round.',
  },
};

export const ABOUT = {
  title: 'About this place',
  body: 'The hills, craters and positions are measured, from NASA\'s Lunar Reconnaissance Orbiter. The Sun and Earth stand where they stood. Drive past 50 m and the ground is measured to 2 m, with no loose stones. Anything on the ground smaller than about a metre is made up, to the sizes and numbers craters and stones really come in: so are the footprints, and the boulders\' exact shapes.',
  fact: 'Challenger, the Rover and the experiments are our own models, from published sizes and the crew\'s photographs. Inside Challenger is the cockpit of NASSP, a simulator built by volunteers, and the computer runs the program that flew. The voices are NASA\'s recordings of the crew. The suit\'s sounds are ours: outside it, the Moon is silent.',
  source: 'Terrain and pictures: NASA/GSFC/Arizona State University. Hills far off: LOLA and Kaguya teams. Positions: Haase et al. 2019. Cabin: NASSP. Computer: Virtual AGC. Earth: NASA GIBS. NASA does not endorse this site.',
};

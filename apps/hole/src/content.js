// Every word on the cards, and the numbers behind them (checked in test/schwarzschild.test.mjs).

export const SOURCES = 'Milky Way: NASA/Goddard Scientific Visualization Studio, Deep Star Maps 2020. Stars: Yale Bright Star Catalogue.';

export const ABOUT = {
  intro: {
    kicker: 'Sagittarius A* · 4.3 million Suns',
    title: 'A black hole',
    body: 'You are hovering over a black hole with the mass of the one at the centre of our galaxy. Every ray of light here follows Einstein\'s equations: the dark circle, the ring round it and the bent stars behind it come out of them.',
  },
  real: {
    kicker: 'What is real here',
    title: 'What we changed',
    body: 'The bending, the sizes and the shifts in colour are calculated. Three things are for your eyes: the disk is cooled to a glow you could look at (a real one shines in X-rays), it turns forty times too fast, and you can stand still. Real Sagittarius A* has only a thin, faint haze of gas. The stars are the ones seen from Earth.',
    fact: 'This hole does not spin. Real ones do, which makes the shadow slightly lopsided.',
  },
};

/** Each stop: where you hover (r in rs, tilt over the disk in degrees), and what is switched on. */
export const TOUR = [
  {
    id: 'shadow', r: 22, tilt: 9, kicker: 'The dark circle', title: 'The shadow',
    body: 'The dark circle is not the hole itself. It is every direction light cannot reach you from, because a ray aimed there would end inside. It looks 2.6 times as wide as the hole really is.',
    fact: 'The hole\'s edge, the horizon, is 12.7 million km from its centre: 18 times the Sun\'s radius.',
  },
  {
    id: 'over', r: 17, tilt: 5, kicker: 'The bright arch', title: 'Seeing behind it',
    body: 'The disk is flat. The arch over the top is its far side, behind the hole: light leaving it upward is bent over the top and down to you. Follow the disk under the hole and you find its underside, bent round the other way.',
    fact: 'Jean-Pierre Luminet first showed this arch in 1979, inked dot by dot by hand. The film Interstellar made it famous in 2014.',
  },
  {
    id: 'ring', r: 9, tilt: 20, marks: true, kicker: 'The thin ring', title: 'Light that went round',
    body: 'Right at the shadow\'s edge is a hair-thin ring: the disk again, by light that circled the hole before coming your way. Inside it are ever thinner rings, one for each extra half turn. The orange line marks 1.5 radii, where light itself can orbit. The blue line marks 3, the last safe orbit for anything else.',
    fact: 'Each ring is about 23 times thinner than the last.',
  },
  {
    id: 'doppler', r: 14, tilt: 12, kicker: 'One side brighter', title: 'Gas at half light speed',
    body: 'The inner disk goes round at half the speed of light. The side coming towards you is bluer and far brighter; the side going away is redder and dim. The film left this out because it looked odd. Press Film colours to see it their way.',
    fact: 'Gravity also reddens light as it climbs out. From the disk\'s inner edge it loses 18 percent of its energy before any motion counts.',
  },
  {
    id: 'bare', r: 12, tilt: 4, disk: false, kicker: 'No disk', title: 'Einstein\'s ring',
    body: 'With the gas gone, only the sky shows where the hole is. The heart of the Milky Way is directly behind it, smeared into a ring. Near the shadow, look for the whole sky again, squeezed and reversed: even what is behind you is in there.',
    fact: 'Most black holes have no disk. A few have been found only by the stars they bend or pull.',
  },
  {
    id: 'clock', r: 1.6, tilt: 25, look: { yaw: 1.35, pitch: 0 }, kicker: 'Hovering close', title: 'Your clock runs slow',
    body: 'Here, at 1.6 radii, two of your hours pass while more than three go by far away. The black fills almost half of everything. Turn round: all the rest of the sky is behind you, bluer and brighter.',
    fact: 'To hover here you would need engines pushing 230,000 times harder than Earth\'s gravity. In orbit or falling you would feel nothing.',
  },
  {
    id: 'beam', r: 20, tilt: 9, lab: true, kicker: 'Try it', title: 'Shoot a beam past it',
    body: 'This table is a map of the hole from above. Point at the table and press to send a beam of light that way. Aim wide and it bends a little. Aim near and it whips right round. Nearer still and it never comes out.',
    fact: 'The line between the two is a miss of 2.598 radii. Aim there and light circles before it decides.',
  },
  {
    id: 'eht', r: 26, tilt: 73, kicker: 'A real picture', title: 'What telescopes saw',
    body: 'In 2019 the Event Horizon Telescope, eight radio dishes working as one the size of the Earth, showed M87*: a fuzzy orange doughnut, brighter at the bottom, with a dark middle. In 2022 it showed Sagittarius A*: the same doughnut with three bright blobs. You are seeing it from M87*\'s angle, nearly from above, and far sharper than they could.',
    fact: 'The two look the same size from Earth, about that of a doughnut on the Moon: M87* is 1,500 times bigger and 2,000 times further.',
  },
  {
    id: 'scale', r: 40, tilt: 14, kicker: 'How big', title: 'The same shape, any size',
    body: 'This hole, 25 million km across, would fit inside Mercury\'s orbit with room to spare. M87*, at 6.5 billion Suns, would swallow Pluto\'s orbit three times over. Squeeze the Sun into a black hole and it would be 6 km across. The Earth would make a marble.',
    fact: 'Every one that doesn\'t spin looks exactly like this. Only the size changes.',
  },
  {
    id: 'fall', r: 14, tilt: 22, kicker: 'The last stop', title: 'Fall in',
    body: 'Ready? You join the free fall of something dropped from far away, and feel no weight. It would take 24 minutes to reach the horizon from here; we hurry that part. From the horizon to the end is 28 seconds, and that runs in real time. You can stop whenever you like.',
    fact: 'Nothing flashes and nothing jolts. The view is worked out all the way in.',
  },
];

/** What the plunge says as it goes: the card for the first line whose r is at or below yours. */
export const FALLING = [
  { r: 99, kicker: 'Falling', title: 'You feel nothing', body: 'You are in free fall, weightless. Because you are rushing inward, the light ahead crowds forward: the hole looks smaller than it did when you hovered here.' },
  { r: 6, kicker: 'Six radii', title: 'Faster', body: 'At six radii you pass a hovering observer at two fifths of the speed of light. The stars behind you redden and dim.' },
  { r: 3, kicker: 'Three radii', title: 'The last orbit', body: 'Inside here nothing stays in orbit: gas at the disk\'s inner edge tips over and falls, like you.' },
  { r: 1.5, kicker: 'One and a half radii', title: 'Where light orbits', body: 'A hovering observer here sees black fill exactly half the sky. You, falling, still see it as a wide disc ahead.' },
  { r: 1.02, kicker: 'The horizon', title: 'You crossed it', body: 'Nothing marked it. No wall, no flash. The black disc covers 84 degrees. You can still see the stars, because their light falls in after you. Yours will never get back. Turn round to see them.' },
  { r: 0.6, kicker: 'Inside · real time', title: 'Every way is down', body: 'In here the centre is not a place ahead. It is a moment to come. Firing your engines only changes how soon.' },
  { r: 0.16, kicker: 'The last second or two', title: 'The sky closes to a band', body: 'Black fills half of everything ahead, and the light of the outside is squeezed into a ring round you. Look to your side.' },
];

export const END = {
  kicker: 'The end',
  title: 'Here the equations stop',
  body: 'A tenth of a second before the middle, the pull on your feet beats the pull on your head by ten times Earth\'s gravity, and then by anything you like. At the middle the equations give infinity, which means they no longer describe anything. Nobody knows what is there.',
  fact: 'In a hole the mass of the Sun those tides would kill you hundreds of kilometres above the horizon. Big holes are gentle at the edge.',
};

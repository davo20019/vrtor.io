// What each stop on the walk says. `at` and `look` are places in the station's axes, metres (x to starboard, y away
// from the Earth, z the way it flies); `t` is seconds into the lap (orbit.js), so the light and the ground are right.
export const STOPS = [
  {
    name: 'The airlock', t: 2035, at: [13, -2.5, -9], look: [4, -6.2, -2],
    title: 'Outside the hatch',
    body: 'This is Quest, the airlock that spacewalkers leave from. You and the station are both falling round the Earth at 17,100 mph, so the station seems to float beside you while the ground slides by underneath.',
    fact: 'It takes 93 minutes to go once round. What you see below is the real Earth, photographed from space on 18 September 2026, clouds and all.',
    how: true,
  },
  {
    name: 'Handrails', t: 1180, at: [2.86, -4.65, 2.1], look: [2.5, -5.8, 8],
    title: 'Hand over hand',
    body: 'There is nothing to stand on out here, so astronauts cross the station by their hands, rail to rail. This is Destiny, the American laboratory. Every rail on it is there for a glove.',
    fact: 'A spacewalk usually lasts between five and eight hours, and the gloves push back each time a hand closes.',
  },
  {
    name: 'Cupola', t: 2100, at: [-10.2, -6.9, 1.2], look: [-6.6, -8.6, -5],
    title: 'The window on the world',
    body: 'The Cupola is the crew\'s bay window, seven panes facing straight down at the Earth. From inside, this is where astronauts take most of their pictures. Look the other way and you have their view.',
    fact: 'The round pane is 80 cm (31 inches) across, the largest window ever flown in space when it arrived in 2010.',
  },
  {
    name: 'Canadarm2', t: 2640, at: [9.8, -9.2, 0.2], look: [2.4, -9.6, 6],
    title: 'The arm that built it',
    body: 'Canadarm2 is 17.6 m (58 ft) long and lifted most of this station into place. It has a hand at each end and can walk end over end. Spacewalkers ride on it, their boots clipped to the tip.',
    fact: 'It bends at seven joints, as your arm does. It couldn\'t hold up its own weight on Earth.',
  },
  {
    name: 'The truss', t: 1250, at: [10, 5.5, 4], look: [26, 0.5, 0],
    title: 'The backbone',
    body: 'The truss runs 109 m (358 ft) from tip to tip, about a football field with its end zones. It carries the solar arrays, the radiators that shed the station\'s heat as infrared, and the rails of a little train that carries the arm.',
    fact: 'It went up in eleven pieces between 2000 and 2009.',
  },
  {
    name: 'Solar arrays', t: 1900, at: [30.6, 12.2, -3.5], look: [33.5, 0.4, -24],
    title: 'Wings of glass',
    body: 'Each of the eight big wings is 34 m (112 ft) long, longer than an airliner\'s wing, and thin enough to have flown up folded in a box. The smaller, newer arrays in front of some of them were unrolled like carpets. They all turn to follow the Sun, once round every lap.',
    fact: 'Work out here waits until the panels are safe: they make electricity whenever the Sun is on them, and it can\'t be switched off.',
  },
  {
    name: 'Kibo', t: 1250, at: [-9.5, 1.2, 18], look: [-8.5, -5, 11],
    title: 'The porch',
    body: 'Kibo, Japan\'s laboratory, is the largest room on the station, and the only one with a porch. Experiments go out through a small airlock and sit on it in the vacuum, moved about by the lab\'s own arm.',
    fact: 'Sunlit metal out here can reach 120 C (250 F). The same metal in the dark, 45 minutes later, can fall to -150 C (-250 F).',
  },
  {
    name: 'Zvezda', t: 2880, at: [6, -1, -31], look: [0, -4, -26],
    title: 'Where they first lived',
    body: 'The first crew moved into Zvezda on 2 November 2000. Someone has lived on this station every day since: no child now in school was born before people lived in space.',
    fact: 'The station sinks a little every day, brushed by the last traces of air. Engines at this end push it back up.',
  },
  {
    name: 'Night', t: 3830, at: [-0.6, -9.0, 14.5], look: [3, -16.5, 34],
    title: 'The other side',
    body: 'Half of every lap is night. You are coming down on eastern China, and the lights are its cities. Look along the edge of the Earth for a thin green line: that is the air itself, glowing.',
    fact: 'The glow is sunlight from the day. It breaks up the molecules high in the air, and they give the light back as they join again at night.',
  },
  {
    name: 'Sunrise', t: 130, at: [0.5, -9.6, -4], look: [3.3, -12.4, 12],
    title: 'Sixteen mornings a day',
    body: 'Watch the edge of the Earth ahead. The air bends and reddens the light first, then the whole band turns blue, and in a few seconds the Sun is simply up. There is no sky out here to brighten.',
    fact: 'Each day the crew passes through 16 sunrises and 16 sunsets.',
    wait: true,
  },
  {
    name: 'Letting go', t: 1500, at: [14, 5, 25], look: [0, -4, 2],
    title: 'On the end of the rope',
    body: 'Every spacewalker is tied to the station by a steel tether 26 m (85 ft) long. Push off, and you will keep going, with nothing to slow you, until it stops you.',
    fact: 'If it ever broke there is one more chance: a jetpack called SAFER, worn under the backpack, with enough gas to fly back once. Nobody has ever needed it.',
    free: true,
  },
];

// What the cards say; sources in assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Michelangelo, 1501 to 1504',
    title: 'David',
    text: 'One block of marble, 5.17 metres tall with its base: three times your height. He was 26 when he started it. Walk all the way round. Then rise to the face, which no visitor can do, and see what he is looking at.',
    fact: 'The block was second-hand. Another sculptor had begun on it and given up, and it lay for decades in the cathedral\'s yard.',
  },
  statue: {
    kicker: 'The statue',
    title: 'From a scan',
    text: 'The shape is a 3D scan of the statue\'s form, set at its real height. Its finest chisel marks are lost in scanning, and the marble\'s colour here is a likeness, not a photograph.',
    fact: 'Scan: Scan the World, CC BY-SA 4.0.',
  },
  light: {
    kicker: 'Raking light',
    title: 'Light from the side',
    text: 'A lamp to one side shows what the skylight softens: ribs, veins, the tendons of the neck, and how tense he is under the calm pose.',
    fact: 'Walk round with the lamp on: each side of him is a different statue.',
  },
  face: {
    kicker: 'Five metres up',
    title: 'Face to face',
    text: 'From the floor he looks calm. From here you can see the frown. The eyes are cut deep, the pupils hollowed out, and they look hard at something to his left: Goliath, coming.',
    fact: 'The head is too big for the body. The statue was ordered for high up on the cathedral, to be seen from far below.',
  },
};

// `at` metres from the middle of the pedestal (x right, y up from the floor, z away from you); `from` the side you see
// it from, degrees round from the front (positive to your right); `stand` how high your eyes are in the headset.
export const TOUR = [
  {
    id: 'whole', at: [0, 4.4, 0], from: 0, radius: 8, low: true,
    kicker: 'From the front', title: 'The moment before',
    text: 'Other Davids stand on Goliath\'s cut-off head. This one hasn\'t fought yet. All his weight is on one leg, the other is loose, and the fight is still to come.',
    fact: 'It took more than 40 men four days to roll it through Florence to the town hall, in 1504.',
  },
  {
    id: 'face', at: [-0.56, 6.72, -0.1], from: 30, radius: 2.1,
    kicker: 'The head', title: 'The frown',
    text: 'The brows are drawn together, the nostrils wide, the lips shut. The hollowed pupils catch shadow, so the eyes seem to look from the floor far below.',
    fact: 'Since 1873 he has been indoors. Outside for more than 350 years, the rain wore the top of his hair.',
  },
  {
    id: 'neck', at: [-0.5, 6.52, -0.05], from: -35, radius: 1.5,
    kicker: 'The neck', title: 'A standing vein',
    text: 'On the right of his neck a vein stands out. In someone calm and upright you can\'t see it. An American heart doctor noticed in 2018: it swells with excitement, and Michelangelo knew that more than a century before anyone described the circulation of the blood.',
    fact: 'William Harvey published it in 1628.',
  },
  {
    id: 'sling', at: [-0.4, 5.95, 0.2], from: 150, radius: 3.2,
    kicker: 'From behind', title: 'The sling',
    text: 'Follow the strap from his left hand over the shoulder and down his back. It is the only weapon he has. From the front you hardly see it.',
    fact: 'Behind his right leg is a tree stump: without it, marble ankles this thin would snap.',
  },
  {
    id: 'hand', at: [-1.05, 4.25, -0.1], from: -40, radius: 1.8,
    kicker: 'The right hand', title: 'The big hand',
    text: 'It is too large, its veins are full, and it hides something: the stone, or the handle of the sling. The whole statue is quiet except this hand.',
    fact: 'In Florence David was called "strong of hand".',
  },
  {
    id: 'foot', at: [0.42, 2.4, -0.4], from: 20, radius: 1.6,
    kicker: 'The left foot', title: 'The broken toe',
    text: 'In September 1991 a man took a hammer out of his coat and smashed the second toe of this foot before visitors held him down. It was put back from its own pieces.',
    fact: 'The left arm was broken too, in a riot of 1527, when something thrown from the town hall hit it.',
  },
];
export const SOURCES = 'Scan: Scan the World, CC BY-SA 4.0. The Bearded Slave: a cast\'s scan, Statens Museum for Kunst, public domain. The Tribune and the halls round it are rebuilt from photographs; their sizes are estimates.';

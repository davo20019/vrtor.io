// What the cards say. `panel` is l, c or r; positions are fractions of that panel (0,0 top left), read off the
// photograph; sources in assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Hieronymus Bosch, 1490 to 1500',
    title: 'The Garden of Earthly Delights',
    text: 'Three oak panels, almost four metres across when they are open. Read them from left to right: the making of Eve, a world given up to pleasure, and Hell. Walk up to it. It was made to be looked at from close by, with friends, for hours.',
    fact: 'Try the wings: closed, it is another picture.',
  },
  painting: {
    kicker: 'The painted face',
    title: 'Oil on oak',
    text: 'Bosch painted fast and thin, in one or two layers, on panels of Baltic oak. The figures are the length of your finger, and there are several hundred of them.',
    fact: 'It hung in a palace in Brussels, where the counts of Nassau showed it to their guests. It was never an altarpiece.',
  },
  outside: {
    kicker: 'The wings, closed',
    title: 'The world, third day',
    text: 'This is what you saw first: the Earth inside a glass ball, all in grey, with land, water and strange plants but no animal and no person. God is tiny, up in the corner. Then a servant opened the wings, and there was colour.',
    fact: 'The Latin says: "For he spoke, and it came to be; he commanded, and it stood firm." It is from Psalm 33.',
  },
  light: {
    kicker: 'Raking light',
    title: 'Light from the side',
    text: 'Conservators light a painting from a low angle to see its surface. There is little to see here: Bosch\'s paint is thin. What shows is the grain of the oak and the cracks.',
    fact: 'The depth of the relief is an estimate, made from the photograph.',
  },
};

export const TOUR = [
  {
    id: 'eve', panel: 'l', at: [0.53, 0.72], radius: 0.95,
    kicker: 'Left wing', title: 'Eve, just made',
    text: 'God holds her by the wrist and presents her. Adam has just woken up, and looks at her with his mouth a little open. God looks at neither of them. He looks at you.',
    fact: 'Below their feet a cat carries off a mouse. Even Eden isn\'t quite safe.',
  },
  {
    id: 'fountain', panel: 'l', at: [0.5, 0.48], radius: 0.8,
    kicker: 'Left wing', title: 'The owl in the fountain',
    text: 'A pink fountain, half plant and half machine, gives out the rivers of Paradise. In the round hole at its foot sits an owl. Bosch put owls in nearly everything he painted: they see in the dark.',
    fact: 'Elephants and giraffes were known in Brussels only from drawings. He got the giraffe from a traveller\'s book.',
  },
  {
    id: 'pool', panel: 'c', at: [0.5, 0.43], radius: 1.0,
    kicker: 'Centre', title: 'The ride round the pool',
    text: 'Men ride round and round on horses, camels, pigs and griffins. In the pool stand the women, with ravens and peacocks on their heads. Nobody gets anywhere.',
    fact: 'There are no children here, nobody old, and nobody at work.',
  },
  {
    id: 'birds', panel: 'c', at: [0.1, 0.53], radius: 0.75,
    kicker: 'Centre, at the left', title: 'Birds the size of cars',
    text: 'A goldfinch, a robin, a kingfisher, a duck: every feather is right, and they are huge. The people feed from them. Sizes don\'t mean anything in this garden.',
    fact: 'The duck drops a berry into a row of open mouths.',
  },
  {
    id: 'bubble', panel: 'c', at: [0.13, 0.69], radius: 0.7,
    kicker: 'Centre, at the left', title: 'The couple in the bubble',
    text: 'Two lovers sit inside a cracked glass ball that grows from a flower. A Flemish proverb said: "Pleasure is like glass: it soon breaks."',
    fact: 'Below them a man looks out of a hole in the fruit, straight at a rat in a glass tube.',
  },
  {
    id: 'fruit', panel: 'c', at: [0.25, 0.88], radius: 0.9,
    kicker: 'Centre, below', title: 'The strawberries',
    text: 'Strawberries, cherries and blackberries, bigger than heads, pass from hand to hand. A Spanish monk wrote in 1605 that this is what it means: a strawberry\'s taste hardly lasts until it is eaten.',
    fact: 'When it came to the Escorial in 1593, the list called it the painting of the strawberry tree.',
  },
  {
    id: 'tree', panel: 'r', at: [0.42, 0.4], radius: 0.75,
    kicker: 'Right wing', title: 'The Tree Man',
    text: 'His body is a broken egg with a tavern in it, his arms are dead trunks, and his feet are two boats frozen into the ice. He turns round to look at his own inside. Many people think the face is Bosch\'s.',
    fact: 'Nobody knows. There is no sure portrait of Bosch at all.',
  },
  {
    id: 'music', panel: 'r', at: [0.3, 0.63], radius: 0.75,
    kicker: 'Right wing', title: 'Hell\'s orchestra',
    text: 'A man is strung up on a harp and another is tied to a lute. The music is written on the backside of a third, and a choir sings from it.',
    fact: 'In 2014 a student in Oklahoma wrote those notes out and played them. It isn\'t much of a tune.',
  },
  {
    id: 'prince', panel: 'r', at: [0.8, 0.7], radius: 0.7,
    kicker: 'Right wing', title: 'The Prince of Hell',
    text: 'A bird with a cooking pot for a crown sits on a commode and swallows the damned whole. They drop through a blue bubble into a well.',
    fact: 'Next to the well, a man coughs up gold coins. Gluttons and misers share it.',
  },
];
export const SOURCES = 'Photographs of the paintings: public domain, Museo del Prado and Wikimedia Commons. The room is rebuilt from a press photograph of Room 56A; its sizes are estimates.';

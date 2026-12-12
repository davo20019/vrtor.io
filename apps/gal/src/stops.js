// The tour: Los Túneles first, then Darwin. Each stop says where you are (`place`), where your eyes go (`eye`, or a
// named spot the place works out) and what you're looking at (`look`). Facts and their sources:
// assets-src/galapagos/tuneles.md, darwin.md and animals.md.

export const WELCOME = {
  kicker: 'Galápagos, Ecuador',
  title: 'Snorkel the lava, then dive with hammerheads',
  body: 'You are floating face down at Los Túneles, off Cabo Rosa on the south coast of Isabela: channels of clear green water between arms of black lava, with arches where the roofs of lava tubes still stand. Later the tour takes you 160 km north-west, down to the ledge at Darwin\'s Pillars.',
  fact: 'Both places are as the sources describe them: the lava from satellite imagery, depths from snorkel and dive reports, every animal built to published measurements.',
};

export const STOPS = [
  {
    place: 'tuneles',
    spot: 'start',
    kicker: 'Los Túneles · 1 of 12',
    title: 'Lava that ran into the sea',
    body: 'A lava flow from one of Isabela\'s volcanoes reached the sea here. Its crust froze while molten rock kept running underneath, leaving tubes. Waves broke many open, and what is left is a maze of lava islets, channels one to four metres deep and bridges of rock.',
    fact: 'The water here is green rather than blue, and how far you see changes from day to day: a few metres on some, glass-clear on others. It is calm inside the lava; the swell breaks on the reef outside, where boats wait for a gap between waves to come in.',
  },
  {
    place: 'tuneles',
    spot: 'arch',
    kicker: 'Los Túneles · 2 of 12',
    title: 'The arches',
    body: 'Where a tube\'s roof survives over a channel it stands as an arch: a slab about a metre thick, half a metre to a metre and a half clear of the water at mid-tide, spanning three to eight metres. Swimmers go under the higher ones.',
    fact: 'The tide here rises and falls about 1.2 to 1.6 m, which changes how much room there is under an arch a great deal.',
  },
  {
    place: 'tuneles',
    spot: 'cave',
    kicker: 'Los Túneles · 3 of 12',
    title: 'Whitetip reef sharks, resting',
    body: 'Under the ledges and in the caves, whitetip reef sharks lie on the sand by day, often several side by side. Unlike most sharks they do not have to keep swimming to breathe, so they rest here and hunt at night.',
    fact: 'Adults are 1.2 to 1.6 m long. The white tips are on the first dorsal fin and the top of the tail. They usually ignore snorkellers who keep their distance.',
  },
  {
    place: 'tuneles',
    spot: 'turtle',
    kicker: 'Los Túneles · 4 of 12',
    title: 'Green turtles, grazing',
    body: 'East Pacific green turtles, called black turtles for their dark shells, crop the green algae that grows on the lava. Every so often one rises to the surface to breathe and sinks back to the same rock.',
    fact: 'Adults here have shells about 80 cm long and weigh 60 to 130 kg. Their stroke is slow: one beat of the front flippers about every four seconds, then a long glide.',
  },
  {
    place: 'tuneles',
    spot: 'sealion',
    kicker: 'Los Túneles · 5 of 12',
    title: 'A sea lion comes to look',
    body: 'Galápagos sea lions are curious about swimmers. They come close, circle, blow bubbles, spin and dart off, then come back. Park rules say to stay at least 2 m from wildlife; the sea lions do not know the rule.',
    fact: 'An adult female is about 1.5 m long and 55 to 95 kg. They swim with their front flippers, clapping them down and back about once a second, and turn faster than almost any other animal their size.',
  },
  {
    place: 'tuneles',
    spot: 'rays',
    kicker: 'Los Túneles · 6 of 12',
    title: 'Eagle rays and golden rays',
    body: 'Spotted eagle rays fly through the channels in pairs, dark with white spots, a duck-bill snout and a whip tail more than twice as long as they are wide. Over the sand, golden cownose rays pass in schools, wingtip to wingtip.',
    fact: 'Eagle rays here are about 1.3 to 1.5 m across; golden cownose rays about 0.8 m, beating their wings about once a second.',
  },
  {
    place: 'tuneles',
    spot: 'penguins',
    kicker: 'Los Túneles · 7 of 12',
    title: 'Penguins on the equator',
    body: 'Galápagos penguins live farther north than any other penguin. A few rest on the rocks near the entrance to Los Túneles and dart through the water after small fish, flying with their flippers.',
    fact: 'They are about 50 cm long and weigh around 2 kg, and they rarely dive deeper than 6 m.',
  },
  {
    place: 'tuneles',
    spot: 'above',
    kicker: 'Los Túneles · 8 of 12',
    title: 'Lift your head',
    body: 'Above the water: the lava is brown and grey, crusted pale with salt and lichen, and candelabra cacti stand on it. Blue-footed boobies nest by the path that walks among the arches.',
    fact: 'Boats come from Puerto Villamil, about 30 km along the coast, a ride of 45 minutes to an hour.',
  },
  {
    place: 'darwin',
    spot: 'surface',
    kicker: 'Darwin · 9 of 12',
    title: 'Darwin\'s Pillars',
    body: 'Darwin Island is the far north-west corner of the Galápagos, 160 km from Isabela. Its famous arch stood a kilometre south-east of the island until 17 May 2021, when its top fell into the sea. Two pillars and a smaller stack are what is left.',
    fact: 'The old arch was about 70 m long and 23 m thick. Liveaboard boats are the only way here; divers drop in just south of the pillars.',
  },
  {
    place: 'darwin',
    spot: 'ledge',
    kicker: 'Darwin · 10 of 12',
    title: 'The Theatre, 18 m down',
    body: 'Divers follow a slope of rounded boulders down to a ledge at about 18 m, hold on to bare rock with one hand, and watch the blue. The current here often runs at three knots or more; the boulders give some shelter.',
    fact: 'Sharks make up about three quarters of the weight of fish here, the most measured anywhere: 12.4 tonnes a hectare.',
  },
  {
    place: 'darwin',
    spot: 'hammerheads',
    kicker: 'Darwin · 11 of 12',
    title: 'Scalloped hammerheads',
    body: 'Schools of scalloped hammerheads, mostly females about 2 m long, hang off the ledge by day in layers, and spread out to hunt at night. Some come close to the rock to be cleaned by barberfish and king angelfish. They shy away from divers\' bubbles.',
    fact: 'Hammerheads turned up on 92 % of survey transects on this side of Darwin, and make up about half the weight of its sharks. Adults often swim rolled onto one side, using the tall dorsal fin as a wing.',
  },
  {
    place: 'darwin',
    spot: 'whaleshark',
    kicker: 'Darwin · 12 of 12',
    title: 'A whale shark passes',
    body: 'From July to December, whale sharks pass the pillars. Almost all are adult females, about 11 m long, most of them with swollen bellies, and they come by within a few metres of divers holding the ledge.',
    fact: '82 whale sharks were identified here between 2011 and 2013. 81 were female; the adults averaged 11.35 m, and almost all looked pregnant.',
  },
];

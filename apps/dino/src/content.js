// What the cards say, and where you stand for each. Places are in metres: the animal is at 0 and faces +z.

export const SOURCES = {
  tri: 'Bones: Smithsonian National Museum of Natural History, 3D scan, CC0. Skin, colour and movement: our estimate.',
  mam: 'Bones: Smithsonian National Museum of Natural History, 3D scan of USNM V23792, CC0. Bone colour, coat and movement: our estimate.',
};

export const PLACES = {
  tri: {
    kicker: 'Hell Creek, about 66 million years ago',
    title: 'Triceratops',
    bones: 'These are real bones, scanned at the Smithsonian and stood up here at their true size. Put the skin on to meet the animal.',
    bonesFact: 'About 7 m from beak to tail, with a skull longer than a person is tall.',
    alive: 'The same animal with its muscles, skin and horn. It knows you are there.',
    aliveFact: 'The shape follows the bones. The colour is a guess: no Triceratops skin has kept its own.',
    spot: { eye: [-5.6, 1.65, 6.5], at: [0.1, 1.3, 0.9] },
    walk: { eye: [-4.4, 1.65, 6.4], at: [0, 1.4, -2.5] },
    half: 0.52,
  },
  mam: {
    kicker: 'The mammoth steppe, the last Ice Age',
    title: 'Woolly mammoth',
    bones: 'The skeleton of a mammoth found in Alaska in 1952, scanned at the Smithsonian and set here at its true size, caught in the middle of a step.',
    bonesFact: '3.4 m to the top of the skull.',
    alive: 'Under the coat is a body much like an Asian elephant’s, with smaller ears and a shorter tail to lose less heat.',
    aliveFact: 'Frozen mammoths still have their skin and hair, so we know this animal better than any dinosaur.',
    spot: { eye: [-5.6, 1.65, 6.2], at: [0.1, 1.75, -0.1] },
    walk: { eye: [-4.6, 1.65, 6.6], at: [0, 1.8, -2.5] },
    half: 0.5,
  },
};

/** What a part is, read out when you point at it in a headset. */
export const PARTS = {
  tri: {
    horn: 'The bone core. In life it wore a sheath of horn, as a cow’s does, so it was longer and sharper.', nose: 'A third, shorter horn over the nose.',
    frill: 'Solid bone, up to the edge. Many frills carry healed wounds that fit another Triceratops’ horns.', beak: 'It carried a sharp horny beak for cropping tough plants.',
    face: 'Squeeze the grip or pull the trigger to take hold of it.', jaw: 'Behind the beak were hundreds of teeth, packed in stacks and replaced as they wore down.',
    tail: 'Short for a dinosaur this size.', hum: 'The front legs stood nearly upright under the body, the elbows a little out.', rib: 'Wide ribs, for a very big gut: plants take room to digest.',
  },
  mam: {
    tuskL: 'An upper front tooth that never stopped growing. Squeeze the grip or pull the trigger to lift it.', tuskR: 'An upper front tooth that never stopped growing. Squeeze the grip or pull the trigger to lift it.',
    face: 'The big hole in the middle of the face is where the trunk joined. People may have seen it as one great eye.', hand: 'It walked on its toes, over a thick pad of fat.', foot: 'It walked on its toes, over a thick pad of fat.', tail: 'Shorter than an elephant’s.',
    back: 'Tall spines over the shoulders, and a back that falls away behind.', rib: 'Room for a gut that worked through a few hundred kilos of grass in a day.',
  },
};

export const ABOUT = {
  kicker: 'About this place',
  title: 'What is real here',
  body: 'The bones are real: the Smithsonian’s own scans. Its Triceratops is made of several animals, with some casts, and in the museum it now lies under a Tyrannosaurus; we stood it up. The bodies, colours and movement are ours, built round the bones. So are the plants and the land, from what fossils say grew there.',
  fact: 'No animal calls here: nobody knows how they sounded. There is no T. rex either: we found no good scan that is free to use.',
  source: 'Scans: Smithsonian, CC0. Skies, ground and fern: Poly Haven, CC0. All sizes are from the scans.',
};

export const STOPS = [
  {
    place: 'tri', skin: 0, ...PLACES.tri.spot, kicker: 'Hell Creek', title: 'Triceratops, in its bones',
    text: 'This skeleton came out of the Lance rocks of Wyoming more than a century ago. In 1905 the Smithsonian made it the first Triceratops ever put on show.',
    fact: 'It is several animals put together, with some pieces cast or printed.', source: 'Smithsonian National Museum of Natural History',
  },
  {
    place: 'tri', skin: 0, eye: [-1.9, 1.65, 5.5], at: [0.05, 1.65, 3.2], kicker: 'The skull', title: 'One of the biggest heads on land',
    text: 'Two horns over the eyes, one on the nose, a beak like a parrot’s, and a frill of solid bone.',
    vr: 'Two horns over the eyes, one on the nose, a beak like a parrot’s, and a frill of solid bone. Take hold of it: squeeze the grip or pull the trigger.',
    fact: 'Healed wounds in other frills fit the horns of other Triceratops. They fought each other.', source: 'Farke and others, 2009',
  },
  {
    place: 'tri', skin: 1, eye: [-4.9, 1.65, 6.9], at: [0, 1.35, 1.2], kicker: 'Hell Creek', title: 'Now with its skin on',
    text: 'Horn over the bone cores, muscle over the shoulders, and a wide belly for tough plants. It may have weighed as much as an elephant.',
    fact: 'This was one of the last dinosaurs, alive shortly before the asteroid fell.', source: 'Body and colour: our estimate',
  },
  {
    place: 'tri', skin: 1, eye: [-2.6, 1.75, 1.5], at: [-0.5, 1.75, 0.55], kicker: 'The hide', title: 'Scales as wide as your hand',
    text: 'A fossil from Wyoming nicknamed Lane kept patches of its skin: large many-sided scales, and here and there a much bigger one with a knob on top.',
    fact: 'We copied the pattern by eye. The colours are ours.', source: 'Houston Museum of Natural Science describes the fossil',
  },
  {
    place: 'mam', skin: 0, ...PLACES.mam.spot, kicker: 'The mammoth steppe', title: 'Sixty-six million years later',
    text: 'A woolly mammoth, from Alaska. The top of its skull is 3.4 m up. The scan has no colour of its own, so the brown of these bones is ours.',
    fact: 'The museum mounted it in mid-step, and so it stands here.', source: 'Smithsonian, USNM V23792',
  },
  {
    place: 'mam', skin: 0, eye: [-1.7, 1.65, 4.4], at: [0.0, 2.25, 1.6], kicker: 'The tusks', title: 'Two teeth',
    text: 'Tusks are front teeth that keep growing. They may have swept snow off the grass, and been used to fight.',
    vr: 'Tusks are front teeth that keep growing. Take hold of one: squeeze the grip or pull the trigger.',
    fact: 'A slice through a tusk shows its rings, down to single days.', source: 'Fisher and others',
  },
  {
    place: 'mam', skin: 1, eye: [-4.9, 1.65, 6.4], at: [0, 1.75, 0.3], kicker: 'The mammoth steppe', title: 'Dressed for the cold',
    text: 'A thick woolly undercoat, and over it coarse hairs that could reach about a metre. Fat lay under the skin.',
    fact: 'It ate grass, all winter, at far below freezing.', source: 'Coat drawn from frozen mammoths; its colour here is our estimate',
  },
  {
    place: 'mam', skin: 1, eye: [-2.9, 1.65, 3.6], at: [-0.05, 2.35, 0.9], kicker: 'Face to face', title: 'People looked at this animal',
    text: 'They painted it in caves, hunted it and built huts from its bones. No person ever saw a Triceratops.',
    fact: 'The last mammoths lived on Wrangel Island until about 4,000 years ago, when the pyramids already stood.', source: 'Vartanyan and others, 1993',
  },
];

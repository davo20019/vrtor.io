// The words. Numbers and where they come from: assets-src/deep/spec.md.
export const STOPS = [
  {
    place: 'descent', depth: 5, kicker: 'Under the surface', title: 'Five metres down',
    stand: [0, 0, -0.35], at: [0, 2.6, 4],
    text: 'Look straight up. The whole sky is squeezed into one bright round window. That is how any diver sees it. You are standing on an open deck, and it is about to sink.',
    fact: 'Every ten metres of water presses as hard as all the air above the sea.',
    source: 'The deck is ours, so there is something still to stand on.',
  },
  {
    place: 'descent', depth: 200, kicker: '200 m · Twilight', title: 'Red is gone, then green',
    stand: [0, 0, -0.35], at: [0, 1.7, 4],
    text: 'Water swallows red light first, within about ten metres. Blue lasts longest. Down here there is too little light for any plant to grow. Little lanternfish wait for night, then swim up to feed.',
    fact: 'Less than one part in a hundred of the daylight is left.',
  },
  {
    place: 'whale', depth: 845, kicker: '845 m · Off San Diego', title: 'The whale that fell',
    stand: [0.2, 0, 0.3], at: [-2.9, 0.35, -1.7],
    text: 'A fin whale, hit by a ship in 2011. Scientists sank it here on purpose, to see who would come. It has been feeding this patch of sea floor ever since. What you see is a scan of the real bones, made by a robot.',
    fact: 'The skeleton is about 22 metres long.',
    source: 'Scan: “Rosebud Whale Fall”, MBARI, CC BY 4.0.',
  },
  {
    place: 'whale', depth: 845, kicker: '845 m · Off San Diego', title: 'The worms that eat bone',
    stand: [-1.9, 0, -2.7], at: [-3.1, 0.35, -4.6],
    text: 'Look for dull red patches on the bones. They are worms called Osedax. A worm like that has no mouth and no stomach. It puts roots into the bone, and the germs inside it do the eating.',
    fact: 'Only the females eat bone. The males are tiny and live inside them, by the dozen.',
    source: 'The pink lumps are real too. The swimming fish are ours.',
  },
  {
    place: 'descent', depth: 1500, dark: true, kicker: '1,500 m · Midnight', title: 'Your lamps are off',
    stand: [0, 0, -0.35], at: [0, 1.5, 4],
    text: 'No sunlight reaches this deep. But it is not quite dark. Most animals here make their own light, nearly always blue. Move your hand, or the mouse, and stir them up.',
    fact: 'The red jelly lights up when something bites it, perhaps to call in a bigger hunter.',
    source: 'The animals here are ours, drawn bigger and closer together than you would find them.',
  },
  {
    place: 'vent', depth: 2500, kicker: '2,500 m · Hot chimney', title: 'Black smoker',
    stand: [0.15, 0, 0.1], at: [-0.75, 1.7, 3.5],
    text: 'Sea water sinks into cracks in the sea floor, meets hot rock and comes back up at about 350 °C. It carries dissolved metal. Where it hits the cold sea the metal turns to black dust, and the dust builds the chimney.',
    fact: 'It would boil at the surface. Down here the weight of the water stops it.',
    source: 'No free scan of one was to be had, so this one is built by us, after those of the East Pacific Rise.',
  },
  {
    place: 'vent', depth: 2500, kicker: '2,500 m · Hot chimney', title: 'Giant tubeworms',
    stand: [-0.2, 0, 0.6], at: [-0.8, 0.75, 2.4],
    text: 'They live with no sunlight at all. The red plume takes in gas from the vent, and germs inside the worm turn it into food. Reach out to one, or bring your lamp close and wave it: it pulls its plume in.',
    fact: 'They grow as tall as a person, and can put on 85 cm in a year.',
  },
  {
    place: 'garden', depth: 3200, kicker: '3,200 m · Octopus Garden', title: 'A nursery in the dark',
    stand: [0, 0, 0.1], at: [-0.5, -0.1, 3.0],
    text: 'Each pale ball is a pearl octopus, mouth up, sitting on her eggs. Warm water seeps out of the cracks here, so they all come to this one hill off California. More than 5,700 were counted, and there may be 20,000.',
    fact: 'The sea here is 1.6 °C. In the nests it is about 5 °C, and once nearly 11.',
    source: 'Scan: “Octopus Garden 2”, MBARI, CC BY 4.0.',
  },
  {
    place: 'garden', depth: 3200, kicker: '3,200 m · Octopus Garden', title: 'A mother’s last job',
    stand: [-0.45, 0, 2.35], at: [-0.75, -0.15, 3.25],
    text: 'The mother does not eat. She guards about 60 eggs until they hatch, and then she dies. In water this cold that should take five years or more. The warm spring makes it less than two.',
    fact: 'Reach out slowly, and she draws herself in.',
    source: 'Barry and others, Science Advances, 2023.',
  },
  {
    place: 'garden', depth: 3200, kicker: 'How much further?', title: 'Not even a third of the way',
    stand: null, at: null,
    text: 'You are as deep as the real octopuses. The deepest place in the sea, in the Mariana Trench on the far side of this ocean, is 10,935 metres down. Follow the line on the gauge. It goes a long way on.',
    fact: 'Down there the water presses more than a thousand times as hard as the air does up here.',
  },
];
export const ABOUT = {
  intro: {
    kicker: 'The deep sea', title: 'Three places on the sea floor',
    text: 'Ride an open deck down into the dark, and step off at the bottom of the Pacific: a dead whale, a hot chimney, and a garden of octopuses. You see only what your lamps light.',
    fact: 'Drag to look round. The lamp in your hand goes where you point.',
  },
  about: {
    kicker: 'About this dive', title: 'What is real here',
    text: 'The whale and the octopus nursery are scans of the real places, made by MBARI’s robot submarines. The scans carry no scale, so their sizes are our best estimate, from the real animals. The black smoker, the floor beyond each scan, the moving animals, the drifting snow and the deck are ours.',
    fact: 'We brought the three places closer together. In truth they are hundreds, even thousands, of kilometres apart.',
    source: 'Scans and robot: MBARI, CC BY 4.0, from the Objaverse collection. Octopus facts: Barry and others, Science Advances, 2023. Depth of the trench: Greenaway and others, 2021.',
  },
};
/** The places' own settings. */
export const PLACES = {
  whale: { coarse: 0.35, springs: [] },
  vent: { coarse: 1, springs: [], robot: 0.75 },
  garden: { coarse: 1, springs: [] },
};

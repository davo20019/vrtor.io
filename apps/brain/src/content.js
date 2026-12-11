// The words, and where each stop of the tour is. Places: 'brain' (metres, from its middle), 'sample' and 'forest'
// (micrometres in the sample's frame: x across, y up to the brain's surface, z through it), 'synapse' (micrometres from it).
export const TOUR = [
  { place: 'brain', kicker: 'Life size', title: 'A human brain',
    body: 'This is a real one, at its real size: a donor\'s, scanned whole. It has about 86 billion nerve cells. You are going to go in among a few of them.',
    fact: 'Drag to turn it.', xrFact: 'Take it with the grip, or the trigger, and turn it.' },
  { place: 'brain', near: true, kicker: 'The way in', title: 'That gold speck',
    body: 'Surgeons took a piece this big from a person with epilepsy, to reach the damage under it. A team at Harvard and Google sliced it 5,019 times, photographed every slice with an electron microscope, and traced the cells through all of them.',
    fact: 'It is about one cubic millimetre.' },
  { place: 'sample', kicker: 'A thousand times bigger', title: 'One cubic millimetre',
    body: 'Here is that speck. Each dot is a cell, where it really is: 49,000 of them. The brain\'s surface is at the top. The cells drawn whole are the ones whose tracing people checked by hand.',
    fact: 'Gold: cells that excite. Green: cells that calm. The thread running down the bottom is a blood vessel.' },
  { place: 'sample', picture: true, kicker: 'A thousand times bigger', title: 'What the microscope saw',
    body: 'One of the 5,019 pictures, in its place. The whole set is 1.4 million gigabytes. Every cell here was found by a computer following its outline from one picture to the next.',
    fact: 'Layer 1, at the top, is nearly all wiring. White matter, at the bottom, is cables to the rest of the brain.' },
  { place: 'forest', eye: [20, -30, -178], look: [-30, 10, 0], kicker: '30,000 times bigger', title: 'As tall as a hair is wide',
    body: 'You are now 0.06 mm tall, at the edge of layer 4. The trunks rise towards the surface of the brain. Fly in. Point at any cell to find out what it is, then pull it out to hold it.',
    fact: 'These are 160 cells of 57,000. Really they are packed solid.' },
  { place: 'forest', eye: [-8, -22, -132], look: [-44, 2, -57], focus: 12, clear: true, kicker: 'Layer 4', title: 'One nerve cell',
    body: 'A pyramidal neuron. The round part is its body, with its genes inside. The branches are dendrites, where it listens: each of the little knobs on them, the spines, is where another cell talks to it.',
    fact: '6,184 of those connections were found on this one cell, in this one speck.' },
  { place: 'forest', eye: [12, -8, -150], look: [-40, 2, -57], signal: true, clear: true, kicker: 'A signal', title: 'What a thought is made of',
    body: 'Signals come in along the dendrites. If enough arrive at once the cell fires, and a pulse runs out along its axon to thousands of others.',
    fact: 'The paths are real. The light, and how strong it is, are ours; it is slowed several thousand times.' },
  { place: 'forest', eye: [-74, -14, -178], look: [-66, -12, 0], slice: true, kicker: 'The evidence', title: 'Slide the picture',
    body: 'This wall is the microscope\'s own picture. Slide it through the forest: each cell goes into it exactly where the picture shows it cut. Our cells are tinted. Everything grey is there too, left out so that you can see.',
    fact: 'One in forty of the real slices.' },
  { place: 'synapse', kicker: 'Half a million times bigger', title: 'Where two cells meet',
    body: 'A synapse. The blue cell\'s spine reaches out to the gold cell\'s axon. They never touch: the gap is 20 millionths of a millimetre wide. The gold one lets go a chemical, and the blue one feels it.',
    fact: 'Slide the microscope\'s picture to the middle: the dots in the gold cell are its stores of that chemical.' },
  { place: 'synapse', rest: true, kicker: 'Half a million times bigger', title: 'Nothing here is empty',
    body: 'Now with everything else that shares this space: 395 pieces of other cells. You have been looking at two. This block is five thousandths of a millimetre deep, and there are 150 million synapses in the speck.',
    fact: 'And the speck is about a millionth of the brain.' },
];

export const ABOUT = {
  kicker: 'About', title: 'How this was made',
  body: 'The cells, the vessels and the microscope pictures are the H01 data set: Harvard\'s Lichtman lab and Google, Shapson-Coe et al., Science 2024, CC BY 4.0. The brain is another person\'s: Edlow et al. 2019, CC0. We stretched the sample back 39% one way, as its authors do, to undo the squeeze of cutting it.',
  fact: 'Ours: the colours, the light and the signals. Cells\' edges are smoothed, and only 160 are shown. Those not checked by hand may have branches missing, or someone else\'s.',
  source: 'H01: h01-release.storage.googleapis.com. Brain: OpenNeuro ds002179.',
};

export const ABOUT_KIND = {
  pyramidal: 'The brain\'s commonest neuron, named for its shape. Its tall dendrite climbs to the surface; its axon goes out, often far, to excite other cells.',
  spiny: 'A neuron that excites others, like the pyramidal cells, with its branches arranged some other way.',
  interneuron: 'A neuron that mostly calms its neighbours. Without these, the rest would fire each other into a seizure.',
  astrocyte: 'Not a neuron. Its thousands of fine sheets wrap synapses and blood vessels, feeding the neurons and clearing up after them.',
  microglia: 'Not a neuron. Either the brain\'s own immune cell, or one that can grow into an oligodendrocyte: the data doesn\'t say which.',
  oligo: 'Not a neuron. It wraps axons in insulation, so that signals run many times faster. The wrapping isn\'t shown.',
};
export const LAYERS = ['', 'layer 1', 'layer 2', 'layer 3', 'layer 4', 'layer 5', 'layer 6', 'the white matter'];

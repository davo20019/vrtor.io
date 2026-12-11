// Guided tours (a few parts, one stop at a time, each lit and explained) and the quiz's questions. A stop names
// a part by its cell and its text key (content.js). `out` takes it out (and opens it, if it opens), `open` opens
// it where it is, `zoom` brings out a close-up, `near` looks at it from that close (metres), and `picture` lays
// the microscope's picture over the cell.

export const TOURS = [
  {
    id: 'animal',
    title: 'The animal cell',
    blurb: 'Its main parts and what each one does.',
    stops: [
      { cell: 'animal', key: 'animal-cell', title: 'A real cell, 150,000 times bigger', text: 'This is a real human white blood cell, scanned with an electron microscope and blown up 150,000 times. It’s sliced across so you can see in. Everything in it has a job, like the parts of a city.' },
      { cell: 'animal', key: 'animal-cell', picture: true, title: 'What the microscope saw', text: 'This is the real picture of that slice. An electron microscope sees in black and white, so scientists traced each part through thousands of pictures like this one to build the model. We added the colours.' },
      { cell: 'animal', key: 'membrane', title: 'The cell membrane', text: 'The thin skin around the cell. It holds everything in and controls what comes in and goes out: oxygen and water slip through, other things need protein doors.' },
      { cell: 'animal', key: 'cytoplasm', title: 'Cytoplasm', text: 'The jelly that fills the cell, mostly water. All the organelles float in it, and many of the cell’s chemical reactions happen in it.' },
      { cell: 'animal', key: 'nucleus', title: 'The nucleus', text: 'The control centre, the biggest thing in the cell. In this kind of cell it’s folded in on one side, like a kidney bean. It holds the DNA, the instructions for everything the cell makes and does.' },
      { cell: 'animal', key: 'chromatin', zoom: 'zoom-dna', title: 'DNA', text: 'The purple clumps and threads in the nucleus are DNA, wound up tight or loose. Up close it’s a double helix, a twisted ladder whose rungs (the bases A, T, G and C) spell out the instructions.' },
      { cell: 'animal', key: 'nucleolus', title: 'The nucleolus', text: 'The dark lump inside the nucleus. It makes the parts of ribosomes, the cell’s protein makers.' },
      { cell: 'animal', key: 'ribosomes', zoom: 'zoom-ribosome', title: 'Ribosomes', text: 'The tiny dots everywhere are ribosomes. Each reads a copy of a gene and builds a protein from it, one amino acid at a time.' },
      { cell: 'animal', key: 'rough-er', near: 1.8, title: 'Rough endoplasmic reticulum', text: 'The blue maze that fills so much of the cell. It’s covered in ribosomes (that’s why it’s “rough”). Proteins made here are folded inside it and sent on.' },
      { cell: 'animal', key: 'smooth-er', near: 1.6, title: 'Smooth endoplasmic reticulum', text: 'The green tubes, where there are no ribosomes. It makes fats for the cell’s membranes and breaks down poisons.' },
      { cell: 'animal', key: 'golgi', near: 2.6, title: 'The Golgi apparatus', text: 'The pink stacks of sacs: the cell’s post office. It finishes, sorts and packs proteins into vesicles to send where they’re needed.' },
      { cell: 'animal', key: 'vesicles', near: 1.3, title: 'Vesicles', text: 'Little bubbles that carry things round the cell. The small pink ones carry proteins between the Golgi, the ER and the membrane. The larger gold ones mostly bring things in: this cell eats germs.' },
      { cell: 'animal', key: 'mitochondrion', out: true, title: 'Mitochondria', text: 'The power plants. They use oxygen to break down sugar, and store the energy as ATP, the cell’s fuel. This one is opened up: the folds inside (cristae) are where most ATP is made.' },
      { cell: 'animal', key: 'lysosome', out: true, title: 'Lysosomes', text: 'The cell’s recycling centres, yellow-green here: sacs of digestive enzymes that break down old parts and germs so the pieces can be reused.' },
      { cell: 'animal', key: 'centrosome', title: 'The centrosome', text: 'Two tiny barrels, the centrioles, in the middle of the Golgi’s ring. When the cell divides, the centrosome helps pull the chromosomes apart. Plant cells don’t have centrioles.' },
      { cell: 'animal', key: 'cytoskeleton', title: 'The cytoskeleton', text: 'Fibres all through the cell: they hold its shape, and are the roads vesicles are carried along. The blue microtubules spread out from the centrosome.' },
    ],
  },
  {
    id: 'plant',
    title: 'The plant cell',
    blurb: 'What it shares with the animal cell, and what only plants have.',
    stops: [
      { cell: 'plant', key: 'plant-cell', title: 'A plant cell', text: 'A cell from a leaf, at the same scale as the animal cell: it’s longer, much thicker, and box-shaped. This one is drawn, not scanned. Most of what’s inside the animal cell is here too. Let’s look at what’s different.' },
      { cell: 'plant', key: 'cell-wall', title: 'The cell wall', text: 'Only plants (and fungi and bacteria) have one. Made of cellulose, it’s stiff and strong, gives the cell its box shape, and holds the plant up.' },
      { cell: 'plant', key: 'plasmodesmata', title: 'Plasmodesmata', text: 'Tiny tunnels through the wall that join this cell to its neighbours, so water, food and messages pass between them.' },
      { cell: 'plant', key: 'membrane', title: 'The cell membrane', text: 'Plant cells have a membrane too, just inside the wall. The membrane decides what goes in and out; the wall lets almost anything through.' },
      { cell: 'plant', key: 'vacuole', title: 'The central vacuole', text: 'The huge sac of water taking up most of the cell. It stores water and food, and pushes out on the wall to keep the plant firm. When it shrinks, the plant wilts.' },
      { cell: 'plant', key: 'cytoplasm', title: 'Squeezed to the edges', text: 'With the vacuole in the middle, the cytoplasm and everything in it is pressed into a thin layer against the wall.' },
      { cell: 'plant', key: 'chloroplast', out: true, title: 'Chloroplasts', text: 'Only plant cells have these. They’re green with chlorophyll, and they make sugar from light, water and carbon dioxide, giving off oxygen. This one is opened: see its stacks of green discs.' },
      { cell: 'plant', key: 'nucleus', out: true, title: 'The nucleus', text: 'Just like the animal cell’s, with DNA inside. Here it’s pushed to the side by the vacuole.' },
      { cell: 'plant', key: 'mitochondrion', out: true, title: 'Mitochondria: plants have them too', text: 'A common mistake is to think plants don’t need mitochondria because they have chloroplasts. They do: chloroplasts make the sugar, and mitochondria turn it into energy the cell can use.' },
      { cell: 'plant', key: 'golgi', out: true, title: 'Many small Golgi stacks', text: 'Instead of one big Golgi, plant cells have many small stacks. They pack proteins and make sugars for the cell wall.' },
      { cell: 'plant', key: 'microtubules', title: 'The cytoskeleton', text: 'Microtubules lie in hoops just under the membrane. They steer how the wall is built, so the cell grows longer, not fatter.' },
    ],
  },
  {
    id: 'protein',
    title: 'How a cell makes a protein',
    blurb: 'From a gene in the nucleus to a protein sent out of the cell.',
    stops: [
      { cell: 'animal', key: 'chromatin', zoom: 'zoom-dna', title: '1. A gene in the DNA', text: 'Proteins are made from instructions in genes, stretches of DNA in the nucleus. The DNA never leaves the nucleus: the gene is copied into a messenger, mRNA.' },
      { cell: 'animal', key: 'pores', near: 0.9, title: '2. Out through a pore', text: 'The mRNA copy leaves the nucleus through a nuclear pore, one of the thousands of gates in the envelope.' },
      { cell: 'animal', key: 'er-ribosomes', zoom: 'zoom-ribosome', title: '3. A ribosome reads it', text: 'A ribosome on the rough ER reads the mRNA three letters at a time, adding one amino acid for each three, and the chain grows into a protein. This is translation.' },
      { cell: 'animal', key: 'rough-er', near: 1.8, title: '4. Folded in the ER', text: 'The new protein is threaded into the rough ER, where it folds into its working shape. Then it’s wrapped in a vesicle.' },
      { cell: 'animal', key: 'vesicles', near: 1.3, title: '5. A vesicle carries it', text: 'Small vesicles carry the protein from the ER to the Golgi apparatus.' },
      { cell: 'animal', key: 'golgi', near: 2.6, title: '6. Finished and sorted', text: 'The Golgi adds finishing touches, like sugar tags, sorts the proteins and packs them into new vesicles, each addressed to where it’s going.' },
      { cell: 'animal', key: 'membrane', title: '7. Sent out', text: 'A vesicle joins the cell membrane and opens to the outside, letting its proteins out. This is how your cells send out hormones like insulin, and digestive enzymes.' },
    ],
  },
  {
    id: 'energy',
    title: 'Energy: from light to life',
    blurb: 'How chloroplasts make food and mitochondria burn it.',
    stops: [
      { cell: 'plant', key: 'chloroplast', out: true, title: 'Photosynthesis', text: 'In chloroplasts: carbon dioxide + water + light energy → glucose (sugar) + oxygen. The sugar is food for the plant, and for everything that eats plants.' },
      { cell: 'plant', key: 'thylakoids', open: true, title: 'Catching light', text: 'The green stacks (grana) are made of thylakoid discs full of chlorophyll. They capture light energy, split water and give off oxygen.' },
      { cell: 'plant', key: 'stroma', open: true, title: 'Making sugar', text: 'In the liquid round the stacks, the stroma, the captured energy is used to build sugar from carbon dioxide.' },
      { cell: 'plant', key: 'starch', open: true, title: 'Storing it', text: 'Sugar the plant doesn’t need yet is stored as grains of starch. Potatoes and rice are full of starch made this way.' },
      { cell: 'animal', key: 'mitochondrion', out: true, title: 'Respiration', text: 'In mitochondria, in animals and plants alike: glucose + oxygen → carbon dioxide + water + energy (ATP). It’s photosynthesis run backwards.' },
      { cell: 'animal', key: 'mito-inner', open: true, title: 'Where ATP is made', text: 'The folded inner membrane (the cristae) is packed with tiny machines, ATP synthase, that make ATP. The more folds, the more ATP.' },
      { cell: 'animal', key: 'animal-cell', title: 'A cycle', text: 'Plants give off the oxygen that animals breathe, and animals breathe out the carbon dioxide that plants use. Chloroplasts and mitochondria keep the cycle going.' },
    ],
  },
];

/** Parts the quiz asks about: find it, name it, or say which cells have it. */
export const QUIZ = [
  { key: 'nucleus', where: 'both' },
  { key: 'nucleolus', where: 'both' },
  { key: 'membrane', where: 'both' },
  { key: 'cytoplasm', where: 'both' },
  { key: 'mitochondrion', name: 'mitochondrion', where: 'both' },
  { key: 'ribosomes', name: 'ribosomes', where: 'both' },
  { key: 'rough-er', where: 'both' },
  { key: 'smooth-er', where: 'both' },
  { key: 'golgi', where: 'both' },
  { key: 'lysosome', name: 'lysosome', where: 'animal' },
  { key: 'peroxisome', name: 'peroxisome', where: 'both' },
  { key: 'centrosome', where: 'animal' },
  { key: 'vesicles', where: 'both' },
  { key: 'cell-wall', where: 'plant' },
  { key: 'chloroplast', name: 'chloroplast', where: 'plant' },
  { key: 'vacuole', where: 'plant' },
  { key: 'plasmodesmata', where: 'plant' },
  { key: 'microtubules', where: 'both' },
];

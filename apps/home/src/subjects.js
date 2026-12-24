// Short links: vrtor.io/<code> opens that subject's WebXR app.
// Codes are three or four letters (quick to type with a controller); the full word works too.
// A subject is one of:
//   - `service`: its own Worker in this repo (apps/<code>), served right here at
//     vrtor.io/<code>/ through that service binding (see wrangler.jsonc)
//   - `url`: an app hosted elsewhere, reached by redirect
//   - neither: coming soon, redirects to the catalog on the homepage

const COMMUNICATION = { name: 'Communication', url: 'https://accent.learnenglishsounds.com/vr' };
const MACHU = { name: 'Machu Picchu', code: 'mpc', service: 'MPC' };
const TAJ = { name: 'Taj Mahal', code: 'taj', service: 'TAJ' };
const SPACE = { name: 'Space', code: 'spc', service: 'SPC' };
const APOLLO = { name: 'Apollo 11', code: 'apo', service: 'APO' };
const FLYER = { name: 'Wright Flyer', code: 'fly', service: 'FLY' };
const ORCA = { name: 'Orca', code: 'orca', service: 'ORCA' };
// Unlisted experiment: Google's photorealistic Earth in VR (apps/geo).
const EARTH = { name: 'Earth', code: 'geo', service: 'GEO' };
// A skydive over Interlaken from swisstopo data (apps/jump).
const JUMP = { name: 'Parachute', code: 'jump', service: 'JUMP' };
// Fly like a bird down the Lauterbrunnen valley, from swisstopo data (apps/soar).
const SOAR = { name: 'Fly like a bird', code: 'soar', service: 'SOAR' };
// Pompeii on 23 October 79: the Forum, Via di Mercurio and the House of the Vettii (apps/pomp).
const POMP = { name: 'Pompeii', code: 'pomp', service: 'POMP' };
// Tenochtitlan on 8 November 1519: the causeway, the meeting at Huitzillan, the Templo Mayor (apps/teno).
const TENO = { name: 'Tenochtitlan', code: 'teno', service: 'TENO' };
// Tutankhamun's tomb, KV62, opened in November 1922: the steps, the sealed doors, the Antechamber (apps/tut).
const TUT = { name: 'Tutankhamun\'s tomb', code: 'tut', service: 'TUT' };
// The premiere of Beethoven's Ninth Symphony, Kärntnertortheater, Vienna, 7 May 1824 (apps/nine).
const NINE = { name: 'The first Ninth', code: 'nine', service: 'NINE' };

// Jesus calms the storm (Mark 4:35-41) on the Sea of Galilee, in the first-century Galilee boat (apps/galilee).
const GALILEE = { name: 'The storm on the Sea of Galilee', code: 'galilee', service: 'GALILEE' };
// Jerusalem in the last week of Jesus, spring AD 33: the Temple, the city, Gethsemane and the tomb (apps/jerusalem).
const JERUSALEM = { name: 'Jerusalem, the last week', code: 'jerusalem', service: 'JERUSALEM' };
// The crooked block of Lombard Street, San Francisco (apps/lombard).
const LOMBARD = { name: 'Lombard Street', code: 'lombard', service: 'LOMBARD' };
// A full-size Cybertruck to walk around and sit in, built with the building-3d-replicas skill (apps/cyb).
const CYB = { name: 'Cybertruck', code: 'cyb', service: 'CYB' };
// The second-generation Roadster revealed on 15 October 2026, built the same way from the reveal photos (apps/rds).
const RDS = { name: 'Roadster', code: 'rds', service: 'RDS' };
// The human body from BodyParts3D's 2,234 parts, each of which comes out (apps/bdy).
const BODY = { name: 'Body', code: 'bdy', service: 'BDY' };
// AI from the inside: how a machine learns, then a real little transformer to step into (apps/aif).
const AIF = { name: 'AI foundations', code: 'aif', service: 'AIF' };
// An animal cell and a plant cell 150,000 times life size, every part to scale and able to come out (apps/cel).
const CELL = { name: 'The cell', code: 'cel', service: 'CEL' };
// A normal adult heart from the average of 19 adults' CT, beating, its valves opening and shutting (apps/hrt).
const HEART = { name: 'The heart', code: 'hrt', service: 'HRT' };
// Leonardo's Mona Lisa as the object it is: the C2RMF scan on its warped poplar plank, in its case (apps/mona).
const MONA = { name: 'Mona Lisa', code: 'mona', service: 'MONA' };
// David's Coronation of Napoleon at its real size, in its frame on the Salle Daru's red wall (apps/sacre).
const SACRE = { name: 'The Coronation of Napoleon', code: 'sacre', service: 'SACRE' };
// Van Gogh's Starry Night at its real size in a gallery like MoMA's (apps/starry).
const STARRY = { name: 'The Starry Night', code: 'starry', service: 'STARRY' };
// Leonardo's Last Supper on its wall in Milan (apps/cena).
const CENA = { name: 'The Last Supper', code: 'cena', service: 'CENA' };
// Michelangelo's David at its real size in the Accademia (apps/david).
const DAVID = { name: "Michelangelo's David", code: 'david', service: 'DAVID' };
// Munch's Scream in the National Museum's Munch room (apps/scream).
const SCREAM = { name: 'The Scream', code: 'scream', service: 'SCREAM' };
// Hokusai's Great Wave, in a frame and in your hands (apps/wave).
const WAVE = { name: 'The Great Wave', code: 'wave', service: 'WAVE' };
// Khufu's pyramid at its real size, course by course from Petrie's survey, inside and out (apps/giza).
const GIZA = { name: 'The Great Pyramid', code: 'giza', service: 'GIZA' };
// The Great Wall at Huanghuacheng: walk the wall on its real ridge (apps/wall).
const WALL = { name: 'The Great Wall', code: 'wall', service: 'WALL' };
const RMS = { name: 'Titanic', code: 'rms', service: 'RMS' };
const HOLE = { name: 'Black hole', code: 'hole', service: 'HOLE' };
const MOON = { name: 'Around the Moon', code: 'moon', service: 'MOON' };
const SOL = { name: 'Solar System', code: 'sol', service: 'SOL' };
// The whole Sistine Chapel, with a platform up to the ceiling (apps/sistine).
const SISTINE = { name: 'The Sistine Chapel', code: 'sistine', service: 'SISTINE' };
// All 68 metres of the Bayeux Tapestry, in its old gallery (apps/bayeux).
const BAYEUX = { name: 'The Bayeux Tapestry', code: 'bayeux', service: 'BAYEUX' };
// Goya's Saturn and six more Black Paintings, in the room he painted them in (apps/saturn).
const SATURN = { name: "Goya's Saturn", code: 'saturn', service: 'SATURN' };
// The Terracotta Army's Pit 1, from the walkway and from inside (apps/qin).
const QIN = { name: 'The Terracotta Army', code: 'qin', service: 'QIN' };
// Bosch's Garden of Earthly Delights, its wings on hinges (apps/bosch).
const BOSCH = { name: 'The Garden of Earthly Delights', code: 'bosch', service: 'BOSCH' };
// Vermeer's Girl with a Pearl Earring in the Mauritshuis (apps/pearl).
const PEARL = { name: 'Girl with a Pearl Earring', code: 'pearl', service: 'PEARL' };
// A spacewalk outside the International Space Station (apps/iss).
const ISS = { name: 'Spacewalk', code: 'iss', service: 'ISS' };
// The total solar eclipse of 2 August 2027, seen from Luxor (apps/ecl).
const ECL = { name: 'Total eclipse', code: 'ecl', service: 'ECL' };
// The universe past the Solar System, from DESI's map of galaxies (apps/uni).
const UNI = { name: 'The universe', code: 'uni', service: 'UNI' };
// The floor of the deep sea: an octopus garden, a hot vent and a whale's skeleton (apps/deep).
const DEEP = { name: 'Deep sea', code: 'deep', service: 'DEEP' };
// Snorkelling Los Túneles on Isabela and diving Darwin's Pillars, in the Galápagos (apps/gal).
const GAL = { name: 'Galápagos', code: 'gal', service: 'GAL' };
// A Triceratops and a woolly mammoth, from the Smithsonian's scans (apps/dino).
const DINO = { name: 'Dinosaurs', code: 'dino', service: 'DINO' };
// Apollo 17's landing site on the Moon, at real size (apps/taurus).
const TAURUS = { name: 'Apollo 17', code: 'taurus', service: 'TAURUS' };
// The summit of Everest (apps/peak).
const PEAK = { name: 'Everest', code: 'peak', service: 'PEAK' };
// Real neurons of a human brain (apps/brain).
const BRAIN = { name: 'The brain', code: 'brain', service: 'BRAIN' };
const SOUND_LAB = { name: 'Sound Lab', code: 'snd', service: 'SND' };
const MECHANICS = { name: 'Mechanics' };
const MATH = { name: 'Math' };
const NATURE = { name: 'Nature' };

export const SUBJECTS = {
  com: COMMUNICATION,
  communication: COMMUNICATION,
  // Earlier links to the same app
  ac: COMMUNICATION,
  accent: COMMUNICATION,
  acento: COMMUNICATION,
  speak: COMMUNICATION,

  iss: ISS,
  spacewalk: ISS,
  'space-walk': ISS,
  eva: ISS,
  'space-station': ISS,
  spacestation: ISS,
  'international-space-station': ISS,

  ecl: ECL,
  eclipse: ECL,
  luxor: ECL,
  'eclipse-2027': ECL,
  'solar-eclipse': ECL,

  uni: UNI,
  universe: UNI,
  galaxies: UNI,
  cosmos: UNI,
  desi: UNI,

  deep: DEEP,
  'deep-sea': DEEP,
  deepsea: DEEP,
  ocean: DEEP,
  octopus: DEEP,
  'whale-fall': DEEP,

  gal: GAL,
  galapagos: GAL,
  tuneles: GAL,
  darwin: GAL,
  hammerheads: GAL,
  snorkel: GAL,
  snorkeling: GAL,
  diving: GAL,

  dino: DINO,
  dinosaur: DINO,
  dinosaurs: DINO,
  triceratops: DINO,
  mammoth: DINO,

  taurus: TAURUS,
  apollo17: TAURUS,
  'apollo-17': TAURUS,
  moonwalk: TAURUS,
  'moon-walk': TAURUS,
  'taurus-littrow': TAURUS,

  peak: PEAK,
  everest: PEAK,
  'mount-everest': PEAK,
  'mt-everest': PEAK,

  brain: BRAIN,
  neuron: BRAIN,
  neurons: BRAIN,
  'human-brain': BRAIN,

  rms: RMS,
  titanic: RMS,
  'rms-titanic': RMS,

  hole: HOLE,
  'black-hole': HOLE,
  blackhole: HOLE,

  moon: MOON,
  artemis: MOON,
  'artemis-2': MOON,
  'artemis-ii': MOON,
  luna: MOON,

  sol: SOL,
  'solar-system': SOL,
  solarsystem: SOL,
  planets: SOL,

  snd: SOUND_LAB,
  sounds: SOUND_LAB,
  'sound-lab': SOUND_LAB,
  english: SOUND_LAB,

  mpc: MACHU,
  'machu-picchu': MACHU,
  machupicchu: MACHU,

  taj: TAJ,
  'taj-mahal': TAJ,
  tajmahal: TAJ,

  spc: SPACE,
  space: SPACE,

  apo: APOLLO,
  apollo: APOLLO,
  apollo11: APOLLO,
  'apollo-11': APOLLO,

  fly: FLYER,
  flyer: FLYER,
  wright: FLYER,
  'wright-flyer': FLYER,
  wrightflyer: FLYER,
  kittyhawk: FLYER,
  'kitty-hawk': FLYER,

  orca: ORCA,
  orcas: ORCA,
  'killer-whale': ORCA,
  killerwhale: ORCA,
  whale: ORCA,
  whales: ORCA,

  geo: EARTH,
  earth: EARTH,

  jump: JUMP,

  pomp: POMP,
  pompeii: POMP,
  pompei: POMP,
  vettii: POMP,

  teno: TENO,
  tenochtitlan: TENO,
  aztec: TENO,
  mexica: TENO,
  moctezuma: TENO,
  'mexico-1519': TENO,
  tut: TUT,
  tutankhamun: TUT,
  'king-tut': TUT,
  kv62: TUT,
  nine: NINE,
  beethoven: NINE,
  ninth: NINE,
  'ninth-symphony': NINE,
  'ode-to-joy': NINE,
  'beethoven-9': NINE,
  lombard: LOMBARD,
  'lombard-street': LOMBARD,
  'crooked-street': LOMBARD,
  'san-francisco': LOMBARD,
  sf: LOMBARD,
  jerusalem: JERUSALEM,

  galilee: GALILEE,

  soar: SOAR,
  bird: SOAR,
  lauterbrunnen: SOAR,
  'fly-like-a-bird': SOAR,

  cyb: CYB,
  cybertruck: CYB,
  truck: CYB,

  rds: RDS,
  roadster: RDS,
  'tesla-roadster': RDS,

  bdy: BODY,
  body: BODY,
  'human-body': BODY,
  anatomy: BODY,

  aif: AIF,
  ai: AIF,
  'ai-foundations': AIF,
  'machine-learning': AIF,
  ml: AIF,

  cel: CELL,
  cell: CELL,
  cells: CELL,
  'the-cell': CELL,
  'plant-cell': CELL,
  'animal-cell': CELL,
  celula: CELL,

  hrt: HEART,
  heart: HEART,
  'the-heart': HEART,
  'human-heart': HEART,
  corazon: HEART,
  coeur: HEART,
  cuore: HEART,
  coracao: HEART,

  mona: MONA,
  'mona-lisa': MONA,
  monalisa: MONA,
  gioconda: MONA,
  'la-gioconda': MONA,
  joconde: MONA,
  'la-joconde': MONA,
  leonardo: MONA,

  sacre: SACRE,
  coronation: SACRE,
  'coronation-of-napoleon': SACRE,
  'le-sacre': SACRE,
  'sacre-de-napoleon': SACRE,
  napoleon: SACRE,
  couronnement: SACRE,

  starry: STARRY,
  'starry-night': STARRY,
  starrynight: STARRY,
  'the-starry-night': STARRY,
  'van-gogh': STARRY,
  vangogh: STARRY,

  cena: CENA,
  'last-supper': CENA,
  lastsupper: CENA,
  'the-last-supper': CENA,
  cenacolo: CENA,
  'ultima-cena': CENA,
  'la-ultima-cena': CENA,

  david: DAVID,
  michelangelo: DAVID,
  'the-david': DAVID,

  scream: SCREAM,
  'the-scream': SCREAM,
  munch: SCREAM,
  skrik: SCREAM,
  'el-grito': SCREAM,

  wave: WAVE,
  'great-wave': WAVE,
  greatwave: WAVE,
  'the-great-wave': WAVE,
  hokusai: WAVE,
  kanagawa: WAVE,

  giza: GIZA,
  pyramid: GIZA,
  pyramids: GIZA,
  'great-pyramid': GIZA,
  'great-pyramid-of-giza': GIZA,
  khufu: GIZA,
  cheops: GIZA,

  wall: WALL,
  'great-wall': WALL,
  greatwall: WALL,
  muralla: WALL,
  'muralla-china': WALL,

  sistine: SISTINE,
  'sistine-chapel': SISTINE,
  'the-sistine-chapel': SISTINE,
  sixtina: SISTINE,
  'capilla-sixtina': SISTINE,

  bayeux: BAYEUX,
  'bayeux-tapestry': BAYEUX,
  tapestry: BAYEUX,

  saturn: SATURN,
  goya: SATURN,
  saturno: SATURN,
  'black-paintings': SATURN,

  qin: QIN,
  terracotta: QIN,
  'terracotta-army': QIN,
  'the-terracotta-army': QIN,
  xian: QIN,

  bosch: BOSCH,
  garden: BOSCH,
  'garden-of-earthly-delights': BOSCH,
  'the-garden-of-earthly-delights': BOSCH,
  'el-bosco': BOSCH,

  pearl: PEARL,
  vermeer: PEARL,
  'girl-with-a-pearl-earring': PEARL,
  'pearl-earring': PEARL,

  mec: MECHANICS,
  mechanics: MECHANICS,
  mat: MATH,
  math: MATH,
  nat: NATURE,
  nature: NATURE,
};

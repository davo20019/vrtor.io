// What the card says, and where each stop of the tour stands. Every size and date has its source in
// assets-src/giza/refs/survey.md; places are in survey.js's frame (x east, y up, z north, metres).
import { NEIGHBOURS, S } from './survey.js';

export const ABOUT = {
  about: {
    kicker: 'About this pyramid',
    title: 'What is real here',
    text: "The size, the 203 courses, the passages and the chambers are built from published surveys, to the centimetre where the survey is. The single blocks of the core, their wear and what is missing are invented to look like the photographs. Khufu's harbour and the ramps are reconstructions, and nobody knows how the building work really looked.",
    fact: '',
  },
  intro: {
    kicker: 'Giza, Egypt · about 2560 BC',
    title: 'The Great Pyramid',
    text: "Built for the king Khufu, and the largest of the three pyramids of Giza. This one is at its real size, course by course from Flinders Petrie's survey of 1880 to 1882: 230.35 m a side, its 203 courses of stone standing 138.5 m high. Walk round it, climb it, then go inside.",
    fact: 'It was the tallest building in the world for nearly 4,000 years. Its sides line up with north, south, east and west to within 4 minutes of a degree.',
  },
  built: {
    kicker: 'As it was finished',
    title: 'The casing',
    text: 'It was faced with fine white limestone from Tura across the Nile, cut to a smooth slope of 51° 52′ and fitted with joints half a millimetre wide, to a point 146.71 m up. Almost all of it was taken away after an earthquake in 1303, to build Cairo.',
    fact: "Its height is Petrie's, from the base and the angle of the casing stones still in place. What crowned the top is not known.",
  },
  today: {
    kicker: 'As it stands',
    title: 'The core',
    text: 'Without its casing, what you see is the core: local limestone in steps, one course of blocks each, from 1.49 m high at the foot to about half a metre near the top. The faces are slightly hollowed, deepest down the middle.',
    fact: 'The top is a platform about 11 m across, at course 201. The courses here are Petrie\'s levels, measured at the corners.',
  },
  xray: {
    kicker: 'Seen through',
    title: 'Inside the pyramid',
    text: 'The passages and chambers: the descending passage down into the rock, the ascending passage and Grand Gallery up to the King\'s Chamber, the Queen\'s Chamber, and Al-Ma\'mun\'s tunnel. In blue, what the ScanPyramids project found with cosmic rays: a corridor behind the chevrons, and a large void over the gallery.',
    fact: 'The corridor is measured (2023). The void is drawn through the four places the 2017 muon detectors pinned it, each uncertain by about 5 m; its shape is not known. Above the King\'s Chamber, the five low relieving chambers are drawn from Vyse\'s survey.',
  },
  light: {
    kicker: 'The sun over Giza',
    title: 'Time of day',
    text: 'The sun as it moves at Giza\'s latitude, 30° north, in late April, when it lights the north face as well as the others. Watch the steps catch the light.',
    fact: '',
  },
};

/**
 * The places you can go: stand (feet) and look at; inside: whether it is within the pyramid; group: out, in, or closed
 * (no visitor is let in there). `interior.extra` has where to stand in the closed ones.
 */
export function places({ extra = {} } = {}) {
  const list = [
    {
      id: 'corner', kicker: 'Outside', title: 'The north-east corner', stand: [128, -0.53, 131], at: [100, 18, 100],
      text: 'Each course is one layer of blocks. At the foot the first is 1.49 m high; up here they thin out, and some are thicker again, as the quarries gave. The corners are worn round: their blocks were the easiest to prise away.',
      fact: 'The four sides differ in length by less than 5 cm in Petrie\'s survey, and by 8 cm in Dash\'s of 2015.',
    },
    {
      id: 'north', kicker: 'Outside', title: 'The north face', stand: [19, -0.53, 152], at: [2, 46, 60],
      text: 'You are 35 m from its foot, looking south. The opening high up on the left of the middle is the original entrance, 17 m up, with its great gabled blocks. The lower, ragged hole is the tunnel robbers forced in the 9th century: it is still the way in.',
      fact: 'Behind you, the ground falls to the Nile valley; Khafre\'s pyramid stands to the south-west, on ground 10 m higher, and looks the taller for it.',
    },
    {
      id: 'casing', kicker: 'Outside', title: 'The last casing stones', stand: [-7.5, 0, S.half + 6.5], at: [-5.5, 0.6, S.half - 1],
      text: 'These few blocks at the middle of the north side are all that is left in place of the casing that covered the whole pyramid. Their sloping face is the angle of the pyramid itself, 51° 52′.',
      fact: 'Petrie found their joints to be half a millimetre wide on average, and cemented, on stones of some 16 tonnes.',
    },
    {
      id: 'entrance', kicker: 'Outside', title: 'The original entrance', stand: [7.29, 16.97, 99.1], at: [7.29, 21.5, 91.1],
      text: 'The doorway was in the face of the casing, 16.97 m up and 7.29 m east of the middle, 10 m in front of where you stand: everything in front of you went with the casing. Above you lean two pairs of huge limestone blocks, set like a gable, to carry the weight of the stone above off the passage; more pairs once stood in front of them.',
      fact: 'In 2023 ScanPyramids confirmed a corridor 9 m long and 2 m wide right behind these blocks, found with cosmic-ray muons and looked into with an endoscope.',
    },
    {
      id: 'sphinx', kicker: 'Outside', title: 'The Sphinx', stand: [398, -0.53, -436], at: [340, -30, -431],
      text: 'A lion with a king\'s head, 73 m long and 20 m high, cut from the bedrock itself. It is usually taken for Khafre\'s, Khufu\'s son: it lies beside the causeway to his pyramid.',
      fact: 'Its shape here is modelled by eye to its measured sizes. No scan of it may be freely used.',
    },
    {
      id: 'cemetery', kicker: 'Outside', title: 'The eastern cemetery', stand: [255, -0.53, -48], at: [300, -2, -150],
      text: 'Streets of tombs, laid out for Khufu\'s family: each was a solid block of masonry over a shaft cut down to the burial. Three small pyramids here are for his queens. The flat tombs are called mastabas, after the Arabic for bench.',
      fact: 'Where every wall runs is from OpenStreetMap; how high each still stands is estimated.',
    },
    {
      id: 'panorama', kicker: 'Outside', title: 'All three pyramids', stand: [-130, -0.53, -930], at: [-480, 30, -300],
      text: 'From the desert to the south: Menkaure\'s pyramid on the left, the smallest, then his father Khafre\'s, then Khufu\'s, the Great Pyramid.',
      fact: 'Khafre\'s looks the tallest because it stands on higher ground. Khufu\'s is 2 m taller now, and was 3 m taller when both were new.',
    },
    {
      id: 'tunnel', kicker: 'Inside', title: "Al-Ma'mun's tunnel", inside: true, stand: [0, 6.22, 99], at: [0.1, 7.5, 88],
      text: 'Hacked through the 6th and 7th courses, about 7 m up, and straight in for some 27 m, then left, to come out above the granite plugs that block the ascending passage. Tradition names the caliph al-Ma\'mun, about AD 820.',
      fact: 'The plugs could not be cut, so the tunnel goes round them through the softer limestone.',
    },
    {
      id: 'ascending', kicker: 'Inside', title: 'The ascending passage', inside: true, stand: [7.28, 8.1, 69], at: [7.28, 12.5, 60],
      text: 'Just over a metre wide and 1.2 m high, rising at 26° for 39.3 m. You climb it bent double. Below you are the three granite plugs that sealed it from the descending passage.',
      fact: 'Every 10 cubits (5.24 m) a girdle stone wraps right round the passage.',
    },
    {
      id: 'gallery', kicker: 'Inside', title: 'The Grand Gallery', inside: true, stand: [7.28, 24.32, 35.9], at: [7.27, 28.6, 24],
      text: 'Suddenly 8.6 m high and 47 m long. The walls rise straight for 2.3 m, then step inwards seven times, a palm\'s width each, to a roof 1.05 m wide. Along both sides run ramps, cut with slots in pairs.',
      fact: 'The roof is made of separate slabs, each set a little steeper than the floor and hooked into notches in the walls, so no slab pushes on the next.',
    },
    {
      id: 'step', kicker: 'Inside', title: 'The great step', inside: true, stand: [7.22, 43.03, -0.75], at: [7.27, 39, 12],
      text: 'At the top of the gallery, a step 0.9 m high, almost exactly on the pyramid\'s middle. Look back down: the passage you came up is lined up with the gallery\'s floor all the way.',
      fact: 'The face of the step is 1 cm south of the pyramid\'s east-west centre line, by Petrie\'s measure.',
    },
    {
      id: 'ante', kicker: 'Inside', title: 'The antechamber', inside: true, stand: [7.22, 43.01, -2.2], at: [7.22, 44, -6],
      text: 'A small room of granite, where three stone portcullises once dropped in slots to close the way. Across it hangs the granite leaf: duck under it.',
      fact: 'The leaf is two stones, about 40 cm thick, resting in grooves in the walls.',
    },
    {
      id: 'king', kicker: 'Inside', title: "The King's Chamber", inside: true, stand: [7.6, 43.03, -9.3], at: [-1.4, 43.7, -11.1],
      text: 'Red granite from Aswan, 800 km up the Nile: 10.47 m by 5.24 m and 5.84 m high, a 2 by 1 room in royal cubits of 52.4 cm. Nine granite beams make the roof. At the west end stands the coffer, its lid long gone.',
      fact: 'The coffer is wider than the passages: it must have been put here as the chamber was built.',
    },
    {
      id: 'queen', kicker: 'Inside', title: "The Queen's Chamber", inside: true, stand: [4.2, 21.2, 0.4], at: [9, 22.6, -0.2],
      text: 'Exactly on the pyramid\'s east-west centre line, under a pitched roof of limestone. Its floor was never finished. In the east wall is a niche that steps in five times as it rises.',
      fact: 'The name is a mistake of early explorers: nobody knows it was meant for a queen.',
    },
    {
      id: 'pit', kicker: 'Inside', title: 'The subterranean chamber', inside: true, stand: [6.8, -30.7, -2], at: [-1, -29.8, -5.5],
      text: '30 m below the base, at the foot of the descending passage, a chamber cut into the bedrock and abandoned unfinished: the west half is still a mass of rock, worked down in steps.',
      fact: 'From here a passage leads on south for 16 m and stops, a rough first cut, in the rock.',
    },
    {
      id: 'top', kicker: 'Outside', title: 'The top', stand: [-1.9, S.levels[201], -2.6], at: [NEIGHBOURS[0].centre[0], 70, NEIGHBOURS[0].centre[1]],
      text: 'You are standing on course 201, 137.4 m up, on a platform about 11 m across. The point of the casing was another 9.3 m above you.',
      fact: 'Khafre\'s pyramid, beyond, still has its casing near the top.',
    },
  ];
  if (extra.campbell) list.push({
    id: 'campbell', kicker: 'Closed to visitors', title: 'Campbell\'s chamber', inside: true, closed: true, ...extra.campbell,
    text: 'The highest of the five low rooms stacked above the King\'s Chamber to take the weight off its ceiling. Howard Vyse\'s men blasted their way up here in 1837. The red paint is the builders\' own: levelling lines, and the names of the gangs that dragged the blocks.',
    fact: 'One of the marks is the king\'s name in its oval ring: Khufu.',
  });
  if (extra.corridor) list.push({
    id: 'corridor', kicker: 'Never visited', title: 'The sealed corridor', inside: true, closed: true, ...extra.corridor,
    text: 'Right behind the great gables of the entrance: 9 m long, 2 m wide, under a gabled roof, and leading nowhere. ScanPyramids found it with cosmic-ray muons in 2016 and looked in with a thin camera in 2023. Nobody has stood here since it was closed.',
    fact: 'What it was for is not known: to spread the weight over the doorway, or to lead to something behind its far wall.',
  });
  for (const p of list) p.group = p.closed ? 'closed' : p.inside ? 'in' : 'out';

  return list;
}

export const SOURCES = 'W. M. F. Petrie, The Pyramids and Temples of Gizeh (1883); G. Dash, AERAGRAM 16-2 (2015); ScanPyramids, Nature 2017, Nature Communications 2023; R. Gantenbrink, Upuaut (1999); M. Lehner, AERA. Ruins and roads © OpenStreetMap contributors, buildings by Microsoft (both ODbL). Relief: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. Contains modified Copernicus Sentinel data 2026; NASA photograph ISS032-E-9123. Photograph of the gables: Olaf Tausch, CC BY 3.0. Stone, wood and sky: Poly Haven and ambientCG (CC0).';

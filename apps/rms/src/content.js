// What the cards say, and where each stop of the tour stands you. Frames: the ship and the wreck are x starboard,
// y up from the waterline, z toward the bow (metres); the staircase stands on A Deck's floor at 0, the clock at z = 0.
const sheer = (z) => (z > 0 ? 2.6 * (z / 134.53) ** 2 : 1.2 * Math.abs(z / 134.53) ** 3);
const boat = (x, z) => [x, 19 + sheer(z), z];       // on the boat deck
const fore = (x, z) => [x, 13.35 + sheer(z), z];    // on the forecastle or the poop

export const SOURCES = 'Built by VRtor from the 1911 builders’ plans, photographs of Titanic and Olympic, and the two 1912 inquiries. The wreck is our own reconstruction, not a scan.';

/** Where the ship is seen from, and in a headset: out on the water off her starboard bow. */
const WHOLE = { orbit: { target: [0, 14, 8], alpha: 0.72, beta: 1.47, radius: 235 }, vr: { stand: [105, 0.2, 118], at: [0, 20, 15] } };
const DECK = { stand: boat(9.0, 55.6), at: [8.2, 22.2, 10] };
const STAIR = { stand: [1.5, 0, -8.6], at: [-0.1, 2.3, 0] };
const WRECK = { stand: [-3.4, 14.9, 138.8], at: [0.0, 15.3, 130] };

export const ABOUT = {
  intro: {
    kicker: '14 April 1912',
    title: 'RMS Titanic',
    text: 'The ship at her real size, on the calm, moonless night she met the iceberg. Walk her boat deck and the Grand Staircase, then see the bow where it lies today.',
    fact: 'About 2,200 people were aboard. About 1,500 of them died.',
  },
  start: WHOLE,
  deck: {
    kicker: 'On board', title: 'The boat deck',
    text: 'The top deck, open to the sky: the bridge at the forward end, first class forward and second class aft. The planks run the length of the ship.',
    spot: DECK,
  },
  stair: {
    kicker: 'On board', title: 'The forward Grand Staircase',
    text: 'First class came in here from the boat deck, under a dome of iron and glass. You stand on A Deck. The stairs lead up to the boat deck and down to B Deck.',
    fact: 'No photograph of Titanic’s own staircase is known. This is built from pictures of the one on Olympic, her near twin.',
    spot: STAIR,
  },
  wreck: {
    kicker: '3,800 m down, today', title: 'The wreck',
    text: 'The bow stands upright on the bed of the Atlantic, some 18 m deep in mud, in a darkness only lamps reach.',
    fact: 'This is our reconstruction from published descriptions and photographs. It is not a scan, and the small details are not exact.',
    spot: WRECK,
  },
};

export const STOPS = [
  {
    place: 'ship', ...WHOLE, kicker: 'The ship', title: 'RMS Titanic',
    text: 'Four days out of Southampton, bound for New York. At 269 m she and her sister Olympic were the largest ships afloat. Three of the funnels carried smoke; the fourth was mostly for ventilation.',
    fact: 'Length 882 ft 9 in, beam 92 ft 6 in, 46,328 gross tons.', source: 'Harland & Wolff; Board of Trade register, 1912',
  },
  {
    place: 'ship', stand: boat(1.2, 71.2), at: [-2.0, 20.6, 78], kicker: 'Boat deck', title: 'The bridge',
    text: 'First Officer William Murdoch had the watch, and Quartermaster Robert Hichens the wheel. Titanic was making about 22 knots. Other ships had been warning of ice all day.',
    fact: 'In tests with Olympic, about 37 seconds passed between the helm order and a turn just wide enough to have hit.', source: 'British Wreck Commissioner’s Inquiry, 1912',
  },
  {
    place: 'ship', stand: [0, 27.35, 97.7], at: [0, 22, 190], kicker: 'The foremast', title: 'The crow’s nest, 11:40 pm',
    text: 'Frederick Fleet and Reginald Lee were on lookout. With no moon and no swell there was no white water at the foot of the ice to give it away. Fleet rang the bell three times and telephoned the bridge: an iceberg, right ahead.',
    fact: 'Both men survived.', source: 'US Senate and British inquiries, 1912',
  },
  {
    place: 'ship', stand: boat(9.2, 47), at: [12.2, 20.4, 40], kicker: 'Boat deck', title: 'The lifeboats',
    text: 'She carried 20 boats with room for 1,178 people, about half of those aboard. That was more than the law asked: its rules had not kept up with ships this size. The first boat to leave, No. 7, had 28 people in 65 places.',
    source: 'British Wreck Commissioner’s Inquiry, 1912',
  },
  {
    place: 'ship', stand: boat(-9.3, 58), at: [-4.2, 23.4, 48], kicker: 'Boat deck', title: 'The wireless room',
    text: 'Under that skylight Jack Phillips and Harold Bride sent the distress calls, CQD and the newer SOS. Carpathia, 58 miles away, turned at once and ran through the ice to reach the boats at about 4 am. Phillips did not survive.',
    source: 'US Senate Inquiry, 1912',
  },
  {
    place: 'stair', stand: [-2.3, 2.9, -9.2], at: [0.5, 4.0, 0], kicker: 'Grand Staircase', title: 'Under the dome',
    text: 'From the boat deck first class stepped into this hall, panelled in oak. By day the dome let in the sky; by night lamps above the glass lit it.',
    fact: 'Built from photographs of Olympic’s staircase. None of Titanic’s own is known.', source: 'Library of Congress; R. Welch for Harland & Wolff',
  },
  {
    place: 'stair', stand: [-0.75, 1.83, -1.35], at: [0, 4.0, 0], kicker: 'Grand Staircase', title: 'Honour and Glory Crowning Time',
    text: 'Two carved figures hold a palm over the clock, and a laurel wreath lies at its foot. Olympic’s panel survives, in the SeaCity Museum in Southampton. The relief here is worked from a photograph of 1911.',
    fact: 'One of the carvers is said to have recalled that Titanic’s clock was not ready when she left Belfast.', source: 'Library of Congress; SeaCity Museum, Southampton',
  },
  {
    place: 'stair', stand: [-1.9, 0, -7.3], at: [0.05, 1.75, -5.6], kicker: 'Grand Staircase, A Deck', title: 'The cherub’s lamp',
    text: 'A bronze cherub on the middle post held up a lamp at the foot of the stairs. The railings are wrought iron with gilt leaves, in the French style of Louis XIV.',
    fact: 'A smaller cherub, thought to be from the after staircase, was raised from the wreck in 1987.',
  },
  {
    place: 'ship', stand: boat(10, 24), at: [7.4, 20.4, 16], kicker: 'Boat deck', title: 'The gymnasium and the band',
    text: 'Behind these arched windows were a rowing machine and an electric horse and camel. Some passengers waited here out of the cold. Wallace Hartley and the seven other musicians played on deck nearby as the boats left. All eight died.',
    source: 'Survivors’ accounts, 1912',
  },
  {
    place: 'ship', stand: fore(-1.6, -110.5), at: [0, 16, -121], kicker: 'Stern', title: 'The poop',
    text: 'This deck, over the propellers, was third class’s open air. It was the last part of the ship above water, at 2:20 am, two hours and forty minutes after the ice.',
    fact: 'About six in ten of first class survived, four in ten of second, one in four of third, and fewer than one in four of the crew.', source: 'British Wreck Commissioner’s Inquiry, 1912',
  },
  {
    place: 'wreck', ...WRECK, kicker: 'The wreck', title: 'The bow',
    text: 'A French and American expedition led by Jean-Louis Michel and Robert Ballard found her on 1 September 1985, about 3,800 m down. The ship had broken in two; the stern lies some 600 m away.',
    fact: 'Our reconstruction, not a scan. The mud reaches almost to the anchors.', source: 'WHOI; IFREMER; NOAA',
  },
  {
    place: 'wreck', stand: fore(-2.4, 113.5), at: [0.2, 15.9, 128], kicker: 'The wreck', title: 'The forecastle',
    text: 'The anchor chains and capstans are where the crew left them. The rust hangs in icicles called rusticles, made by bacteria that live on the iron and are slowly taking the ship apart.',
    fact: 'A 4.5 m length of the port rail fell some time before the 2024 dive found it on the mud.', source: 'RMS Titanic, Inc., 2024; Halomonas titanicae, 2010',
  },
  {
    place: 'wreck', stand: boat(-1.3, 64.4), at: [0.1, 20.5, 67], kicker: 'The wreck', title: 'The bridge',
    text: 'The wooden wheelhouse is gone. The bronze telemotor that carried the ship’s wheel still stands, and the foremast lies back against the deck.',
    source: 'WHOI and NOAA dives, 1986 to 2004',
  },
  {
    place: 'wreck', stand: boat(-2.6, 38.8), at: [0.4, 15.6, 31], kicker: 'The wreck', title: 'Where the staircase was',
    text: 'You stood under the dome here. The wood is gone, and only the shaft is left, dropping through the decks. Small robots have gone down it to see the rooms inside.',
    source: 'NOAA; Ghosts of the Abyss dives, 2001',
  },
  {
    place: 'ship', ...WHOLE, kicker: 'In memory', title: 'The people',
    text: 'About 1,500 people died, most of them in the freezing water, and some 705 lived. Because of them ships must carry a place in a lifeboat for everyone, keep a wireless watch all night, and share an ice patrol.',
    fact: 'The wreck is treated as a grave. Millvina Dean, the last survivor, died in 2009.', source: 'SOLAS Convention, 1914; UNESCO',
  },
];

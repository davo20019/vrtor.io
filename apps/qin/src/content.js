export const SOURCES = 'Body scan by th1ng and face scan by pixelmitherer (Sketchfab, CC BY 4.0), completed here: the back of the heads, the robed men and the horses are modelled. Sizes: plans and photographs of Pit 1; who stands where is approximate. Earth and floor textures: Poly Haven (CC0).';

export const ABOUT = {
  intro: {
    kicker: 'Xi\'an, China · about 210 BC',
    title: 'The Terracotta Army',
    text: 'This is Pit 1, the biggest of three: 230 metres long, 62 wide, five deep. The clay soldiers were buried here to guard the First Emperor of China after his death. They stand in rank, facing east, where his enemies had been.',
    fact: 'Archaeologists think the pits hold about 8,000 figures. Most are still underground.',
  },
};

export const TOUR = [
  { id: 'front', kicker: 'The vanguard', title: 'Three ranks across the front', man: [-0.4, 2.6], up: 1.62, radius: 1.75,
    text: 'The first three ranks are 204 men in light robes, without armour: the archers, meant to shoot first and then fall back. In the pit you can only look down on them from the walkway. Here you stand in front of them.',
    fact: 'They are a little taller than most people of their time: about 1.8 metres.' },
  { id: 'face', kicker: 'Faces', title: 'Are they all different?', man: [1.2, 2.6], up: 1.72, radius: 0.85,
    text: 'The heads were made in a few kinds of mould, then finished by hand: ears, moustaches, hair and expressions added in wet clay. So the real faces look like people, and hardly two are alike. Here four heads stand for them all.',
    fact: 'A 2014 study measured their ears: no two that it compared were the same.' },
  { id: 'armour', kicker: 'The main force', title: 'Dressed for war', man: [0.4, 9], up: 1.2, radius: 1.7,
    text: 'Behind the archers come nine columns, four men wide. Their armour copies real plates of lacquered leather, laced together, smaller where the body has to bend. The hair is tied up in a knot, usually to the right.',
    fact: 'This body was scanned from a full-size figure, plate by plate.' },
  { id: 'hand', kicker: 'The hands', title: 'What did they hold?', man: [0.4, 9], up: 1.12, side: -0.33, radius: 0.75,
    text: 'The closed hand is empty now. It held the shaft of a real weapon: a spear, a halberd, a crossbow. The wood rotted away. Looters may have taken some of the bronze, but tens of thousands of arrowheads and blades were left, many still sharp.',
    fact: 'Stamped on them: the year, the workshop and the official to blame if they broke.' },
  { id: 'horses', kicker: 'The chariots', title: 'Four horses, and nothing behind them', at: [5.7, 1.5, 13.7], radius: 1.9,
    text: 'Each war chariot was pulled by four clay horses, life size. The chariots themselves were made of wood, and all that is left is their print in the earth: that is the gap behind the team.',
    fact: 'They are small horses, about 1.3 metres at the shoulder.' },
  { id: 'colour', kicker: 'Colour', title: 'They were painted', man: [-1.2, 9], up: 1.68, radius: 0.8,
    text: 'Pink faces, black hair, red, green, blue and purple clothes, over a coat of lacquer. After 2,200 years in damp soil, the lacquer dries and curls up within minutes of meeting the air, and takes the paint with it. That is one reason so much is left buried.',
    fact: 'The purple, barium copper silicate, was made in a laboratory only in the 1980s.' },
  { id: 'walls', kicker: 'The walls', title: 'The roof that burned', at: [2.85, 2.9, 16], radius: 9, beta: 1.05, vr: { position: [2.85, 3.0, 10], lookAt: [2.85, 1.5, 30] },
    text: 'The men stood in corridors between walls of rammed earth, under a roof of logs, mats and soil: nobody was meant to see them again. A fire brought the roof down on top of them. The ridges across the walls are the prints of the logs.',
    fact: 'Nearly every figure was found in pieces. Putting one together can take years.' },
  { id: 'well', kicker: '29 March 1974', title: 'Found by digging a well', at: [0, 2.5, 62], radius: 24, beta: 1.18, vr: { position: [32, 5, 52], lookAt: [0, 1, 75] },
    text: 'Farmers in a drought were digging for water when they hit a clay head and bronze arrowheads. They had reached the corner of this pit. The back of it is still unopened: those hollows between the walls are full of soldiers.',
    fact: 'The emperor\'s own tomb, under a hill 1.5 km to the west, has never been opened.' },
];

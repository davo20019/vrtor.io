export const SOURCES = 'Paintings: photographs from Wikimedia Commons, joined here: public domain, and by Burkhard Mücke, Jorge Valenzuela A and Peter1936F (CC BY-SA), Jörg Bittner Unna and Nan Palmero (CC BY). The floor\'s pattern is after Steinmann\'s plates of 1901. Size 40.9 by 13.4 metres, as published; heights of the cornices and windows measured off photographs. Only three of the painted popes have good photographs, so those three repeat.';

export const ABOUT = {
  intro: {
    kicker: 'Vatican City · built 1477 to 1480',
    title: 'The Sistine Chapel',
    text: 'You have it to yourself. The real one gets more than 20,000 visitors on a busy day. This is it at full size: 40.9 metres long and 13.4 wide, with Michelangelo\'s ceiling some twenty metres up. You can rise to it.',
    fact: 'It is still the Pope\'s own chapel, and cardinals lock themselves in here to elect the next one.',
  },
  ceiling: {
    kicker: 'Michelangelo · 1508 to 1512',
    title: 'The ceiling',
    text: 'More than 300 figures, painted on wet plaster in four years. Down the middle run nine scenes from Genesis; round them sit prophets and sibyls, who were said to have foretold Christ. The ribs, ledges and statues are all paint: the vault itself is smooth.',
    fact: 'He painted it standing up with his head tipped back, not lying down.',
  },
  judgement: {
    kicker: 'Michelangelo · 1536 to 1541',
    title: 'The Last Judgement',
    text: 'He came back to the chapel at 61. Christ, beardless and powerful, raises a hand; the saved climb on the left, the damned fall on the right. Nearly 400 bodies on one wall, 13.7 metres by 12.',
    fact: 'To make room, two of his own lunettes, two earlier frescoes and an altarpiece were destroyed.',
  },
  walls: {
    kicker: 'The walls · 1481 to 1482',
    title: 'Before Michelangelo',
    text: 'Botticelli, Perugino, Ghirlandaio and Rosselli painted the walls a generation earlier: the life of Moses on the left as you face the altar, the life of Christ on the right, each scene across from its match. Above them stand the first popes.',
    fact: 'The first ceiling was plain blue with gold stars.',
  },
};

const E = Math.PI / 2;
export const TOUR = [
  { id: 'hangings', kicker: 'The walls, below', title: 'Curtains made of paint', at: [6.6, 3, -10.4], stand: [2.8, 0, -12.5], turn: -E, radius: 5.5, beta: 1.7,
    text: 'These folds of gold and silver cloth are fresco. On great feast days real tapestries hung over them: ten of them, designed by Raphael, with the lives of Peter and Paul.',
    fact: 'Raphael\'s tapestries are now kept in the Vatican\'s picture gallery.' },
  { id: 'keys', kicker: 'Perugino, 1481 to 1482', title: 'Christ gives Peter the keys', at: [6.6, 7.2, -30.4], stand: [-1.5, 0, -30.4], turn: -E, radius: 7.5, beta: 1.98,
    text: 'The most famous fresco on these walls. Peter kneels for the keys of heaven, the sign of every pope since. All the lines of the great empty square run to the temple door.',
    fact: 'Perugino was Raphael\'s teacher, or close to it.' },
  { id: 'lunettes', kicker: 'Over the windows', title: 'Tired families', at: [-6.6, 14.6, -17.1], stand: [2.5, 0, -17.1], turn: E, radius: 9, beta: 2.15,
    text: 'These half moons show the ancestors of Christ, waiting, generation after generation. Cleaning in the 1980s turned them from brown to these acid pinks and greens, and shocked people who thought Michelangelo painted in shadows.',
    fact: 'Michelangelo painted most of them freehand, with no drawing pressed into the plaster.' },
  { id: 'flood', kicker: 'The ceiling', title: 'He started at the wrong end', at: [0, 19.4, -30.4], stand: [0, 15.2, -32], radius: 6, beta: 2.62,
    text: 'The story begins over the altar with the first day, but Michelangelo began over the door, with Noah. He packed the Flood with small figures, then took down the scaffold, looked up from the floor, and made everything after it much bigger.',
    fact: 'Mould attacked this scene within weeks. He had to learn how to mix the plaster.' },
  { id: 'fall', kicker: 'Genesis', title: 'In and out of Eden', at: [0, 19.4, -23.9], stand: [0, 15.9, -25.4], radius: 5, beta: 2.66,
    text: 'Two moments in one picture: on the left Adam and Eve reach for the fruit, on the right they are driven out, older and ashamed. Between them is the tree, with the serpent given a woman\'s body.',
    fact: 'Each of these big scenes is 5.7 metres wide. From the floor they look like postcards.' },
  { id: 'adam', kicker: 'Genesis', title: 'The creation of Adam', at: [0, 19.5, -17.3], stand: [0, 15.9, -18.6], radius: 3.6, beta: 2.72,
    text: 'Two fingers that do not touch. Adam lies heavy on the ground with his hand half raised; God rushes in through the air. Adam took about sixteen days: the plaster\'s seams still show each one.',
    fact: 'The tip of Adam\'s finger is not Michelangelo\'s. It fell off in the 1560s and was repainted.' },
  { id: 'sibyl', kicker: 'The sibyls', title: 'The Libyan Sibyl', at: [5.0, 17.5, -6.8], stand: [1.4, 13.8, -6.8], turn: -E, radius: 4.6, beta: 2.1,
    text: 'She twists to lift her great book down, her toes gripping the step. Michelangelo studied the pose from a young man; the drawing, in red chalk, is in New York.',
    fact: 'The throne, the steps, the children: none of it sticks out. It is all painted on a curve.' },
  { id: 'judgement', kicker: 'The altar wall', title: 'The Last Judgement', at: [0, 10.2, 0], stand: [0, 0, -13], radius: 15, beta: 1.98,
    text: 'He came back at 61, when Rome had been sacked and the Church was splitting. Christ at the centre judges; on the left the saved are pulled up to heaven, one by a rosary; on the right Charon beats the damned out of his boat.',
    fact: 'The wall leans in a little at the top, Vasari wrote, so that dust would not settle.' },
  { id: 'skin', kicker: 'The Last Judgement', title: 'A self-portrait in a skin', at: [1.55, 10.7, 0], stand: [1.4, 8.9, -2.2], radius: 2.6, beta: 1.62,
    text: 'Saint Bartholomew was flayed alive, so he holds his own skin. The sagging face on it is thought to be Michelangelo\'s.',
    fact: 'After he died another painter covered many of the naked figures. They called him the breeches maker.' },
  { id: 'floor', kicker: 'Under your feet', title: 'The floor', at: [0, 0.1, -14.4], stand: [0, 0, -19.5], radius: 8, beta: 0.95,
    text: 'Chips of coloured marble and stone in circles and squares, in a style Rome had used since the Middle Ages. The path of rounds leads from the door to the altar.',
    fact: 'The marble screen across the chapel once marked how far ordinary people could come.' },
  { id: 'conclave', kicker: 'The chapel at work', title: 'Where popes are made', at: [0, 8, -40], stand: [0, 0, -9], turn: Math.PI, radius: 28, beta: 1.8,
    text: 'When a pope dies, the cardinals are locked in here to choose another. They vote in writing, in front of the Last Judgement, up to four times a day. The papers are burned: black smoke for no, white for yes.',
    fact: 'Every conclave since 1878 has been held in this room.' },
];


// What the cards say. Positions are fractions of each painting (0,0 top left), read off its photograph; sources in
// assets-src/art/spec.md.
// Where each painting is: its wall, its middle along it (x, or z into the far wall), its size and the height of its middle.
export const PLACES = {
  saturn: { wall: 'far', c: 1.35, w: 0.814, h: 1.435, y: 1.757 },
  judith: { wall: 'far', c: -1.35, w: 0.814, h: 1.435, y: 1.757 },
  sabbath: { wall: 'left', c: -4.5, w: 4.357, h: 1.405, y: 1.743 },
  romeria: { wall: 'right', c: -4.5, w: 4.36, h: 1.385, y: 1.733 },
  leocadia: { wall: 'back', c: -1.385, w: 1.294, h: 1.457, y: 1.769 },
  oldmen: { wall: 'back', c: 1.35, w: 0.656, h: 1.425, y: 1.753 },
  eating: { wall: 'back', c: 0, w: 0.834, h: 0.493, y: 2.267 },
};

export const ABOUT = {
  intro: {
    kicker: 'Francisco de Goya, about 1820 to 1823',
    title: 'Saturn, in Goya\'s dining room',
    text: 'You are in a house that no longer exists: the Quinta del Sordo, outside Madrid. Goya, past seventy and deaf, covered its walls with fourteen paintings that nobody had asked for. Seven were in this room, where he ate. He gave them no titles and, as far as we know, never spoke of them.',
    fact: 'The house was pulled down in 1909. The paintings, peeled off the walls in 1874, are in the Prado.',
  },
  painting: {
    kicker: 'Saturn devouring his son',
    title: 'Oil, on plaster',
    text: 'A god was told that one of his children would overthrow him, so he ate them as they were born. Goya painted it straight onto the wall, thick and fast. The eyes are what people remember: he looks as frightened as he is frightening.',
    fact: 'What you see was repaired: some paint was lost when it was moved from the wall to canvas.',
  },
  light: {
    kicker: 'Night',
    title: 'By candlelight',
    text: 'This is how these walls looked after dark. People who knew Goya said he liked to put the last touches to a picture at night, by artificial light. He had a hat made that held candles round its brim.',
    fact: 'Turn round slowly. The black in these paintings is the black of the room.',
  },
};

export const TOUR = [
  {
    id: 'saturn', on: 'saturn', at: [0.42, 0.2], radius: 0.75,
    kicker: 'Right of the window', title: 'Saturn\'s eyes',
    text: 'The title isn\'t Goya\'s: a friend listed the paintings after his death. In older pictures Saturn eats a baby. Here it is a grown body with no head, held so hard that the fingers sink in.',
    fact: 'X-rays found cheerful landscapes under nearly all the Black Paintings. He covered them.',
  },
  {
    id: 'judith', on: 'judith', at: [0.5, 0.35], radius: 1.1,
    kicker: 'Left of the window', title: 'Judith and Holofernes',
    text: 'In the Bible, Judith saves her town by cutting off a general\'s head. Goya shows the moment after the knife is raised. So on this wall a woman kills a man on one side, and a man kills his child on the other.',
    fact: 'Scholars disagree on which side each one was.',
  },
  {
    id: 'sabbath', on: 'sabbath', at: [0.26, 0.5], radius: 1.9,
    kicker: 'The long wall, on the left', title: 'Witches\' Sabbath',
    text: 'The Devil sits as a goat, in black, with his back half turned. The crowd looks at him with every kind of fear. At the far right a girl in black sits apart in a chair. Is she about to join?',
    fact: 'It used to be about a metre and a half longer, on the right. That part was cut off and lost.',
  },
  {
    id: 'romeria', on: 'romeria', at: [0.27, 0.45], radius: 1.9,
    kicker: 'The long wall, on the right', title: 'A pilgrimage to San Isidro',
    text: 'Thirty years before, Goya had painted this same holiday as a sunny picnic. Now it is night. A crowd squeezes over the hill behind a man with a guitar, and you can\'t tell whether they are singing or screaming.',
    fact: 'The hermitage they walk to was a few minutes from this house.',
  },
  {
    id: 'leocadia', on: 'leocadia', at: [0.35, 0.3], radius: 1.2,
    kicker: 'By the door', title: 'Leocadia',
    text: 'A woman in mourning leans on a rock and looks into the room. She is probably Leocadia Weiss, who kept Goya\'s house. The rock has iron railings on it: it is a grave.',
    fact: 'In the X-ray she leans on a fireplace. He turned it into a tomb.',
  },
  {
    id: 'oldmen', on: 'oldmen', at: [0.5, 0.25], radius: 1.1,
    kicker: 'By the door', title: 'Two old men',
    text: 'One leans on a stick. Another, with the face of an animal, shouts in his ear. Goya had been stone deaf for thirty years, and in a drawing of this time he wrote: "I am still learning."',
    fact: 'The house\'s name means Deaf Man\'s Villa. It had it before he came.',
  },
  {
    id: 'eating', on: 'eating', at: [0.45, 0.5], radius: 0.9, 
    kicker: 'Over the door', title: 'Two old ones eating soup',
    text: 'The last thing you saw as you left the table. One grins over a bowl, with a spoon. The other, hardly more than a skull, points at a list.',
    fact: 'Nobody is sure whether they are men or women.',
  },
];
export const SOURCES = 'Photographs of the paintings: public domain, Museo del Prado and Wikimedia Commons. The walls follow J. Laurent\'s photographs of 1874 (Fototeca del IPCE, CC BY-SA), whose mouldings are shown. Colours, floor, windows and furniture are guesses. Textures: Poly Haven, CC0.';

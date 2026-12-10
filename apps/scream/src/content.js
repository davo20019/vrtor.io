// What the cards say. Positions are fractions of the photograph (0,0 top left), read off it; sources in
// assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Edvard Munch, 1893',
    title: 'The Scream',
    text: 'The most famous face in modern art is drawn on a sheet of cardboard, 91 cm high and 73.5 cm wide, in paint and crayon. Come close: there is bare board, spilt wax, and a sentence in pencil that Munch wrote about himself.',
    fact: 'Munch had been walking at sunset when the sky turned red as blood, and he felt a great scream pass through nature. The figure isn\'t screaming: it is covering its ears.',
  },
  painting: {
    kicker: 'The painted face',
    title: 'Tempera and crayon on cardboard',
    text: 'You are looking at the National Museum\'s own photograph of it, laid on a board of its size. A pixel here is under a tenth of a millimetre: wax crayon sits on top of the paint, and brown cardboard shows through both.',
    fact: 'He made it four times: two in paint and two in pastel or crayon. This is the first painted one.',
  },
  light: {
    kicker: 'Raking light',
    title: 'Light from the side',
    text: 'The paint is thin, so there is far less to see than on a Van Gogh: streaks of the brush, the rub of the crayon, and the spilt wax standing up.',
    fact: 'The relief is read from the photograph. Its depth is an estimate.',
  },
};

export const TOUR = [
  {
    id: 'face', at: [0.522, 0.575], radius: 0.45,
    kicker: 'In the middle', title: 'The face',
    text: 'A skull with no hair, no ears and no age. Two rings for eyes, two dots for a nose, one oval for a mouth. The hands press the head so hard that it bends.',
    fact: 'It is mostly bare board: the colour of the skin is the colour of the cardboard.',
  },
  {
    id: 'sky', at: [0.45, 0.16], radius: 0.7,
    kicker: 'Above', title: 'The sky',
    text: 'Red and yellow in long bands, dragged on in one sweep. Munch said the sky turned to blood over the fjord at Kristiania, the city now called Oslo.',
    fact: 'You can find the same curve in the water, the hill and the figure\'s body. Only the bridge is straight.',
  },
  {
    id: 'pencil', at: [0.12, 0.055], radius: 0.28,
    kicker: 'Top left corner', title: 'A line in pencil',
    text: 'Somewhere in this corner, almost invisible, is a pencilled sentence in Norwegian: it can only have been painted by a madman. People took it for graffiti until 2021.',
    fact: 'The museum photographed it in infrared and compared the writing with his letters. It is Munch\'s own hand.',
  },
  {
    id: 'friends', at: [0.065, 0.43], radius: 0.4,
    kicker: 'On the left', title: 'The two friends',
    text: 'Two men in dark coats walk along the bridge. They were with Munch that evening, and they simply walked on. Nobody else hears anything.',
    fact: 'Look behind them: two small boats ride on the yellow water.',
  },
  {
    id: 'wax', at: [0.652, 0.822], radius: 0.22,
    kicker: 'Right of the body', title: 'Candle wax',
    text: 'These white splashes were long thought to be bird droppings, since Munch left his pictures out of doors. In 2016 scientists from Antwerp tested them with X-rays: it is wax, most likely from a candle in his studio.',
    fact: 'Put the light on from the side here.',
  },
  {
    id: 'signature', at: [0.085, 0.978], radius: 0.25,
    kicker: 'Bottom left', title: 'E. Munch 1893',
    text: 'His name and the date, in thin red. On 12 February 1994, the day the Winter Olympics opened, two thieves climbed into the old National Gallery through a window and took this painting. They left a note: thanks for the poor security.',
    fact: 'It was found undamaged three months later, on 7 May, in a hotel by the fjord.',
  },
];
export const SOURCES = 'Photograph: Nasjonalmuseet, Oslo, public domain. The room is the Munch room of the National Museum in Oslo, rebuilt from the museum\'s photograph of it, with most of the paintings that hang round The Scream there (also public domain). Surfaces: Poly Haven, CC0.';

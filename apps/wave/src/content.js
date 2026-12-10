// What the cards say. Positions are fractions of the photograph (0,0 top left), read off it; sources in
// assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Katsushika Hokusai, about 1830 to 1832',
    title: 'The Great Wave',
    text: 'It isn\'t a painting and it isn\'t big. It is a sheet of paper you can hold: 37.9 by 25.7 cm, printed by hand from carved wooden blocks, thousands of times, and sold cheaply. Take it out of its frame with the grip button, or turn it over with the buttons below.',
    fact: 'Its name is "Under the Wave off Kanagawa". It belongs to a set of views of Mount Fuji: find the mountain.',
  },
  print: {
    kicker: 'The sheet',
    title: 'Ink on mulberry paper',
    text: 'This is the Metropolitan Museum\'s impression, photographed by them and laid on a sheet of its size. No two are the same: the colours, the pressure and the wear of the blocks change from one to the next.',
    fact: 'The museum dates it to about 1830 to 1832. It came with the Havemeyer bequest in 1929.',
  },
  back: {
    kicker: 'Turned over',
    title: 'The back of a print',
    text: 'The printer laid damp paper face down on the inked block and rubbed the back with a round pad, the baren. The pressure drives the ink into the paper, so the picture shows through, in reverse.',
    fact: 'This back is an estimate: the museum hasn\'t published a photograph of it.',
  },
  big: {
    kicker: 'Seven times bigger',
    title: 'As big as it feels',
    text: 'Nobody has ever seen it this size: 2.65 metres across. Now you are in the boats. Look up at the claws of foam, and at the mountain under them, as small as it would be from the sea.',
    fact: 'Press the button again to get back to the sheet of paper.',
  },
  light: {
    kicker: 'Raking light',
    title: 'Light from the side',
    text: 'A print has almost no relief: only the paper\'s fibres and the bite of the block.',
    fact: 'The relief is read from the photograph. Its depth is an estimate.',
  },
};

export const TOUR = [
  {
    id: 'claws', at: [0.5, 0.27], radius: 0.2,
    kicker: 'At the top', title: 'The claws',
    text: 'The foam ends in hooks, like the claws of a bird. Under it the wave breaks into flakes of white that could be snow falling on the mountain behind.',
    fact: 'Van Gogh wrote to his brother about this wave: he saw the claws too.',
  },
  {
    id: 'fuji', at: [0.635, 0.66], radius: 0.2,
    kicker: 'In the hollow', title: 'Mount Fuji',
    text: 'The tallest mountain in Japan, 3,776 metres, is the smallest thing here. It is easy to take it for another wave: it has the same shape and the same white top.',
    fact: 'The set is called Thirty-six Views of Mount Fuji. It sold so well that ten more were added.',
  },
  {
    id: 'boats', at: [0.68, 0.87], radius: 0.22,
    kicker: 'Below', title: 'The boats',
    text: 'Three long, narrow boats, the fast kind that brought fresh fish to the market at Edo, now Tokyo. The rowers lie flat over their oars and hold on.',
    fact: 'The second is at the left, under the wave. The third is behind, by the mountain.',
  },
  {
    id: 'blue', at: [0.32, 0.3], radius: 0.18,
    kicker: 'In the wave', title: 'The blue',
    text: 'The strong blue is Prussian blue, a pigment invented in Berlin that had lately become cheap in Japan. The Met\'s tests found it here with traditional indigo.',
    fact: 'In the hollow, pale stripes were printed first and pure Prussian blue laid over them, for two depths of blue.',
  },
  {
    id: 'name', at: [0.06, 0.2], radius: 0.16,
    kicker: 'Top left', title: 'The title and the name',
    text: 'In the box: Thirty-six Views of Mount Fuji, Under the Wave off Kanagawa. Beside it the signature: from the brush of Iitsu, changed from Hokusai. He was about 70, and took a new name every few years.',
    fact: 'Japanese is read from right to left. Try the picture that way round: the boats come first, and the wave hits you.',
  },
];
export const SOURCES = 'Photograph: The Metropolitan Museum of Art, JP1847, CC0, like the two other prints and Ogata Korin\'s screens in the case. The gallery is made after the Met\'s Japanese galleries, not a copy of one room. Surfaces: Poly Haven, CC0.';

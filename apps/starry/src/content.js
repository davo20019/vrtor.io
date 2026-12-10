// What the cards say. Positions are fractions of the photograph (0,0 top left), read off it; sources in
// assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Vincent van Gogh, June 1889',
    title: 'The Starry Night',
    text: 'It is smaller than people expect: 92.1 cm wide, 73.7 cm high. The paint is thick, laid on in strokes you can follow one by one. In the museum you stand behind a crowd. Here, put your face a hand away from it, then light it from the side.',
    fact: 'Van Gogh painted it in the asylum at Saint-Rémy, in the south of France, from the view at his window and from his head.',
  },
  painting: {
    kicker: 'The painted face',
    title: 'Oil on canvas',
    text: 'This is the photograph made with Google\'s gigapixel camera, laid on a canvas of the painting\'s size. A pixel here is about a tenth of a millimetre, so you can see single bristle marks and the weave between them.',
    fact: 'The height of the strokes is read from their light and shade in the photograph: where they are is real, how far they stand up is an estimate.',
  },
  light: {
    kicker: 'Raking light',
    title: 'Light from the side',
    text: 'Conservators light a painting from a low angle to see its surface. The stars turn into ridges, the sky into furrows, and the cypress into a bundle of cords.',
    fact: 'The depth of the relief is an estimate, made from the photograph.',
  },
};

export const TOUR = [
  {
    id: 'star', at: [0.353, 0.53], radius: 0.55,
    kicker: 'Left of the middle', title: 'The morning star',
    text: 'The biggest, whitest star is probably Venus. Van Gogh wrote to his brother that he had watched the country from his window long before sunrise, with nothing in the sky but the morning star, looking very big.',
    fact: 'It really was there: Venus was bright before dawn over Provence in the spring of 1889.',
  },
  {
    id: 'swirl', at: [0.55, 0.36], radius: 0.8,
    kicker: 'In the sky', title: 'The great swirl',
    text: 'Follow one stroke with your eyes. Each is a single loaded brushful, laid beside the next without mixing, so the sky turns the way he moved his hand.',
    fact: 'Press "Light from the side" here: you will see which strokes went on last.',
  },
  {
    id: 'moon', at: [0.915, 0.175], radius: 0.55,
    kicker: 'Top right', title: 'The moon',
    text: 'A crescent, inside a ring as bright as a sun. He put the orange on over the yellow and left the edge rough.',
    fact: 'Van Gogh never painted this at night. He looked at night, and painted by day in a studio downstairs.',
  },
  {
    id: 'cypress', at: [0.215, 0.6], radius: 1.0,
    kicker: 'At the left', title: 'The cypress',
    text: 'It reaches from the bottom edge nearly to the top, and joins the ground to the sky. In the real view the trees were much farther off: he brought one close.',
    fact: 'Look into it: it isn\'t black. It is green, brown and deep red, side by side.',
  },
  {
    id: 'village', at: [0.6, 0.84], radius: 0.6,
    kicker: 'Below', title: 'The village',
    text: 'He couldn\'t see a village from his window. He made this one up, out of other drawings, and gave it lit windows and a thin, sharp spire that reaches over the hills.',
    fact: 'Only a few windows are lit. Can you find them? Each is one or two dabs of yellow.',
  },
  {
    id: 'edge', at: [0.012, 0.42], radius: 0.35,
    kicker: 'The left edge', title: 'Bare canvas',
    text: 'Come right up to the edge. The paint stops, and the beige underneath is the prepared canvas itself. You can find it between the strokes all over the picture.',
    fact: 'He worked fast and wet. Gaps like these are places the brush simply didn\'t reach.',
  },
];
export const SOURCES = 'Photograph: Google Art Project, public domain. The frame and the gallery are rebuilt from photographs taken at MoMA, New York; the painting on the right is Cézanne\'s Pines and Rocks, public domain. Sizes: MoMA. Floor: Poly Haven, CC0.';

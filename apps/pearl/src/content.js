// What the cards say. Positions are fractions of the photograph (0,0 top left), read off it; sources in
// assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Johannes Vermeer, about 1665',
    title: 'Girl with a Pearl Earring',
    text: 'She is small: 44.5 cm high, about the size of a real head and shoulders. In the Mauritshuis a rail keeps you a step and a half away. Here you are inside the rail. Come as close as you like, and she keeps looking at you.',
    fact: 'Nobody knows who she was. This isn\'t a portrait but a tronie: a Dutch study of a face and a costume.',
  },
  painting: {
    kicker: 'The painted face',
    title: 'Oil on canvas',
    text: 'A photograph of the painting at 12,000 by 14,500 pixels, laid on a canvas of its size: a pixel is three hundredths of a millimetre. The fine net of cracks is the paint\'s own, 350 years old.',
    fact: 'She was sold in The Hague in 1881 for two guilders and thirty cents, dirty and unrecognised. Her buyer left her to the museum.',
  },
  light: {
    kicker: 'Raking light',
    title: 'Light from the side',
    text: 'Conservators light a painting from a low angle to see its surface. Vermeer\'s is almost flat: thin, smooth layers, and then a few thick touches of white where the light catches.',
    fact: 'The depth of the relief is an estimate, made from the photograph.',
  },
};

export const TOUR = [
  {
    id: 'eyes', at: [0.4, 0.385], radius: 0.28,
    kicker: 'Her look', title: 'The eyes',
    text: 'She has just turned round. Each eye has one small dab of white for the window\'s light. She seems to have no eyelashes, but she does: scientists found them in 2018, with X-rays and close photographs.',
    fact: 'Move to the left, then to the right. She goes on looking at you.',
  },
  {
    id: 'pearl', at: [0.617, 0.545], radius: 0.16,
    kicker: 'At her ear', title: 'The pearl that isn\'t there',
    text: 'Look hard: there is no hook, no loop and no outline. It is one thick touch of white at the top and a soft grey smear below, where her collar is reflected. Your eye makes the pearl.',
    fact: 'A pearl that big would have cost a fortune. If there was one, it was probably glass.',
  },
  {
    id: 'mouth', at: [0.385, 0.53], radius: 0.18,
    kicker: 'Her lips', title: 'A dot of light',
    text: 'Her lips are parted and wet. At the corner there is a tiny pink dot that joins the upper lip to the lower. It came to light in 1994, when old varnish and retouching were cleaned off.',
    fact: 'Vermeer didn\'t draw a line for the nose either: its side is one colour with the cheek.',
  },
  {
    id: 'blue', at: [0.52, 0.29], radius: 0.28,
    kicker: 'The headscarf', title: 'Blue from Afghanistan',
    text: 'This blue is ultramarine, ground from lapis lazuli that was mined in Afghanistan and carried to Delft. It was worth more than gold, and Vermeer used it freely.',
    fact: 'No one in Delft dressed like this. It was costume, kept in the studio.',
  },
  {
    id: 'dark', at: [0.14, 0.2], radius: 0.35,
    kicker: 'Behind her', title: 'A lost green curtain',
    text: 'The background was never meant to be black. Vermeer painted a green curtain, hanging in folds. Its glaze has faded and darkened until nothing can be seen of it.',
    fact: 'The research of 2018 found the folds, at the top right, with instruments that see below the paint.',
  },
  {
    id: 'jacket', at: [0.52, 0.78], radius: 0.4,
    kicker: 'Below', title: 'Quick and rough',
    text: 'Far from her face he worked fast. The jacket is broad strokes of yellow and brown, put on thinly, and the white collar is a single loaded brushful.',
    fact: 'He changed his mind on the way: the ear, the top of the scarf and the back of her neck were all moved.',
  },
];
export const SOURCES = 'Photograph of the painting: public domain. The room follows photographs of Room 15 of the Mauritshuis by Zairon, CC BY-SA 4.0; the silk\'s pattern and the frames are taken from them. Other paintings: Mauritshuis, public domain. Textures: Poly Haven, CC0.';

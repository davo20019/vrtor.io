// What the cards say. Positions are fractions of the photograph (0,0 top left), read off it; sources in
// assets-src/art/spec.md.
export const ABOUT = {
  intro: {
    kicker: 'Leonardo da Vinci, about 1495 to 1498',
    title: 'The Last Supper',
    text: 'You are in the dining hall of a convent in Milan. The friars ate here, at tables along the walls, facing this one: a supper 8.8 metres wide, its floor above their heads. Leonardo painted the moment after Christ says: one of you will betray me.',
    fact: 'The real one lets in a small group at a time, for fifteen minutes. Stay as long as you like.',
  },
  painting: {
    kicker: 'On the wall',
    title: 'Why it is so worn',
    text: 'Leonardo wouldn\'t paint fast on wet plaster, the way that lasts. He worked slowly on a dry wall, and it began to flake while he was alive. The last restoration took 21 years, to 1999; its team found about a sixth of the surface gone for good.',
    fact: 'What you see is a photograph taken after that restoration, at the wall\'s real size. A pixel covers just under a millimetre.',
  },
  high: {
    kicker: '4.6 metres up',
    title: 'Leonardo\'s viewpoint',
    text: 'The lines of the painted ceiling and walls all run to one point: Christ\'s right temple. For the room in the picture to continue the room you are in, your eye has to be as high as his. From the floor it never is. From here it is.',
    fact: 'A nail hole was found at that point: he is thought to have stretched strings from it to draw the lines.',
  },
};

export const TOUR = [
  {
    id: 'christ', at: [0.505, 0.55], radius: 3.6,
    kicker: 'At the centre', title: 'Christ',
    text: 'He has just spoken, and he is the only calm one. His body makes a triangle, the window behind stands in for a halo, and every line in the room leads to his head.',
    fact: 'His right hand and Judas\'s left reach for the same dish.',
  },
  {
    id: 'judas', at: [0.30, 0.595], radius: 3,
    kicker: 'Third from Christ, on the left', title: 'Judas',
    text: 'In older Last Suppers he sits alone on the near side of the table. Leonardo put him among the others, and gave him away by shadow: he leans back, his face is the darkest, and he grips a purse.',
    fact: 'The white-bearded man pushing past behind him is Peter.',
  },
  {
    id: 'knife', at: [0.25, 0.655], radius: 1.8,
    kicker: 'Behind Judas', title: 'Peter\'s knife',
    text: 'A hand with a knife comes out behind Judas\'s back, and at first it seems to belong to nobody. It is Peter\'s, his wrist bent against his hip. Hours later he will draw a blade to defend Christ.',
    fact: 'It is the only weapon in the room.',
  },
  {
    id: 'thomas', at: [0.585, 0.53], radius: 2.2,
    kicker: 'Just right of Christ', title: 'Thomas\'s finger',
    text: 'The raised finger is Thomas, the one who will doubt. After the Resurrection he asks to put that finger in Christ\'s wounds.',
    fact: 'The twelve are in four groups of three, and each group tells one reaction: fear, anger, doubt, disbelief.',
  },
  {
    id: 'table', at: [0.62, 0.7], radius: 2,
    kicker: 'On the cloth', title: 'The table',
    text: 'Bread rolls, glasses of wine, fruit, pewter plates that catch the colour of the robes beside them. The cloth has fold lines pressed into it, like the friars\' own.',
    fact: 'Two of the dishes hold fish.',
  },
  {
    id: 'door', at: [0.5, 0.9], radius: 4.2,
    kicker: 'Below the table', title: 'The door',
    text: 'In 1652 the friars cut a doorway through the wall, and through Christ\'s feet. It was later walled up, but the feet are lost.',
    fact: 'Old copies show them: side by side, under the table.',
  },
  {
    id: 'war', at: [0.5, -0.12], radius: 7.5,
    kicker: 'All round you', title: 'August 1943',
    text: 'An Allied bomb brought down this hall\'s roof and one of its long walls. The painting, behind sandbags and scaffolding, stayed standing in the open air. The vault over you was rebuilt after the war.',
    fact: 'Above the painting are the arms of Ludovico Sforza, Duke of Milan, who paid for it. Turn round: the far wall is Montorfano\'s Crucifixion, of 1495.',
  },
];
export const SOURCES = 'Photographs: Wikimedia Commons, public domain; left wall by Wolfgang Moroder, CC BY-SA 3.0. Sizes: Cenacolo Vinciano, Britannica. The vault\'s heights are estimates.';

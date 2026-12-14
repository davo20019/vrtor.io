// The crossing, stop by stop, and the Gospel words shown at their moments. Text: World English Bible (public
// domain, ebible.org), Mark 4:35-41 with Matthew 8:23-27 and Luke 8:22-25. Nothing is spoken.
//
// Where: Capernaum's harbour to Kursi's, 8.6 to 9.3 km on a bearing of about 131 deg (lake.md, storm.md). The stops
// on the water are along that line. In the storm the boat runs before the easterly, its stern to the wind: the
// texts don't say which way it was heading; this is a choice (spec.md), and it keeps Jesus facing away from you
// when he stands to rebuke the wind.

export const ROUTE = { from: [32.8811, 35.5750], to: [32.8280, 35.6430] };

/** Stops. `sun` (deg above the horizon), `sea` targets, `gear`, `captions`: [seconds after arriving, reference, words]. */
export const STOPS = [
  {
    key: 'harbour', label: 'Capernaum harbour', title: 'Capernaum, evening',
    body: 'Capernaum\'s shore at sunset. Jesus has taught from this boat all day. Now he says: let\'s cross to the other side, about 9 km over the lake to the south-east.',
    fact: 'The boat is the one found in the mud at Ginosar in 1986, of his time, rebuilt from its lines: 8.8 m long, cedar planks on oak frames, pitched inside and out.',
    sun: 5.5, haze: 0, breeze: 0.35, storm: 0, lamps: 0.25,
    gear: { sail: 'brailed', oars: 'shipped' },
    captions: [[1.5, 'Mark 4:35', 'On that day, when evening had come, he said to them, “Let’s go over to the other side.”'],
      [10, 'Mark 4:36', 'Leaving the multitude, they took him with them, even as he was, in the boat. Other small boats were also with him.']],
  },
  {
    key: 'dusk', label: 'On the lake at dusk', title: 'On the lake at dusk',
    body: 'The westerly that blows every afternoon is dying. The sail is set, and he sleeps in the stern, his head on a sandbag kept there as ballast. Other boats are crossing too.',
    fact: 'Behind you the sun has set over the hills of Galilee; ahead the Golan still holds the last light.',
    sun: -1.5, haze: 0, breeze: 0.55, storm: 0, lamps: 0.7, along: 0.2, heading: 131,
    gear: { sail: 'set', oars: 'shipped', heel: -0.05, brace: 0.22 },
    captions: [[1.5, 'Luke 8:23', 'But as they sailed, he fell asleep.'],
      [9, 'Mark 4:38', 'He himself was in the stern, asleep on the cushion;']],
  },
  {
    key: 'storm', label: 'The storm', title: 'The storm',
    body: 'Wind falls on the lake from the Golan heights: the sharkia, a dry easterly that can rise in minutes. Short, steep waves about a metre high break into the boat. They take in the sail, run before the wind, row and bail.',
    fact: 'Here the sea builds in seconds; a real one takes most of an hour.',
    sun: -4.5, haze: 0.55, breeze: 0, storm: 1, lamps: 1, along: 0.48, heading: 262,
    gear: { sail: 'brailed', oars: 'row' },
    captions: [[3, 'Luke 8:23', 'A wind storm came down on the lake, and they were taking on dangerous amounts of water.'],
      [15, 'Mark 4:37', 'A big wind storm arose, and the waves beat into the boat, so much that the boat was already filled.'],
      [27, 'Matthew 8:24', 'Behold, a violent storm came up on the sea, so much that the boat was covered with the waves; but he was asleep.'],
      [39, 'Mark 4:38', 'And they woke him up and asked him, “Teacher, don’t you care that we are dying?”']],
  },
  {
    key: 'calm', label: 'The great calm', title: 'A great calm',
    body: 'He stands and speaks to the wind and the sea, and both stop. On this lake waves run on for half an hour after a wind drops: here the water goes still at once.',
    fact: 'Then the question the story leaves you with: who is this?',
    sun: -6, haze: 0.08, breeze: 0, storm: 0, lamps: 1, along: 0.48, heading: 262, calmAfter: 5.5,
    gear: { sail: 'brailed', oars: 'out' },
    captions: [[1.0, 'Mark 4:39', 'He awoke and rebuked the wind, and said to the sea, “Peace! Be still!”'],
      [8, 'Mark 4:39', 'The wind ceased and there was a great calm.'],
      [17, 'Mark 4:40', 'He said to them, “Why are you so afraid? How is it that you have no faith?”'],
      [27, 'Mark 4:41', 'They were greatly afraid and said to one another, “Who then is this, that even the wind and the sea obey him?”']],
  },
  {
    key: 'arbel', label: 'The lake from Mount Arbel', title: 'The lake from Mount Arbel',
    body: 'From the top of the Arbel cliff, 390 m above the water. Magdala lies below, Capernaum on the north shore. Across the lake rise the Golan heights, Hippos on its hill; Tiberias, ten years old, to the south.',
    fact: 'The crossing ran from Capernaum to Kursi, at the foot of the Golan opposite.',
    sun: 6.5, haze: 0, breeze: 0.4, storm: 0, lamps: 0, along: 0.2, heading: 131,
    gear: { sail: 'set', oars: 'shipped', brace: 0.22 },
    captions: [],
  },
];

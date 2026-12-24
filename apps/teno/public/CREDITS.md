# Tenochtitlan, 8 November 1519 (/teno): sources

Built by `assets-src/teno/prepare_terrain.py`, `prepare_people.py`, `prepare_horse.py` and `prepare_sound.py`, and in
`src/`. Accessed December 2026.

| What | Source | Licence |
| --- | --- | --- |
| The valley's ground (`site/far*`, `site/near*`) | Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA | Copernicus DEM licence (free use with this notice) |
| Lake levels and shores | Reconstructed here: the DEM with today's buildings taken off, flooded to the level of the shore towns the chronicles name (Iztapalapa, Mexicaltzinco, Coyoacán, Tlacopan, Azcapotzalco, Tepeyac); Chalco-Xochimilco 2.5 m and Xaltocan-Zumpango 3 m higher (Orozco y Berra 1862) | Made here |
| Templo Mayor: base 84 x 77.2 m, about 30 m to the top platform, 113 steps, four bodies, two shrines; its turn of 5.6 to 5.9° from east-west | López Luján 2001 and 2017; López Austin and López Luján 2017; Tapia and Torquemada (steps); Ignacio Marquina's reconstruction (bodies); Šprajc 2000 (orientation) | Facts from the publications |
| Sacred precinct: Ehecatl's round temple, the Huei Tzompantli, the ballcourt, the calmecac, Tezcatlipoca's temple, the Cuauhxicalco, the Eagle House; the palaces of Moctezuma and Axayacatl | Places and sizes from the Proyecto Templo Mayor's excavations (INAH) as published by López Austin and López Luján 2017; the palaces under today's Monte de Piedad and Palacio Nacional | Facts from the publications |
| The island's outline; the Huitzillan meeting place; Xoloc | The old shore, followed today by Calzada de la Ronda, San Antonio Abad, Bucareli and Congreso de la Unión; the plaque at Pino Suárez and República de El Salvador; Sahagún, Book 12, ch. 16; Xoloc placed at Acachinanco (others put it at San Antonio Abad) | Facts |
| The people's bodies, skin, eyes, brows and hair (`people/*`) | MakeHuman system assets (base mesh, proxies male1591 and female1605, skins, eyes, eyebrows, hair), made through MPFB 2.0.18 in Blender; MPFB's code is GPL and is not shipped | CC0 |
| How the people walk, stand, ride and paddle (`people/*.vat.gz`) | Carnegie Mellon University Motion Capture Database, subjects 35, 77 and 79, in the BVH conversion by B. Hahne (cgspeed). "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." | Free to use (CMU's terms) |
| The horses (`people/horse.*`) | "The horse" by Carlos Villalba (sketchfab.com/carlosvillalba), sketchfab.com/3d-models/the-horse-1483a55c785d4379a25441681153cfce; scaled to 1.50 m at the withers, its lifted fore leg replaced by a mirror of the other, given a skeleton, saddle cloth and a walk here | CC BY 4.0 |
| Words on the card | Bernal Díaz del Castillo, *The True History of the Conquest of New Spain*, tr. A. P. Maudslay (1908 to 1916); Hernán Cortés, Second Letter, tr. F. A. MacNutt (1908); Bernardino de Sahagún, Florentine Codex, Book 12, Spanish text, translated here | Public domain |

The houses follow the descriptions of flat-roofed, whitewashed adobe and stone houses on stone footings with patios,
parapets and roof gardens (Cortés, Second Letter; the Anonymous Conqueror; Díaz); the palaces' courts and colonnades the
same; the shrines' stepped merlons and painted friezes the Templo Mayor excavations and the Florentine Codex; the
market's sections by trade Díaz (ch. 92) and Cortés. The lords at the meeting are barefoot and Moctezuma alone shod
(Cortés); their gold ear spools and lip plugs after the Codex Mendoza and Sahagún, Book 8. The canal beside the street
into the city follows Cortés, who describes the main streets as half earth and half canal; the people watching from roofs and canoes
the Florentine Codex, Book 12, and Cortés; the arcades round Tlatelolco's market Cortés, its cooked food
and fires Sahagún, Book 10. The flowers and garlands at the meeting the Florentine Codex, Book 12, ch. 16 (which
flowers is not said; their colours here are marigold, plumeria and magnolia); the swept street Díaz (the lords swept
the ground before Moctezuma and laid cloths on it). Cortés's sixty thousand people a day is his estimate; about twenty thousand are drawn.

Made here, from nothing: the houses and their plans, the canal grid, the calpolli temples' places, the towns round
the lake, the chinampas and willows, the bridges' places along the causeway, the fort at Xoloc, the dike's height,
Tlatelolco's temple (drawn as a smaller twin of Tenochtitlan's: its last stage's size is not known), the market's stalls and the goods on them, the palaces' plans,
the colours of the shrines (after the codices: Tlaloc's blue and white, Huitzilopochtli's red and white), the people's
clothes and arms (after the Florentine Codex, the Codex Mendoza, the Lienzo de Tlaxcala and Anawalt's *Indian Clothing
Before Cortés*), the canoes, reeds, smoke, mist and the volcanoes' snowline, the street canal's width and coping, the
baskets the flowers are in, the husks on the street, the chipped plaster and stains on the walls, the far crowds' painted cards and the numbers of people. The people are not portraits.

## Sound (`sound/*`)

Recordings from freesound.org (numbers are freesound.org/s/<n>), cut, filtered, looped and levelled by
`assets-src/teno/prepare_sound.py`.

| Recording | Author | Licence |
| --- | --- | --- |
| 614299 gentle waves on a lake | TheFlyFishingFilmmaker | CC0 |
| 67884 lake waves | Benboncan | CC BY 4.0 |
| 640254 crowd murmur | gecop | CC0 |
| 746444 mumbling crowd | imagefilm.berlin | CC BY 4.0 |
| 623802 great-tailed grackles, Ixtapa, Mexico | fredrummer | CC0 |
| 416038 ducks and geese at a lake | Kinoton | CC0 |
| 27816 wind | dobroide | CC BY 4.0 |
| 249707 paddles on calm water | brunoboselli | CC0 |
| 437103 a horse walking | craigsmith | CC0 |
| 369538 two horses passing at a walk | YleArkisto | CC BY 4.0 |
| 233345 horses | Ornery | CC0 |
| 511503 walking in armour | fabian13cz | CC0 |
| 480453 walking | craigsmith | CC0 |
| 54545 distant dog | Heigh-hoo | CC0 |

Great-tailed grackles were brought to the city from the Gulf coast in Ahuitzotl's reign, 1486 to 1502 (Sahagún,
Book 11; Haemig 2012). No music, drums or conch shells are heard: none is recorded for that morning.

Trees, grass, ground, stones, floors and weathering shared with other places: `packages/nature/CREDITS.md` (Poly Haven and ambientCG, CC0).

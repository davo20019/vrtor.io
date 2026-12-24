# Jerusalem, the last week (/jerusalem): sources

Built by `assets-src/jerusalem/prepare_terrain.py`, `prepare_textures.py`, `sky_ephemeris.py`, `prepare_sound.py`,
`rocks.py`, `olive_leaves.py`, `tomb.py`, `scarp.py`, `bier.py` and `copy_people.py`, and in `src/`. Accessed December 2026.

| What | Source | Licence |
| --- | --- | --- |
| The land (`site/far*`, `site/near*`), brought back to first-century levels where digs give them | Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA | Copernicus DEM licence (free use with this credit) |
| Outlines and places: the Temple Mount's walls, gates, churches, pools, streets | © OpenStreetMap contributors | ODbL 1.0 |
| Sun, moon, planets and the eclipse of 3 April AD 33 (`site/sky.json`) | JPL planetary ephemeris DE422 (NASA/JPL), computed with Skyfield | Public domain (US government work) |
| Stars | Hipparcos catalogue (ESA 1997), via HEASARC | Free use with credit |
| `tex/*` stone, rubble, plaster, rock, ground, soil, bark, wood (graded and redrawn here; the ashlar and paving patterns are drawn here) | Poly Haven: rock_boulder_dry, stone_wall, rock_surface, rocky_terrain_02, dry_ground_rocks, bark_willow, old_planks_02, white_plaster_rough_01, sparse_grass | CC0 |
| `models/rocks.glb`, `tex/rockA_*`, `tex/rockB_*` limestone rocks (decimated, their colour turned to the hills' limestone by `rocks.py`) | Poly Haven: boulder_01 (Rico Cilliers), rock_09 (Jenelle van Heerden) | CC0 |
| The Bible passages on the cards | World English Bible | Public domain |
| The warning on the Temple balustrade (Greek text) | The stone found by Clermont-Ganneau in 1871 (Istanbul Archaeology Museums) | Public domain text; lettering drawn here |
| `people/*` the people, the donkey and its colt, the sheep, the dove cages | Built in the VRtor people pipeline from Microsoft Rocketbox avatars (copied by `copy_people.py`) | MIT |
| `draco/*` Draco mesh decoder | Google Draco | Apache 2.0 |
| `ktx2/*` texture decoder | Babylon.js KTX2 decoder, Basis Universal transcoder (Binomial), Zstandard decoder (Meta); see `ktx2/README.md` | Apache 2.0; zstd BSD |

Measurements, not shipped files: Charles Warren and Claude Conder, *Survey of Western Palestine: Jerusalem* (1884);
the Mishnah, tractate *Middot*; Josephus, *Jewish War* 5 and *Antiquities* 15; Leen Ritmeyer, *The Quest* (2006);
Benjamin Mazar and Eilat Mazar's Ophel excavations; Ronny Reich, Eli Shukron and Nahshon Szanton on the Pool of
Siloam and the stepped street; Amos Kloner and Boaz Zissu on rolling-stone tombs; Shimon Gibson and Joan Taylor,
and Virgilio Corbo, on the quarry under the Church of the Holy Sepulchre; Frankie Snyder and Gabriel Barkay with Zachi
Dvira (Temple Mount Sifting Project) on the opus sectile floors; Nahman Avigad on the Herodian Quarter's houses and
wall paintings; Yizhar Hirschfeld on the courtyard house; Joan Taylor on the Gethsemane cave.

Made here, from nothing: the houses of the Upper and Lower City, the palace's halls, the upper room and its painted
walls, couches and lamps, the cedar coffers and the opus sectile pattern, the hewn-rock texture and the tomb's chamber
(`models/tomb.glb`), the quarry face, forecourt and rolling stone round it (`models/scarp.glb`, its weathered rock
from the Poly Haven scans above), the bier and the body wrapped in its sheet (`models/bier.glb`, a cloth simulation
in Blender), the spice jars, the golden vine, the pools' water, the olive trees and their leaf sprays and far pictures (`tex/olive_leaf.png`, `tex/olive_far.png`),
date palms, grass and flowers, the gilt plates' hammered texture, the gardens and terraces, the tables, scales, pens, lamps and mantles, the
burial linen (a cloth simulation in Blender), and the plain stand-ins for poses the people pipeline has not built yet.

## Sound (`sound/*`)

Recordings from freesound.org (numbers are freesound.org/s/<n>), cut, looped and levelled here.

| Recording | Author | Licence |
| --- | --- | --- |
| 406381 crowd murmur outdoors | kyles | CC0 |
| 253069 crowd walla | JonnyThePonny | CC0 |
| 773571 sheep flock with bells | yiorgis | CC0 |
| 779917 sheep | felix.blume | CC0 |
| 543501 turtle dove | naturenotesuk | CC0 |
| 489580 rock dove cooing | leonseptavaux | CC BY 4.0 |
| 37873 night wind | philippe b | CC0 |
| 853993 wind in trees at night | fran_marenco | CC0 |
| 467127 crickets at night | dobroide | CC BY 4.0 |
| 162215 crickets | surrey_film | CC0 |
| 185505 dawn chorus | dobroide | CC BY 4.0 |
| 811375 footsteps on stone | Sadiquecat | CC0 |
| 60612 footsteps on gravel | dobroide | CC BY 4.0 |
| 246406 donkeys braying | felix.blume | CC0 |
| 223368 shofar | Sauron974 | CC0 |

Trees, grass, ground, stones, floors and weathering shared with other places: `packages/nature/CREDITS.md` (Poly Haven and ambientCG, CC0).

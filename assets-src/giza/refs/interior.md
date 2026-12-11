# The inside, as stone and light

How the inside of the pyramid is drawn: what was measured, what was read off photographs, and what is a guess. Sizes
and places of the rooms are in `survey.md`, `gallery-kings.md`, `entrance.md` and `above-kings.md`.

## Rebuilding it

    uv run --with numpy --with pillow python -I assets-src/giza/interior_textures.py    # tex/in_*.jpg
    uv run --with numpy --with pillow python -I assets-src/giza/interior_marks.py       # tex/in_marks.png
    node --import ./assets-src/giza/interior/nobabylon.mjs assets-src/giza/interior/bake.mjs   # tex/in_model.bin, 1 to 2 min

`interior/mesh.mjs` lays blocks with worn edges, joints, broken rock and rails; `interior/build.mjs` builds each room
with it from `apps/giza/src/survey.js` and `interior-layout.js`; `interior/bake.mjs` lights it and packs it. `--draft`
bakes in seconds, `--list` counts triangles. Change a lamp in `interior-layout.js`, or anything in the builder, and
bake again.

## Masonry

| What | From | Standing |
|---|---|---|
| Gallery, lowest course: every upright joint on both walls | Smyth, *Life and Work* II, pp. 76-77 (`measured.js`, GALLERY_JOINTS) | measured |
| Gallery: joints square to the slope | Smyth II, p. 75 | measured |
| Gallery: the level joint half-way up the lowest wall, 1.43 m | photographs | estimated |
| Gallery: joints in the laps, and where the laps' edges are broken | runs of 1.3 to 2.7 m, as photographs | estimated |
| Gallery: the ramps' holes; the stones let in over them | Smyth; 0.457 x 0.330 m (Petrie, Maragioglio and Rinaldi) | measured |
| Gallery: roof slabs, their slope and overlap; the groove on the third lap | Petrie §46 | measured |
| Gallery: the broken stone over the doorway at the top, on the west | photographs | estimated |
| King's Chamber: every wall joint, and the roof beams, each askew | Petrie's and Smyth's plates (`measured.js`) | measured |
| King's Chamber: the beams' cracks near the south wall | Petrie §51 says all nine; their lines drawn | estimated |
| King's Chamber: floor slabs | photographs | estimated |
| Coffer: sizes, the west side cut down 1.7 in | Petrie §58-59 | measured |
| Coffer: the broken south-east corner, 0.36 m deep, 0.75 by 1.15 m along the sides | Kheops Kings tomb, S10.08 Gizeh 9620, Chambre-roi | estimated |
| Loose granite block by the coffer, about 0.9 m | photographs of 1984 | estimated |
| Antechamber: wainscots, leaf and its boss, slots, south wall's four grooves | Petrie Pl. xii; spacing of slots | measured; estimated |
| Queen's Chamber: course heights, niche | Petrie §41-43 | measured |
| Queen's Chamber: joints, roof slabs six a side | | estimated |
| Passages: joints | | estimated |
| Tunnel and the hacked foot of the ascending passage: line and size | `entrance.md` | measured at its ends |
| Tunnel: every ledge and broken face | in the manner of photographs | invented |
| Subterranean chamber: size, roof, pit | Petrie §37 | measured |
| Subterranean chamber: the western mass, its trenches | Petrie §37, Edgar's photographs | estimated |
| Campbell's chamber: size, gable, level of the beams | `above-kings.md` | measured |
| Campbell's chamber: eleven slabs a side | Vyse I, p. 277 | measured; their widths estimated |
| Campbell's chamber: each beam's hump, within the 2024 survey's range | | estimated |
| North Face Corridor: 2.02 by 2.18 m, 9.06 m long, gabled | Procureur et al. 2023, Elkarmoty et al. 2023 | measured |
| North Face Corridor: the blocks; the gable springing at 1.22 m | the endoscope's pictures | estimated |

## The painted marks

In Campbell's chamber the gang's name "Friends of Khufu", with the king's cartouche, stands on a slab of the south
side of the roof, on its side as the slab was when it was painted. The signs are from Reisner's drawing of the gangs'
names (public domain). Which slab, its size and its turn are estimated. The levelling line with its triangle on the
north side is of the kind the masons left all over these chambers; its place is made up.

## Colours

Read from flash photographs, whose light is near neutral, averaged over patches of clean stone, then set by eye
against the photographs in the page. sRGB:

| Stone | Photographs read | In the model |
|---|---|---|
| Gallery, lower wall | 168,146,129; 141,119,104 | 152,130,107 |
| Gallery, laps | 203,194,185; 171,156,144 | 190,174,154 |
| Gallery, ramps | 174,166,158 | 166,156,142 |
| Ascending passage | 199,186,169 | 186,172,152 |
| Tunnel | 175,158,143; 199,188,176 | 194,182,165 |
| King's Chamber, walls | 61,50,46; 73,64,61 (underexposed) | 88,76,69 |
| Coffer | 70,59,56; 89,75,75: some 1.2 to 1.5 times its walls | 120,99,84 |
| King's Chamber, floor | 151,148,139 | 138,130,119 |
| Granite plugs | 155,143,130 | 120,102,92 |

## Light

Today's lamps, low along the ramps and floors, each a warm white (about 3000 K) floodlight throwing its light up the
wall, as in the photographs; which ramp and how far apart is estimated. `bake.mjs` traces each lamp to every vertex,
with shadows, and three bounces on from stone to stone, and keeps the way most of the light comes from, so the stone's
grain can catch it. A faint even light stands for what it does not trace. The torch is a point light at the hand with
no shadows but the corners' own (ambient occlusion).

## Photographs looked at (none shipped)

Wikimedia Commons: Jon Bodsworth (Grande-galerie, Embranchement-grande-galerie, Ascendant-, Descendant-, Herses-,
Chambre-roi-, Bloc-bouchon-grande-pyramide, Blocs-bouchons1 and 2, Al-mamoun-tunnel 1 and 2, Reine-niche, Cheops
pyramid 05), Gary Todd (Giza Great Pyramid of Khufu 9793848546, 9793885174), Mike McBey (four of 1984), Ovedc
(Interior of the Great Pyramid 01 to 10), Popo le Chien (Kheops Kings tomb, Kheops galerie ascendante), Andrew Currie
(Khufu Pyramid, King's Chamber), J. and M. Edgar 1909 (18, 19, 22, 24, 28, 30, 46), Goodyear and Hawkes (S10.08 Gizeh
9620), Jean-Pierre Houdin (sous les chevrons de Khéops); drawings by Vyse and Perring and by Lepsius.

# Khufu's ship

The royal barque found in 1954 in a sealed pit by the south face of the Great Pyramid, rebuilt by Hag Ahmed Youssef
and shown in the Grand Egyptian Museum since 2021. `apps/giza/src/ship.js` builds it in the browser; nothing is
downloaded but the textures. Frame in the code: `s` metres aft of the stem post's foot, `h` metres above the flat of
the bottom, `a` metres to starboard.

## Sources

- **A&M** Abubakr and Mustafa 1971, "The Funerary Boat of Khufu", Beiträge Bf 12: measured on the finished ship, 1970.
- **J** Jenkins 1980, *The Boat Beneath the Pyramid*: text and plates.
- **W** Waterhouse 1983, for the Institute of Nautical Archaeology (INA): timber sizes and positions along the ship.
- **O** INA's table of offsets, taken off Hag Ahmed's own scale model (unit 0.786 m, beam 7.5 units).
- **P** measured here: 23 visitors' photographs of the ship in its old museum, solved together into cameras and points
  (structure from motion, pycolmap), scaled so that the ship is 43.4 m long. Good to about 0.15 m.

## Sizes

| What | Built | Source |
|---|---|---|
| length over all | 43.42 m | J 43.4 (A&M 42.32, others 43.6) |
| greatest beam | 5.90 m, at s = 22.9 | J 5.9; A&M 5.66 at deck level, 22.45 m aft |
| stem's top above the bottom | 6.82 m | A&M 6.82; P agrees |
| stern flower's top | 7.76 m | A&M 7.50; P 7.55 to 7.8 |
| depth amidships | 1.81 m | A&M 1.78 to the deck |
| sheer and bottom along the ship | curves | P where a point was found (s = 4.2, 9.4, 23, 32, 40), A&M amidships, O for the shape between. O and Landström's drawing have less rocker than the photographs; the photographs win |
| half-breadths, flat bottom | curves | O, scaled to the beam |
| planks: five rows a side, hooked scarfs | 3, 2, 1, 2, 3 planks | A&M; the scarfs' places and shape estimated from photographs |
| bow and stern sleeves, curved battens | s = 4.2, 38.5; battens s = 5.0, 37.95 | P, photographs |
| stem post | 2.6 m, 0.54 m deep at its foot, 0.4 m flower | P; W 0.44 m |
| stern post (the stalk) | leaves the head at s = 42.5, flower at 39.85 | P for the flower; the rest from one solved photograph, estimated |
| side girders | 0.11 x 0.28 m, s = 9.3 to 34.2, 0.52 / 0.59 / 0.46 m inside the sheer | W 0.11 x 0.26, 9.2 to 32; A&M 0.52 / 0.59 / 0.48; P for both ends |
| deck beams | 0.115 m square, 48 | A&M 0.10 to 0.12 m, 16 + 1 + 32 |
| cabin | 9.0 m, s = 23.15 to 32.15 (9.15 m over its beams); 4.14 to 2.62 m wide; 2.50 to 2.17 m high | A&M 9.10; 4.14 and 2.75; 2.50 and 2.17; W and P for where it is. Its aft width is 0.13 m under A&M's: the girders leave no more |
| antechamber | 2.0 m | A&M |
| panels | 5 a side, 1 at each end | J |
| palm columns inside | 3 | A&M; spacing estimated |
| columns round the cabin | 18 a side | A&M, J |
| frame over the foredeck | 6 pairs, s = 10.2 to 21.2 | W 10.4 to 21.2 |
| bow canopy | 2.16 m + overhang, 1.7 m high, 5 columns a side | A&M 2.20 x 1.78; J 10 poles; P for where it is |
| rowing oars | 6.58, 7.1, 7.6, 8.0, 8.35 m | A&M gives the shortest and the longest; those between, and the order, estimated |
| steering oars | 6.67 and 6.81 m | A&M |
| gangplank | 1.84 x 2.08 m, starboard, just ahead of the cabin | A&M; J for its place |

## Estimated

- **Draught**: 1.05 m (the root's origin is 1.05 m above the bottom). A&M's greatest is 1.48; hull weight alone, 38.5 t,
  gives about 0.98 (W), and J puts the ship at 45 t.
- **Oars**: as the museum hangs them, crossed and lashed. At this draught the rowing blades' tips are about 0.7 m under.
- **Doors**: their places from photographs (front to port of the middle, back to starboard); the inner one is a guess,
  and so are the leaves, standing open.
- The inside of the cabin beyond the three columns and the ridge beam, the deck's joints, every lashing, the hold.
- Not built: the keel planks' own scarfs, the V-shaped joints of the bow and stern pieces, the planks' stitch holes
  (they are inside), the frames and stanchions under the deck, the mooring posts, the cabin's door bolts.

## Materials (shipped, in apps/giza/public/tex, graded by textures.py)

| Map | Source | Licence |
|---|---|---|
| ship_wood_* | ambientCG, "Wood 063" (Wood063), https://ambientcg.com/view?id=Wood063, with knots from "Wood 073" (Wood073), https://ambientcg.com/view?id=Wood073 | CC0 |
| ship_rope_* | ambientCG, "Rope 001" (Rope001), https://ambientcg.com/view?id=Rope001 | CC0 |

The cedar's colour is set by eye to the photographs, between the old museum's dark brown and the new one's red.

## Reviewed against (not shipped)

Solved cameras, model and photograph side by side: Wikimedia Commons, "Giseh Sonnenbarke 02", "05" and "07" (Olaf Tausch,
CC BY 3.0), "By ovedc - Khufu ship - 09" and "12" (Ovedc, CC BY-SA 4.0). By eye: "43 Meter lang und 6 Meter breit ist
das Khufu-Schiff im Großen Ägyptischen Museum" 04, 10 and 12 (Holger Uwe Schmitt, CC BY-SA 4.0), "Grand Egyptian
Museum - Khufu ship" (Alena Belova, CC BY-SA 4.0).

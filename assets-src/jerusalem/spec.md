# Jerusalem, the last week (/jerusalem): build spec

Passover week, spring AD 33, in seven stops: Palm Sunday on the Mount of Olives, the Temple's outer court, the Pool
of Siloam, the upper room, Gethsemane, the burial at Golgotha, Sunday dawn in the tomb. Captions are the World English
Bible; there is no voice. Jesus has no face (the people pipeline builds him with no head geometry in the hood), and a
visitor walking in front of him makes him vanish (`people.js`, within 75 degrees of where he faces, 80 m).

Labels below: **measured** (a survey or excavation gives the number), **text** (Josephus or the Mishnah gives it),
**est.** (an estimate made here, from the nearest evidence), **invented** (no evidence; made to look plausible).

## Frame

- x east, z north, y metres above sea level. Origin: the middle of the Holy of Holies on the Rock, 31.7780290 N,
  35.2352942 E (Ritmeyer's placement). `site.js`.
- Temple positions in cubits of **0.525 m** (Ritmeyer's royal cubit), `T(u, v)` along the Temple's axis.
- Today's positions from OpenStreetMap (walls, churches, pools, streets) converted with a local tangent plane.

## Ground

- Copernicus GLO-30 DEM (30 m) mosaic; near terrain 3.6 km square at 4 m, far terrain 60 km square at 200 m.
  `prepare_terrain.py` (run with the eph venv: `python prepare_terrain.py <raw/dem>`).
- Corrected to first-century levels by weighted points (lat, lon, level, radius, source), **measured** unless noted:
  - Herodian street at Robinson's Arch 714.8, SW corner 716.3, Wilson's Arch 718.4 (Warren, SWP 1884).
  - Huldah Gate sills and plaza 725.4 (Warren; Caspi 725.9); foot of the southern steps 718.7 (30 steps, 6.7 m).
  - Temple Mount court 737.6 (Warren: 2,420 ft); the Rock's summit 743.7; the Antonia's rock 749.8.
  - Siloam pool edges 634 to 636 all round, r 16 m (Reich and Shukron 2005-2011; the four points are **est.**
    from their sections).
  - Upper City: Herodian floors 3 to 7 m under today's (Avigad; Geva).
  - Herod's palace podium about 770 (Kishle excavations).
  - Golgotha quarry floor 743.7 under St Vartan, rising about 15 m west and 18 m north (Corbo; Gibson and Taylor);
    the tomb floor 753.3; the cliff over it about 757.
  - East of Golgotha (**est.**): Redeemer quarry 746 (r 30; bedrock 14 m under the church floor, Vriezen 1970-74),
    Muristan 749 (r 35; today's ground is fill), east of the Second Wall 747 (r 40).
  - Kidron thalweg cut back along five points (depths **est.** from Warren's shafts).
- The terrain is cut out under the Siloam and Bethesda pools (they are drawn) and where the tomb's rock stands
  (`golgotha.js` `tomb.cut`): the cells it crosses are redrawn half a metre fine on their own two triangles, with the
  part inside the cut left out, so the land meets the rock face exactly and no ground shows inside the chamber.
- LOD: 450 m chunks, 8 m cells near, 24 m from 300 m, 64 m from 800 m (`ground.js`). Each chunk has a skirt (its
  edge carried 3 to 41 m down) so no sky shows through the cracks where two LODs meet.
- The photo scans give way to their own mean colour from 220 to 520 m off (the patchwork and the colour map carry the
  ground there), where they left a faint grid beating against the pixels in views over the hills.

## Temple Mount (`temple.js`)

- Enclosure: today's walls (OSM). Thickness at court level **est.** 4.6 m (Warren's soundings 4.5 to 5).
- Robinson's Arch: 15.2 m wide, 11.9 m from the SW corner, springing 727.7 (Warren). Flight width **est.** 6 m.
- Wilson's Arch: span 12.8 m, 13.1 m broad, springing 728.9 (Warren).
- Barclay's Gate: about 80 m from the SW corner, 5.5 m wide, lintel 731.0 (Warren).
- Southern steps: 30 steps, about 64 m wide, rising 6.7 m (Mazar; Ritmeyer).
- Porticoes: double rows, 30 cubits deep, cedar ceilings (**text**, War 5.190-192); intercolumniation **est.**
  10 cubits. Royal Stoa: four rows of 162 columns with Corinthian capitals, a column so thick three men with joined
  arms reach round it (**text**, Ant. 15.411-416), a higher middle aisle lit from a clerestory. Ceilings drawn as
  carved cedar coffers (**text** "curiously carved"; the pattern **est.**). The stoa's floor: opus sectile in cream,
  grey-green and red-brown stone (Temple Mount Sifting Project tiles, Snyder and Dvira; the pattern drawn after
  their reconstruction, its place in this hall **est.**).
- Inner courts (**text**, Middot 2): 12 steps of half a cubit to the hel (10 cubits wide), 5 to the Court of the
  Women's gates, 15 to the Nicanor Gate, 2.5 cubits to the Priests' court, 12 steps to the porch. The Court of Israel
  comes out 16 cubits over the outer court, close to Josephus's 15 (War 5.196).
- The soreg: 10 handbreadths high (**text**); its gaps and the warning stelae's spacing **est.**; the Greek text
  from the 1871 stone.
- Gates round the inner courts: places **est.** (`gateU` = -10, 40, 90 and 221 cubits along the axis).
- Gatehouses over 40 cubits (**text**), drawn 45 (**est.**). Nicanor gatehouse 50 cubits (**text**).
- Altar 32 cubits square at the base (**text**, Middot 3:1); its placement across the axis **est.**
- Sanctuary: 100 x 100 x 100 cubits with the porch (**text**, Middot 4:6-7), white stone (**text**, War 5.223),
  the front plated with gold (**text**, War 5.208-222): the three middle bays round the doorway as great plate
  fields between four pilasters, the shoulders left white (how far the gold ran **est.**, as in Avi-Yonah's model);
  the plates are hand-beaten sheets about 1.5 x 1 m (**est.**) in the texture, not in geometry, so the front reads as
  white stone with gold and not as a grid. Gold is dull in shade and glints in the sun, never lit from within. The
  opening 20 x 40 cubits without doors (Middot 3:7), the porch behind it in shade, so it reads deep from far off;
  five stepped lintels, the golden vine and the curtain inside, and gold spikes along the roof (**text**, War 5.224;
  spacing **est.** 0.6 m) on a gilt coping that still reads where a spike is thinner than a pixel.
- Gold is metal: it shows a picture of the sky and the courts taken once per moment from before the porch (a 128 px
  cube), tinted as beaten gold reflects (about 0.9 of red, 0.75 of green, 0.35 of blue), broken up by the sheets'
  hammering; little colour of its own.
- The golden vine over the Hekhal's door (Middot 3:8; War 5.210, "clusters as tall as a man"): a stem winding along a
  gilt beam, shoots and leaves, and nine clusters 1.6 m long (sizes **est.**).
- The Sanctuary's stone in relief: every block's face a boss 5 cm proud within a 20 cm drafted margin, as on the
  Temple Mount's Herodian stones (on the Sanctuary **est.**), courses of 5 cubits, blocks 12 to 30 cubits in a bond
  (War 5.224 gives 45 x 5 x 6 cubits; lengths **est.**), on the shoulders, ends, sides and back; gone past 260 m.
- The close view of the front is from the Court of Israel, south of the altar (the place a layman could stand): the
  temple stop itself is in the Royal Stoa.
- At night: the altar's fire on its top (Lev. 6:13), lighting the Sanctuary's front faintly from below; the
  Levites' watch fires on the east wall (Middot 1:1: twenty-one posts round the Mount; the five on the east side,
  places **est.**); lamplight only in house windows and doorways, never in the air.
- Antonia: footprint **est.** 100 x 45 m (after Ritmeyer's 50 x 100 m); towers 50 and 70 cubits (**text**).

## City (`city.js`)

- First Wall: about 5 m thick (Kishle, IAA 2025), over 10 m high (**text**), its course per Josephus and the
  excavated pieces (marked in `site.js`).
- Second Wall: no part securely excavated. The short course (Gennath Gate to the Antonia, east of Golgotha) is drawn,
  **est.**, height **est.** 9 m. Gate places (Gennath, Essenes, Siloam) **est.**
- Herod's towers Phasael and Hippicus at their OSM places (Citadel), sizes from Josephus (War 5.161-175); the
  palace's halls and garden layout **est.**
- Houses: local stone sized like the excavated Upper City houses (Burnt House, Palatial Mansion); their layout is
  **invented**, each its own stone or lime-wash tone. Near the city stops (Siloam, the upper room, Golgotha) they
  get doors, small high windows, roof parapets (Deut. 22:8), some a roof room, and in the Lower City courtyard
  houses: rooms across the back, a walled yard, stairs to the roof (Hirschfeld 1995). Skipped on slopes over 6 m.
- Pool of Siloam: a trapezoid about 60 m across (outline **est.** +-15 m), three flights of five steps with landings
  (Reich and Shukron), in limestone ashlar, each course its own shade. The water is the Gihon's, clear and shallow
  (level **est.** 631.78, so the lowest flight goes down under it): looking down you see the steps through it,
  looking across it mirrors the sky and the steps (Fresnel opacity and reflection; a 512 px cube picture taken over
  the pool once per moment, corrected to a box the valley's size so the houses are mirrored where they stand), a
  small moving ripple. People sit on the steps, kneel at the water and stand in it.
- Houses within 150 m of the pool: dressed jambs and lintels, a wooden door in six of ten, window sills and lintels,
  and the roof beams' ends along the walls under the parapet.
- Pilgrimage Road: OSM's trace of the drain it runs over, from Siloam to Robinson's Arch, smoothed to the ground.
  Kerbs both sides and the drain's cover slabs with slots down its middle (Szanton et al. 2019; spacing **est.**).
  Shops along it **est.**
- Pool of Bethesda: two pools with the dam between (**measured** outline); the five porches are not found, so
  colonnades on four sides and across the dam are **est.**
- Kidron tombs (Absalom, Hezir, Zechariah) at their OSM places.

## Golgotha (`golgotha.js`)

- The rock about 12 m over the quarry floor, top about 1.7 x 3.7 m (Gibson and Taylor). Three empty posts **est.**
  2.6 m, 0.2 m square.
- The tomb about 40 m WNW of the rock in the quarry's west face, opening east, bench on the north (Biddle 1999).
- Its form is the period's rolling-stone tomb (Kloner 1999): chamber 2.8 x 2.8 x 2.0 m, a low door 0.7 x 0.88 m,
  the stone 1.4 m across in a channel 0.5 m wide and 0.12 m deep with a kerb on its outer side, the bench 2.2 x
  0.75 x 0.6 m in an arcosolium (arched recess, rise 0.8 m) on the north (**est.** within those types). All the rock
  is hewn, with pick and claw-chisel marks (drawn here after photographs of the quarry); stepped benches in the
  quarry face either side (Corbo; heights **est.**). Forecourt steps and garden plots **est.** (olive and vine
  cultivation was found there, Stasolla 2025).
- Outside (`scarp.py`, `models/scarp.glb`): the old quarry face the tomb is cut into, about 4.2 m high and 25 m
  long, its top rounded and grassed, two shallow bays, receding at the ends; weathered limestone (bedding grooves
  every 0.62 m, vertical joints, pits, rain streaks, lichen, earth at the foot) with stepped benches either side,
  and where it was worked for the tomb, dressed by the claw chisel: the forecourt cut 3.4 m back into the rock and 3.5 m
  wide, two steps down to it, the channel with its kerb and the slot the stone rolls in, the low door. The stone
  (1.4 m across, 0.28 m thick) stands in its slot beside the door, ready to be rolled. Rock from the Poly Haven scans
  (CC0). The ground round it (`tomb_ground.json`) is sampled from the built terrain, so the rock sits in the land.
- The garden: the plots, olives, some 130 fallen and loose stones at the foot of the benches and in the grass, tufts,
  keeping the bearers' path and the forecourt clear. Three storage jars for the spices (John 19:39) in the forecourt
  (form after Herodian Jerusalem's, size **est.**). At sunset the inside shows dimly through the door.
- The bier (`bier.py`, `models/bier.glb`): two poles 2.7 m and nine slats; on it the body wrapped in a linen sheet
  (est. 1.0 x 2.15 m) draped by a cloth simulation (Blender, cotton) over a body-sized form 1.71 m long, the head,
  shoulders and feet reading through it, bound by four bands (John 19:40).
- The chamber is one hollow cut from the rock (`tomb.py`, `models/tomb.glb`): no block joints, its faces uneven by
  pick work at two scales (45 and 11 cm), every arris rounded, the rock's colour varying with the mizzi's veins; the
  arcosolium a half-ellipse cut back into the wall with a rounded back. Inside there is no sky light: at dawn the
  light comes in at the low door as a patch on the floor (the sun about to clear the Mount of Olives, the sky bright
  low over the forecourt) and what the floor throws back, the far corners dark.
- The linen (John 20:5-7) lies where the body was, fallen in on itself: a sheet est. 2.0 x 0.9 m and five bands
  (othonia, est. 6 cm x 0.7 m) draped by a cloth simulation (Blender, cotton) over a body-sized form that is then
  taken away; the face cloth (est. 0.5 m square) folded in four and laid apart at the head end. Unbleached flax,
  a little yellowed by the myrrh and aloes (John 19:39).

## Upper room (`upper.js`)

- Its place is not known. Drawn as a room the size of the Palatial Mansion's hall (11 x 6.5 m, Avigad) on the
  Upper City's west side (**est.**), its walls painted in panels as in the Herodian Quarter's mansions (dark dado,
  red and yellow ochre fields imitating marble, white above; the pattern **est.**). Three couches in a U (wooden
  frames on legs, mattresses, bolsters on the table side, reed mats before them; **est.**), diners reclining on the
  left elbow (**text**, Pesachim 10:1). Herodian knife-pared lamps (body about 7 cm), krater and chalkstone mugs from
  finds; no sky light inside, only the lamps and a faint warm bounce, so the corners go dark.

## Mount of Olives and Gethsemane (`olives.js`, `nature.js`)

- Olive trees (after photographs of the Gethsemane trees and the Mount of Olives groves): a gnarled, fluted foot
  from which two or three stems lean apart, split and twisting; limbs, branches and twigs out of them into open
  clumps; the leaves (Olea europaea: lance-shaped, 4 to 9 cm by about 1 cm, opposite in pairs, dull grey-green above
  and silver beneath) drawn on cards (`olive_leaves.py`), a third showing their undersides, cut out per sample so
  they do not sparkle. From 170 m the twigs go and the sprays are fewer and larger; from 450 m, and for the far
  groves, the tree is drawn on three crossed cards, which become soft grey-green dots in the distance.
- The ground (`ground.js`): late March in the Judean hills. Photo scans (Poly Haven CC0) of short sparse grass,
  terra rossa with its stones and grey limestone, laid by slope (rock from about 14 degrees, grass thinning as it
  steepens) and by patches of 11 and 40 m, over the land's colour map; each scan read with its footprint widened so
  it averages instead of crawling far off. Rocks: two scanned limestone-like rocks (Poly Haven boulder_01 and
  rock_09, CC0; `rocks.py`), their colour turned to the hills' grey limestone, as loose stones, slabs and outcrops
  up to 3.5 m. Date palms by the road (John 12:13), about 9 m. Spring flowers (anemone, chamomile, daisies) in
  the grass; dry-stone terrace walls of field stone along the slope's contours round the road (**est.**), the
  colour of the slope's stone, thinning out at the farmed ground's edge.
- The grove: est. 40 trees on terraces. Jesus kneels at a rock (the bedrock kept in the Church of All Nations), the
  three asleep about 14 m behind him (**est.** for "a stone's throw", Luke 22:41), the visitor among them. The oil
  press cave about 20 m north (the Grotto of Gethsemane, Taylor 1995): its mouth, a crushing basin and press weights
  (**est.**).

## The moments and the sky (`sky_ephemeris.py`, `public/site/sky.json`)

- Sun, moon and planets from JPL DE422 through Skyfield, refracted; stars from Hipparcos.
- Burial, Friday 3 April AD 33: the moon rose in partial eclipse. It is shown about twelve minutes after sunset,
  at UT 16.16 (18.51 h local mean time), when, seen from the top of the rock, it clears the Second Wall (ridge
  angle **est.** 2.26 degrees: the wall's course and 9 m height are estimates). Then: moon altitude 2.0, azimuth
  98.1; sun -3.29; a small edge of the moon still in the umbra (magnitude about 0.06).
- Other moments (Sunday afternoon, Monday morning, Thursday night, Sunday dawn): times **est.** from the gospel text.
- Night (Gethsemane): full moonlight is some 400,000 times dimmer than the sun; drawn dim, cool and blue-grey with
  soft shadows, its colour mostly taken out as rod vision takes it (the amount **est.**), while lamps and fires keep
  theirs. The full moon has a soft aureole a few degrees across and drowns the faint stars.

## People (`people.js`, `copy_people.py`)

- From the VRtor people pipeline (vrtor-people at 19755a7): static posed figures (Draco, KTX2), one mesh each, drawn as
  thin instances. Jesus riding is built as a pair with the donkey (`extras.mount`): both stand at one point with one
  heading; the colt walks beside (Matt 21:2-7). He wears his mantle over his head; the people code hides him when
  the viewer is within 75 degrees of his face and 80 m, checked from every reachable place at the palm, upper room
  and Gethsemane stops (13 Dec 2026, fourth pass).
  `copy_people.py` maps the scene's poses to the built ones. A pose not built yet falls back to another built
  figure of the same sex in that pose, then to a plain stand-in.
- Placements are **invented** within the text: Jesus on the donkey among the crowd, the colt beside, branches and mantles spread on
  the road ahead (Mark 11:8-9), money changers on 0.41 m stools at 0.78 m tables with beam balances and coin stacks
  (**est.** from the stone tables found in the Upper City), one table overturned with its coins on the floor
  (Mark 11:15), dove sellers with their cages, three sheep pens of hurdles (John 2:14), about a hundred pilgrims,
  pilgrims at Siloam, twelve at the supper, three asleep a stone's throw from Jesus, two bearers with the bier and two
  beside it, the two Marys watching (Mark 15:47).

## Budgets (Quest)

- Under about 500k triangles in view and 150 draws; nothing pickable; no 1-px lines; `rig.camera.maxZ` set (70 km,
  40 m inside the upper room so the city is not drawn there).
- Measured headless (Chrome, Metal) at each stop's start view with its people loaded, 13 Dec 2026 (fourth pass):
  palm 482k / 143 draws, temple 439k / 89, Siloam 291k / 125, upper room 229k / 39, Gethsemane 331k / 125,
  burial 259k / 38, dawn 225k / 36. How: column shafts and capitals drop to plain shafts past 80 m, in runs of 200; olives drawn
  whole in 160 m cells (twigs and every spray to 170 m, fewer sprays to 450 m, then crossed cards); the far groves
  on crossed cards, one mesh per 1 km block; scanned rocks of 120 and 80 triangles, gone past 260 m; palms and grass
  gone past 400 to 450 m; terraces only round the Palm Sunday road; the tomb's chamber only within 60 m; house
  detail only near the city stops, and builder patches of 1 km. Not yet measured on a headset.
- Flicker (notes/flicker.md survey, every stop in four directions, Quest user agent): worst views palm west 2.24% to
  1.14% (palm fronds as painted cards, leaf cut-outs read 1.5 mip levels softer) and the Royal Stoa 1.56% to 1.06%
  (every material's textures read with the footprint widened, `widen.js`); all others under 1%. What is left is
  triangle edges (the Sanctuary's front, the people) and the olive crowns' outlines. Fourth pass, the stops it
  touched: burial worst 0.93% (the garden's grass blades; the tufts cut to 420), palm 1.06%, temple 1.06%, Siloam
  0.49%, dawn 0.07%.

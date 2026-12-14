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
- The terrain is cut out under the Siloam and Bethesda pools (they are drawn), and capped under the tomb chamber
  (`golgotha.js` `tomb.cap`: floor - 1.4 m inside the chamber's footprint) so no ground shows inside the rock.
- LOD: 6 m cells near, 15 m from 450 m, 45 m from 1100 m (`ground.js`).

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
  the front plated with gold (**text**, War 5.208-222) drawn as gilt panels with gaps (panel size **est.**), the
  opening 20 x 40 cubits without doors, five stepped lintels (Middot 3:7), the golden vine and the curtain, and gold
  spikes along the roof (**text**, War 5.224; spacing **est.** 0.6 m).
- At night: the altar's fire on its top (Lev. 6:13); lamplight only in house windows and doorways, never in the air.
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
  (Reich and Shukron), in limestone ashlar, each course its own shade. Water green-brown, level **est.**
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
- Inside there is no sky light: at dawn the light comes in at the door (the sun low in the east and what it throws
  back), the rest dark. The linen lies flat where the body was, fallen in on itself, the face cloth folded apart
  (John 20:5-7); sizes **est.**

## Upper room (`upper.js`)

- Its place is not known. Drawn as a room the size of the Palatial Mansion's hall (11 x 6.5 m, Avigad) on the
  Upper City's west side (**est.**), its walls painted in panels as in the Herodian Quarter's mansions (dark dado,
  red and yellow ochre fields imitating marble, white above; the pattern **est.**). Three couches in a U (wooden
  frames on legs, mattresses, bolsters on the table side, reed mats before them; **est.**), diners reclining on the
  left elbow (**text**, Pesachim 10:1). Herodian knife-pared lamps (body about 7 cm), krater and chalkstone mugs from
  finds; no sky light inside, only the lamps and a faint warm bounce, so the corners go dark.

## Mount of Olives and Gethsemane (`olives.js`, `nature.js`)

- Olive trees: several twisted stems from one foot, limbs into open clumps of grey-green foliage with leaf cards
  (after photographs of the Gethsemane trees and the Mount of Olives groves); far ones simpler. Date palms by the
  road (John 12:13), about 9 m. Rocks, grass and spring flowers (anemone, chamomile, daisies) round the road and
  the grove; dry-stone terrace walls along the slope's contours (**est.**).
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

## People (`people.js`, `copy_people.py`)

- From the VRtor people pipeline: static posed figures (Draco, KTX2), one mesh each, drawn as thin instances.
  `copy_people.py` maps the scene's poses to the built ones. A pose not built yet falls back to another built
  figure of the same sex in that pose, then to a plain stand-in.
- Placements are **invented** within the text: Jesus on the colt among the crowd, branches and mantles spread on
  the road ahead (Mark 11:8-9), money changers on 0.41 m stools at 0.78 m tables with beam balances and coin stacks
  (**est.** from the stone tables found in the Upper City), one table overturned with its coins on the floor
  (Mark 11:15), dove sellers with their cages, three sheep pens of hurdles (John 2:14), about a hundred pilgrims,
  pilgrims at Siloam, twelve at the supper, three asleep a stone's throw from Jesus, two bearers with the bier and two
  beside it, the two Marys watching (Mark 15:47).

## Budgets (Quest)

- Under about 500k triangles in view and 150 draws; nothing pickable; no 1-px lines; `rig.camera.maxZ` set (70 km,
  40 m inside the upper room so the city is not drawn there).
- Measured headless (Chrome, Metal) at each stop's start view with its people loaded, 13 Dec 2026 (realism pass):
  palm 497k / 147 draws, temple 496k / 89, Siloam 295k / 131, upper room 239k / 39, Gethsemane 299k / 131,
  burial 142k / 32, dawn 102k / 32. How: column shafts and capitals drop to plain shafts past 80 m, olives to the
  simple tree past 450 m, palms, rocks and grass go past 400 to 450 m, the far groves are one mesh per 1 km block,
  house detail only near the city stops, and builder patches of 1 km. Not yet measured on a headset.

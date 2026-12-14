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
  10 cubits. Royal Stoa: four rows of 162 columns (**text**, Ant. 15.411-416).
- Inner courts (**text**, Middot 2): 12 steps of half a cubit to the hel (10 cubits wide), 5 to the Court of the
  Women's gates, 15 to the Nicanor Gate, 2.5 cubits to the Priests' court, 12 steps to the porch. The Court of Israel
  comes out 16 cubits over the outer court, close to Josephus's 15 (War 5.196).
- The soreg: 10 handbreadths high (**text**); its gaps and the warning stelae's spacing **est.**; the Greek text
  from the 1871 stone.
- Gates round the inner courts: places **est.** (`gateU` = -10, 40, 90 and 221 cubits along the axis).
- Gatehouses over 40 cubits (**text**), drawn 45 (**est.**). Nicanor gatehouse 50 cubits (**text**).
- Altar 32 cubits square at the base (**text**, Middot 3:1); its placement across the axis **est.**
- Sanctuary: 100 x 100 x 100 cubits with the porch (**text**, Middot 4:6-7); the gold is a gilt stand-in material.
- Antonia: footprint **est.** 100 x 45 m (after Ritmeyer's 50 x 100 m); towers 50 and 70 cubits (**text**).

## City (`city.js`)

- First Wall: about 5 m thick (Kishle, IAA 2025), over 10 m high (**text**), its course per Josephus and the
  excavated pieces (marked in `site.js`).
- Second Wall: no part securely excavated. The short course (Gennath Gate to the Antonia, east of Golgotha) is drawn,
  **est.**, height **est.** 9 m. Gate places (Gennath, Essenes, Siloam) **est.**
- Herod's towers Phasael and Hippicus at their OSM places (Citadel), sizes from Josephus (War 5.161-175); the
  palace's halls and garden layout **est.**
- Houses: plain blocks of local stone sized like the excavated Upper City houses (Burnt House, Palatial Mansion);
  their layout is **invented**. Houses are skipped on slopes over 3.5 (a block cannot sit there).
- Pool of Siloam: a trapezoid about 60 m across (outline **est.** +-15 m), three flights of five steps with landings
  (Reich and Shukron). Water level **est.**
- Pilgrimage Road: OSM's trace of the drain it runs over, from Siloam to Robinson's Arch, smoothed to the ground.
  Shops along it **est.**
- Pool of Bethesda: two pools with the dam between (**measured** outline); the five porches are not found, so
  colonnades on four sides and across the dam are **est.**
- Kidron tombs (Absalom, Hezir, Zechariah) at their OSM places.

## Golgotha (`golgotha.js`)

- The rock about 12 m over the quarry floor, top about 1.7 x 3.7 m (Gibson and Taylor). Three empty posts **est.**
  2.6 m, 0.2 m square.
- The tomb about 40 m WNW of the rock in the quarry's west face, opening east, bench on the north (Biddle 1999).
- Its form is the period's rolling-stone tomb (Kloner 1999): chamber 2.8 x 2.8 x 2.0 m, door 0.75 x 1.25 m, stone
  0.7 m, bench 2.4 x 0.8 x 0.6 m (**est.** within those types). Forecourt steps and garden plots **est.** (olive
  and vine cultivation was found there, Stasolla 2025).

## Upper room (`upper.js`)

- Its place is not known. Drawn as a room the size of the Palatial Mansion's hall (11 x 6.5 m, Avigad), white
  stucco, on the Upper City's west side (**est.**). Three couches round a table (triclinium), diners reclining on
  the left elbow (**text**, Pesachim 10:1). Lamps, krater and chalkstone mugs **est.** from finds.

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
- Placements are **invented** within the text: the crowd on the road (Mark 11:8-9), money changers on 0.41 m
  stools at 0.78 m tables (**est.** from the stone tables found in the Upper City), dove sellers, pilgrims at
  Siloam, twelve at the supper, three asleep a stone's throw (**est.** 25 m) from Jesus, two bearers with the bier
  and two beside it, the two Marys watching (Mark 15:47).

## Budgets (Quest)

- Under about 500k triangles in view and 150 draws; nothing pickable; no 1-px lines; `rig.camera.maxZ` set (70 km,
  40 m inside the upper room so the city is not drawn there).
- Measured headless (Chrome, Metal) at each stop's start view, 13 Dec 2026: palm 557k / 160 draws, temple 413k / 87,
  Siloam 445k / 162, upper room 291k / 42, Gethsemane 408k / 149, burial 223k / 31, dawn about 181k / 27.
  Palm and Siloam are still over (the near terrain and the crowd). Not yet measured on a headset.

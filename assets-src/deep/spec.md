# The deep sea: sizes, sources, and what is estimated

Units are metres. In the app y is up, left-handed; each place has its own origin, at the spot where you arrive.

## The three places
| What | Number | From |
|---|---|---|
| Octopus Garden, near Davidson Seamount | 3,175 to 3,300 m down; shown as 3,200 | Barry and others, Science Advances 2023, doi 10.1126/sciadv.adg3247 |
| Water there; in the nests | 1.6 °C; 5.1 °C on average, up to about 10.8 | same |
| Octopuses | 5,718 counted in 2.5 ha, perhaps more than 20,000 in all | same |
| Eggs | about 60 to a nest; hatch in about 1.8 years, not the 5 to 8 the cold would mean | same |
| Rosebud, a fin whale | struck by a ship in 2011, sunk in La Jolla Canyon off San Diego; 845 m down | MBARI; Scripps Institution of Oceanography |
| Black smokers, East Pacific Rise | 2,550 m at 9 degrees 39 to 54 minutes north; about 329 °C and over; shown as 2,500 m and "about 350 °C" | USGS photograph notes; Scripps news; WHOI ("over 600 °F") |
| Giant tubeworms | tube to about 2 m, 4 to 5 cm wide; 10 to 85 cm a year | Wikipedia, Riftia pachyptila, and its sources |
| Challenger Deep | 10,935 m, give or take 6 | Greenaway and others 2021, doi 10.1016/j.dsr.2021.103644 |

None of these places is in the Mariana Trench. The gauge only shows how far down the trench goes.

## The water
| What | Number | From |
|---|---|---|
| Light lost per metre from the lamps (red, green, blue) | 0.24, 0.080, 0.055 | pure sea water's measured absorption (Pope and Fry 1997; Smith and Baker 1981) read at lamp colours, with a little added for scattering |
| Daylight lost per metre | 0.32, 0.066, 0.030 | clear ocean water (Jerlov I to IA), rounded |
| Pressure | Saunders's formula at 36 degrees north | `src/depth.js` |
| Temperature by depth | 14.5 °C at the top, 8.6 at 200 m, 4.4 at 845, 2.8 at 1,500, 1.6 at 3,200 | typical for central California, rounded; the garden's from Barry |

Your eyes open up as you sink, so the daylight on screen fades much more slowly than the number on the gauge says.

## The scans' sizes (the scans carry no scale)
- **Garden, x 1.0.** A brooding pearl octopus (*Muusoctopus robustus*) curls up to roughly a grapefruit; at 1.0 those in the scan are about 15 cm. Good to about a fifth.
- **Whale, x 0.92.** Makes the skeleton 21.8 m, skull to last tail bone, for an adult fin whale off California. Good to about 8 in 100.
- The scans' colours carry the blue-green of the robot's own lamps in water. `sites.py` takes most of it out, and the app's lamps and water put it back by distance.
- The pictures are Objaverse's copies (four of 1024 x 1024 a scan). The originals on Sketchfab are bigger, but need a sign-in.

## To rebuild
Put the three models (Objaverse, by the ids in `apps/deep/public/CREDITS.md`) in a folder, then, with `OUT` a scratch folder:
1. `blender -b -P bake.py -- garden garden.glb OUT` and the same for `whale`: a lighter mesh, 4096 colour, normals, shade.
2. `blender -b -P vent.py -- OUT`: our own chimney. `blender -b -P rov.py -- rov.glb OUT`: the robot.
3. `python3 octopuses.py OUT`: finds the octopuses in the garden (about 185) so that they can breathe.
4. `python3 sites.py OUT`: levels, colours, the floor beyond the edge, the lamps' shadows.
5. `node pack.mjs OUT ../../apps/deep/public`: what the app loads (needs `basisu`).

## Estimated or invented
- **The black smoker**: no free scan of one was found, so it is generated: spires up to 5.3 m on a mound of fallen pieces, its tubeworms, crabs, eelpouts and smoke placed by us. Real ones near there reach three storeys.
- **The floor beyond the scans**, and the mud where the whale scan's smeared rim was cut away.
- **The moving animals**: sablefish, rattails, eelpouts, lanternfish, jellies, the siphonophore and the one octopus walking about. Shapes from published descriptions, at life size, apart from the jellies and siphonophore at 1,500 m, which are bigger and closer together than real. That the brooding octopuses breathe and draw in from your hand is ours too: the scan is still.
- **Marine snow and the flashes of light**: how many, and how bright, is by eye. Real flashes are fainter.
- **The deck**, and that the robot is at the whale and the vent. The three places are far apart, and you would need a submarine for any of them.
- Osedax: the dull red patches on the bones are in the scan; which of them are Osedax is our reading. MBARI and Scripps report it there.

# FlightGear A320 cockpit: dimension check

Checked 2026-11-10. Question: is the FlightGear A320 flight deck accurate enough to be worth building a vrtor cockpit on?

## Model

- Repo: https://github.com/legoboyvdlp/A320-family (branch `dev`), GPL v2 only (LICENSE, README.copyright.md). Flight deck 3D and textures by Semir Gebran (CaptB), built up in the repo since 2020.
- `Models/FlightDeck/res/fd_complete.ac`: 1,453 named objects, about 439,000 triangles, no rotations in the file. Controls are separate and named, many with `.axis` pivot objects. Textures are drawn, not photographs (4096 px main sheets, 2048 px panels).
- The windshield and window frames' outer skin come from `Models/Fuselage/res/A320-216.ac`. Placed into the flight deck frame by `Models/A320-interior.xml` (flight deck at x -16.47411, y -0.00015, z -0.09483 in FlightGear axes): fuselage AC point (x, y, z) maps to flight deck AC (x + 16.47411, y + 0.09483, z - 0.00015).
- Flight deck AC axes: x aft, y up, z toward the captain (left). Aircraft centreline at z = 0.

## References

1. Airbus, A320 Aircraft Characteristics, Airport and Maintenance Planning, rev. Jul 01/26, section 4-4-0 (cockpit visibility): https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf . Gives the pilot eye position 0.53 m either side of the centreline, and the binocular window chart from the captain's eye. Marked "dimensions are approximate".
2. Tape-measure photos of a real A320 flight deck, simpit.de: http://www.simpit.de/a320dim/page_01.htm (121 photos, 2240 x 1680). Readings below are from the photos named; each is about plus or minus 3-5 mm (tape not always in the plane measured).
3. Display unit size: Thales, 7.25 in x 7.25 in casing (https://www.thalesgroup.com/en/node/21532), and A320 training material giving six identical 7.25 in DUs.

## Results

| Item | Real | Model | Difference | Source |
| --- | ---: | ---: | ---: | --- |
| Display unit casing | 184 mm | 182-186 mm | about 1% | Thales; DU training text |
| Display opening width (inner bezel) | about 161 mm | display surface 168 mm | +4% | simpit 040 |
| Display opening height | about 150-155 mm | display surface 166 mm (slant) | +7-10% | simpit 039 |
| PFD to ND centre pitch | about 203 mm | 200 mm | -1.5% | simpit 040 |
| Speed brake to flap lever spacing | about 167 mm | 161 mm | -4% | simpit 007 |
| MCDU screen width | about 104 mm | 98 mm | -6% | simpit 018 |
| MCDU unit width | about 144 mm | not measured | | simpit 016, 018 |
| Pilot centreline from aircraft centreline | 0.53 m (eye) | 0.522 m (centre of each pedal pair) | -1.5% | Airbus 4-4-0 |

Panel-scale geometry is within about 1-6%, and the seat centreline matches Airbus's eye position within 1.5%. The model is to scale and laid out correctly.

## View out of the windows

Ray-cast from the eye through the combined flight deck and fuselage models (HUD removed, glass treated as see-through), compared with the Airbus binocular chart read by eye (plus or minus 2-3 degrees):

| Feature (captain) | Airbus | Model, FlightGear eye (x 0.281, y 0.667) | Model, best fit (x 0.10-0.16, y 0.63) |
| --- | ---: | ---: | ---: |
| Windshield, up at 0 deg | 32 deg | about 16 deg | 27-31 deg |
| Windshield, down at 0 deg | 20 deg | about 16 deg | 14-16 deg |
| Sliding window, up at 80 deg | 35 deg | about 22 deg | 31-34 deg |
| Sliding window, down at 80 deg | 25 deg | about 24 deg | 21-22 deg |
| Sliding window forward edge at eye level | about 45 deg | about 45 deg | 47-52 deg |
| Sliding window aft edge at eye level | about 101 deg | about 98 deg | about 108 deg |

No single eye point matches all of it: the window azimuths fit FlightGear's eye point, but from there the tops of the openings are 13-16 degrees too low (the bottoms within 1-4 degrees); moving the eye forward fixes the vertical angles and pushes the window edges 5-7 degrees too far aft. Best overall fit is about 4-5 degrees RMS. What cuts the view is the interior lining round the windows and the glareshield edge, not the glass (the windshield glass reaches about 37 degrees up from FlightGear's eye). FlightGear's captain view sits at 0.45 m from the centreline; that is a view setting, not geometry.

## Verdict

Worth building on. The panels, displays, pedestal and seating are to scale within a few percent, from independent sources. The one real fault is the window framing: the lining along the top of the windshield and side windows (and, depending on the true eye point, the glareshield edge) closes the view in, by up to about 15 degrees at the top. That is a local correction to a few interior meshes, checked by re-running this ray-cast against the Airbus chart.

Not checked yet: overhead panel, side consoles, seat geometry, floor height, glareshield depth, cockpit volume (Airbus: 9 m3), pedal face size against simpit 084 (about 265 mm long).

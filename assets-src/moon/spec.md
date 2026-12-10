# Around the Moon (Artemis II): what is real, and what is ours

Rebuild: `sh fetch.sh <folder>`, `python3 prepare_track.py <folder>/hz`, `python3 -I prepare_maps.py <folder>/dl <scratch>`, `python3 -I prepare_strip.py <folder>/dl <scratch>`; then delete the folder (850 MB). They need numpy, scipy, Pillow and basisu.

## The path: real
JPL Horizons' Artemis II trajectory (-1024), every 2 minutes, thinned to every 10 and interpolated (worst error 4.4 km). The Moon's turning is the IAU/WGCCRE 2009 model, checked against Horizons' sub-Orion and sub-solar points: within 0.01 degrees. Earth's is the IAU model.

| | Ours (EDT, 6 April) | NASA's published |
|---|---|---|
| Earth hidden | 6:40.1 to 6:43.4 p.m. | Earthset 6:41, signal lost 6:44 |
| Closest | 7:00.8 p.m., 4,067 miles (6,545 km) above the surface, 8,282 km from the centre | 7:00, 4,067 miles |
| Farthest | 7:05 p.m., 252,758 miles above Earth's surface | 7:02, 252,756 miles |
| Earth returns | 7:20.0 to 7:23.3 p.m. | Earthrise 7:24 |
| Sun hidden | 8:34.5 to 9:28.9 p.m. (54.4 min) | 8:35 to about 9:32, nearly 54 min |
| Passes 248,655 miles | 1:57 p.m. | 1:56 |
| Speed past the Moon | 3,089 mph | 3,139 (the card says about 3,100) |

## The view
The Moon is held dead ahead with its north up, because the crew kept their windows on it. The ship's real attitude is not published, so which way Orion points beside you is ours.

## The Moon
Colour and elevation from the CGI Moon Kit. Slopes from the 64 pixel-per-degree elevation; shadows from a map of how high the ground stands toward the Sun (which stayed over 1 N, 296 to 314 E: the map assumes due east or west, fine away from the poles). The 4K maps cover longitudes 200 to 40 E, all that was sunlit and in view. The band where the Sun was low (205 to 253 E, 56 S to 56 N) has maps at LOLA's 64 pixels a degree (474 m), for the lenses (11 MB, fetched when a lens is first used). The limb is shaped by the elevation, at 0.35 degrees.

Brightness and contrast were matched to the crew's photographs, each rendered at its own time and set beside it: art002e009282 (Vavilov, 400 mm: crater for crater, shadow for shadow), art002e024603 (the half Moon), art002e009279 (Orientale, 3:41 p.m.), art002e021007 (Earthset, 6:37 p.m.), art002e009301 and e009299 (the eclipse). `__moon.face(lon, lat, fov)` in a dev build aims for this. Colour is drawn at 40 percent of the map's saturation, as the photographs have almost none.

## Estimated
- The eclipse's halo: shape and brightness set by eye from the crew's photographs.
- Exposure: photographs of the sunlit Moon show no stars; a few faint ones are left in.
- Carroll and Integrity: NASA says "northwest of Orientale" and "northeast of Integrity, on the boundary of the near and far sides"; the positions here (18.8 N 273.5 E, 2.7 N 255.1 E) are approximate. Both were proposals to the IAU.
- Orion: crew module 5.02 m wide and 3.3 m high, service module 4 m, wings 19 m tip to tip; materials and details by eye from the crew's photographs (art002e004357, e009014, e012584). Placement of small parts is approximate, and the insignia are left off.
- Earth's clouds are one day's satellite passes, so each strip is from its own local midday.

## Sources for the cards
NASA's Artemis II flight-day posts (Flight Days 5 and 6: timeline, record, crater names, Orientale "the first time that humans have seen the entire basin", eclipse, impact flashes), the crew page, the Artemis III crew announcement (23 October 2026), ESA's European Service Module page.

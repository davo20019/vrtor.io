# /ecl: the total solar eclipse of 2 August 2027, from the Colossi of Memnon, Luxor

Where: between and 60 m or so in front of the Colossi, 25.72049 N, 32.61043 E, looking west-north-west. Units are metres: x east, y up, z north.
Times are seconds of 2 August 2027, UT. Luxor's clocks are UT + 3.

## The numbers (sky.py)

| | Luxor time |
|---|---|
| First touch | 11:40:12 am |
| Totality | 1:02:00 to 1:08:21 pm (6 min 21 s) by the Moon's measured edge |
| Middle | 1:05:12 pm, Sun 81.75 degrees up, azimuth 195.7 |
| Last touch | 2:26:28 pm |

Magnitude 1.036; the Moon is 1.080 times as wide as the Sun; the shadow is 257 km across and moves at about 2,350 km/h, arriving from the
west-north-west (azimuth about 295), which is where the statues are.

Checked against: timeanddate.com for Luxor (11:40 am, 1:05 pm, 2:26 pm, 6 min 22 s); NASA GSFC (Espenak and Meeus), longest anywhere 6 min 23.2 s,
shadow 257.7 km wide; Ahram, Luxor 6 min 22 s. With a smooth Moon (k = 0.272281) we get 6 min 22 to 23 s: the valleys in the real edge take off a second or two.
The other towns' lengths on the page use the smooth Moon.

## To build it again

Python with numpy, scipy, pillow, skyfield, rasterio, xatlas, fast_simplification. CACHE is any folder.

    fetch_height.py                 # in CACHE: Copernicus DEM and Sentinel-2 pictures, from public buckets
    fetch_colour.py                 # in CACHE: Sentinel-2 red and infra-red, for where things grow
    terrain.py CACHE public/land    # near, hill and far grids and their colours
    planting.py CACHE public/land/plants.bin public/land/near.bin
    plants.py public/tex/plants.webp
    site.py osm.json src/site.json  # OpenStreetMap's own API, box in the script
    corona.py public/sky            # about 45 s
    sky.py EPH RAW src/eclipse.json # DE421, and LOLA's 16 ppd heights

Statues (`statues/`, run in one folder with the scan and photographs): loadglb, orient, simp, recenter (the scan, upright, at size);
solve, solveN2, solve135 (each photograph's camera); buildN (the north statue); uv; bake (colours from photographs); ao, pack, export.
Then `basisu -ktx2 -mipmap -q 220 -comp_level 1 S_tex.png -output_file south.ktx2`, and the same for the north.

## What is real

- Places and sizes of the Sun, Moon, planets and stars, and all times: JPL DE421, for this spot.
- The Moon's edge: LOLA heights, turned as the Moon will be turned that day. The beads and the diamond ring come from it.
- The sky's colours and how it darkens: worked out from the air and the shadow (`src/air.js`), a simple model with one added term for light
  scattered more than once, tuned by eye to accounts and photographs of totality.
- Hills (30 m heights), the colours of the land (satellite, 2 August 2026), where houses and roads are (OpenStreetMap).
- The south Colossus's shape.

## What is made up, or bent

- The corona, prominences and chromosphere: a guess. Nobody can know them before the day.
- Shadow bands: how strong, how wide apart, which way. They may not show at all.
- The temperature: 41 degrees C, falling about 6. Typical, not a forecast.
- The north Colossus: the south one's scan, reshaped to photographs (its body in courses of blocks, its legs, its plinth).
- Trees, palms and crops: scattered where the satellite saw green. The tree by the sheet, and the sheet, are ours.
- Houses: heights, windows and colours. Hill cliffs: sharpened.
- Nobody else is there. On the day there will be crowds.
- Two cheats, each said on the page, each a button: the Sun brought down over the statues, and the Sun ten times too large.
- There is no sound: nothing we could find was both the right thing and free to use.

# The summit of Everest (/peak): how its land is made

## Frame
Map: azimuthal equidistant, metres, centred on 27.98807 N 86.92502 E (x east, y north). Scene: x east, y up (0 = 8,848.86 m, the 2020
survey), z north, with the Earth's curve baked in, lifted 11 percent of itself for the bending of light in air. Four squares ("rings"):

| Ring | Cell | Side | Heights |
| --- | --- | --- | --- |
| 0 | 4 m | 16 km | Pléiades DEM, 23 March 2017 (Berthier, Zenodo 6979691, CC BY 4.0), gaps from GLO-30 |
| 1 | 32 m | 66 km | Copernicus GLO-30 (the Pléiades where it reaches) |
| 2 | 128 m | 262 km | GLO-30 |
| 3 | 512 m | 524 km | GLO-30 |

Raw downloads go in RAW, working arrays in WORK (both in `common.py`), and the shipped files in `apps/peak/public/data`.

## Steps
Python with rasterio, numpy, scipy, pillow, opencv, pyproj; `basisu` for the KTX2 files.

1. `dem.py`: heights for the rings. The Pléiades heights are over the ellipsoid: 31.53 m is taken off to match GLO-30. The 30 m data rounds
   off far peaks, so each named one is raised to its surveyed height (Makalu by 242 m in ring 1).
2. `patches.py`: the close ground at five places (0.5 m or 1 m cells).
3. `imagery.py 0 1`, `far.py`: Sentinel-2 L2A reflectances from AWS open data. Rings 0 and 1 are 26 April 2024, with 1 April 2024 where
   that has cloud and 21 April 2025 for the Kangshung side. Rings 2 and 3 are the clearest October to December day of each tile, 2023 to 2025.
4. `colour.py`: the colour pictures, and the rock, snow and stone grain (Poly Haven marble_cliff_05, snow_02, gray_rocks, CC0).
5. `light.py`: normals, and for each spot the Sun's height when the Sun first reaches it and last leaves it on 16 May. One picture does for
   the whole day.
6. `mesh.py`: triangles, as fine as can be seen from each place and no finer, left out where the place cannot see them; where each name
   shows from; the floors; packed by `pack.py`. Then `ground.py`: heights near each place for standing things on.
7. `pictures.py`: the KTX2 files, and the patches' normals (blue: where boots have gone).
8. `summit.py`, then `cloth.py` in Blender (`blender -b -P cloth.py`): the snow, flags and scarves on the very top (below).

`check.py` prints the named peaks' heights in the data beside the surveyed ones.

## Size
Triangles drawn in all: summit set 494k, South Col 133k, Kala Patthar 363k, Rongbuk 116k; about half are in view at once (140k to 360k, 30 to
55 draws). Land files 4.3 MB (`pack.py`: sorted, differences, gzip; 11 MB before), of which the summit's is 2.1. Pictures about 16 MB. The
shadow pictures put the evening in the alpha, where the format keeps it apart from the morning; the 4 m ring's is UASTC, because ETC1S left its
edges in steps.

## Real, estimated, made up
- **Real**: every mountain's shape and place, the curve of the Earth, the Sun's place by the hour, the shadows, the land's colours.
- **Estimated**: the top few metres (the 4 m heights blur the crest: its line is the data's, its 2 m width and the drop on each side are from
  photographs; the top is set to the survey); the sky (single scattering, with an even glow for the rest); how thick the haze is.
- **Made up**: rock and snow detail under 4 m, the footprints, flags, scarves, pole, ropes, tents, bottles, stones, clouds, the snow blowing off
  the top, the wind and every sound, the flutes on the Kangshung side close by.
- South Summit, South Col and Kala Patthar stand where the maps have them. The Rongbuk stop is on the glacier's moraine, 12 km from the top, not
  at the monastery or the base camp.

## The very top
The last 8 m by 16 m has its own ground and its own flags, shaped from climbers' photographs: ten on Wikimedia Commons (category "Summit of
Mount Everest"), by different climbers in different years, looked at and not copied. What they agree on is what's here:

| In the photographs | Here |
| --- | --- |
| A low mound of snow and cloth, no cairn | `summit.py`: a mound at the north end of the crest, trailing off along it |
| A thin dark pole that leans, or none; the 2020 survey's beacon is in 2020's pictures only | a thin dark leaning pole |
| Mostly white and cream scarves, with strings of flags, half sunk in snow and trailing down the ridge | 206 pieces, dropped and folded by Blender's cloth solver (`cloth.py`), then sunk, faded and frosted |
| Thin ropes lying on the snow | two |
| The crest trodden all over, crusted at the sides | 1,700 boot prints and wind ridges, in `crest.webp` (normals, and how hollow) |

Near things cast shadows (`shade.js`: one depth picture from the Sun), and the hollows between folds and prints are darker (worked out in Blender).

## Wind, sound, weight
- **Wind** (`wind.js`): one wind for everything. Its gusts move the flags, the blown snow, the sound and the hands together. Its usual speed at each
  place is `ms` in content.js: 9 m/s on top, a day people would climb on.
- **Sound** (`sound.js`, `dsp.js`): all of it made by the browser, none recorded. Wind past the ears by which way you face it, flags that snap where they
  are, tents, boots on dry snow or stones, your own breath, and now and then ice coming down far off, late by its distance (318 m/s at -25 °C).
- **Weight** (`throw.js`): a handful of snow or a stone falls at 9.765 m/s² on top (9.780 at sea level there), through air of 0.475 kg/m³, across the
  wind that's blowing.
- **Walking** (`feel.js`): slower the higher you are, slower still as you tire; breath follows. The speeds are judged, not measured.
- You can't fall. Nothing shakes the view: that makes people sick in a headset.

## Not used
NASA's HMA 8 m heights (behind a sign-in), ALOS AW3D30, EOX Sentinel-2 cloudless (fetched: seams, lilac snow).

One thin wedge 100 km west of the summit had no clear day: its colour is what the land round it is like at each height.

## On a headset
A standalone headset (known by its user agent; `?lite` tries it anywhere) gets the same picture with fewer looks at each texture (`LITE` in
land.js, sky.js, air.js) and anisotropy 4. Nearest land is drawn first and the sky after all of it. In a 2200 x 2200 picture on the Mac that
took 1.3 to 1.5 ms a frame, down from 1.8 to 3.3.

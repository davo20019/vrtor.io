# Spacewalk (/iss)

A spacewalk round the International Space Station. Frame: X starboard, Y zenith, Z the way it flies, left-handed, metres, origin at the middle of the S0 truss. One 92.8-minute lap (`orbit.py`, `apps/iss/src/orbit.js`), 420 km up, 51.64 degrees.

## Building it

Inputs (not committed): NASA's station and glove models, as `station.glb` and `glove.glb`.

1. `blender -b --python extract.py -- station.glb out`
2. `python3 prep.py out`
3. `node pack.mjs out ../../apps/iss/public/station`, and copy `out/sdf.bin`, `rails.json` and `grid.json` there
4. `node textures.mjs out ../../apps/iss/public/station` (needs `basisu`)
5. `blender -b --python glove.py -- glove.glb ../../apps/iss/public/models/glove.glb`
6. `python3 earth.py work ../../apps/iss/public/earth`

Packed files end in `.bin` though they are gzip, so that no server unpacks them twice.

## Known estimates

- The model is the station as NASA drew it, not as it stands on any one day: visiting ships come and go, and the Pirs module it names left in 2021.
- The large radiators' picture coordinates in NASA's file are broken. Their surface is drawn from NASA's photographs GRC-2000-C-00287 and iss038e024901: plain white, with rows of fasteners.
- The outer trusses and wings point exactly at the Sun; the real ones are often set a little off it, for drag or a visiting ship. The radiators turn edge-on to the Sun by day and face the Earth by night. The Russian arrays stay still.
- Clouds are one day's. They stand up to 8 km off the ground, throw shadows, and drift with an average wind for their latitude, which in real time is too slow to see; they don't form or fade. The lightning's storms are where that day's clouds were tallest, not from lightning records. Outside the strip under the track the ground is less sharp.
- The air: single scattering, with more added at dusk for the rest. The airglow's brightness, the gloves' cloth and the Sun's glare were set by eye.
- The jetpack is easier to fly than SAFER, and it never runs out. You don't tumble unless you turn yourself by holding on with both hands.
- The orbit is a circle, and the Sun's direction is one day's.

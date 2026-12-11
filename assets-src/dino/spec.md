# Triceratops and mammoth: what is measured, what is ours

`build.sh WORKDIR` rebuilds everything `apps/dino` fetches from two scans and some Poly Haven pictures (all CC0,
credits in `apps/dino/public/CREDITS.md`). The shapes come out the same every time.

Every script works in one frame, in metres: x is the animal's left, y up, z ahead of it. The app loads it through glTF's
flipped root, so in the scene x is the other way round. The visitor stands at x 5.6 of this frame.

## Measured

- **Triceratops bones**: the Smithsonian's own scan, 150,000 triangles, 4096 colour (2.1 mm a texel), in metres as
  published. A composite of several animals with casts and 3D prints; the Smithsonian says the left upper arm and left
  hip blade are mirrored from the right, and the skull was enlarged by 15% to fit. From Niobrara County, Wyoming (Lance
  Formation), so the same age as Hell Creek and not from it.
- **Mammoth bones**: the Smithsonian's scan of USNM V23792, 100,000 triangles (1.8 mm a texel). 3.44 m to the top of the
  skull, 5.08 m long with its tusks. Its walking pose is the museum's.

## Ours, and said so on the About card

- **The Triceratops' pose.** At the museum it lies dead under a T. rex. `seg_tri.py` finds each bone by its loose
  pieces, `repose.py` turns them about their joints until it stands: hind legs upright, fore legs nearly so with the
  elbows a little out, back level, tail off the ground. Toes are grouped and moved as one, so small joints are not exact.
- **The mammoth's bone and tusk colour** (`bake_bone.py`): the scan has shade but no colour.
- **Bodies** (`flesh_*.py`): muscles as soft shapes round the bones on a 16 to 18 mm grid. Volumes 8.3 m3 and 8.2 m3
  (with under-coat), so about 8 t each, inside what is published for both. The horns and beak get a sheath over the bone.
- **Triceratops skin** (`bake_tri.py`): many-sided scales up to 10 cm, with a few larger ringed and knobbed ones, after
  descriptions of the Wyoming specimen called Lane. Placement and colour are guesses. No bristles.
- **Mammoth coat** (`rig_mam.py`): 7,280 locks of hair, up to about 0.9 m on the flanks, over hair-coloured paint, ears 33 cm tall, short tail, a fat
  hump, a domed head. Frozen mammoths give the parts; colour and lie of the hair are guesses.
- **Movement**: breathing, weight shifts, looking, blinking, tail, ears and trunk. The walk is an elephant's order of
  feet; each foot is held to the ground while it bears weight. The museum skeletons do not move.
- **Hell Creek**: dawn redwoods, fan palms, ferns, horsetails, broad-leaved bushes, a slow creek, and no grass. The
  kinds are from the fossil record; every plant and its place is invented.
- **The mammoth steppe**: dry grass, dwarf shrubs, old snow, low hills. Invented.
- **Sounds**: wind and footsteps, made in the browser. No calls.

## Left out

- A T. rex: no scan of a real one was found that is good enough and may be shared.
- The mammoth's baby-fine under-coat as hair (it is paint), dung, flies, other animals.

## In a headset

`headset.js` is told when you go in; the laptop's picture is left alone.

- `order.js` puts every mesh's triangles in the order a graphics chip likes, as it arrives.
- Drawn front to back (`ORDER`): bones, body, ground, water, plants, sky.
- Bones: a third as many triangles for any piece further than 3 m (`pack.mjs` makes them). No back faces, and nothing
  discarded, unless the skin is half on.
- Plants: every second one beyond 12 m of the animal; lighter ferns, bush and shrub.
- Ground: anisotropy 4; beyond 36 m one picture only and no bumps (on a laptop too). Water: no ripples beyond 40 m.

## Budget (Dec 2026)

| View | Triangles | in a headset | Draw calls |
|---|---|---|---|
| Triceratops, bones | 447,000 | 199,000 (close, 241,000) | 17 |
| Triceratops, alive | 333,000 | 184,000 | 17 |
| Mammoth, alive | 461,000 | 381,000 | 15 |

Light on the ground and under the animals is baked (`bake_light.py`); there are no live shadows.

## Look again if changing

- `rig_mam.py` sets the hair: the length and lie per region are the lines that start `L[...]`.
- The app's walking speed and step are in `apps/dino/src/spec.js`; too long a step bends the Triceratops' knees wrongly.
- `prev.py` and `prevt.py` render a body quickly, without and with its skin.

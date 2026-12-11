# Taj Mahal (`/taj/`)

The whole complex at its measured size: the tomb and the hall inside it, the plinth and minarets, the mosque and its twin, the great gate, the garden and the river terrace. Four observation-and-answer activities: symmetry, pishtaqs, minarets and chhatris. Seven viewpoints, also signposts in the headset.

The model is our own since 2026-12-11 (before that, a CC BY hobby model: tomb 47 m wide for 56.9, 54.8 m high for 68, flat arches, no inside). `assets-src/taj/build.py` makes `models/taj.glb` (about 220,000 triangles drawn in 70 calls, 1.3 MB) from the survey's sizes and measured photographs; `spec.md` there says which numbers are published, measured and estimated. `textures.py` makes `tex/`. `sh assets-src/taj/ship.sh` runs the build.

How it's put together:

- **The stone is photographs, put back through the cameras that took them.** The great arch, the side bays, the mosque and the gate each have a square-on photograph, whose camera is solved; every vertex's UV is where that camera saw it.
- **Ornament lies on the walls** as separate quads (`@over` in build.py), left out when the walls' shade is baked, or they would shade the wall behind them black.
- **The reflection is a second Taj** upside down under the ground, lit by a second sun from below and seen only through the pools. No mirror texture, so it is right in both eyes.
- **Outside is lit live** (sun, sky, a shadow map drawn once per change of light) over baked shade; **the hall is unlit**, its light baked into the vertices (materials named `in_`).

Build: `npm run build -w @vrtor/taj`. Deploy its Worker before the home Worker, which routes through the `TAJ` service binding. `vrtor.io/taj-mahal` and `vrtor.io/tajmahal` redirect to `/taj/`.

# The Sound Lab's models

Everything in `apps/snd/src/models/` is made here. Run in this order, from this folder:

```sh
R=../body/raw/objisa/<folder>            # BodyParts3D, fetched by assets-src/body
python3 head.py "$R" ../../apps/bdy/public/models/body.json
blender -b --factory-startup -P head_mesh.py -- "$R"
blender -b --factory-startup -P words.py
python3 textures.py
blender -b --factory-startup -P room.py          # add "-- fast" for a quick, noisy bake
python3 ship.py                                  # copies to apps/snd/src/models what there is in work/
```

- **The head**: half of BodyParts3D's adult male, cut on the midline. `head.py` turns its organs into one
  solid (skin, fat, muscle, bone, brain, airways), paints the cut face from it, and shapes the tongue, jaw,
  lips and soft palate for each pose of the 44 sounds. `head_mesh.py` makes the surfaces and their morph
  targets. `apps/snd/src/sounds.js` puts the poses together into sounds.
  The shapes are BodyParts3D's; the mouth positions are ours, drawn from textbook descriptions of each
  sound, not measured from a speaker.
- **The room and the words**: our own. The room's light is baked with the galleries' helpers
  (`assets-src/art/roomlib.py`).

BodyParts3D, © The Database Center for Life Science licensed under
[CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). No Z-Anatomy part is used.

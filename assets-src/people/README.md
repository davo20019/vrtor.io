# People of Galilee and Judea, AD 30

The people and animals for `/galilee` (the storm on the lake, Mark 4:35-41) and `/jerusalem` (Palm Sunday, the
Temple, the Last Supper, Gethsemane, the burial, the empty tomb). Each file is one figure in one pose, or one
figure with one looping clip. `out/manifest.json` lists them all with their poses, triangles, sizes and a line each.

## What the files are

- `out/<figure>__<pose>.glb`: one still figure, under 8,000 triangles; `out/<figure>__<pose>.lo.glb` the same under
  1,500, with a 512 texture, for crowds and distance.
- `out/<figure>__<clip>.glb` (walk, idle, row, bail_loop, wave_branch): the figure skinned to the Rocketbox `Bip01`
  skeleton with one glTF animation named after the clip, in place (no root travel), looping.
- One mesh, one material (double sided, rough), one 1024 texture per file (KTX2, Basis ETC1S, mipmapped), Draco
  geometry. Metres, +Y up, the figure faces +Z.
- Origin: standing figures on the ground between the feet; seated figures on the top of what they sit on, with
  `extras.surfaceHeight` in the manifest the seat's height above their feet; lying figures on the surface under the
  body. `extras.hands` gives each hand's grip point (glTF x, y, z from the origin), for placing an oar, a pole or a rope.
- The donkey and the colt carry a folded mantle as the saddle (`extras.seat` is its top). `jesus__on_donkey` is a
  matched pair with `donkey__stand`: both have the donkey's origin and heading, so place the two files at the same
  point with the same rotation and he sits astride it. `burial__bier` has its poles at the height and spacing of `man3__carry_front`'s and `man8__carry_back`'s
  hands (`extras.poleHeight`, `extras.poleSpacing`).

The figures: `man1` to `man8` (25 to 65), `woman1` to `woman4` (20 to 45), `boy` (8), `girl` (9), and `jesus`. Jesus
has a head like the other men (dark hair, beard) with his mantle drawn over it and forward, so from the side and behind
you see the hood, hair at the temple and the line of the beard; the places show him only from the side and behind, and
his face is a calm, unremarkable one left in the shadow of the hood. Sleeping figures have their eyes closed.

## Loading in Babylon

The apps already self-host the decoders in `public/draco` and `public/ktx2`; point Babylon at them once, as
`apps/apo/src/capsule.js` and `apps/cyb/src/main.js` do:

```js
import { DracoDecoder, KhronosTextureContainer2, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};
KhronosTextureContainer2.URLConfig = { ...KhronosTextureContainer2.URLConfig, /* the four files in public/ktx2 */ };

// A still figure: load once, then place instances (one draw call per figure file).
const res = await SceneLoader.ImportMeshAsync('', `${BASE}people/`, 'man4__palm_raised.glb', scene);
const mesh = res.meshes.find((m) => m.getTotalVertices() > 0);
mesh.isPickable = false;
mesh.alwaysSelectAsActiveMesh = false;
for (const p of placements) {
  const inst = mesh.createInstance(p.name);
  inst.position.copyFrom(p.position);
  inst.rotation.y = p.yaw;
  inst.isPickable = false;
  inst.freezeWorldMatrix();
}
mesh.setEnabled(false);          // keep the source hidden; instances still draw
```

- Still figures: `isPickable = false` on everything (pickable big meshes slow the headset down), `freezeWorldMatrix()`
  once placed, and `material.freeze()` after the first frame. Use the `.lo` file past about 12 m.
- Several people of the same figure and pose are instances of one mesh: a crowd of 30 drawn from 10 files is 10 draw
  calls. Mix poses and mirror some (`scaling.x = -1` on an instance) for variety.
- Clips: `res.animationGroups[0]` is the clip; `start(true)` loops it. Skinned meshes cannot be instanced the same
  way; clone the root (`instantiateModelsToScene` on an `AssetContainer` from `LoadAssetContainerAsync`) for each
  walker, and start each clip at a different `from` frame so they do not move in step. Keep `isPickable = false`.
- The textures are sRGB colour with the ambient occlusion baked in: light them with the scene's sun and sky; no
  normal or roughness maps.

## Rebuilding

`./build.sh` rebuilds everything from the inputs in `SOURCES.md` (Blender 5, Python 3 with numpy, scipy and Pillow,
basisu); `./build.sh pose man4` remakes one figure's still poses. Steps: `dress.py` puts each figure's tunic and mantle
on it with Blender's cloth simulation (`work/<figure>-dressed.blend`), `atlas.py` paints its texture, `export.py`
moves it into each pose and lets the clothes settle again, `anim.py` makes the clips, `animals.py` and `burial.py` the
rest, `ktx2.py` swaps the JPEG textures for KTX2 and `manifest.py` writes the manifest. Poses are in `poses.py` (limb
directions, see `pose.py`), who is made in which pose in `plan.py`, the people themselves in `cast.py`.
Review renders (front, side, back of every file) go to `~/projects/vrtor-notes/people/previews`, outside the repository.

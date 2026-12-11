# A320 Cockpit 2 inspection

Inspected 2026-11-05. Model by davidmarton1987:
https://sketchfab.com/3d-models/a320-cockpit-2-5fb0c671a91042c1a9d8f2cf3e2df021

## Verdict

Promising visual base for a free browser VR cockpit experience. Closer live-viewer inspection confirms substantially more interior detail than the original thumbnail showed. Blender improvement work looks worthwhile, subject to source-file inspection and provenance checks. This is not yet a production-ready or dimensionally validated model.

## Directly observed in the live viewer

- Left and right instrument-panel areas, both sidesticks, seats and armrests.
- Center pedestal with modeled thrust levers, trim wheels, radio/control panels and keypad units.
- Roof trim and labeled overhead controls, including projecting knobs and switches.
- Rear cockpit door and a rear seat/harness visible from the center aisle.
- Main display areas and keypad-unit screens are blank; their surfaces need live instrument graphics. Some main-display areas show odd dark diagonal shading, requiring geometry/normals inspection after download.
- Panel labels exist and many are readable on screen, but some small lettering is soft. This is a desktop observation, not proof of readability in a headset.
- Some round parts and control housings have visibly angular silhouettes. Surface appearance can be improved without rebuilding the entire cockpit.
- Windows appear dark in the hosted preview; transparency/material behavior needs inspection in the actual engine with an outside environment.

Viewer screenshots saved locally under `output/cockpit-inspection/`: `a320-forward.png`, `a320-overhead.png`, `a320-copilot.png`, `a320-pedestal.png`, `a320-rear.png`, and `a320-rearwide.png`. They are screenshots of the published model, not Blender renders or exported production assets.

## Viewer metadata inspection

- Public model API: 537,648 triangles, 13 materials, 11 textures. This includes the exterior aircraft; it is not a cockpit-only count.
- Viewer scene graph: 753 total nodes, of which 135 are Geometry nodes. Many nodes use generic `Object_*` and `node*` names. Multiple nodes do not prove that each switch or lever is individually separable.
- Viewer material list: all 13 have disabled NormalMap and AOPBR channels, and zero EmitColor factor. Surface relief and lighting improvements are possible, but existing texture images may already contain baked shading.
- Public viewer texture metadata reports four 2048×2048 images, four 1024×1024 images, two 512×512 images, and one 32×32 image. Names identify these as base-color images. These are the published viewer's maximum variants, not a guarantee of the original archive's texture resolutions.
- Evidence retained as `a320-viewer-audit.txt` and `a320-viewer-textures.json` in the same output directory.

## Blender work to prioritize

1. Inspect source archive, import in a clean Blender process, and check scale, normals, UVs, mesh separation and missing textures. Preserve an untouched original.
2. Isolate the cockpit from unnecessary exterior geometry and name cockpit components clearly.
3. Resolve the display surfaces and prepare separate meshes/materials for dynamic instruments. Locate or separate controls that will move and establish their pivot points.
4. Improve only the close-up weak spots: small label textures, obvious polygonal silhouettes, seat surfaces, appropriate roughness/normal maps, and baked ambient occlusion where useful.
5. Export an optimized glTF/GLB and test on a physical headset with the actual clouds, instrument updates and audio. No frame-rate claim can be made from these counts alone.

The cockpit geometry is a visual starting point; flight behavior, instrument logic, sound and turbulence still require application code.

## Incomplete source inspection

The Download 3D Model button opens a Sketchfab login dialog in the available browser session. The official API download endpoint also requires authentication. No source archive was downloaded or reconstructed from the viewer. A login request was sent to the user. Blender is installed locally, but the live Blender MCP addon is not connected; a clean background Blender process is available once files are obtained.

Consequently, topology, actual source texture resolution, accurate scale, individual moving-control separation and source-file completeness remain unverified. No Blender modifications or website changes have been made.

## Attribution/provenance

The publisher labels the model CC BY 4.0, but supplies no description or upstream source credits. A page comment alleges reuse without permission; that comment is unsubstantiated and is not evidence establishing theft. Check any attribution/source records in the downloaded archive before public redistribution, and resolve credible upstream ownership issues if found. The earlier statement that the CC BY label alone settled reuse was too categorical.

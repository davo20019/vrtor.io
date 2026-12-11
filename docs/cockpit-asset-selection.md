# Commercial-airliner cockpit asset selection

Inspected 2026-11-05 for a browser/WebXR subject on vrtor.io. Scope: choose a realistic visual starting asset, not implement or certify a flight simulator.

## Decision

Select **Boeing 737 MAX Airplane Cockpit by AirStudios** as the preferred acquisition candidate. Among the six candidates reviewed, its published interior and live Sketchfab viewer show the strongest overall visual presentation: textured seats, yokes, overhead controls, panel markings, center pedestal, throttles and display surfaces. This is a visual judgment, not a verified dimensional or systems-accuracy claim.

- Purchase listing: https://www.cgtrader.com/3d-models/aircraft/aircraft-part/boeing-737-max-airplane-cockpit
- Live preview: https://sketchfab.com/models/1e2e2ddbebf84633b4cb6098333346dc/embed
- Listed price at inspection: $59.99. No purchase made.
- CGTrader lists an FBX file, 38 MB, textures, materials and UV mapping, under its Royalty Free License. The listing's file size is not a measured browser download budget or confirmation that all texture files are included in that size.
- Sketchfab API reports 970,320 triangles, 476,316 vertices, 30 textures, 87 materials, and no animations. Metadata should be rechecked against the delivered files.
- Paid acquisition required; Sketchfab does not expose it as a free download. Review the actual purchase license for shipping a converted model in a browser application before acquisition. The listing label alone is not a license audit.

## Comparison

Counts below are the public Sketchfab API's faceCount, textureCount and materialCount, not measurements of downloaded source files. Material count is not draw-call count.

| Candidate | Triangles | Textures / materials | Findings |
| --- | ---: | ---: | --- |
| AirStudios Boeing 737 MAX | 970,320 | 30 / 87 | Selected visual candidate; detailed interior in live viewer. Paid. Viewer uses cinematic effects; those are not proof of texture sharpness in VR. |
| AirStudios Airbus A320 | 494,821 | 13 / 70 | Strong runner-up with full-looking front cockpit and illuminated panels. Live viewer has substantial depth-of-field blur; cannot attribute that blur solely to textures. Paid. |
| A320 Cockpit 2, davidmarton1987 | 537,648 | 11 / 13 | Best free candidate to investigate further. CC BY 4.0 per publisher. Live viewer contains an exterior aircraft too; total counts include more than the cockpit. Close preview shows panel labels and textured trim, but full cockpit coverage was not established. |
| Boeing 737-800 Cockpit, hakai315 | 1,748,911 | 0 / 100 | CC BY 4.0. Creator explicitly states no roof, no overhead-button text and no animations. Published render shows simpler materials and blank displays. Too much reconstruction for the desired starting point. |
| Airbus Cockpit Interior, davidolaleye1 | 69,535 | 22 / 7 | Actually an A350 according to its creator. CC BY 4.0. Published preview shows simpler geometry/materials and a cutaway enclosure; weaker visual realism. |
| A320 Cockpit 3D Model - Game Optimised, ExtraX_ | 69,355 | 1 / 20 | Creator describes a Roblox-targeted model. Not downloadable; no license in API response. Metadata screening only, excluded from visual ranking. |

Source pages:

- https://sketchfab.com/3d-models/boeing-737-max-airplane-cockpit-1e2e2ddbebf84633b4cb6098333346dc
- https://sketchfab.com/3d-models/airbus-a320-airplane-cockpit-feaa475ce5824121be0380a42987007f
- https://www.cgtrader.com/3d-models/aircraft/commercial-aircraft/airbus-320-airplane-cockpit
- https://sketchfab.com/3d-models/a320-cockpit-2-5fb0c671a91042c1a9d8f2cf3e2df021
- https://sketchfab.com/3d-models/boeing-737-800-cockpit-d463256f98654b36af019d2d88bd5bbe
- https://sketchfab.com/3d-models/airbus-cockpit-interior-06ca045e131b4cfdac76ddbd55ed3b4a
- https://sketchfab.com/3d-models/a320-cockpit-3d-model-game-optimised-bbeeefc3d637486a8335331fc34b3afb

## Evidence and limits

Read publisher descriptions and public API metadata for all six candidates, visually examined five published preview images, and loaded the A320 Cockpit 2 and both AirStudios models in the live WebGL viewer. Captured live interior views of the AirStudios models. Evidence JSON, previews and screenshots are saved locally in `output/cockpit-inspection/`.

No source model archive was downloaded or imported. The free A320's official download endpoint requires authentication; the selected model requires purchase. Consequently, mesh separation, actual texture resolution, UV quality, missing-file checks, cockpit dimensions, rear enclosure completeness and performance remain unverified. No headset test was performed. This selection does not establish that this is the most realistic model on the entire market.

## Production acceptance after acquisition

1. Import the delivered FBX and inspect both seated views, rear wall, roof, sidewalls and windows with neutral lighting and no depth of field. Check label clarity at head-lean distances, scale, UVs and missing textures.
2. Verify separate or separable display surfaces and controls. Replace static display imagery with live instruments; the model supplies no flight systems or turbulence behavior.
3. Convert to glTF/GLB, remove hidden geometry, consolidate materials where appropriate and compress textures. Preserve nearby controls and readable labels. Measure draw calls and GPU memory rather than using polygon count alone.
4. Test in the existing VRtor WebXR shell on a physical target headset with clouds, audio and instruments active. Set the performance budget from measurements.
5. Validate aircraft proportions and instrument behavior against credible aircraft references and qualified pilot review before describing the experience as accurate.

No catalog entry, application code or deployment was changed during this selection.

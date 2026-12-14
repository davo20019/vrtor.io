# 3D asset credits

These files come from the Acento VR asset pipeline (accent.learnenglishsounds.com), which converted and optimized them for headsets.

## People and motion capture: Microsoft Rocketbox (MIT)

https://github.com/microsoft/Microsoft-Rocketbox

- `avatars/Female_Adult_04`, `avatars/Female_Adult_09`, `avatars/Male_Adult_05`
- `animations/*`: Rocketbox animation clips on the shared Bip01 skeleton
- `crowd/crowd.a1a787aa.glb`: seated crowd baked from Rocketbox adult avatars

Copyright (c) Microsoft Corporation. Licensed under the MIT License.

## Rooms and venues (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/)

- `rooms/cafe_misti.22c4cc62.glb`: "Cafe-Misti" by Simit Rajwadi, https://sketchfab.com/3d-models/cafe-misti-419c3293b0e54313be4b1f02845d606a. Cleaned up, walls added, lighting baked under the CC0 Poly Haven sky "kloofendal_48d_partly_cloudy_puresky".
- `venues/keynote_hall.96a1606d.glb` and `venues/keynote_hall.env.f59a7fbf.jpg`: "Keynote hall" (venue stage for great events) by QuarizonStudio, https://sketchfab.com/3d-models/venue-stage-for-great-events-d74b3baa5a74430fb3717cfa3d883476. Cropped, stalls seats removed, gaps backfilled from a panorama of it.

## Space: Mars

- `space/perseverance.glb`: "Mars 2020 Perseverance Rover", NASA 3D Resources, https://github.com/nasa/NASA-3D-Resources. NASA states these assets are free and without copyright. Courtesy NASA/JPL-Caltech. NASA does not endorse VRtor.
- `space/rock_07`, `space/moon_rock_03`, `space/ground/aerial_sand_*`: Poly Haven (https://polyhaven.com), CC0. Tinted for Mars.

## Taj Mahal

- **The model** (`/taj/models/taj.glb`) is VRtor's own, built from published survey sizes and measured photographs (`assets-src/taj/spec.md`).
- **Its stone** (`/taj/tex/`) is cut from photographs on Wikimedia Commons, evened out in light and colour, and drawn where there was none:
  - the great arch: inscription, inlay, recess and door: [Southern Portal - Taj Mahal - Agra 2014-05-14 3793.JPG](https://commons.wikimedia.org/wiki/File:Southern_Portal_-_Taj_Mahal_-_Agra_2014-05-14_3793.JPG) by Biswarup Ganguly, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
  - the side bays: [Section of Taj Mahal -Original Version.jpg](https://commons.wikimedia.org/wiki/File:Section_of_Taj_Mahal_-Original_Version.jpg) by Dey.sandip, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
  - the parapet: [Taj Mahal reflective tiles in normal exposure.JPG](https://commons.wikimedia.org/wiki/File:Taj_Mahal_reflective_tiles_in_normal_exposure.JPG) by Rob Pinion, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
  - the bands round the tomb's base: [Marble Relief Dado - Taj Mahal - Agra 2014-05-14 3917.JPG](https://commons.wikimedia.org/wiki/File:Marble_Relief_Dado_-_Taj_Mahal_-_Agra_2014-05-14_3917.JPG) by Biswarup Ganguly, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
  - inlaid borders: [Taj Mahal detail-1.jpg](https://commons.wikimedia.org/wiki/File:Taj_Mahal_detail-1.jpg) by David Castor, public domain
  - the flower reliefs: [Taj Mahal (22825225087).jpg](https://commons.wikimedia.org/wiki/File:Taj_Mahal_%2822825225087%29.jpg) by Gary Todd, [CC0](https://creativecommons.org/publicdomain/zero/1.0/)
  - the inlay over the hall arches: [Taj Mahal Main Marble Spandrel.svg](https://commons.wikimedia.org/wiki/File:Taj_Mahal_Main_Marble_Spandrel.svg) by Nina Garman, public domain
  - the cenotaphs: [Detail of the tomb in the Taj Mahal, Agra Wellcome V0046068.jpg](https://commons.wikimedia.org/wiki/File:Detail_of_the_tomb_in_the_Taj_Mahal%2C_Agra_Wellcome_V0046068.jpg) by Wellcome Collection, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  - the marble screen: [The Screen Enclosing the Sarcophagi in the Interior of the Taj, 28193801.jpg](https://commons.wikimedia.org/wiki/File:The_Screen_Enclosing_the_Sarcophagi_in_the_Interior_of_the_Taj%2C_28193801.jpg) by 19th-century photograph, public domain
  - the mosque and its twin: [Taj Mahal mosque-1.jpg](https://commons.wikimedia.org/wiki/File:Taj_Mahal_mosque-1.jpg) by David Castor, public domain
  - the great gate: [Taj Mahal gate-2.jpg](https://commons.wikimedia.org/wiki/File:Taj_Mahal_gate-2.jpg) by David Castor, public domain
- **Draco decoders** — Google Draco, Apache 2.0, copied from the existing Space experience. See [Draco license](https://github.com/google/draco/blob/main/LICENSE).
- Educational references: [UNESCO Taj Mahal](https://whc.unesco.org/en/list/252/), [official architecture](https://tajmahal.gov.in/architecture.aspx), [official exteriors](https://tajmahal.gov.in/the-taj-exteriors.aspx), [official outlying buildings](https://tajmahal.gov.in/outlying-building.aspx).

## Machu Picchu — free noncommercial educational walkthrough

The connected architectural reconstruction is **Machupicchu** by **Ministerio de Cultura Perú**, [source on Sketchfab](https://sketchfab.com/3d-models/machupicchu-d59370ac4a444628b95081f5bb7bbd02), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The publisher identifies the [original 3D Warehouse model](https://3dwarehouse.sketchup.com/model/8f9b368b9bf996b8cf7954975c0b336f/Machu-Picchu-Peru-english-description). All 32,759 triangles retained; coordinates centred/scaled, materials adapted with illustrative procedural stonework, compressed with Draco. Dimensions and current visitor routes are approximate. Catalog image `/assets/cards/machu-picchu.jpg` renders this adapted reconstruction. Detailed changes: [`/mpc/models/SITE-CREDITS.md`](/mpc/models/SITE-CREDITS.md).

Six optional laser-scanned learning closeups come from [CAST's Machu Picchu survey](https://gmv.cast.uark.edu/scanning-2/data/machu-picchu-3d-data/), [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/). Credit: Instituto Nacional de Cultura (Peru), Center for Advanced Spatial Technologies (University of Arkansas), and Cotsen Institute for Archaeology (UCLA). Detailed contributors, archive links, changes and restrictions: [`/mpc/models/CREDITS.md`](/mpc/models/CREDITS.md). All 4,064,071 triangles from the six published OBJ downloads are retained. Survey areas are separate captures, not registered into the reconstruction. This experience remains free without ads, subscriptions or paid-product promotion. Commercial reuse of the survey assets requires separate permission.

Learning references: [UNESCO](https://whc.unesco.org/en/list/274/), [Ministry of Culture research publication, volume I](https://www.machupicchu.gob.pe/wp-content/uploads/2024/05/1-6-MACHUPICCHU-INVESTIGACIONES-INTERDISCIPLINARIAS-TOMO-I.pdf), [Temple of the Condor discussion](https://www.machupicchu.gob.pe/wp-content/uploads/2022/02/08-Art.-Machu-Picchu-el-centro-sagrado.pdf).

Machu Picchu mountain backdrop: [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), SRTM/GMTED2010 data courtesy of the U.S. Geological Survey. Public-domain source data; [provider attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Heights beyond 10 km. Inside 10 km: Copernicus DEM GLO-30, Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The citadel model is placed on it by a landmark fit to OpenStreetMap (© OpenStreetMap contributors, ODbL), and summits the DEM loses are restored to OpenStreetMap's surveyed heights. Processing recorded in `/mpc/models/site-terrain.json` and `/mpc/models/CREDITS.md`.

Machu Picchu mountain colour: **Sentinel-2 cloudless 2016** by **EOX IT Services GmbH** (contains modified Copernicus Sentinel data 2016), [s2maps.eu](https://s2maps.eu), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Reprojected, resampled, smoothed to 10 m near the citadel and brightened; close by, drawn tree crowns and scrub break up its pixels. Tile URLs and processing recorded in `/mpc/models/andes-landscape.json`.

## Wright Flyer

- `cards/wright-flyer.jpg`: rendered from vrtor.io/fly, the Smithsonian National Air and Space Museum's 3D scan of the 1903 Wright Flyer (CC0), colored by VRtor. Sources: [`/fly/models/CREDITS.md`](/fly/models/CREDITS.md).

## Orca

- `cards/orca.jpg`: rendered from vrtor.io/orca: the University of Pisa Natural History Museum's 3D scans of a killer whale (C 301) and a bottlenose dolphin (C 281), CC BY-SA 4.0, adapted by vrtor; the orca's see-through body is drawn by vrtor. This image is shared under CC BY-SA 4.0. Sources: [`/orca/models/CREDITS.md`](/orca/models/CREDITS.md).

## Parachute

- `cards/parachute.jpg`: rendered from vrtor.io/jump. Terrain, aerial imagery and buildings © swisstopo (free geodata, OGD); distant relief Mapzen/USGS; horizon imagery Sentinel-2 cloudless 2016 by EOX (CC BY 4.0). The canopy and harness are drawn by vrtor; the jumper is a Microsoft Rocketbox avatar (MIT), repainted. The helicopter in the app is "EC135" by NG (sketchfab.com/XRTL), CC BY 4.0, modified.

## Cybertruck

- `cards/cybertruck.jpg`: rendered from vrtor.io/cyb. The model is VRtor's own geometry, built from Tesla's published dimensions and Owner's Manual illustrations and measured against photos from Wikimedia Commons (credits in assets-src/cybertruck/refs/web/SOURCES.md, not shipped). No Tesla logos or wordmarks are reproduced. Cybertruck is a trademark of Tesla, Inc.; Tesla does not endorse VRtor.

# Fly like a bird (/soar): sources

Everything in the valley is built from open data, processed by `scripts/prepare-soar-lauterbrunnen.py` and
`scripts/prepare-soar-falls.py`. Accessed 2026-12-11.

| What | Source | Licence |
| --- | --- | --- |
| Heights of the 12 x 12 km core (swissALTI3D, 2 m, resampled to 3.9 m) | swisstopo | swisstopo free geodata (OGD), attribution |
| Aerial photographs of the core (SWISSIMAGE, 0.49 m a pixel and coarser) | swisstopo | swisstopo free geodata (OGD), attribution |
| Photographs of the surroundings to 48 km (SWISSIMAGE, coarser levels) | swisstopo | swisstopo free geodata (OGD), attribution |
| Heights beyond the core | Mapzen Terrain Tiles, data courtesy of the U.S. Geological Survey and others | Open data, attribution |
| Imagery of the horizon beyond 48 km | Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016) | CC BY 4.0 |
| Waterfalls, their streams and the two Lütschine rivers (`terrain/falls.json`, `terrain/river.json`) | © OpenStreetMap contributors | ODbL 1.0 |
| Draco and Basis (KTX2) decoders in `draco/`, `ktx2/` | Google, Binomial, Babylon.js | Apache 2.0 |

Nearby trees (`terrain/woods.bin`) are estimates from SWISSIMAGE © swisstopo. The brightness and
positions come from the photographs. Heights and species are illustrative. Run `scripts/prepare-soar-woods.py`
after preparing the terrain, and `scripts/prepare-soar-foliage.py` to draw the branches and leaves.

Made here, from nothing: the rock of the cliffs, the waterfalls' water and mist, the wings, the birds, the paragliders,
the clouds and every sound (synthesised in the browser). The thermals are placed on sunny meadows by hand; their strength
is typical, not measured.

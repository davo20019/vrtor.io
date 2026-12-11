# Credits: Total eclipse (Luxor, 2 August 2027)

**The eclipse**
- **Sun, Moon and planets**: JPL ephemeris DE421 (public domain), read with Skyfield (MIT).
- **The Moon's edge** (in `src/eclipse.json`): heights from NASA's Lunar Reconnaissance Orbiter (LOLA), through the CGI Moon Kit, NASA's Scientific Visualization Studio, https://svs.gsfc.nasa.gov/4720. Public domain. NASA does not endorse this site.
- **Stars**: Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991).
- **The corona and the flames** (`sky/`): drawn by us. They are a guess (`assets-src/ecl/corona.py`).

**The Colossi** (`models/`)
- **Shape**: "Colossus Of Memnon, Western Thebes, Upper Egypt" by INSIGHT, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), https://sketchfab.com/3d-models/colossus-of-memnon-western-thebes-upper-egypt-2a30e1459c1345b5959853136f5c4449. A laser scan made by INSIGHT and MAFTO, with the permission of Egypt's antiquities council and the German mission's Hourig Sourouzian. We made it lighter, stood it upright, and reshaped a second copy into the north Colossus, after photographs.
- **Colours** (`models/*.ktx2`): from photographs by Diego Delso (https://delso.photo), "Colosos de Memnón, Luxor, Egipto, 2022-04-03", DD 131, 132, 133 and 135, Wikimedia Commons, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Laid on the scan by us. These two files are CC BY-SA 4.0 as well.

**The place**
- **Hills and plain** (`land/`): Copernicus DEM GLO-30. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. The cliffs are sharpened by us.
- **Colours of the land**: contains modified Copernicus Sentinel data 2026 (Sentinel-2, 2 August 2026).
- **Houses, road and walls** (`src/site.json`): © OpenStreetMap contributors, ODbL, https://www.openstreetmap.org/copyright. Heights and colours are ours.
- **Ground close up** (`tex/earth*.webp`): "Dry Ground Rocks", Poly Haven, CC0.
- **Trees, palms, crops, rope fence, sheet, eclipse glasses**: ours.

**Code**: KTX2 decoder (`ktx2/`), Babylon.js and Basis Universal, Apache 2.0; see its README.

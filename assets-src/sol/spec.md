# Solar System (/sol): where it comes from, and what is approximate

`fetch.sh` downloads the sources, `fetch_dem.py` the heights, `prepare_maps.py` makes apps/sol/public/maps (1024 px, first download), hi (2048 to 4096 px, and slopes, fetched when a world is held) and sky; `fetch_elements.py` asks JPL Horizons for the elements and the test's positions. Sources and licences: apps/sol/public/CREDITS.md.

## Positions

- Planets: JPL's approximate elements, table 1 (1800 to 2050). `npm test` in apps/sol checks three dates against Horizons: within 0.15 degrees.
- Pluto and Ceres: fixed elements for 10 December 2026; within a degree or so over 25 years. The moons: the same elements with their true periods; Jupiter's are within 2 degrees in 2000 and 2045. Our Moon: the largest terms of its theory, within 0.1 degrees.
- The orrery squeezes distance (0.6 m x AU^0.42) and makes up sizes. Directions from the Sun are true.
- The asteroid and Kuiper belts are drawn at random in the right zones, not listed.

## Worlds

- Spin axes: IAU. In the hand each axis leans by its true tilt; Venus and Uranus are north up by the IAU rule and turn backwards. Pluto is shown north up (really about 120 degrees over), the moons upright. All turn at a made-up pace.
- Moons of a held world: true relative sizes (Enceladus a little too big to be seen), nearer than they are.
- Relief from measured heights: the Moon (LOLA), Mars (MOLA), Mercury, Ceres, Pluto and Charon (`fetch_dem.py`, USGS; flat where New Horizons saw nothing), a little strengthened. Io, Europa, Ganymede and Callisto have no published heights: bright patches are taken as slightly higher, only a hint of it. Mercury's, the Earth's, Enceladus's and Triton's pictures also carry shading of their own.
- Air: single scattering worked out per pixel, the thickness of the visible edge exaggerated about three times so it can be seen at arm's length. Titan's floating haze layer is placed by eye.
- Jupiter and Saturn, closer than their pictures are sharp (0.1 degrees): wisps made up, following the clouds there.
- Colour added to black and white mosaics: Europa, Ganymede, Callisto, Triton, Charon (its red pole placed by hand), Venus's radar.
- Filled in, never seen: Pluto's and Charon's south, Triton's north, parts of Ganymede and Callisto.
- Mars: brightness from the Thermal Emission Spectrometer's albedo, detail from Viking's mosaic, colour by ours; the summer ice caps are filled in where the mosaic shows strips.
- Io: USGS's 1 km colour mosaic. The side facing away from Jupiter is the sharp one, and is shown first.
- Some maps are brightened to be seen (`gain` in bodies.js). Titan is a plain ball of haze; the colour is ours.
- Uranus and Neptune: Irwin et al. 2024. Uranus's rings are left out. Neptune's bands are a little stronger than real; its spot and clouds come from an artist's map after Voyager.
- Saturn's rings: opacity measured by Cassini; the lit side uses single scattering, the dark side what comes through. By night the lit face of the rings faintly lights the globe (by eye).
- The Sun: spots and faculae photographed by SDO's HMI on 30 March 2022 (one side) and 15 June 2022 (the other), within 35 degrees of the equator. The granules are made up, and larger than real; so is the darkening to the edge (by eye), the corona and the flames. Far dimmer than real, so it is comfortable to look at.

## Scales

- True size: 1 m = 31,890 km (the Earth 40 cm, the Sun 43.6 m). The gaps are not real.
- True distance: 1 m = 10 million km (the Sun 14 cm, the Earth 1.3 mm at 15 m, Neptune at 451 m), average distances in one line.

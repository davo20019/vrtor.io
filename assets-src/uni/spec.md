# The universe (/uni): what is where, and how we know

One map, in light years from the Sun, Galactic axes (Babylon's left-handed frame): x = towards l = 270, y = the north Galactic
pole, z = the middle of the Galaxy. Everything is drawn from that, at any scale from 1 to 60 billion light years a metre
(`apps/uni/src/map.js`). Distances beyond the local universe are today's (comoving), from redshift, in flat Planck 2018
cosmology (H0 67.66, matter 0.3111): first light at 45.27 billion light years, 13.79 billion years ago.

## Rebuild

    python3 fetch_desi.py RAW           # reads the catalogues' RA, Dec, Z from the release's public bucket
    python3 -I build_data.py RAW ../../apps/uni/public/data [cosmo stars milky near far web photos cmb]

RAW also needs, under the names at the top of build_data.py:

| file | from |
|---|---|
| hyg.csv.gz | HYG 4.4, codeberg.org/astronexus/hyg (data/hyg/CURRENT/hyg_v44.csv.gz) |
| western.json | Stellarium, skycultures/western/index.json |
| lvdb.csv | Local Volume Database 1.1.3, comb_all.csv (github.com/apace7/local_volume_database) |
| cf4.tsv | VizieR J/ApJ/944/94/table2 |
| hunt.tsv | VizieR J/A+A/673/A114/clusters |
| img/ | PIA10748, PIA15416 (NASA), the ESO and ESA/Hubble pictures in apps/uni/public/CREDITS.md, ESA's Planck map |

## What is real

- **Stars**: 109,389, places and brightness from HYG 4.4 (mostly Hipparcos). Far ones are uncertain: past about 1,000 light
  years a Hipparcos distance can be out by a third or more. Gaia's catalogue would be better, but its licence (CC BY-NC 3.0 IGO)
  doesn't let us hand it on.
- **Constellations**: 17, joined star to star, so they come apart as the real ones would. Brightness is worked out for where you are.
- **Star clusters** 6,818 and **globular clusters** 155, where they were measured to be.
- **Neighbours**: 988 galaxies of the Local Volume Database. 14 photographs at their true size, place and tilt.
- **Near universe**: 55,838 galaxies of Cosmicflows-4, distances measured without redshift.
- **The cosmic web**: 1,759,513 galaxies and quasars of DESI DR1, of the 11,316,443 in its clustering catalogues (DR1 has 18.7
  million objects in all, of which 13.1 million galaxies, 1.6 million quasars and 4 million stars). Two parts: every one in a thin
  slice along the celestial equator (the two fans, about 851,000), and a fair random sample of the rest.
- **First light**: Planck's temperature map, in its true place on the sky.
- **Named places**: Virgo, Fornax, Norma (Great Attractor), Perseus, Coma, Hercules, Shapley, the Bootes Void and the Sloan Great
  Wall, at their catalogue places.
- **The farthest quasar**: J1504+6252, redshift 8.13, Euclid, announced 24 November 2026. 29.9 billion light years. From news
  reports, as the catalogue entry was not out: check when it is.
- **The ruler**: baryon acoustic oscillations, 147.1 Mpc (Planck 2018), 480 million light years.

## What is not

- Colours on the web say what kind a galaxy is (yellow: DESI's bright ones; orange: luminous red; blue: emission line; green:
  quasar; pale: Cosmicflows). Brightness and size of the dots are ours; the middle of the map is dimmed as it shrinks, or it would
  be one white blaze. Cosmicflows' dots are tinted warm and blue at random.
- The survey's fans and gaps are where DESI looked, not the universe's shape. Redshifts include the galaxies' own speeds, so
  clusters are drawn out into streaks that point at us.
- The Milky Way's shape is R. Hurt's drawing (NASA/JPL-Caltech); its thickness is ours. The same model, seen from inside, is the
  band in the opening sky, so its knots are not where the sky's are.
- A photograph has no back and no thickness: from behind you see it mirrored. LMC, SMC, M82, Cen A, M51, M104 and M87 face us
  as they do in the sky. Which edge of a tilted galaxy is the near one is assumed for some. Andromeda is in ultraviolet, with its
  middle filled in smoothly.
- Planck's map near the plane of the Milky Way is their reconstruction.
- What was happening on Earth: rounded dates, in `apps/uni/src/cosmos.js`.

## Speed

Files 19.5 MB, of which the first view needs 4.5. At most about 30 draws of points and 1.85 million points. In the headset it starts with about half of the web and
adds or drops points to hold 72 frames a second, each a little brighter as there are fewer (`steady` in main.js).

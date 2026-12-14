# Jerusalem (/jerusalem): input sources

Downloaded inputs stay out of the repository (raw files in a local notes folder); the scripts here rebuild
`apps/jerusalem/public` from them.

| Input | Where | Used by |
| --- | --- | --- |
| Copernicus DEM GLO-30 tiles N31 E035, N31 E034, N32 E035 and neighbours | https://copernicus-dem-30m.s3.amazonaws.com/ | `prepare_terrain.py` |
| OpenStreetMap features (Temple Mount walls, gates, churches, pools, streets, Mount of Olives road) | https://api.openstreetmap.org/ (positions copied into `apps/jerusalem/src/site.js`) | `site.js` |
| JPL planetary ephemeris DE422 | https://ssd.jpl.nasa.gov/ftp/eph/planets/bsp/de422.bsp | `sky_ephemeris.py` |
| Hipparcos catalogue (bright stars) | https://heasarc.gsfc.nasa.gov/W3Browse/all/hipparcos.html | `sky_ephemeris.py` |
| Poly Haven textures (2k JPG): rock_boulder_dry, stone_wall, rock_surface, rocky_terrain_02, dry_ground_rocks, bark_willow, old_planks_02, white_plaster_rough_01, sparse_grass | https://polyhaven.com/textures | `prepare_textures.py` |
| Poly Haven models (1k glTF): boulder_01, rock_09 | https://polyhaven.com/models | `rocks.py` |
| freesound recordings (ids in `prepare_sound.py` and `apps/jerusalem/public/CREDITS.md`) | https://freesound.org/s/{id}/ | `prepare_sound.py` |
| The people, the donkey, the colt and the sheep | the VRtor people pipeline's `out/` folder (commit 19755a7) | `copy_people.py` |
| The ground round the tomb (`tomb_ground.json`, heights over the chamber floor on a 1 m grid) | sampled from the built terrain (`world.ground.at`) | `scarp.py` |
| World English Bible | https://worldenglish.bible/ | captions in `apps/jerusalem/src/stops.js` |

Published measurements (numbers are in `spec.md` with where each came from):

- Charles Warren and Claude R. Conder, *The Survey of Western Palestine: Jerusalem*, Palestine Exploration Fund, 1884.
- Mishnah, tractate *Middot*; tractate *Pesachim* 10.
- Flavius Josephus, *Jewish War* 5.136-247; *Jewish Antiquities* 15.380-425.
- Leen Ritmeyer, *The Quest: Revealing the Temple Mount in Jerusalem*, Carta, 2006.
- Benjamin Mazar, *The Mountain of the Lord*, 1975; Eilat Mazar, *The Walls of the Temple Mount*, 2011.
- Ronny Reich and Eli Shukron, the Pool of Siloam excavations (2004-2011); Nahshon Szanton et al., "Pontius Pilate in
  Jerusalem: The Monumental Street from the Siloam Pool to the Temple Mount", *Tel Aviv* 46 (2019).
- Nahman Avigad, *Discovering Jerusalem*, 1983 (the Upper City, the Palatial Mansion, the Burnt House).
- Virgilio Corbo, *Il Santo Sepolcro di Gerusalemme*, 1981-82; Shimon Gibson and Joan E. Taylor, *Beneath the Church
  of the Holy Sepulchre*, PEF, 1994; Martin Biddle, *The Tomb of Christ*, 1999.
- Amos Kloner, "Did a Rolling Stone Close Jesus' Tomb?", *Biblical Archaeology Review* 25:5 (1999).
- Karel Vriezen's (1970-74) and Dieter Vieweger's excavations under the Church of the Redeemer (bedrock under the Muristan).
- Israel Antiquities Authority reports on the Kishle (First Wall, Herod's palace).

Not used, waiting on the owner:

- The Wuppertal 3D model of Herodian Jerusalem (CC BY-NC-SA 4.0, DOI 10.57899/bkf2-pv55): its server did not answer.
- Photogrammetry scans on Sketchfab (the Western Wall, the Pool of Siloam steps, the Garden Tomb): need a signed-in
  download.

# The human heart (/hrt): a normal adult heart, every part, beating

A separate subject from /bdy so the heart can be shown in full detail: every part grabbable, a real beat,
valves that open and close, the electrical system. Built with the building-3d-replicas skill. Units mm, CT
frame (x to the patient's left, y to the back, z up) until export.

## Sources

| What | Source | Licence |
|---|---|---|
| Shape of the walls, chambers, aorta and pulmonary trunk roots, valve rings; muscle-fibre directions; ventricular coordinates | Rodero C, Strocchi M, et al. 2021, average of 19 healthy adults' end-diastolic CT (statistical shape model), Zenodo 4593739 | CC BY 4.0 |
| Coronary arteries and cardiac veins; where the RV papillary muscles stand | BodyParts3D 4.0 (DBCLS), the /bdy heart, carried onto the CT shape by register.py and warp.py | CC BY 4.0 |
| Every size and motion number not in those | refs/literature.md (each with its paper) | facts |

## Checks so far

| Check | Built | Reference |
|---|---|---|
| LV muscle volume | 135.3 cm3 | dataset 135.34 |
| LV / RV end-diastolic volume | 126.6 / 149.8 mL | dataset 126.5 / 149.7 |
| Mitral ring | 35.6 x 29.1 mm, perimeter 98.6 | Henry 2022 M 38 AL-PM; Pouch 2014 SL 28.5 |
| Tricuspid ring perimeter | 115.8 mm | Muraru 2022 M 116 +- 12 |
| LV / RV wall thickness | 8.5 / 3.7 mm | KB 2020 LV basal M 9.0 +- 1.4 |
| BodyParts3D onto CT, after the warp | 1.9 to 2.7 mm rms per chamber | |

## Pipeline

fetch.sh -> surfaces.py (closed surface per labelled part) -> bp3d.py, register.py, warp.py (BodyParts3D heart
onto the CT) -> walls.py (triangle budget, coordinates kept) -> valves.py (valves_params.json) -> motion.py
(motion_params.json; cavities.py measures the chambers) -> review_*.py renders in review/.

## Decisions

- Valves are built on the CT's own rings, not taken from BodyParts3D: its leaflets are in one state only, lie
  5 to 11 mm off the CT rings, and its pulmonary cusps landed up to 33 mm off centre. Where each leaflet sits
  comes from this heart's landmarks: the anterior mitral leaflet faces the aortic valve, the aortic coronary
  cusps are centred on the coronary ostia, the septal tricuspid leaflet on the septum, the pulmonary valve's
  facing commissure towards the aortic valve.
- The closed mitral is solved chord by chord: each leaflet's published length, less the coaptation zone, and
  the tenting depth split each chord (the closure line comes out curved close to the posterior ring).
- LV papillary muscles from BodyParts3D are 53 to 62 mm long (chordae included) and one stands near the
  septum: they will be built at their published positions and sizes instead.
- The beat is two displacement fields over the CT points (ventricular systole, atrial filling), calibrated on
  chamber volumes with muscle volume kept; every other part takes its motion from the wall it is mounted on.

## Built since

- Great vessels (vessels.py): BodyParts3D's vessels as voxel skeletons (centreline and radius), splined, joined
  to the CT stubs on square cuts 22 mm above the valve rings; radii scaled to the CT stub where they meet (one
  adult to another: clamped to 0.8-2.2x), branches no wider than 0.9x their parent.
- Look (surface.py, apps/hrt/src/tissue.js): colours of fresh tissue per vertex; epicardial fat as geometry
  (up to 1.3 mm) along the main coronary vessels; creases darker; a clear coat, fine relief on rest positions.
- Inside the walls (endo.py): trabeculae as columns with cross links, moderator band 20.3 mm (published
  16.2 +- 2.3, 11.3-24.3), crista terminalis 6.2-4.2 mm, pectinate muscles, fossa ovalis rim.
- Electricity (conduction.py): eikonal activation; atrial muscle 0.88 m/s for a 105 ms P wave, ventricular
  0.39 m/s for a 95 ms QRS (both within textbook ranges); last activated: the LV's anterior base (Durrer:
  posterior base). Contraction follows it: vsys and afill in four bands by activation time (cycle_bands.py).
- Checks: check_inside.py (nothing inside the heart comes out through its walls), motion volumes.

## Known differences and open work

- The pulmonary ring is oval (36 x 22 mm) in the averaged CT; a real one is round. Built as measured.
- Sizes now from refs/literature.md section 14: LV trabeculated segments (Kawel 2012, Dawson 2011), LAA and RAA
  pectinate counts and LAA thickness, fossa ovalis 14.1 x 12.1 mm, vessel walls. Still guesses: the thickness of
  a single trabecula, the RV's, RA pectinate thickness, the limbus, arch-branch walls.
- Blood flow (flow.py, apps/hrt/src/blood.js): paths through both sides of the heart, moved on each stretch's
  clock at the published peak velocities (Chiang 1989); blood waits behind shut valves. Particles follow the
  beat with the global (unbanded) motion.
- The aorta and pulmonary trunk now start at their ventricle, lofted through the CT stub's own sections (no
  seam), and move with it; the LV's last activated region is posterobasal, as Durrer found.
- Not yet tested on a headset (budget: 300k triangles, 4.4 MB GLB).

## The real heart (2026-12-10)

/hrt opens on one real heart; the model above is its "working model". An average of 19 CTs is smooth, so however it
was lit it looked like plastic, and cutting it showed hollow shells.

| What | Source |
|---|---|
| The scan | Human Organ Atlas, donor LADAF-2021-17 (a man of 63; Laboratoire d'Anatomie des Alpes Francaises), whole heart, HiP-CT at 19.85 um, ESRF, doi:10.15151/ESRF-DC-1634390196, CC BY 4.0 (read at 0.3176 mm from the atlas's public bucket: real/fetch_scan.py). Fixed in formalin, 70% ethanol, agar gel |
| The atlas | Sci. Adv. 12, eadz2240 (2026), doi:10.1126/sciadv.adz2240 |

Pipeline: real/build.sh. segment.py (tissue from gel: muscle by a threshold, fat by what is left over the gel's own
shading) -> regions.py (which chamber) -> clots.py (what was left in the chambers) -> mesh.py, simplify.mjs (420,000
triangles, 0.08 mm off) -> register.py (turned to stand as in the chest, by 11 landmarks on the CT average) -> bake.py,
paint.py (colours) -> real.glb; volume.py -> real-volume.bin (the solid, 0.42 mm, for the face of a cut); beat.py ->
real-beat.bin (the CT average's calibrated beat, as a coarse displacement grid).

Checks: 323 cm3 of tissue, 46 of it fat; 107 x 137 x 81 mm with its cut vessels. Quest 3, headset not worn: 84 to 90 fps with
the heart 35 cm away, whole and cut.

What isn't measured, or differs from life:
- Colours are painted from the scan's density: X-rays see no colour.
- The heart stopped squeezed: the left ventricle's cavity is a slit and its wall is thick. The beat starts from there,
  at 60% of a living heart's movement, and stops when the heart is cut (the solid doesn't move).
- The turn to the chest is within about 11 mm rms over the landmarks (one adult onto the average of 19).
- The named places (apps/hrt/src/anatomy.js) were found by eye in the slices by someone who is not an anatomist. The venae cavae
  aren't named: their openings weren't certain. An anatomist's check is wanted.
- Grabbing, cutting and two-hand scaling were tried in the headset with simulated hands only.

<!-- Research notes for apps/gal. Pictures named refs/... were studied, not kept: they are not in this repository, and their sources are listed below. -->

# Galápagos marine animals: measured proportions, colour and swimming

Compiled 2026-12-11 for procedural VRtor replicas (side and top outlines plus fins, vertex-shader swimming).
Four groups, researched in parallel; each group keeps its own source keys and full citations at the end of its part.
Conventions: TL total length, SL standard length, FL fork length, DW disc width, SCL/CCL straight/curved carapace length, SVL snout-vent length.
Tags: "derived"/[calc] = arithmetic on a published number; [M]/[est] = measured by us on a named image or drawing (about 2 to 15% error); "proxy" = a related species stands in, named each time; DISAGREE = sources differ.
Images and line drawings: refs/, credited in SOURCES.md. Files tagged REFONLY / REFERENCE_ONLY are FAO copyright: look, do not ship or trace into shipped assets.

Contents
- Part A. Sharks: scalloped hammerhead, whale shark, Galápagos shark, whitetip reef shark
- Part B. Rays and jacks: Pacific eagle ray, golden cownose ray, bigeye trevally
- Part C. Reef fish: Pacific seahorse, barberfish, king angelfish, yellowtail surgeonfish
- Part D. Tetrapods: black turtle, Galápagos sea lion, Galápagos penguin, marine iguana

Galápagos National Park rule for all species: keep at least 2 m from wildlife.


---

## Part A. Sharks: scalloped hammerhead, whale shark, Galápagos shark, whitetip reef shark

All lengths metric. %TL = percent of total length. Sources cited inline; image and document list in sources_sharks.md. Line drawings and photos in refs/ (hammerhead_*, whaleshark_*, galshark_*, whitetip_*).
Downloads of source PDFs: dl/sharks/ (untrusted data, text extracted with pdftotext).

---

### 1. Scalloped hammerhead (Sphyrna lewini)

#### 1.1 Size

| Item | Value | Source |
|---|---|---|
| Max TL | about 370-420 cm | Compagno 1984 FAO Sharks of the World Vol 4 Pt 2, p. 546 (ad123e34.pdf) |
| Males mature | 140-165 cm, reach >= 295 cm | same |
| Females mature | about 212 cm, reach >= 309 cm | same |
| Birth | 42-55 cm | same |
| FishBase Lm | 210.5 cm (range 140-273); FishBase max 430 cm TL | FishBase (cross-check; agrees with FAO female maturity) |
| Length-weight | W(g) = 0.00347 TL(cm)^3.10 (FishBase, Bayesian, fetched 2026-12-11) -> 1.5 m: 19 kg, 2.0 m: 47 kg, 2.5 m: 94 kg, 3.0 m: 166 kg (computed here). FishBase max published weight 152.4 kg | FishBase summary Sphyrna-lewini |
| Galápagos (Wolf/Darwin) tagged animals | 1.2-2.3 m TL (Wolf Jul 2007), 1.4-2.2 m (Wolf Oct 2007), 1.5-2.0 m (Darwin Oct 2007) | Hearn et al. 2010, Mar Biol 157: 1899-1915, Table 2 (PMC3873083) |
| Galápagos schools | "mainly made up of females"; daytime schools at fixed sites (Shark Point/Wolf, Darwin Arch), dispersing offshore at night | Hearn et al. 2010; Ketchum et al. 2014 Mar Biol 161: 755-767 (abstract) |

Model default for Darwin/Wolf: 2.0 m TL female (range 1.5-2.5 m), ~47 kg.

#### 1.2 Proportions (% TL)

No published morphometric table of large adults was found. Two sets combined:
(a) Gilbert 1967, Table 5 (pp. 82-84), per-mille of TL by size class (Gilbert, C.R. 1967. A revision of the hammerhead sharks (family Sphyrnidae). Proc. U.S. Natl. Mus. 119(3539): 1-88; public domain US Gov; archive.org item united-states-national-museum-proceedings_1967_119_3539). Values read from the page render, converted to %.
(b) Royer et al. 2020 (Anim Biotelemetry 8:11, CC BY 4.0), Table 2: fin sizes of 4 adult males 244-263 cm TL, Hawaii.
(c) FAO 1984 diagnostic ranges for adults.

| Measure (%TL) | E. Pacific 400-599 mm, mean (n=8) | E. Pacific 600-799 mm, mean (n=4) | Atlantic >1000 mm (n=1, largest examined 1755 mm) | Adult (Royer 2020 / FAO) | Use for 2 m adult |
|---|---|---|---|---|---|
| Head (cephalofoil) width | 27.6 (26.0-29.1) | 26.8 (25.6-27.7) | 24.0 | FAO: 24-30 %TL, "mostly above 26%" | 25.5 |
| Internarial distance | 20.0 | 19.6 | 17.5 | - | 17.5 |
| Snout to mouth symphysis (preoral) | 7.8 | 7.0 | 4.6 | FAO: preoral 1/5-1/3 of head width; Gilbert: snout ~1/3 head width small, ~1/5 large -> 4.8-5.1 | 5.0 |
| Head length (snout to last gill slit) | 23.4 | 22.5 | 19.7 | - | 20.0 |
| Snout to 1st gill slit | 18.9 | 17.4 | 16.2 | - | 16.3 |
| Snout to 1st dorsal origin | 29.2 | 27.3 | 23.0 (one W. Pacific >1000: 28.2) | FAO: D1 origin over or slightly behind pectoral insertions | 26 (flag: single-specimen scatter) |
| Snout to 2nd dorsal origin | 61.3 | 59.1 | 55.1 | - | 57 |
| Between D1 and D2 bases | 21.0 | 22.8 | 22.7 | - | 22.7 |
| Snout to pectoral insertion | 22.2 | 21.5 | 17.7 | - | 18.5 |
| Snout to pelvic insertion | 44.6 | 44.2 | 39.0 (W. Pac. 46.4) | - | 42 |
| Orbit horizontal diameter | 2.35 | 2.18 | 1.4 | - | 1.4 |
| D1 base | 10.4 | 9.9 | 9.4 | Royer: D1 "length" origin-to-rear-tip 33-38 cm on 244-263 cm = 13.0-14.8 | 9.5 |
| D1 height (vertical) | not in Gilbert table | | | Royer adults: 34-43 cm = 13.9-16.8 (mean 15.1) | 15.0 |
| D2 base | 3.6 | 3.5 | 3.5 | - | 3.5 |
| D2 lobe (inner margin / free rear tip) | 4.9 | 4.85 | 4.8 | FAO: inner margin about 2x D2 height, tip nearly reaching upper caudal origin | 4.8 |
| D2 height | 2.1 | 2.1 | 2.3 | - | 2.3 |
| Anal base / lobe / height | 5.2 / 3.9 / 2.9 | 4.9 / 3.9 / 3.0 | 5.3 / 4.0 / 2.9 | FAO anal base 4.3-6.4 | 5.2 / 4.0 / 2.9 |
| Pectoral base | 5.2 | 5.3 | 5.0 | Royer pectoral "length" origin-to-rear-tip 21-22.5 cm = 8.0-8.8 | 5.0 |
| Pectoral height (span, base to tip perpendicular) | - | - | - | Royer: 29-35 cm = 11.4-13.7 (mean 12.5) | 12.5 |
| Pectoral anterior margin | - | - | - | Gilbert text: 1/2-2/3 head length, about equal to D1 height | ~13-14 |
| Pelvic base | 5.4 | 5.15 | 5.0 | - | 5.0 |
| Caudal fin length (dorsal margin) | 31.4 | 30.8 | 28.4 | Gilbert text: "caudal fin nearly a third of TL"; lower lobe 1/3-2/5 of upper | 28.5 upper, 10.5 lower |
| Precaudal length | - | - | - | Royer adults: PCL 173-181 on 244-263 = 67.6-70.9 (mean 69.5); FL 189-202 = 75-77 | 69.5 |

Shape notes (Gilbert 1967 pp. 42-43; FAO 1984 p. 546):
- Anterior head margin broadly arched with a prominent median indentation and a shallow scallop each side about halfway between nostril and midline; posterior blade margins angle back; outer rear corner of each blade lies behind the mouth corner.
- Snout tip to rear insertion of the blades < half the head width (FAO). Mouth width 1/5-1/4 of head width (Gilbert); mouth broadly arched; jaws' symphysis behind a line through rear of orbits.
- Eyes at the blade tips; rear ends of eyes slightly ahead of upper jaw symphysis (FAO).
- D1 tall, broad, strongly falcate distal margin, origin over or slightly behind pectoral insertion; D1 rear tip well ahead of pelvic origins. D2 low, with long rear tip reaching almost to the upper caudal origin. Anal larger than D2, deeply notched (FAO: "deeply notched posterior anal margin" in field marks; "shallowly concave" in diagnostic: FAO contradicts itself).
- Pectoral ~2/3 as broad as long; dorsal fin taller than pectoral: D1:pectoral height ratio 1.13-1.23 (mean 1.17) in adults (Royer 2020).
- Lower caudal lobe narrow and long, sloping back ~35 deg from vertical (Gilbert). Upper caudal margin nearly straight; terminal lobe ~1/5 of caudal length.
- Cephalofoil depth/thickness: not found in a numeric source. Blades are dorsoventrally flattened, "narrow-bladed" (FAO). Flag: needs measurement from photos/CT (no number).

Allometry (flag): head width, head length, eye and caudal all decline relative to TL with growth (Gilbert table), and fins (pectoral, dorsal, caudal lengths) grow with positive allometry in 32-130 cm animals (Sternes & Higham 2022, J Fish Biol / see biomechanics.ucr.edu PDF). The ">1000 mm" Gilbert column is a single specimen; use FAO/Royer for adult values where they disagree.

Line drawings to trace (public domain): Kato et al. 1967 Fig. 42 (refs/hammerhead_kato1967_fig42_lateral_ventralhead.png, 227 cm male, lateral and underside of head) and Gilbert 1967 Plate 10B (refs/hammerhead_gilbert1967_pl10B_head445mm.png, photo of a 445 mm wide head from below). Kato 1967 also notes the free rear tip of D2 is about twice the D2 height in S. lewini, and young have longer, narrower heads (use adult head width 24-30% TL, not the juvenile photo).

#### 1.3 Colour

FAO 1984: "Colour grey-brown above, white below, with dusky to black pectoral fin tips." Gilbert 1967 (Variation section): "progressive darkening of the tips of the pectoral fins with increasing size and age, so that in large specimens these extremities are black." (Dusky tips on D2/lower caudal lobe: not confirmed in these two sources; check photos.) Hex estimates: table below.

Hex estimates (photos viewed: refs/hammerhead_*):
| Part | Albedo (NOAA deck photo, artificial light, hammerhead_noaa_side) | In water, Cocos ~15 m (hammerhead_cocos_peters) |
|---|---|---|
| Back and upper flank | #9a795e measured (warm grey-brown; deck light is yellow, so true tone is greyer: use ~#8a8274) | #1abeda (lit side, very cyan) |
| D1 | slightly paler than back in the deck photo (#d8ccb1 is a specular highlight, ignore) | same as back |
| Underside of head and belly | white to off-white (deck photo #bc8a5e is in shadow and yellow-lit) | #aee1ef |
| Pectoral tips, underside | dusky to black in large animals (Gilbert, FAO) | #134478 (darkest part of the fish) |
| Water behind | | #03a6cd |
Method: median RGB of a patch, measured on 960 px Commons previews (script scripts_sharks/sample.py). Underwater photos carry the water's blue cast, so the 'albedo' values come from photos in white light (deck or flash) and the in-water values show what the eye sees at ~10-20 m. Treat hex values as estimates (+/- one shade), not measurements.

#### 1.4 Swimming kinematics

| Parameter | Value | Source |
|---|---|---|
| Mode | carangiform (typical carcharhiniform) with marked head yaw | Lowe 1996 JEB 199: 2605 (abstract), Kajiura et al. 2003 Zoology 106: 19-28 |
| Tail-beat period, adults (2.0-2.7 m males, free-swimming, Hawaii) | dominant period 1.98-2.38 s (day), 1.98-2.29 s (night) -> 0.42-0.50 Hz | Royer et al. 2020, Table 3 |
| Juvenile kinematics | TBF and stride length rise linearly with speed; most economical 0.75-0.9 L/s | Lowe 1996 (abstract); Lowe 2001 Mar Biol (abstract) |
| Speed near Wolf school | circling sharks at Shark Point mean 0.44 m/s (~0.2 BL/s for 2 m) ; Darwin-Wolf transits 0.87-0.88 m/s straight-line | Hearn et al. 2010 |
| Body roll | adults swim rolled: day 48% of time >30 deg roll, mean dominant roll 41 deg, roll period ~4 min; night 82% of time >30 deg, mean 60 deg, period ~13 min; rolling alternates sides (dorsal fin used as lift surface, dihedral with lower pectoral) | Royer et al. 2020 (abstract, Table 3, Fig 1) |
| Body roll (great hammerhead, for comparison) | 50-75 deg, up to 90% of time | Payne et al. 2016 Nat Commun (cited in Royer 2020 intro) |
| Schooling | polarized daytime schools over seamounts/islands, mixed sexes with females dominating; displays: lateral tilting, head-shaking, corkscrew swimming, "hitting with snouts" | Compagno 1984 FAO quoting Klimley & Nelson |
| Juvenile S. lewini, captive (Hoffmann, Warren & Porter 2017, J Exp Biol 220: 3336-3343) | 0.73 BL/s at 1.3 Hz tail beat; undulation frequency highest in the anterior body ("double oscillation": head yaws at a higher frequency than the tail beats); S. lewini has a laterally compressed anterior trunk and undulates with LOWER amplitude than the bonnethead | values quoted in Porter et al. 2020 Discussion (Drones 4: 78); abstract of Hoffmann et al. 2017 |


Head yaw amplitude for S. lewini: not obtained (Lowe 1996, Kajiura et al. 2003 and Hoffmann et al. 2017 full texts blocked, JEB PDF 403). Flag as missing. Proxy from wild carcharhinids (see 3.4): head yaw peak-to-peak 0.11-0.13 BL at 1.15-1.5x the tail frequency, head wave leading the tail by ~0.2 BL. Hoffmann et al. say S. lewini amplitude is lower than in the bonnethead, so use the low end (~0.10 BL) and the adult tail frequency 0.42-0.50 Hz from Royer et al. 2020 (head ~0.5-0.7 Hz).

#### 1.5 Diver behaviour

- Adult schools "rather timid and very difficult to approach when they used SCUBA, so that much of their work must be done by free-diving" (Klimley & Nelson, quoted in FAO 1984 p. 546). Under bait they approach closely, then leave.
- At Wolf, survey divers hang mid-water at 15-20 m with backs to the reef (Hearn et al. 2010). No published approach distance found; bubble-shyness is widely reported by divers but no numeric source located (flag).

---

### 2. Whale shark (Rhincodon typus)

#### 2.1 Size

| Item | Value | Source |
|---|---|---|
| Darwin Island (Galápagos) | 82 sharks photo-ID'd Jul 2011-Nov 2013; 4-13.1 m TL; 81 of 82 female; 91.5% (75) adult females 9-13.1 m, mean 11.35 ± 0.12 m SE; 74 of 75 with distended bellies; immature 4-8 m, mean 5.33 m. Sizes by laser photogrammetry (47) or visual (35). Seen July-December (207 of 211 sightings), mean depth 18.7-28.0 m, preferred 20-30 m | Acuña-Marrero et al. 2014, PLoS ONE 9(12): e115946 (PMC4281130) |
| Darwin pregnancy re-tested | ultrasound/blood of 22 females: no embryos or egg cases; follicles in two 11-12 m sharks; >11 m females mature but not shown pregnant | Endangered Species Research 50: 125-131 (2023), abstract (int-res.com/abstracts/esr/v50/p125-131) |
| Max size | 17-18 m or even 21.4 m suggested; uncommon >12 m; 12.1 m most recently accurately measured | Compagno 2001, FAO Sharks of the World Vol 2, p. 206-207 (x9293e12.pdf) |
| Maturity | males adolescent 3.9-5.4 m, adult 7.05-10.26 m recorded; females immature to 7.6 m; pregnant female 10.6 m weighed 16 t | same |
| FishBase | Lm 5.0 m (4.4-5.6) [flag: FAO says females immature up to 7.6 m, so FishBase Lm looks male-based]; max published weight 34 t | FishBase Rhincodon-typus |
| Mass | Pauly isometric W(t) = 0.0075 TL(m)^3 (quoted by FAO) -> 11.35 m: 11.0 t; 12 m: 13.0 t. FishBase W(g)=0.00389 TL(cm)^3.12 -> 11.35 m: 13.2 t. Measured: 10.6 m pregnant female 16 t (Joung et al. 1996 via FAO) | FAO 2001 p. 207; FishBase |

Model default for Darwin: 11.4 m TL adult female, ~13 t, with a distended abdomen behind the pectorals.

#### 2.2 Proportions (% TL)

Main table: Bigelow & Schroeder 1948, Fishes of the Western North Atlantic Pt 1, Mem. Sears Found. Mar. Res. 1(1), pp. 189-191 (archive.org fishesofwesternn01teev, "No known copyright restrictions"): mounted female 5,302 mm from Acapulco (AMNH). Caveat: a mounted (stuffed) juvenile, not an adult.

| Measure (%TL) | B&S 1948, 5.30 m ♀ | Second source / note | Use for 11 m adult |
|---|---|---|---|
| Snout to outer nostrils | 1.0 | Garrick 1964 notes B&S's nostril and mouth figures are reversed relative to the embryo (embryo: nostril 0.6, mouth 1.0) | 0.5-1.0 |
| Snout to mouth (preoral) | 0.5 | mouth "virtually terminal" (FAO 2001) | 0.5 |
| Eye horizontal diameter | 0.5 | eye "minute", centre slightly behind mouth angle; spiracle about eye-sized, a little behind and above | 0.5 |
| Mouth width | 16.3 | B&S text: mouth width nearly as great as head breadth | 16 |
| Internarial | 10.8 | nostril space about 2/3 of mouth width | 10.8 |
| Gill openings 1st/2nd/3rd/4th/5th length | 8.8 / 9.3 / 8.9 / 8.0 / 6.6 | 2nd and 3rd longest; 3rd-4th over pectoral origin | same |
| Snout to pectoral origin | 18.0 | | 18.0 |
| Snout to 1st dorsal origin (pre-D1) | 39.7 | FAO: D1 origin well ahead of pelvic origins, D1 insertion over pelvic bases. Garrick 1964: fins further rearward in adults than embryo | 40 |
| Snout to pelvic origin | 46.1 | | 46 |
| Snout to 2nd dorsal origin | 62.1 | | 62 |
| Snout to anal origin | 63.0 | FAO: anal origin opposite first third of D2 base | 63 |
| Snout to upper caudal origin (precaudal) | 73.6 | | 73.6 |
| D1 height / base | 6.9 / 8.5 | Garrick 1964: D1 relatively higher in adult than embryo; B&S: "nearly an equilateral triangle", free rear tip a little shorter than base | 7.5 / 8.5 |
| D2 height / base | 2.8 / 3.2 | B&S: D2 about 1/3 area of D1, free rear tip a little longer than base | 2.8 / 3.2 |
| Anal height / base | 2.7 / 2.7 | | 2.7 / 2.7 |
| Pectoral outer (anterior) margin | 15.9 | B&S text: pectoral 1/6-1/7 of TL. FAO 2001: pelvic anterior margin ~0.3 x pectoral anterior margin | 16 |
| Pectoral inner margin / distal margin | 4.4 / 14.4 | | 4.4 / 14.4 |
| Caudal upper (dorsal) margin | 26.4 | FLAG: B&S text on the same page says "upper lobe about 22% of total length, lower lobe about 45% as long as upper"; FAO 2001: dorsal caudal margin "less than a third" of TL. Garrick 1964: caudal lobes much shorter in adult than embryo | 24 (between 22 and 26.4) |
| Caudal lower lobe (anterior margin) | 11.8 | 45% of upper (text) = 9.9-11.9 | 11 |
| Interspace D1-D2 | 13.9 | | |
| Interspace D2-caudal | 8.3 | | |
| Interspace anal-caudal | 10.0 | | |
| Pectoral origin to pelvic origin | 28.3 | | |
| Pelvic origin to anal origin | 16.8 | | |
| Trunk breadth at pectoral origin | 18.5 | Whitehead et al. 2022 (Mar Biol, abstract only, UAV of 26 juveniles, La Paz): body width falls near-linearly from ~18% PCL at mid-body to ~10% PCL at the rear (= ~13% TL to ~7% TL using PCL 73.6% TL); relative width did not change with size | 18.5 at pectorals |
| Trunk height at pectoral origin | 14.2 | | 14.2; Darwin females deeper behind pectorals (distended belly) |

Ridges: each side has two prominent dermal ridges starting close together high on the shoulders; the lower runs the whole trunk and becomes the lateral keel on the peduncle and onto the caudal base; the upper divides ahead of D1, both branches ending in front of, under, or behind D2. A mid-dorsal ridge from the head to D1 in some specimens (B&S 1948, p. 191). FAO 2001 counts "prominent ridges on sides of body with the lowermost one expanding into a prominent keel". In practice three lateral ridges per side above the keel area in adults (Garrick 1964: a third ridge must appear with growth). Upper precaudal pit present, no lower pit.

Head: strongly flattened above, dorsal profile concave in front of gills, broadly rounded/truncate in front; mouth at the front edge, transverse, hardly arched (B&S). Head and mouth are the widest part of the animal in top view.

Caudal: lunate/semilunate, upper lobe raised steeply, no subterminal notch in adults (B&S; Garrick 1964). Caudal fin height (vertical span tip to tip): no direct number found; flag. With upper lobe ~24 %TL at a steep angle and lower lobe ~11 %TL, the vertical span is of order 25-30 %TL (estimate, not sourced).

#### 2.3 Colour and pattern

- FAO 2001: checkerboard of white or yellow spots and horizontal and vertical stripes on a grey, bluish, reddish or greenish brown back; abruptly white or yellowish underside.
- B&S 1948: dark grey to reddish or greenish brown on back, sides and upper pectorals; round white or yellow spots, 2-3 inches (5-7.6 cm) across on a 38-ft (11.6 m) shark, smallest and most crowded on the head, largest and most scattered rearward; a variable number of narrow white/yellow transverse stripes; lower parts plain white or yellow; lips and mouth lining whitish.
- Photo-ID uses the flank area behind the 5th gill slit above the pectoral (left side at Darwin: Acuña-Marrero et al. 2014). No published count of stripes/rows found (flag). Pattern from photos: see hex table below.

Hex estimates (photos viewed: refs/whaleshark_*):
| Part | Flower Garden Banks, flash-lit side view (whaleshark_fgbnms_side) | Darwin, Galápagos, ambient light (whaleshark_galapagos_green) |
|---|---|---|
| Flank base between spots | #393d26 (dark olive-brown) | #172b44 (blue-grey) |
| Top of head | #076363 (blue-green cast) | |
| Spots and stripes | #f7ffed (near white, 621 px brightest patch) | pale blue-white |
| Belly | #bbe1d3 (white with a green cast) | white patch behind pectoral #1672b2 in shadow |
| Pectoral upper side | #084032 with spots continuing onto it | |
| Water | #00238a | #153060 |
Pattern seen in the FGBNMS photo: on the head, small crowded spots with no stripes; behind the gills, pale vertical stripes about one spot-row apart with one column of larger spots between each pair; 2-3 pale longitudinal ridges/lines along the upper flank; spots continue onto D1, pectorals and caudal fin; underside abruptly white below a line from the mouth corner to the pelvic fins. Kato 1967 Fig. 26 (refs/whaleshark_kato1967_fig26_lateral.png) shows the same layout as a line drawing.
Method: median RGB of a patch, measured on 960 px Commons previews (script scripts_sharks/sample.py). Underwater photos carry the water's blue cast, so the 'albedo' values come from photos in white light (deck or flash) and the in-water values show what the eye sees at ~10-20 m. Treat hex values as estimates (+/- one shade), not measurements.

#### 2.4 Swimming kinematics

| Parameter | Value | Source |
|---|---|---|
| Mode | slow, low-frequency tail strokes with a lunate caudal; long glides on descent | Meekan et al. 2015 |
| Active swimming speed (away from surface) | mean 0.58-0.81 m/s (7 m and 4 m sharks, Ningaloo) -> ~0.1-0.2 BL/s | Meekan, Fuiman, Davis, Berger & Thums 2015, Frontiers in Marine Science 2: 64, doi:10.3389/fmars.2015.00064 (CC BY) |
| Tail-beat (stroke) frequency | median 0.35-0.65 Hz (CV 33-41%); stroke amplitude very variable (CV 117-276%). Glide thresholds set at 3 tailbeats = 4.8 s (7 m) and 10 s (4 m) | same, Results and Methods |
| Gliding | gliding = 46-60% of descent duration; descents 8-49% faster than ascents but at shallower angles; ascents cost 1.9x (large) and 1.5x (small) horizontal swimming | same |
| Surface ram filter feeding speed | 1.1 m/s mean, 85% of open mouth below the surface (Yucatán; 4.4-6.2 m sharks) | Motta et al. 2010, Zoology 113: 199-212 (abstract, PubMed 20817493) |
| Feeding effort | stroke rate and amplitude increase while surface feeding (3 of 4 sharks), ~20% of time feeding | "Whale sharks increase swimming effort while filter feeding...", J Exp Biol 223: jeb224402 (2020; D.E. Cade among authors), abstract only |
| Darwin depth use | mostly 10-50 m, preferred 20-30 m; one dive to 226 m | Acuña-Marrero et al. 2014 |

Disagreement flag: speed 0.6-0.8 m/s (cruising, Meekan et al.) vs 1.1 m/s (feeding at the surface, Motta): different behaviours, both valid.

#### 2.5 Behaviour near snorkellers/divers

- Western Australia (Ningaloo) rules: swimmers must not approach within 3 m of the head or body or 4 m of the tail; 250 m approach-zone radius; one vessel in the zone; max 10 swimmers in the water (DBCA whale shark management page; Ningaloo Atlas code of conduct; older DBCA brochure said 1 m: superseded).
- Galápagos National Park general rule: keep >= 2 m from wildlife, no touching (Darwin Foundation / Galápagos Conservancy park rules pages; operator copies). No whale-shark-specific Galápagos distance found.
- At Darwin, whale sharks pass divers who hang on the reef edge at 15-25 m (survey dives, Acuña-Marrero et al. 2014); residence ~2 days.

---

### 3. Galápagos shark (Carcharhinus galapagensis)

#### 3.1 Proportions (% TL), Garrick 1982, Table 63 (p. 129)

Source: Garrick, J.A.F. 1982. Sharks of the genus Carcharhinus. NOAA Tech. Rep. NMFS Circ. 445, 194 pp. Public domain (US Gov). https://spo.nmfs.noaa.gov/content/circular-445-sharks-genus-carcharhinus
Table 63 gives 10 specimens 663-2475 mm. Below: the three largest (closest to divers' sharks), plus the 663 mm Galápagos juvenile for the allometry trend.
Measurements are point-to-point from snout tip ("snout tip to X").

| Measure (%TL) | ♀1572 Revillagigedo | ♂2360 Guatemala | ♂2475 Guatemala | ♀663 Galápagos (juv) | Use for adult model |
|---|---|---|---|---|---|
| Snout to outer nostrils | 2.7 | 2.6 | 2.5 | 3.7 | 2.6 |
| Snout to eye (preorbital) | 6.3 | 6.2 | 5.7 | 7.1 | 6.0 |
| Snout to mouth (preoral) | 6.8 | 6.3 | 6.0 | 7.4 | 6.3 |
| Snout to 1st gill opening | 18.2 | 19.3 | 18.2 | 20.2 | 18.6 |
| Snout to 3rd gill opening | 20.5 | 22.6 | 21.4 | 22.5 | 21.5 |
| Snout to 5th gill opening (head length) | 22.0 | 24.7 | 23.2 | 24.4 | 23.3 |
| Snout to pectoral origin | 21.4 | 24.0 | 22.4 | 23.6 | 22.6 |
| Snout to pelvic origin (prepelvic) | 49.3 | 49.3 | 48.6 | 49.8 | 49.1 |
| Snout to 1st dorsal origin (pre-D1) | 30.2 | 31.1 | 29.7 | 30.6 | 30.3 |
| Snout to 2nd dorsal origin (pre-D2) | 62.6 | 63.7 | 63.4 | 62.9 | 63.2 |
| Snout to anal origin | 62.9 | 63.6 | 63.1 | 63.0 | 63.2 |
| Snout to upper caudal origin (precaudal length) | 72.8 | 74.9 | 74.5 | 73.9 | 74.1 |
| Snout to lower caudal origin | 72.3 | 74.2 | 73.5 | 73.0 | 73.3 |
| Internarial width | 6.0 | 6.3 | 6.0 | 6.2 | 6.1 |
| Mouth width | 9.2 | 8.7 | 7.8 | 8.4 | 8.6 |
| Mouth length | 4.4 | 5.3 | 4.5 | 4.6 | 4.7 |
| Gill slit length 1st / 3rd / 5th | 3.2/3.4/2.6 | 2.8/3.2/2.0 | 2.6/3.4/2.2 | 2.6/2.8/2.0 | 2.9/3.3/2.3 |
| Eye horizontal diameter | 1.6 | 1.3 | 1.3 | 2.4 | 1.4 |
| D1 base | 9.9 | 9.9 | 9.4 | 9.5 | 9.7 |
| D1 posterior margin | 4.0 | 4.0 | 3.7 | 3.5 | 3.9 |
| D1 height | 10.7 | 11.0 | 9.6 | 9.5 | 10.4 |
| D2 base | 3.7 | 4.1 | 3.5 | 3.5 | 3.8 |
| D2 posterior margin (free rear tip region) | n/a | 3.9 | 3.9 | 3.9 | 3.9 |
| D2 height | 2.6 | 2.6 | 2.6 | 2.6 | 2.6 |
| Anal base / post. margin / height | 3.7/3.9/3.3 | 4.8/3.8/3.8 | 4.2/3.5/3.4 | 3.8/3.6/2.9 | 4.2/3.7/3.5 |
| Pectoral base | 6.4 | 6.6 | 6.3 | 5.9 | 6.4 |
| Pectoral anterior margin | 21.1 | 22.9 | 22.6 | 17.8 | 22.2 |
| Pectoral distal (trailing) margin | 17.5 | 19.1 | 19.0 | 12.5 | 18.5 |
| Pectoral greatest width | 10.4 | 11.0 | 10.5 | 8.6 | 10.6 |
| Pelvic base / anterior margin / distal margin | 5.0/6.4/6.0 | 6.8/6.4/6.1 | 6.1/6.0/5.9 | 5.0/5.7/4.7 | 6.0/6.3/6.0 |
| Clasper length (males) | - | 9.2 | 9.3 | - | 9.2 (adult ♂) |
| Caudal upper lobe (dorsal caudal margin) | 27.3 | 27.5 | 27.2 | 26.1 | 27.3 |
| Caudal lower lobe | 14.2 | 14.8 | 14.5 | 12.5 | 14.5 |
| Trunk width at pectoral origin | 13.2 | 12.3 | 11.3 | 11.6 | 12.3 |
| Trunk height at pectoral origin | 12.7 | 12.4 | 11.5 | 10.2 | 12.2 |

Notes from the same account (Garrick 1982, pp. 126-130):
- Low interdorsal ridge on the back midline; upper precaudal pit strong, lower weak.
- Snout moderately long, bluntly rounded. Front of eye slightly ahead of front of mouth.
- D1 origin over posterior third of the pectoral inner margin; D1 apex acute to sharply rounded. D2 origin about over anal origin; D2 free rear tip 1.3-1.7 x D2 height.
- Pectoral origin below 4th gill opening (or between 3rd and 4th). Pectorals long, slender, pointed.
- Allometry: pectoral anterior margin grows from ~18 %TL (66 cm) to ~22-23 %TL (2.4 m); eye shrinks from 2.4 to 1.3 %TL; preorbital 7.1 -> 5.7-6.2.
- Colour in life (Kato 1964, quoted by Garrick): "Dorsal surface and side plain brownish-gray, sometimes with greenish tinge; sides light gray with metallic green tinge; ventral surface yellowish white; undersides of pectoral fin tips dusky to dark." Fin tips and trailing edges dusky but not black, especially pectoral underside.
- Max body depth: Garrick only gives trunk height at pectoral origin (~12 %TL); the deepest point in carcharhinids is around the D1 origin (30 %TL). See 3.x for a second source.

#### 3.2 Size (Galápagos shark)

| Item | Value | Source |
|---|---|---|
| Max TL | possibly 370 cm; females > 300 cm, males >= 292 cm | Compagno 1984 FAO Vol 4 Pt 2, p. 475 (ad123e26.pdf) |
| Maturity | males 170-236 cm, females ~235 cm (FAO); Hawaii: males 205-239 cm, females 215-245 cm | FAO 1984; Wetherbee, Crow & Lowe 1996, Env Biol Fish 45: 299-310 (abstract) |
| Birth | 57-80 cm (FAO); just over 80 cm in Hawaii (Wetherbee 1996) | |
| Garrick 1982 | "growing to at least 3.0 m TL" | Garrick 1982 p. 128 |
| FishBase | Lm 230 cm (215-245); max 370 cm; max published weight 85.5 kg; W(g) = 0.00525 TL(cm)^3.08 -> 2.0 m: 64 kg, 2.5 m: 128 kg, 3.0 m: 224 kg (computed). Flag: the regression mass at 2.5-3 m exceeds FishBase's max published weight; the regression is a genus-level Bayesian estimate | FishBase Carcharhinus-galapagensis |
| At Darwin/Wolf | No published size distribution found; Galápagos shark = 19.4% of total fish biomass at Darwin/Wolf (stereo-video), common on SE sides | Salinas-de-León et al. 2016, PeerJ 4: e1911 (PMC4867720) |

Model default: 2.4 m TL adult, ~110 kg (regression), range 1.8-3.0 m.

#### 3.3 Colour

- Kato 1964 quoted by Garrick 1982 (above): brownish-grey back/sides with greenish tinge, light grey sides with metallic green tinge, yellowish white belly, undersides of pectoral tips dusky to dark.
- FAO 1984: "Colour brownish-grey above, white below; tips of most fins dusky but not black or white; an inconspicuous white band on flank."
- Agreement: both say dusky (not black) fin tips, especially pectoral undersides. Flank band only in FAO.

Hex estimates (photos viewed: refs/galshark_*):
| Part | Specimen on concrete, flash (galshark_am_specimen_side, CC BY 4.0) | In water, Revillagigedo (galshark_revillagigedo_minton) |
|---|---|---|
| Back | #676560 (neutral brown-grey) | #1d335e |
| Top of head | #4d4c48 | |
| D1 | as back | #132144 |
| Lower flank / belly | #cfd0cb (off-white) | #867f81 (lit belly, pinkish grey) |
| Pectoral fin, upper | #3f3f41 (darker than back, dusky tip) | #293a4e |
| Ground / water | concrete #9d9792 (reference grey) | #172eab |
The white flank band (FAO) is visible as a pale wedge entering the flank above the pelvic fin in the Revillagigedo photo. The boundary between dark back and pale belly runs along the lower third of the body.
Method: median RGB of a patch, measured on 960 px Commons previews (script scripts_sharks/sample.py). Underwater photos carry the water's blue cast, so the 'albedo' values come from photos in white light (deck or flash) and the in-water values show what the eye sees at ~10-20 m. Treat hex values as estimates (+/- one shade), not measurements.

#### 3.4 Swimming kinematics

No Galápagos-shark-specific tail-beat or speed study was found (the HIMB accelerometer project has Galápagos shark deployments but no numbers located). Use two wild carcharhinid drone studies as proxies (same genus, similar build; flag as proxy):

| Parameter | C. limbatus, wild adults ~1.7 m (Porter et al. 2020) | C. perezi, wild, Bahamas (Kajiura et al. 2022) | Use for Galápagos shark |
|---|---|---|---|
| Speed (BL/s) | 0.75 ± 0.18 | 0.36 ± 0.06 (range 0.26-0.50) | 0.4-0.6 BL/s cruising (~1.0-1.4 m/s at 2.4 m) |
| Tail-beat frequency (Hz) | 0.82 ± 0.24 | 0.53 ± 0.08 (0.41-0.67) | 0.5-0.7 Hz |
| Tail peak-to-peak amplitude (BL) | 0.26 ± 0.08 (caudal tip) / 0.24 (whole-body summary) | 0.20 ± 0.06 (caudal peduncle) | 0.20-0.24 |
| Head yaw peak-to-peak amplitude (BL, snout tip) | 0.13 ± 0.03 | 0.11 ± 0.04 | 0.11-0.13 |
| Head yaw frequency (Hz) | 1.23 ± 0.37 (higher than tail) | 0.62 ± 0.11 (15% above tail) | ~1.15-1.5 x tail frequency |
| Strouhal | 0.25 | 0.28 | 0.25-0.28 |
| Stride length | 0.98 BL per beat | - | |
| Phase offset head vs tail wave | 0.20 ± 0.15 BL | - | |

Sources: Porter, Ruddy & Kajiura 2020, Drones 4(4): 78 (CC BY 4.0; NSF PAR copy https://par.nsf.gov/servlets/purl/10216518), Results 3 and 3.3. Kajiura, Loyer, Ruddy & Porter 2022, J Fish Biol 100: 1311-1314, doi:10.1111/jfb.15035 (NSF PAR https://par.nsf.gov/servlets/purl/10328655), Table 1.

Behaviour: often swims a few metres above the substrate; comes to the surface to feed or investigate; aggregates but no coordinated schools; "hunch" threat display (arched back, raised head, lowered caudal and pectorals, twisting/rolling swim) like the grey reef shark (FAO 1984 p. 475).

#### 3.5 Diver behaviour

FAO 1984 p. 475: "In waters where they are abundant they often closely attend divers, and may show attraction to their swimfins and hands." Limbaugh (1963, Clipperton): small Galápagos sharks very abundant and aggressive; startled sharks circle back bringing others; feeding stimuli can cause frenzy. A fatal attack in the Virgin Islands was attributed to this species. No published approach distance found (flag). Model: curious close passes (1-3 m is plausible but unsourced).

---

### 4. Whitetip reef shark (Triaenodon obesus)

#### 4.1 Proportions (% TL), Taniuchi 1975, Table 1 (p. 168)

Source: Taniuchi, T. 1975. Reef whitetip shark, Triaenodon obesus, from Japan. Japanese Journal of Ichthyology 22(3): 167-170. https://www.jstage.jst.go.jp/article/jji1950/22/3/22_3_167/_pdf (measurements follow Bigelow & Schroeder 1948, point-to-point from snout tip). Table is an image in the PDF; values read from the page render.

| Measure (%TL) | ♂ adult 1259 mm (SCUM 554) | ♀ young 885 mm (SCUM 602) | Use for adult model |
|---|---|---|---|
| Snout to outer nostrils | 1.5 | 1.9 | 1.5 |
| Snout to eye (preorbital) | 3.9 | 4.2 | 3.9 |
| Snout to mouth (preoral) | 2.8 | 3.1 | 2.8 |
| Snout to 1st gill opening | 14.3 | 14.6 | 14.3 |
| Snout to 5th gill opening (head length) | 18.8 | 18.9 | 18.8 |
| Snout to pectoral origin | 17.9 | 19.2 | 17.9 |
| Snout to pelvic (ventral) origin | 47.6 | 46.1 | 47.6 |
| Snout to 1st dorsal origin (pre-D1) | 35.3 | 34.4 | 35.3 |
| Snout to 2nd dorsal origin | 62.4 | 60.1 | 62.4 |
| Snout to anal origin | 62.1 | 60.2 | 62.1 |
| Snout to upper caudal origin (precaudal) | 76.5 | 75.7 | 76.5 |
| Internarial (inner corners) | 4.1 | 4.1 | 4.1 |
| Mouth width / length | 9.2 / 4.9 | 8.6 / 4.5 | 9.2 / 4.9 |
| 3rd gill opening length | 3.4 | 2.8 | 3.4 |
| D1 base / posterior margin / height | 8.0 / 3.8 / 8.7 | 8.7 / 4.3 / 8.7 | 8.0 / 3.8 / 8.7 |
| D2 base / posterior margin / height | 6.1 / 3.3 / 5.6 | 6.6 / 3.9 / 6.2 | 6.1 / 3.3 / 5.6 |
| Anal base / posterior margin / height | 5.8 / 2.9 / 4.6 | 5.8 / 2.9 / 4.9 | 5.8 / 2.9 / 4.6 |
| Pectoral base / anterior / distal / posterior (inner) margin | 5.5 / 14.5 / 13.4 / 4.4 | 4.9 / 14.1 / 12.1 / 4.9 | 5.5 / 14.5 / 13.4 / 4.4 |
| Pelvic base / anterior / posterior margin | 5.4 / 6.9 / 6.6 | 4.8 / 7.2 / 6.0 | 5.4 / 6.9 / 6.6 |
| Caudal dorsal lobe (upper lobe) | 23.5 | 25.2 | 23.5 |
| Caudal ventral lobe | 13.1 | 13.0 | 13.1 |
| Depth of caudal notch | 2.7 | 2.7 | 2.7 |
| Eye horizontal diameter | 1.5 | 2.0 | 1.5 |

Text in the same paper: trunk slender, no lateral keels or ridges; no interdorsal ridge; upper precaudal pit well developed. Head short, depressed, head length ~1/5 TL. Pectoral anterior margin = snout-to-1st-gill length. D1 origin behind pectoral inner corners by the length of the D1 rear tip; D1 rear tip almost at pelvic origin. D2 "a little smaller than first dorsal, its base about three-fourths of first dorsal base". Anal like D2, origin opposite D2 origin. Caudal ventral lobe a little less than half the dorsal lobe; terminal sector 1/4 of dorsal lobe.

Cross-check with FAO (Compagno 1984, FAO Species Catalogue Vol. 4 Part 2, pp. 535-538, genus Triaenodon diagnosis; FAO licence: reference only): "preoral length subequal to internarial space and much less than mouth width" (Taniuchi: preoral 2.8 vs internarial 4.1 vs mouth width 9.2: preoral < internarial here, a mild disagreement; FAO measures preoral differently, probably to the mouth's front, Taniuchi to the mouth from snout tip; treat as consistent order of magnitude). FAO: D2 height 1/2 to 3/4 of D1 height (Taniuchi 5.6/8.7 = 0.64 OK). FAO: pectoral length origin to free rear tip 3/5 to 2/3 of anterior margin. FAO: pectoral origin under interspace of 4th-5th gill slits to under 5th (Taniuchi: pectoral origin 17.9 vs 5th gill 18.8, consistent). FAO: D1 origin well behind pectoral free rear tips, D1 midbase much closer to pelvics than to pectorals, free rear tip slightly ahead of/over/behind pelvic origins.

Not measured by either source: maximum body depth and width. FAO calls the body "moderately slender"; Taniuchi "trunk slender". Randall (1977, Pacific Science 31: 143-164) reportedly gives depth relative to precaudal length but the PDF was not reachable (ScholarSpace and CORE block automated download); not used.

#### 4.2 Size (whitetip)

| Item | Value | Source |
|---|---|---|
| Max | said to be ~213 cm, but adults very rare over 160 cm; males to 168 cm, females >= 158 cm | Compagno 1984 FAO p. 538 (ad123e34.pdf) |
| Maturity | males 104-105 cm, females 105-109+ cm; birth 52-60 cm | same |
| FishBase | Lm 107 cm (105-109); max 213 cm; max published weight 18.3 kg; W(g) = 0.00355 TL(cm)^3.12 -> 1.2 m: 11 kg, 1.5 m: 22 kg, 1.6 m: 27 kg (computed; 1.6 m regression mass exceeds the 18.3 kg max published weight: flag) | FishBase Triaenodon-obesus |
| Galápagos | no size data found; species present at Cocos and Galápagos (FAO); Galápagos tidal-channel study (Academy Bay, Santa Cruz) found sharks in the channel by day, dispersing at night/dawn/dusk | FAO 1984; Charles Darwin Foundation blog "Do all sharks behave the same" |

Model default: 1.4 m TL adult, ~15 kg; range 1.1-1.6 m.

#### 4.3 Colour

- FAO 1984: "small, fairly slender grey requiem shark with brilliant, extremely conspicuous white tips (not entire posterior margins) on its first dorsal fin and upper caudal lobe (white tip sometimes present on the second dorsal, ventral caudal-lobe, and underside of the pectoral fins), lighter undersides shading gradually into darker dorsal coloration". Genus diagnosis: "grey or brownish above, without a colour pattern other than variable dusky spots and brilliant white fin tips."
- Taniuchi 1975 (preserved): dark grey above, greyish below, some dark blotches on trunk, pectoral and pelvic fins; apex of D1 and dorsal caudal lobe whitish; in fresh young, margins of D2, anal and caudal lobes dusky.
- Agreement: white tips on D1 and upper caudal lobe (both). Countershading is gradual (not a sharp line). Scattered small dark spots on flanks vary by individual.
- Face: very short, broad, blunt snout; horizontally oval eyes; prominent brow ridges; tubular anterior nasal flaps (FAO).

Hex estimates (photos viewed: refs/whitetip_*):
| Part | Resting on sand, Cocos Island (whitetip_cocos_ilyes_resting) |
|---|---|
| Back and flank | #4a4f4e (dark slate grey) |
| White tip of D1 (and upper caudal lobe) | #d9dde3 (bright white with blue cast; the most conspicuous feature) |
| Sand around | #9ba17f |
Belly: light grey, not white (Taniuchi: "greyish below"); the Guam front photo (whitetip_guam_burdick_front) shows the paler underside of the head. Underwater colour samples from that photo were dominated by water colour and are not given.
Method: median RGB of a patch, measured on 960 px Commons previews (script scripts_sharks/sample.py). Underwater photos carry the water's blue cast, so the 'albedo' values come from photos in white light (deck or flash) and the in-water values show what the eye sees at ~10-20 m. Treat hex values as estimates (+/- one shade), not measurements.

#### 4.4 Swimming kinematics

| Parameter | Value | Source |
|---|---|---|
| Mode | "active, undulating swimming pattern", resembling Triakis (FAO: more anguilliform-leaning, flexible body); can lie motionless on the bottom for long periods (no obligate ram ventilation) | Compagno 1984 FAO p. 537 |
| Tail-beat frequency | 0.89 ± 0.03 Hz (FFT of accelerometer, 22 swimming bouts, 134 cm adult male, captive lagoon); 0.9 Hz from video | Whitney, Papastamatiou, Holland & Lowe 2007, Aquat Living Resour 20: 299-305 (soest.hawaii.edu PDF), Results 3.1. FLAG: logger sampled at 2 Hz (500 ms), so 0.89 Hz is close to the 1 Hz Nyquist limit; the video value supports it |
| Activity | swimming 10-24% of day, 42-67% of night; overall 35 ± 11% | Whitney et al. 2007 |
| Second source on frequency | none found for T. obesus. Proxy from C. perezi (also rests on the bottom; Kajiura et al. 2022): TBF 0.53 Hz, 0.36 BL/s, head yaw 0.11 BL p-p, tail 0.20 BL p-p | proxy only |
| Resting | rests on the bottom in caves and under ledges and on sand by day, aggregating in caves; returns to the same caves for long periods; most active at night and at slack tides; home range several km2, moves 0.3-3 km | FAO 1984 pp. 537-538 |
| Group resting | "singly or in small groups, arranged in parallel or stacked" (secondary; no count found) | Florida Museum species profile (floridamuseum.ufl.edu) |

#### 4.5 Diver behaviour

FAO 1984 p. 538: "often does not react to swimmers or divers unless approached, in which case it flees or keeps a distance"; attracted by spearfishing/baiting and then may approach very closely; rarely aggressive. No numeric approach distance found (flag).


### 5. Silky shark (Carcharhinus falciformis), added 2026-12-11

#### 5.1 Proportions (% TL), Garrick 1982, Table 75: the three largest (1,660 to 2,070 mm TL, two from the eastern Pacific)

Pre-D1 32.9; D1 base 8.9, height 8.0, apex rounded, rear tip long (free tip 4.0); pre-D2 64.6; D2 base 2.8, height 1.9, free tip 4.7 (about 2.5 times its height, the species' mark); anal origin 64.2, base 3.5, height 2.6; pectoral origin 21.8, anterior margin 20.1, distal margin 15.8, greatest width 9.3 (long, narrow, falcate); pelvic origin 49.4; upper caudal 26.9, lower 12.9; precaudal 74.1; trunk at the pectorals 11.5 wide, 10.4 high. Eye front at 7.4 TL, orbit 1.3; gill slits 19.0 to 23.8, about 3 long; mouth 7.2 back from the snout, 4.8 long, 7.6 wide. Modelled at 2.2 m (`SILKY` in animals.py).

#### 5.2 Colour

Kato 1964 (quoted in Garrick 1982): dark brown to dark grey above, the pectorals noticeably darker, sides metallic grey with a greenish tinge, white below; tips of the pectoral, pelvic, second dorsal and anal dusky, not black (unlike the oceanic whitetip and blacktip). Photos (refs sk_cuba, sk_bahamas, sk_mexico, sk_ifremer, all Commons): the dark of the back comes down to the eye on the head; a faint pale band runs forward on the flank above the pelvics; the iris pale golden; the D1 small and set well behind the pectorals' free rear tips.

#### 5.3 Swimming

No wild tailbeat measurement found; taken as the Galápagos shark's (same size and build), 0.65 Hz. Flag.

### 6. Skin up close: eyes, gills, mouth and fins (all five sharks), 2026-12-11

Checked in the scene at one to three body lengths against close photos (close-up sheets kept outside the repository). What the shader (apps/gal/src/sharks.js) now draws, and why:

- **Fin tips by position, not by height.** animals.py `shark()` stores in each vertex's byte how far out on a fin it is (0 on the body, 100 at the fin's outline). Dusky tips, the hammerhead's black pectoral tips below, the whitetip's white D1 apex and upper-caudal tip and the caudal's dark rear margin key on it.
- **Eye.** The open eye is smaller than the orbit in Garrick's and Taniuchi's tables: 1.0 % TL for the Galápagos and silky sharks and 0.9 % for the whitetip, measured on gs_revilla, sk_cuba, wt_110 and wt_moc against the snout-to-eye distance (the tables give 1.3 to 1.5 for the orbit). Dark pupil, iris by species: whitetip pale grey (FAO; every photo), Galápagos and silky golden-olive, hammerhead dark with a pale rim brightest behind it (hh_cocos, hh_costarica). A small glint on the cornea only.
- **Gill slits.** Five a side between the marks from the tables, the hindmost shorter, each a dark opening 0.08 of its length wide with a pale flap edge in front (wt_110, gs_scotts, sk_cuba).
- **Mouth.** An arch under the head from the symphysis to its corners, with a short furrow at each corner.
- **Belly in the water.** A white belly seen from beside or below is in the animal's own shadow; in natural-light photos (hh_costarica, gs_revilla) it reads paler than the flank but never brighter than the open water behind it. The old shader lit it as bright as the back; it is now dimmed by how far the normal points down (down to 0.78).
- **Hammerhead colour in the water.** Grey-brown albedo turned teal under the scene's water light. In hh_costarica the flank reads neutral blue-grey (sampled #487d90 against water #296baf; G/B 0.87), and about as bright as the water behind; the scene light under water is greener than the water colour, so the albedo is now a cool grey, #6e7080.
- **Whale shark.** From ws_green (Darwin, CC BY 4.0) and ws_lapaz04: small faint spots crowded on the head; behind the gills thin broken pale stripes every 0.034 TL and between each pair a single column of larger round spots (5 to 7.6 cm on an 11.6 m shark, about 0.8 stripe-spacings apart up the side), faint pale lines along the ridges, small spots on the fins. The old pattern was an even grid of large spots.
- **Eagle ray.** Spots small and many, in rows following the wing's leading edge, some turned to rings toward the rear margin; white of the underside up onto the head's side under the eye (er_258, er_553, er_coiba).
- **Golden cownose.** Copper to golden brown, faint paler blotches, darker toward head and tail (cn_galapagos); the old colour was grey-beige.
- **Anti-flicker.** Every line and spot is box-filtered over the pixel's footprint (`band()`, `disc()` in sharks.js) and so fades to its average before it is smaller than a pixel; highlights widen with how fast the normal turns (as `spread()` in notes on flicker); the four-tap footprint filter in main() is skipped for these species, which also makes them cheaper (one pattern() a pixel instead of five).
- **Flicker, measured** (notes/flicker-tools: survey.mjs nine frames under half a pixel apart, share of pixels with spread over 8/255; temporal.mjs eight frames 1/72 s apart, camera still). Darwin stops, before to after: ledge 0.08 to 0.08 %, hammerheads 0.07 to 0.06 %, whale shark 0.06 to 0.05 %; each shark alone at 1.3 body lengths: hammerhead 0.04 to 0.04, Galápagos 0.09 to 0.05, whitetip 0.03 to 0.01, whale shark 0.12 to 0.10, silky 0.06 (new); eagle ray under water at 1.3 lengths 0.07 to 0.04, cownose 0.04 to 0.03. Over time, at the hammerhead stop 0.14 to 0.10 % of pixels jump; at the whale shark stop 0.06 to 0.26 %: the whale's spots are now small and bright on a dark skin as in the photos, and as it swims they cross pixels every frame (motion, not shimmer; at 1.5-pixel filtering it was 0.22). Eagle ray spots fade to their share of the skin once they are under about 3 pixels, and the ring centres once under 3; without that the ray at 6 m measured 0.20 %.
- **Swimming.** Hammerhead 0.47 Hz (Royer et al. 2020: 0.42 to 0.50), whitetip 0.85 Hz (Whitney et al. 2007: 0.89), whale shark 0.28 Hz (Meekan et al. 2015: 0.35 to 0.65 at 4 to 7 m, slower when larger), cownose 0.85 Hz (R. bonasus about 1 Hz). Body wave amplitude raised to the measured snout and tail yaw (Porter et al. 2020; Kajiura et al. 2022): tail about 0.22 BL peak to peak.

Photo sources for this pass (Wikimedia Commons, licences on each file page; used for comparison only, nothing copied into the build): hammerhead hh_cocos, hh_costarica, hh_galapagos2, hh_underside, hh_cabo02, hh_cabo04, hh_inat (iNaturalist, CC0); Galápagos shark gs_revilla, gs_hawaii, gs_scotts, gs_am; silky sk_cuba, sk_bahamas, sk_mexico, sk_ifremer; whitetip wt_110, wt_119, wt_moc, wt_453, wt_459; whale shark ws_green (Darwin), ws_lapaz01, ws_lapaz04, ws_adf; eagle ray er_258, er_553, er_coiba, er_marietas; cownose cn_galapagos, cn_school, cn_head, cn_oaxaca.

---

## Part B. Rays and jacks: spotted (Pacific) eagle ray, golden cownose ray, bigeye trevally

All numbers below were read from the cited source in this session (PDF text via pdftotext, or the web page). Where a value is my arithmetic from a source number, it says "derived". Proxy species are named every time. Sources are listed at the end of each section with short keys; full URLs in "Source list" at the bottom.

---

### 1. Pacific (spotted) eagle ray, *Aetobatus laticeps* (Gill, 1865)

Taxonomy note. Eastern Pacific "spotted eagle rays" are the eastern Pacific clade of the *A. narinari* complex. White et al. 2010 (CSIRO paper 032) showed the Indo-West Pacific form is *A. ocellatus* and that the Eastern Pacific clade is genetically distinct; *A. laticeps* (Gill 1865, described from the eastern Pacific) is now the valid name there (FishBase, Pacific eagle ray, range "Gulf of California to Peru, including Galapagos Is."; ISRA Galápagos factsheet lists "Aetobatus laticeps, Pacific Eagle Ray, VU"). (The 2016 White & Naylor Zootaxa paper resurrected the family Aetobatidae; it did not itself redescribe *A. laticeps*.) **No published morphometric table for *A. laticeps* was found.** All body proportions below are *A. narinari* (Western Atlantic, n=5) from White et al. 2010 Table 2, with *A. ocellatus* (n=12) alongside as a second sample of the same body plan. The two differ mainly in tail length and dorsal ground colour, so the disc geometry is a sound proxy.

#### Size
| Quantity | Value | Source |
|---|---|---|
| Galápagos sampled range (nursery bays, San Cristóbal + Isabela, since 2019, n=125) | 32 to 150 cm DW | ISRA factsheet (Pazmiño unpubl. data 2022) |
| *A. laticeps* usual size | "usually less than 130 cm" DW | FishBase sp. 69023 (Ref. 114953) |
| *A. laticeps* max | 230 cm DW | FishBase sp. 69023 |
| *A. narinari* (complex, FAO WCP) | DW "possibly to 330 cm, but most less than 200 cm wide"; females mature at 214 cm DW; birth 17 to 36 cm DW | FAO WCP vol. 3 (Compagno & Last 1999) |
| *A. ocellatus* (Indo-Pacific) | to 300 cm DW; males mature 100 cm, females 214 cm DW; birth 18 to 26 cm DW | White et al. 2010 citing Last & Stevens 2009 |
| Mass | No *A. laticeps* L-W relation. *A. narinari* (South Africa): W(g) = 0.00586 DW(cm)^3.13 → derived: 130 cm DW ≈ 24 kg, 150 cm ≈ 38 kg, 200 cm ≈ 93 kg | FishBase L-W list sp. 1250 |

**Recommended adult for the dive:** 130 to 150 cm DW (24 to 38 kg derived). Disagreement: FishBase gives *A. laticeps* max 230 cm DW, FAO's whole-complex figure is 330 cm; Galápagos field max sampled is 150 cm (nursery bays, so biased small).

#### Proportions (% of disc width DW), *A. narinari* W Atlantic n=5 mean (min to max); *A. ocellatus* n=11 mean in brackets. White et al. 2010 Table 2 (specimens 420 to 652 mm DW, juveniles)
| Measurement (definition per White et al. Table 1) | *A. narinari* | [*A. ocellatus*] |
|---|---|---|
| Disc length (snout tip to pectoral free rear tip) | 59.7 (56.9 to 62.7) | [58.1] |
| → DW/DL (derived) | 1.68 (1.59 to 1.76) | FAO family range 1.4 to 1.8 |
| Total length (snout to tail tip, undamaged) | 263.1 (229.4 to 277.1) | [281.4] |
| Cloaca to tail tip (tail length) | 208.3 (177.1 to 226.9) | [230.2] |
| Snout to max width (horizontal) = wingtip position | 39.2 (34.8 to 42.3) | [39.3] |
| Snout to pectoral-fin origin | 16.2 (14.2 to 17.8) | [15.3] |
| Snout to pectoral-fin insertion | 51.7 (50.6 to 53.7) | [51.3] |
| Pectoral anterior margin (origin to apex) | 49.6 (48.7 to 50.2) | [49.5] |
| Pectoral posterior margin (apex to free rear tip) | 48.0 (44.8 to 51.2) | [47.7] |
| Pectoral base length | 39.4 (38.1 to 40.9) | [38.8] |
| Pectoral inner margin | 7.1 (6.2 to 7.7) | [6.8] |
| Disc thickness (greatest, "usually under scapular region") | 11.3 (8.6 to 13.3) | [12.2] |
| Head length (ventral, 5th gill slit to snout) | 27.6 (26.5 to 28.4) | [27.3] |
| Head width at pectoral origins | 16.3 (13.7 to 18.1) | [16.5] |
| Head height at pectoral origins | 10.5 (8.9 to 11.9) | [11.1] |
| Head width at mid-eye | 13.7 (11.9 to 14.7) | [14.6] |
| Head height at mid-eye | 9.2 (8.2 to 10.0) | [9.8] |
| Preorbital length (horizontal) | 6.7 (6.1 to 7.2) | [6.1] |
| Rostral lobe ("duck bill") length | 5.2 (4.7 to 6.0) | [4.5] |
| Rostral lobe width | 9.3 (8.3 to 9.9) | [9.3] |
| Interorbital width | 9.9 | [9.5] |
| Orbit diameter / eye diameter | 4.6 / 2.0 | [4.8 / 2.0] |
| Spiracle length | 5.0 | [5.1] |
| Mouth width | 7.2 | [7.4] |
| Pectoral insertion to dorsal-fin origin (horiz.) | 6.4 (6.0 to 7.2) | [5.8] |
| Dorsal-fin length / height | 5.4 / 3.1 | [5.2 / 2.9] |
| Pectoral insertion to sting origin (horiz.) | 12.1 | [12.2] |
| First sting length | 8.9 | [9.7] |
| Tail at pelvic axil, width x height | 3.2 x 3.2 | [3.2 x 3.3] |
| Tail at sting origin, width x height | 1.6 x 2.1 | [1.5 x 1.9] |
| Pelvic fin length / greatest span of pelvics | 15.7 / 21.9 | [15.5 / 19.8] |
| Snout to anterior cloaca | 51.9 | [51.1] |

Shape text (White et al. 2010, *A. ocellatus* redescription, same body plan): disc "deep, greatest thickness above scapular region and posterior head"; pectoral fins "very large, wing-like, narrowly triangular, weakly falcate; anterior margin concave basally, nearly straight for first two thirds, moderately to strongly convex distally; apex narrowly rounded to subangular, pectoral angle 56 (52 to 64)°; posterior margin moderately concave anteriorly, almost straight posteriorly; free rear tip broadly rounded". Head "pronounced, deep, short and broad; projecting well anteriorly from pectoral-fin origins; subhexagonal in cross-section"; rostral lobe "fleshy, ... narrowly parabolic in dorsoventral view with a narrowly rounded apex; bluntly pointed in lateral view" (shortest in juveniles, so adults have a longer bill than the % above). Tail "very long, slender, whip-like", suboval at pelvic insertion, 0 to 5 stinging spines. FAO key: in *A. narinari* "anterior margin of disc diagonal to longitudinal body axis; pectoral-fin base broad".

Derived for the builder (from the means above): wingtips sit ~39% DW behind the snout tip; the pectoral free rear tip is at ~60% DW; the head projects ~16% DW ahead of the pectoral origin; disc max thickness ~11 to 12% DW, located over the scapular region / back of head (i.e. roughly 15 to 30% DW behind snout). Half-span is 50% DW so the wing aspect ratio (span²/area) is high; Fontanella et al. 2013 (SICB abstract, 106 batoids) found oscillators have AR > 2.7, undulators < 2.7.

Cross-check on images (my pixel measurements, ±1 to 2% DW): the Caribbean specimen photo (eagleray_dorsal_specimen_si_robertson.jpg, D. R. Robertson, STRI Greater Caribbean gallery) gives snout-to-wingtip ≈ 40% DW and disc length ≈ 61% DW, matching White et al. (39.2%, 59.7%). The Jordan & Evermann (1896 to 1900) drawing gives snout-to-wingtip ≈ 35% DW (its two wingtips are drawn at different heights): use it for outline character (head, rostrum, wing curvature, pelvic shape), not for the wingtip position.

Tail length disagreement: White et al. *A. narinari* cloaca-to-tip 2.08 x DW (juveniles), *A. ocellatus* 2.30 x DW; FAO Myliobatidae family: tail "1.3 to 3 times disc length" (disc length, not width). Tails are often damaged in the wild; for an intact adult use ~2.1 to 2.5 x DW, i.e. TL ≈ 2.6 to 2.8 x DW.

#### Colour
- FishBase (*A. laticeps*): "bluish black dorsal body with numerous white spots or ocelli, ventral surface mostly white".
- White et al. 2010: Western Atlantic *A. narinari* has a "much paler, medium yellowish brownish (fawn)" ground; Indo-Pacific *A. ocellatus* "dark greenish, greyish to almost blackish (sometimes with a pinkish tinge)". Eastern Pacific *A. laticeps* is described as dark (bluish black) like *ocellatus*, so do not use Atlantic fawn photos for colour.
- Pattern detail (*A. ocellatus* neotype, White et al.): white spots "diffuse-edged", "reasonably similar in size (slightly smaller near disc margin) and evenly spaced"; sharp dark/pale "waterline" along the anterior disc edge running forward to mid-eye; dark dorsal surface on rostral lobe, pale underneath; tail uniform; ventral yellowish white; "outer anterior margin of disc black" (ventral).
- Photo-sampled hex values: see section "Colour samples" after images below.

#### Swimming
No published flapping kinematics for any *Aetobatus* were found (searched for video kinematics and accelerometer studies). Use the cownose ray (*Rhinoptera bonasus*) numbers in section 2 as a proxy; both are oscillatory ("mobuliform") myliobatoids. Qualitative: FAO: "powerful, active, agile swimmer, often seen near the surface and leaping completely out of the water". Gliding between flaps is documented for myliobatids in general (Cooper et al. 2026, Integr. Org. Biol.: gliding "associated with swimming speeds below 1 Bl s⁻¹"; mean fin elevation (dihedral) of surveyed gliding rays 35.5°; Fish et al. 2018: unpowered glides observed in oscillatory myliobatids).

#### Groups and behaviour
- FAO WCP: "found singly, in pairs, or in small groups or large schools". FishBase *A. laticeps*: "solitary or in large schools"; inshore, coastal bays and estuaries, extending offshore; feeds mainly on bivalves, digging with the snout.
- Galápagos: >125 individuals sampled in nursery bays (ISRA). Pazmiño's Endangered Rays of Galápagos project (Galápagos Conservation Trust) studies golden cownose, manta and spotted eagle rays.
- FishBase notes cownose rays "sometimes associated with" spotted eagle rays (Ref. 12951), so mixed groups are plausible.

---

### 2. Golden (Pacific) cownose ray, *Rhinoptera steindachneri* Evermann & Jenkins, 1891

No morphometric table (%DW) for *R. steindachneri* was found. Disc ratios are from FAO (family Rhinopteridae) and the Aquarium of the Pacific species page; kinematics are from the Atlantic cownose ray *R. bonasus* (proxy, same genus, same body plan).

#### Size
| Quantity | Value | Source |
|---|---|---|
| Galápagos sampled (n=33; "hundreds" observed) | 45 to 100 cm DW | ISRA factsheet (Pazmiño unpubl. 2022) |
| Max | 91.6 cm DW (FishBase, Ref. 116975) vs 104 cm DW (shark-references citing their ref 24887; Aquarium of the Pacific: largest male 96 cm, female 104 cm DW) | **disagreement** |
| Maturity | 71 cm DW (FishBase Lm); "+70 cm" both sexes (shark-references) | agree |
| Birth | 39 to 43 cm DW | shark-references |
| Mass | W(g) = 0.005 DW(cm)^3.22 (La Paz Bay, n=283, 40 to 91.6 cm DW) → derived 60 cm ≈ 2.7 kg, 80 cm ≈ 6.7 kg, 100 cm ≈ 13.8 kg | FishBase L-W sp. 13271 |

**Recommended adult for the dive:** 75 to 85 cm DW, 5 to 8 kg (derived).

#### Proportions
- DW 1.6 to 1.8 x disc length (FAO WCP Rhinopteridae family); "about 1.7 to 1.8 times the ray's length" (Aquarium of the Pacific, via search snippet). → DL ≈ 56 to 62% DW.
- Snout: "short, notched medially and forming a pair of low rounded lobes"; "disc subdivided laterally by notch at eyes into an anterior bilobate rostral fin that forms the snout and the posterior pectoral disc proper" (FAO). The subrostral (cephalic) lobes sit under the head: "cephalic lobes broad, posterior edge usually reaching beyond mouth, partly depressible into shallow groove"; "snout weakly notched"; "anterior margin barely notched behind eye" (shark-references diagnosis for *R. steindachneri*).
- Head "narrow and elevated" (FAO); eyes lateral on head; "Spiracles much larger than eye, originating at pectoral-fin origins" (shark-references).
- Pectoral fins "with angular falcate apices" (FAO); "Pectoral-fin tips bluntly angular" (shark-references). Disc "lozenge shaped" / "broad, rhomboidal, wing-like".
- Tail: "rather short whip-like tail" (shark-references); FAO family: tail 1 to 3+ x disc length; the FAO key separates *R. neglecta* (tail "about as long as disc length") from *R. adspersa* ("over 3 times disc length"). **No measured tail/DW for *R. steindachneri*; use tail ≈ 1.0 to 1.2 x DW** (my judgement from "rather short" + FAO range; flag as unmeasured).
- Dorsal fin: single, "relatively high, angular or rounded-angular" (FAO); origin "near or slightly behind pelvic-fin insertions, posterior margin weakly concave" (shark-references); sting just behind it, origin usually under the dorsal-fin free rear tip.
- Planform from the biomechanics literature (*R. bonasus*): CT specimen 344 mm chord at the fin root and 279 mm half-span (Russo et al. 2015). A CFD model (Bianchi et al., Politecnico di Milano, after Cai et al. 2018) used NACA 0020 at the body centre, NACA 0015 at mid-span, NACA 0012 near the tip, i.e. max thickness 20% → 12% of local chord, at ~30% chord. Fontanella et al. 2013 (abstract): oscillators keep thickness/chord roughly constant along the span, undulators thin steadily.


Measured by me on the Evermann & Jenkins 1891 dorsal drawing of the *R. steindachneri* type (Proc. USNM 14, reproduced as Jordan & Evermann 1900 Pl. XVII; public domain; file cownose_drawing_evermann_jenkins1891.jpg, DW = 951 px; ±1% DW reading error):
| Landmark | % DW | Check |
|---|---|---|
| Disc length (snout to pectoral free rear tip) | ~61% → DW/DL ≈ 1.65 | inside FAO 1.6 to 1.8 |
| Snout tip to wingtip level | ~37% (eagle ray 39%) | |
| Head (cephalic lobes) width at front | ~17.5% | |
| Head projection ahead of pectoral origin | ~9.5% (eagle ray ~16%) | |
| Pelvic fin tips behind snout | ~66% | |
| Tail | drawn curled and probably broken; not measurable | |
Wingtips are sharply pointed and slightly swept back; posterior margin concave; anterior margin nearly straight then convex near the tip (same drawing).

#### Colour
- FAO family: "dorsal surface brown, greenish brown, or blackish above, generally white below; dorsal surface usually without markings".
- Galápagos animals look golden to yellow-brown above (common name "golden cownose ray"); hex from photos below.

#### Swimming kinematics (proxy: *Rhinoptera bonasus*)
| Parameter | Value | Source |
|---|---|---|
| Mode | Most oscillatory of 8 batoids tested; 0.4 waves per fin length (chordwise) | Rosenberger 2001 abstract |
| Fin-beat frequency | ~1 Hz; lowest of the 8 species (Rosenberger); Heine 1992 thesis via Clark & Smits 2006: A = 0.11 m peak-to-peak at f = 1 Hz, U = 0.6 m/s, St ≈ 0.092; "oscillating frequencies of up to 1 Hz" (Moored et al. 2008); "about 1 Hz" (Bianchi et al., Polimi CFD; cownose-robot paper 2023, PMC9844324) | 4 sources agree on ~1 Hz |
| Amplitude | Highest of the 8 species (Rosenberger). Heine: wingtips move 0.11 m peak-to-peak; Clark & Smits give the ray a "typical span of about 0.5 m" and midspan chord ~0.15 m → derived tip excursion 0.22 DW peak-to-peak (±0.11 DW). Small aquarium rays (DW ~0.5 m) at zero net thrust, so wild cruising amplitude may be larger. | derived |
| Upstroke/downstroke | Asymmetric: ~2:1 upward flap to downward flap for the cownose | Russo et al. 2015 |
| Spanwise bending | Wing curvature at max deflection, segment angles root : mid : tip = 1 : 3.148 : 5.825 (from Heine's data) | Moored et al. 2008 (CIMTEC) |
| Wave numbers for a fit to live video | Chordwise Nc = 0.2, spanwise Ns = 0.2 (equal parts), cownose | Russo et al. 2015 Table 1 |
| Speed | Kinematics recorded at 1 to 3 disc lengths per second across species (Rosenberger); Heine 0.3 to 0.9 m/s in flume; 0.6 m/s typical; "cruising speed of ~1.2 m/s" (Bianchi et al. 2023 citing Russo 2015) | **disagreement 0.6 vs 1.2 m/s**; use 0.5 to 1.0 m/s cruising (≈ 0.7 to 1.3 DW/s at 75 cm DW) |
| Speed control | Increases wavespeed and fin-tip velocity to go faster (Rosenberger); Heine: frequency clustered ~1 Hz and not correlated with speed | both |
| Turning | Banks 65 to 70° in yawing turns; turn rate 44.4°/s (Parson et al. 2011 via Fish et al. 2018) | |
| Gliding | Short intermittent glides between flapping bouts (Fontanella et al. 2013 via Cooper et al. 2026); "extreme/dramatic dihedral in glides" facing waves (Fish & Hoffman 2015 via Cooper et al.); gliding myliobatids mean fin elevation 35.5° (Cooper et al. 2026) | |

Shader recipe (derived from the above, not a published model): theta(s,x,t) = theta_max * g(s) * sin(2 pi f t - 2 pi Nc x/c - 2 pi Ns s/b) + delta, with f ≈ 1 Hz, Nc ≈ 0.2 to 0.4, Ns ≈ 0.2, g(s) ramp so tip angle ≈ 5.8 x root angle, tip excursion ≈ ±0.11 x DW, upstroke taking 2/3 of the cycle, glide 1 to 3 s with wings held at ~35° dihedral (shallower when cruising).

#### Groups and behaviour
- FishBase: "Often in schools, sometimes associated with" *A. narinari*; "occasionally swim near the surface and may jump out of the water"; over soft bottoms near rocky or coral reefs; 0 to 65 m, usually 0 to 25 m.
- Galápagos: "Hundreds ... observed" (ISRA); nearly 200 in one school in the Bahía Borrero mangrove inlet, Santa Cruz (Lindblad expedition daily report, 18 May 2022; tour log, not peer-reviewed). Black Turtle Cove (Caleta Tortuga Negra, Santa Cruz) is the classic snorkel/panga spot but no published count was found.
- No published inter-individual spacing for cownose schools was found; see the generic school-volume rule under trevally (Pitcher & Partridge 1979: school volume ≈ N x BL³).

---
### 3. Bigeye trevally, *Caranx sexfasciatus* Quoy & Gaimard, 1825

Eastern Pacific synonyms used in older literature: *Caranx marginatus* Gill 1863, *C. elacate* Jordan & Evermann 1904 (FAO WCP). Range includes "Ecuador to Mexico, including the Galapagos Islands" (FAO WCP; FishBase Ref. 9283).

#### Size
| Quantity | Value | Source |
|---|---|---|
| Common | ~60 cm FL | FAO WCP (Smith-Vaniz 1999); FishBase "60.0 cm FL" (Ref. 3287); Fishes of Australia "commonly ~60 cm FL" |
| Max | **78 cm FL, 7.7 kg "maximum verified"** (FAO WCP; Fishes of Australia) vs **120 cm TL, 18 kg** (FishBase Ref. 9987; Wikipedia) | **disagreement**: FAO's is the verified specimen; 120 cm TL is an unverified angling-type record |
| Maturity | Lm 42 cm (FishBase; Wikipedia "around 42 cm") | |
| Mass | W(g) = 0.0501 FL(cm)^2.71 (Guam, n=155, 19.1 to 65.3 cm FL) → derived 50 cm FL ≈ 2.0 kg, 60 cm ≈ 3.3 kg, 78 cm ≈ 6.7 kg (consistent with FAO 7.7 kg at 78 cm) | FishBase L-W sp. 1917 |
| TL/FL | 1.12 (measured on FAO drawing, derived) | |

**Recommended adult for the dive:** 55 to 65 cm FL, 2.7 to 4 kg.

#### Proportions (% fork length)
Published ratios:
- Head length 3 to 3.7 in SL (27 to 33% SL); body depth 2.5 to 4 in SL (25 to 40% SL, deeper when young, "elongate-oval, oblong with age"); eye 3.5 to 6.5 in head length, eye ≤ snout length (Fishes of Australia).
- Postorbital head length 6.4 to 8.2 in FL (12.2 to 15.6% FL); second-dorsal lobe 5 to 6.6 in FL (15.2 to 20% FL) for fish > 15 cm FL (FAO WCP).
- Lateral line straight part: 0 to 3 scales then 27 to 36 strong scutes (FAO WCP; FishBase); 28 to 37 (Fishes of Australia). Breast fully scaled. D VIII + I,19 to 22; A II + I,14 to 17 (FAO).
- Caudal fin aspect ratio 4.21 (FishBase morphometrics, from one picture).
- Congener body width: crevalle jack *C. hippos* (Khalid et al. 2020, 12 fish, mean TL 0.338 m): height 0.286 TL, **width 0.144 TL**, caudal fin height 0.315 TL, caudal length 0.244 TL. No width figure exists for *C. sexfasciatus*; use width ≈ 0.14 TL ≈ 0.16 FL (proxy).

Measured by me on the FAO WCP line drawing of a 62 cm FL specimen (Smith-Vaniz 1999, file trevally_fao_wcp_drawing_REFERENCE_ONLY.png; 1480 px = 62 cm FL; ±1% FL reading error). Each checked against the published ratios above where one exists:
| Landmark | % FL from snout tip (position) or size | Check |
|---|---|---|
| Max body depth | 26.7% FL, centred ~31 to 38% FL (between pectoral base and first-dorsal origin) | ≈ 29.5% SL; inside 25 to 40% SL |
| Head length (snout to opercle margin) | 24.2% FL | ≈ 27.5% SL; inside 27 to 33% SL |
| Postorbital head | 13.3% FL | inside FAO 12.2 to 15.6% |
| Eye (drawn orbit circle) / pupil | 5.4% / 2.6% FL; eye = 1/4.5 of head | inside 3.5 to 6.5 in head |
| Eye centre | 8% FL behind snout, ~40% of body depth below the dorsal profile | |
| Opercular spot | at 20% FL, at upper angle of opercle | FAO "much smaller than pupil" |
| Pectoral fin (falcate) base / tip | base ~25.5% FL; length ≈ 30.6% FL, tip reaches ~56% FL (start of scutes) | |
| First dorsal (VIII low spines) | origin ~31% FL; height above back ≈ 5.3% FL | FAO/FoA "first spinous and low" |
| Second dorsal | origin ~47% FL; lobe length ≈ 15.5% FL (sickle, dark with white tip); base runs to ~84% FL | inside FAO 15.2 to 20% |
| Anal fin | origin ~52% FL (2 detached spines just ahead), lobe mirror of 2nd dorsal but shorter; base to ~83% FL | |
| Pelvic | origin ~26% FL, tip reaches ~37% FL | |
| Scutes (straight lateral line) | from ~56% to ~94% FL (onto the caudal base); scute row ~1.5 to 2% FL tall at its widest | FAO 27 to 36 scutes |
| Caudal peduncle min depth | 3.1% FL at ~88 to 90% FL (scutes add lateral width, not depth) | |
| Caudal fin | lobe tips at ~111 to 112% FL (TL/FL 1.12); tip-to-tip span 22% FL; fork depth 11% FL; upper lobe slightly longer than lower | Khalid: caudal height 0.315 TL for *C. hippos* (larger) |

Profile shape: "dorsal profile moderately convex anteriorly, ventral profile only slightly convex" (FAO); "evenly curved from moderately pointed snout to nape" (FoA). Upper jaw reaches beyond the rear of the eye; strong adipose eyelid covering the rear of the eye to the pupil.

#### Colour
- FAO WCP: adults "silvery olive to iridescent blue-green above, silvery olive to whitish below"; "small blackish spot, much smaller than pupil diameter, at upper angle of opercle"; "second dorsal fin olive to blackish, the lobe with a white tip (white tip becomes more obvious with increasing size)"; "anal and caudal fins yellowish to black; lateral-line scutes dark to black". Juveniles/young adults more silvery, fins grey to yellow, upper half of dorsal lobe and upper caudal lobe dark.
- Fishes of Australia: "Dark bluish-green to gold above and yellowish-green to silvery below"; soft dorsal and anal dusky with white tips; caudal dark; juveniles with 4 to 7 broad dark cross-bars, yellow caudal with black upper-lobe tip.
- Photo samples (trevally_side_zerpe.jpg, strobe-lit at night, so treat as diffuse albedo): back olive-silver #988b77 to #bfb3a0; mid-flank silver #9ea4b3, specular to #eaeaee; scute row #333841; caudal/2nd dorsal grey-black #344247 to #4b5864; iris dark #182038 with a silver ring.

#### Swimming (carangiform)
| Parameter | Value | Source |
|---|---|---|
| Tail-beat amplitude | Constant with speed; **A = 0.232 L peak-to-peak** (L = total length; *Trachurus symmetricus*, carangid, n=176) | Hunter & Zweifel 1971 |
| Generic amplitude | A ≈ 0.2 L, "from tadpoles ... to whales"; U ≈ 0.7 L f | Sánchez-Rodríguez et al. 2023 (arXiv review) |
| Speed vs frequency | V − V0 = L (K F − F0); *Trachurus*: K = 0.83, F0 = 3.98 L^(−1/3), V0 ∝ L^(2/3) (L in cm, V in cm/s) | Hunter & Zweifel 1971 Table 6 |
| Body wave | wavelength ≈ 1.05 L; St = 0.30; kinematics nearly unchanged from 1 to 4 L/s (*Caranx hippos*) | Khalid et al. 2020 |
| Sustained tail-beat bound | "slow" bound f0 ≈ 2.0 Hz for fish below ~1 m | Sánchez-Rodríguez et al. 2023 |
| Cruising | Schools by day are "stationary aggregations" / "slow-moving schools" (FishBase, Refs 44894, 4795); "large slow moving schools" (FoA) | |

Derived for a 0.65 m TL (≈ 58 cm FL) trevally (my arithmetic from Hunter & Zweifel's *Trachurus* fit, a proxy): milling/holding at ~0.5 L/s (≈ 0.33 m/s) needs f ≈ 1.5 Hz; cruising 1 L/s (0.65 m/s) ≈ 2.1 Hz; 2 L/s ≈ 3.4 Hz (V0 coefficient 0.80 read from a poorly scanned table; F0 ≈ 0.99 Hz, V0 ≈ 13 cm/s at L = 65 cm). Tail-tip excursion ±0.116 L (±7.5 cm). Use U ≈ 0.7 L f as a cross-check (1 L/s → 1.4 Hz): the two disagree by ~1.5x at low speed, as expected (Hunter & Zweifel's minimum-speed term). Pick ~1.5 to 2 Hz for slow milling.

#### Schools and behaviour
- School size: "sometimes over 1,500 fish" holding or drifting slowly around reefs by day, dispersing at night to hunt (Wikipedia citing Sala et al. 2003, Bull. Mar. Sci. 72(1)); "often seen in large daytime schools but are solitary at night when feeding" (FishBase Ref. 90102); "stationary aggregations" (Ref. 44894).
- Spawning: a pair leaves the school, darkens, spawns swimming nearly horizontally (Breder 1951 via Wikipedia/FoA); July to September in the east Pacific (Wikipedia citing Godínez-Domínguez et al. 2000).
- Spacing: Pitcher & Partridge 1979: a school occupies ≈ N x BL³, i.e. mean spacing ≈ 1 body length; Partridge et al. 1980 (saithe, cod, herring): nearest-neighbour distance decreases as school speed rises. No carangid-specific NND paper was found; use NND ≈ 0.5 to 1 BL in a tight mill.
- Divers: no published flight-initiation distance for *C. sexfasciatus*. Black jack *C. lugubris* at unfished remote St Peter & St Paul rocks (Brazil) had mean FID 12.9 ± 11.1 "cm" as printed (n=66; units look odd, Nunnes et al. 2019) and larger fish fled *later*; SCUBA divers trigger flight more than free-divers (Nash et al. 2012). In the Galápagos no-take reserve, expect schools to let divers inside a few metres and part around them.

---

### Colour samples (hex, from the photos in refs/, median of pixel sets)
| Animal | Region | Hex | Photo |
|---|---|---|---|
| Eagle ray (*A. laticeps*, Mexico) | dorsal ground in water (blue cast) | #515475 | eagleray_laticeps_mexico_alcala.jpg |
| Eagle ray (Caribbean specimen, flash, blue-enhanced image; darker than White et al.'s "fawn" Atlantic description, so exposure is suspect) | dorsal ground | #26253b | eagleray_dorsal_specimen_si_robertson.jpg |
| Eagle ray | white spots | #f0f0ee to #fffefe | both |
| Eagle ray (Atlantic, NOAA) | dorsal ground (reddish/fawn Atlantic form, do not use for Galápagos) | #3c2225 | eagleray_photo_noaa_clausen.jpg |
| Golden cownose (Galápagos school) | sunlit back at surface | #c6b59d | cownose_galapagos_school_giebel.jpg |
| Golden cownose | back, out of glare | #82735e to #897b6e; golden highlight #bca070 | same |
| Galápagos water behind them | | #013438 | same |
| Golden cownose (Galápagos, ~2 to 3 m depth over sand, ambient light) | dorsal wing / back | #8b6040 / #956443 (shade #844f33, highlight #a8734f); pale blotches #917979 | cownose_galapagos_ryan.jpg |
| Galápagos shallow water / sand there | | #1b5e70 / #89a2a2 | same |
| Bigeye trevally | back / flank / scutes / fins | #988b77 / #9ea4b3 / #333841 / #4b5864 | trevally_side_zerpe.jpg |

Recommended base albedo (my judgement from the samples + text): eagle ray dorsum #33354a (from the *A. laticeps* Mexico photo minus some water cast, and FishBase "bluish black") with spots #ecebe6 (spot diameter ~1.5 to 2.5% DW, spacing ~4 to 6% DW, measured on eagleray_dorsal_specimen_si_robertson.jpg by eye: treat as approximate), ventral #f2efe6; golden cownose dorsum #a06a42 as albedo (reads #8b6040 to #956443 underwater; looks pale tan #c6b59d only in surface glare), with irregular paler blotches, ventral #efe9df; trevally back #8f8a78 grading to flank #b8bcc4 and belly #e8e8e6.

---

### Disagreements and gaps (summary)
- *A. laticeps* has no morphometric table; proportions are *A. narinari* (W Atlantic) and *A. ocellatus*. Max DW: 230 cm (FishBase, *laticeps*) vs 330 cm (FAO, whole complex); Galápagos sampled max 150 cm.
- Eagle ray tail: 2.08 x DW (*narinari*) vs 2.30 x DW (*ocellatus*), juveniles; wild tails often broken.
- *R. steindachneri* max DW 91.6 cm (FishBase) vs 104 cm (shark-references/Rays of the World; Aquarium of the Pacific). Tail length unmeasured ("rather short").
- Cownose cruise speed 0.6 m/s (Heine 1992 via Clark & Smits 2006) vs ~1.2 m/s (Bianchi et al. 2023 citing Russo 2015). Rosenberger's full tables (Hz, amplitude per species) are paywalled; only the abstract was read.
- Eagle ray flapping: no data at all; cownose used as proxy.
- Bigeye trevally max: 78 cm FL / 7.7 kg verified (FAO) vs 120 cm TL / 18 kg (FishBase/Wikipedia).
- No published body width, NND or diver flight distance for *C. sexfasciatus*; proxies named above.

### Source list
- White, Last, Naylor, Jensen & Caira 2010. Clarification of *Aetobatus ocellatus* ... and a comparison with *A. narinari*. CSIRO Mar. Atmos. Res. Paper 032: 141-164. PDF of the volume: https://www.cmar.csiro.au/publications/cmarseries/CSIRO_sharks-rays-borneo-032.pdf (Table 2, pp. 148-149).
- Compagno & Last 1999. Myliobatidae, Rhinopteridae. FAO Species Identification Guide, Living Marine Resources of the Western Central Pacific, vol. 3: https://www.fao.org/4/x2401e/x2401e12.pdf and https://www.fao.org/4/x2401e/x2401e13.pdf
- Smith-Vaniz 1999. Carangidae. Same series, vol. 4: https://www.fao.org/4/x2400e/x2400e54.pdf (C. sexfasciatus p. 2716)
- FishBase: *A. laticeps* https://www.fishbase.se/summary/69023 ; *R. steindachneri* https://www.fishbase.se/summary/Rhinoptera-steindachneri.html ; *C. sexfasciatus* https://www.fishbase.se/summary/Caranx-sexfasciatus.html ; L-W lists https://www.fishbase.se/popdyn/LWRelationshipList.php?ID=13271 , ID=1250, ID=1917 ; morphometrics https://www.fishbase.se/physiology/MorphMetList.php?ID=1917
- ISRA factsheet, Galápagos Nursery Complex (IUCN SSC Shark Specialist Group): https://sharkrayareas.org/wp-content/uploads/isra-factsheets/12CentralSouthPacific/Galapagos-Nursery-Complex-12CentralSouthPacific.pdf
- Shark-references, *R. steindachneri*: https://shark-references.com/species/view/Rhinoptera-steindachneri
- Lindblad Expeditions daily report, Bahía Borrero 2022-05-18: https://cdn.expeditions.com/expedition-stories/daily-expedition-reports/santa-cruz-island-cerro-dragon-and-bahia-borrero-ET-2022-05-18
- Rosenberger 2001. J. Exp. Biol. 204: 379-392, doi:10.1242/jeb.204.2.379 (abstract only: https://journals.biologists.com/jeb/article/204/2/379/8789/Pectoral-Fin-Locomotion-in-Batoid-Fishes)
- Clark & Smits 2006. J. Fluid Mech. 562: 415-429 (Heine 1992 numbers): https://pmc.ncbi.nlm.nih.gov/articles/PMC2739381
- Moored, Smith & Bart-Smith 2008, CIMTEC (Heine curvature ratios): https://wordpress.lehigh.edu/kwm213/files/2017/01/CIMTEC2008_Moored-1h3cw3o.pdf
- Russo, Blemker, Fish & Bart-Smith 2015. Bioinspir. Biomim. 10: 046002 (accepted ms): https://iopscience.iop.org/article/10.1088/1748-3190/10/4/046002/ampdf
- Bianchi et al. (Politecnico di Milano), cownose ray CFD, ASME manuscript FE-21-1264: https://re.public.polimi.it/retrieve/e0c31c11-dded-4599-e053-1705fe0aef77/Articolo_finale.pdf
- "A Bioinspired Cownose Ray Robot for Seabed Exploration" 2023 (Biomimetics): https://pmc.ncbi.nlm.nih.gov/articles/PMC9844324/
- Fish, Kolpas, Crossett, Dudas, Moored & Bart-Smith 2018. J. Exp. Biol. (manta turning; cites Parson et al. 2011 and Fontanella et al. 2013): https://wordpress.lehigh.edu/kwm213/files/2017/01/Fish_2018-12qj0ve.pdf
- Fontanella et al. 2013 SICB abstract (AR > 2.7 for oscillators): https://sicb.org/?p=23543 ; full paper J. Exp. Mar. Biol. Ecol. 446: 273-281 (not read)
- Cooper, White, Lauder & Chaumel 2026. Integr. Org. Biol. 8: obag002: https://pmc.ncbi.nlm.nih.gov/articles/PMC12934353
- Hunter & Zweifel 1971. Fishery Bulletin 69(2): 253-266: https://swfsc-publications.fisheries.noaa.gov/publications/CR/1971/7114.PDF
- Khalid et al. 2020, crevalle jack kinematics (arXiv 2005.08589): https://arxiv.org/pdf/2005.08589
- Sánchez-Rodríguez, Raufaste & Argentina 2023 (arXiv 2301.10466): https://arxiv.org/pdf/2301.10466
- Fishes of Australia, *C. sexfasciatus*: https://fishesofaustralia.net.au/home/species/1654
- Wikipedia, Bigeye trevally (for Sala et al. 2003 school size): https://en.wikipedia.org/wiki/Bigeye_trevally
- Pitcher & Partridge 1979, Partridge et al. 1980 (via search summaries of citing papers; originals not read).
- Nunnes et al. 2019, Ethol. Ecol. Evol.: https://blumsteinlab.eeb.ucla.edu/wp-content/uploads/sites/104/2019/07/Nunnes_etal_2019_EEE.pdf

---

## Part C. Reef animals: Pacific seahorse, barberfish, king angelfish, yellowtail (razor) surgeonfish

Compiled 2026-12-11. Every number has a source tag; [M] means measured by me on a named image (pixel measure, about ±2% TL accuracy), and is never the only source for a key number unless stated. Image files are listed in sources_reef.md. Abbreviations: TL total length, SL standard length (snout to caudal base), HL head length, BL body length, LWR length-weight relationship W(g) = a·L(cm)^b.

Main sources used (full citations at the end):
- FAO-ECP = Fischer et al. (eds) 1995, Guía FAO Pacífico centro-oriental, Vol. II (Acanthuridae by Krupp, Chaetodontidae) and Vol. III (Pomacanthidae, Krupp & Schneider). Downloaded the scanned PDFs from fao.org and read the pages as images.
- FB = FishBase species pages, morphometrics pages (photo-based), LWR and length-length tables (fetched 2026-12-11).
- SH1905 = Snodgrass & Heller 1905, Shore fishes of the Revillagigedo, Clipperton, Cocos and Galápagos Islands (Proc. Wash. Acad. Sci. 6), based on Hopkins-Stanford Galápagos Expedition specimens. Page images checked for the fractions.
- JE = Jordan & Evermann 1896/1898, Fishes of North and Middle America (Bull. USNM 47), parts 1 and 2. OCR text; fractions often unreadable, used only where clear.
- Lourie2004 = Lourie, Foster, Cooper & Vincent 2004, A Guide to the Identification of Seahorses (Project Seahorse / TRAFFIC).
- Fulton2007 = Fulton, C.J. 2007, Coral Reefs 26:217-228 (swimming mode by genus, field and Ucrit speeds).
- Not reachable: Smithsonian SFTEP species pages (site is JavaScript-driven; FishBase cites it as Ref. 55763, Robertson & Allen 2008, so FB size figures marked "Ref 55763" ARE the SFTEP numbers); Grove & Lavenberg 1997 (not online); Allen, Steene & Allen 1998 (not online); Blake 1976 and Consi et al. 2001 (paywalled).

---------------------------------------------------------------------

### 1. Pacific seahorse, Hippocampus ingens Girard 1859

#### Size
- Maximum recorded height (Ht, coronet tip to tip of uncurled tail): 31 cm [Lourie2004]; FB max 30 cm TL [FB, Ref. 2850]. JE: "reaching a length of nearly a foot"; JE's described specimens 6 in (15 cm), Girard's San Diego types up to 9 in (23 cm).
- Height at onset of maturity (max reported) 5.4 cm [Lourie2004; FB "Lm 5.4"]. Newborn ~8.5 mm [Lourie2004].
- Depth range 1-20 m typical, max 60 m [Lourie2004]; FB 0-60 m, usually 3-18 m.
- No Galápagos-specific size data found. Suggested typical adult for the scene: 15-23 cm Ht (JE specimens + Girard types), range 10-30 cm.
- LWR (FB): Bayesian (body-shape level, not species data) a=0.00447, b=3.00, TL cm; one empirical row a=0.00237, b=3.000, SL 15.1-19.3 cm, n=3, locality not given.
  Mass at 15 / 18 / 23 cm: 15 / 26 / 54 g (Bayesian) vs 8 / 14 / 29 g (empirical). DISAGREEMENT about 2x; for an 18 cm animal use roughly 15-25 g.

#### Counts and shape (Lourie2004 unless noted)
- Trunk rings 11; tail rings 39 (38-40). JE: rings 11 + 36-38 (older count convention; consistent within a ring or two).
- Dorsal fin rays 19 (18-21) [Lourie2004]; FB 18-21; JE D.19. Dorsal fin sits on 2 trunk rings + 1 tail ring [Lourie2004]; JE "on 3+2 rings" (OCR-damaged).
- Pectoral fin rays 16 (15-17) [Lourie2004; FB 15-17]. Anal fin tiny (JE A.4). No caudal fin; prehensile tail.
- HL/SnL = 2.3 (2.1-2.5) [Lourie2004]; JE: snout "2+ to 2½ in head" (agrees). [M] on seahorse_alcala_2.jpg: HL/SnL about 2.4.
- Coronet: medium-high, tilted backwards, five well-defined points/flanges at top [Lourie2004]; JE: coronet well developed, five spines.
- Spines: variable, low rounded bumps to well-developed blunt spines; prominent long drooping single cheek spine; prominent eye spine; males often a prominent keel; mature females often a dark patch below the anal fin [Lourie2004]. JE: spines on head and body high, with large fringed flaps.
- Body depth: JE (males) greatest depth about 1⅓ in head (OCR "1}" unreadable fraction; roughly 0.7-0.8 HL); female more slender. [M] seahorse_alcala_2: max trunk depth ~0.63 HL, ~0.14 Ht.
- Head angle: Lourie2004 "heads positioned at right angles to their bodies". [M] resting animal in seahorse_alcala_2: snout axis about 65-80° from trunk axis (snout dipped).
- Tail vs body: JE "tail longer than head and body together" (so TaL > 0.5 Ht). [M] on seahorse_alcala_2 gave HL ≈ 0.23, trunk ≈ 0.35, tail ≈ 0.42 of the summed length, but the tail is foreshortened and curled in that photo, so the JE statement should win. NO published H. ingens HL/Ht, TrL/Ht, TaL/Ht ratios were found (Lourie et al. 2016 Zootaxa revision and a 2023 Biotempo morphometric paper exist but could not be read). Suggested build values, flagged as estimates: HL 0.20-0.23 Ht, trunk 0.25-0.28, tail 0.50-0.55; SnL = HL/2.3.
- Lourie measurement definitions (for the builder): HL = mid-point of cleithral ring to snout tip; SnL = bump just in front of eye to snout tip; trunk = cleithral ring mid-point to lateral mid-point of last trunk ring; tail = last trunk ring to tip of uncurled tail; Ht = coronet tip to uncurled tail tip.

#### Colour
- Lourie2004: reddish-maroon, grey, yellow and gold, various browns; may have fine white lines and dark markings running vertically down the body.
- JE (Mexican specimens): blackish, usually plain, faintly barred darker; pale papillae give scattered whitish specks; a white dot before the eye; sometimes whitish streaks behind the eye; body sometimes with black dots.
- Sampled hex from photos (median 9x9 px): orange morph #c54d25 to #e16237 (trunk), head shaded #965a27, tail #c95e37 (seahorse_alcala_2); orange-ochre #c07040 / #a54801 (seahorse_alcala_1); grey-brown morph #594b48 with fine white dots and lines (seahorse_cc0_1, aquarium). Saddles a little darker than the trunk; fine white vertical lines on the trunk rings.

#### Kinematics and posture
- Propulsion: dorsal fin undulation is the main thrust; pectoral fins (beside the head) steer and stabilise; the tiny anal fin barely contributes; lateral trunk bending is "very rarely seen" and only for quick escape [Schmid & Senn 2002 Vie et Milieu 52:201-207; Blake 1976 abstract: dorsal and pectoral fins both scull].
- Dorsal fin-beat frequency: H. hudsonius (=H. erectus, 15-19 cm, similar build) 30-42 Hz, mean 37.6 Hz; H. zosterae 42-54 Hz [Ashley-Ross 2002, J Exp Zool 293:561-577, high-speed video at 500 fps]. A sinusoidal wave travels front to back; in the larger species the wavelength is SHORTER than the fin (several waves on the fin at once); the fin is effectively invisible to the eye (above flicker fusion) [Ashley-Ross 2002, citing Blake 1976]. No H. ingens measurement found; use 30-40 Hz.
- Wave amplitude: no measured value found. (A 2021 CFD study, PMC8478598, used ±π/5 (36°) ray swing as a model parameter, not a measurement.)
- Speed: no primary measured cruising speed found. Seahorses are among the slowest swimmers; posture inclines toward the swimming direction as speed rises and the tail stretches out [Schmid & Senn 2002]. Suggest under 0.5 BL/s for animation, flagged as an estimate.
- Holdfast: tail curled round gorgonians, black coral branches, sponges [FB Ref 5227; Lourie2004]. FB: "Nocturnal"; "often camouflaged within the branches of gorgonians and black coral trees where they are seen to curl their tail around the branches".
- Pivot feeding (H. reidi, a close relative of H. ingens per Lourie2004 genetics note; head length 33-34 mm): hyoid rotates first, neurocranium starts to rotate at 0.4 ms, mouth opens at 0.7 ms, peak gape angle 159° at 3.0 ms, maximal neurocranium (head) rotation 26.7 ± 8° at 3.6 ms, prey starts moving at 4.0 ms [Roos et al. 2009, J Exp Biol 212:3490-3498]. Newborn H. reidi: >40° in <2.5 ms (Van Wassenbergh et al. 2009 Biol Lett, from search summary only, not verified). Animate the strike as an upward head flick of about 25-30° completed in about 4 ms (i.e. one frame), then slow return.
- Social: male broods (brood size usually 400, max 2000; gestation 14-15 d) [Lourie2004]. Solitary or pairs; no group numbers found.

---------------------------------------------------------------------

### 2. Barberfish, Johnrandallia nigrirostris (Gill 1862)

#### Size
- Max 20 cm TL [FB Ref. 9286 = Allen & Robertson 1994; FAO-ECP "Talla máxima: 20 cm de longitud total"] (two sources agree). Common 14 cm TL [FB Ref. 55763 = SFTEP].
- Depth 6-12 m usually, rarely to 40 m [FAO-ECP; FB].
- Galápagos note: SH1905 had only one Galápagos specimen (Seymour) and called it "the only record of the species from the Galapagos". Today it is listed for Galápagos (Wikipedia/IUCN), but I found no Galápagos size data. Suggested scene size 12-18 cm TL.
- SL/TL: TL = 1.160 SL (SL/TL 0.862) [FB length-length]; FB photo morphometrics SL = 85.2% TL; [M] on Gilbert & Starks 1904 plate (barberfish_gilbert_drawing_PD.jpg) SL/TL ≈ 0.84. Agree.
- LWR: a=0.0210, b=3.215, TL 4.2-20.7 cm, n=29, Gulf of California [FB]; Bayesian a=0.02754, b=3.08. Mass at 12 / 14 / 18 cm TL: 62 / 102 / 228 g vs 58 / 93 / 202 g (agree within 10%).

#### Counts
- D XI-XII, 24-25; A III, 18-20 [FB]; JE: D XII, 24; A III, 20 (agree). Pectoral soft rays 16; pelvic thoracic, below D1 origin [FB morph data, Burgess 1978]. LL complete, extends over caudal peduncle; lateral-line scales 52-63 [FB].
- Description [FB, Ref 55763]: body deep, compressed, disk-shaped; dorsal head profile steep and concave; snout pronounced; teeth very small, comb-like band; pelvic spine with axillary process.

#### Proportions (fraction of TL unless stated)
| Measure | FB photo morphometrics (Jonig_u0.jpg) | [M] Gilbert & Starks 1904 Pl. XXIV | Note |
|---|---|---|---|
| SL | 0.852 | 0.84 | FB LL relation gives 0.862 |
| Head length | 0.280 | 0.29 | agree |
| Eye diameter | 0.192 HL | ~0.25 HL (orbit ring incl.) | disagree; use ~0.21 HL |
| Pre-orbital (snout) | 0.413 HL | ~0.32 HL | disagree; JE: snout shorter than eye |
| Body depth (max) | 0.562 | 0.63 incl. scaly soft-fin bases; max at ~0.5 TL | FB likely excludes fin bases |
| Pre-dorsal (D origin) | 0.320 | 0.24 | DISAGREE strongly; drawing shows first spine above the nape band at 0.24 TL |
| Pre-pelvic | 0.312 | 0.33 | agree |
| Pre-pectoral | 0.293 | 0.32 | agree roughly |
| Pre-anal | 0.535 | 0.56 | agree |
| Caudal aspect ratio | 2.59 | - | |
- [M] further (Pl. XXIV): pectoral fin length ~0.24 TL; pelvic fin length ~0.22 TL; longest dorsal spines (5th-7th) ~0.14 TL above the back; least caudal-peduncle depth ~0.11 TL at 0.84 TL; caudal fin height at margin ~0.25 TL; caudal margin truncate to very slightly rounded.
- [M] side silhouette from Pl. XXIV (y measured from the snout-tip level, + up, as fraction of TL; includes the scaly soft dorsal and anal lobes, spinous dorsal excluded):

| x/TL | 0.0 | 0.1 | 0.2 | 0.3 | 0.4 | 0.5 | 0.6 | 0.7 | 0.8 | 0.84 | 0.9 | 1.0 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| top | 0.00 | +0.15 | +0.33 | +0.40 | +0.41 | +0.41 | +0.40 | +0.36 | +0.34 | +0.13 | +0.15 | +0.19 |
| bottom | -0.01 | -0.09 | -0.11 | -0.16 | -0.19 | -0.21 | -0.22 | -0.22 | -0.17 | -0.00 | -0.02 | -0.06 |
  (The fish is deepest at 0.45-0.6 TL; the soft dorsal and anal lobes end at about 0.84-0.86 TL and overhang the peduncle.)
- Body width: no published value found. Chaetodontids are strongly compressed; flagged estimate 0.10-0.12 TL.

#### Colour (JE description + FB + photos)
- Body yellow (bright lemon in life), lower head and breast silvery-white; black snout tip/"black nose" (FB: snout with a dark stain); eye ringed black; a narrow black bar between the eyes; black band from the dorsal origin down the nape to behind the eye (nape band, bordered whitish); black border along the opercle edge and pectoral base; a broad black band along the base of the soft dorsal running back to the peduncle; caudal, pectoral and pelvic fins pale yellow [JE; FB Ref 55763].
- Sampled hex (barberfish_ilyes_1.jpg, flash): yellow flank #decb3e, upper flank #d2a613, silver cheek #d8cebd, belly #e4d5a9, snout-tip black #19180b, nape band #5a4127 (dark brown-black), dorsal-base band #311f07, iris #473c24, eye ring #623a16, pelvic fin #bbc115, caudal fin (translucent over dark background) #6b7d07. Suggested albedo: yellow #e0c83a, silver #dcd6c4, black marks #1a160c.

#### Kinematics and behaviour
- Swimming mode: no barberfish study. Chaetodontidae in Fulton2007: Chaetodon 90% pectoral-caudal (simultaneous body-caudal undulation augmented by pectoral strokes, "chaetodontiform"), 4% pectoral only, 6% caudal (n=589); Heniochus 80% pectoral-caudal, 20% pectoral. Field speeds of pectoral-caudal swimmers: mean 25.9 cm/s (range 19.3-35.8) at mean 10.6 cm TL (≈2.4 BL/s); Ucrit mean 52.8 cm/s; field speeds ≈ 50% of Ucrit.
- Pectoral fin-beat frequency: none for chaetodontids. Proxy (deep-bodied perciform labriform swimmer, bluegill): 1.2 Hz at 0.3 TL/s rising to 2.1 Hz at 1.0 TL/s; gait change to added body-caudal swimming at 1.1 TL/s [Gibb, Jayne & Lauder 1994 J Exp Biol 189:133-161].
- Group behaviour: "often in large schools" over rocky and coral reefs; form pairs during breeding; pick parasites from larger fishes such as Paranthias colonus [FB]. At Malpelo it was the cleaner with the most cleaning events and client species; it cleaned only in large groups over large rocks or massive coral (cleaning stations) [Quimbayo et al. 2016, Marine Biodiversity, doi 10.1007/s12526-016-0493-2, from search summary; full text not opened]. At Cocos, "Sharks swim through static schools of barberfish Johnrandallia nigrirostris which feed on their ectoparasites", documented for >30 years, especially scalloped hammerheads, three stations (Alcyone, Manuelita, Roca Sucia) [IUCN SSC ISRA factsheet "Cocos Island and Seamounts", citing White et al. 2015 and Nalesso et al. 2019]. Dive-report (non-scientific): hammerheads slow down and tilt sideways when entering the barberfish school.
- No school size counts or spacing values found.

---------------------------------------------------------------------

### 3. King angelfish, Holacanthus passer Valenciennes 1846

#### Size
- Max 35.6 cm TL [FB Ref. 5592]; common 15 cm TL [FB Ref. 55763 = SFTEP]. Depth 4-30 m [FB].
- No Galápagos-specific mean size found. SH1905 had 36 specimens from Galápagos and Cocos; "young examples 90 mm long". Suggested scene adults 20-30 cm TL, juveniles 5-12 cm.
- SL/TL: TL = 1.278 SL (6-21.1 cm, mixed sexes) -> SL/TL 0.782 [FB LL]; FB photo morphometrics SL 78.9% TL (agree).
- LWR: a=0.0271, b=3.084, TL 2.6-20.0 cm, n=44, Bahía de La Paz [FB]; a=0.108, b=2.618 TL, Loreto Bay [FB]; Bayesian a=0.02818, b=2.92. Mass at 15/20/25/30 cm TL: 115/279/555/974 g (La Paz), 130/275/493/795 g (Loreto), 77/177/340/580 g (Bayesian). The two empirical fits agree to 20 cm; Bayesian is ~35% lighter (flag; prefer empirical).
- Secondary (HandWiki/Wikipedia, not verified): males up to 50% longer and 300% heavier than females.

#### Counts
- D XIV, 17-20; A III, 16-22 for family, species A III,16-18 [FAO-ECP key: "aleta dorsal con XIV espinas y 17 a 20 radios blandos"; JE: D XIV,17 or 18; A III,16-18]. Lateral-line scales 75-80 [FAO-ECP; JE agree]. Strong preopercular spine (family); interopercle with 1-4 strong spines; vertical limb of preopercle serrate [FAO-ECP key].

#### Proportions
| Measure | Value | Source |
|---|---|---|
| SL | 0.789 TL (photo), 0.782 TL (LL) | FB |
| Head length | 0.197 TL (photo); JE "Head 4" = 0.25 SL = 0.196 TL | FB, JE (agree) |
| Eye | 0.207 HL | FB photo |
| Pre-orbital | 0.369 HL | FB photo |
| Body depth | 0.508 TL (photo); SH1905 Galápagos specimens "depth about 1⅖" in length = 0.714 SL = 0.56 TL | DISAGREE ~10%; SH1905 says JE and Valenciennes's figure are "not nearly deep enough". Use 0.53-0.56 TL for Galápagos adults |
| Pre-dorsal | 0.174 TL | FB photo |
| Pre-pelvic / pre-pectoral | 0.192 / 0.199 TL | FB photo |
| Pre-anal | 0.462 TL | FB photo |
| Caudal aspect ratio | 1.77 | FB photo |
- White bar: narrow vertical bar just behind the pectoral base, "much narrower than the length of the pectorals" [FAO-ECP key]; "generally widest at the upper end" [SH1905]; JE: below the 7th dorsal spine, attenuated and curved backward below. [M] kingangel_ilyes_1: bar about 0.05 TL wide at the top, starts at the dorsal-fin base and ends just above the pelvic level, about 0.3 TL behind the snout.
- Fins [M on kingangel_ilyes_1 / keats; FAO-ECP Fig. 2]: soft dorsal and anal produced into long pointed tips reaching beyond the caudal base (adults; SH1905: young have these "less attenuated"); caudal truncate with slightly produced corners; pectoral rounded, about 0.2 TL; pelvics long, pointed, first ray filamentous.
- Body width: no value found; flagged estimate 0.12-0.14 TL (strongly compressed family, FAO-ECP "fuertemente comprimido").

#### Colour
- Adult [JE after Gill; photos]: dark purplish-brown/blue-grey body, densely dotted; narrow white bar behind the pectoral; dorsal and anal with blue or orange-yellow margins; caudal yellow; pectorals yellow; head with blue lines in some descriptions.
- Pelvic fins and sex: white in males, yellow in females per Reef Life Survey and Wikipedia/HandWiki; aquarium sources call this "debatable" (some say the reverse). No primary study found: FLAG. Both Galápagos/Panama photos here show white pelvics.
- Sampled hex: kingangel_ilyes_1.jpg (flash, green-cast water): body #32454d to #365555, head #29607a, white bar #fefefe, caudal #ffff2b (saturated yellow), anal margin orange #fd802d, pectoral #8f992f (yellow fin over dark body), pelvic #e0fffd, yellow spot on snout #faff32. kingangel_keats_galapagos.jpg (blue ambient): body #10366c to #194b82, head #1961cc, bar #f7ffff, caudal #ead731, pelvic #d6fbf5. Suggested albedo: body #2c3e4a (blue-grey-brown), bar #f4f6f2, caudal #f2d21e, fin margins #f08a2a with a thin #2a6fd0 blue edge, pelvic (male) #e8f2f0.
- Juvenile (SH1905, Galápagos specimens, verbatim colours paraphrased): light-blue vertical bar behind the shoulder; body behind it hazel-brown crossed by narrow deep-blue vertical stripes one scale wide; head and front body darker brown without stripes; snout rufous; a blue band from isthmus to before the eye and another from first dorsal spine to preopercle spine; spinous dorsal orange, blue-tipped; pectoral light orange; caudal deep orange with a chrome-yellow stripe at base, posterior border bluish. kingangel_juvenile_dm.jpg (subadult) shows this blue-striped, orange-tailed pattern.

#### Kinematics and behaviour
- Swimming mode: no Holacanthus study. Fulton2007: Pomacanthus (large angelfishes, nearest relatives in the study) 69% pectoral (labriform), 31% pectoral-caudal (n=104); Centropyge and Pygoplites mostly pectoral-caudal. Pectoral-swimmer field speeds: mean 31.7 cm/s (9.2-68.8) at mean TL 11.3 cm; field ≈ 70% of Ucrit for MPF swimmers. Fin-beat proxy as for barberfish (bluegill 1.2-2.1 Hz at 0.3-1.0 TL/s; gait change to body-caudal at 1.1 TL/s).
- Behaviour [FB]: diurnal grazer on sessile invertebrates and algae, specialising on sponges, also plankton; females more territorial; pair bonds; "monogamous and always in home-ranging pairs, that is they do not defend an exclusive territory" (Ref 52884); sometimes mixed aggregations with Pomacanthus zonipectus; cleaning behaviour observed in juveniles. At Cocos cleaning stations hammerheads visit "congregations of smaller fish, mostly barberfish and king angelfish" (DAN dive article, non-scientific; consistent with ISRA which names only barberfish).

---------------------------------------------------------------------

### 4. Yellowtail (razor) surgeonfish, Prionurus laticlavius (Valenciennes 1846)

Taxonomy note (important): FAO-ECP 1995 treated two species: P. laticlavius ("Razor surgeonfish", max 32 cm TL, Galápagos/Colombia/Ecuador range on its map) and P. punctatus ("Yellowtail surgeonfish", spotted, max 60 cm TL, Gulf of California to Central America). Catalog of Fishes now lists P. punctatus, Xesurus clarionis and Xesurus hopkinsi as synonyms of P. laticlavius (following Ludt et al. 2018). FishBase's 60 cm max therefore comes from the spotted northern form. The Galápagos fish is the type form (type locality Galápagos, holotype MNHN A-7493).

#### Size
- Max: FB 60 cm TL (Ref 55763 = SFTEP, after the merger); FAO-ECP 32 cm TL for laticlavius sensu stricto. DISAGREEMENT. Galápagos evidence: SH1905 "typical specimen" from Galápagos/Cocos, Length 355 mm (Jordan-school "length" = SL; -> about 42 cm TL using TL = 1.179 SL), which already exceeds FAO's 32 cm.
- Galápagos abundance and implied size: mean abundance > 300 ind. per 500 m² and biomass > 240 kg per 500 m² in shallow low-upwelling Galápagos regions (Kingsford et al. 2023 as quoted by Tebbett et al. 2024, Coral Reefs 43:299-305), i.e. mean mass about 0.8 kg, which with the FB LWR means mean TL ≈ 34 cm. P. laticlavius makes up >94% of herbivorous reef-fish productivity in the Eastern Galápagos [Tebbett et al. 2024].
- Suggested scene: adults 28-40 cm TL (mean ~33 cm), FB common 25 cm TL.
- SL/TL: TL = 1.179 SL (SL/TL 0.848); TL = 1.058 FL [FB LL]. FB photo morphometrics SL 84.8% and 82.9% TL; FL 94.5% and 96.7% TL. [M] on Gilbert & Starks Pl. XXV: SL ≈ 0.82 TL.
- LWR: Bayesian (body-shape level) a=0.01995, b=3.01 TL; empirical a=0.03407, b=3.000 SL 22.4-23.0 cm, n=3. Mass at 25/30/35/42 cm TL: 322/557/886/1534 g (both fits agree within 1%).

#### Counts and structure
- D VII-VIII, 26-28; A III (first rudimentary), 22-23 [SH1905: D VII,26, A III,22; JE: D VII,27 (VIII,28), A III or IV,23; JE punctatus: D VII-VIII,26, A III,23].
- Caudal peduncle: 3 large median plates on each side, nearly equal in size, each with a hard knife-like longitudinal keel whose front angle is raised and acute; each plate black; in front of these numerous smaller dusky plates, each a conspicuous black spot, some with a tiny spine [SH1905; JE and FAO-ECP drawing: 3 plates]. JE (punctatus): plates whitish with black bases. [M] Pl. XXV: plates centred at about 0.69, 0.73, 0.77 TL from the snout, spacing ≈0.04 TL, on the peduncle mid-line; scattered black spots from about 0.55 TL back to the plates, densest above the anal fin rear.
- Teeth: one series per jaw, each tooth expanded, 5 rounded lobes [SH1905].

#### Proportions
| Measure | SH1905 Galápagos | FB photo u0 | FB photo u1 (40 cm SL) | [M] Pl. XXV (type of X. hopkinsi) |
|---|---|---|---|---|
| Head length | 3 4/7 in SL = 0.28 SL = 0.24 TL | 0.262 TL | 0.200 TL | 0.19 TL |
| Body depth | "about 2" in SL = 0.50 SL = 0.42 TL; varies "greater than half length" to "much less" | 0.456 TL | 0.452 TL | 0.40 TL body, 0.48 incl. dorsal+anal |
| Eye | 1/3 of snout | 0.177 HL | 0.218 HL | 0.17 HL |
| Pre-orbital | - | 0.653 HL | 0.491 HL | eye very high: centre 0.09 TL behind and 0.125 TL above snout tip |
| Pectoral | 4 in SL = 0.25 SL = 0.21 TL; JE "pectoral long as head" | - | - | 0.21 TL |
| Pelvic | 7⅓ in SL = 0.14 SL = 0.12 TL | - | - | - |
| Least peduncle depth | 3½ in HL = 0.08 SL = 0.068 TL | - | - | 0.069 TL |
| Pre-dorsal | - | 0.374 TL | 0.256 TL | 0.18 TL |
| Pre-pelvic | - | 0.276 | 0.256 | 0.25 |
| Pre-anal | - | 0.476 | 0.470 | ~0.45 |
| Caudal aspect ratio | - | 2.04 | 2.16 | - |
- The FB photo morphometrics disagree with each other on HL and pre-dorsal (0.26 vs 0.20; 0.37 vs 0.26). Use SH1905 + the drawing: HL ≈ 0.20-0.24 TL, dorsal origin above the gill opening (~0.18-0.25 TL).
- Caudal shape: SH1905 "caudal fin large, upper and lower margins convex, truncate posteriorly, slightly notched at middle"; JE (punctatus) "caudal evenly lunate"; FB FL/TL 0.945-0.967 means a shallow fork/emarginate. Photos show emarginate. Use emarginate with fork depth ≈ 4-5% TL.
- Profile: snout prominent and rounded; profile concave from snout to eye, bulging before the eye, slightly concave above the eye, then strongly convex to the dorsal origin; greatest depth at mid-body (or at the pelvic base in shallow-bodied fish); ventral outline about straight from chin to pelvics; lower jaw included; dorsal fin of almost uniform height (first 2 spines shorter); anal highest in front [SH1905].
- [M] side silhouette from Gilbert & Starks 1904 Pl. XXV (fraction of TL, measured from snout-tip level, + up; includes the low dorsal and anal fins):

| x/TL | 0.0 | 0.1 | 0.2 | 0.3 | 0.4 | 0.5 | 0.6 | 0.7 | 0.75 | 0.8 | 0.85 | 0.9 | 1.0 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| top | 0.00 | +0.19 | +0.28 | +0.32 | +0.33 | +0.32 | +0.29 | +0.23 | +0.15 | +0.09 | +0.13 | +0.17 | +0.21 |
| bottom | -0.01 | -0.05 | -0.10 | -0.12 | -0.14 | -0.15 | -0.14 | -0.10 | -0.05 | +0.02 | -0.03 | -0.07 | -0.12 |
  (Dorsal and anal fin height above/below the body about 0.05-0.06 TL; dorsal ends ~0.76 TL, anal ~0.75 TL.)
- Body width: no value found; flagged estimate 0.12-0.15 TL (acanthurids are compressed).

#### Colour
- SH1905 (Galápagos specimens): "plain dark gray with black spots on caudal peduncle". JE/Valenciennes plate: yellowish with darker lateral band (SH1905 says that figure is inaccurate). JE punctatus (northern form): olive-green, evenly covered with small round black spots; caudal peduncle and fin abruptly bright yellow.
- Photos (Galápagos and Panama): grey body, bright yellow caudal fin, two dark vertical bars on the head (one through/behind the eye, one across the nape/opercle; visible in surgeon_ilyes_1 and surgeon_carrara_galapagos), black peduncle plates and black spots.
- Sampled hex (surgeon_ilyes_1, flash): upper flank #9ba0a3, mid flank #c2b9b6, belly #f5f2f2, head bar #798e93 (lighter than true black because of flash), caudal #e0ea53. Galápagos school in turbid water (surgeon_perry_school_galapagos): body #617774, tail muted #717776. Suggested albedo: body #7d7f80 grey, belly #b8b6b2, head bars and plates #1c1c1e, caudal #e8d22a.

#### Kinematics and behaviour
- Swimming mode: Prionurus not studied. Fulton2007: Acanthurus 99% pectoral (labriform) (n=290), Ctenochaetus and Zebrasoma 100% pectoral; Naso 98% caudal. Treat Prionurus as labriform cruiser (flapping pectorals, body rigid) switching to body-caudal for bursts; flag as inference from relatives. Pectoral-mode field speeds: mean 31.7 cm/s (9.2-68.8) at mean TL 11.3 cm; field ≈70% of Ucrit [Fulton2007]. Fin-beat proxy: bluegill 1.2-2.1 Hz at 0.3-1.0 TL/s, gait change at 1.1 TL/s [Gibb et al. 1994]; Gomphosus wrasse pectoral stroke plane tilted ~20° from vertical, frequency and swept area rise with speed (Walker & Westneat 1997, search summary only).
- Group behaviour: "Inhabits shallow waters and forms big schools"; herbivore feeding in schools on algae on rock [FB]; FAO-ECP "forma grandes cardúmenes". Density > 300 ind. per 500 m² (0.6 per m²) averaged over Galápagos survey areas [Tebbett et al. 2024 quoting Kingsford et al. 2023]. Reef Life Survey: about 36 fish per transect where present (search summary). No nearest-neighbour spacing found; photos (surgeon_ilyes_1, surgeon_perry_school_galapagos) show fish about 0.5-1 BL apart, all heading the same way (my reading, not a measurement).

---------------------------------------------------------------------

### Behaviour near snorkellers and divers (all four)
- No published flight-initiation distances found for these species. A Galápagos dataset of 2,151 diver-approach FIDs for reef fishes (central Galápagos, 10-15 m, 2020-2021; Lamb & Smith; BCO-DMO dataset 913602) exists, but its data files returned "Unauthorized"/"AccessDenied" on 2026-12-11. Worth requesting.
- Qualitative only: seahorses cryptic and stationary on holdfasts [FB]; barberfish schools hold station while large sharks pass through them [ISRA]; king angelfish in home-ranging pairs [FB].

### Disagreements flagged
1. Surgeonfish max size: 32 cm (FAO-ECP, laticlavius s.s.) vs 60 cm (FB/SFTEP, incl. punctatus); Galápagos specimen 355 mm SL (SH1905) and mean ~0.8 kg in surveys imply fish routinely exceed 32 cm TL.
2. Surgeonfish caudal: truncate, slightly notched (SH1905) vs evenly lunate (JE, punctatus); FB FL/TL implies shallow emargination.
3. Surgeonfish HL and pre-dorsal differ by up to 45% between the two FishBase photos.
4. Barberfish pre-dorsal 0.32 TL (FB photo) vs 0.24 TL (Gilbert & Starks plate); eye and snout ratios also disagree.
5. King angel depth 0.51 TL (FB photo) vs 0.56 TL (SH1905 Galápagos specimens).
6. King angel pelvic-fin colour by sex: white = male per Reef Life Survey/Wikipedia; reversed by some aquarium sources; no primary study.
7. Seahorse mass: Bayesian LWR gives ~2x the empirical LWR.
8. Seahorse tail fraction: JE says tail > head+body; my photo measure (curled tail) gave less. No published ratios found.
9. King angel LWR: Bayesian ~35% lighter than the two empirical fits.

### Full citations
- Fischer W., Krupp F., Schneider W., Sommer C., Carpenter K.E., Niem V.H. (eds) 1995. Guía FAO para la identificación de especies para los fines de la pesca. Pacífico centro-oriental. Vol. II (pp. 843-844 Acanthuridae, 1003 Johnrandallia) and Vol. III (pp. 1388-1389 Pomacanthidae). FAO, Rome. https://www.fao.org/4/t0852s/t0852s.zip , https://www.fao.org/4/v6250s/v6250s.zip
- Snodgrass R.E., Heller E. 1905. Shore fishes of the Revillagigedo, Clipperton, Cocos and Galapagos Islands. Proc. Wash. Acad. Sci. 6:333-427 (pp. 400-406 used). https://archive.org/details/shorefishesofrev00snodrich
- Jordan D.S., Evermann B.W. 1896, 1898. The fishes of North and Middle America. Bull. U.S. Natl. Mus. 47, pt 1 (p. 776-777 H. ingens) and pt 2 (pp. 1673-1674, 1682-1683, 1694-1696). archive.org fishesofnorthmid01jord / 02jord.
- Gilbert C.H., Starks E.C. 1904. The fishes of Panama Bay. Mem. Calif. Acad. Sci. 4. Plates XXIV, XXV.
- Lourie S.A., Foster S.J., Cooper E.W.T., Vincent A.C.J. 2004. A Guide to the Identification of Seahorses. Project Seahorse and TRAFFIC North America. pp. 58-59. https://www.traffic.org/site/assets/files/9411/a-guide-to-the-identification-of-seahorses.pdf
- Ashley-Ross M.A. 2002. Mechanical properties of the dorsal fin muscle of seahorse (Hippocampus) and pipefish (Syngnathus). J. Exp. Zool. 293:561-577.
- Schmid M.S., Senn D.G. 2002. Seahorses: masters of adaptation. Vie et Milieu 52:201-207.
- Roos G., Van Wassenbergh S., Herrel A., Aerts P. 2009. Kinematics of suction feeding in the seahorse Hippocampus reidi. J. Exp. Biol. 212:3490-3498.
- Fulton C.J. 2007. Swimming speed performance in coral reef fishes: field validations reveal distinct functional groups. Coral Reefs 26:217-228.
- Gibb A.C., Jayne B.C., Lauder G.V. 1994. Kinematics of pectoral fin locomotion in the bluegill sunfish Lepomis macrochirus. J. Exp. Biol. 189:133-161.
- Tebbett S.B., Yan H.F., Lutzenkirchen L.L., Siqueira A.C., Bellwood D.R. 2024. Global patterns of herbivorous reef fish productivity: the role of Prionurus laticlavius in the Galápagos. Coral Reefs 43:299-305.
- Quimbayo J.P., Dias M.S., Schlickmann O.R.C., Mendes T.C. 2016. Fish cleaning interactions on a remote island in the Tropical Eastern Pacific. Marine Biodiversity. doi:10.1007/s12526-016-0493-2.
- IUCN SSC Shark Specialist Group, ISRA factsheet "Cocos Island and Seamounts" (Central and South Pacific).
- Eschmeyer's Catalog of Fishes, genus Prionurus (accessed 2026-12-11).
- FishBase species 3284, 12310, 8294, 13417 (summary, morphometrics, LWR, LL pages; accessed 2026-12-11).

---

## Part D. Galápagos tetrapods: green (black) turtle, sea lion, penguin, marine iguana

Researched 2026-12-11. Every number carries its source; "[est]" marks my own measurement from a
photo or drawing (perspective errors of 5 to 15 percent likely), "[calc]" marks arithmetic on
published numbers. Disagreements are flagged with **DISAGREE**. Image files are in `refs/`,
credits in `sources_tetrapods.md`.

---

### 1. East Pacific green turtle, "black turtle" (Chelonia mydas, Galápagos population)

#### 1.1 Size at Galápagos

| What | Value | Source |
|---|---|---|
| Nesting females, average | SCL about 81 cm, CCL about 85 cm ("Chelonia nest at relatively small size in Galapagos") | Pritchard 1971, quoted in Fritts 1981, J. Herpetol. 15:293 (p. 296) |
| Nesting females, average (2nd source) | mean CCL 80.0 cm, range 74.0 to 100 cm | review quoted in search snippet (core.ac.uk 11024492, could not open: 403). Treat as unverified |
| Gravid females collected 1905 (Slevin, CAS) | CCL 75.5 to 100.1 cm (yolked eggs: 75.5, 82.0, 84.0, 88.5, 89.3, 90.0, 94.5, 100.1) | Fritts 1981 Tables 1, 2 |
| Smallest Galápagos nester (old record) | SCL 66.7 cm | 1983 Noticias de Galápagos, via search snippet (unverified) |
| Adult foraging turtles tracked 2020s (yellow morphotype, mostly males) | males CCL 82.5 to 92.5 cm, body mass 85 to 133 kg; two females CCL 96.0 cm / 80 kg and 105.0 cm / 129 kg | Muñoz-Pérez et al. 2026, Front. Amphib. Reptile Sci. 4, Table 1 |
| Foraging-ground juveniles, Bahía Elizabeth area | inner reef mean CCL 61.2 ± 8.9 cm; outer slope 50.1 ± 10.4 cm | Carrión-Cortez et al. (feeding ecology), via search snippet |
| Foraging-ground juveniles 2010 to 2017 | mean CCL 58.4 ± 7.9 cm, range 40.9 to 84.5 cm, n = 438 (88.7 % juveniles) | growth paper, via search snippet |
| Black-turtle adults on a foraging ground (Gulf of California, same lineage) | SCL 64.1 to 96.7 cm (mean 79.6 ± 1.5); mass 38.6 to 120.5 kg (mean 75.1 ± 4.1 kg) | Seminoff, Jones & Marshall 2006, MEPS 322:269 |
| CCL to SCL | CCL ≈ 1.05 SCL | Fritts 1981 (pers. obs.); Mabul Is., Sabah regression SCL = 0.903 CCL + 11.6 mm (IJFAS 2017 5(6):174) |

**For the model:** an adult snorkellers meet at Galápagos is SCL 75 to 90 cm, 60 to 120 kg.
Use SCL 0.80 m for a female, 0.78 m for a male (males have the long tail). Many turtles
seen in mangrove bays (Elizabeth, Tortuga Bay, Black Turtle Cove) are juveniles of SCL 0.45 to 0.65 m.

**DISAGREE:** nesting-female averages run 80 (review) to 85 cm CCL (Pritchard); Fritts' own
1905 gravid females are larger (median about 89 cm CCL). The Muñoz-Pérez adults are the
yellow morphotype (Indo-Pacific affinity), not the black turtle; black females that nest
at Galápagos are the ones to build.

#### 1.2 Proportions (fractions of SCL)

Measured black-turtle males, Colola, Mexico (Delgado-Trejo et al. 2024, Animals 15:2, Table 1, n = 132):
SCL 67.5 cm, SCW 54.9, CCL 70.5, CCW 70.6, plastron 45.2, head width 9.5, total tail length 42.0,
body height 25.3 cm, mass 45.7 ± 6.5 kg.

| Proportion | Value | Source |
|---|---|---|
| Carapace width / length (straight) | **0.76 to 0.82**, gets narrower with age | FAO species catalogue (Márquez 1990) for *C. agassizii* |
| same, measured | 54.9 / 67.5 = **0.81** [calc] | Delgado-Trejo 2024 |
| same, other green turtles (for contrast) | 493.7 / 610 = 0.81 mixed juveniles, Borneo [calc] | IJFAS 2017 5(6):174 Table 2 |
| Body height (shell top to plastron) / SCL | 25.3 / 67.5 = **0.37** [calc] | Delgado-Trejo 2024 |
| Juvenile carapace depth / length (lab, 9.5 cm turtles) | 0.41 to 0.43 [calc] | Wileyto et al. 2026, Integr. Org. Biol. obag017, Table 1 |
| Plastron length / SCL | 45.2 / 67.5 = 0.67 (table flagged as noisy); Borneo 499.5 / 610 = **0.82** [calc] | Delgado-Trejo; IJFAS 2017 |
| Head width / SCL | 9.5 / 67.5 = **0.14** [calc]; Borneo 91.2 / 610 = 0.15 (juvenile-heavy) [calc] | Delgado-Trejo; IJFAS 2017 |
| Head length / SCL | Borneo 147.3 / 610 = 0.24 (juvenile-heavy sample, adults lower) [calc]; top-view photo of a Galápagos adult 0.25 [est] | IJFAS 2017; refs/turtle_swimming_masterfulnerd.jpg |
| Front flipper length / SCL | juveniles 0.58 to 0.61 ("flipper-shell length") | Wileyto 2026 Table 1 |
| same, adult Galápagos turtle in top view | about 0.65 (lower flipper laid flat) [est]; 0.5 in a diving photo where the flipper is foreshortened [est] | refs/turtle_swimming_masterfulnerd.jpg, refs/turtle_diving_bushe.jpg |
| Front flipper span | "roughly equal to carapace length" (popular source, weak) | search snippet, not used |
| Tail (total tail length, from plastron rear) | males 42 cm at SCL 67.5 (0.62 of SCL); Galápagos yellow males 35 to 47 cm; females 20 to 21 cm at CCL 96 to 105 (about 0.2 of SCL) | Delgado-Trejo 2024; Muñoz-Pérez 2026 |
| Manus / pes area ratio in sea turtles | 2.37 (front flipper much bigger than rear) | cited in Wileyto 2026 |

**DISAGREE / gap:** no adult measurement of front flipper length, chord or rear-flipper length
was found in an open source. Wyneken 2001 (*The Anatomy of Sea Turtles*, NOAA Tech. Memo
NMFS-SEFSC-470, public domain) has the drawings but every copy refused download (NOAA
repository 403, WHOI and UNT archive failed). Use 0.60 SCL for front flipper length (root at
the shoulder to tip), chord at the widest point about 0.25 of flipper length [est from the
masterfulnerd photo], rear flipper about 0.25 SCL long and almost as wide as long [est].

**Black-turtle carapace shape:** narrow and high-vaulted, with indentations above the rear
flippers and dark pigmentation (Cutzi et al. 2023, Animals 13:406, describing the east
Pacific population; FAO: "the smaller species of the genus Chelonia", width 76 to 82 % of
length). Outline: widest at about 40 % of SCL from the front, sides fall in (concave in top
view) over the rear flippers, a pointed or slightly notched rear end. In side view the
highest point is at about 35 to 45 % of SCL [est from photos]. The 1891 engraving
`refs/turtle_engraving_1891_artistic.jpg` (Swiss Family Robinson illustration) is artistic, not
to scale: use only for scale pattern and the flipper's scute mosaic.

#### 1.3 Colour (sampled from photos, median pixels)

| Part | Hex | Note |
|---|---|---|
| Carapace, adult, underwater (top view, shallow, algae film) | #577050 to #6b8266 | refs/turtle_swimming_masterfulnerd.jpg; water adds green |
| Carapace, deeper water | #508969 | refs/turtle_diving_bushe.jpg, heavy blue-green cast |
| Head and flipper skin, underwater | #68898e to #79a4aa (grey with blue cast); scale edges pale | masterfulnerd |
| Neck skin | #8c8d6d (olive-buff) | masterfulnerd |
| Head out of water (surface photo) | #a7a8d4 lit side, grey-violet; jaw sheath #fff7ee cream | refs/turtle_sharp_galapagos.jpg |

Suggested base colours for the model (neutral light, to be tinted by the water shader):
carapace dark olive-black #3a3d2c with olive-brown radiating streaks #5d5a3c; skin dark
grey #4e5552 with lighter scale borders #8e938c; plastron grey-white #c9c8bc [est, no plastron
photo checked]. Fritts 1981 records Galápagos turtles as "dark" or "yellow" morphs; the nesting
black morph is the dark one.
Algae film on old adults' carapaces gives the green-brown cast seen underwater.

#### 1.4 Swimming

| What | Value | Source |
|---|---|---|
| Mode | lift-based "underwater flight" with front flippers in synchrony; rear flippers tucked and pointed back, used as rudders | Davenport, Munks & Oxford 1984, Proc. R. Soc. B 220:447 (forelimbs "act like wings"); van der Geest et al. 2022 Sci. Rep. 12:18151 |
| Cruise cycle (wild adults, Great Barrier Reef, ROV film) | period 4.2 ± 0.32 s, i.e. **0.24 Hz** | van der Geest 2022 |
| Stage shares of the cycle | downstroke 19.7 %, sweep stroke (flippers clap in under the plastron) 19 %, recovery 1 19 %, upstroke 28 %, recovery 2 14 % | van der Geest 2022 |
| Flipper twist (pitch) | downstroke −72.4 ± 2.5°, upstroke and recovery 27.9 ± 4.8°, sweep 0° | van der Geest 2022 |
| Sweep reach | flipper tips come in to about half the carapace length | van der Geest 2022 |
| Thrust vs glide | about 30 % thrust, 70 % glide per cycle (robot replay of wild kinematics) | van der Geest et al. 2023, Sci. Rep. 13 (soft robot) |
| Descent stroke rate (diving, Ascension) | 30 to 40 beats/min at the start of the descent, 10 to 14 beats/min deeper | "First records of flipper beat frequency during sea turtle diving", JEMBE 2004 (ScienceDirect S0022098103005409), abstract |
| Speed, wild, ROV | about 0.2 to 1 m/s; mean about 0.6 m/s (about 1 SCL/s for 0.61 m SCL [calc]) | van der Geest 2022, 2023 |
| Speed, black turtles tracked on a foraging ground | 0.9 to 2.0 km/h, mean 1.4 km/h = **0.39 m/s** [calc] | Seminoff et al. 2006 |
| Speed control | faster mainly by bigger flipper amplitude, not by beat rate | cited in Davenport et al. lineage, hatchling study Booth 2014 Biol. Open |
| Travelling posture | neck fully out, head bobbing with each stroke, occasional head turns side to side | Seminoff 2006 (Crittercam) |

**DISAGREE:** stroke amplitude in degrees is not given in any source I could open; the
dorsoventral sweep in the ROV film is large (tip from well above the carapace line to below the
plastron, about ±45° at the shoulder [est]).

**Diving (black turtles, Gulf of California, 1065 dives):** dives 1.6 to 28 min by type;
resting (U-shaped Type 1) dives 12.6 ± 1.4 min mean, up to 26 min, at 12.5 to 26 m; max
dive per deployment 5 to 48 min (mean 16.1). Feeding events last 0.1 to 6.9 min (Seminoff 2006).
At Galápagos, snorkellers see them grazing algae on rocks in 1 to 5 m and resting under
ledges; the grazing turtle in the masterfulnerd photo has its front flippers spread on the
rock, head down at the algae, rear flippers flat.

#### 1.5 Near snorkellers

Galápagos National Park rule: stay at least 2 m from wildlife "even if they approach you"; no
touching, no feeding, no flash (Galapagos Conservancy park-rules page, rule 4 to 6; Charles
Darwin Foundation park-rules page, "at least 2 meters (6 feet) away"). Turtles grazing or resting
mostly ignore a snorkeller at 2 to 3 m and keep feeding; when they leave they do it with a few
strong strokes and then glide. (Behaviour from photo/video sets, no measured flight distance found.)

---

### 2. Galápagos sea lion (Zalophus wollebaeki)

#### 2.1 Size

| What | Value | Source |
|---|---|---|
| Adult females, lactating, El Malecón, San Cristóbal (n = 9) | mass 57.2 to 76.6 kg (mean 67.5); standard length 145 to 160 cm (mean 151.3); axillary girth 89 to 101 cm (mean 96.1) | Blakeway et al. 2021, PeerJ 9:e11206, Table 1 |
| Adult females, Caamaño Islet (n = 9) | mass 55.0 to 95.6 kg | Villegas-Amtmann et al. 2008, MEPS 363:299, Table 3 |
| Adult female maxima | about 95 kg, length 176 cm | Trillmich et al. 2014, quoted in Drago et al. 2016, PLoS ONE 11:e0147857 |
| Adult male maxima | about 158 kg, standard length 205 cm | same (Trillmich 2014 via Drago 2016) |
| Estimates in field guides | males 200 kg, females 50 to 100 kg | FAO Marine Mammals of the World (Jefferson, Leatherwood & Webber 1993) p. 231 |
| Popular ranges | 50 to 250 kg, 150 to 250 cm (ADW); female 1.5 m, male 2 m (Galápagos Conservation Trust) | Animal Diversity Web; GCT species page |
| Newborn pup | about 6 kg | ADW citing Aurioles & Trillmich 2008 |

**DISAGREE:** male mass runs from 158 kg (Trillmich's measured maximum) to 200 kg (FAO
estimate) to 250 kg (ADW, no citation). The measured figure is the one to trust: build an adult
bull at standard length 2.0 m and about 150 kg, a female at 1.5 m and 65 kg. The species is
the smallest of the sexually dimorphic sea lions (Drago 2016).

#### 2.2 Proportions (fractions of standard length, nose to tail tip lying straight)

| Proportion | Value | Source |
|---|---|---|
| Fineness ratio (length / max diameter) | **5.5** (California sea lion) | Feldkamp 1987, J. Exp. Biol. 131:117, abstract |
| Position of max girth | **0.40** of body length from the nose | Feldkamp 1987 |
| Galápagos female girth | 96.1 / 151.3 → max diameter about 30.6 cm if round = 0.20 of SL, fineness 4.9 [calc]; lactating females are fatter than a cruising animal | Blakeway 2021 |
| Fore-flipper length | "more than a quarter of the body's length" (otariids) | Animal Diversity Web, Otariidae account |
| Fore-flipper, fur seal for contrast | about 1/3 of total length; hind flippers slightly more than 1/4 | FAO Marine Mammals of the World (fur seal account) |
| Fore- and hind-flippers vs Steller sea lion | "relatively shorter" | FAO 1993, Zalophus account |
| Fore-flipper aspect ratio | 4.1 to 7.9 | Feldkamp 1987 and English 1976, as cited in a 2025 bio-robotics paper (Biomimetics 10:831, PMC12730486) |
| Turning | radius as small as 0.16 body lengths, turn rate over 600°/s | Fish, Hurley & Costa 2003, as cited there |

Model values (my synthesis, inside the sourced ranges): fore-flipper 0.26 SL long (insertion to
tip), max chord 0.30 of its own length at the wrist (AR about 4 to 5 for the pair as a wing),
hind flippers 0.20 SL with the five long toes fanning to a width of 0.10 SL; head (nose to the
ear pinna) 0.13 SL in females [est from refs/sealion_underwater_keats.jpg and
refs/sealion_male_sleeping.jpg]; the neck is long and mobile in females; adult males have a thick
neck and shoulders and a raised forehead (sagittal crest, FAO 1993; ADW).

#### 2.3 Colour

FAO 1993 (California + Galápagos): dry adult males dark brown, many stay sandy brown on sides,
belly and rear; adult females and juveniles uniformly tan; pups born with a thick brownish-black
coat; all ages have contrasting black flippers, naked except for short dark stubble on top.
ADW: wet bulls look black; mature bulls' backs can turn light grey; muzzle and area round the eye
lighter than the rest in both sexes.

| Part (photo) | Hex |
|---|---|
| Dry female head/neck (refs/sealion_mother_pup_dry.jpg) | #9a7c58 tan |
| Dry female shoulders, going wet | #6a4b46 |
| Wet female flank and back | #40362c to #3f3734 dark brown |
| Pup (dry, dark natal coat) | #2a282d |
| Juvenile, dry, tan-brown | #704f3c |
| Underwater, female chest in sun (refs/sealion_delso_dd27.jpg) | #c79e80 |
| Underwater, flank / flippers | #514132 / #504b48, fore-flipper #383431 |
| Wet male lying (refs/sealion_male_sleeping.jpg) | back sheen #7d868f grey, rump #725f59 brown, neck #71736e |

Model palette: wet female #463a30 back shading to #8a6e52 throat and belly; dry female #a2845e;
flippers #2e2a27; wet male #2f2b29 with grey sheen; pup #2b2826; whiskers #f0ece0.

#### 2.4 Swimming and diving

| What | Value | Source |
|---|---|---|
| Mode | fore-flipper propulsion: lift on the downstroke, then a paddling "power" phase pressing the flippers back against the body; thrust continuous through the stroke, peak at the end of the stroke | Feldkamp 1987, J. Zool. ("Foreflipper propulsion in the California sea lion"), abstract via search |
| Stroke cycle | about 1 s (≈1 Hz); power + paddle about 60 %, recovery about 40 % | Feldkamp 1987 and English 1976, as cited in Biomimetics 2025 |
| Speed control | stroke amplitude rises with speed while stroke duration stays about constant; sea lions glide between strokes to set speed | Feldkamp 1987 J. Zool.; Feldkamp 1987 JEB |
| Speeds | flume up to 1.3 m/s; effective up to 2.7 m/s | Feldkamp 1987 JEB |
| Galápagos females, vertical speeds | descent 1.1 to 1.5 m/s, ascent 1.1 to 1.5 m/s (bottom divers fastest, 1.4 to 1.5) | Villegas-Amtmann 2008, Table 3 |
| Hind flippers | trail behind, used for steering, not for thrust (otariid pattern) | Feldkamp 1987 (fore-flipper is the propulsor) |
| Dive depth | means 21 to 164 m by animal; max 568.5 m; most dives 0 to 40 m at night | Blakeway 2021; Villegas-Amtmann 2013 (search) |
| Dive duration | means 1.5 to 5.8 min, max 9.8 min | Blakeway 2021; Villegas-Amtmann 2008 |
| Older data, Fernandina | mean dive < 2 min, max 5 to 6 min, mean depth 37 to 38 m, max 115 to 186 m | Kooyman & Trillmich 1986, compared in Villegas-Amtmann 2008, Table 4 |
| Surface habits | rafting with flippers raised, porpoising when travelling fast, surfing breakers, acrobatic leaps (juveniles) | FAO 1993 (Zalophus account) |

Animation notes: about 1 Hz clap-and-press strokes of the fore-flippers when accelerating,
2 to 4 s glides with flippers pressed to the flanks while cruising, hind flippers together
trailing and bending for turns; whole body flexes laterally and dorsoventrally in tight turns
(0.16 BL radius).

#### 2.5 Near snorkellers

Juveniles and females approach snorkellers closely and play (spirals, blowing bubbles, mouthing
at fins: refs/sealion_approach_snorkeller.jpg shows one heading for a snorkeller's fins; no measured distance published). Bulls
patrol aquatic territories off their beach and can charge if a swimmer comes close to the harem
(travel-safety sources only, weak). Galápagos sea lions are "generally believed to be less
reactive to humans than other sea lion species", and on busy beaches respond less aggressively
(Walsh et al. 2020, Wildlife Biology wlb.00778). Same 2 m park rule as above; the animal
closing the distance is allowed, the person is not.

---

### 3. Galápagos penguin (Spheniscus mendiculus)

The smallest *Spheniscus* penguin (Boersma et al. 2013, ch. 16 in *Penguins: Natural History
and Conservation*, Univ. Washington Press; Table 16.1 is the main morphometric source below).

#### 3.1 Size (mean ± SD)

| What | Males | Females | Source |
|---|---|---|---|
| Body length, bill tip to tail tip, held outstretched | 526.7 ± 23.6 mm (n = 107) | 489.4 ± 28.4 mm (n = 66) | Boersma 2013 Table 16.1 (Boersma unpubl.) |
| Standing height (feet to top of the flat head) | 360 ± 11.4 mm (unsexed, n = 5) | | same |
| Body mass | 2.2 ± 0.2 kg (n = 61); 2.3 ± 0.3 (n = 103); 2.1 ± 0.2 (n = 11); 2.2 ± 0.3 (n = 141) | 1.9 ± 0.2 (n = 50); 1.9 ± 0.3 (n = 62); 1.8 ± 0.3 (n = 12); 1.7 ± 0.3 (n = 90) | Boersma 1977; Travis et al. 2006; Steinfurth et al. 2008; Boersma unpubl., all in Table 16.1 |
| Body mass (2nd source) | 2118.8 ± 37.9 g (n = 33) | 1877.9 ± 29.8 g (n = 34) | Birds of the World account (Boersma 1976 data), via search snippet |
| Body girth under the flippers | 352.4 ± 17.2 mm | 335.1 ± 12.7 mm | Table 16.1 |
| Head length, bill tip to back of skull | 122.8 ± 3.1 mm; 123.4 ± 3.1 (n = 36) | 114.8 ± 3.3; 115.8 ± 3.5 (n = 25) | Table 16.1; Cappello & Boersma 2018, ESR 35:169, Table 1 |
| Bill length (exposed culmen) | 58.2 ± 2.9; 58.8 ± 2.4; 58.9 ± 2.3 mm | 53.9 ± 1.8; 54.7 ± 2.0; 54.3 ± 1.6 mm | Table 16.1 (two data sets); Cappello & Boersma 2018 |
| Bill depth at the nares | 18.7 to 19.8 mm | 16.0 to 16.7 mm | both |
| Gape | 23.1 to 23.9 mm | 20.1 to 20.4 mm | both |
| Flipper, elbow joint to tip | 118.7 ± 6.2 (Boersma 1977); 128.5 ± 4.6 (unpubl.); 129.0 ± 3.9 mm (2018) | 113.3 ± 6.3; 121.0 ± 4.8; 120.3 ± 4.6 mm | both |
| Foot, back of heel to tip of middle toe | 97.0 ± 3.1 mm | 89.6 ± 4.3 mm | Cappello & Boersma 2018 |
| Middle toenail | 16.4 to 17.1 mm | 15.1 to 15.6 mm | Table 16.1 |

**DISAGREE:** popular sources give "2 to 4 kg" (Wikipedia); every measured sample says 1.7 to
2.3 kg. Flipper length differs by 10 mm between Boersma's 1970s and later data sets for the same
measurement definition (observer/technique drift); use the later 128 / 121 mm.

#### 3.2 Proportions (fractions of body length BL, male 527 mm) [calc from the table]

| Part | Fraction |
|---|---|
| Bill (exposed culmen) | 0.11 |
| Head, bill tip to back of skull | 0.23 |
| Bill depth / bill length | 0.32 (male), 0.29 (female) |
| Max body diameter from girth (round section) | 352 / π = 112 mm = 0.21 BL, fineness about 4.7 |
| Flipper, elbow to tip | 0.24 |
| Flipper, from the body outline to tip (underwater side view) | 0.30 [est, refs/penguin_swimming_skujins.jpg] |
| Max flipper chord | about 0.27 of the flipper's exposed length [est, same photo and refs/penguin_weston_side_back.jpg] |
| Foot | 0.18 |
| Body depth in the underwater side view | 0.26 BL at 40 % of BL from the tail [est, Skujins photo] |

Underwater the feet trail straight back beside the short stiff tail (refs/penguin_swimming_skujins.jpg
and the Humboldt proxy refs/penguin_PROXY_humboldt_underwater.jpg), the neck is pulled in, the
body is a smooth spindle with the deepest point just behind the flipper root.

#### 3.3 Colour

Boersma 2013 (verbatim facts): back dark blackish to brown; white breast flecked with
individually distinct dark spots; a **narrow white line** runs from behind the eye, round the
ear coverts, and down to join at the throat; a **dark throat band** and a **second dark band on
the breast** that runs down both sides of the white breast and along the flanks to the legs;
white chin patch under the bill (more marked in males; absent in other *Spheniscus*); flippers
dark with a pale central pattern underneath; maxilla black, hooked; distal third of the mandible
black, shading to white, yellowish white and pink at the base; adult feet black with light
shading on the web; in breeding condition they shed feathers round the bill and eye, exposing
skin that is black (individually patterned) or pink to red where unpigmented. Juveniles lack
the white head line and the breast band: grey head and back, white breast.

| Part | Hex | Photo |
|---|---|---|
| Wet back at the surface | #0a0b0d | refs/penguin_sharp_male.jpg |
| Dry back (faded, brownish grey before moult) | #9e8f88 lit, #6d675b shade | refs/penguin_weston_side_back.jpg |
| Fresh back, dry, Fernandina | #423839 | refs/penguin_gallagher_front.jpg |
| Breast, dry (overcast) | #b4a389 (cream-white with soiling) | Gallagher |
| Head/throat band | #5b4e55 | Gallagher |
| Bare skin bill base to eye | #eeb7bc pink | Sharp |
| Iris | #602a28 red-brown | Sharp |
| Lower mandible base | #eddecb cream to pink | Sharp |
| Underwater (side view, 2 to 3 m) | back #0c4a61, belly #03a7b0 (water colour dominates) | refs/penguin_swimming_skujins.jpg |

Model palette (neutral light): back #1c1a1c, fresh; faded back #4a4240; belly #f2efe8;
breast spots and bands #1e1b1d; white face line #f4f2ec, 3 to 4 mm wide; pink skin #e8a6ad;
bill #151416 with mandible base #e9d6c6; feet #1d1c1e; iris #6a2a26.

#### 3.4 Swimming

| What | Value | Source |
|---|---|---|
| Mode | wing-propelled "underwater flight", both flippers in phase, lift on downstroke and upstroke; feet and tail steer | general for penguins; Spheniscus kinematics below |
| Stroke frequency, *Spheniscus magellanicus* (accelerometers) | about 2 Hz near the surface, falling to about 1 Hz at the start of the bottom phase; ascent strokes fall from about 0.9 Hz to 0 (passive, buoyant ascent) | J. Zool. 2013, doi 10.1111/jzo.12026 (via search snippet, could not open: 403) |
| Stroke frequency, older Magellanic study | changes little through the descent, about 0.8 Hz in some dives | "Up-beat motion in swinging limbs", via search snippet |
| Max wing-beat, *S. demersus* | 3.24 beats/s (before leaping from the water) | 1979 study cited in San Diego Zoo African penguin fact sheet |
| Speed, *S. humboldti*, free-living (loggers) | travelling 1.7 m/s; overall foraging dives 1.9 m/s; dives 18.4 s travelling, 47.9 s foraging | Luna-Jorquera & Culik 1999, Marine Ornithology 27:67 |
| Speed, *S. humboldti*, telemetry | mean travelling 0.92 m/s, peaks at 1.6 and 3 m/s (the 3 m/s presumed porpoising) | Culik et al. 1998, MEPS 162:279 |
| Cheapest transport speed (channel) | about 1.4 m/s | Luna-Jorquera & Culik 2000, MEPS 203:301 |
| Turn rate | max about 10 rad/s (captive Humboldt) | Hui 1985 (search snippet) |
| Galápagos dives | 90 % of underwater time shallower than 6 m; mean dive depth 3.0 ± 2.2 m; deepest 52.1 m; 90 % of time above 8.5 m (males) and 4 m (females) | Steinfurth et al. 2008, ESR 4:105; Steinfurth PhD thesis (Univ. Kiel) ch. 4 |
| Dive duration | generally under 1 min, can exceed 3 min | Boersma 2013 (citing Boersma 1977; Steinfurth 2008) |
| Foraging trips | 8.4 ± 2.0 h, leave 05:11 to 05:48, back 11:04 to 17:00; within 1 km of shore | Steinfurth 2008 |
| Hunting | alone or in small groups close to shore; schooling fish 10 to 150 mm; swallow prey underwater "catching it as they travel upward"; join multispecies flocks with pelicans, noddies, boobies, tuna when food is plentiful | Boersma 2013 |

Speed for the model: 1.5 to 2 m/s = 3 to 4 BL/s cruising [calc], bursts 3 m/s with
porpoising leaps at the surface; stroke 2 to 2.5 Hz in shallow water (the Galápagos penguin
rarely goes deeper than a few metres, so use the near-surface rate), flapping arc about ±40 to
±50° at the shoulder [est from refs/penguin_PROXY_humboldt_underwater.jpg flipper position at
mid-downstroke; no Spheniscus angle found]. At the surface they sit low, back awash, head up
(refs/penguin_sharp_male.jpg).

**DISAGREE:** the Magellanic stroke rates (0.8 vs 2 Hz) depend on dive phase and analysis method;
no Galápagos-penguin accelerometer data were found.

#### 3.5 Near snorkellers

Snorkellers meet them at Bartolomé (Pinnacle Rock), Isabela (Tagus Cove, Elizabeth Bay) and
Fernandina. Boersma 2013: penguins at Bartolomé and Floreana "can be viewed from passing Zodiacs
or by snorkeling"; no tourism-induced harm documented, but penguins on shore enter the water when
approached too closely. Same 2 m park rule. (No measured in-water approach distance found.)

---

### 4. Marine iguana (Amblyrhynchus cristatus)

#### 4.1 Size by island

Mean snout-vent length (SVL, mm) of the **10 largest** adults per site, 1993 (Wikelski & Trillmich
1997, Evolution 51:922, Table 1; male : female ratio = SSD):

| Island / site | Male | Female | SSD |
|---|---|---|---|
| Isabela, Caleta Webb | 540 | 380 | 1.42 |
| San Cristóbal, Lobería | 560 | 421 | 1.33 |
| Floreana | 548 | 375 | 1.46 |
| Fernandina, Cabo Hammond (1991) | 478 | 365 | 1.31 |
| Fernandina, Punta Espinoza | 471 | 360 | 1.31 |
| Fernandina, Punta Mangle | 386 | 310 | 1.25 |
| Santa Cruz, Punta Estrada | 479 | 368 | 1.30 |
| Española, Punta Cevallos | 382 | 304 | 1.26 |
| Santa Fe, south side | 390 to 406 | 310 to 319 | 1.26 |
| Genovesa (1991) | 273 | 219 | 1.25 |

| Other size facts | Value | Source |
|---|---|---|
| Max island body mass | 900 g (Genovesa) to more than 12 kg (SW Isabela) | Wikelski 2005, Proc. R. Soc. B 272:1985; Wikelski & Trillmich 1997 (citing Laurie) |
| Male vs female mass | males about twice as heavy | Wikelski & Trillmich 1997 abstract; also Wikelski, Carrillo & Trillmich 1997, Ecology |
| Subspecies means (Miralles et al. 2017, ZJLS 181:678) | *A. c. cristatus* (Fernandina + Isabela) mean SVL 342, max 480 mm; *A. c. nanus* (Genovesa) mean 205, max 247 mm; *A. c. mertensi* mean 301, max 490; *A. c. hayampi* mean 299, max 379; *A. c. hassi* (Santa Cruz) the largest | Plazi treatments of Miralles 2017 |
| Santa Cruz (Academy Bay) adult swimmers | mean 2903 g, total length 97.0 ± 4.6 cm (n = 5); large adult males SVL 35 to 51 cm | Bartholomew, Bennett & Dawson 1976, Copeia 1976:709, Table 1 and text |
| Popular summary | average 0.7 m total, max 1.5 m, average 1.5 kg | Galápagos Conservation Trust species page |

**For the model:** Fernandina/Isabela adult male SVL 0.48 to 0.54 m, total length about 1.2 to
1.3 m, 5 to 12 kg; female SVL 0.36 to 0.38 m; Genovesa male SVL 0.27 m (total about 0.65 m,
under 1 kg). Snorkellers at Punta Espinoza (Fernandina) and Punta Vicente Roca / Elizabeth
Bay (Isabela) meet the big ones.

#### 4.2 Proportions (fractions of SVL)

| Part | Value | Source |
|---|---|---|
| Tail / SVL | regressions on body mass W (g): log SVL = 0.427 + 0.341 log W, log tail = 0.595 + 0.329 log W (cm) → tail = **1.34 × SVL** at 2.9 kg [calc]; tail grows slightly faster than SVL (slope 1.21) | Bartholomew et al. 1976 Fig. 1 |
| Tail / SVL, specimens | 483/345 = 1.40 (cristatus holotype); 415/285 = 1.46 (*sielmanni*); 369/295 = 1.25 (*hayampi*); 199/155 = 1.28 (*nanus*, subadult) [calc] | Miralles 2017 treatments |
| Tail section | "flattened" laterally, "but not conspicuously more than in other iguanids" | Bartholomew 1976 |
| Head length (HL1) / SVL | 48.1/270 = 0.18; 52.3/285 = 0.18; 48.5/295 = 0.16; 25.1/155 = 0.16 [calc] | Miralles 2017 |
| Head width / SVL | 44.1/270 = 0.16; 43.1/285 = 0.15; 42.5/295 = 0.14; 18.9/155 = 0.12 [calc] | Miralles 2017 |
| Head height / SVL | 0.13; 0.14; 0.12; 0.15 [calc] | Miralles 2017 |
| Head shape by sex | males: higher heads; females: longer heads | Chiari, Glaberman & Tarroso (Birmingham, abstract via search) |
| Head width ≈ 0.9 × head length | blunt, short snout, broad | Miralles 2017 numbers [calc]; snout "blunt, short" (popular sources) |
| Dorsal crest | nuchal crest of about 15 to 16 spines, a gap of about 10 small scales, then 82 to 85 spines along the trunk and 136 to 141 along the tail | Miralles 2017 (cristatus and nanus holotypes) |
| Crest spine height | big Fernandina males: nuchal spines about 0.3 × head length (about 25 mm on a 480 mm SVL male), trunk spines about half that, tail spines low [est, refs/iguana_male_fernandina_robertson.jpg]; "remarkably well-developed crest" in mature *cristatus* males, "moderately developed" in *nanus*, "poorly developed" in *jeffreysi* | Miralles 2017 |
| Limbs | short, stout, with long hooked claws (the claws hold the rock in surf) | Hobson 1974, Oceans (NOAA SWFSC pub. 7412) |
| Limb length [est] | fore limb (shoulder to claw tip) about 0.35 SVL, hind limb about 0.45 SVL; toes long with claws about 0.03 SVL | refs/iguana_underwater_feeding_fernandina.jpg, refs/iguana_male_genovesa_robertson.jpg |

#### 4.3 Colour

GCT species page: adults mostly black; in the mating season males colour up by subspecies:
Española and Floreana "bright green and red"; Santa Cruz red and black; Fernandina dull green
with brick-red tones; juveniles black with a paler back stripe. Salt from the diet is filtered at
the nose and sneezed out, leaving salt crystals on the snout and head (GCT). Miralles 2017
(preserved males): *cristatus* yellowish background marbled with black dots forming 5 to 10
spindle-shaped cross-bands; *nanus* almost uniformly dark brown/black with small ochre dots
in 5 to 10 cross-stripes, belly light cream, palms and soles dark.

| Part (photo) | Hex |
|---|---|
| Fernandina male, flank green-yellow (refs/iguana_male_fernandina_robertson.jpg) | #a09673 to #c3b26c |
| same, salt-crusted head | #c4bb9e |
| same, grey fore limb | #646361 |
| Española breeding male, red flank (refs/iguana_male_espanola_robertson.jpg) | #a04226 |
| same, teal-green limb | #708066 |
| same, black blotch | #372a22 |
| same, dark grey-olive head | #5e5c45 |
| Genovesa male, black body (refs/iguana_male_genovesa_robertson.jpg) | #3e3d3b, head #332e34 |
| Pale crest spines | #988773 |
| Underwater, Fernandina, body at 3 to 5 m (refs/iguana_underwater_feeding_fernandina.jpg) | #1c3633; salt-white head scales #789380 under water |

Model palette: base black-grey #2f2d2b; Fernandina breeding overlay olive-yellow #a89a62 in
cross-bands; Española overlay brick red #a3432a with teal limbs #6d7f66; salt crust on the
head scales #d8d2c0; claws #1c1a18; crest spine tips paler #9a8a74.

#### 4.4 Swimming and feeding

| What | Value | Source |
|---|---|---|
| Mode | "anguilliform: the legs are held back against" the body; lateral undulations of the entire body and tail; limbs give no thrust at low and moderate speed, front legs sometimes for balance | Bartholomew et al. 1976 |
| Burst, adults (2.9 kg, TL 97 cm) | 74.3 cm/s; 1.8 undulations/s; 42.3 cm per undulation; 0.77 TL/s; 0.44 TL per undulation | Bartholomew 1976 Table 1 |
| Cruise, adults | 45.3 cm/s; 0.9 undulations/s; 50.4 cm per undulation; 0.47 TL/s; 0.52 TL per undulation | same |
| Voluntary swimming, 6 adult males, Academy Bay | 25.4 m/min = 0.42 m/s; 58 undulations/min = 0.97 Hz | same (2nd independent set of animals, agrees with cruise) |
| Juveniles (540 g, TL 55 cm) | burst 46.3 cm/s at 2.2 Hz; cruise 21.3 cm/s at 0.8 Hz | same |
| Stamina | burst rarely held more than a minute; velocity falls to cruise within 3 to 4 min | same |
| Diving | dive at about 30° with lungs full; at top speed along the bottom they extend the front legs and push forward; at the surface they float with head and back above water | same |
| Buoyancy | buoyant in shallow water, must swim to stay down; neutral at about 6 to 7.5 m (20 to 25 ft); heavier than water below that | Hobson 1974 |
| Dive time | in water under 3 m: usually less than 5 min; deeper: often 15 min and longer; grazing seen at 10.7 m (35 ft), one chased to 18 m (60 ft) | Hobson 1974 |
| Dive time, 2nd source | feeding dives usually 5 to 10 min, can stay down up to an hour | WHOI Ocean Learning Hub page (popular) |
| Who dives | only the largest, mostly males, about 5 % of animals; ~95 % feed in the intertidal at low tide every second day; minimum diving body mass 400 to 5000 g by island | Wikelski 2005 |
| Grazing | hook-like claws "cling securely to rocks" while waves break over them | Hobson 1974 |
| Bite | the head is turned sideways to crop algae off the rock with a short blunt snout | popular sources only (search), weak, but matches video |

**DISAGREE:** dive duration: Hobson (shallow under 5 min, deep 15+ min) vs WHOI (5 to 10 min
typical) vs popular "30 to 60 min" maxima. Use 3 to 10 min for an animation loop.

Animation: tail-beat 0.9 to 1.0 Hz cruising (about 0.5 TL per beat), 1.8 Hz burst; the wave runs
from the shoulders back, amplitude growing toward the tail tip (anguilliform); legs folded back
along the flanks, digits closed; head held up out of the water at the surface. On the bottom:
walk-crawl with the claws hooked into the rock, body pressed down against surge, head twisted
to bite.

#### 4.5 Near snorkellers

Same 2 m park rule. Feeding iguanas underwater tolerate a close, quiet swimmer: Hobson (1974),
moving slowly near the bottom, repeatedly got within about 0.3 m (one foot) of submerged
iguanas, which seemed unaware of him; they surface to breathe
every few minutes and swim back to shore to bask (95 % never dive).


## Part E. Reef fish rebuilt as ruled bodies, and two new species: Mexican hogfish, Panamic green moray

All in `reef.py` (geometry) and `apps/gal/src/reef.js` (skin). Each body is closed rings along the length with a
superellipse section, each fin a single double-sided sheet (fin materials draw both faces), the eyes a lens of their
own (part 7) on the near species and painted on the schooled ones. Numbers are fractions of total length (TL) from the
snout. Outlines were measured by extracting the silhouette of a side drawing or photo every 0.05 TL and overlaying the
model on it (scratch tools `envelope.py`, `overlay.py`). Colours are true pigment sampled from flash or aquarium photos;
the scene's water then takes the reds away at depth, as it does in natural-light photos.

Triangles per species after this pass (before in brackets): barberfish 1416 (900), king angelfish 1220 (1000),
Panamic sergeant major 1088 (600), Pacific creolefish 322 (350), bigeye trevally 536 (700), hogfish 1128 (new),
moray 1504 (new). Seahorse 1500, sea lion 7779 and penguin 2000 keep their counts; the penguin got a round head on a thick neck (beak to 0.075 TL, head 0.09 deep at the eye; Skujins and Sharp photos) and its face stripe now runs from over the beak, above the eye, down to the throat; the seahorse's specks are 3D (they drew out into white dashes on the flanks).

Shading budget: the Quest is fragment-bound at Darwin, so every pattern is a handful of analytic shapes (no loops,
at most one noise call, no trig chains), and every mark fades to its average once it nears a pixel (`fadeAt`), so a
single far evaluation without the 4-tap filter reads the same.

### E.1 Barberfish (Johnrandallia nigrirostris), 0.16 m TL

Outline measured on the Gilbert & Starks 1904 plate (public domain), checked on Ilyes and Panama Bay photos: body depth
0.63 TL with fins, spine tips 0.46 at s 0.30, 0.51 at 0.35, 0.53 at 0.45; soft dorsal 0.43 at 0.6, 0.39 at 0.7, 0.33 at
0.8; anal -0.27 to -0.28 at 0.60 to 0.725; pelvic tip at s 0.45, y -0.376; caudal truncate, 0.25 high; eye at s 0.127,
y 0.063, radius 0.03. Marks as in C.2: white face ahead of the gill cover, black nose, brown-black nape band bordered
white, black band along the soft dorsal's base. Pectorals row (labriform).

### E.2 King angelfish (Holacanthus passer), adult male, 0.25 m TL

Outline on the FAO 1995 figure (top 0.075 at 0.05, 0.21 at 0.15, 0.28 at 0.30, 0.315 at 0.50; bottom -0.165 at 0.15,
-0.21 to -0.23 from 0.35 to 0.90) and Keats' Galápagos photos for the drawn-out soft dorsal and anal points (to 0.97
TL). Blue-grey body dotted darker, one narrow white bar behind the pectoral widening upward, orange lines and a blue edge
on the dorsal and anal, yellow tail and pectorals, white pelvics (the male's), a preopercle spine, a yellow lip spot.

### E.3 Panamic sergeant major (Abudefduf troschelii), 0.16 m TL

Outline on the FAO drawing (top 0.23 at 0.20, 0.33 at 0.40 to 0.45 with the fin, peduncle 0.10 at 0.80, lobes 0.18 and
-0.15) and FishBase (depth about 0.46 TL). Bars measured on a true-colour side photo (Wikimedia Commons, Hectonichus)
and checked on Galápagos photos (iNat 108058895, 10338919): five bars centred at 0.24, 0.41, 0.575, 0.69 and 0.78 TL
(the last on the tail's root), each slanting back about 0.19 TL per TL of height; yellow above between the bars to
0.62 TL; silvery white below; a black spot at the pectoral's base; tail and pectorals pale grey. It rows with long
pectorals; the body wave is small.

### E.4 Pacific creolefish (Paranthias colonus), 0.30 m TL

FishBase (depth 0.28, head 0.22, SL 0.75, FL 0.84) and Heemstra 1991; photos iNat 428457513 (flash, true colour) and
12425620 (natural light). Fusiform, the dorsal half folded when cruising (0.03 to 0.04 TL over the back), a deeply
forked tail with an orange-red margin, three small white spots along the back and two on the tail's root, a red-blue
spot at the pectoral's base, the eye painted at s 0.072. 322 triangles: 10 sides, 13 rings resampled closer at the
ends, single-sheet fins with two points a row.

### E.5 Bigeye trevally (Caranx sexfasciatus), 0.65 m TL

Outline from the FAO WCP drawing (B.3): top 0.141 at 0.20, second dorsal lobe 0.261 at 0.5, peduncle 0.037 at 0.8;
bottom -0.087 at 0.20, anal lobe -0.174 at 0.55; tail lobes 0.113. Scutes from 0.55 TL as a soft darker keel, a small
black spot on the gill cover's upper corner, the second dorsal's lobe tipped white, the big eye painted (radius 0.027).
536 triangles.

### E.6 Mexican hogfish (Bodianus diplotaenia), terminal male, 0.55 m TL

FishBase: max 76 cm, common 45 cm; D XII; posterior dorsal and anal rays forming filamentous lobes; very large
individuals with a narrow yellow vertical bar right behind the pectoral; juveniles red, females with two black stripes;
5 to 76 m. Built as the terminal male, the commonest large adult in Darwin and Wolf photos (iNat 203391647 at Darwin,
411289378 by Itai Grisaru, 343374592 at Wolf), with the forehead hump: the profile rises steeply to 0.12 TL at 0.09 and
rounds over (0.14 at 0.13). Overlay on 411289378: eye at s 0.13, y 0.04; pectoral low, base 0.03 to 0.10 under the
snout's level, tip at 0.35 TL; depth 0.28 TL; tail lunate, the upper lobe to 1.1 TL. Colour: salmon body, the head
redder, a white chin and throat below a line from the mouth's corner back under the pectoral, the yellow bar at 0.40
TL slanting back toward the belly, dark-red pectorals, fin points dusky with pale blue edges. Females (red with two
black stripes) are not built.

### E.7 Panamic green moray (Gymnothorax castaneus), 1.0 m TL

FishBase: to 150 cm TL, 3 to 36 m, hides in crevices by day and "constantly opens and closes its mouth" to breathe;
Zenodo treatment to 155 cm; San Diego NHM Ocean Oasis: compressed, very elongate and muscular, sharply pointed snout,
fang-like teeth, green, greenish brown or brown, occasionally small white spots. Photos (iNat 148405869, 197090695,
228806323, 60109305): nearly uniform olive to brown-green, a pale blue-white iris, a pale mouth lining. Head 0.13 TL,
jaws to 0.065, the head deep and blunt (0.05 TL at 0.055), body depth 0.09; the dorsal skin fold from over the gill
opening to the tail tip, the anal from the vent at 0.47. The lower jaw is its own part (8), hinged at the corner of
the mouth; motion mode `lurk` opens it on the breath (about 0.4 Hz) and sways the front third slowly. Placement in a
crevice is the scene's job.

### Sea lion and penguin close-ups

`divers.py` now builds the sea lion (11,436 triangles) and penguin (5,048 triangles).
See the measurements in D.2 and D.3. The [sea lion face](https://i.natgeofe.com/n/48eb2673-f4c5-43e1-8c87-33705369d676/07GalapagosGallery.jpg)
and [swimming penguin](https://www.robertharding.com/preview/979-3558/adult-galapagos-penguin-spheniscus-mendiculus-foraging-underwater-small/)
were visual references. Both models have separate eyes, jaws and paired limbs.
`src/divers.js` shapes the stroke and glide, bends the sea lion through turns
and filters the fine fur and feather detail according to the pixel footprint.

### Close views of the reef

The Pacific seahorse in `reef.py` follows the measurements in C.1. Its
11 trunk rings and 39 tail rings follow a curved spine. The tip grips
a slender offshoot on the prop root. Only the fins flutter at the
stroke frequency. The trunk sways slowly about the grip.

The moray in E.7 has separate upper and lower teeth, nostrils and a
hinged jaw. Parts 9 and 11 are the upper and lower teeth and part 10
is the pair of nostrils. The reef fish have curved fin margins and
the shader filters the scales, gill covers and fin rays by pixel size.

The hammerhead has a raised orbit at each end of the cephalofoil.
The cownose has two rounded rostral lobes. The whale shark's spots
follow the curvature of the back and switch to a frontal projection
across the nose. Each spot uses one offset and radius across its diameter.

### Surface detail at swimming distance

The turtle in `swimmers.py` has 14,720 triangles. Parts 6 through 8
form the neck and skull, eyes and chin. They rotate together with a
gradual bend at the base of the neck.

Run `uv run --no-project --with numpy --with scipy --with pillow python integument.py`
from this directory to regenerate the shared 512 × 512 texture.
Its four channels store feather pigment, feather height, directional
fur and scale height. The alpha channel carries data, so preserve it
when encoding the PNG. The shaders use the surface gradient in world
space and fade fine relief as the pixel footprint grows.

Visual references for this pass included the
[green turtle](https://www.divephotoguide.com/underwater-photography-travel/article/filming-galapagos-adventure-master-liveaboards/),
[scalloped hammerhead](https://pulitzercenter.org/stories/galapagos-wildlife-haven-enough-protect-rare-scalloped-hammerhead-shark)
and [blue-footed booby](https://www.roughguides.com/ecuador/best-time-to-visit-galapagos-islands/).
The runtime assets use generated geometry and texture data.

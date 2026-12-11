# Tesla Roadster (second generation), as revealed on 15 October 2026

The production-intent car Tesla showed in Waco on 15 October 2026, in its **Performance** form (the road car: two
seats, no thrusters, active wing stowed), Ano White paint, Gold Glazed glass, the six-double-spoke wheels on
Pirelli P Zero Trofeo RS "Elect" tyres. Frame and units: millimetres, front facing +z, up +y, +x the car's left,
origin on the ground midway between the axles.

A test of the building-3d-replicas skill on an object that had **no published dimensions** at first (three have since
been stated: "Round 8"). If it becomes a vrtor
subject, the GLB is our own geometry and colours only: nothing from refs/ is shipped, and the T badge on the
wheel caps, the ROADSTER wordmarks and the plate's lettering are left out. Published as vrtor.io/rds (apps/rds) on 16 October 2026; refs/ stays in the repo only.

## Scale: the licence plate

Tesla has published no length, width, height, wheelbase or tyre size (Tesla North, Engadget, Basenor, the
reservation page on tesla.cn, and tesla.com/roadster itself: none). The tyre sidewalls carry the model
(P Zero Trofeo RS, Elect, "T0", treadwear 180, traction AA) but the size moulding is too small in every photo.

The only object of known size in the photos is the rear licence plate: a US plate, 12 x 6 in (304.8 x 152.4 mm),
with the standard embossed blank's rounded corners and lettering height (the "RDSTR" letters are 0.43 of the
plate's height, as on a standard plate). Its aspect in the photos is 2.07 to 2.11 (tilted back a little). The
plate is a landmark in two photos (q34, rear_high); every other size is a ratio to it, through the fit.

First read, before fitting (side view in px, scaled to the plate through the top view's width-to-length ratio):

| What | First read | Source |
|---|---|---|
| Length | 4,600 | side view 1,955 px; top view 1,310 px; scaled by the width |
| Width (rear hips) | 2,000 | top view 569 px; rear view: tyre outer faces 1,917 mm apart at the plate's depth (further, so more) |
| Width (front fenders) | 1,958 | top view 557 px |
| Width (doors) | 1,906 | top view 542 px (narrowest, between the arches) |
| Height | 1,230 | side view, roof peak 25% of the wheelbase behind the middle |
| Wheelbase | 2,960 | side view, hub to hub 1,256 px |
| Front overhang / rear overhang | 890 / 740 | side view |
| Tyres | ~760 front, ~790 rear across | side view (rear reads larger: staggered sizes, or perspective; fitted) |
| Rear tread | ~335 wide | rear view, 360 px at the plate's 0.917 mm/px, the tyres a little further away |
| Track | ~1,700 | rear view, tyre centres 1,732 px apart at the plate's depth |

These are the inputs; the fitted values (length 4,580, width 1,984, height 1,186 +-20, wheelbase 2,965) and how
well the photos measure them are in REPORT.md.

## Sections

The body is a loft through cross-sections (cad.py STATIONS), read from the views: half-widths from the top-down
drone shot (Roadster_92, from 30+ m up, near orthographic; the car cut out by GrabCut, its width measured every
50 px), heights from the side view (ek-roadster-02, the top edge traced by brightness every 50 px; the white
body's lower edge by its strongest bright-to-dark step), feature heights from the front (ek-roadster-03), rear
(Roadster_91, 77) and the open-door shots. Each section names: underside (tucked 80 mm in), widest point,
shoulder crease, crest (fender top in front, beltline under the side glass, buttress top at the back), roof or
hood edge, top centre. Resampled every 120 mm (ruled lofts between far-apart sections twist and tessellate
differently for the body and the glass on it).

## Structure

Round 6 (16 October): the features the outline can't see are measured (measure/README.md, cad.py MEAS), from the press
photos and frames of the reveal stream (refs/video/).

- **Front** (cad.py front_section): the hood is one flat panel between two straight side seams, each from the light
  bar's end (the nose corner, 606 out, 481 up, 2,281 ahead of the axles' midpoint) to the windshield's base corner
  (472, 754, 1,582); the windshield's base runs straight across between those corners. Outboard of each seam a flat
  facet up to the fender ridge, which runs from the nose corner to the windshield's wrap corner (827, 797, 1,342): the
  facet is the plane through the three (front photo, front three-quarter and top views each see it as a triangle). Its
  lower point, below a line 0.41 of the way up, is the headlight, with a chrome lip along its top and outer edges (round 7:
  the design film's lens edges on the facet's plane through three frames' cameras, 0.40 to 0.42; round 6 read 0.47 from
  the front photo's lit glow). The frunk lid's rear seam runs straight across the hood 1,765 ahead (round 7). Outboard
  of the ridge the fender rolls over to its widest point. The light bar is level and curves back in plan from the body's front
  at the centre to its ends; nothing stands ahead of the nose (side photo). Below the bar, between the white legs, the
  face is flat, carbon and black back to the end of the intake; the splitter is a thin carbon blade under the face's
  lower edge, 18 mm thick, its top 221 up (round 7: the design film at 7.5 s; round 6's lip 160 to 230 up was the face
  and the blade together in the side photo's dark band), its front edge under the bar's curve.
- **Rear deck** (cad.py rear_section): the rear glass is a shield between two narrow fins (crest 424 out, 30 over the
  glass edge): straight sides 372 out, tapering to its lower corners (259, 947, -1,920) at the stowed wing's seam.
  The side window's tail runs back between each fin and the haunch, to its point (545, 1,073, -1,137). Outboard the
  haunch is one plane from the fin down to the widest point (rear_high: evenly lit); the model's first build had a
  high deck out to 714 there, 130 mm too high.
- **Tail**: the gloss black light housing from the tail's top edge (the corner 848 out, 873 up) down to 770, the red
  bar 829 up to 834 out, a white trim line under it; the pale rear face below, inside 780, down to 670, the plate on
  its lower edge; black below that, and carbon on the corners behind the rear wheels, up to a line rising from the arch
  (560) to the housing, with a red reflector along it. The diffuser: a shelf, the nozzle panel (four, bronze rings),
  four open bays with a fan each, split by three strakes between end plates.
- **Doors**: scissor doors (the reveal, 18:55 to 19:10: the rear edge rises first about a pivot near the door's
  front, ending nearly vertical, leaning out a little), carrying the side panel, the side glass and their half of the
  roof glass. Open 80 degrees about cad.py hinge()'s axis; the hinge itself is not seen. The photo's front shut line
  leans forward from 846 at the sill to 947 at the shoulder crease (round 6, side photo); the model's runs straight up
  from the A-pillar's foot, 55 to 150 mm behind it, because with any hinge that stands the door as in the reveal the
  door's front below the crease lifts into the fender over it (tried in round 6: 160 hinges near the A-pillar's foot
  swing clear only with the door floating above the roof when open). The real hinge must swing the door's front out
  first; a video of the door from the front would show how.
- **Side trim**: a black strip under the shoulder crease from the front arch to the door, the amber marker a wedge
  in its front half (side photo, measured through its camera).
- **Active wing**: the deck panel from the seam to the tail's top edge is the wing (top view: one seam straight across;
  rear_high: it runs out to the body's edges). Raised (round 7, measured in Roadster_91 through its solved camera, 6.7 px
  rms, and seen in the design film at 7.5 and 73 s): a flat wing standing over the tail, its top 1,060 to 1,075 up, its
  tips 886 out, the trailing edge about 7 degrees higher than the leading edge (its underside shows 90 mm deep at the
  tips from hub height); two thin black struts from the fins' crests (405 out, 870 up) to the underside (440 out,
  1,019 up); an end plate at each tip hanging 257 mm at the trailing edge (foot 802 up), splayed 68 mm outward, tapering
  to nothing at the leading edge. Round 6's 30-degree tilt stood the trailing edge 300 mm too high. One turn (cad.py
  wing_hinge(): 19.9 degrees about a cross axis computed from the stowed and raised edges) carries the panel there; the
  end plates fold flat under it when stowed and unfold once it is up (a guess: how they stow is not seen).
- **Wheels**: six spokes, each an open frame of two satin gunmetal arms widening from the hub to the rim with a bronze
  blade inside, light satin grey aero discs between, a six-lobed hub under a round cap (Roadster_70; the T badge left
  out). Pirelli P Zero Trofeo RS "Elect"; no size is legible or published.
- **Cabin** (cad.py interior, tub): a black lining up to the beltline, two one-piece light grey buckets with
  integrated headrests on dark shells, a long low black dash, the yoke on its column ahead of the driver (left-hand
  drive), the touchscreen on a stalk to its right, a light console between the seats (Roadster_63 to 69, reveal 19:00
  to 19:10). No interior size is published: every size there is an estimate.
- **Black**: carbon rocker under the doors, the carbon nose face and splitter, the carbon rear corners, the diffuser.
- **Lights**: front light bar along the hood's front edge; headlights in the facets; rear light housing; amber side
  markers ahead of the doors; red reflectors on the rear corners.

## Glass and doors

The windshield's base: straight across the hood at its rear corners (measured, 1,582 ahead of the axles' midpoint,
472 out), then out along the facet's top edge to the wrap corner (1,342, 827 out); round 5 had it 1,725 at the
centre and 1,615 at the corners, read from the top view alone. At the sides the windshield wraps down to the
crest ahead of the A-pillar line, (z, h) = (803, 826) to (349, 1,157), traced on the side photo; the doors' roof
glass from 560 back to -700, between the spine (half width 114) and the roof edge; the rear glass from -700 back to
the wing's seam at -1,920, ending square (round 5: a point at -1,760); a 50 mm white rail outside the roof edge,
then the side glass. Door shut lines (side photo, back-projected): front 834 at the sill, 889 at the beltline, then
up the A-pillar line to the roof; rear -192 at the sill, -340 at the beltline, -700 at the roof. Sill top: 272 at
1,031 rising to 437 at -955.

## Round 7: Tesla's design film (refs/video/design/)

A 4K studio film Tesla posted the day after the reveal. Each frame's camera is solved on the measured points it sees
(measure/film/: tools/filmjob.py writes measure.py jobs from short marks; tools/filmba.py solves several frames together,
with a radial distortion term and chosen points free). It is shot close on wide lenses and the points it sees bunch at the
nose, so it measures well only on the planes next to them (the hood, the facets, the nose face): the seams, the headlight,
the splitter. It also shows how the raised wing is built, which Roadster_91 then measured.

The front wheel disagrees: through every solved frame (and round 6's front three-quarter photo) the front rim's centre
lands 60 to 110 px behind where the model puts it, while the rear rim fits within 3 to 10 px. Freed in the joint solve,
the front axle's position does not settle (its depth along the frames' rays is unconstrained), and the long-lens side
photo puts the wheel where the model has it (landmarks within 12 mm). Kept as fitted, open (REPORT.md).

## Round 8 (10 December): rebuilt on Tesla's own sizes

**What has been published.** Top Gear's film (youtube.com/watch?v=JdkIOhFmbKI, Lars Moravy and Franz von Holzhausen) states
the wheelbase, **2,825 mm**; the tyres, **295/30 on 20 in front and 335/30 on 21 in rear**; "2 metres wide"; headlights
"less than 20 mm tall"; doors that "split the roof"; a wing that is "one wing, four bar link on either side, and two
actuators", with a low-drag long tail, a high-downforce position and an airbrake. The wheelbase replaces the plate as the
scale (rounds 5 to 7 fitted 2,917 to 2,965 from the plate: 3 to 5% long), and settles round 7's front wheel: it was the
model's wheelbase that was wrong.

**Cameras** (measure/round8/cams.json). Nine photos solved together on 2.5 px rms against points shared between them, the
wheelbase and the tyres' sizes held. Every line on the skin is traced through these (tools/ray.py back-projects a pixel onto
a plane; tools/pairs.py draws the photos' edges over the model).

**Body** (skin.py): one set of cross-sections from the nose to the tail, with the glass, the shut lines and the doors cut
out of the same surface, so panels meet flush over a real gap with black walls. Overall 4.59 x 2.00 x 1.18 m.

**The doors** (measure/round8/door.py, door.json): one hinge axis carries the shut door onto the open one in Roadster_78 and
Roadster_96 (4.3 px rms): through (623, 899, 700), direction (0.727, -0.417, 0.545) on the car's left, 64 degrees open. The
door takes its side glass, the roof rail and its half of the roof glass; the front quarter light stays on the body.

**The wing** (measure/round8/wing.py, wing.json): the deck and both side panels move as one rigid piece, the side panels
becoming the end plates. Two raised poses: long tail (Roadster_99 and 91) turned 3.8 degrees, 143 up, 287 aft; downforce
(Roadster_76) 36 degrees, 234 up, 267 aft. The links are drawn between estimated pivots.

**Everything outside the skin** (ext.py): nose, splitter, rocker, tail, nozzles, diffuser, wheels, tyres.
**The cabin** (cabin.py): from Roadster_63 to 69; layout and shapes read from the photos, sizes estimated to fit the skin.

cad.py, params.json and fit/ are rounds 5 to 7, kept for the record: the build no longer uses them.

## Unknowns (guessed, not sourced)

- The links that carry the wing, and the wing's path between its measured poses.
- The underside and the wheel wells (no photo shows them).
- Every size in the cabin.
- The paint, glass and trim colours are set against the film by eye, not calibrated.

## Budget

Under 280k triangles, textures up to 2048 px, GLB under 3 MB after build.sh.

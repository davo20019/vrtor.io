# Apollo 17 at Taurus-Littrow: sizes, sources, and what is made up

Metres, left-handed: x east, y up, z north. Each place has its own middle: `lm` (Challenger), `alsep` (the central station),
`shorty` (the Rover at Station 4) and `st6` (the Rover at Station 6). Curvature of the Moon (radius 1737.4 km) is in the heights.

## The ground
| What | From | Detail |
|---|---|---|
| Valley floor and stops | LROC NAC_DTM_APOLLO17_2M | 2 m |
| Massifs and hills near by | LROC NAC_DTM_APOLLO17 | 5 m, read at 10 m |
| Everything to 95 km | SLDEM2015 | about 59 m |
| Brightness near a stop | LROC orthophotos: the 2 m model's 60 cm mosaic; M159746082 for Shorty | 60 cm; its shading also gives slopes between 2 m and 60 cm |
| Brightness far off | LROC 5 m mosaic and the WAC Hapke 643 nm map | 5 m, 400 m |
| Places of things | Haase et al. 2019, Coordinates and Maps of the Apollo 17 Landing Site | moved 16 m east, 9 m north to agree with the LROC models |

LROC data terms, read at https://lroc.im-ldi.com/about/terms on 10 December 2026: products from the PDS node are in the public domain. (Its
website's own features and images are not, and none is used.) Haase's paper is CC BY-NC-ND: only coordinates, which are facts, are taken.

Holes in the 2 m model (shadows on the massifs) are filled from their edges and eased over to the coarser map.

## The Sun and Earth (`sky.py`)
| Place | UT | Sun's height, direction | Earth's height, direction |
|---|---|---|---|
| lm | 1972-12-12 01:25 | 15.9, 96.9 | 45.1, 240.6 |
| alsep | 1972-12-12 04:45 | 17.5, 97.5 | 44.9, 240.5 |
| shorty | 1972-12-13 04:25 | 28.5, 102.4 | 44.3, 239.4 |
| st6 | 1972-12-14 00:05 | 37.7, 107.6 | 43.9, 238.6 |

Earth is 1.88 degrees wide, 68 percent lit on the first evening, turned as it was. Its clouds are from 6 April 2026 (NASA GIBS).
No stars: in that light no eye or camera showed any.

## The light
The soil does not follow Lambert's law. Its brightness is the Lommel-Seeliger law times a phase function with a narrow peak at opposition
(the glow round your own shadow) and a broad one, a fit by eye to the mission's down-sun, cross-sun and up-sun photographs. The colour is a
brown grey. Shadows get only a little light off the ground round about. Real shadows of hills and craters are baked into each place's textures.
The view's exposure opens by up to 85 percent toward the Sun, as a photographer's would.

## The machines
| What | Size | From |
|---|---|---|
| Lunar module | 7.0 m tall, 9.4 m across the footpads, descent stage 4.22 m across | Apollo Operations Handbook, LM 10 and subsequent (1971) |
| Rover | 3.10 m long, wheelbase 2.29 m, track 1.83 m, wheels 81.8 x 23 cm | Boeing LRV Operations Handbook (LS006-002-2H, 1971) |
| Rover's crew station | seats 0.69 m up with nobody in (27 in), their backs and the console's top 1.11 to 1.13 m; fenders 5 cm clear of the wheels | same: its side and top drawings |
| Rover's console, T handle | which dials and switches are where | same, figure 1-22; NASA/MSFC's 1971 photograph of the console and hand controller |
| How it drives | 13 km/h on the level; both axles steer, the inner wheels more; crew's weight takes it down 3 in; full lock in about 3 s | same. Ours turns in 2.2 m to its middle: the handbook's wheel angles put our fenders in the frame |
| Experiments | Array E: central station, RTG, LEAM, LACE, gravimeter, profiling, heat flow, geophones | ALSEP handbook; layout from Haase |
| Flag | 1.52 x 0.91 m on a rod | NASA |
| Gnomon | 46 cm staff | Apollo tool catalogue, by eye |

## Your suit (`suit/`)
Gene Cernan's A7LB, as worn on the Moon. Axes of each limb: `suit/shape.py`. Built standing 1.66 m to the eyes and scaled to the visitor.

| What | Size or look | From |
|---|---|---|
| Chest unit (RCU) | 6.45 in wide, 5.88 tall, 2.40 deep; mode switch at the wearer's right, oxygen gauge, five warning windows, fan switch at the left | EMU Handbook Vol I, CSD-A-789-(1) Rev V (NTRS 19730064704), fig. 2-43; photograph of its top face |
| Pack and emergency oxygen | 66 x 46 x 25 cm, with a 20 cm box on top | same, fig. 2-34 |
| Overshoe | 33 x 15 cm, ribbed rubber to 4 cm, 6 at the toe | same, fig. 2-9; the crews' own prints |
| Heights of the waist, knee, bands, chest unit; widths of limbs | from AS17-134-21391, at 1.66 mm a pixel (Cernan 1.83 m tall, helmet and soles on) | AS17-134-21391, checked on 21390 and 20384 |
| Red bands | upper arm just above the elbow, leg just above the knee | AS17-134-21391; the suit itself (National Air and Space Museum) |
| Connectors, hoses, purge valve and its red ball, waist straps | as worn: most connectors under white cloth, hoses looped each side | AS17-134-21391; the suit itself; handbook figs 2-3, 2-12 |
| Pockets | round flap on the right thigh, utility pocket and box on the left, checklist pocket on the right shin | AS17-134-21391; handbook fig. 2-7 |
| Folds | the cloth cut 5 to 15% too long between its seams and left to settle over the suit (Blender's cloth solver) | `suit/folds.py` |

Left out: NASA's badge, the mission patch and the name tag. The helmet isn't drawn (you are in it), though it's in your shadow.
Made up: the exact run of the hoses behind the arms, the pack's back, how dirty each part is, where the wearer's shoulders are.
Elbows, knees and feet are worked out from the head and hands (`apps/taurus/src/pose.js`): a headset doesn't know them.

## Made up, or estimated
- Off the 100 m square you walk, the small bumps the Rover drives over: read from the light and dark baked into the ground's picture.
- Its dish stays as the crew left it aimed while you drive, and how hard the motors can push uphill (about 30 degrees) is kinder than the real one's.
- Every detail of the ground under about a metre: craterlets to the steady-state count N(>D) = 0.0794 / D^2 per square metre (Trask 1966),
  stones to a power law (slope -2.3), soil texture. Blocks and roughness inside Shorty, to the look of the photographs.
- Boot prints and wheel tracks: where they are. A print's tread and outline are after AS11-40-5878 (`prints.py`), its depth by eye. The wheel tracks near Challenger follow no map.
- The exact shapes of the boulders at Station 6, Shorty's rock and Geophone Rock: sized and placed from photographs, shaped by eye
  (Tracy's Rock from AS17-140-21496 and 21497 on the side the crew photographed; its other sides, and the smaller pieces, are made up).
- The shape and spread of the orange soil: about a metre wide band on the rim, from the photographs. The trench is placed by eye.
- Where the Rover stands by Challenger, the flag's folds (after AS17-134-20384), and the gnomon at Shorty.
- On the Rover: dressed from AS17-134-20421, AS17-140-21409, AS17-143-21933, AS17-137-20979, AS17-147-22526 and AS17-146-22296, scaled on the wheels.
  What's on the tool pallet, the bags and the straps are laid out by eye, the console's face is drawn after the handbook (not copied), and the
  television camera is left looking back, as in 20421. At every stop it's the Rover of the second day on, with the fender mended with maps.
- Challenger's back, deck blanket, gold with white tape, and dark jet chutes are from AS17-147-22527; which foil is on the left side is a guess.
- On the lunar module: where most of the cabin's panels join, fittings smaller than about 20 cm, the foil's creases, the stowage bay and the
  heap of blankets (simplified). Colours, the black shield with the flag and the cabin's outline on the right side are from AS17-134-20382,
  20481 and 20513; the left side is drawn to match.
- How Challenger leans: square to the slope through its four pads, 2.2 degrees nose up, with the soil under each pad moved a few centimetres to
  meet it (`seat` in ground.js). Cernan read about 5 degrees up and 2 left after landing; our ground there is not that steep.
- The hop: leaves the ground at 1.27 m/s, rises half a metre, lasts 1.57 s in 1.62 m/s2. Crew in suits hopped lower.

## Inside Challenger (`cabin/`, `agc/`)
No scan of Challenger's cabin exists. It's NASSP's cockpit (GPL 2), whose walls are straight-sided and whose panels, switches and labels follow the flight
drawings. Set into our outside by its front hatch: its middle is 4.33 m up and 0.445 m forward. Checked against Grumman's close-out photographs of LM-12.
- **What's corrected to LM-12** (`lm12.py`, `controls.py`, `panels.py`), from Grumman's 38 close-out photographs (AS17 co-series, Apollo Lunar Surface
  Journal), each squared up on the panel by 8 to 20 known points (misses 5 to 13 of the sheet's 1400): the breakers that were there (no isolation valves; an
  equipment bay heater, a descent helium regulator and vent), panel 14's lunar battery switches and their guards, the heater box under panel 8, white guards on the
  inverter and stage relay switches, white-tipped breakers, 11 stops on the power monitor and 5 on the water one, the decals, cream cloth patches and lettering.
- **How it was left** (`LEFT` in `controls.py`): every switch, valve and breaker as the Apollo 17 LM Lunar Surface Checklist leaves it for the first walk (pages 1-4
  to 1-8, 2-1 to 2-10). Page 2-3 hangs over the telescope, as 2-1 says to clip it; the page is NASA's scan, where exactly it hung is a guess.
- **The computer**: yaAGC running Luminary 210, not a picture of it, in standby as the crew left it: program 06, PRO held down, STBY lit. The DSKY's keys and lights
  are wired to it. Nothing else aboard is, so it knows no engine, radar or gyros; its clock is set to 118 h 32 min.
- **The air**: 5.0 to 0.08 psi in 180 s through one dump valve (there are two, one in each hatch; the overhead one was used and is open), and filled in 2 min
  (handbook), at its true speed; a button hurries it, six times. Let in and out in the checklist's order, the valves and breakers moving (2-10, 3-1, 7-1), or by hand:
  the repress valve pours on MANUAL, or on AUTO with its breaker in when the cabin's below 3.8 psi. The hatch is 0.82 by 0.76 m and opens inward: at 4.8 psi the
  push on it is 20 kN, about two tonnes. The CABIN light, armed by that breaker, goes out at 4.6 psi and comes on again at 4.0 (handbook: 4.40 to 5.0, and 3.7 to 4.45).
- **Cautions and warnings**: CABIN, SUIT FAN, ECS, GLYCOL, PRE AMPS, C/W PWR, and the H2O SEP, SUIT FAN and GLYCOL component lights, by the handbook's rules.
  With the walk's breakers pulled, ECS and PRE AMPS are lit the whole time they're out.
- **The alarm**: 1 kHz (handbook); NASSP's recording is 3 kHz.
- **Getting in and out**: as Cernan and Schmitt describe it in the Apollo 17 Lunar Surface Journal (117:06, 124:07 and 170:42) and Armstrong and Aldrin
  in their 1969 debriefing: a spring to the bottom rung, a stamp, hops with both feet and the hands on the rails; the hatch, pulled nearly shut, pushed
  in; head first on the belly so the backpack clears the DSKY, until the helmet meets the step (0.95 m in); arch, kneel, stand, then turn. Out feet first.
  It took Cernan about half a minute to crawl in and another minute to turn round; on a screen it's 23 seconds in all. Schmitt was in first and held the hatch: nobody is shown.
- **Wired up**: DSKY (PRO held down wakes it and puts it to sleep), mission and event timers, master alarm, lamp and tone test, floodlights and dimmers,
  lettering lights, hatch, both dump valves, repress valve and oxygen regulators, pressure gauges, suit fan and coolant pump, the two tank and battery monitors, and
  the breakers for all of those. The other switches, breakers and knobs move, and do nothing.
- **Guesses**: where the floodlights are and how bright; the gauges' readings during the walk (no paper has them), and the tape meter's place at rest; which lamps
  each stop of the lamp test lights; whether the little red power-fail lights were lit (left off); how bright the cabin looks beside the ground outside (your eye
  could see both; a screen can't).
- **Not as it was**: panel 8's fuel and oxidiser vent switches, panel 14's flags 4 mm off, the gauges' green bands and the master alarms' colour follow NASSP; one
  bag's picture comes from another mission's cabin; left out, as nothing says how they hung: the hammocks, the film camera and lights tucked behind the telescope,
  the waste bag, the rock bag and the suits. The walls behind the panels are smoother than they were. Your suit isn't drawn in here.
- **Landing and liftoff** (`flight.js`): flown from Cernan's window in this cabin, at their true speed, every height and rate a call-out from the
  Apollo Lunar Surface Journal (a17.landing.html, a17.launch.html). Landing: 300 ft at 113:00:42 to "Contact" at 113:01:58, a smooth curve through each
  called height, the dust as they called it (first at 110 ft, a little at 80, little at 60). Liftoff: the PAD's 188:01:35.93 and 10,900 lb, the ascent
  engine's 15,569 N at 311 s, integrated; that gives 1,420 ft at 188:02:02 (call: "coming through 1500 feet") and 950 m west at 02:16 ("right over the top
  of Camelot", about 1 km). The stages part 3.25 m up Challenger.
- **Guesses in the flights**: the lean after pitchover (50 degrees, reached over 5 s after 10 s straight up); the landing mass (8 t) and the forward drift
  (2 m/s, slowing to nothing); engine stop 1 s after contact; the DSKY shows only PROG 66 or PROG 12 and the flashing VERB 99 (no paper gives the nouns).
    python cabin/msh.py NASSP WORK; python cabin/page.py PAGE WORK/tex/Page23.png; python cabin/lm12.py WORK; python cabin/controls.py NASSP WORK; python cabin/textures.py WORK
    blender -b --factory-startup --python cabin/cabin.py -- WORK ../../apps/taurus/public/cabin
    basisu -ktx2 -etc1s -q 220 -mipmap -mip_clamp -comp_level 2 WORK/sheet{0,1,2}.png      # to public/cabin
    agc/build.sh; node agc/test.mjs

## Rebuild
    python sky.py                              # sky.json
    python fetch.py RAW                        # LROC and SLDEM crops, about 1 GB; nothing is kept in the repository
    python terrain.py RAW ../../apps/taurus/public [lm alsep shorty st6]
    python prints.py ../../apps/taurus/public [lm alsep shorty st6]    # after terrain.py: it needs each place's Sun
    python foil.py ../../apps/taurus/public/foil.webp    # crumpled foil's slopes; skins.py: what's printed on or woven into things
    python skins.py ../../apps/taurus/public/skins.webp
    blender -b --factory-startup -P lm.py -- ../../apps/taurus/public/models
    blender -b --factory-startup -P rover.py -- ../../apps/taurus/public/models [rover dish veil]
    blender -b --factory-startup -P props.py -- ../../apps/taurus/public/models [names]
    python rocks.py WORK ../../apps/taurus/public [names]    # needs numpy, scipy, scikit-image, pillow; also writes rock.webp
    blender -b --factory-startup -P rockmesh.py -- WORK ../../apps/taurus/public/models [names]

The suit: `suit/build.sh` (Python with numpy, scipy and pillow, then Blender).

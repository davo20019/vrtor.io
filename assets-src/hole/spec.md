# Black hole (/hole)

A non-spinning (Schwarzschild) black hole with the mass of Sagittarius A*. Lengths are in rs, the horizon's radius;
c = 1. Physics: `apps/hole/src/schwarzschild.js`, tested in `apps/hole/test`. Picture: `apps/hole/src/sky.js`.

## Exact

| What | Equation |
|---|---|
| Path of light, u = 1/r, impact parameter b | (du/dφ)² = 1/b² - u² + u³; edge of capture b_c = √27/2 |
| Angle swept, infinity in to u | θ0(b, u), Carlson's R_F with the cubic's roots |
| Hovering at r, looking at angle a from straight out | b = r sin a / E, E = √(1 - 1/r); light arrives at 1/E times its frequency |
| Falling from rest far away (Gullstrand-Painlevé, any r) | β = √(1/r); E = 1 + β cos a; b = r sin a / E; arrives at 1/E times its frequency |
| In orbit (r ≥ 3) | the hover view, aberrated and shifted by v = √(1/(2(r - 1))) |
| Gas in the disk | Ω = √(1/(2r³)); shift g = √(1 - 1.5/r) / (E (1 - Ω l)), l the ray's angular momentum about the disk's axis |
| Colour of the gas | blackbody at g T; T⁴ ∝ (1 - √(3/r)) / r³ (Shakura-Sunyaev), 3 to 12 rs |
| Clocks | hovering √(1 - 1/r), in orbit √(1 - 1.5/r) |
| Fall time | (2/3) r^1.5 rs/c; rs/c = 42.4 s: 28 s from the horizon in |
| Tides | 2GM·2 m/r³: 10 g at 0.022 rs, where the plunge stops |

## How a pixel is drawn

1. `u_b(θ)`: one fixed texture (384 x 512, integrated), rows crowded at b_c.
2. S(a), how far round the hole a ray goes: 640 entries a side, crowded logarithmically at the shadow's edge, worked
   out again on every frame you move (0.4 ms on an M4 Pro). Right to 2e-4 rad.
3. A pixel reads S (4 fetches), the sky's cube (1), the glow (1), and within b = 14, the curve table (2) and the gas
   (2 for each time it cuts the disk). 8 to 12 reads, no loops, about 220 operations.
4. Edges are widened by the pixel's own size, and by the gas's depth where the view slants through it. The third and
   later images are a line of the right place and light.
5. The glow: the disk's light, blurred, in a 32 x 32 map round the hole, drawn again each frame (25 samples a pixel).
6. Both eyes trace from one point: at these sizes a real hole has no parallax. The deck, rail, panel and beam table do.

Cube faces checked against the Magellanic Clouds (not mirrored). Right side brighter: the gas there comes towards you.

## Approximate, or not real

- Temperature: about 3,300 K at its hottest before the shifts (film 3,600 K), falling with r half as steeply again as
  Shakura and Sunyaev's (power 1.5), and brightness squeezed (power 0.58), so deep orange and white-hot fit one
  exposure. The real inner disk shines in X-rays; Sagittarius A* has only thin gas.
- The gas is a still picture of turbulence (`prepare_gas.py`: eddies of every size, drawn out by the shear) carried
  round at each radius's speed, 42 times too fast, two copies fading into each other. The look was checked against
  NASA Goddard's black hole visualisation (https://svs.gsfc.nasa.gov/13326). Light's travel time across the disk is
  left out, and the disk thins to wisps from 7.5 to 12 rs.
- The glow is an eye's or a lens's, not the hole's. Weaker close in, or the shadow would not be black.
- Film colours: no Doppler or gravity shift, as the film left them out.
- Sky: Earth's, its unresolved starlight taken off and its dim parts and colour eased (`prepare_sky.py`). Its brightness shift is the square root of the true one, else it goes past black and white. Its colour
  shift treats it as a 5,500 K blackbody; infrared and ultraviolet that would shift into view are missing.
- Exposure follows you, as a camera's would.
- Stars: two images each (the shadow holds infinitely many more, all faint).
- Hovering would take 3,800 g at 10 rs and 230,000 g at 1.6 rs.
- The plunge is hurried outside the horizon (the panel says by how much) and in real time inside.
- Beam table: Schwarzschild's r and φ drawn flat, timed by a far clock.
- No spin.

## Numbers on the cards

Sagittarius A* 4.3 million suns, 27,000 ly. M87* 6.5 billion suns, 55 million ly. Ring widths 51.8 and 42 µas (EHT
2022, 2019). M87*'s jet is about 17 degrees from our line of sight, hence the tour's 73 degree view.

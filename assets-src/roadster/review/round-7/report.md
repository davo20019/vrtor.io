# roadster, round-7

## Sizes (mm)

| Object | Expected | Measured | OK |
|---|---|---|---|
| body | [2004.7, None, 4588.6] | [2000.69, 1066.12, 4588.58] | yes |

## Budget

| What | Value | Limit | OK |
|---|---|---|---|
| triangles | 26592 | 60000 | yes |
| GLB KB | 780 | 3072 | yes |
| largest texture px | 0 | 2048 | yes |

## Fit per photo

| Photo | File | IoU | Outline error (mm) | Landmark error (mm) |
|---|---|---|---|---|
| front | refs/news/ek-roadster-03-carousel-slide-1-tesla-roadster-2026.jpg | 0.9542 | 17.305 | 14.998 |
| front_q34 | refs/press/tesla-Roadster-08-End-Desktop.jpg | 0.9398 | 24.203 | 29.056 |
| q34 | refs/press/Roadster_90.jpg | 0.9217 | 33.658 | 20.537 |
| rear_high | refs/press/Roadster_77.jpg | 0.8798 | 64.895 | 8.629 |
| side | refs/news/ek-roadster-02-pilot-tesla-roadster-2026.jpg | 0.9328 | 27.112 | 12.137 |
| top | refs/press/Roadster_92.jpg | 0.9795 | 13.793 | 11.771 |

Automatic checks: PASS

## Differences from the reference

- Raised wing (film/r91_pair.png): wing, struts and end plates on the photo's within a few pixels. Deliberate.
- Headlights, chrome lip, frunk seam (film/f000_pair.png, f040, f075): on the film's edges. Deliberate.
- Splitter (film/f075b): the blade's top on the film's within 5 mm. Deliberate.
- Front wheel: through the film's frames and front_q34 the rim sits 60 to 110 px forward of the photo's; the side
  photo fits. Not resolved; kept as fitted (spec.md, Round 7).
- End plates mid-unfold pass about 50 mm into the tail's top corner; how they really stow is unknown (spec.md).
- Cabin, diffuser, lights: unchanged; the film shows the same layout, nothing in it measurable.

# Credits for /rms, the Titanic

The ship, the staircase and the wreck (`models/*.glb`, `models/ship-lights.json`) are our own models, written as scripts in
[assets-src/rms](../../../assets-src/rms). Nothing is taken from a scan of the wreck or from anyone else's model.

## The carving on the staircase, the clock panel included
One photograph: **"[White Star Steamship Olympic grand stairway, second landing]"**, William H. Rau, 1911, Library of
Congress Prints and Photographs Division, LC-DIG-ds-10963, https://www.loc.gov/pictures/item/2002721297/ . The Library's
rights note: **no known restrictions on publication** (and, published in 1911, it is out of copyright in the US).

- `tex/clock.webp`: the clock panel, straightened out of that photograph and toned as oak.
- `assets-src/rms/data/clock_height.npy`, built into `models/stair.glb`: the panel's depth. Its mouldings are ours; the
  figures' relief is worked out from the light and shade in the same photograph.
- `tex/carve*.webp`, `tex/carverail*.webp`, `tex/medal.webp`: the posts, the rail and the ironwork's medallions, from the same photograph.

## Scanned materials: all Poly Haven, CC0 (https://polyhaven.com/license)
| Files in `tex/` | Scan |
|---|---|
| `oak`, `oak_n` | [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01) |
| `deck`, `deck_n` | [weathered_planks](https://polyhaven.com/a/weathered_planks), [wood_floor_deck](https://polyhaven.com/a/wood_floor_deck) |
| `lino`, `lino_n` | [linoleum_brown](https://polyhaven.com/a/linoleum_brown) |
| `cloth`, `cloth_n` | [quatrefoil_jacquard_fabric](https://polyhaven.com/a/quatrefoil_jacquard_fabric) |
| `paint`, `paint_n`, `plate`, `plate_n` | [green_metal_rust](https://polyhaven.com/a/green_metal_rust) (plates and rivets drawn by us) |
| `wreck`, `rust_b_n` | [rust_coarse_01](https://polyhaven.com/a/rust_coarse_01) |
| `bow`, `bow_n` | [rust_coarse_01](https://polyhaven.com/a/rust_coarse_01), [rusty_metal_04](https://polyhaven.com/a/rusty_metal_04), [rusty_metal_sheet](https://polyhaven.com/a/rusty_metal_sheet) (plates, rivets and runs of rust drawn by us) |
| `mudgrey`, `mud_n` | [brown_mud](https://polyhaven.com/a/brown_mud) |
| `sky` | [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) |

## Drawn by us
`tex/dome`, `beads`, `flame`, `window`, `window2`, `cabin`, `waves_n` (scripts: `assets-src/rms/textures.py`).

## Other
- `sky/stars.bin`: the Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991), the same file /apo uses.
- `draco/`: Google's Draco decoder, Apache 2.0 (`draco/LICENSE.txt`).

## Looked at for shapes and sizes, not shipped
The builders' side and deck plans published in 1911, photographs of Olympic and Titanic from 1911 and 1912 (public domain,
via Wikimedia Commons), and published photographs of the wreck. Sizes and their sources: `assets-src/rms/spec.md`.

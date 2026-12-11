# The cell (`vrtor.io/cel/`)

An animal cell and a plant cell side by side, 150,000 times life size and to scale (1 µm = 15 cm).
`vrtor.io/cell`, `/cells`, `/plant-cell`, `/animal-cell` and `/celula` redirect here.

- **The animal cell is real** (`src/scan.js`): a human macrophage from HHMI Janelia's OpenOrganelle, CC BY 4.0,
  29 x 24 µm, sliced in the plane of its dish. `assets-src/cell/` makes its files and says what's scanned and
  what's drawn in. "Microscope photo" lays the electron microscope's own picture over the slice. If its files
  change, raise `VERSION` in `src/scan.js`.
- **The plant cell is drawn** (40 x 25 x 25 µm): no open scan of one was found. `src/geo.js` makes the shapes and
  `src/cells.js` places them (seeded, so every visitor sees the same cell). Its mitochondria borrow the scan's shapes.
- **Looks**: `src/look.js` (grain, milky edges, depth in the cytosol, in one shader add-on) and `src/studio.js` (the light).
- **Not to scale**: ribosomes are 3x too big and too few, and the plant's membranes about 20x too thick. The cards say so.

- **Parts** (`src/parts.js`): every part is a node with its own transform: take it out alone or with what it
  belongs to (a crista, its mitochondrion, all mitochondria). Membranes, fills and whole-cell networks stay
  put (`FIXED` in main.js). Mitochondria, chloroplasts and the plant's nucleus open (top half off) when taken
  out, held or looked inside; the animal cell's nucleus is cut with the cell. No part's mesh is pickable
  (headset pointers test every triangle each frame); `pickRay` in main.js looks at them only on a press.
- **Text** (`src/content.js`): for each part what it is and does, a "city" comparison, its real size, a
  fact, and its Spanish name; read aloud with the browser's speech. Search takes English or Spanish.
- **Close-ups** (`src/zoom.js`): DNA (60 million x), a ribosome making a protein and a patch of membrane
  (10 million x), offered on the cards of the parts they belong to.
- **Learn** (`src/tours.js`): four tours (the animal cell, the plant cell, making a protein, energy), an
  animal-or-plant comparison, and a 10-question quiz (find it, name it, which cells have it).
- **Headset**: grip takes the part under your hand (trigger while holding takes what it belongs to), the
  trigger points at anything to read about it, the tool strip under the card moves you into either cell.
  Checked by script on a Quest 3, 2026-12-10: 46 to 60 frames a second of 72 (`setLite` in look.js, `?lite` shows its
  cheaper light on a screen). Grab reach and tracked hands not yet tried by a person.

The catalog card (`apps/home/public/assets/cards/cell.jpg`) is a render of the page itself.

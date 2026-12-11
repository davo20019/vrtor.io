# /brain: inside a human brain, among its real neurons

Four places, one person's path in: a whole brain at life size, the sample at 1,000 times, the forest at 30,000 times, one synapse at 500,000 times.

## What is real, and where from
- **The tissue** is H01 (Google and Harvard's Lichtman lab; Shapson-Coe et al., Science 2024; PMC11718559), CC BY 4.0, read over HTTPS from the public
  release (`h01.py`). Anterior middle temporal gyrus, taken out in surgery for epilepsy. 170 um thick, about 3 mm from the brain's surface to the white
  matter, 1.05 cubic mm. 5,019 sections averaging 33.9 nm, 4 nm a pixel, 1.4 petabytes. 57,180 cells, about 150 million synapses.
- **The whole brain** is another person's: a 58 year old woman's, scanned at 7 tesla after death (Edlow et al. 2019, OpenNeuro ds002179), CC0.
- **Sizes**: the paper gives 5.55 x 4 nm a pixel once the squeeze of cutting is undone, so everything is stretched 1.3875 times along the dataset's x
  (`frame.py`). The spread of cell bodies agrees (0.84 as wide as tall before).
- **Which way up**: the place is turned so that the surface of the brain is up (the line from the white matter through the layers).

## The scripts (run with numpy, scipy, scikit-image, meshoptimizer 0.2.30a0, DracoPy, Pillow with AVIF)
`WORK` and `RAW` say where the work and the raw files go.
1. `cells.py`: picks the cells. The 104 whose tracing people checked by hand, plus others (from the automatic c3 tracing) round the place people visit.
2. `tiers.py` (with `remesh.py`, `meshing.py`): each cell at three levels of detail. Neurons are remeshed from the scan's meshes. Glia are a cell body from the labels, with tubes along the scan's
   skeletons: their sheets are too thin to simplify. Vessels: every one found.
3. `pack.py`: tiles -> `apps/brain/public/cells/{near,mid,far}.bin`, `cells.json`. Neurons' thin branches in the mid tier are tubes along the scan's
   skeletons. Then `thin_pack.py`, once: skins the neurons' bodies again without the scan's slits, and thins the triangles.
4. `extras.py`: every cell body, every synapse found onto the 104, the layers, one microscope picture of the whole sample.
5. `window.py`: pictures for the forest's sliding sheet, our cells tinted. 6. `synapse.py`: the synapse. 7. `brain.py`: the whole brain.

## What is ours
- Colours, light, fog. Signals: the paths and distances are real; that the cell fires, how bright and when are drawn, slowed several thousand times.
- Only about 160 of 57,180 cells are drawn (and the vessels). Really there is no space between cells. The card says so.
- Cells not among the 104 were traced by computer alone: branches may be missing, or belong to another cell. The card for each says which.
- Thin branches are drawn at least a few pixels wide and dimmed. Surfaces are smoothed at about 0.1 to 0.3 um near you (cell bodies more),
  up to about 1 um further off, where spines shorter than 3.6 um are left out too. Glia's sheets are drawn as twigs.
- While a microscope picture is up the astrocytes are hidden, and their tint in the picture turned grey, so that you can see.
- The dataset lumps microglia with oligodendrocyte precursors; so do we. Cell types, layers and synapses are the dataset's own (made by computer).
- Where the sample came from on the brain: the paper says the anterior middle temporal gyrus and not the side or the spot. Ours is a guess inside that, on
  the left. The MRI is cut a little short under the temporal lobes and the cerebellum.
- The synapse: dataset voxel (319730, 200602, 2350) at 8 x 8 x 33 nm. Postsynaptic: proofread cell 3955003482 (layer 4 pyramidal); presynaptic: c3
  40943659015, part of an axon. About a fifth of that block's volume has no label (the gaps between cells, and bits the tracing gave up on): not drawn.

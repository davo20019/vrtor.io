# The animal cell's scan

`vrtor.io/cel`'s animal cell is dataset **jrc_macrophage-2** from OpenOrganelle (HHMI Janelia): one human macrophage,
from the THP-1 cell line (ATCC TIB-202) turned into macrophages with PMA, high-pressure frozen and imaged whole by FIB-SEM
at 4.0 x 4.0 x 3.36 nm. Its organelles were traced by the COSEM Project Team's neural networks.

- Scan: <https://doi.org/10.25378/janelia.13114343>; tracings: <https://doi.org/10.25378/janelia.13117745>
- Data: `s3://janelia-cosem-datasets/jrc_macrophage-2/`; its description:
  <https://raw.githubusercontent.com/janelia-cosem/fibsem-metadata/stable/api/jrc_macrophage-2/manifest.json>
- Licence: CC BY 4.0 (<https://registry.opendata.aws/janelia-cosem/>)
- Sample by Huxley Hoffman and Schuyler van Engelenburg (University of Denver); prepared by Gleb Shtengel, imaged by C. Shan Xu (Janelia).
- Papers: Xu et al. 2021, <https://doi.org/10.1038/s41586-021-03992-4>; Heinrich et al. 2021,
  <https://doi.org/10.1038/s41586-021-03977-3>

## What's from the scan, and what isn't

- **Traced by Janelia**: the membrane, the nuclear envelope, ER, Golgi, mitochondria, lysosomes, endosomes, fat droplets, vesicles,
  centrioles, ribosomes and most of the nuclear pores.
- **Ours, from the same pictures**: the nucleolus and the dense chromatin (by how dark they are inside the traced nucleus), and which
  ER is rough (where ribosomes sit close on it).
- **Drawn to fit**: the cytoskeleton, the loose chromatin threads, the peroxisomes, the folds inside the mitochondria, and some pores.

The cell lay flat on its dish, about 29 x 24 um and 5 to 6 um thick. It's cut in the plane of the dish and the upper part taken off.

`run.sh` makes the files again.

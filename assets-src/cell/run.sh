#!/bin/bash
# Makes apps/cel/public/models/{animal.bin,animal.json,em-cut.webp} from the open scan of a macrophage (SOURCES.md).
# Downloads a few gigabytes of the scan as it goes, and is slow.
#   pip install numpy scipy requests pillow scikit-image fast-simplification shapely mapbox-earcut
#   assets-src/cell/run.sh [python]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
py=$(command -v "${1:-python3}")
models="$here/../../apps/cel/public/models"
mkdir -p "$here/work"/{vol,img,out/raw} && cd "$here/work" && ln -sfn .. tools
step() { echo "== $1"; "$py" -c "import sys; sys.path.insert(0, 'tools'); exec(open('tools/$1.py').read())"; }
step em2        # the microscope's picture, coarse
step cellmask   # the cell, apart from its neighbours
step nucl       # the nucleus, and the dense parts inside it
step points     # ribosomes, pores, vesicles, centrioles, microtubules: where each is
step extract    # surfaces of the traced organelles
step er         # the endoplasmic reticulum, finer
step golgi      # the Golgi, finer
step pack       # fewer triangles, baked light, one mesh or many, the picture of the cut
step extras     # what the scan doesn't have: the cytoskeleton, peroxisomes, loose DNA
node "$here/encode.mjs" out/raw "$models"
cp out/em-cut.webp "$models/"

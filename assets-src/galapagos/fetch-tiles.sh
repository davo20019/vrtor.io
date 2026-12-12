#!/bin/bash
# Fetches the Esri World Imagery tiles round Los Túneles (zoom 17) into a work dir, for layout.py and site_tuneles.py.
# They are a reference only: not committed, not shipped.
#   assets-src/galapagos/fetch-tiles.sh /tmp/tuneles-tiles
set -euo pipefail
out=${1:?work dir}
mkdir -p "$out"
for x in $(seq 32337 32349); do
  for y in $(seq 65912 65921); do
    f="$out/17_${x}_${y}.jpg"
    [ -s "$f" ] || curl -sf -o "$f" "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/$y/$x"
  done
done
ls "$out" | wc -l

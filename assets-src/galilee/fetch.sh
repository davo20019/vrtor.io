#!/bin/sh
# Downloads the inputs into assets-src/galilee/.cache (gitignored): the Copernicus GLO-30 tiles round the lake and
# the ambientCG textures. Then: uv run --with numpy --with scipy --with rasterio --with pillow --with pyfqmr
# assets-src/galilee/prepare_terrain.py; uv run --with numpy --with scipy assets-src/galilee/boat.py;
# uv run --with numpy --with pillow assets-src/galilee/prepare_textures.py;
# uv run --with numpy --with scipy assets-src/galilee/prepare_sound.py; python3 assets-src/galilee/copy_people.py
set -e
cd "$(dirname "$0")"
mkdir -p .cache/tex
for t in N32_00_E035_00 N33_00_E035_00 N32_00_E036_00 N33_00_E036_00; do
  f=".cache/${t}.tif"
  [ -f "$f" ] || curl -fL -o "$f" "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_${t}_DEM/Copernicus_DSM_COG_10_${t}_DEM.tif"
done
for n in Wood066 Wood049; do
  z=".cache/tex/${n}.zip"
  [ -f "$z" ] || curl -fL -o "$z" "https://ambientcg.com/get?file=${n}_1K-JPG.zip"
  mkdir -p ".cache/tex/$n" && unzip -oq "$z" -d ".cache/tex/$n"
done

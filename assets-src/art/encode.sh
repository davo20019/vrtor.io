#!/bin/sh
# The tiles as KTX2 (UASTC + Zstandard), which stay compressed on the headset's GPU: work/<name>/*.png to
# apps/<name>/public/scan. Each file must stay under Cloudflare's 25 MiB limit: raise -uastc_rdo_l if one grows.
set -e
cd "$(dirname "$0")"
enc() { basisu -uastc -uastc_level 2 -mipmap -ktx2 "$@" > /dev/null; }
for n in ${@:-starry cena wave scream}; do
  # one of several paintings (bosch_c): in a folder of its own (bosch's scan/c)
  case $n in *_*) out=../../apps/${n%%_*}/public/scan/${n#*_};; *) out=../../apps/$n/public/scan;; esac; mkdir -p $out
  for f in work/$n/tile_*_hi.png; do enc -uastc_rdo_l ${RDO:-3} -output_file $out/$(basename $f .png).ktx2 $f; done
  for f in work/$n/tile_*_lo.png; do enc -uastc_rdo_l 2 -output_file $out/$(basename $f .png).ktx2 $f; done
  for f in work/$n/tile_*_normal.png; do enc -uastc_rdo_l ${NRDO:-2} -normal_map -output_file $out/$(basename $f .png).ktx2 $f; done
  ls -l $out
done

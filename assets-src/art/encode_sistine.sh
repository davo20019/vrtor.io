#!/bin/bash
# The Sistine Chapel's tiles (work/sistine/t, from sistine.py tiles) as KTX2, to apps/sistine/public/scan.
set -e
cd "$(dirname "$0")"; out=../../apps/sistine/public/scan; mkdir -p $out
for f in ${@:-work/sistine/t/*.png}; do
  n=$(basename $f .png)
  for q in 2.5 5 8; do
    basisu -uastc -uastc_level 2 -mipmap -ktx2 -uastc_rdo_l $q -output_file $out/$n.ktx2 $f > /dev/null
    [ $(stat -f %z $out/$n.ktx2) -lt 13000000 ] && break
  done
  echo $n $q $(stat -f %z $out/$n.ktx2)
done

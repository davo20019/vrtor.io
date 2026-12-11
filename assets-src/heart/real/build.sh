#!/bin/sh
# The real heart, from the scan to apps/hrt/public/models/real.glb. Run from assets-src/heart.
set -e
PY=.venv/bin/python
[ -f raw/hipct_s4.npy ] || $PY real/fetch_scan.py s4
$PY real/segment.py && $PY real/regions.py && $PY real/clots.py && $PY real/mesh.py && node real/simplify.mjs ${1:-420000} 0.4
[ -f work/real/pose.json ] || $PY real/register.py
$PY real/regions.py && $PY real/bake.py && $PY real/paint.py
npx -y @gltf-transform/cli optimize work/real/real.glb ../../apps/hrt/public/models/real.glb --compress meshopt --simplify false --flatten false --join false --instance false --palette false --prune-attributes false --weld false 2>&1 | tail -1
$PY real/volume.py && $PY real/beat.py

#!/bin/sh
# Build the Roadster end to end: the parts, Blender assembly, the door swing check, then compression for the headset.
#   assets-src/roadster/build.sh
#   (first time: uv venv -p 3.12 .venv && uv pip install --python .venv/bin/python pillow numpy opencv-python-headless scipy)
set -e
cd "$(dirname "$0")"
mkdir -p out parts
.venv/bin/python skin.py | tail -1
.venv/bin/python ext.py | head -1
.venv/bin/python cabin.py | head -1
blender -b --factory-startup --python-exit-code 1 --python assemble.py > out/assemble.log 2>&1 || { grep -E -A5 'Error|Traceback' out/assemble.log; exit 1; }
grep -E 'Error|assemble:' out/assemble.log || true
# The doors must swing clear of everything fixed: the build stops if one passes through anything.
blender -b --factory-startup --python-exit-code 1 --python check_doors.py -- out/roadster.glb out/roadster.json > out/check_doors.log 2>&1 || { grep -E 'check_doors|Error' out/check_doors.log; exit 1; }
grep 'check_doors' out/check_doors.log | tail -1
.venv/bin/python -c "
import numpy as np; from PIL import Image
from scipy.ndimage import gaussian_filter
g = gaussian_filter(np.load('out/shadow.npy'), 2.2); Image.fromarray((np.clip(g, 0, 1) * 255).astype('u1')).convert('RGB').save('out/shadow.webp', quality=92)"
rm -f out/shadow.npy
npx -y @gltf-transform/cli@4.5.1 optimize out/roadster.glb out/roadster.glb \
  --compress false --texture-compress webp --texture-size 2048 --simplify false \
  --flatten false --join false --instance false --palette false --prune-attributes false
# normals at 14 bits: at meshopt's usual 8 to 10 the glass mirrors the lights with ragged edges
npx -y @gltf-transform/cli@4.5.1 meshopt out/roadster.glb out/roadster.glb --level medium --quantize-normal 14
cp out/roadster.glb out/roadster.json out/shadow.webp ../../apps/rds/public/models/
ls -l out/roadster.glb

#!/bin/sh
# Builds the suit: apps/taurus/public/models/suit.bin, suit-color.webp and suit-normal.webp. "--folds" settles the cloth again (2 minutes).
set -e
cd "$(dirname "$0")"
if [ "$1" = --folds ] || [ ! -f work/torso.npy ]; then
  python3 prepare.py
  blender -b --factory-startup -P folds.py -- arm leg torso | grep FOLDS
fi
python3 paint.py
python3 model.py
blender -b --factory-startup -P shade.py | grep SHADE

#!/bin/sh
# Rebuilds the people from the inputs listed in SOURCES.md.
#   ./build.sh                 everything
#   ./build.sh dress man1      one step for some figures (steps: dress atlas animals pose anim burial manifest)
# Needs Blender 5.x (BLENDER, default blender on PATH), python3 with numpy, scipy and Pillow, and basisu for KTX2.
# PEOPLE_SRC points at the downloaded Rocketbox folders (default ~/projects/vrtor-notes/people/src).
set -e
cd "$(dirname "$0")"
B=${BLENDER:-blender}
J=${JOBS:-5}
FIGS="man1 man2 man3 man4 man5 man6 man7 man8 woman1 woman2 woman3 woman4 boy girl jesus"
step=${1:-all}
[ $# -gt 0 ] && shift
figs=${*:-$FIGS}
mkdir -p work out

if [ "$step" = all ] || [ "$step" = dress ]; then
  for f in $figs; do echo "$f"; done | xargs -P "$J" -I{} "$B" -b --factory-startup -P dress.py -- {} > work/log-dress.txt 2>&1
fi
if [ "$step" = all ] || [ "$step" = atlas ]; then
  python3 atlas.py $figs
fi
# The animals first: jesus__on_donkey is dressed on the donkey written here (work/donkey-rig.blend).
if [ "$step" = all ] || [ "$step" = animals ]; then
  "$B" -b --factory-startup -P animals.py > work/log-animals.txt 2>&1
fi
if [ "$step" = all ] || [ "$step" = pose ]; then
  python3 plan.py $figs | xargs -P "$J" -L1 sh -c '"$0" -b --factory-startup -P export.py -- "$@" >> work/log-pose.txt 2>&1' "$B"
fi
if [ "$step" = all ] || [ "$step" = anim ]; then
  python3 plan.py --anim $figs | xargs -P "$J" -L1 sh -c '"$0" -b --factory-startup -P anim.py -- "$@" >> work/log-anim.txt 2>&1' "$B"
fi
if [ "$step" = all ] || [ "$step" = burial ]; then
  "$B" -b --factory-startup -P burial.py > work/log-burial.txt 2>&1
fi
if [ "$step" = all ] || [ "$step" = manifest ]; then
  python3 ktx2.py out/*.glb
  python3 manifest.py
fi

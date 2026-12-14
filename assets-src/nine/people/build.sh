#!/bin/sh
# Builds every figure asset of /nine into apps/nine/public/people/.
#
#   audience.glb   seated and standing 1824 Viennese audience, officers, each with two waving poses and LODs
#   players.glb    the orchestra with period instruments, chorus, Kreutzer at a Viennese grand, chair
#   <name>.glb     rigged and animated: beethoven umlauf unger sontag haizinger seipelt schuppanzigh
#   people.json    names, triangle counts, heights, hands, animations, materials and credits
#
# Inputs: Microsoft Rocketbox avatars and clips (MIT), fetched by fetch.sh into raw/ (gitignored).
# Needs Blender 5 (blender on PATH or BLENDER=...), Node with npx (for gltf-transform), python3.
# Intermediates go to work/, review renders to review/ (both gitignored).
#
#   ./build.sh            fetch if needed, build everything
#   ./build.sh --review   also render review stills (flat and candle light, 1.7 m bar)
set -eu
cd "$(dirname "$0")"
BLENDER=${BLENDER:-blender}
OUT=../../../apps/nine/public/people
REVIEW=""
[ "${1:-}" = "--review" ] && REVIEW="--review"
mkdir -p work review "$OUT"

# 1. inputs (skipped when already present)
[ -f raw/rocketbox/LICENSE.md ] || ./fetch.sh

# 2. Blender builds: static figures with their atlases, then the rigged figures with animations
"$BLENDER" -b --factory-startup --python build_audience.py -- $REVIEW
"$BLENDER" -b --factory-startup --python build_players.py -- $REVIEW
"$BLENDER" -b --factory-startup --python build_named.py -- $REVIEW

# 3. compress: Draco geometry; animations resampled to drop redundant keys
GT="npx -y @gltf-transform/cli@4"
$GT draco work/audience_raw.glb "$OUT/audience.glb"
$GT draco work/players_raw.glb "$OUT/players.glb"
for n in beethoven umlauf unger sontag haizinger seipelt schuppanzigh; do
  $GT resample "work/${n}_raw.glb" "work/${n}_rs.glb"
  $GT draco "work/${n}_rs.glb" "$OUT/$n.glb"
done

# 4. metadata for the app
python3 write_json.py
ls -l "$OUT"

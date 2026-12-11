#!/bin/bash
# Rebuilds everything apps/dino fetches. Needs Blender 5.2, cwebp, basisu, node, and Python with numpy, scipy, scikit-image, scikit-learn and Pillow.
#   assets-src/dino/build.sh WORKDIR      (about 1 GB; half an hour)
# The scripts run in WORKDIR/dino and find the raw files in WORKDIR/raw/dino.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; app="$here/../../apps/dino"; out="$app/public"
mkdir -p "$1/dino" "$1/raw/dino"; cp "$here"/scripts/*.{py,mjs} "$1/dino/"; cd "$1/dino"; W=$PWD
npm i --silent --no-save --prefix . @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer draco3dgltf
py() { python3 -W ignore "$@"; }
bl() { local s=$1; shift; blender -b --factory-startup -P "$s" -- "$@" | grep -iE "error|Traceback" || true; }
ktx() { basisu -ktx2 -mipmap "${@:3}" -file "$1" -output_file "$out/tex/$2.ktx2" >/dev/null; }
drc() { node pack.mjs "$1.glb" "$out/models/$1.glb" >/dev/null; }
web() { cwebp -quiet -q "$3" "${@:4}" "$1" -o "$out/tex/$2.webp"; }

py fetch.py
# the scans: their pictures, their loose pieces, which bone is which, and the Triceratops stood up
py insp.py ../raw/dino/*.glb; py comps.py ../raw/dino/*.glb
py seg_tri.py; py repose.py
# the bodies, their skins, the simpler shapes the app draws
py flesh_tri.py; py flesh_mam.py
bl bake_tri.py "$W" 2048; bl bake_mam.py "$W" 2048; bl bake_bone.py "$W"; bl lowexp.py "$W" tri mam; py colours.py; py hairtex.py
py rig_tri.py; py rig_mam.py; py skel.py tri; py skel.py mam
# the two worlds
bl sky.py "$W/../raw/dino/ph" "$W" wasteland_clouds_puresky:creek:.36 table_mountain_1_puresky:steppe:1.7
py atlas_creek.py; py world_creek.py; py world_steppe.py
bl bake_light.py "$W" creek tri .87,.42,.06; bl bake_light.py "$W" steppe mam .87,.36,.10; py shade.py; py person.py
# into the app
mkdir -p "$out/models" "$out/tex"
for m in tri_bones tri_live mam_bones mam_live creek steppe; do drc $m; done
cp creek.json steppe.json "$out/models/"
for k in tri mam; do cp ${k}_rig.json "$app/src/rig-$k.json"; cp ${k}_bones_parts.json "$app/src/parts-$k.json"; done
for n in tri_bone_col mam_bone_col tri_skin_col mam_skin_col; do ktx $n.png $n -q 200; done
for k in tri mam; do ktx ${k}_nor.png ${k}_skin_nor -linear -uastc -uastc_level 2 -uastc_rdo_l 1.5 -ktx2_zstandard_level 18; done
ktx Tricer-2.jpeg tri_bone_nor -linear -normal_map -q 255 -comp_level 2; ktx woolly-1.jpeg mam_bone_nor -linear -normal_map -q 255 -comp_level 2
for w in creek steppe; do
  web ${w}_plants.png ${w}_plants 82 -alpha_q 90; web sky_$w.png sky_$w 95 -sharp_yuv -m 6
  for k in light shade; do web ${w}_$k.png ${w}_$k 84; done
done
ph=../raw/dino/ph
for n in mud_forest brown_mud_leaves_01 withered_grass snow_field_aerial; do web $ph/$n/${n}_Diffuse.jpg $n 80 -resize 1024 1024; done
for n in mud_forest withered_grass; do web $ph/$n/${n}_nor_gl.jpg ${n}_nor 88 -resize 1024 1024; done
web hair.png hair 88; cp person.webp "$out/tex/person.webp"
du -sh "$out/models" "$out/tex"

#!/bin/sh
# Downloads the inputs for the /nine people into raw/ (gitignored).
# Microsoft Rocketbox avatars and motion clips, MIT licence,
# https://github.com/microsoft/Microsoft-Rocketbox (Copyright (c) 2020 Microsoft).
# Only the FBX meshes and the colour textures are fetched; nothing downloaded is executed.
set -eu
cd "$(dirname "$0")"
B=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master
R=raw/rocketbox
mkdir -p "$R/anim"
curl -sfL "$B/LICENSE.md" -o "$R/LICENSE.md"

# avatar folder, texture prefix
AVATARS="
Professions/Business_Male_01 m005
Professions/Business_Male_02 m006
Professions/Business_Male_03 m007
Professions/Business_Male_04 m008
Professions/Business_Male_06 m010
Professions/Business_Male_07 m011
Adults/Male_Adult_01 m002
Adults/Male_Adult_02 m003
Adults/Male_Adult_03 m004
Adults/Male_Adult_06 m012
Adults/Male_Adult_07 m013
Adults/Male_Adult_08 m014
Adults/Male_Adult_10 m016
Adults/Male_Adult_11 m017
Adults/Male_Adult_13 m019
Adults/Male_Adult_14 m020
Adults/Male_Adult_16 m022
Adults/Male_Adult_20 m026
Children/Male_Child_01 cm001
Children/Female_Child_01 cf001
Professions/Business_Female_02 f004
Professions/Business_Female_03 f005
Professions/Business_Female_04 f006
Adults/Female_Adult_01 f001
Adults/Female_Adult_02 f002
Adults/Female_Adult_03 f003
Adults/Female_Adult_04 f007
Adults/Female_Adult_05 f008
Adults/Female_Adult_07 f010
Adults/Female_Adult_08 f011
Adults/Female_Adult_09 f012
Adults/Female_Adult_11 f014
Adults/Female_Adult_12 f015
Adults/Female_Adult_13 f016
Adults/Female_Adult_14 f017
Adults/Female_Adult_15 f018
Adults/Female_Adult_17 f020
Adults/Female_Party_01 f010
Adults/Female_Party_02 f009
"
# The prefixes above are only a hint; the real texture names are read from the repo tree.
curl -sfL "https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1" -o "$R/tree.json"
echo "$AVATARS" | while read -r g _; do
  [ -z "$g" ] && continue
  n=$(basename "$g")
  mkdir -p "$R/$n"
  [ -s "$R/$n/$n.fbx" ] || curl -sfL "$B/Assets/Avatars/$g/Export/$n.fbx" -o "$R/$n/$n.fbx"
  python3 -I -c "
import json,sys
t=json.load(open(sys.argv[1]))
for x in t['tree']:
    p=x['path']
    if p.startswith('Assets/Avatars/'+sys.argv[2]+'/Textures/') and p.endswith('_color.tga'):
        print(p)
" "$R/tree.json" "$g" | while read -r p; do
    f="$R/$n/$(basename "$p")"
    [ -s "$f" ] || curl -sfL "$B/$p" -o "$f" &
  done
  wait
done

# Motion clips (static root versions)
for a in m_sit_chair_idle_neutral_01 f_sit_chair_idle_neutral_01 m_sit_chair_idle_relaxed_01 f_sit_chair_idle_relaxed_01 \
         m_idle_neutral_01 f_idle_neutral_01 m_idle_neutral_03 f_idle_neutral_03 m_idle_breathe_01 f_idle_breathe_01 \
         m_wave_01 f_wave_01 m_cheer_01 f_cheer_01 m_claphands_01 f_claphands_01 \
         m_newspaper_hand_idle f_newspaper_hand_idle m_documents_idle f_documents_idle \
         m_gestic_talk_neutral_01 f_gestic_talk_neutral_01 m_gestic_talk_excited_01 f_gestic_talk_excited_01; do
  f="$R/anim/$a.fbx"
  [ -s "$f" ] || curl -sfL "$B/Assets/Animations/all_animations_max_motextr_static/$a.max.fbx" -o "$f" &
done
wait
du -sh "$R"

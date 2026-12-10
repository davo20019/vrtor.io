#!/bin/sh
# The main inputs, into raw/ (about 1 GB, not committed). The smaller pictures round them: SOURCES.md.
set -e
cd "$(dirname "$0")"; mkdir -p raw/ph raw/nb raw/nbw
get() { [ -f "raw/$1" ] || curl -sfL -A "asset-fetch/1.0" -o "raw/$1" "$2"; }
C=https://upload.wikimedia.org/wikipedia/commons
get starry.jpg "$C/e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg"
get scream.jpg "$C/6/65/Edvard_Munch_-_The_Scream.jpg"
get cena.jpg "$C/b/b4/Last_Supper_by_Leonardo_da_Vinci.jpg"
get lunettes.jpg "$C/8/85/Three_lunettes_above_the_Last_Supper.jpg"
get parete.jpg "$C/4/48/Parete_del_cenacolo_vinciano_a_Milano.jpg"
get montorfano.jpg "$C/1/17/Montorfano%2C_crocifissione%2C_1497%2C_con_interventi_di_leonardo_nei_ritratti_dei_duchi.jpg"
get david.stl "$C/4/4d/David_%28Michelangelo%29.stl"
get slave.stl "$C/f/f5/Michelangelo_Buonarroti%2C_Den_sk%C3%A6ggede_slave%2C_%2C_KAS2359%2C_Statens_Museum_for_Kunst%2C_3D_model.stl"
get wave.jpg "https://images.metmuseum.org/CRDImages/as/original/DP130155.jpg"
for t in herringbone_parquet oak_wood_planks laminate_floor_02 large_floor_tiles_02 slate_floor_02 american_walnut_veneer terracotta_floor_tiles wood_floor plank_flooring_02; do
  for m in diff nor_gl; do get "ph/${t}_$m.jpg" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$t/${t}_${m}_1k.jpg"; done
done

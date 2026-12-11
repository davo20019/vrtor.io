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
get pearl.jpg "$C/0/0f/1665_Girl_with_a_Pearl_Earring.jpg"
get bayeux1.jpg "$C/7/7e/Tapisserie_de_Bayeux%2C_p1.jpg"
get bayeux2.jpg "$C/4/48/Tapisserie_de_Bayeux%2C_p2.jpg"
get saturn.jpg "$C/8/82/Francisco_de_Goya%2C_Saturno_devorando_a_su_hijo_%281819-1823%29.jpg"
mkdir -p raw/pearl raw/bosch raw/goya
get pearl/at143.jpg "$C/8/86/At_Mauritshuis_2026_143.jpg"
get bosch_ext.jpg "$C/3/39/El_Bosco_-_Tr%C3%ADptico_del_Jard%C3%ADn_de_las_delicias.jpg"
get bosch/haywain.jpg "$C/1/1d/Bosch_-_Haywain_Triptych.jpg"
get bosch/magi.jpg "$C/2/21/Hieronymus_Bosch_-_Triptych_of_the_Adoration_of_the_Magi_-_WGA2606.jpg"
get bosch/sins.jpg "$C/0/03/Hieronymus_Bosch-_The_Seven_Deadly_Sins_and_the_Four_Last_Things.JPG"
get bosch/stone.jpg "$C/b/b1/Cutting_the_Stone_%28Bosch%29.jpg"
get bosch/anthony.jpg "$C/b/b4/The_Temptation_of_St_Anthony_%28Bosch%29.jpg"
get goya/judith.jpg "$C/f/f6/Judith_y_Holofernes_%28Goya%29.jpg"
get goya/leocadia.jpg "$C/3/36/La_Leocadia_%28Goya%29.jpg"
get goya/oldmen.jpg "$C/3/30/2_alte_M%C3%A4nner%2C_um_1821-23.jpg"
get goya/eating.jpg "$C/c/cf/Viejos_comiendo_sopa.jpg"
get goya/sabbath.jpg "$C/5/5f/Francisco_de_Goya_y_Lucientes_-_Witches%27_Sabbath_%28The_Great_He-Goat%29.jpg"
get goya/romeria.jpg "$C/e/ec/La_romer%C3%ADa_de_San_Isidro.jpg"
get goya/laurent_oldmen.jpg "$C/2/2e/Dos_viejos%2C_Pinturas_negras%2C_en_los_muros_de_la_Quinta_del_Sordo_o_Quinta_de_Goya%2C_fotograf%C3%ADa_de_Laurent%2C_a%C3%B1o_1874%2C_Fototeca_del_IPCE.jpg"
get goya/laurent_saturn.jpg "$C/c/ce/Pinturas_Negras_de_Goya%2C_Saturno%2C_foto_de_Laurent_en_1874%2C_VN-03194_P.jpg"
get goya/laurent_sabbath.jpg "$C/c/c7/Aquelarre_de_Laurent.jpg"
get bosch.jpg "$C/6/6d/The_Garden_of_Earthly_Delights_by_Bosch_High_Resolution.jpg"
get goya/sabbath_hi.png "$C/c/c6/The_Great_He-Goat.png"
get wave.jpg "https://images.metmuseum.org/CRDImages/as/original/DP130155.jpg"
for t in herringbone_parquet oak_wood_planks laminate_floor_02 large_floor_tiles_02 slate_floor_02 american_walnut_veneer terracotta_floor_tiles wood_floor plank_flooring_02 excavated_soil_wall dry_ground_01 dirt_floor brown_mud_dry; do
  for m in diff nor_gl; do get "ph/${t}_$m.jpg" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$t/${t}_${m}_1k.jpg"; done
done
# The Sistine Chapel's photographs (raw/sistine/<number>_*, 3840 px or whole): listed in SOURCES.md.
# The Terracotta Army's scans (raw/qin/b.glb the body, a.glb the face): Sketchfab, downloaded by hand; see SOURCES.md.

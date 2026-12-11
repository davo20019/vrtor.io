#!/bin/bash
# Downloads what prepare_maps.py reads (about 500 MB) into the folder given. Images and data only.
#   bash assets-src/sol/fetch.sh <new empty folder>
set -u
mkdir -p "$1" && cd "$1" || exit 1
wms() { # USGS Astrogeology's map server: name, map, layer
  curl -s -m 180 -o "$1.png" "https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/$2_simp_cyl.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=$3&STYLES=&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=4096&HEIGHT=2048&FORMAT=image/png"
}
wms mercury mercury/mercury MESSENGER_Color
wms mercury_bw mercury/mercury MESSENGER_v8
wms mercury_bw2 mercury/mercury MESSENGER
wms venus venus/venus MAGELLAN_color
wms mars mars/mars MDIM21_color
wms europa jupiter/europa GALILEO_VOYAGER
wms ganymede jupiter/ganymede GALILEO_VOYAGER
wms callisto jupiter/callisto GALILEO_VOYAGER
wms triton neptune/triton TRITON_VOYAGER2
wms charon pluto/charon NEWHORIZONS_CHARON_MOSAIC
wms ceres asteroid_belt/ceres Ceres_FC_global
pj() { curl -sL -m 200 -o "pia$1.jpg" "https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia${1:0:2}/pia$1/PIA$1.jpg"; }
for id in 07782 11707 18435 22770; do pj $id; done
while read -r u f; do curl -sL -m 300 -o "$f" "$u"; sleep 1; done <<'L'
https://planetarymaps.usgs.gov/mosaic/Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif io.tif
https://planetarymaps.usgs.gov/mosaic/Mars_MGS_TES_Albedo_mosaic_global_7410m.tif tes.tif
https://sdo.gsfc.nasa.gov/assets/img/browse/2022/03/30/20220330_000000_4096_HMIIF.jpg sun_front.jpg
https://sdo.gsfc.nasa.gov/assets/img/browse/2022/06/15/20220615_000000_4096_HMIIF.jpg sun_back.jpg
https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_8k.tif moon.tif
https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_16.tif moondem.tif
https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k.exr mw.exr
https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x5400x2700.jpg earth.jpg
https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg night.jpg
https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img marsdem.img
https://pds-rings.seti.org/holdings/volumes/COUVIS_8xxx/COUVIS_8001/data/UVIS_HSP_2008_231_BETCEN_I_TAU10KM.TAB rings.tab
https://www.solarsystemscope.com/textures/download/8k_saturn.jpg sss_saturn.jpg
https://www.solarsystemscope.com/textures/download/4k_venus_atmosphere.jpg sss_venus_atm.jpg
https://www.solarsystemscope.com/textures/download/2k_neptune.jpg sss_neptune.jpg
https://www.solarsystemscope.com/textures/download/8k_earth_clouds.jpg sss_clouds.jpg
L

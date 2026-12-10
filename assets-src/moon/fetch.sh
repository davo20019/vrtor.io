#!/bin/sh
# Fetches what prepare_track.py and prepare_maps.py read, into the folder given (about 850 MB). All of it is
# public data: JPL Horizons, NASA's CGI Moon Kit (SVS 4720), NASA GIBS, and the SVS star map.
set -e
D=${1:?usage: fetch.sh <folder>}; mkdir -p "$D/hz" "$D/dl"
hz() { curl -sf -m 60 -G https://ssd.jpl.nasa.gov/api/horizons.api --data-urlencode "format=text" --data-urlencode "COMMAND='$1'" --data-urlencode "OBJ_DATA='NO'" --data-urlencode "EPHEM_TYPE='VECTORS'" --data-urlencode "CENTER='500@301'" --data-urlencode "START_TIME='2026-Apr-06 04:00'" --data-urlencode "STOP_TIME='2026-Apr-07 18:00'" --data-urlencode "STEP_SIZE='$2'" --data-urlencode "REF_SYSTEM='ICRF'" --data-urlencode "REF_PLANE='FRAME'" --data-urlencode "OUT_UNITS='KM-S'" --data-urlencode "VEC_TABLE='2'" --data-urlencode "CSV_FORMAT='YES'" --data-urlencode "TIME_TYPE='UT'" > "$D/hz/$3.txt"; sleep 1; }
hz -1024 2m orion; hz 399 30m earth; hz 10 2h sun; for p in 199 299 499 599 699; do hz $p 6h p$p; done
curl -sf -m 60 -G https://ssd.jpl.nasa.gov/api/horizons.api --data-urlencode "format=text" --data-urlencode "COMMAND='301'" --data-urlencode "OBJ_DATA='NO'" --data-urlencode "EPHEM_TYPE='OBSERVER'" --data-urlencode "CENTER='500@-1024'" --data-urlencode "START_TIME='2026-Apr-06 05:00'" --data-urlencode "STOP_TIME='2026-Apr-07 17:00'" --data-urlencode "STEP_SIZE='2h'" --data-urlencode "QUANTITIES='13,14,15'" --data-urlencode "CSV_FORMAT='YES'" > "$D/hz/moonface.txt"
S=https://svs.gsfc.nasa.gov/vis/a000000
for f in lroc_color_16bit_srgb_8k.tif ldem_64_uint.tif; do curl -sfL -o "$D/dl/$f" "$S/a004700/a004720/$f"; done
curl -sfL -o "$D/dl/mw.jpg" "$S/a004800/a004851/milkyway_2020_4k_print.jpg"
gibs() { curl -sf -o "$D/dl/$1" -G https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi -d SERVICE=WMS -d REQUEST=GetMap -d VERSION=1.3.0 -d LAYERS=$2 -d CRS=EPSG:4326 -d BBOX=-90,-180,90,180 -d WIDTH=$4 -d HEIGHT=$5 -d FORMAT=image/jpeg -d TIME=$3; }
gibs earth-clouds.jpg VIIRS_NOAA20_CorrectedReflectance_TrueColor 2026-04-06 4096 2048
gibs night.jpg VIIRS_Black_Marble 2016-01-01 2048 1024

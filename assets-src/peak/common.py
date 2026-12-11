"""Everest (/peak): what the scripts share. Frame: metres on an azimuthal equidistant map centred on the summit
(x east, y north), heights above sea level; curvature is added only when the meshes are made (`enu`)."""
import math, os
from pathlib import Path
import numpy as np
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
os.environ.setdefault('GDAL_HTTP_MAX_RETRY', '4')
os.environ.setdefault('GDAL_HTTP_RETRY_DELAY', '1')

RAW = Path(os.environ.get('PEAK_RAW', '/private/tmp/claude-501/s/211242332978/scratchpad/raw/peak'))   # downloads
WORK = Path(os.environ.get('PEAK_WORK', '/private/tmp/claude-501/s/211242332978/scratchpad/peak'))     # in between
APP = Path(__file__).resolve().parents[2] / 'apps/peak'
OUT = APP / 'public/data'

# The summit: the top of the Pleiades DEM's crest (where the mesh puts it); 8,848.86 m is the 2020 survey.
LAT, LON, TOP = 27.98807, 86.92502, 8848.86
CRS = f'+proj=aeqd +lat_0={LAT} +lon_0={LON} +datum=WGS84 +units=m +no_defs'
# Earth's radius along the ground here, and how much refraction bends sight lines (air at these heights: k = 0.11).
R = 6366000.0
K = 0.11
R_EFF = R / (1 - K)

# The rings of terrain: side in metres of a cell, cells along a side, and the centre (x, y).
RINGS = {
    0: dict(cell=4.0, n=4096, c=(-3072.0, 0.0)),
    1: dict(cell=32.0, n=2048, c=(0.0, 0.0)),
    2: dict(cell=128.0, n=2048, c=(0.0, 0.0)),
    3: dict(cell=512.0, n=1024, c=(0.0, 0.0)),
}

def box(r):
    g = RINGS[r]; h = g['cell'] * g['n'] / 2
    return g['c'][0] - h, g['c'][1] - h, g['c'][0] + h, g['c'][1] + h

def enu(x, y, h):
    """Map metres and height to the scene's frame: x east, y up (0 at the summit), z north, curvature and refraction in."""
    d = np.hypot(x, y); a = d / R_EFF
    s = np.where(d > 0, np.sin(a) * (R_EFF + h - TOP) / np.maximum(d, 1e-9), 1.0)
    return x * s, np.cos(a) * (R_EFF + h - TOP) - R_EFF, y * s

def project(lat, lon):
    """Degrees to map metres."""
    from pyproj import Transformer
    return Transformer.from_crs('EPSG:4326', CRS, always_xy=True).transform(lon, lat)

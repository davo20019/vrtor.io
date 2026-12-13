"""Pompeii (/pomp): the street plan around the Forum and the House of the Vettii, from OpenStreetMap.

Input: raw/osm-box.json, an OSM API map.json download of bbox 14.4815,40.7470,14.4885,40.7535
(© OpenStreetMap contributors, ODbL 1.0; the scene is a produced work and credits OSM).
Output: apps/pomp/public/site/site.json, in the scene's frame: x east, z north, metres, from
lat0 = 40.749414, lon0 = 14.484760 (the Forum), on a sphere of radius 6371008.8 m.

What it makes:
- the ancient streets' centrelines (named Via / Vicolo, plus three short links OSM lacks),
- the carriageway and sidewalk areas (widths per street, from PBMP cross-sections as published),
- the blocks between the streets (with the Forum's colonnaded square cut out), each edge tagged
  with the street it faces and the OSM properties (house, shop, bar) along it, so doors fall where
  the properties are,
- fountains and named places.
"""
import json, math, os, re
from shapely.geometry import LineString, Polygon, MultiPolygon, Point, box, mapping
from shapely.ops import polygonize, unary_union

HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, '../../apps/pomp/public/site/site.json')
LAT0, LON0, R = 40.749414, 14.484760, 6371008.8
COS0 = math.cos(math.radians(LAT0))


def proj(lat, lon):
    return (math.radians(lon - LON0) * R * COS0, math.radians(lat - LAT0) * R)


# The Forum's own frame: origin mid-south colonnade, v along the square to the Temple of Jupiter,
# u across to the east. Fitted to the open paving's corners in CyArk's scan of the Forum (registered on OSM).
F_O = (30.42, -61.78)
F_A = (-0.40028, 0.91640)
F_E = (0.91640, 0.40028)


def forum_pt(u, v):
    return (F_O[0] + u * F_E[0] + v * F_A[0], F_O[1] + u * F_E[1] + v * F_A[1])


# The square, its porticoes and the temple's surroundings: drawn by forum.js, not as blocks.
PRECINCT = Polygon([forum_pt(-21.95, -13), forum_pt(25.3, -13), forum_pt(25.3, 150.5), forum_pt(-21.95, 150.5)])
AREA = box(-215, -150, 215, 470)

# Facade-to-facade width and carriageway width, metres. Measured streets from the PBMP cross-sections
# (Via del Foro 10.4-12.6 / 5.8-7.3; Via di Mercurio south 9.3-9.6 / 4.3-4.6, north 6.1-8.1 / 3.0-3.65;
# Via della Fortuna 6.2-9.1 / 3.1-5.0; Vicolo dei Vettii 4.6-5.9 / 2.1-3.6). The rest: Haug 2023's
# ranges (main streets about 8 m, side streets 2.5-4.5 m of carriageway).
WIDTH = {
    'Via del Foro': (11.5, 6.4), 'Via della Fortuna': (7.6, 4.0), 'Vicolo dei Vettii': (5.0, 3.0),
    'Via delle Terme': (8.0, 4.4), "Via dell'Abbondanza": (8.5, 5.0), 'Via Stabiana': (8.0, 5.0),
    'Via Consolare': (7.0, 3.8), 'Via Marina': (7.0, 3.8), 'Via degli Augustali': (6.5, 3.6),
    'Via del Vesuvio': (7.0, 3.8), 'Via Nola': (8.5, 5.0), 'Via dei Teatri': (6.5, 3.6),
    'Via delle Scuole': (6.5, 3.6),
}
MAIN = {'Via del Foro', 'Via di Mercurio', 'Via della Fortuna', 'Via delle Terme', "Via dell'Abbondanza",
        'Via Stabiana', 'Via Nola', 'Via del Vesuvio', 'Via Consolare', 'Via Marina', 'Via degli Augustali'}
MERCURIO_SPLIT = (-89.0, 231.0)  # Vicolo di Mercurio's crossing: wider to the south of it


def width(name, pt=None):
    if name == 'Via di Mercurio':
        return (9.5, 4.5) if pt is None or pt[1] < MERCURIO_SPLIT[1] else (7.2, 3.3)
    return WIDTH.get(name, (5.0, 2.8))


def main():
    els = json.load(open(os.path.join(HERE, 'raw/osm-box.json')))['elements']
    nodes = {e['id']: proj(e['lat'], e['lon']) for e in els if e['type'] == 'node'}
    ways = {e['id']: e for e in els if e['type'] == 'way'}

    streets = []
    for w in ways.values():
        t = w.get('tags', {})
        n = t.get('name', '')
        if not t.get('highway') or not re.match(r'^(Via|Vicolo|Strada) ', n):
            continue
        if n in ('Via Plinio', 'Via Villa dei Misteri', 'Via Masseria Curato'):
            continue
        # A modern walkway along the Forum's east side carries the name Via del Foro: not a street.
        if w['id'] == 192682741:
            continue
        n = 'Vicolo dei Vettii' if n == 'Vicolo dei Vetti' else n
        streets.append({'name': n, 'pts': [nodes[i] for i in w['nodes'] if i in nodes]})
    # Links OSM lacks: Vicolo dei Vettii between Via della Fortuna and Vicolo di Mercurio (its kerbs are
    # mapped; insulae VI.13 and VI.14 lie either side), Vicolo di Mercurio's last stretch to Via di
    # Mercurio (fountain 14 stands at that corner), and Via Marina's mouth into the Forum.
    streets.append({'name': 'Vicolo dei Vettii', 'pts': [(48.7, 206.0), (9.0, 289.0)]})
    streets.append({'name': 'Vicolo di Mercurio', 'pts': [(-60.0, 247.0), (-89.0, 231.0)]})
    streets.append({'name': 'Via Marina', 'pts': [(-31.0, -59.0), (-0.6, -46.5)]})

    lines = [LineString(s['pts']) for s in streets if len(s['pts']) > 1]
    corridor_parts, carriage_parts = [], []
    for s in streets:
        p = s['pts']
        for a, b in zip(p, p[1:]):
            W, C = width(s['name'], ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
            seg = LineString([a, b])
            corridor_parts.append(seg.buffer(W / 2, cap_style=2, join_style=2).union(Point(a).buffer(W / 2, 8)))
            carriage_parts.append(seg.buffer(C / 2, cap_style=2, join_style=2).union(Point(a).buffer(C / 2, 8)))
    corridor = unary_union(corridor_parts).intersection(AREA).difference(PRECINCT)
    carriage = unary_union(carriage_parts).intersection(AREA).difference(PRECINCT).buffer(0)
    sidewalk = corridor.difference(carriage).buffer(0)

    faces = list(polygonize(unary_union(lines + [AREA.exterior])))
    blocks = []
    for f in faces:
        b = f.intersection(AREA).difference(corridor).difference(PRECINCT).buffer(-0.05).buffer(0.05)
        for g in (b.geoms if isinstance(b, MultiPolygon) else [b]):
            if g.is_empty or g.area < 25:
                continue
            g = g.simplify(0.35)
            blocks.append(g)

    # Properties (OSM historic=archaeological_site and named shops/bars) and their kinds.
    props = []
    for w in ways.values():
        t = w.get('tags', {})
        n = t.get('name', '')
        if not n or not (t.get('historic') or t.get('building')):
            continue
        pts = [nodes[i] for i in w['nodes'] if i in nodes]
        if len(pts) < 4:
            continue
        poly = Polygon(pts).buffer(0)
        m = re.search(r'\(([IVX]+\.\d+\.[\w]+)', n) or re.search(r'([IVX]+\.\d+\.\d+)', n)
        kind = 'bar' if re.search(r'Thermopolium|Caupona|Popina|Taberna', n) else \
            'shop' if re.search(r'Bottega|Shop|Panificio|Officina|Fullonica|Forno', n) else 'house'
        props.append({'name': n, 'addr': m.group(1) if m else None, 'kind': kind, 'poly': poly})

    def street_of(p):
        best, d = None, 1e9
        for s in streets:
            dd = LineString(s['pts']).distance(Point(p)) if len(s['pts']) > 1 else 1e9
            if dd < d:
                best, d = s['name'], dd
        return best, d

    out_blocks = []
    for g in blocks:
        ring = list(g.exterior.coords)[:-1]
        if Polygon(ring).exterior.is_ccw:  # clockwise seen from above (x east, z north): outward = left of travel... keep one convention
            ring = ring[::-1]
        edges = []
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]
            L = math.dist(a, b)
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            on_area_edge = abs(mid[0]) > 214 or mid[1] < -149 or mid[1] > 469
            in_forum = PRECINCT.buffer(1.0).contains(Point(mid))
            name, d = street_of(mid)
            e = {'s': name if d < 9 and not in_forum else None, 'forum': in_forum, 'cut': on_area_edge}
            if L > 1.5 and not on_area_edge:
                seg = LineString([a, b])
                doors = []
                for p in props:
                    if p['poly'].distance(seg) > 1.6:
                        continue
                    inter = p['poly'].buffer(1.6).intersection(seg)
                    if inter.is_empty or inter.length < 1.2:
                        continue
                    ends = [c for g in getattr(inter, 'geoms', [inter]) for c in g.coords]
                    t0 = min(seg.project(Point(c)) for c in ends) / L
                    t1 = max(seg.project(Point(c)) for c in ends) / L
                    if t1 < t0:
                        t0, t1 = t1, t0
                    doors.append({'t0': round(t0, 3), 't1': round(t1, 3), 'kind': p['kind'], 'name': p['name'], 'addr': p['addr']})
                doors.sort(key=lambda q: q['t0'])
                if doors:
                    e['props'] = doors
            edges.append(e)
        # The House of the Vettii is built room by room (vettii.js): its block's roof leaves it out.
        vettii = Polygon([(-38.2, 309), (-21.2, 273.3), (6.7, 289.5), (-8.6, 321.9)]).buffer(0.8, join_style=2)
        if g.intersects(vettii):
            rest = g.difference(vettii)
            g = max(getattr(rest, 'geoms', [rest]), key=lambda q: q.area)
        # Roof outlines: the eaves 0.45 m out over the street, the ridge about 4.6 m in (less on narrow blocks).
        outer = g.buffer(0.45, join_style=2, mitre_limit=3)
        outer = max(getattr(outer, 'geoms', [outer]), key=lambda q: q.area)
        inner = []
        for d in (4.6, 3.2, 2.0):
            q = g.buffer(-d, join_style=2, mitre_limit=3).simplify(0.3)
            if not q.is_empty:
                inner = [list(p.exterior.coords)[:-1] for p in getattr(q, 'geoms', [q]) if p.area > 4]
                inset = d
                break
        r2 = lambda pts: [[round(x, 2), round(z, 2)] for x, z in pts]
        out_blocks.append({'ring': r2(ring), 'edges': edges, 'outer': r2(list(outer.exterior.coords)[:-1]),
                           'inner': [r2(p) for p in inner], 'inset': inset if inner else 0,
                           'forum': g.distance(PRECINCT) < 1.0, 'area': round(g.area),
                           'holes': [[[round(x, 2), round(z, 2)] for x, z in h.coords[:-1]] for h in g.interiors]})

    def rings(geom):
        out = []
        for g in (geom.geoms if hasattr(geom, 'geoms') else [geom]):
            if g.is_empty or g.geom_type != 'Polygon':
                continue
            g = g.simplify(0.08)
            out.append([[[round(x, 2), round(z, 2)] for x, z in g.exterior.coords[:-1]]] +
                       [[[round(x, 2), round(z, 2)] for x, z in h.coords[:-1]] for h in g.interiors])
        return out

    fountains = []
    for e in els:
        t = e.get('tags', {})
        if e['type'] == 'node' and (t.get('historic') == 'fountain' or 'Fountain' in t.get('name', '')):
            x, z = nodes[e['id']]
            if AREA.contains(Point(x, z)):
                fountains.append({'x': round(x, 2), 'z': round(z, 2), 'name': t.get('name')})

    site = {
        'frame': {'lat0': LAT0, 'lon0': LON0, 'radius': R},
        'forum': {'origin': F_O, 'along': F_A, 'across': F_E},
        'streets': [{'name': s['name'], 'main': s['name'] in MAIN, 'pts': [[round(x, 2), round(z, 2)] for x, z in s['pts']],
                     'w': [width(s['name'], p) for p in s['pts']]} for s in streets],
        'carriage': rings(carriage),
        'sidewalk': rings(sidewalk),
        'blocks': out_blocks,
        'fountains': fountains,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(site, open(OUT, 'w'), separators=(',', ':'))
    print('streets', len(streets), 'blocks', len(out_blocks), 'fountains', len(fountains), 'bytes', os.path.getsize(OUT))


if __name__ == '__main__':
    main()

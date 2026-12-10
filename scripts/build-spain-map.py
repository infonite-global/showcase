"""Spain by province, as a small clean SVG, from Natural Earth's admin-1 GeoJSON (public domain) — and, given
es-atlas's municipalities TopoJSON (IGN data, CC BY 4.0), each province's municipalities in a file of its own, drawn
in the very same frame so that they lie on the provinces' map as they are.

    python3 -I scripts/build-spain-map.py <ne_10m_admin_1_states_provinces.geojson> assets/maps/spain-provinces.svg \
        [<es-atlas municipalities.json> assets/maps/municipalities]

Only numbers and the ISO 3166-2 code are read from the source: every name, id and element of the
output is written here. Lambert conformal conic (standard parallels 37° and 43°), Douglas-Peucker,
islets dropped, one decimal. The Canary Islands, Ceuta and Melilla go in insets, as is customary.
"""
import json
import math
import sys

# INE code and official name by ISO 3166-2 (the INE's names, both where a province has two)
PROVINCES = {
    'ES-VI': ('01', 'Araba/Álava'), 'ES-AB': ('02', 'Albacete'), 'ES-A': ('03', 'Alacant/Alicante'), 'ES-AL': ('04', 'Almería'),
    'ES-AV': ('05', 'Ávila'), 'ES-BA': ('06', 'Badajoz'), 'ES-PM': ('07', 'Illes Balears'), 'ES-B': ('08', 'Barcelona'),
    'ES-BU': ('09', 'Burgos'), 'ES-CC': ('10', 'Cáceres'), 'ES-CA': ('11', 'Cádiz'), 'ES-CS': ('12', 'Castelló/Castellón'),
    'ES-CR': ('13', 'Ciudad Real'), 'ES-CO': ('14', 'Córdoba'), 'ES-C': ('15', 'A Coruña'), 'ES-CU': ('16', 'Cuenca'),
    'ES-GI': ('17', 'Girona'), 'ES-GR': ('18', 'Granada'), 'ES-GU': ('19', 'Guadalajara'), 'ES-SS': ('20', 'Gipuzkoa'),
    'ES-H': ('21', 'Huelva'), 'ES-HU': ('22', 'Huesca'), 'ES-J': ('23', 'Jaén'), 'ES-LE': ('24', 'León'),
    'ES-L': ('25', 'Lleida'), 'ES-LO': ('26', 'La Rioja'), 'ES-LU': ('27', 'Lugo'), 'ES-M': ('28', 'Madrid'),
    'ES-MA': ('29', 'Málaga'), 'ES-MU': ('30', 'Murcia'), 'ES-NA': ('31', 'Navarra'), 'ES-OR': ('32', 'Ourense'),
    'ES-O': ('33', 'Asturias'), 'ES-P': ('34', 'Palencia'), 'ES-GC': ('35', 'Las Palmas'), 'ES-PO': ('36', 'Pontevedra'),
    'ES-SA': ('37', 'Salamanca'), 'ES-TF': ('38', 'Santa Cruz de Tenerife'), 'ES-S': ('39', 'Cantabria'), 'ES-SG': ('40', 'Segovia'),
    'ES-SE': ('41', 'Sevilla'), 'ES-SO': ('42', 'Soria'), 'ES-T': ('43', 'Tarragona'), 'ES-TE': ('44', 'Teruel'),
    'ES-TO': ('45', 'Toledo'), 'ES-V': ('46', 'València/Valencia'), 'ES-VA': ('47', 'Valladolid'), 'ES-BI': ('48', 'Bizkaia'),
    'ES-ZA': ('49', 'Zamora'), 'ES-Z': ('50', 'Zaragoza'), 'ES-CE': ('51', 'Ceuta'), 'ES-ML': ('52', 'Melilla'),
}
CANARIES = {'35', '38'}
CITIES = {'51', '52'}

R = 6371.0
P1, P2, LAT0 = math.radians(37), math.radians(43), math.radians(40)
N = math.log(math.cos(P1) / math.cos(P2)) / math.log(math.tan(math.pi / 4 + P2 / 2) / math.tan(math.pi / 4 + P1 / 2))
F = math.cos(P1) * math.tan(math.pi / 4 + P1 / 2) ** N / N
RHO0 = R * F / math.tan(math.pi / 4 + LAT0 / 2) ** N


def lcc(lon, lat, lon0):
    rho = R * F / math.tan(math.pi / 4 + math.radians(lat) / 2) ** N
    theta = N * math.radians(lon - lon0)
    return rho * math.sin(theta), RHO0 - rho * math.cos(theta)  # km east, km north


def rings_of(geometry):
    polys = geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]
    return [ring for poly in polys for ring in poly]


def area(ring):
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))) / 2


def dp(points, tol):
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy) or 1e-9
        best, at = -1, None
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / length if (dx or dy) else math.hypot(px - ax, py - ay)
            if d > best:
                best, at = d, i
        if at is not None and best > tol:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, k in zip(points, keep) if k]


def main(source, out):
    data = json.load(open(source, encoding='utf-8'))
    found = {}
    for feature in data['features']:
        iso = feature['properties'].get('iso_3166_2')
        if feature['properties'].get('iso_a2') == 'ES' and iso in PROVINCES:
            found[iso] = feature['geometry']
    assert len(found) == 52, sorted(set(PROVINCES) - set(found))

    SCALE = 1.0  # units per km, then fitted
    projected = {}
    for iso, geometry in found.items():
        code = PROVINCES[iso][0]
        lon0 = -15.5 if code in CANARIES else -3.5
        projected[code] = [[lcc(lon, lat, lon0) for lon, lat in ring] for ring in rings_of(geometry)]

    # the mainland and the Balearics fix the frame; y grows downwards in SVG
    main_codes = [c for c in projected if c not in CANARIES | CITIES]
    xs = [x for c in main_codes for r in projected[c] for x, _ in r]
    ys = [y for c in main_codes for r in projected[c] for _, y in r]
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    width = 1000.0
    k = width / (maxx - minx)
    pad = 12
    to_svg = lambda x, y: (pad + (x - minx) * k, pad + (maxy - y) * k)
    main_h = (maxy - miny) * k

    paths = {}
    for code in main_codes:
        paths[code] = [[to_svg(x, y) for x, y in ring] for ring in projected[code]]
    # how each province's kilometres become the map's units: what the municipalities are drawn with
    placers = {code: to_svg for code in main_codes}

    # the Canary Islands' inset, in the sea at the bottom right, at four fifths of the mainland's scale
    can = [p for c in CANARIES for r in projected[c] for p in r]
    cminx, cmaxx = min(x for x, _ in can), max(x for x, _ in can)
    cminy, cmaxy = min(y for _, y in can), max(y for _, y in can)
    kc, box_pad = k * 0.8, 10
    can_w, can_h = (cmaxx - cminx) * kc + 2 * box_pad, (cmaxy - cminy) * kc + 2 * box_pad
    bottom = pad + main_h
    can_x, can_y = pad + width - can_w, bottom - can_h
    canary = lambda x, y: (can_x + box_pad + (x - cminx) * kc, can_y + box_pad + (cmaxy - y) * kc)
    for code in CANARIES:
        paths[code] = [[canary(x, y) for x, y in ring] for ring in projected[code]]
        placers[code] = canary
    frames = [(can_x, can_y, can_w, can_h)]

    # Ceuta and Melilla, each in its own small box at the bottom left, enlarged to be seen
    city_box = 50
    cx = pad
    for code in sorted(CITIES):
        pts = [p for r in projected[code] for p in r]
        x0, x1 = min(x for x, _ in pts), max(x for x, _ in pts)
        y0, y1 = min(y for _, y in pts), max(y for _, y in pts)
        kk = (city_box - 16) / max(x1 - x0, y1 - y0)
        ox = cx + (city_box - (x1 - x0) * kk) / 2
        oy = bottom - city_box + (city_box - (y1 - y0) * kk) / 2
        city = lambda x, y, ox=ox, oy=oy, x0=x0, y1=y1, kk=kk: (ox + (x - x0) * kk, oy + (y1 - y) * kk)
        paths[code] = [[city(x, y) for x, y in ring] for ring in projected[code]]
        placers[code] = city
        frames.append((cx, bottom - city_box, city_box, city_box))
        cx += city_box + 8

    height = bottom + pad
    TOL, MIN_AREA = 0.8, 6.0
    out_paths = []
    for code in sorted(paths):
        rings = paths[code]
        biggest = max(rings, key=area)
        parts = []
        for ring in rings:
            if ring is not biggest and area(ring) < MIN_AREA:
                continue
            simple = dp(ring[:-1] if ring[0] == ring[-1] else ring, TOL if code not in CITIES else 0.3)
            if len(simple) < 3:
                continue
            coords = ' '.join(f'{x:.1f},{y:.1f}' for x, y in simple)
            parts.append(f'M{coords}Z')
        iso = next(i for i, (c, _) in PROVINCES.items() if c == code)
        name = PROVINCES[iso][1]
        inset = ' data-inset="canarias"' if code in CANARIES else ' data-inset="city"' if code in CITIES else ''
        out_paths.append(f'<path id="es-{code}" data-ine="{code}" data-iso="{iso}" data-name="{name}"{inset} d="{"".join(parts)}"/>')

    frame_d = ''.join(f'M{x:.1f},{y:.1f}h{w:.1f}v{h:.1f}h{-w:.1f}Z' for x, y, w, h in frames)
    svg = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<!-- Spain by province (INE codes). Source: Natural Earth, Admin 1 – States, Provinces, 1:10m (public domain), '
        'naturalearthdata.com. Projected, simplified and written by showcase/scripts/build-spain-map.py; '
        'the Canary Islands, Ceuta and Melilla in insets. -->\n'
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width + 2 * pad:.0f} {height:.0f}">\n'
        f'<path id="es-insets" d="{frame_d}"/>\n'
        '<g id="es-provinces">\n' + '\n'.join(out_paths) + '\n</g>\n</svg>\n'
    )
    open(out, 'w', encoding='utf-8').write(svg)
    print(f'{len(out_paths)} provinces, {len(svg)} bytes, viewBox {width + 2 * pad:.0f}x{height:.0f}')
    return placers, f'0 0 {width + 2 * pad:.0f} {height:.0f}'


def municipalities(source, outdir, placers, viewbox):
    """One file per province: its municipalities, `id="m-<INE code>"`, in the provinces' map's own frame.

    Only the TopoJSON's arcs and each geometry's id (the INE's five digits) are read: no name, no property.
    Each shared border is one arc, simplified once, so neighbours keep meeting exactly — no slivers, no gaps.
    """
    import os
    topo = json.load(open(source, encoding='utf-8'))
    (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
    arcs = []
    for arc in topo['arcs']:
        x = y = 0
        points = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            points.append((tx + x * sx, ty + y * sy))
        arcs.append(points)
    by_province = {}
    for geometry in topo['objects']['municipalities']['geometries']:
        ine = str(geometry.get('id') or '')
        if len(ine) == 5 and ine.isdigit() and ine[:2] in placers:
            by_province.setdefault(ine[:2], []).append((ine, geometry))
    os.makedirs(outdir, exist_ok=True)
    total = 0
    for code in sorted(by_province):
        place = placers[code]
        lon0 = -15.5 if code in CANARIES else -3.5
        drawn = {}

        def arc_of(index):
            i = index if index >= 0 else ~index
            if i not in drawn:
                line = [place(*lcc(lon, lat, lon0)) for lon, lat in arcs[i]]
                drawn[i] = dp(line, 0.06) if len(line) > 2 else line
            return drawn[i] if index >= 0 else drawn[i][::-1]

        out_paths = []
        for ine, geometry in sorted(by_province[code]):
            polygons = geometry['arcs'] if geometry['type'] == 'MultiPolygon' else [geometry['arcs']]
            rings = []
            for polygon in polygons:
                for ring_arcs in polygon:
                    ring = []
                    for index in ring_arcs:
                        line = arc_of(index)
                        ring += line[1:] if ring else line
                    rings.append(ring)
            biggest = max(rings, key=area)
            parts = []
            for ring in rings:
                if ring is not biggest and area(ring) < 0.02:
                    continue
                pts = []
                for x, y in ring[:-1] if ring[0] == ring[-1] else ring:
                    p = f'{x:.1f},{y:.1f}'
                    if not pts or pts[-1] != p:
                        pts.append(p)
                if len(pts) >= 3:
                    parts.append(f'M{" ".join(pts)}Z')
            if parts:
                out_paths.append(f'<path id="m-{ine}" data-ine="{ine}" d="{"".join(parts)}"/>')
        svg = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<!-- The municipalities of province {code} (INE codes), in the frame of spain-provinces.svg. Source: '
            'Instituto Geográfico Nacional (CC BY 4.0), through es-atlas 0.6.0. Projected, simplified and written by '
            'showcase/scripts/build-spain-map.py. -->\n'
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}">\n'
            f'<g id="es-municipalities" data-ine="{code}">\n' + '\n'.join(out_paths) + '\n</g>\n</svg>\n'
        )
        open(os.path.join(outdir, f'es-{code}.svg'), 'w', encoding='utf-8').write(svg)
        total += len(svg)
    print(f'{sum(len(v) for v in by_province.values())} municipalities in {len(by_province)} files, {total} bytes')


if __name__ == '__main__':
    placers, viewbox = main(sys.argv[1], sys.argv[2])
    if len(sys.argv) > 4:
        municipalities(sys.argv[3], sys.argv[4], placers, viewbox)

"""Rebuild the geographic navigation index from GeoNames and Natural Earth."""

import base64
import gzip
import json
import math
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import shapefile
from shapely import set_precision, union_all
from shapely.geometry import mapping, shape

root = Path(sys.argv[1])


def lines(name):
    for s in (root / name).read_text().splitlines():
        if s and not s.startswith("#"):
            yield s.split("\t")


countries = {
    r[0]: (r[2], r[4], float(r[6] or 0), int(r[7] or 0))
    for r in lines("countryInfo.txt")
    if len(r) > 8
}
regions = {r[0]: r[1] for r in lines("admin1CodesASCII.txt")}
admin2 = {r[3]: r[0].rsplit(".", 1)[0] for r in lines("admin2Codes.txt") if len(r) > 3}


def read(name):
    with zipfile.ZipFile(root / (name + ".zip")) as z, z.open(name + ".txt") as rows:
        for line in rows:
            r = line.decode().split("\t")
            if r[8] in countries and r[6] == "P":
                yield r


def pack(name, obj):
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
    raw = base64.b64encode(gzip.compress(data, mtime=0))
    Path(f"public/{name}.txt").write_bytes(raw)
    print(name, len(raw))


atlas = defaultdict(lambda: defaultdict(dict))
large = {
    cc
    for cc, (_, _, size, pop) in countries.items()
    if size >= 150000 or pop >= 35000000
} | {"GB", "DE", "ES", "FR", "JP", "CA", "AR", "US", "IN"}
large -= {"KR", "SG", "HK", "TW", "NL", "BE", "IL", "NP"}


def add(cc, key, n, y, x, pop, code=""):
    items = atlas[countries[cc][0]][
        regions[key] if cc in large and key in regions else ""
    ]
    if n not in items or items[n][0] < pop:
        items[n] = (pop, [n, round(float(y), 4), round(float(x), 4), code])


for r in read("cities500"):
    if r[7] in ["PPLX", "PPLH", "PPLQ", "PPLW"]:
        continue
    cc = r[8]
    key = cc + "." + r[10]
    if cc in large and key not in regions:
        continue
    add(cc, key, r[1], r[4], r[5], int(r[14]))
special = json.loads(Path("web/locations.json").read_text())
codes = {
    "madrid": "ES.29",
    "barcelona": "ES.56",
    "seville": "ES.51",
    "paris": "FR.11",
    "lyon": "FR.84",
    "marseille": "FR.93",
    "berlin": "DE.16",
    "frankfurt": "DE.05",
    "heidelberg": "DE.01",
    "tokyo": "JP.40",
    "osaka": "JP.32",
    "seoul": "KR.11",
    "dc": "US.DC",
}
for key, name, reg, y, x in [
    ("chi", "Chicago", "US.IL", 41.88, -87.63),
    ("sf", "San Francisco", "US.CA", 37.775, -122.42),
    ("la", "Los Angeles", "US.CA", 34.05, -118.25),
    ("ny", "New York City", "US.NY", 40.72, -74),
    ("mtl", "Montréal", "CA.10", 45.51, -73.57),
    ("ba", "Buenos Aires", "AR.07", -34.61, -58.4),
    ("lon", "Central London", "GB.ENG", 51.507, -0.12),
    ("bir", "Birmingham", "GB.ENG", 52.48, -1.9),
    ("lee", "Leeds", "GB.ENG", 53.8, -1.55),
    ("car", "Cardiff", "GB.WLS", 51.48, -3.18),
    ("bri", "Bristol", "GB.ENG", 51.45, -2.59),
    ("blr", "Bengaluru", "IN.19", 12.97, 77.59),
    ("mys", "Mysuru", "IN.19", 12.31, 76.65),
    ("mng", "Mangaluru", "IN.19", 12.88, 74.85),
    ("hub", "Hubballi–Dharwad", "IN.19", 15.36, 75.12),
    ("bel", "Belagavi", "IN.19", 15.85, 74.5),
    ("kal", "Kalaburagi", "IN.19", 17.33, 76.83),
]:
    codes[key] = reg
    special[key] = [name, countries[reg[:2]][0], y, x, ""]
for k, (n, iso, y, x, alias) in special.items():
    reg = codes[k]
    assert reg in regions, reg
    add(reg[:2], reg, n, y, x, 10**10, k)
for c in ["GB", "AR", "IN", "CA", "US", "DE", "FR", "ES", "JP", "KR"]:
    print(
        c,
        len(atlas[countries[c][0]]),
        {v for k, v in regions.items() if k.startswith(c + ".")}
        - set(atlas[countries[c][0]])
        if c in large
        else "",
    )
for iso in atlas:
    for key, r in atlas[iso].items():
        a = []
        for _, entry in sorted(r.values(), reverse=True):
            if not entry[3] and any(
                u[3] and math.hypot(entry[1] - u[1], entry[2] - u[2]) < 0.05 for u in a
            ):
                continue
            a.append(entry)
            if len(a) >= (28 if key else 70):
                break
        atlas[iso][key] = a
print(
    len(atlas),
    sum(map(len, atlas.values())),
    sum(len(a) for items in atlas.values() for a in items.values()),
)
pack("cities", atlas)
# Provide a searchable fallback when the globe has no matching geometry.
world = []
for iso, name, _, _ in countries.values():
    if iso in atlas:
        _, lat, lng, _ = next(iter(atlas[iso].values()))[0]
        world.append({"code": iso, "name": name.strip(), "center": [lng, lat]})
Path("web/countryIndex.json").write_text(
    json.dumps(world, ensure_ascii=False, indent=2) + "\n"
)


countryShapes = defaultdict(lambda: defaultdict(list))
for sr in shapefile.Reader(sys.argv[2]).iterShapeRecords():
    r = sr.record
    cc = r.iso_a2
    if cc not in large or cc not in countries:
        continue
    key = r.gn_a1_code
    if key not in regions:
        key = admin2.get(str(r.gn_id))
    if not key or not key.startswith(cc + ".") or key not in regions:
        continue
    if regions[key] not in atlas[countries[cc][0]]:
        continue
    geom = shape(sr.shape.__geo_interface__)
    if not geom.is_valid:
        geom = geom.buffer(0)
    countryShapes[countries[cc][0]][regions[key]].append(geom.simplify(0.025))
for iso, gg in countryShapes.items():
    for k, shapes in gg.items():
        geom = union_all(shapes).simplify(0.043)
        geom = set_precision(geom, 0.001)
        gg[k] = mapping(geom)
    if iso in ["826", "840", "032", "250", "124", "724", "276", "392", "356"]:
        print(iso, len(gg), set(atlas[iso]) - set(gg))
pack("outlines", countryShapes)
near = defaultdict(dict)
for cc in ("US", "AR", "CA", "GB", "IN", "ES", "DE", "FR", "JP", "KR"):
    group = [(k, v) for k, v in special.items() if codes[k][:2] == cc]
    for r in read(cc):
        if r[7] not in ["PPLX", "PPL", "PPLA3", "PPLA4"]:
            continue
        y, x = float(r[4]), float(r[5])
        for k, (name, iso, a, b, _) in group:
            if abs(y - a) > 0.29:
                continue
            d = 111.195 * math.hypot(y - a, (x - b) * math.cos(math.radians(a)))
            if d > (
                8
                if k == "heidelberg"
                else 26
                if k in ["la", "ny", "chi", "tokyo", "berlin", "blr", "lon"]
                else 14
            ):
                continue
            if name == r[1]:
                continue
            if r[1] not in near[k] or near[k][r[1]][0] > d:
                near[k][r[1]] = (d, [r[1], round(y, 5), round(x, 5), ""])
near = {k: [v for _, v in sorted(r.values())[:390]] for k, r in near.items()}
print({k: len(v) for k, v in near.items()})
pack("cityareas", near)

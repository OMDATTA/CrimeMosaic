"""Validate private area totals and boundaries without echoing individual rows."""
import csv
import json
import math
import sys
from datetime import date
from pathlib import Path


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check(counts, geo):
    require(geo["type"] == "FeatureCollection" and geo["features"], "Expected features")
    ids = set()
    for f in geo["features"]:
        code = f["properties"]["area_id"]
        require(isinstance(code, str) and code.strip() and code not in ids, "Invalid or duplicate area_id")
        ids.add(code)
        g = f["geometry"]
        require(g["type"] in ("Polygon", "MultiPolygon"), "Area polygons required")
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        require(polys, "Empty geometry")
        for poly in polys:
            require(poly, "Empty polygon")
            for ring in poly:
                require(len(ring) >= 4 and ring[0] == ring[-1], "Invalid ring")
                for x, y in ring:
                    require(math.isfinite(x) and math.isfinite(y) and
                            -180 <= x <= 180 and -90 <= y <= 90, "Expected WGS84 longitude, latitude")
    reader = csv.DictReader(counts)
    require(reader.fieldnames == ["area_id", "month", "category", "count"], "Use template columns")
    keys, used = set(), set()
    for row in reader:
        code, month, category, n = row["area_id"], row["month"], row["category"], row["count"]
        require(None not in row and code in ids and category and category.strip(), "Invalid category or join")
        require(n and n.isascii() and n.isdecimal(), "Expected nonnegative count")
        require(date.fromisoformat(month + "-01").isoformat()[:7] == month, "Expected YYYY-MM")
        key = (code, month, category.strip().casefold())
        require(key not in keys, "Duplicate area/month/category")
        keys.add(key)
        used.add(code)
    require(keys, "No counts supplied")
    return {"groups": len(keys), "matched": len(used), "unused_boundaries": len(ids-used)}


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8-sig", newline="") as counts:
        print(check(counts, json.loads(Path(sys.argv[2]).read_text(encoding="utf-8-sig"))))

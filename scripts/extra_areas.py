"""Reduce the display precision and bundle only the relevant outlines."""

import json, sys
from pathlib import Path
from shapely.geometry import shape, box, Point
from shapely.affinity import scale
import math

for key in ["blr", "ny", "la", "bri"]:
    path = Path(sys.argv[1]) / ("bw" if key == "blr" else key + ".geojson")
    areas = []
    for row in json.loads(path.read_text())["features"]:
        f = row["properties"]
        g = shape(row["geometry"]).buffer(0)
        if key == "la":
            g = g.intersection(box(-118.7, 33.65, -118.13, 34.36))
        if key == "bri":
            g = g.intersection(
                scale(
                    Point(-2.59, 51.45).buffer(1609.344 / 111195, quad_segs=64),
                    xfact=1 / math.cos(math.radians(51.45)),
                )
            )
        if g.is_empty:
            continue
        geom = g.simplify(0.00032 if key in ["blr", "bri"] else 0.00065)
        pt = geom.representative_point()
        name = f.get("neighbourhood") or f["KGISWardName"] + " · " + f["KGISWardNo"]
        if key == "ny":
            name += ", " + f["neighbourhood_group"]
        rings = [
            [[round(y, 5), round(x, 5)] for x, y in ring.coords]
            for part in getattr(geom, "geoms", [geom])
            if part.geom_type == "Polygon"
            for ring in [part.exterior, *part.interiors]
        ]
        if rings:
            areas.append([name, [round(pt.y, 5), round(pt.x, 5)], rings])
    merged = {}
    for a in areas:
        if a[0] in merged:
            merged[a[0]][2].extend(a[2])
        else:
            merged[a[0]] = a
    areas = list(merged.values())
    print(key, len(areas), len(set(a[0] for a in areas)))
    Path("public/data/" + key + "-areas.json").write_text(
        json.dumps(areas, separators=(",", ":"))
    )

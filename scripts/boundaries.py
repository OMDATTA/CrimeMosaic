"""Generalise Chicago community outlines for map context only."""

import json
import sys
from pathlib import Path

from shapely.geometry import shape

data = json.loads(Path(sys.argv[1]).read_text())
areas = []
for f in data["features"]:
    geo = shape(f["geometry"]).simplify(0.0008)
    point = geo.representative_point()
    areas.append(
        [
            f["properties"]["community"].title(),
            [round(point.y, 4), round(point.x, 4)],
            [
                [[round(y, 4), round(x, 4)] for x, y in poly.exterior.coords]
                for poly in getattr(geo, "geoms", [geo])
            ],
        ]
    )
Path("public/data/areas.json").write_text(json.dumps(areas, separators=(",", ":")))

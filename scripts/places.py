"""Prepare local contextual boundaries. Run with a directory of city.geojson files."""

from pathlib import Path
import json, sys
from shapely.geometry import shape, box

for city in ("sf", "ba", "lon", "mtl"):
    features = json.loads((Path(sys.argv[1]) / f"{city}.geojson").read_text())[
        "features"
    ]
    out = []
    for feature in features:
        geom = shape(feature["geometry"])
        if city == "lon":
            geom = geom.intersection(box(-0.175, 51.47, -0.065, 51.54))
            if geom.is_empty:
                continue
        geom = geom.simplify(0.00018 if city == "lon" else 0.00045)
        label = geom.representative_point()
        rings = [
            [[round(y, 5), round(x, 5)] for x, y in ring.coords]
            for part in getattr(geom, "geoms", [geom])
            if part.geom_type == "Polygon"
            for ring in [part.exterior, *part.interiors]
        ]
        out.append(
            [
                feature["properties"]["neighbourhood"],
                [round(label.y, 5), round(label.x, 5)],
                rings,
            ]
        )
    print(city, len(out))
    Path(f"public/data/{city}-areas.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    )

"""Build small SVG paths from geoBoundaries ADM1 outlines in geographic degrees."""

import json, math, sys
from pathlib import Path
from shapely.geometry import shape

aliases = {
    "Entre Rios": "Entre Ríos",
    "La Roja": "La Rioja",
    "Tierra del Fuego": "Tierra del Fuego, Antártida e Islas del Atlántico Sur",
}
out = {}
for code in ["CAN", "ARG"]:
    parts = []
    for f in json.loads((Path(sys.argv[1]) / (code + ".geojson")).read_text())[
        "features"
    ]:
        name = f["properties"]["shapeName"]
        g = shape(f["geometry"])
        paths = []
        for poly in getattr(g, "geoms", [g]):
            if poly.area < (0.06 if code == "CAN" else 0.006):
                continue
            poly = poly.simplify(0.2 if code == "CAN" else 0.065)
            paths.append(
                "M"
                + " ".join(f"{x:.2f},{-y:.2f}" for x, y in poly.exterior.coords)
                + "Z"
            )
        assert paths
        parts.append([aliases.get(name, name), "".join(paths)])
    out[code] = parts
Path("web/provinces.json").write_text(
    json.dumps(out, ensure_ascii=False, separators=(",", ":"))
)

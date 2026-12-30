"""Clip borough display to the one-mile Police.uk search disk after places.py."""
import json
import math
from pathlib import Path
from shapely.geometry import Point, Polygon
from shapely.affinity import scale

path = Path("public/data/lon-areas.json")
radius = 1609.344 / 111195
disk = scale(Point(-0.12, 51.507).buffer(radius, quad_segs=64),
             xfact=1 / math.cos(math.radians(51.507)))
out = []
for name, _, rings in json.loads(path.read_text()):
    region = Polygon()
    for ring in rings:
        region = region.symmetric_difference(Polygon([(x, y) for y, x in ring]).buffer(0))
    clip = region.intersection(disk)
    if clip.is_empty:
        continue
    label = clip.representative_point()
    parts = [
        [[round(y, 5), round(x, 5)] for x, y in ring.coords]
        for poly in getattr(clip, "geoms", [clip]) if poly.geom_type == "Polygon"
        for ring in [poly.exterior, *poly.interiors]
    ]
    out.append([name, [round(label.y, 5), round(label.x, 5)], parts])
path.write_text(json.dumps(out, separators=(",", ":")))

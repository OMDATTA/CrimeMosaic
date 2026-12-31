"""Download public annual community statistics from Chicago. No file imports."""

from pathlib import Path
import json
from urllib.parse import urlencode
from urllib.request import urlopen

url = "https://data.cityofchicago.org/resource/ijzp-q8t2.json?" + urlencode(
    {
        "$select": "year,community_area,count(*) as total",
        "$where": "year between 2001 and 2025",
        "$group": "year,community_area",
        "$order": "year,community_area",
        "$limit": "5000",
    }
)
with urlopen(url, timeout=240) as r:
    rows = json.load(r)
assert 0 < len(rows) < 5000
areas = json.loads(Path("public/data/areas.json").read_text())
years = {}
for r in rows:
    y = str(r["year"])
    code = int(r.get("community_area") or 0)
    n = int(r["total"])
    item = years.setdefault(y, dict(total=0, unassigned=0, areas={}))
    item["total"] += n
    if not 1 <= code <= 77:
        item["unassigned"] += n
    elif n >= 5:
        item["areas"][areas[code - 1][0]] = n
assert len(years) == 25
print(len(rows), sum(r["total"] for r in years.values()))
Path("web/communities.json").write_text(json.dumps(years, separators=(",", ":")))

"""Public data adapters. Discard individual locations after monthly aggregation."""

import csv
import io
import json
import math
from collections import Counter
from datetime import date
from urllib.parse import urlencode

CITIES = {
    "chi": (
        "data.cityofchicago.org",
        "ijzp-q8t2",
        "date",
        "primary_type",
        0.01,
        0.013,
        (41.6, 42.1, -87.96, -87.48),
    ),
    "sf": (
        "data.sfgov.org",
        "wg3w-h783",
        "incident_date",
        "incident_category",
        0.006,
        0.008,
        (37.7, 37.84, -122.53, -122.35),
    ),
    "lon": ("data.police.uk", "", "", "", 0.003, 0.005, (51.48, 51.53, -0.16, -0.08)),
}


def url(city, month):
    host, table, field, kind, *_ = CITIES[city]
    if city == "lon":
        return f"https://{host}/api/crimes-street/all-crime?lat=51.507&lng=-0.12&date={month}"
    first = date.fromisoformat(month + "-01")
    end = date(first.year + int(first.month == 12), first.month % 12 + 1, 1)
    return f"https://{host}/resource/{table}.csv?" + urlencode(
        {
            "$select": f"{field},{kind},latitude,longitude",
            "$where": f"{field} >= '{first}' AND {field} < '{end}' AND latitude IS NOT NULL",
            "$limit": "50000",
        }
    )


def aggregate(city, month, raw):
    _, _, field, kind, dy, dx, (south, north, west, east) = CITIES[city]
    records = json.loads(raw) if city == "lon" else csv.DictReader(io.StringIO(raw))
    counts = Counter()
    total = 0
    for row in records:
        total += 1
        try:
            point = row["location"] if city == "lon" else row
            y, x = float(point["latitude"]), float(point["longitude"])
            if not (south <= y <= north and west <= x <= east):
                continue
            if row[field or "month"][:7] != month:
                continue
            label = (
                (row[kind or "category"] or "Other").replace("-", " ").strip().title()
            )
            counts[(month, math.floor(y / dy), math.floor(x / dx), label)] += 1
        except (ValueError, KeyError, TypeError):
            continue
    if total >= 50000 or not counts:
        raise ValueError("Incomplete or unavailable month")
    return [[*k, v] for k, v in sorted(counts.items())], total - sum(counts.values())

"""Build small, reproducible compressed monthly aggregates. No incident IDs."""

import argparse
import base64
import gzip
import json
from pathlib import Path

import httpx

from mosaic.sources import CITIES, aggregate, url


def build(city, months, cache=None):
    rows = []
    excluded = 0
    for m in months:
        if cache:
            raw = (cache / (city + str(int(m[-2:])))).read_text()
        else:
            res = httpx.get(url(city, m), timeout=150)
            res.raise_for_status()
            raw = res.text
        data, miss = aggregate(city, m, raw)
        print(city, m, sum(r[4] for r in data), miss)
        rows.extend(data)
        excluded += miss
    dy, dx = CITIES[city][4:6]
    payload = {"rows": rows, "dy": dy, "dx": dx, "excluded": excluded}
    return base64.b64encode(
        gzip.compress(json.dumps(payload, separators=(",", ":")).encode(), mtime=0)
    ).decode()


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument(
        "--cache",
        type=Path,
        help="Local May/June and Chicago Jan–Apr 2024 source files, named chi1, chi2, …, sf5, lon6",
    )
    opts = arg.parse_args()
    for city in CITIES:
        months = [f"2024-{i:02d}" for i in range(1 if city == "chi" else 5, 7)]
        Path(f"public/data/{city}.txt").write_text(build(city, months, opts.cache))

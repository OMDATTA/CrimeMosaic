"""Fetch de-identified monthly cell counts directly from public publishers."""

import base64
import gzip
import hashlib
import json
import sys
import time
from pathlib import Path
from urllib.request import urlopen

from mosaic.sources import CITIES, aggregate


def build(city, cache):
    host, table, date, label, dy, dx, bounds = CITIES[city]
    if not table:
        raise ValueError("Socrata archives only")
    cache.mkdir(parents=True, exist_ok=True)
    series = []
    for year in range(2023, 2026):
        for month in range(1, 13):
            period = f"{year}-{month:02}"
            p = cache / f"{city}-{period}.json"
            if not p.exists():
                from mosaic.sources import url

                for attempt in range(3):
                    try:
                        with urlopen(url(city, period), timeout=120) as r:
                            data = r.read().decode()
                        rows, excluded = aggregate(city, period, data)
                        from collections import Counter

                        c = Counter()
                        for _, i, j, cat, n in rows:
                            c[i, j] += n
                        obj = dict(
                            period=period,
                            total=sum(c.values()),
                            excluded=excluded,
                            cells=[
                                [i, j, n] for (i, j), n in sorted(c.items()) if n >= 5
                            ],
                        )
                        p.write_text(json.dumps(obj))
                        break
                    except Exception as e:
                        print(period, e, flush=True)
                        if attempt == 2:
                            raise
                        time.sleep(3)
            series.append(json.loads(p.read_text()))
            print(city, period, series[-1]["total"], flush=True)
    out = dict(
        series=series, dy=dy, dx=dx, source=f"https://{host}/d/{table}", city=city
    )
    raw = json.dumps(out, separators=(",", ":")).encode()
    out["version"] = hashlib.sha256(raw).hexdigest()
    Path("public/" + city + "-history.txt").write_bytes(
        base64.b64encode(
            gzip.compress(json.dumps(out, separators=(",", ":")).encode(), mtime=0)
        )
    )


if __name__ == "__main__":
    build(sys.argv[1], Path(sys.argv[2]))

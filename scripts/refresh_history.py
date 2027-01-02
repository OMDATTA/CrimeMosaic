"""Stage post-study monthly aggregates. Never rewrite the research baseline."""
from collections import Counter
from datetime import date, datetime, timezone
import json
from pathlib import Path
from urllib.request import urlopen

from mosaic.sources import aggregate, url


def periods(today):
    # Leave one complete month for reporting delays.
    for year in range(2026, today.year + 1):
        for month in range(1, 13):
            if (today.year - year) * 12 + today.month - month >= 2:
                yield f"{year:04}-{month:02}"


def summarize(city, period, raw):
    rows, excluded = aggregate(city, period, raw)
    counts = Counter()
    for _, i, j, _, n in rows:
        counts[i, j] += n
    cells = [[i, j, n] for (i, j), n in sorted(counts.items()) if n >= 5]
    if not cells:
        raise ValueError(f"No reportable cells for {city} {period}")
    return dict(period=period, excluded=excluded, cells=cells)


def stage(today, destination, fetch):
    release = {"retrieved": today.isoformat()}
    months = list(periods(today))
    if not months:
        raise ValueError("No complete post-study months to fetch")
    for city in ("chi", "sf"):
        release[city] = [
            summarize(city, m, fetch(url(city, m))) for m in months
        ]
    # A failed source must never leave a half-updated release.
    destination.parent.mkdir(parents=True, exist_ok=True)
    tmp = destination.with_suffix(".tmp")
    tmp.write_text(json.dumps(release, separators=(",", ":")) + "\n")
    tmp.replace(destination)


def download(endpoint):
    with urlopen(endpoint, timeout=90) as response:
        return response.read().decode("utf-8-sig")


if __name__ == "__main__":
    stage(datetime.now(timezone.utc).date(), Path("candidate/history-updates.json"), download)

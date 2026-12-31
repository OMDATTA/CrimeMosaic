"""Walk-forward density model selection using only prior monthly grids."""

import base64
import gzip
import json
from itertools import product
from pathlib import Path
from statistics import mean

import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.metrics import silhouette_score


def measure(s, dy, dx):
    cells = np.array(s["cells"])
    lat = (cells[:, 0] + 0.5) * dy
    xy = 111195 * np.column_stack(
        (lat, (cells[:, 1] + 0.5) * dx * np.cos(np.radians(lat.mean())))
    )
    reports = cells[:, 2]
    trials = {}
    for radius, m in product(
        [round(111195 * dy * f / 100) * 100 for f in (1.1, 1.6, 2.1)], [3, 4, 5]
    ):
        ids = DBSCAN(eps=radius, min_samples=m).fit_predict(xy)
        mask = ids >= 0
        coverage = float(reports[mask].sum() / reports.sum())
        count = len(set(ids[mask]))
        quality = (
            float(silhouette_score(xy[mask], ids[mask]))
            if 1 < count < mask.sum()
            else None
        )
        trials[radius, m] = dict(
            groups=count,
            coverage=coverage,
            silhouette=quality,
            score=0 if quality is None else (1 + quality) * coverage / 2,
        )
    return trials


def evaluate(city):
    data = json.loads(
        gzip.decompress(
            base64.b64decode(Path("public/" + city + "-history.txt").read_bytes())
        )
    )
    scores = []
    tests = []
    for s in data["series"]:
        if len(scores) >= 12:
            best = max(
                scores[-1], key=lambda k: mean(r[k]["score"] for r in scores[-12:])
            )
        trials = measure(s, data["dy"], data["dx"])
        if len(scores) >= 12:
            tests.append(
                dict(
                    period=s["period"], radius=best[0], minimum=best[1], **trials[best]
                )
            )
        scores.append(trials)
    return dict(version=data["version"], tests=tests)


if __name__ == "__main__":
    Path("public/rolling.json").write_text(
        json.dumps(
            {city: evaluate(city) for city in ("chi", "sf")},
            allow_nan=False,
            separators=(",", ":"),
        )
    )

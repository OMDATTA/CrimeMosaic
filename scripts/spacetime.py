"""Compare the same current cells under single-period and two-period density rules."""

import base64
import gzip
import json
from pathlib import Path
from statistics import median

import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.metrics import adjusted_rand_score


def compare(city):
    d = json.loads(
        gzip.decompress(
            base64.b64decode(Path(f"public/{city}-history.txt").read_bytes())
        )
    )
    tests = json.loads(Path("public/rolling.json").read_text())[city]
    assert tests["version"] == d["version"]
    rows = []
    for pos, result in enumerate(tests["tests"], 12):
        curr = d["series"][pos]["cells"]
        prev = d["series"][pos - 1]["cells"]
        y, x, w = np.array(curr + prev).T
        lat = (y + 0.5) * d["dy"]
        coords = (
            np.column_stack(
                [lat, (x + 0.5) * d["dx"] * np.cos(np.radians(lat[: len(curr)].mean()))]
            )
            * 111195
        )

        def group(points):
            return DBSCAN(
                eps=result["radius"], min_samples=result["minimum"]
            ).fit_predict(points)[: len(curr)]

        a = group(coords[: len(curr)])
        b = group(coords)
        weight = w[: len(curr)]

        def coverage(labels):
            return float(weight[labels >= 0].sum() / weight.sum())

        rows.append(
            [
                result["period"],
                coverage(a),
                coverage(b),
                float(adjusted_rand_score(a, b)),
                len(set(a) - {-1}),
                len(set(b) - {-1}),
            ]
        )
    return rows


if __name__ == "__main__":
    for city in ("chi", "sf"):
        rows = compare(city)
        print(
            city,
            [round(median(c), 4) for c in list(zip(*rows))[1:]],
            sum(r[-1] < r[-2] for r in rows),
        )

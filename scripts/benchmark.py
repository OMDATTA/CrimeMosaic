"""Spatial model comparison on the final published period in each archive."""

import base64
import gzip
import json
import math
import warnings
from pathlib import Path
from time import perf_counter

import numpy as np
from hdbscan.validity import validity_index
from sklearn.cluster import DBSCAN, HDBSCAN, OPTICS, KMeans
from sklearn.metrics import (
    adjusted_rand_score,
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.mixture import GaussianMixture

from scripts.calibrate import read


def score(x, y, w):
    m = y >= 0
    labels = y[m]
    n = len(set(labels))
    result = dict(
        groups=n, noise=int(w[~m].sum()), coverage=float(w[m].sum() / w.sum())
    )
    if 1 < n < len(labels):
        for name, f in [
            ("sil", silhouette_score),
            ("db", davies_bouldin_score),
            ("ch", calinski_harabasz_score),
        ]:
            result[name] = float(f(x[m], labels))
        if min(np.bincount(labels)) > 1:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)
                v = validity_index(x, y.astype(int))
                if math.isfinite(v):
                    result["dbcv"] = float(v)
    return result


def run(city, p):
    grid = read(city)[0][-1]
    rows = [[a, b, v] for (a, b), v in grid.items() if v >= p["floor"]]
    y, x, w = np.array(rows).T
    xy = (
        np.column_stack(
            [(x - x.mean()) * math.cos(math.radians(y.mean())), y - y.mean()]
        )
        * 111195
    )
    choices = []
    for k in range(2, min(13, len(rows))):
        km = KMeans(k, n_init=10, random_state=42).fit(xy, sample_weight=w)
        choices.append([k, silhouette_score(xy, km.labels_), km.inertia_])
    k = max(choices, key=lambda a: a[1])[0]
    data = json.loads(
        gzip.decompress(base64.b64decode(Path(f"public/data/{city}.txt").read_bytes()))
    )
    results = []
    for minimum in sorted({3, 5, p["minimum"]}):
        for name, make in [
            ("DBSCAN", lambda: DBSCAN(eps=p["radius"], min_samples=minimum)),
            (
                "HDBSCAN",
                lambda: HDBSCAN(
                    copy=True, min_cluster_size=minimum, min_samples=minimum
                ),
            ),
            ("OPTICS", lambda: OPTICS(min_samples=minimum)),
            ("Gaussian mixture", lambda: GaussianMixture(k, n_init=3, random_state=42)),
            ("K-Means++", lambda: KMeans(k, n_init=10, random_state=42)),
        ]:
            if name in ["Gaussian mixture", "K-Means++"] and minimum != p["minimum"]:
                continue

            def fit(ix):
                model = make()
                if name == "K-Means++":
                    return model.fit(xy[ix], sample_weight=w[ix]).labels_
                return model.fit_predict(xy[ix])

            start = perf_counter()
            labels = fit(slice(None))
            elapsed = 1000 * (perf_counter() - start)
            ari = []
            for j in range(3):
                keep = np.arange(len(rows)) % 10 != j
                ari.append(adjusted_rand_score(labels[keep], fit(keep)))
            results.append(
                dict(
                    model=name,
                    minimum=minimum,
                    labels=labels.tolist(),
                    ms=elapsed,
                    ari=float(np.mean(ari)),
                    **score(xy, labels, w),
                )
            )
    print(city, len(rows), flush=True)
    return dict(
        period=max(r[0] for r in data["rows"]),
        floor=p["floor"],
        radius=p["radius"],
        minimum=p["minimum"],
        cells=rows,
        results=results,
        k=k,
        choices=choices,
    )


if __name__ == "__main__":
    out = {
        city: run(city, p)
        for city, p in json.loads(Path("web/profiles.json").read_text()).items()
    }
    Path("public/benchmark.txt").write_bytes(
        base64.b64encode(
            gzip.compress(
                json.dumps(out, allow_nan=False, separators=(",", ":")).encode(),
                mtime=0,
            )
        )
    )

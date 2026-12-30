"""Offline Chicago benchmark. Cells are observations, never individual people."""

import base64
import gzip
import json
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.cluster import DBSCAN, HDBSCAN, OPTICS, MiniBatchKMeans
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    silhouette_score,
)
from sklearn.metrics.pairwise import euclidean_distances


def score(labels, X):
    keep = labels >= 0
    out = {"clusters": len(set(labels[keep])), "noise_cells": int(sum(~keep))}
    if 1 < out["clusters"] < sum(keep):
        for key, fn in [
            ("silhouette", silhouette_score),
            ("davies_bouldin", davies_bouldin_score),
            ("calinski_harabasz", calinski_harabasz_score),
        ]:
            out[key] = round(float(fn(X[keep], labels[keep])), 3)
    return out


def study():
    data = json.loads(
        gzip.decompress(base64.b64decode(Path("public/data/chi.txt").read_bytes()))
    )
    counts = Counter()
    for month, i, j, category, n in data["rows"]:
        counts[month, i, j] += n
    months = sorted({m for m, i, j in counts})
    cells = sorted({(i, j) for m, i, j in counts})
    matrix = np.array([[counts[m, i, j] for i, j in cells] for m in months])
    # Predict all city totals in Apr–Jun, always training on strictly older months.
    totals = matrix.sum(axis=1)
    errors = {}
    for name, rule in [
        ("previous_month", lambda a: a[-1]),
        ("trailing_3", lambda a: a[-3:].mean()),
    ]:
        residual = np.array(
            [rule(totals[:i]) - totals[i] for i in range(3, len(totals))]
        )
        errors[name] = {
            "mae": round(float(abs(residual).mean()), 2),
            "rmse": round(float(np.mean(residual**2) ** 0.5), 2),
        }
    xy = (np.array(cells) + 0.5) * [data["dy"], data["dx"]]
    xy = (xy - xy.mean(axis=0)) * [111195, 111195 * np.cos(np.deg2rad(xy[:, 0].mean()))]
    X = xy[matrix[-1] >= 15]
    methods = {
        "MiniBatch K-Means": MiniBatchKMeans(n_clusters=5, random_state=19, n_init=10),
        "HDBSCAN": HDBSCAN(min_cluster_size=8),
        "OPTICS": OPTICS(min_samples=5),
    }
    for r in (1200, 1600, 2000):
        methods["DBSCAN " + str(r) + " m"] = DBSCAN(eps=r, min_samples=4)
    metrics = {name: score(model.fit_predict(X), X) for name, model in methods.items()}
    # Space-time neighbourhood = both geographic and temporal tests pass.
    t, idx = np.where(matrix >= 35)
    metric = np.maximum(
        euclidean_distances(xy[idx]) / 1600, abs(t[:, None] - t[None, :])
    )
    st = DBSCAN(metric="precomputed", eps=1, min_samples=5).fit_predict(metric)
    # Moran statistic on June observed cells with a binary 1.6 km neighbour matrix.
    pts = xy[matrix[-1] > 0]
    w = (euclidean_distances(pts) <= 1600).astype(float)
    np.fill_diagonal(w, 0)
    v = matrix[-1, matrix[-1] > 0].astype(float)
    v -= v.mean()

    def moran(x):
        return len(x) / w.sum() * ((x @ w @ x) / (x @ x))

    observed = moran(v)
    rng = np.random.default_rng(19)
    p = (1 + sum(moran(rng.permutation(v)) >= observed for _ in range(199))) / 200
    return {
        "period": months[-1],
        "totals": totals.tolist(),
        "cells": len(X),
        "spatial": metrics,
        "space_time": {
            "months": months,
            "clusters": len(set(st[st >= 0])),
            "noise": int(sum(st < 0)),
        },
        "moran_i": round(float(observed), 3),
        "permutation_p": float(p),
        "backtest": errors,
    }


if __name__ == "__main__":
    summary = study()
    Path("web/study.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary))

"""Deterministic city-scale clustering of aggregate grid centres in local metres."""

import math
import random
from collections import defaultdict, deque
from time import perf_counter

from pydantic import BaseModel, Field, model_validator


class Cell(BaseModel):
    lat: float = Field(ge=-85, le=85)
    lng: float = Field(ge=-180, le=180)
    count: int = Field(ge=5, le=100000000, strict=True)


class Analysis(BaseModel):
    current: list[Cell] = Field(min_length=1, max_length=1200)
    previous: list[Cell] = Field(default_factory=list, max_length=1200)
    radius: int = Field(default=1600, ge=100, le=10000)
    minimum: int = Field(default=4, ge=2, le=30)
    match_distance: int = Field(default=3200, ge=100, le=20000)
    k: int = Field(default=5, ge=2, le=12)

    @model_validator(mode="after")
    def validate_grid(self):
        for period in (self.current, self.previous):
            if len({(p.lat, p.lng) for p in period}) != len(period):
                raise ValueError("Repeated grid centre")
            period.sort(key=lambda p: (p.lat, p.lng))
        allpoints = self.current + self.previous
        for v in ([p.lat for p in allpoints], [p.lng for p in allpoints]):
            if max(v) - min(v) > 2:
                raise ValueError("Select one city within a two-degree extent")
        return self


def dbscan(points, radius, minimum):
    # Spatial hash restricts neighbour search to adjacent boxes.
    buckets = defaultdict(list)
    for i, (x, y) in enumerate(points):
        buckets[(x // radius, y // radius)].append(i)

    def near(i):
        x, y = points[i]
        return [
            j
            for a in (-1, 0, 1)
            for b in (-1, 0, 1)
            for j in buckets.get((x // radius + a, y // radius + b), ())
            if (x-points[j][0])**2 + (y-points[j][1])**2 <= radius**2
        ]

    assigned = [-2] * len(points)
    label = 0
    for i in range(len(points)):
        if assigned[i] != -2:
            continue
        around = near(i)
        if len(around) < minimum:
            assigned[i] = -1
            continue
        assigned[i] = label
        q = deque(around)
        seen = set(around)
        while q:
            j = q.popleft()
            if assigned[j] == -1:
                assigned[j] = label
            if assigned[j] != -2:
                continue
            assigned[j] = label
            neighbours = near(j)
            if len(neighbours) >= minimum:
                for z in neighbours:
                    if z not in seen:
                        seen.add(z)
                        q.append(z)
        label += 1
    return assigned


def centroid(indices, pts, weights):
    mass = sum(weights[j] for j in indices)
    return tuple(
        sum(weights[j] * pts[j][axis] for j in indices) / mass for axis in (0, 1)
    )


def kmeans(pts, weights, k):
    # Preserve the old initialization as a candidate. Select by weighted SSE.
    heavy = max(range(len(pts)), key=weights.__getitem__)
    middle = centroid(range(len(pts)), pts, weights)
    central = min(range(len(pts)), key=lambda i: math.dist(pts[i], middle))
    def loss(labels):
        groups = defaultdict(list)
        for i, label in enumerate(labels):
            groups[label].append(i)
        centers = {j: centroid(group, pts, weights) for j, group in groups.items()}
        return sum(w * math.dist(p, centers[j]) ** 2 for p, j, w in zip(pts, labels, weights))
    return min((_fit(pts, weights, k, seed) for seed in dict.fromkeys([heavy, central])), key=loss)


def _fit(pts, weights, k, seed):
    centers = [pts[seed]]
    while len(centers) < min(k, len(pts)):
        centers.append(max(pts, key=lambda p: min(math.dist(p, c) for c in centers)))
    last = []
    for _ in range(50):
        labels = [
            min(range(len(centers)), key=lambda i: math.dist(p, centers[i]))
            for p in pts
        ]
        if labels == last:
            break
        last = labels
        groups = defaultdict(list)
        for i, l in enumerate(labels):
            groups[l].append(i)
        centers = [centroid(group, pts, weights) for _, group in sorted(groups.items())]
    return labels


def analyze(a, models=("dbscan", "kmeans")):
    lat0 = sum(p.lat for p in a.current) / len(a.current)
    sx = 111195 * math.cos(math.radians(lat0))
    sy = 111195

    def run(data, model):
        if not data:
            return [], [], None
        pts = [(p.lng * sx, p.lat * sy) for p in data]
        weights = [p.count for p in data]
        labels = (
            dbscan(pts, a.radius, a.minimum)
            if model == "dbscan"
            else kmeans(pts, weights, a.k)
        )
        groups = defaultdict(list)
        for i, l in enumerate(labels):
            if l >= 0:
                groups[l].append(i)
        zones = []
        for l, ids in groups.items():
            x, y = centroid(ids, pts, weights)
            zones.append(
                {
                    "id": l,
                    "cells": len(ids),
                    "count": sum(weights[i] for i in ids),
                    "lat": y / sy,
                    "lng": x / sx,
                }
            )
        # Fixed-seed sample of up to 100 query cells, all assigned neighbours.
        scores = []
        if 1 < len(groups) < sum(map(len, groups.values())):
            assigned = [i for ids in groups.values() for i in ids]
            for i in random.Random(42).sample(assigned, min(100, len(assigned))):
                l = labels[i]
                if l < 0:
                    continue
                if len(groups[l]) == 1:
                    scores.append(0)
                    continue
                d = {
                    key: sum(math.dist(pts[i], pts[j]) for j in ids)
                    / (len(ids) - (key == l))
                    for key, ids in groups.items()
                }
                inside = d.pop(l)
                other = min(d.values())
                scores.append((other - inside) / max(other, inside))
        return zones, labels, round(sum(scores) / len(scores), 3) if scores else None

    report = {}
    for model in models:
        start = perf_counter()
        zones, labels, sil = run(a.current, model)
        before, _, _ = run(a.previous, model)
        matches = []
        for i, z in enumerate(zones):
            for j, b in enumerate(before):
                dx = (z["lng"] - b["lng"]) * sx
                dy = (z["lat"] - b["lat"]) * sy
                distance = math.hypot(dx, dy)
                if distance <= a.match_distance:
                    matches.append((distance, i, j, dx, dy))
        used = set()
        for d, i, j, x, y in sorted(matches):
            if j in used or "prior" in zones[i]:
                continue
            used.add(j)
            zones[i].update(
                prior=before[j],
                metres=round(d),
                bearing=round(math.degrees(math.atan2(x, y))) % 360 if d >= 1 else None,
            )
        points = [dict(**p.model_dump(), label=l) for p, l in zip(a.current, labels)]
        report[model] = {
            "requested_k": a.k if model == "kmeans" else None,
            "effective_k": len(zones) if model == "kmeans" else None,
            "sample_size": min(100, sum(z["cells"] for z in zones)) if sil is not None else 0,
            "coverage": sum(z["count"] for z in zones) / sum(p.count for p in a.current),
            "zones": sorted(zones, key=lambda z: -z["count"]),
            "points": points,
            "noise": sum(p.count for p, l in zip(a.current, labels) if l < 0),
            "silhouette": sil,
            "unmatched_previous": len(before) - len(used),
            "ms": round(1000 * (perf_counter() - start), 2),
        }
    return report

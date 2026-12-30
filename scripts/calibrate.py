"""Tune city-specific DBSCAN profiles on earlier months and evaluate the last month once."""

import base64, gzip, json, math
from pathlib import Path
from collections import Counter, defaultdict
from statistics import mean
from mosaic.analysis import dbscan, analyze, Analysis


def read(city):
    d = json.loads(
        gzip.decompress(base64.b64decode(Path(f"public/data/{city}.txt").read_bytes()))
    )
    months = defaultdict(Counter)
    for month, i, j, _, n in d["rows"]:
        months[month][round((i + 0.5) * d["dy"], 6), round((j + 0.5) * d["dx"], 6)] += n
    return [
        dict((p, v) for p, v in sorted(months[m].items()) if v >= 5)
        for m in sorted(months)
    ], d["dy"]


def assess(data, floor, radius, minimum):
    rows = [dict(lat=y, lng=x, count=n) for (y, x), n in data.items() if n >= floor]
    if len(rows) < 2:
        return dict(score=0, clusters=0, silhouette=None, coverage=0, stability=0)
    a = Analysis(current=rows, radius=radius, minimum=minimum)
    result = analyze(a, ("dbscan",))["dbscan"]
    labels = [p["label"] for p in result["points"]]
    coverage = sum(z["count"] for z in result["zones"]) / sum(data.values())
    sx = 111195 * math.cos(math.radians(mean(p.lat for p in a.current)))
    xy = [(p.lng * sx, p.lat * 111195) for p in a.current]

    def pairs(values):
        return sum(n * (n - 1) // 2 for n in Counter(values).values())

    scores = []
    for phase in range(10):
        ids = [i for i in range(len(xy)) if i % 10 != phase]
        base = [labels[i] for i in ids]
        other = dbscan([xy[i] for i in ids], radius, minimum)
        common = pairs((i, j) for i, j in zip(base, other) if i >= 0 and j >= 0)
        union = (
            pairs(i for i in base if i >= 0)
            + pairs(i for i in other if i >= 0)
            - common
        )
        scores.append(common / max(1, union))
    mass = sum(z["count"] for z in result["zones"])
    diversity = 1 - sum((z["count"] / mass) ** 2 for z in result["zones"])
    stability = mean(scores)
    sil = result["silhouette"]
    score = (
        (0.30 * max(0, sil) + 0.25 * coverage + 0.25 * stability + 0.20 * diversity)
        if sil is not None
        else 0
    )
    return dict(
        score=round(score, 4),
        clusters=len(result["zones"]),
        silhouette=sil,
        coverage=round(coverage, 3),
        stability=round(stability, 3),
    )


def fit(city):
    months, dy = read(city)
    train = months[:-1]
    radii = sorted(
        {round(dy * 111195 * k / 100) * 100 for k in [1.08, 1.38, 1.65, 2.05, 2.35]}
    )
    trials = []
    for floor in (
        [10, 15, 20, 25, 30, 35, 40, 45, 50]
        if city == "blr"
        else [5, 10, 15, 25, 35, 50, 65, 80, 100]
    ):
        for radius in radii:
            for minimum in [3, 4, 5, 6]:
                args = (floor, radius, minimum)
                score = mean(assess(d, *args)["score"] for d in train)
                trials.append((score, args))
    score, args = max(trials, key=lambda x: x[0])
    floor, radius, minimum = args
    return dict(
        floor=floor,
        radius=radius,
        minimum=minimum,
        months=len(train),
        trials=len(trials),
        trainScore=round(score, 4),
        evaluation=assess(months[-1], *args),
        baseline=assess(months[-1], 35, 1600, 4),
    )


if __name__ == "__main__":
    out = {}
    for city in sorted(
        p.stem
        for p in Path("public/data").glob("*.txt")
        if p.stem not in ("series", "india", "regions")
    ):
        out[city] = fit(city)
        print(city, out[city], flush=True)
    Path("web/profiles.json").write_text(json.dumps(out, indent=2) + "\n")

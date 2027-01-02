"""Time holdout on visible monthly cells. No person or device data."""
import json
from collections import Counter
from pathlib import Path
from mosaic.analysis import Analysis, Cell, analyze


def score(data, radius=1600):
    months = sorted({row[0] for row in data["rows"]})
    for train, test in zip(months, months[1:]):
        counts = {m: Counter() for m in months}
        for month, i, j, _, n in data["rows"]:
            counts[month][i, j] += n
        points = [Cell(lat=(i+.5)*data["dy"], lng=(j+.5)*data["dx"], count=n)
                  for (i,j), n in counts[train].items()]
        report = analyze(Analysis(current=points, radius=radius))
        # Test whether the highest-mass zone recurs among next month's
        # highest-volume cells. Include previously unseen cells as misses.
        cutoff = sorted(counts[test].values(), reverse=True)[(len(counts[test])-1)//10]
        actual = {p for p, n in counts[test].items() if n >= cutoff}
        coords = {(p.lat, p.lng): ij for p, ij in zip(points, counts[train])}
        for model, result in report.items():
            zone = result["zones"][0]["id"] if result["zones"] else None
            selected = {coords[p["lat"], p["lng"]] for p in result["points"]
                        if p["label"] == zone}
            tp = len(selected & actual)
            yield dict(train=train, test=test, method=model, hits=tp,
                       extra=len(selected-actual), missed=len(actual-selected),
                       precision=round(tp/len(selected),3) if selected else None,
                       recall=round(tp/len(actual),3))


if __name__ == "__main__":
    for name, data in json.loads(Path("public/recent.json").read_text()).items():
        for radius in (1600, 1200):
            for result in score(data, radius):
                if radius == 1600 or result["method"] == "dbscan":
                    print(name, radius, json.dumps(result))

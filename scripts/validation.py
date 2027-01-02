"""Rolling evaluation on public, thresholded cell-month aggregates only."""
import base64
import gzip
import hashlib
from itertools import product
import json
import math
from pathlib import Path

import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path("public")
FEATURES = {
    "Full ridge": [0, 1, 2, 3, 4, 5],
    "No season": [0, 1, 2],
    "No recent trend": [0, 3, 4, 5],
}
PENALTIES = [0.1, 1, 10, 100]


def features(values, t):
    # All lags are strictly earlier than target t.
    angle = math.tau * (t % 12) / 12
    return [values[t-1], np.mean(values[t-3:t]), values[t-1]-values[t-2],
            values[t-12], math.cos(angle), math.sin(angle)]


def forecast(series):
    y = np.array([sum(v for _, _, v in r["cells"]) for r in series])
    x = np.array([features(y, t) for t in range(12, len(y))])
    trials = {}
    for name, cols in FEATURES.items():
        for alpha in PENALTIES:
            preds = []
            for t in range(24, len(y)):
                model = make_pipeline(StandardScaler(), Ridge(alpha=alpha))
                model.fit(x[:t-12, cols], y[12:t])
                preds.append(max(0, round(model.predict(x[t-12:t-11, cols])[0])))
            trials[name, alpha] = np.array(preds)
    def validation(pred):
        return float(np.mean(abs(pred[:12]-y[24:36])))
    out = []
    def score(name, pred, alpha=None):
        residuals = abs(pred-y[24:])
        points = []
        for j in range(12, len(pred)):
            # Expanding empirical error band with a finite-sample rank correction.
            width = sorted(residuals[:j])[min(j, math.ceil(.9*(j+1)))-1]
            points.append([series[24+j]["period"], int(y[24+j]), int(pred[j]),
                           max(0, int(pred[j]-width)), int(pred[j]+width)])
        hits = sum(lo <= actual <= hi for _, actual, _, lo, hi in points)
        out.append(dict(name=name, alpha=alpha, validation=round(validation(pred), 2),
                        errors=[round(validation(trials[name,a]),2) for a in PENALTIES] if alpha else [],
                        mae=round(float(np.mean(residuals[12:])), 2),
                        rmse=round(float(np.sqrt(np.mean(residuals[12:]**2))), 2),
                        hits=hits, points=points))
    score("Last month", y[23:-1])
    score("Three-month mean", np.array([round(np.mean(y[t-3:t])) for t in range(24,len(y))]))
    score("Previous year", y[12:-12])
    for name in FEATURES:
        best = min(PENALTIES, key=lambda a: validation(trials[name,a]))
        score(name, trials[name,best], best)
    return out


def clusters(series, t, dy, dx, radius, minimum, gap):
    # Use the busiest quarter of retained cells in each of three earlier months.
    # Distinct thresholds in space and time, not a scaled distance in 3D.
    records = []
    for m in range(t-1, t-4 if gap else t-2, -1):
        cells = series[m]["cells"]
        threshold = np.quantile([n for _,_,n in cells], .75)
        records.extend((i,j,m,n) for i,j,n in cells if n >= threshold)
    i,j,m,n = np.array(records).T
    lat = np.radians((i.mean()+.5)*dy)
    x = j*dx*111195*math.cos(lat)
    y = i*dy*111195
    dist = np.hypot(x[:,None]-x, y[:,None]-y)
    dist[abs(m[:,None]-m)>gap] = radius+1
    labels = DBSCAN(eps=radius, min_samples=minimum, metric="precomputed").fit_predict(dist)
    active = np.flatnonzero((labels>=0) & (m==t-1))
    selected = {(int(i[k]),int(j[k])) for k in active}
    actual = {(a,b):v for a,b,v in series[t]["cells"]}
    cutoff = np.quantile(list(actual.values()),.75)
    target = {k for k,v in actual.items() if v >= cutoff}
    tp = len(selected & target)
    return dict(period=series[t]["period"],groups=len(set(labels[active])),
                selected=len(selected),hits=tp,targets=len(target),
                f1=round(2*tp/(len(target)+len(selected)),5))


def validate(city):
    raw = (ROOT / f"{city}-history.txt").read_bytes()
    base = json.loads(gzip.decompress(base64.b64decode(raw)))
    extra = json.loads((ROOT/"history-updates.json").read_text())[city]
    series = base["series"]+extra
    assert all(r["period"] == f"{2023+t//12}-{t%12+1:02d}" for t,r in enumerate(series))
    assert len(series)>36
    version = hashlib.sha256(raw+json.dumps(extra,sort_keys=True).encode()).hexdigest()
    def run(config, times):
        return [clusters(series,t,base["dy"],base["dx"],*config) for t in times]
    def mean(rows):
        return round(sum(r["f1"] for r in rows)/len(rows),5)
    search = []
    for config in product([900,1400,2100],[3,5],[0,1,2]):
        search.append(dict(params=config,f1=mean(run(config,range(24,36)))))
    results = []
    for temporal in (False,True):
        best = max((s for s in search if bool(s["params"][2])==temporal),key=lambda s:s["f1"])
        rows = run(best["params"],range(36,len(series)))
        results.append(dict(**best, test=mean(rows), rows=rows))
    # min_samples=1 keeps every high-volume cell, including isolated cells.
    persistence = mean(run((1,1,0), range(36,len(series))))
    return dict(version=version, source=base["source"], search=search, persistence=persistence,
                clusters=results, forecasts=forecast(series))


if __name__ == "__main__":
    report = {city:validate(city) for city in ("chi","sf")}
    (ROOT/"validation.json").write_text(json.dumps(report,separators=(",",":"))+"\n")

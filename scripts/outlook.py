"""Rolling-origin experiments on Chicago citywide counts. Never read individual records."""

import json
import math
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from xgboost import DMatrix, XGBRegressor

from scripts.sequence import recurrent

start = date(2022, 1, 1)
end = date(2026, 1, 1)
source = "https://data.cityofchicago.org/resource/ijzp-q8t2.json"
names = [
    "Last week",
    "Last four weeks",
    "Prior year",
    "Weekly change",
    "Weekday sin",
    "Weekday cos",
    "Season sin",
    "Season cos",
]


def get(cache, kind, expr):
    p = cache / (kind + ".json")
    if not p.exists():
        key = "period" if kind == "daily" else "bucket"
        q = urlencode(
            {
                "$select": expr + " as " + key + ",count(*) as total",
                "$where": "date >= '2022-01-01' AND date < '2026-01-01'",
                "$group": key,
                "$order": key,
                "$limit": 5000,
            }
        )
        with urlopen(source + "?" + q, timeout=120) as r:
            data = json.load(r)
        p.write_text(json.dumps(data))
    return json.loads(p.read_text())


def experiment(y, h):
    sequence = recurrent(y, h)

    def x(i):
        w = (start + timedelta(days=i)).weekday() * math.tau / 7
        a = i * math.tau / 365.25
        return [
            y[i - 7 : i].mean(),
            y[i - 28 : i].mean(),
            y[i - 364 : i - 364 + h].sum(),
            y[i - 7 : i].mean() - y[i - 14 : i - 7].mean(),
            math.sin(w),
            math.cos(w),
            math.sin(a),
            math.cos(a),
        ]

    X = np.array([x(i) for i in range(364, len(y) + 1)])
    Y = np.convolve(y, np.ones(h), mode="valid")[364:]
    rows = []
    errors = []
    hits = []
    # Earlier non-overlapping windows calibrate empirical 90% bands.
    for i in range(len(y) - 34 * h, len(y) - h + 1, h):
        j = i - 364
        stop = j - h + 1
        assert stop > 0
        test = X[j : j + 1]
        preds = [int(test[0, 2]), round(test[0, 1] * h)]
        for model in [
            RandomForestRegressor(
                n_estimators=40, min_samples_leaf=5, random_state=42, n_jobs=1
            ),
            XGBRegressor(
                n_estimators=60,
                max_depth=3,
                learning_rate=0.08,
                n_jobs=1,
                random_state=42,
            ),
        ]:
            model.fit(X[:stop], Y[:stop])
            preds.append(max(0, round(float(model.predict(test)[0]))))
        preds.append(sequence(i))
        actual = int(Y[j])
        if len(errors) >= 10:
            band = np.quantile(abs(np.array(errors)), 0.9, axis=0, method="higher")
            hits.append((abs(np.array(preds) - actual) <= band).astype(int))
            rows.append(
                dict(
                    start=str(start + timedelta(days=i)),
                    actual=actual,
                    predictions=preds,
                    margin=band.tolist(),
                )
            )
        errors.append(np.array(preds) - actual)
    err = np.array(errors[-24:])
    contrib = model.get_booster().predict(DMatrix(test), pred_contribs=True)[0]
    return dict(
        days=h,
        rows=rows,
        mae=np.abs(err).mean(0).round(1).tolist(),
        rmse=np.sqrt((err**2).mean(0)).round(1).tolist(),
        coverage=np.mean(hits, 0).round(3).tolist(),
        drift=(abs(err[-6:]).mean(0) - abs(err[:6]).mean(0)).round(1).tolist(),
        shap=dict(
            zip(names + ["Base estimate"], [round(float(v), 2) for v in contrib])
        ),
    )


def main(cache):
    cache.mkdir(exist_ok=True, parents=True)
    rows = get(cache, "daily", "date_trunc_ymd(date)")
    if [r["period"][:10] for r in rows] != [
        str(start + timedelta(days=i)) for i in range((end - start).days)
    ]:
        raise ValueError("Daily series has gaps")
    y = np.array([int(r["total"]) for r in rows])
    hours = [
        int(r["total"])
        for r in sorted(
            get(cache, "hour", "date_extract_hh(date)"), key=lambda r: int(r["bucket"])
        )
    ]
    if len(hours) != 24 or sum(hours) != sum(y):
        raise ValueError("Inconsistent release")
    days = [int(y[i::7].sum()) for i in range(7)]
    score = (
        IsolationForest(random_state=42, contamination=0.02)
        .fit(y[:-365, None])
        .decision_function(y[-365:, None])
    )
    out = dict(
        source=source,
        start=str(start),
        through=str(end - timedelta(days=1)),
        hour=hours,
        daily=y.tolist(),
        weekday=days[2:] + days[:2],
        unusual=[
            str(end - timedelta(days=365 - int(i))) for i in np.where(score < 0)[0]
        ],
        models=[
            "Prior year (364d)",
            "28-day mean",
            "Random Forest",
            "XGBoost",
            "LSTM (2022 fit)",
        ],
        runs=[experiment(y, h) for h in [7, 30]],
    )
    Path("public/outlook.json").write_text(json.dumps(out, separators=(",", ":")))


if __name__ == "__main__":
    main(Path(sys.argv[1]))

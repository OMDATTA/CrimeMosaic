"""Build local monthly features from authorised incident CSVs and optional census context."""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree


def build(path, context=None, stations=None, aliases=None):
    frame = pd.read_csv(path, dtype=str)
    frame.columns = frame.columns.str.lower().str.strip().str.replace(" ", "_")
    n = len(frame)
    frame = frame.rename(
        columns={
            "primary_type": "category",
            "incident_date": "date",
            "timestamp": "date",
        }
    )
    if frame.columns.duplicated().any():
        raise ValueError("Choose one date and category field")
    for col in ("latitude", "longitude"):
        frame[col] = pd.to_numeric(frame[col], errors="coerce")
    # Preserve the supplied wall clock. One source city and one local timezone per run.
    raw = frame.date
    frame["stamp"] = pd.to_datetime(raw, format="mixed", errors="coerce")
    if not pd.api.types.is_datetime64_any_dtype(frame.stamp):
        raise ValueError("Normalise timestamps to one local timezone")
    frame["timed"] = raw.str.contains(r"\d+:\d+", na=False)
    frame["dated"] = raw.str.contains(r"\d+[/-]\d+[/-]\d+", na=False)
    ok = (
        frame.stamp.notna()
        & frame.dated
        & frame.latitude.between(-85, 85)
        & frame.longitude.between(-180, 180)
        & ((frame.latitude != 0) | (frame.longitude != 0))
    )
    frame = frame.loc[ok].copy()
    if frame.empty:
        raise ValueError("No valid dated locations")
    duplicates = 0
    if "id" in frame:
        repeated = frame.id.notna() & frame.id.duplicated()
        duplicates = int(repeated.sum())
        frame = frame[~repeated].copy()
    frame["category"] = frame.category.fillna("Unknown").str.strip()
    if aliases:
        frame["category"] = frame.category.replace(
            json.loads(Path(aliases).read_text())
        )
    frame["i"] = np.floor(frame.latitude / 0.01).astype(int)
    frame["j"] = np.floor(frame.longitude / 0.013).astype(int)
    frame["month"] = frame.stamp.dt.to_period("M")
    frame["weekend"] = frame.stamp.dt.weekday >= 5
    frame["night"] = ((frame.stamp.dt.hour >= 18) | (frame.stamp.dt.hour < 6)).where(
        frame.timed
    )
    for name, period, values in [
        ("hour", 24, frame.stamp.dt.hour.where(frame.timed)),
        ("day", 7, frame.stamp.dt.weekday),
    ]:
        for fn in [np.sin, np.cos]:
            frame[name + "_" + fn.__name__] = fn(values * np.pi * 2 / period)
    keys = ["i", "j", "category", "month"]
    grouped = frame.groupby(keys)
    counts = grouped.size().rename("reports")
    f = (
        grouped[["hour_sin", "hour_cos", "day_sin", "day_cos", "night", "weekend"]]
        .mean()
        .join(counts)
        .reset_index()
    )
    f = f[f.reports >= 5].copy()
    for name, fn in [("sin", np.sin), ("cos", np.cos)]:
        f["season_" + name] = fn((f.month.dt.month - 1) * np.pi / 6)
    for lag in range(1, 4):
        idx = pd.MultiIndex.from_arrays([f.i, f.j, f.category, f.month - lag])
        prev = counts.reindex(idx).to_numpy()
        f[f"lag{lag}"] = np.where(prev >= 5, prev, np.nan)
    f["historical_mean"] = f[["lag1", "lag2", "lag3"]].mean(axis=1, skipna=False)
    f["prior_growth"] = f.lag1 / f.lag2 - 1
    f["latitude"] = (f.i + 0.5) * 0.01
    f["longitude"] = (f.j + 0.5) * 0.013
    f["year"] = f.month.dt.year
    if context:
        census = pd.read_csv(context)[
            ["i", "j", "year", "population", "area_km2", "land_use"]
        ]
        if not ((census.population > 0) & (census.area_km2 > 0)).all():
            raise ValueError("Positive denominators required")
        f = f.merge(census, on=["i", "j", "year"], how="left", validate="many_to_one")
        f["density"] = f.population / f.area_km2
        f["reports_per_100k"] = 1e5 * f.reports / f.population
    if stations and len(f):
        stops = pd.read_csv(stations)[["latitude", "longitude"]]
        if not (
            stops.latitude.between(-90, 90) & stops.longitude.between(-180, 180)
        ).all():
            raise ValueError("Invalid station")
        tree = BallTree(np.radians(stops.to_numpy()), metric="haversine")
        f["transport_m"] = (
            tree.query(np.radians(f[["latitude", "longitude"]].to_numpy()), k=1)[0][
                :, 0
            ]
            * 6371000
        )
    f.month = f.month.astype(str)
    quality = dict(
        input=n,
        invalid=int((~ok).sum()),
        duplicates=duplicates,
        eligibleGroups=len(f),
        missingTimes=int((~frame.timed).sum()),
        repeatedLocations=int(
            frame.duplicated(["latitude", "longitude"], keep=False).sum()
        ),
        suppressed=int(len(frame) - f.reports.sum()),
    )
    return f, quality


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("path")
    for key in ("context", "stations", "aliases"):
        p.add_argument("--" + key)
    args = p.parse_args()
    out, report = build(**vars(args))
    target = Path("private/features")
    target.mkdir(parents=True, exist_ok=True)
    out.to_json(target / "cells.json", orient="records")
    (target / "quality.json").write_text(json.dumps(report, indent=2))

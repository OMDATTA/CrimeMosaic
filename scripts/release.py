"""Build a candidate public research release outside the live tree and validate it."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

FILES = [
    "benchmark.txt",
    "chi-history.txt",
    "sf-history.txt",
    "outlook.json",
    "rolling.json",
    "spatial-models.json",
    "fine.txt",
    "context-chi.txt",
    "regions-extra.json",
]


def drift(old, new):
    alerts = []
    rows = []
    for city, data in old.items():
        for method, results in data["results"].items():
            for split, prior in results.items():
                score = new[city]["results"][method][split]
                key = [city, method, split]
                rows.append(dict(key=key, previous=prior, current=score))
                if score["mae"] > 1.2 * prior["mae"] or score["n"] < 0.8 * prior["n"]:
                    alerts.append(key)
    return dict(alerts=alerts, comparisons=rows)


def candidate(root, offline=False):
    root = root.resolve()
    root.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        stage = Path(tmp)
        for directory in ["mosaic", "web", "tests", "scripts"]:
            shutil.copytree(
                directory,
                stage / directory,
                ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
            )
        shutil.copytree("public/data", stage / "public/data")

        (stage / "public/districts").mkdir()
        shutil.copyfile(
            "public/districts/seoul.txt", stage / "public/districts/seoul.txt"
        )

        def run(*args):
            subprocess.run(
                [sys.executable, "-m", *args],
                cwd=stage,
                check=True,
                timeout=3600,
                env={**os.environ, "OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1"},
            )

        if offline:
            for f in FILES:
                shutil.copyfile("public/" + f, stage / "public" / f)
        else:
            for city in ["chi", "sf"]:
                run("scripts.longitudinal", city, "cache")
            run("scripts.outlook", "cache")
            run("scripts.benchmark")
            run("scripts.rolling")
            run("scripts.spatial_models")
            run("scripts.detail", "cache")
        run("unittest", "discover", "-s", "tests", "-p", "test_research.py")
        manifest = {
            f: hashlib.sha256((stage / "public" / f).read_bytes()).hexdigest()
            for f in FILES
        }
        target = root / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        target.mkdir()
        for f in FILES:
            shutil.copyfile(stage / "public" / f, target / f)
        baseline = json.loads(Path("public/spatial-models.json").read_text())
        candidate_models = json.loads((target / "spatial-models.json").read_text())
        report = drift(baseline, candidate_models)
        (target / "drift.json").write_text(json.dumps(report, indent=2))
        manifest["drift.json"] = hashlib.sha256(
            (target / "drift.json").read_bytes()
        ).hexdigest()
        (target / "manifest.json").write_text(json.dumps(manifest, indent=2))
        if report["alerts"]:
            raise RuntimeError(
                f"Review model drift in {target}/drift.json before promotion"
            )
        return target


def publish(target):
    # Only allow fixed public aggregate outputs to leave staging.
    import boto3

    client = boto3.client("s3", endpoint_url=os.getenv("ATLAS_S3_ENDPOINT"))
    for f in [*FILES, "drift.json", "manifest.json"]:
        client.upload_file(
            str(target / f), os.environ["ATLAS_BUCKET"], f"research/{target.name}/{f}"
        )


def track(target):
    import mlflow

    mlflow.set_experiment("CrimeMosaic hindcasts")
    d = json.loads((target / "outlook.json").read_text())
    for run in d["runs"]:
        for i, model in enumerate(d["models"]):
            with mlflow.start_run(run_name=model):
                mlflow.log_params(
                    dict(horizon=run["days"], model=model, version=target.name)
                )
                mlflow.log_metrics(
                    {k: run[k][i] for k in ("mae", "rmse", "coverage", "drift")}
                )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--offline", action="store_true")
    p.add_argument("--upload", action="store_true")
    p.add_argument("--track", action="store_true")
    args = p.parse_args()
    target = candidate(Path("private/releases"), args.offline)
    if args.track:
        track(target)
    if args.upload:
        publish(target)
    print(target)

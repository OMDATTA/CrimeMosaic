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
]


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
        run("unittest", "discover", "-s", "tests", "-p", "test_research.py")
        manifest = {
            f: hashlib.sha256((stage / "public" / f).read_bytes()).hexdigest()
            for f in FILES
        }
        target = root / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        target.mkdir()
        for f in FILES:
            shutil.copyfile(stage / "public" / f, target / f)
        (target / "manifest.json").write_text(json.dumps(manifest, indent=2))
        return target


def publish(target):
    # Only allow fixed public aggregate outputs to leave staging.
    import boto3

    client = boto3.client("s3", endpoint_url=os.getenv("ATLAS_S3_ENDPOINT"))
    for f in [*FILES, "manifest.json"]:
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

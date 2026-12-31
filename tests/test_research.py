import base64
import gzip
import hashlib
import json
import math
import unittest
from datetime import date
from pathlib import Path


def read(file):
    return json.loads(Path(file).read_text())


def packed(key):
    return json.loads(
        gzip.decompress(
            base64.b64decode(Path(f"public/{key}.txt").read_bytes(), validate=True)
        )
    )


class Research(unittest.TestCase):
    def test_historical_series(self):
        for city in ("chi", "sf"):
            release = packed(city + "-history")
            digest = release.pop("version")
            self.assertEqual(
                digest,
                hashlib.sha256(
                    json.dumps(release, separators=(",", ":")).encode()
                ).hexdigest(),
            )
            self.assertEqual(
                [s["period"] for s in release["series"]],
                [f"{y}-{m:02}" for y in range(2023, 2026) for m in range(1, 13)],
            )
            for s in release["series"]:
                self.assertGreaterEqual(s["total"], sum(n for _, _, n in s["cells"]))
                self.assertTrue(all(n >= 5 for _, _, n in s["cells"]))
                self.assertEqual(
                    len(s["cells"]), len({(x, y) for x, y, _ in s["cells"]})
                )

    def test_rolling(self):
        for city in ("chi", "sf"):
            d = read("public/rolling.json")[city]
            grid = packed(city + "-history")
            self.assertEqual(d["version"], grid["version"])
            self.assertEqual(
                [a["period"] for a in d["tests"]],
                [m["period"] for m in grid["series"][12:]],
            )
            self.assertTrue(all(0 <= a["coverage"] <= 1 for a in d["tests"]))

    def test_models(self):
        bench = packed("benchmark")
        self.assertEqual(set(bench), set(read("web/profiles.json")))
        for city, b in bench.items():
            self.assertEqual(len(set(r["model"] for r in b["results"])), 5)
            for r in b["results"]:
                self.assertEqual(len(r["labels"]), len(b["cells"]))
                self.assertEqual(
                    sum(c[2] for c, l in zip(b["cells"], r["labels"]) if l < 0),
                    r["noise"],
                )
                self.assertAlmostEqual(
                    1 - r["noise"] / sum(c[2] for c in b["cells"]), r["coverage"]
                )
                self.assertTrue(-1 <= r["ari"] <= 1)

    def test_forecasts(self):
        d = read("public/outlook.json")
        y = d["daily"]
        self.assertEqual(sum(y), sum(d["hour"]))
        self.assertEqual(sum(y), sum(d["weekday"]))
        self.assertEqual(len(y), 1461)
        self.assertEqual(len(d["models"]), 5)
        for r in d["runs"]:
            self.assertEqual(len(r["rows"]), 24)
            for a in r["rows"]:
                i = (
                    date.fromisoformat(a["start"]) - date.fromisoformat(d["start"])
                ).days
                self.assertEqual(a["actual"], sum(y[i : i + r["days"]]))
                self.assertEqual(
                    a["predictions"][0], sum(y[i - 364 : i - 364 + r["days"]])
                )
            for j in range(len(d["models"])):
                errors = [abs(a["predictions"][j] - a["actual"]) for a in r["rows"]]
                self.assertAlmostEqual(sum(errors) / 24, r["mae"][j], delta=0.051)
                self.assertAlmostEqual(
                    math.sqrt(sum(v * v for v in errors) / 24),
                    r["rmse"][j],
                    delta=0.051,
                )
            self.assertAlmostEqual(
                sum(r["shap"].values()), r["rows"][-1]["predictions"][3], delta=0.65
            )

    def test_detail(self):
        grids = packed("fine")
        self.assertEqual(len(grids), 30)
        for k, d in grids.items():
            self.assertAlmostEqual(d["dy"] * 111195, int(k.split("/")[-1]))
            self.assertTrue(d["cells"])
            self.assertTrue(all(n >= 5 for i, j, n in d["cells"]))
            self.assertLessEqual(sum(n for i, j, n in d["cells"]), d["valid"])
            if k.startswith("chi/"):
                self.assertEqual(sum(d["hours"]), d["valid"])
        context = packed("context-chi")
        self.assertGreater(len(context["stops"]), 100)
        self.assertGreater(len(context["parks"]), 500)
        self.assertGreaterEqual(len(context["routes"]), 2)
        regional = read("public/regions-extra.json")
        self.assertEqual(
            {k: len(v) for k, v in regional.items()}, dict(IN=19, JP=47, FR=20, KR=25)
        )
        self.assertEqual(sum(a[0] for a in regional["JP"].values()), 737679)

    def test_spatial_scores(self):
        from scripts.release import drift

        models = read("public/spatial-models.json")
        for city in ["chi", "sf"]:
            v = models[city]
            self.assertEqual(v["version"], packed(city + "-history")["version"])
            self.assertTrue(0 < v["held"] < v["cells"])
            self.assertEqual(len(v["results"]), 6)
            for split in ["time", "block"]:
                counts = set()
                for metric in v["results"].values():
                    a = metric[split]
                    self.assertTrue(0 <= a["mae"] <= a["rmse"] < math.inf)
                    counts.add(a["n"])
                self.assertEqual(len(counts), 1)
                self.assertGreater(counts.pop(), 0)
        self.assertFalse(drift(models, models)["alerts"])
        other = read("public/spatial-models.json")
        other["chi"]["results"]["Graph network"]["block"]["mae"] *= 2
        self.assertEqual(
            drift(models, other)["alerts"], [["chi", "Graph network", "block"]]
        )

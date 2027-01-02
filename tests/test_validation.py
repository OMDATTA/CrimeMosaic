"""Check release integrity and independently reconstruct the displayed scores."""
import hashlib
import json
import math
from pathlib import Path
import unittest


class Validation(unittest.TestCase):
    def test_evaluation(self):
        data = json.loads(Path("public/validation.json").read_text())
        updates = json.loads(Path("public/history-updates.json").read_text())
        for city in ("chi", "sf"):
            report = data[city]
            raw = Path(f"public/{city}-history.txt").read_bytes()
            fingerprint = hashlib.sha256(raw+json.dumps(updates[city],sort_keys=True).encode())
            self.assertEqual(report["version"], fingerprint.hexdigest())
            self.assertEqual(len(report["search"]), 18)
            self.assertTrue(0 <= report["persistence"] <= 1)
            for mode, group in enumerate(report["clusters"]):
                f1 = max(t["f1"] for t in report["search"] if bool(t["params"][2]) == mode)
                self.assertEqual(group["f1"], f1)
                self.assertEqual(len(group["rows"]), len(updates[city]))
                for r in group["rows"]:
                    self.assertEqual(r["f1"], round(2*r["hits"]/(r["selected"]+r["targets"]),5))
            for row in report["forecasts"]:
                if row["alpha"]:
                    self.assertEqual(min(row["errors"]), row["validation"])
                errors, hits = [], 0
                self.assertEqual(len(row["points"]),len(updates[city]))
                for (period, value, pred, lo, hi), month in zip(row["points"],updates[city]):
                    self.assertEqual(period, month["period"])
                    self.assertEqual(value, sum(n for _,_,n in month["cells"]))
                    self.assertTrue(0 <= lo <= pred <= hi)
                    hits += lo <= value <= hi
                    errors.append(abs(value-pred))
                self.assertEqual(row["hits"],hits)
                self.assertAlmostEqual(sum(errors)/len(errors), row["mae"], places=2)
                self.assertAlmostEqual(math.sqrt(sum(e*e for e in errors)/len(errors)),row["rmse"],places=2)

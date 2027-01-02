import json
import sqlite3
import unittest
from datetime import date
from pathlib import Path

from scripts.recent import reconcile, setup, snapshot, shift


class Recent(unittest.TestCase):
    def test_refresh(self):
        db = sqlite3.connect(":memory:")
        setup(db)
        end = date(2027, 1, 1)
        args = db, "chi", shift(end, -3), end
        rows = [[str(i), "2026-12-03", "2026-12-05", "THEFT", "41.88", "-87.63"]
                for i in range(7)]
        self.assertEqual(reconcile(*args, rows + rows[:1])["duplicates"], 1)
        self.assertEqual(reconcile(*args, rows)["added"], 0)
        self.assertEqual(snapshot(*args)["rows"][0][-1], 7)
        rows[0][-1] = "-87.80"
        changes = reconcile(*args, rows[:-1])
        self.assertEqual((changes["corrected"], changes["removed"]), (1, 1))
        self.assertEqual(db.execute("SELECT count(*) FROM cells").fetchone()[0], 6)
        self.assertEqual([r[-1] for r in snapshot(*args)["rows"]], [5])
        for bad in ([], rows + [[*rows[0][:-1], "-87.63"]]):
            with self.assertRaises(ValueError):
                reconcile(*args, bad)
        self.assertEqual(snapshot(*args)["rows"][0][-1], 5)
        db.close()

    def test_public(self):
        data = json.loads(Path("public/recent.json").read_text())
        self.assertEqual(set(data), {"chi", "sf"})
        for d in data.values():
            self.assertEqual(len({r[0] for r in d["rows"]}), 3)
            self.assertTrue(all(len(r) == 5 and r[-1] >= 5 for r in d["rows"]))
            self.assertLessEqual(sum(r[-1] for r in d["rows"]), d["total"] - d["excluded"])


class Intake(unittest.TestCase):
    def test_join(self):
        from io import StringIO
        from scripts.check_areas import check
        geo = {"type": "FeatureCollection", "features": [
            {"properties": {"area_id": "01"}, "geometry": {"type": "Polygon",
             "coordinates": [[[0, 0], [0, 1], [1, 1], [0, 0]]]}}]}
        header = Path("docs/area-counts.csv").read_text()
        line = "01,2026-12,Test,0\n"
        self.assertEqual(check(StringIO(header + line), geo)["matched"], 1)
        for bad in [line + line, line[1:], line.replace(",0", ",-1")]:
            with self.assertRaises(ValueError):
                check(StringIO(header + bad), geo)

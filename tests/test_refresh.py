import json
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.refresh_history import periods, stage, summarize


class Refresh(unittest.TestCase):
    def test_window(self):
        self.assertEqual(list(periods(date(2026, 2, 1))), [])
        self.assertEqual(list(periods(date(2026, 3, 1))), ["2026-01"])
        self.assertEqual(list(periods(date(2027, 1, 2)))[-1], "2026-11")

    def test_no_partial_release(self):
        raw = "date,latitude,longitude,primary_type\n" + "2026-01-01,41.86,-87.67,A\n" * 5
        raw += "2026-01-01,41.87,-87.63,B\n"
        data = summarize("chi", "2026-01", raw)
        self.assertEqual([v[2] for v in data["cells"]], [5])
        self.assertNotIn("A", json.dumps(data))
        with TemporaryDirectory() as directory:
            dest = Path(directory) / "history-updates.json"
            dest.write_text("previous")
            with self.assertRaises(ValueError):
                stage(date(2026, 3, 1), dest, lambda u: raw if "chicago" in u else "")
            self.assertEqual(dest.read_text(), "previous")

    def test_official_totals(self):
        table = json.loads(Path("web/india-cyber.json").read_text())
        self.assertEqual(len(table), 36)
        self.assertEqual([sum(a) for a in zip(*table.values())], [52974, 65893, 86420])

    def test_updates(self):
        updates = json.loads(Path("public/history-updates.json").read_text())
        for key in ("chi", "sf"):
            months = [r["period"] for r in updates[key]]
            self.assertEqual(months, sorted(set(months)))
            for row in updates[key]:
                self.assertGreater(row["period"], "2025-12")
                self.assertTrue(row["cells"])
                self.assertTrue(all(n >= 5 for i, j, n in row["cells"]))

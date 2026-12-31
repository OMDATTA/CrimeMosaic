import base64
import gzip
import json
import tempfile
import unittest
from pathlib import Path
from scripts.prepare import prepare
from mosaic.analysis import Analysis, analyze


def unpack(path):
    return json.loads(gzip.decompress(base64.b64decode(Path(path).read_bytes())))


class Expansion(unittest.TestCase):
    def test_geography(self):
        countries = unpack("public/cities.txt")
        world = json.loads(Path("web/countryIndex.json").read_text())
        self.assertEqual(set(countries), {c["code"] for c in world})
        for code, count in {"356": 36, "840": 51, "392": 47, "276": 16}.items():
            self.assertEqual(len(countries[code]), count)
        self.assertIn("", countries["410"])
        featured = {
            row[3]
            for country in countries.values()
            for group in country.values()
            for row in group
            if row[3]
        }
        areas = unpack("public/cityareas.txt")
        roads = unpack("public/roads.txt")["out"]
        self.assertEqual(len(featured), 30)
        self.assertEqual(featured, set(areas))
        self.assertEqual(featured, set(roads))
        for city in featured:
            self.assertTrue(areas[city] and roads[city])
            for name, line in roads[city]:
                self.assertTrue(name and len(line) >= 2)
                self.assertTrue(all(abs(x) <= 180 and abs(y) <= 90 for x, y in line))

    def test_guides(self):
        places = unpack("public/localities.txt")
        for city in json.loads(Path("web/locations.json").read_text()):
            self.assertGreater(len(places[city]), 20)
        dc = unpack("public/districts/dc.txt")
        self.assertEqual(len(dc["parts"]), 46)
        self.assertEqual(sum(v[0] for v in dc["records"]["2024"].values()), 30209)

    def test_revised(self):
        with tempfile.TemporaryDirectory() as root:
            f = Path(root) / "input.csv"
            f.write_text(
                "ID,Date,Latitude,Longitude,Category,Updated On\n1,2024-05-01,41.8,-87.6,A,2024-06-01\n1,2024-04-01,41.8,-87.6,B,2024-07-01\n"
            )
            out = Path(root) / "output.json"
            prepare([f], out, 2024)
            d = json.loads(out.read_text())
            self.assertEqual(d["conflicts"], 1)
            self.assertEqual(d["rows"][0][0], "2024-04")

    def test_independent_limit(self):
        def grid(lat):
            return [dict(lat=lat, lng=x, count=9) for x in [-87.7, -87.6]]

        for radius in (100, 1600):
            data = Analysis(
                current=grid(41.8), previous=grid(41.81), radius=radius, k=5
            )
            r = analyze(data)["kmeans"]
            self.assertEqual(r["effective_k"], 2)
            self.assertEqual(r["unmatched_previous"], 0)
            self.assertEqual(r["coverage"], 1)

    def test_public_chicago_reconciliation(self):
        annual = json.loads(Path("web/communities.json").read_text())
        history = json.loads(Path("web/history.json").read_text())
        self.assertEqual(len(annual), 25)
        for year, row in annual.items():
            totals = [
                n for m, n in zip(history["months"], history["counts"]) if m[:4] == year
            ]
            self.assertEqual(len(totals), 12)
            self.assertEqual(sum(totals), row["total"])
            self.assertEqual(len(row["areas"]), 77)
            self.assertEqual(
                sum(row["areas"].values()) + row["unassigned"], row["total"]
            )

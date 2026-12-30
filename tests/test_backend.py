import base64
import gzip
import json
import unittest
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

from api.index import app
from mosaic.analysis import Analysis, analyze
from mosaic.sources import url
from scripts.prepare import prepare

client = TestClient(app)


class Backend(unittest.TestCase):
    def test_district_snapshots(self):
        for city, size in dict(
            paris=20, lyon=9, marseille=16, berlin=12, madrid=21, tokyo=49, seoul=25
        ).items():
            with self.subTest(city=city):
                raw = Path(f"public/districts/{city}.txt").read_bytes()
                data = json.loads(gzip.decompress(base64.b64decode(raw, validate=True)))
                names = {
                    name
                    for name, geom, anchor in data["parts"]
                    if geom["type"] in ("Polygon", "MultiPolygon") and len(anchor) == 2
                }
                self.assertEqual(len(names), size)
                self.assertTrue(data["records"])
                for year, rows in data["records"].items():
                    self.assertEqual(names, set(rows))
                    for name, values in rows.items():
                        self.assertEqual(len(values), len(data["cats"]))
                        self.assertTrue(all(x is None or x >= 0 for x in values))
                        if city == "seoul":
                            self.assertEqual(values[0], sum(values[1:]))
                        if city == "tokyo":
                            children = data["detail"][year][name]
                            self.assertEqual(
                                values, list(map(sum, zip(*children.values())))
                            )

    def test_city_profiles(self):
        from scripts.calibrate import read, assess

        profiles = json.loads(Path("web/profiles.json").read_text())
        self.assertEqual(len(profiles), 17)
        for city, profile in profiles.items():
            with self.subTest(city=city):
                months, _ = read(city)
                self.assertEqual(len(months) - 1, profile["months"])
                self.assertIn(profile["trials"], (144, 180))
                self.assertEqual(
                    assess(
                        months[-1],
                        profile["floor"],
                        profile["radius"],
                        profile["minimum"],
                    ),
                    profile["evaluation"],
                )

    def test_extended_coverage(self):
        def read_snapshot(name):
            path = Path(f"public/data/{name}.txt")
            return json.loads(gzip.decompress(base64.b64decode(path.read_bytes())))

        wards = json.loads(Path("public/data/blr-areas.json").read_text())
        self.assertEqual(len({a[0] for a in wards}), 243)
        total = 0
        for city in ("blr", "mys", "mng", "bel", "kal", "hub"):
            d = read_snapshot(city)
            self.assertEqual({r[0] for r in d["rows"]}, {"2022", "2023"})
            counts = {}
            for period, i, j, category, n in d["rows"]:
                key = f"{period}:{i}:{j}"
                counts[key] = counts.get(key, 0) + n
                total += n
            self.assertTrue(all(counts[k] >= 5 for k in d["hints"]))
        self.assertEqual(total, 58722)

    def test_province_matches(self):
        data = json.loads(
            gzip.decompress(
                base64.b64decode(Path("public/data/series.txt").read_bytes())
            )
        )
        self.assertEqual(len(data["countries"]), 10)
        outlines = json.loads(Path("web/provinces.json").read_text())
        for code, name, n in [("CAN", "canada", 13), ("ARG", "argentina", 24)]:
            self.assertEqual(len(outlines[code]), n)
            for label, path in outlines[code]:
                self.assertTrue(path.startswith("M"))
                self.assertIn("2024", data[name][label])

    def test_health(self):
        for path in ("health", "ready"):
            self.assertEqual(
                client.get("/api/v1/" + path).json()["service"], "CrimeMosaic"
            )

    def test_limits(self):
        for row in [
            {"lat": 121, "lng": 20, "count": 5},
            {"lat": 10, "lng": 256, "count": 5},
            {"lat": 45, "lng": 10, "count": 1},
        ]:
            self.assertEqual(
                client.post("/api/v1/analyze", json={"current": [row]}).status_code, 422
            )
        self.assertEqual(
            client.post(
                "/api/v1/analyze",
                content=b"0" * 300001,
                headers={"content-type": "application/json"},
            ).status_code,
            413,
        )
        self.assertEqual(
            client.post("/api/v1/analyze", content="hello").status_code, 415
        )

    def test_clusters(self):
        pts = [
            {"lat": 41.8 + j * 0.001, "lng": -87.8 + i * 0.035, "count": 5}
            for i in range(6)
            for j in range(4)
        ]
        data = Analysis(current=pts, previous=pts, radius=500, k=6)
        result = analyze(data)
        for r in result.values():
            self.assertEqual(len(r["zones"]), 6)
            self.assertEqual(sum(z["count"] for z in r["zones"]) + r["noise"], 120)
            self.assertTrue(all(z["metres"] == 0 for z in r["zones"]))
        isolated = pts + [{"lat": 42, "lng": -87.6, "count": 7}]
        r = analyze(Analysis(current=isolated, radius=500))["dbscan"]
        self.assertEqual(len(r["zones"]), 6)
        self.assertEqual(r["noise"], 7)

    def test_bearing(self):
        row = {"lat": 41, "lng": -87, "count": 9}
        z = analyze(Analysis(current=[dict(row, lat=41.01)], previous=[row]))["kmeans"][
            "zones"
        ][0]
        self.assertEqual((z["metres"], z["bearing"]), (1112, 0))

    def test_archive(self):
        reference = {"chi": 23119, "sf": 8643, "lon": 5338, "mtl": 2329, "ba": 12551}
        for city, n in reference.items():
            data = json.loads(
                gzip.decompress(
                    base64.b64decode(Path("public/data/" + city + ".txt").read_bytes())
                )
            )
            rows = data["rows"]
            self.assertEqual(sum(t[-1] for t in rows if t[0] == "2024-06"), n)
            self.assertTrue(all(len(t) == 5 for t in rows))

    def test_india_archive(self):
        data = json.loads(
            gzip.decompress(
                base64.b64decode(Path("public/data/india.txt").read_bytes())
            )
        )
        rows = data["rows"]
        self.assertEqual(len(rows), 5920)
        self.assertEqual(len(data["fields"]), 25)
        self.assertEqual(len({r[1] for r in rows}), 36)
        self.assertTrue(all(len(r) == 29 for r in rows))
        self.assertEqual(sum(r[4] for r in rows if r[0] == "2022"), 29949)

    def test_feed(self):
        raw = b"date,latitude,longitude,primary_type\n2024-06-01,41.86,-87.67,THEFT\n2024-05-01,41.86,-87.67,X\n"
        good = httpx.Response(
            200, request=httpx.Request("GET", url("chi", "2024-06")), content=raw
        )
        with patch("httpx.AsyncClient.get", new=AsyncMock(return_value=good)) as mock:
            r = client.get("/api/v1/month/chi/2024-06")
            self.assertEqual(r.json()["excluded"], 1)
            self.assertEqual(len(r.json()["rows"]), 1)
            mock.side_effect = httpx.ReadTimeout("timeout")
            self.assertEqual(client.get("/api/v1/month/chi/2024-06").status_code, 502)
            self.assertEqual(client.get("/api/v1/month/bad/2024-06").status_code, 422)

    def test_converter(self):
        with TemporaryDirectory() as d:
            path = Path(d)
            raw = "ID,Date,Latitude,Longitude,Primary Type\n1,01/15/2024 05:02:00 PM,41.8,-87.6,THEFT\n2,bad,90,300,X\n"
            (path / "part.csv").write_text(raw)
            with zipfile.ZipFile(path / "data.zip", "w") as z:
                z.writestr("next.csv", raw)
            prepare([path / "part.csv", path / "data.zip"], path / "result", 2024)
            result = json.loads((path / "result.json").read_text())
            self.assertEqual(
                [result[k] for k in ("selected", "duplicates", "excluded")], [1, 1, 2]
            )

"""Rebuild finer, disclosure-limited map snapshots and the administrative comparison."""

import base64
import csv
import gzip
import json
import math
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

import xlrd
from shapely.geometry import shape

from mosaic.sources import CITIES, url

root = Path(sys.argv[1])
root.mkdir(exist_ok=True, parents=True)


def get(name, u):
    p = root / name
    if not p.exists():
        with urlopen(u, timeout=180) as r:
            raw = r.read()
        p.write_bytes(raw)
    return p


def read(name, u):
    return json.loads(get(name, u).read_bytes())


def pack(name, x):
    Path("public/" + name + ".txt").write_bytes(
        base64.b64encode(
            gzip.compress(
                json.dumps(x, separators=(",", ":"), ensure_ascii=False).encode(),
                mtime=0,
            )
        )
    )


def pdf(name, u, page=None):
    return subprocess.check_output(
        [
            "pdftotext",
            "-layout",
            *(["-f", str(page), "-l", str(page)] if page else []),
            str(get(name, u)),
            "-",
        ]
    ).decode()


def admin():
    india = pdf(
        "ind",
        "https://www.ncrb.mha.gov.in/uploads/nationalcrimerecordsbureau/custom/1701607577CrimeinIndia2022Book1.pdf",
        121,
    )
    names = "Ahmedabad Bengaluru Chennai Coimbatore Delhi Ghaziabad Hyderabad Indore Jaipur Kanpur Kochi Kolkata Kozhikode Lucknow Mumbai Nagpur Patna Pune Surat".split()
    rows = re.findall(
        r"^\s*(\d+)\s+(?:Delhi City\s+)?(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)",
        india,
        re.M,
    )
    ind = {
        names[int(i) - 1]: [int(a), int(b), int(c), int(float(d) * 100000), float(e)]
        for i, a, b, c, d, e in rows
    }
    assert len(ind) == 19 and sum(r[2] for r in ind.values()) == 853470
    page = pdf("jp2", "https://www.npa.go.jp/toukei/soubunkan/R06/pdf/R06_02.pdf")
    names = "Hokkaido Aomori Iwate Miyagi Akita Yamagata Fukushima Tokyo Ibaraki Tochigi Gunma Saitama Chiba Kanagawa Niigata Yamanashi Nagano Shizuoka Toyama Ishikawa Fukui Gifu Aichi Mie Shiga Kyoto Osaka Hyōgo Nara Wakayama Tottori Shimane Okayama Hiroshima Yamaguchi Tokushima Kagawa Ehime Kochi Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima Okinawa".split()
    part = (
        page.split("737,679")[3].split("沖")[0]
        + "沖"
        + page.split("737,679")[3].split("沖", 1)[1].split("\n")[0]
    )
    values = [
        int(n.replace(",", ""))
        for label, n in re.findall(r"^ *([一-龥 ]+) +([0-9,]+)", part, re.M)
        if "".join(label.split())
        not in [
            "",
            "札幌",
            "函館",
            "旭川",
            "釧路",
            "北見",
            "東北",
            "関東",
            "中部",
            "近畿",
            "中国",
            "四国",
            "九州",
        ]
    ]
    assert len(values) == 47 and sum(values) == 737679, (len(values), sum(values))
    jp = {name: [n] for name, n in zip(names, values)}
    sheet = xlrd.open_workbook(
        str(
            get(
                "seoulpop",
                "https://raw.githubusercontent.com/PinkWink/DataScience/master/data/01.%20population_in_Seoul.xls",
            )
        )
    ).sheet_by_index(0)
    pop = {sheet.cell_value(i, 1): int(sheet.cell_value(i, 3)) for i in range(4, 29)}
    assert sum(pop.values()) == 10197604
    seoul = json.loads(
        gzip.decompress(
            base64.b64decode(Path("public/districts/seoul.txt").read_bytes())
        )
    )["records"]
    kr = {}
    for name, row in seoul["2017"].items():
        n = pop[name.split(" · ")[1]]
        kr[name] = [row[0], n, round(row[0] * 100000 / n, 1), seoul["2024"][name][0]]
    france = get(
        "paris",
        "https://static.data.gouv.fr/resources/bases-statistiques-communale-departementale-et-regionale-de-la-delinquance-enregistree-par-la-police-et-la-gendarmerie-nationales/20260709-115942/donnee-data.gouv-2025-geographie2026-produit-le2026-06-25.csv.gz",
    )
    codes = dict(
        zip(
            "75056 13055 69123 31555 06088 44109 34172 67482 33063 59350 35238 51454 83137 76351 38185 21100 42218 49007 72181 97411".split(),
            [
                "Paris",
                "Marseille",
                "Lyon",
                "Toulouse",
                "Nice",
                "Nantes",
                "Montpellier",
                "Strasbourg",
                "Bordeaux",
                "Lille",
                "Rennes",
                "Reims",
                "Toulon",
                "Le Havre",
                "Grenoble",
                "Dijon",
                "Saint-Étienne",
                "Angers",
                "Le Mans",
                "Saint-Denis (Réunion)",
            ],
        )
    )
    fr = {}
    with gzip.open(france, "rt", encoding="utf-8-sig") as f:
        for row in f:
            if row[1:6] not in codes:
                continue
            code, year, kind, unit, n, rate, ok, pop, base, *_ = next(
                csv.reader([row], delimiter=";")
            )
            if (
                year == "2025"
                and kind == "Violences physiques hors cadre familial"
                and ok == "diff"
            ):
                fr[codes[code]] = [
                    int(n),
                    int(pop),
                    int(base),
                    round(1000 * int(n) / int(pop), 3),
                ]
    assert len(fr) >= 15 and len(kr) == 25
    Path("public/regions-extra.json").write_text(
        json.dumps(dict(IN=ind, JP=jp, KR=kr, FR=fr), ensure_ascii=False)
    )
    print("areas", len(fr), len(ind), len(jp), len(kr), flush=True)


def grids():
    result = {}
    for city, lat0 in [
        ("chi", 41.86),
        ("sf", 37.77),
        ("lon", 51.51),
        ("ny", 40.72),
        ("la", 34.05),
    ]:
        for period in (
            ["2024-06"]
            if city in ["ny", "la"]
            else ["2024-05", "2024-06"]
            + (["2025-06", "2025-12"] if city == "lon" else [])
        ):
            if city == "ny":
                path = get(
                    "ny",
                    "https://data.cityofnewyork.us/resource/qgea-i56i.csv?$select=cmplnt_fr_dt,ofns_desc,latitude,longitude&$where=cmplnt_fr_dt%20between%20%272024-06-01%27%20and%20%272024-06-30%27&$limit=60000",
                )
                bounds = (40.48, 40.93, -74.28, -73.67)
            elif city == "la":
                path = get(
                    "los",
                    "https://data.lacity.org/resource/2nrs-mtv8.csv?$select=date_occ,crm_cd_desc,lat,lon&$where=date_occ%20between%20%272024-06-01%27%20and%20%272024-06-30%27&$limit=50000",
                )
                bounds = (33.69, 34.4, -118.7, -118.1)
            else:
                path = get(
                    {"2025-06": "uk25", "2025-12": "crimeuk"}.get(
                        period, city + "-" + period
                    ),
                    url(city, period),
                )
                bounds = CITIES[city][-1]
            rows = (
                json.loads(path.read_bytes())
                if city == "lon"
                else list(csv.DictReader(path.open()))
            )
            assert 0 < len(rows) < (60000 if city == "ny" else 50000)
            totals = Counter()
            coords = []
            for row in rows:
                p = row.get("location") or row
                try:
                    y, x = (
                        float(p.get("latitude") or p["lat"]),
                        float(p.get("longitude") or p["lon"]),
                    )
                except (KeyError, ValueError, TypeError):
                    continue
                if not (bounds[0] <= y <= bounds[1] and bounds[2] <= x <= bounds[3]):
                    continue
                coords.append((y, x))
                if city == "chi":
                    totals[int(row["date"][11:13])] += 1
            for metres in [100, 250, 500]:
                dy = metres / 111195
                dx = dy / math.cos(math.radians(lat0))
                bins = Counter(
                    (math.floor(y / dy), math.floor(x / dx)) for y, x in coords
                )
                cells = [[i, j, n] for (i, j), n in sorted(bins.items()) if n >= 5]
                assert cells
                result[f"{city}/{period}/{metres}"] = dict(
                    dx=dx,
                    dy=dy,
                    cells=cells,
                    valid=len(coords),
                    excluded=len(rows) - len(coords),
                    hours=[totals[i] for i in range(24)] if totals else [],
                )
            print(city, period, len(coords), len(cells), flush=True)
    pack("fine", result)
    stations = read(
        "stops", "https://data.cityofchicago.org/resource/8pix-ypme.json?$limit=2000"
    )
    stops = {
        r["map_id"]: [
            r["station_name"],
            float(r["location"]["latitude"]),
            float(r["location"]["longitude"]),
        ]
        for r in stations
    }
    parks = []
    for f in read(
        "park", "https://data.cityofchicago.org/resource/ejsh-fztr.geojson?$limit=1000"
    )["features"]:
        if f.get("geometry"):
            c = shape(f["geometry"]).representative_point()
            parks.append(
                [
                    f["properties"].get("label") or f["properties"]["park"],
                    round(c.y, 6),
                    round(c.x, 6),
                ]
            )
    routes = read(
        "route",
        "https://router.project-osrm.org/route/v1/driving/-87.634,41.88;-87.62,41.897?alternatives=true&overview=full&geometries=geojson",
    )["routes"]
    pack(
        "context-chi",
        dict(
            stops=list(stops.values()),
            parks=parks,
            routes=[
                dict(
                    duration=r["duration"],
                    distance=r["distance"],
                    line=r["geometry"]["coordinates"],
                )
                for r in routes
            ],
        ),
    )


if __name__ == "__main__":
    grids()
    admin()

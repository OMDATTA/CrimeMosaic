"""Build additional city, region and country snapshots from public downloads."""

import base64, csv, gzip, io, json, math, sys, zipfile
from collections import Counter, defaultdict
from pathlib import Path

root = Path(sys.argv[1])
dest = Path("public/data")


def emit(key, data):
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    (dest / (key + ".txt")).write_bytes(
        base64.b64encode(gzip.compress(payload, mtime=0))
    )


def pack(key, counts, step, excluded, hints=None):
    rows = [[*k, v] for k, v in sorted(counts.items())]
    print(key, len(rows), sum(counts.values()), excluded, flush=True)
    assert rows and len({r[0] for r in rows}) == 2
    emit(
        key,
        dict(rows=rows, dx=step[1], dy=step[0], excluded=excluded, hints=hints or {}),
    )


india = {
    "Bengaluru City": ("blr", 12.97, 77.59, 0.003),
    "Mysuru City": ("mys", 12.31, 76.65, 0.005),
    "Mangaluru City": ("mng", 12.88, 74.85, 0.005),
    "Hubballi Dharwad City": ("hub", 15.4, 75.07, 0.005),
    "Belagavi City": ("bel", 15.85, 74.5, 0.005),
    "Kalaburagi City": ("kal", 17.33, 76.83, 0.005),
}


def fir():
    records = defaultdict(list)
    excluded = Counter()
    with zipfile.ZipFile(root / "ka2") as z, z.open("FIR_Details_Data.csv") as stream:
        for row in csv.DictReader(
            io.TextIOWrapper(stream, encoding="utf8", errors="replace")
        ):
            state = row["District_Name"].strip()
            year = row["FIR_YEAR"]
            if state not in india or year not in ("2022", "2023"):
                continue
            key, lat, lon, step = india[state]
            try:
                y, x = float(row["Latitude"]), float(row["Longitude"])
                if not (abs(y - lat) < 0.21 and abs(x - lon) < 0.24):
                    raise ValueError
                records[state].append(
                    (
                        year,
                        round(y, 5),
                        round(x, 5),
                        row["CrimeGroup_Name"].strip().title(),
                        row["UnitName"].strip(),
                    )
                )
            except (TypeError, ValueError):
                excluded[key] += 1
    for state, records in records.items():
        key, lat, lon, step = india[state]
        repeats = Counter((y, x) for _, y, x, _, _ in records)
        counts = Counter()
        hints = defaultdict(Counter)
        for year, y, x, typ, unit in records:
            if repeats[y, x] >= 10:
                excluded[key] += 1
                continue
            i, j = math.floor(y / step), math.floor(x / step)
            counts[year, i, j, typ] += 1
            hints[f"{year}:{i}:{j}"][unit] += 1
        pack(
            key,
            counts,
            (step, step),
            excluded[key],
            {
                k: v.most_common(1)[0][0]
                for k, v in hints.items()
                if sum(v.values()) >= 5
            },
        )


def other():
    for key in ["bir", "bri", "lee", "car", "ny", "la"]:
        counts = Counter()
        hints = defaultdict(Counter)
        excluded = 0
        us = key in ("ny", "la")
        dy, dx = (0.008, 0.01) if us else (0.002, 0.003)
        for m in ["5", "6"]:
            month = "2024-0" + m
            if us:
                with (root / (key + m)).open() as f:
                    rows = list(csv.reader(f))[1:]
                assert len(rows) < 70000
            else:
                rows = [
                    (
                        r["month"],
                        r["category"],
                        r["location"]["latitude"],
                        r["location"]["longitude"],
                        r["location"]["street"]["name"],
                    )
                    for r in json.loads((root / (key + "0" + m)).read_text())
                ]
            for date, typ, y, x, *street in rows:
                assert date[:7] == month
                try:
                    y, x = float(y), float(x)
                    if (
                        not math.isfinite(y + x)
                        or (
                            key == "ny"
                            and not (40.45 < y < 40.95 and -74.3 < x < -73.68)
                        )
                        or (
                            key == "la"
                            and not (33.65 < y < 34.36 and -118.7 < x < -118.13)
                        )
                    ):
                        raise ValueError
                except ValueError:
                    excluded += 1
                    continue
                i, j = math.floor(y / dy), math.floor(x / dx)
                counts[month, i, j, typ.replace("-", " ").title()] += 1
                if street:
                    hints[f"{month}:{i}:{j}"][street[0]] += 1
        pack(
            key,
            counts,
            (dy, dx),
            excluded,
            {
                k: v.most_common(1)[0][0]
                for k, v in hints.items()
                if sum(v.values()) >= 5
            },
        )


def regional():
    countries = defaultdict(dict)
    for r in json.load((root / "wb").open())[1]:
        if r["value"] != None and r["date"] >= "2010":
            countries[r["countryiso3code"]][r["date"]] = round(r["value"], 3)
    canada = defaultdict(dict)
    with zipfile.ZipFile(root / "canada") as z, z.open("35100026.csv") as f:
        for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")):
            if (
                r["REF_DATE"] >= "2018"
                and r["Statistics"] == "Crime severity index"
                and r["VALUE"]
            ):
                canada[r["GEO"].split(" [")[0]][r["REF_DATE"]] = float(r["VALUE"])
    argentina = defaultdict(dict)
    for file, enc in [("arprov", "latin1"), ("ardep", "utf8")]:
        for r in csv.DictReader((root / file).open(encoding=enc), delimiter=";"):
            if (
                r["anio"] < "2018"
                or r["codigo_delito_snic_id"] != "1"
                or not r["cantidad_victimas"].isdigit()
            ):
                continue
            name = r["provincia_nombre"]
            if file == "ardep":
                name = r["departamento_nombre"] + ", " + name
            argentina[name][r["anio"]] = int(r["cantidad_victimas"])
    print(len(argentina), len(canada), countries.keys())
    emit("series", dict(countries=countries, canada=canada, argentina=argentina))


if __name__ == "__main__":
    other()
    regional()
    fir()

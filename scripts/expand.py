"""Aggregate new sources without committing the original CSV or street-level locations."""

import base64, csv, gzip, json, math, sys
from pathlib import Path
from collections import Counter


def pack(name, data):
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    Path("public/data/" + name + ".txt").write_bytes(
        base64.b64encode(gzip.compress(payload, mtime=0))
    )


def india(path):
    with open(path, encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames[6:]
        assert len(fields) == 25
        rows = []
        for r in reader:
            values = [float(r[k]) for k in fields]
            if not all(v >= 0 and v.is_integer() for v in values):
                raise ValueError("Expected integer counts")
            rows.append(
                [
                    r["year"],
                    r["state_name"],
                    r["district_name"],
                    r["registration_circles"],
                    *map(int, values),
                ]
            )
    print("India", len(rows), sum(r[4] for r in rows if r[0] == "2022"))
    pack("india", dict(fields=fields, rows=rows))


def city(name, records, lat, lon, category, bounds):
    counts = Counter()
    dropped = 0
    a, b, c, d = bounds
    for row in records:
        date = (row.get("fecha") or row.get("DATE"))[:7]
        if date not in ("2024-05", "2024-06"):
            continue
        try:
            y, x = float(row[lat]), float(row[lon])
            if not (a <= y <= b and c <= x <= d):
                raise ValueError
            counts[
                date, math.floor(y / 0.01), math.floor(x / 0.013), row[category]
            ] += 1
        except (TypeError, ValueError):
            dropped += 1
    rows = [[*k, v] for k, v in sorted(counts.items())]
    print(
        name,
        [sum(r[-1] for r in rows if r[0] == m) for m in ["2024-05", "2024-06"]],
        dropped,
    )
    if len({r[0] for r in rows}) != 2:
        raise ValueError("Both months required")
    pack(name, dict(rows=rows, excluded=dropped, dy=0.01, dx=0.013))


def montreal(files):
    for file, month in zip(files, ["2024-05", "2024-06"], strict=True):
        obj = json.loads(Path(file).read_text())["result"]
        if obj["total"] != len(obj["records"]):
            raise ValueError("Incomplete response")
        for row in obj["records"]:
            if row["DATE"].startswith(month):
                yield row


if __name__ == "__main__":
    india(sys.argv[1])
    city(
        "mtl",
        montreal(sys.argv[2:4]),
        "LATITUDE",
        "LONGITUDE",
        "CATEGORIE",
        (45.39, 45.72, -74.02, -73.45),
    )
    with open(sys.argv[4], encoding="utf-8-sig") as f:
        city(
            "ba",
            csv.DictReader(f),
            "latitud",
            "longitud",
            "tipo",
            (-34.72, -34.5, -58.55, -58.31),
        )

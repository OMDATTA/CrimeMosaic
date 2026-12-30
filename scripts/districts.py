"""Build searchable historical district layers from the files in district-inputs.json."""

import base64, csv, io, json, gzip, sys, zipfile
from collections import defaultdict
from pathlib import Path
from shapely.geometry import shape, mapping
from shapely.ops import unary_union, polylabel
from openpyxl import load_workbook

root = Path(sys.argv[1])
dest = Path("public/districts")


def features(k):
    return json.loads((root / k).read_text())["features"]


def grouped(k, aliases):
    groups = defaultdict(list)
    for f in features(k):
        name = f["properties"]["neighbourhood_group"]
        if name:
            groups[aliases.get(name, name)].append(shape(f["geometry"]).buffer(0))
    return {name: unary_union(gs) for name, gs in groups.items()}


def round_coords(a):
    return [round_coords(x) for x in a] if isinstance(a, (tuple, list)) else round(a, 5)


def emit(k, regions, cats, records, expected, tol=0.00025, detail=None):
    assert len(regions) == expected, (k, len(regions))
    parts = []
    for name, g in regions.items():
        geo = mapping(g.simplify(tol))
        geo["coordinates"] = round_coords(geo["coordinates"])
        label = polylabel(
            max(getattr(g, "geoms", [g]), key=lambda p: p.area).simplify(tol),
            tolerance=0.0001,
        )
        parts.append([name, geo, [round(label.y, 5), round(label.x, 5)]])
    for t, rows in records.items():
        assert rows.keys() == regions.keys(), (
            t,
            regions.keys() - rows.keys(),
            rows.keys() - regions.keys(),
        )
        assert all(
            len(a) == len(cats)
            and all(x is None or isinstance(x, int) and x >= 0 for x in a)
            for a in rows.values()
        )
    obj = dict(parts=parts, records=records, cats=cats, detail=detail or {})
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
    (dest / (k + ".txt")).write_bytes(base64.b64encode(gzip.compress(data, mtime=0)))
    print(
        k,
        len(parts),
        sorted(records),
        sum(
            sum(v is None for v in row)
            for rows in records.values()
            for row in rows.values()
        ),
        flush=True,
    )


def berlin():
    g = grouped(
        "berlin",
        {
            "Charlottenburg-Wilm.": "Charlottenburg-Wilmersdorf",
            "Templehof - Schöneberg": "Tempelhof-Schöneberg",
        },
    )
    g = {n.replace(" - ", "-"): p for n, p in g.items()}
    book = load_workbook(root / "de.xlsx", read_only=True, data_only=True)
    records, detail = {}, {}
    for y in ["2022", "2023", "2024", "2025"]:
        rows = records[y] = {}
        children = detail[y] = {}
        for r in book["Fallzahlen_" + y].values:
            code = str(r[0])
            if len(code) != 6 or not code.isdigit() or not 1 <= int(code[:2]) <= 12:
                continue
            v = [r[i] for i in (2, 3, 5, 8, 11, 12)]
            if code.endswith("0000"):
                parent = r[1].strip()
                rows[parent] = v
                children[parent] = {}
            else:
                children[parent][r[1]] = v
    emit(
        "berlin",
        g,
        [
            "Recorded offences",
            "Robbery",
            "Bodily harm",
            "Theft",
            "Bicycle theft",
            "Residential burglary",
        ],
        records,
        12,
        detail=detail,
    )


def madrid():
    g = grouped("madrid", {})
    records = {}
    for i, m in enumerate(
        "Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(),
        1,
    ):
        if i not in [1, 3, 5, 6, 7, 8, 11]:
            continue
        sheet = load_workbook(
            root / (m + ".xlsx"), read_only=True, data_only=True
        ).worksheets[0]
        a = {r[0].strip(): list(r[1:6]) for r in list(sheet.values)[3:24]}
        records[f"2024-{i:02}"] = {n: a[n.upper()] for n in g}
    emit(
        "madrid",
        g,
        [
            "Property-related actions",
            "Person-related actions",
            "Weapon possession",
            "Drug possession",
            "Drug consumption",
        ],
        {
            t: {n: [v[1], v[0], *v[2:]] for n, v in rows.items()}
            for t, rows in records.items()
        },
        21,
    )


def tokyo():
    names = "Chiyoda 千代田 Chuo 中央 Minato 港 Shinjuku 新宿 Bunkyo 文京 Taito 台東 Sumida 墨田 Koto 江東 Shinagawa 品川 Meguro 目黒 Ota 大田 Setagaya 世田谷 Shibuya 渋谷 Nakano 中野 Suginami 杉並 Toshima 豊島 Kita 北 Arakawa 荒川 Itabashi 板橋 Nerima 練馬 Adachi 足立 Katsushika 葛飾 Edogawa 江戸川 Hachioji 八王子 Tachikawa 立川 Musashino 武蔵野 Mitaka 三鷹 Ome 青梅 Fuchu 府中 Akishima 昭島 Chofu 調布 Machida 町田 Koganei 小金井 Kodaira 小平 Hino 日野 Higashimurayama 東村山 Kokubunji 国分寺 Kunitachi 国立 Fussa 福生 Komae 狛江 Higashiyamato 東大和 Kiyose 清瀬 Higashikurume 東久留米 Musashimurayama 武蔵村山 Tama 多摩 Inagi 稲城 Hamura 羽村 Akiruno あきる野 Nishitokyo 西東京".split()
    jp = dict(zip(names[::2], names[1::2]))
    g = {}
    key = {}
    for f in features("tokyo"):
        n, s = f["properties"]["neighbourhood"].split()
        if s not in ("Ku", "Shi"):
            continue
        label = jp[n] + ("区" if s == "Ku" else "市")
        key[label] = n + " · " + label
        g[key[label]] = shape(f["geometry"])
    records = {}
    detail = {}
    for i in range(4, 8):
        rows = records[str(i + 2018)] = {}
        children = detail[str(i + 2018)] = {name: {} for name in key.values()}
        for r in csv.reader((root / f"R{i}").open(encoding="cp932")):
            unit = next((n for n in key if r[0].startswith(n)), None)
            if unit and r[0] not in (unit, unit + "計"):
                children[key[unit]][r[0]] = [int(r[j]) for j in (1, 3, 11, 23, 30, 33)]
            if r[0].endswith("計") and r[0][:-1] in key:
                rows[key[r[0][:-1]]] = [int(r[j]) for j in (1, 3, 11, 23, 30, 33)]
        for name, v in rows.items():
            assert [sum(col) for col in zip(*children[name].values())] == v, (i, name)
    emit(
        "tokyo",
        g,
        [
            "Recorded offences",
            "Robbery",
            "Theft by entry",
            "Bicycle theft",
            "Shoplifting",
            "Fraud",
        ],
        records,
        49,
        detail=detail,
    )


def seoul():
    g = {}
    key = {}
    for f in features("seoul"):
        p = f["properties"]
        key[p["name"]] = p["name_eng"] + " · " + p["name"]
        g[key[p["name"]]] = shape(f["geometry"])
    with zipfile.ZipFile(root / "k2.zip") as z:
        file = next(k for k in z.namelist() if k.endswith("/crime_data_tidy.csv"))
        records = defaultdict(lambda: defaultdict(dict))
        for n, y, kind, status, value in csv.reader(
            io.TextIOWrapper(z.open(file), encoding="utf-8-sig")
        ):
            if status == "발생":
                records[y][key[n]][kind] = int(value)
    data = {
        y: {
            n: [v[t] for t in ["소계", "살인", "강도", "강간·강제추행", "절도", "폭력"]]
            for n, v in rows.items()
        }
        for y, rows in records.items()
    }
    for rows in data.values():
        for a in rows.values():
            assert a[0] == sum(a[1:]), a
    emit(
        "seoul",
        g,
        [
            "Five major offences",
            "Homicide",
            "Robbery",
            "Sexual violence",
            "Theft",
            "Violence",
        ],
        data,
        25,
    )


def france():
    metrics = [
        "Vols sans violence contre des personnes",
        "Cambriolages de logement",
        "Vols de véhicule",
        "Vols dans les véhicules",
        "Vols avec armes",
    ]
    cats = [
        "Nonviolent theft · victims heard",
        "Home burglaries",
        "Vehicle theft · vehicles",
        "Theft from vehicles · vehicles",
        "Armed theft",
    ]
    g = {f["properties"]["code"]: shape(f["geometry"]) for f in features("frarr2")}
    records = defaultdict(lambda: defaultdict(lambda: [None] * len(metrics)))
    with gzip.open(root / "fr.gz", "rt", encoding="utf-8-sig") as f:
        for line in f:
            if line[1:6] not in g:
                continue
            code, y, kind, _, v, _, flag, *_ = next(csv.reader([line], delimiter=";"))
            if kind in metrics and flag == "diff" and v.isdigit():
                records[y][code][metrics.index(kind)] = int(v)
    for city, start, n in [
        ("paris", 75100, 20),
        ("lyon", 69380, 9),
        ("marseille", 13200, 16),
    ]:
        names = {
            str(start + i): str(i) + ("er" if i == 1 else "e") + " arrondissement"
            for i in range(1, n + 1)
        }
        emit(
            city,
            {v: g[k] for k, v in names.items()},
            cats,
            {y: {v: rows[k] for k, v in names.items()} for y, rows in records.items()},
            n,
            0.00012,
        )


if __name__ == "__main__":
    for fn in [berlin, madrid, tokyo, seoul, france]:
        fn()

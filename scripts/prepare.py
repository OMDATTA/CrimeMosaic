"""Convert local Chicago CSVs (including ZIP members) into a bounded monthly atlas."""

import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

import duckdb


def quote(s):
    return "'" + str(s).replace("'", "''") + "'"


def files(paths, root):
    for p in paths:
        if p.suffix.lower() == ".csv":
            yield p
        elif p.suffix.lower() == ".zip":
            with zipfile.ZipFile(p) as z:
                for member in z.infolist():
                    if not member.filename.lower().endswith(".csv"):
                        continue
                    if member.file_size > shutil.disk_usage(root).free // 2:
                        raise ValueError("Insufficient scratch space")
                    target = root / "input.csv"
                    with z.open(member) as src, target.open("wb") as f:
                        shutil.copyfileobj(src, f, 1024 * 1024)
                    yield target
                    target.unlink()
        else:
            raise ValueError("Use CSV or ZIP files")


def prepare(paths, output, year):
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        db = duckdb.connect(str(root / "staging.duckdb"))
        db.execute(
            "SET memory_limit='512MB'; SET threads=2; SET preserve_insertion_order=false"
        )
        db.execute(
            "create table raw(key varchar, stamp timestamp, lat double, lng double, category varchar, revised timestamp)"
        )
        for path in files(paths, root):
            relation = (
                "read_csv("
                + quote(path)
                + ",header=true,all_varchar=true,strict_mode=true)"
            )
            columns = {
                c[0].lower().strip().replace("_", " "): '"'
                + c[0].replace('"', '""')
                + '"'
                for c in db.execute("describe select * from " + relation).fetchall()
            }

            def col(*names, columns=columns, path=path):
                for k in names:
                    if k in columns:
                        return columns[k]
                raise ValueError(f"Expected {names} in {path.name}")

            id_ = col("id", "incident id")
            time = col("date", "timestamp", "incident date")
            lat = col("latitude", "lat")
            lng = col("longitude", "lng", "lon")
            category = col("primary type", "category")
            update = columns.get("updated on") or columns.get("updated at")
            revised = (f"coalesce(try_cast({update} as timestamp),try_strptime({update},['%m/%d/%Y %I:%M:%S %p','%m/%d/%Y %H:%M:%S','%m/%d/%Y']))" if update else "NULL")
            db.execute(
                f"""insert into raw select nullif(trim({id_}),''), coalesce(try_cast({time} as timestamp),try_strptime({time},['%m/%d/%Y %I:%M:%S %p','%m/%d/%Y %H:%M:%S','%m/%d/%Y'])),try_cast({lat} as double),try_cast({lng} as double),coalesce(nullif(trim({category}),''),'Unknown'), {revised} from {relation}"""
            )
        db.execute(
            """create view valid as select * from raw where key is not null and stamp is not null and lat between 41.60 and 42.10 and lng between -87.96 and -87.48"""
        )
        db.execute(
            """create table unique_rows as select * from valid qualify row_number() over (partition by key order by revised desc nulls last,stamp desc,lat,lng,category)=1"""
        )
        total, valid, distinct = [
            db.execute("select count(*) from " + t).fetchone()[0]
            for t in ["raw", "valid", "unique_rows"]
        ]
        db.execute(
            """create table bins as select strftime(stamp,'%Y-%m') as period,floor(lat/.01)::integer as y,floor(lng/.013)::integer as x,category,count(*) as n from unique_rows where year(stamp)=? group by all order by all""",
            [year],
        )
        rows = db.execute("select * from bins").fetchall()
        if not rows:
            raise ValueError("No usable Chicago rows for selected year")
        if len(rows) > 200000:
            raise ValueError("Too many cells. Reduce category cardinality.")
        if len({r[3] for r in rows}) > 500 or any(len(r[3])>70 for r in rows):
            raise ValueError("Use at most 500 category labels of at most 70 characters")
        conflicts = db.execute("""select count(*) from (
            select key from valid group by key
            having count(distinct (stamp,lat,lng,category))>1
        )""").fetchone()[0]
        quality = {
            "conflicts": conflicts,
            "input": total,
            "excluded": total - valid,
            "duplicates": valid - distinct,
            "outsideYear": distinct - sum(r[4] for r in rows),
            "selected": sum(r[4] for r in rows),
        }
        output.parent.mkdir(exist_ok=True, parents=True)
        db.execute(
            "copy bins to "
            + quote(output.with_suffix(".parquet"))
            + " (format parquet, compression zstd)"
        )
        output.with_suffix(".json").write_text(
            json.dumps(
                dict(dy=0.01, dx=0.013, rows=rows, **quality), separators=(",", ":")
            )
        )
        db.close()
        print(json.dumps(quality))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--output", type=Path, default=Path("private/chicago.json"))
    args = parser.parse_args()
    prepare(args.files, args.output, args.year)

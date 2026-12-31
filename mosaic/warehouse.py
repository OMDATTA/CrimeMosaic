"""Version and index public aggregate archives in the optional Compose deployment."""

import base64
import gzip
import json
import hashlib
from pathlib import Path
import psycopg


def snapshots(root):
    for path in sorted(root.glob("*.txt")):
        if path.stem in {"regions", "india", "series"}:
            continue
        raw = gzip.decompress(base64.b64decode(path.read_bytes()))
        d = json.loads(raw)

        def rows(data):
            for period, i, j, label, n in data["rows"]:
                yield period, (j + 0.5) * data["dx"], (i + 0.5) * data["dy"], label, n

        yield path.stem, hashlib.sha256(raw).hexdigest(), rows(d)


def load(root):
    with psycopg.connect() as db:
        db.execute("""CREATE EXTENSION IF NOT EXISTS postgis;
        CREATE TABLE IF NOT EXISTS releases(
            city text, version text, imported timestamptz DEFAULT now(),
            PRIMARY KEY(city,version));
        CREATE TABLE IF NOT EXISTS active(city text PRIMARY KEY,version text,
            FOREIGN KEY(city,version) REFERENCES releases);
        CREATE TABLE IF NOT EXISTS cells(city text,version text,period text,
            longitude double precision,latitude double precision,category text,
            n integer CHECK(n>0),position geometry(Point,4326) GENERATED ALWAYS AS
            (ST_SetSRID(ST_MakePoint(longitude,latitude),4326)) STORED,
            FOREIGN KEY(city,version) REFERENCES releases);
        CREATE INDEX IF NOT EXISTS cell_location ON cells USING gist(position);
        CREATE INDEX IF NOT EXISTS cell_period ON cells(city,version,period);""")
        db.execute("DELETE FROM active")
        for city, version, rows in snapshots(root):
            new = db.execute(
                "INSERT INTO releases(city,version) VALUES (%s,%s) ON CONFLICT DO NOTHING RETURNING city",
                (city, version),
            ).fetchone()
            if new:
                with (
                    db.cursor() as cur,
                    cur.copy(
                        "COPY cells(city,version,period,longitude,latitude,category,n) FROM STDIN"
                    ) as stream,
                ):
                    for row in rows:
                        stream.write_row((city, version, *row))
            db.execute("INSERT INTO active VALUES (%s,%s)", (city, version))


if __name__ == "__main__":
    load(Path("dist/data"))

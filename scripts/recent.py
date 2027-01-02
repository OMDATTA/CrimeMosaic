"""Reconcile complete provider months locally. Publish only grouped counts."""
import csv
import io
import json
import math
import sqlite3
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from mosaic.sources import CITIES


def shift(day, delta):
    n = day.year * 12 + day.month - 1 + delta
    return date(n // 12, n % 12 + 1, 1)


def fetch(city, begin, end):
    host, table = CITIES[city][:2]
    fields = ("id,date,updated_on,primary_type" if city == "chi" else
              "row_id,incident_datetime,report_datetime,incident_category")
    ident, when = fields.split(",")[:2]
    where = f"{when} >= '{begin}' AND {when} < '{end}'"
    def query(**params):
        q = urlencode({"$where": where, **{"$"+k: v for k, v in params.items()}})
        with urlopen(f"https://{host}/resource/{table}.csv?{q}", timeout=100) as r:
            return list(csv.reader(io.StringIO(r.read().decode("utf-8-sig"))))[1:]
    total = int(query(select="count(*)")[0][0])
    if not total:
        raise ValueError("Empty source window")
    rows = []
    for offset in range(0, total, 25000):
        rows.extend(query(select=fields+",latitude,longitude", order=ident, limit=25000, offset=offset))
    if len(rows) != total or len({r[0] for r in rows}) != total:
        raise ValueError("Source changed during pagination")
    return rows


def setup(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS reports(
      city TEXT, id TEXT, occurred TEXT, reported TEXT, updated TEXT, published TEXT,
      category TEXT, i INTEGER, j INTEGER, PRIMARY KEY(city,id));
    CREATE INDEX IF NOT EXISTS window ON reports(city,occurred);
    CREATE VIRTUAL TABLE IF NOT EXISTS cells USING rtree(rowid,south,north,west,east);
    CREATE TRIGGER IF NOT EXISTS prune AFTER DELETE ON reports BEGIN
      DELETE FROM cells WHERE rowid=old.rowid;
    END;
    """)


def reconcile(db, city, start, end, rows):
    dy, dx, (s,n,w,e) = CITIES[city][4:]
    old = {r[0]:r for r in db.execute(
        "SELECT id,occurred,reported,updated,published,category,i,j FROM reports WHERE city=? AND occurred>=? AND occurred<?",
        (city,str(start),str(end)))}
    current = {}
    quality = Counter()
    for ident, stamp, other, category, lat, lon in rows:
        if not ident or not start <= datetime.fromisoformat(stamp).date() < end:
            raise ValueError("Invalid identity or period")
        if other:
            datetime.fromisoformat(other)
        i = j = None
        if lat and lon and s <= float(lat) <= n and w <= float(lon) <= e:
            i,j = math.floor(float(lat)/dy),math.floor(float(lon)/dx)
        reported, updated = (None,other or None) if city == "chi" else (other or None,None)
        row = (ident,stamp,reported,updated,None,category.strip() or "Unclassified",i,j)
        if ident in current:
            if current[ident] != row:
                raise ValueError("Conflicting provider IDs")
            quality["duplicates"] += 1
            continue
        current[ident] = row
        quality["rows"] += 1
        if i is None:
            quality["excluded"] += 1
    if not current or quality["excluded"] == len(current):
        raise ValueError("No usable records")
    for ident in old.keys()-current.keys():
        db.execute("DELETE FROM reports WHERE city=? AND id=?", (city,ident))
        quality["removed"] += 1
    for ident,row in current.items():
        if old.get(ident)==row:
            continue
        quality["corrected" if ident in old else "added"] += 1
        db.execute("DELETE FROM reports WHERE city=? AND id=?", (city,ident))
        key = db.execute("INSERT INTO reports VALUES(?,?,?,?,?,?,?,?,?)",(city,*row)).lastrowid
        i,j = row[-2:]
        if i is not None:
            db.execute("INSERT INTO cells VALUES(?,?,?,?,?)",(key,i*dy,(i+1)*dy,j*dx,(j+1)*dx))
    return quality


def snapshot(db, city, start, end):
    dy,dx,(s,n,w,e) = CITIES[city][4:]
    rows = db.execute("""SELECT substr(occurred,1,7),i,j,category,count(*) FROM cells c
        JOIN reports r ON r.rowid=c.rowid WHERE north>=? AND south<=? AND east>=? AND west<=?
        AND city=? AND occurred>=? AND occurred<? GROUP BY 1,2,3,4 HAVING count(*)>=5 ORDER BY 1,2,3,4""",
        (s,n,w,e,city,str(start),str(end))).fetchall()
    if not rows:
        raise ValueError("No publishable groups")
    return dict(rows=rows,dy=dy,dx=dx)


if __name__ == "__main__":
    root = Path("private")
    root.mkdir(exist_ok=True,mode=0o700)
    now = datetime.now(timezone.utc)
    start,end = shift(now,-3),shift(now,0)
    out = {}
    with sqlite3.connect(root/"recent.sqlite") as db:
        setup(db)
        for city in ("chi","sf"):
            records = []
            for k in range(3):
                records.extend(fetch(city,shift(start,k),shift(start,k+1)))
                print(city,k,len(records),flush=True)
            q = reconcile(db,city,start,end,records)
            print(city,q,flush=True)
            out[city] = dict(**snapshot(db,city,start,end),excluded=q["excluded"],total=q["rows"],
                             through=max(r[1][:10] for r in records),checked=now.date().isoformat())
        db.execute("DELETE FROM reports WHERE occurred<?",(str(start),))
    path = Path("candidate/recent.json")
    path.parent.mkdir(exist_ok=True)
    path.with_suffix(".tmp").write_text(json.dumps(out,separators=(",",":"))+"\n")
    path.with_suffix(".tmp").replace(path)

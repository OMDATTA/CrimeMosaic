"""Build a compact GeoNames locator. Run from repo root with a dump directory."""
import base64
import gzip
import json
import math
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

root = Path(sys.argv[1])
codes = {f[0]: f[2] for line in (root / "countryInfo.txt").read_text().splitlines()
         if line and not line.startswith("#") and len(f := line.split("\t")) > 3}
cities = json.loads(Path("web/locations.json").read_text())
local = defaultdict(dict)
def parse(name):
    with zipfile.ZipFile(root / (name + ".zip")) as z, z.open(name + ".txt") as rows:
        for line in rows:
            f = line.decode().split("\t")
            if f[8] in codes and (f[6] == "P" or f[7] in ("ADM3","ADM4","ADM5")):
                yield f

def add(key, f, distance):
    title = f[1]
    kind = "section" if f[7]=="PPLX" else "district" if f[6]=="A" else "place"
    score = (distance, -int(f[14]), title)
    row = [title, round(float(f[4]),4), round(float(f[5]),4), kind, int(f[0])]
    if title not in local[key] or local[key][title][0] > score:
        local[key][title] = score, row

for f in parse("cities500"):
    add(codes[f[8]], f, 0)
    if f[7]=="PPLX":
        add("sub"+codes[f[8]],f,0)
for cc in "DE ES FR JP KR US IN CA GB AR".split():
    group = [(k,v) for k,v in cities.items() if v[1]==codes[cc]]
    for f in parse(cc):
        if f[7]=="PPLX":
            add("sub"+codes[cc],f,0)
        if f[7] not in ("PPLX","PPL","ADM3","ADM4","ADM5","PPLA3","PPLA4"):
            continue
        for key,(_,_,lat,lon,_) in group:
            dy = float(f[4])-lat
            if abs(dy) > .15: continue
            d = math.hypot(dy,(float(f[5])-lon)*math.cos(math.radians(lat)))*111.195
            if d <= (8 if key=="heidelberg" else 14):
                add(key,f,d)
out = {k:[r for s,r in sorted(v.values())[:(160 if k in cities else 60)]]
       for k,v in local.items()}
for k in list(out):
    if k.startswith("sub"):
        places = out.setdefault(k[3:],[])
        titles = {r[0] for r in places}
        places.extend(r for r in out.pop(k) if r[0] not in titles)
for k in cities:
    print(k,len(out.get(k,[])),[p[0] for p in out.get(k,[])[:4]])
print(len(out),sum(map(len,out.values())))
raw = json.dumps(out,ensure_ascii=False,separators=(",",":")).encode()
Path("public/localities.txt").write_bytes(base64.b64encode(gzip.compress(raw,mtime=0)))

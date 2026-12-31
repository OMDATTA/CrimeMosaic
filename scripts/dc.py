"""Build Washington DC planning clusters from DC GIS published aggregates."""
import base64
import gzip
import json
import sys
from pathlib import Path
from urllib.request import urlopen
from shapely.geometry import shape, mapping

counts_url="https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/MPD/FeatureServer/6/query?where=1%3D1&outFields=NEIGHBORHOOD_CLUSTER%2COFFENSE&returnGeometry=false&outStatistics=%5B%7B%22statisticType%22%3A%22count%22%2C%22onStatisticField%22%3A%22OBJECTID%22%2C%22outStatisticFieldName%22%3A%22total%22%7D%5D&groupByFieldsForStatistics=NEIGHBORHOOD_CLUSTER%2COFFENSE&f=json"
areas_url="https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Administrative_Other_Boundaries_WebMercator/MapServer/17/query?where=1%3D1&outFields=*&outSR=4326&f=geojson"
def read(i,url):
    if len(sys.argv)>i:
        return json.loads(Path(sys.argv[i]).read_text())
    with urlopen(url,timeout=90) as r:
        return json.load(r)
counts,areas=read(1,counts_url),read(2,areas_url)
assert not counts.get('exceededTransferLimit') and len(areas['features'])==46
lookup={}
for row in counts['features']:
    a=row['attributes']
    key=(a['NEIGHBORHOOD_CLUSTER'],a['OFFENSE'])
    assert key not in lookup
    lookup[key]=a['TOTAL']
cats=sorted({k for n,k in lookup})
records={}
parts=[]
for feature in areas['features']:
    props=feature['properties']
    name=props['NAME']
    title=name+' · '+(props['NBH_NAMES'] or 'Planning area')
    poly=shape(feature['geometry']).simplify(.0001,preserve_topology=True)
    centre=poly.representative_point()
    parts.append([title,mapping(poly),[centre.y,centre.x]])
    values=[lookup.get((name,k),0) for k in cats]
    records[title]=[sum(values),*values]
assert sum(r[0] for r in records.values())==sum(v for (n,k),v in lookup.items() if n)
raw=json.dumps(dict(parts=parts,records={'2024':records},cats=['All published offences',*cats],detail={}),separators=(',',':')).encode()
Path('public/districts/dc.txt').write_bytes(base64.b64encode(gzip.compress(raw,mtime=0)))

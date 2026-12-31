"""Chicago citywide record counts and rolling one-month hindcasts."""
import json
import sys
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode
import numpy as np
from sklearn.ensemble import RandomForestRegressor

def build(rows):
    months=[f"{y}-{m:02}" for y in range(2001,2026) for m in range(1,13)]
    if [r['period'][:7] for r in rows]!=months:
        raise ValueError("Missing or repeated month")
    y=np.array([int(r['total']) for r in rows])
    def features(i):
        return [i%12,y[i-1],y[i-2],y[i-12],y[i-3:i].mean(),y[i-12:i].mean()]
    x=np.array([features(i) for i in range(12,len(y))])
    results=[]
    for i in range(len(y)-36,len(y)):
        model=RandomForestRegressor(n_estimators=60,min_samples_leaf=3,random_state=42)
        model.fit(x[:i-12],y[12:i])
        results.append([int(y[i-1]),int(y[i-12]),round(model.predict(x[i-12:i-11])[0])])
    errors=np.array(results)-y[-36:,None]
    return dict(months=months,counts=y.tolist(),predictions=results,
                mae=abs(errors).mean(axis=0).round(1).tolist(),
                rmse=np.sqrt((errors**2).mean(axis=0)).round(1).tolist())

if __name__=='__main__':
    url='https://data.cityofchicago.org/resource/ijzp-q8t2.json?'+urlencode({
        '$select':'date_trunc_ym(date) as period,count(*) as total',
        '$group':'period','$order':'period','$where':"date < '2026-01-01'"})
    if len(sys.argv)>1:
        rows=json.loads(Path(sys.argv[1]).read_text())
    else:
        with urlopen(url,timeout=180) as r:
            rows=json.load(r)
    data=build(rows)
    print(sum(data['counts']),data['mae'],data['rmse'])
    Path('web/history.json').write_text(json.dumps(data,separators=(',',':')))

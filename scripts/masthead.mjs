import { readFileSync,writeFileSync } from 'node:fs'
import {geoOrthographic,geoPath,geoGraticule10} from 'd3-geo'
import {feature,merge} from 'topojson-client'
const raw=JSON.parse(readFileSync('node_modules/world-atlas/countries-110m.json'))
const projection=geoOrthographic().translate([935,163]).scale(217).rotate([-24,-18])
const draw=geoPath(projection).digits(0)
const land=merge(raw,raw.objects.countries.geometries)
const selected=feature(raw,raw.objects.countries).features.filter(f=>['356','826','124','840','032'].includes(f.id))
const markers=[[-.12,51.507],[79,22.4]].map(p=>{
 const [x,y]=projection(p)
 return '<g transform="translate('+x+' '+y+')"><circle r="15" fill="#ffaf56" opacity=".26"/><circle r="6" fill="#ffaf56" stroke="#fff5ce" stroke-width="2"/></g>'
}).join('')
writeFileSync('docs/atlas.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320" width="1200" height="320" role="img" aria-label="CrimeMosaic. A geographic atlas by KASKr.">
<defs><radialGradient id="sea" cx=".35" cy=".38" r=".65"><stop stop-color="#285975"/><stop offset="1" stop-color="#091a2e"/></radialGradient></defs>
<rect width="1200" height="320" fill="#081b2c"/>
<g fill="none" stroke="#4b8490"><circle cx="935" cy="163" r="238" opacity=".55"/><circle cx="935" cy="163" r="252" stroke-width="3" stroke-dasharray="1 7"/></g>
<circle cx="935" cy="163" r="217" stroke="#8fcbda" fill="url(#sea)"/>
<path fill="none" d="${draw(geoGraticule10())}" stroke="#a1dbe6" stroke-opacity=".22"/>
<path fill="#426978" d="${draw(land)}"/>
${selected.map(f=>'<path fill="#6dbfb1" d="'+(draw(f)||'')+'"/>').join('')}
${markers}
<g transform="translate(59 54)">${readFileSync('public/mark.svg','utf8').replace('viewBox','width="36" height="36" viewBox')}</g>
<g font-family="Arial, sans-serif"><text x="113" y="79" font-size="19" letter-spacing="3.8" fill="#97d6cc">A PROJECT BY KASKr</text>
<text x="54" y="190" font-weight="bold" font-size="87" letter-spacing="-3" fill="#f9f6ef">Crime<tspan fill="#67c6b7">Mosaic</tspan></text>
<text x="60" y="250" fill="#c6d8e1" font-size="26">A geographic atlas of reported incidents</text></g></svg>`)

# Reading the atlas

## Source snapshots

| Source | Period | Included rows | Latitude × longitude grid |
| --- | --- | ---: | --- |
| [Chicago Police Department](https://data.cityofchicago.org/d/ijzp-q8t2) | Jan–Jun 2024 | 125,904 | 0.010° × 0.013° |
| [San Francisco Police Department via DataSF](https://data.sfgov.org/d/wg3w-h783) | May–Jun 2024 | 17,465 | 0.006° × 0.008° |
| [Police.uk](https://data.police.uk/docs/method/crime-street/) | May–Jun 2024 | 10,536 | 0.003° × 0.005° |
| [Montréal SPVM](https://donnees.montreal.ca/dataset/actes-criminels) · CC BY 4.0 | May–Jun 2024 | 4,766 | 0.010° × 0.013° |
| [Buenos Aires · BA Data](https://data.buenosaires.gob.ar/dataset/delitos/resource/49f58c2e-21d7-4766-84e0-4bb753d28478) · CC BY | May–Jun 2024 | 25,570 | 0.010° × 0.013° |

These are counts of rows returned in the selected geographic windows. A row does not necessarily represent a distinct crime. San Francisco includes non-criminal records and multiple categories per incident. London covers a one-mile query around 51.507, −0.120 and uses approximate locations. US queries select non-null latitude and the city-specific bounding boxes in [sources.py](mosaic/sources.py) filter coordinates. Dates use the publisher's local calendar. Counts change with revisions, reporting and coverage. Avoid ranking cities or inferring individual risk.

The UK extract contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Source data retain publisher terms. [Chicago community areas](https://data.cityofchicago.org/d/igwz-8jzy) are simplified for display. Community search navigates to a representative point and does not filter reports. Tiles © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [OpenFreeMap](https://openfreemap.org/) via [OpenMapTiles](https://openmaptiles.org/). Check provider terms and capacity before high-volume use.

**Data sources → Fetch reports** for Chicago, San Francisco and London requests the selected completed month and its predecessor. A provider may publish late or revise data. Empty or capped releases fail explicitly. The atlas keeps the last loaded dataset when a fetch fails. A successful fetch changes the current session only. No background polling or real-time dispatch data.

The browser decodes Base64-encoded gzip snapshots in public/data. To rebuild from the publishers with network access, run `python -m scripts.snapshots` followed by `python scripts/study.py` and rebuild the site. To regenerate area outlines, pass a downloaded Chicago community GeoJSON to `python scripts/boundaries.py`. Source updates can change counts and require reviewing the regression expectations.

## Globe and archived layers

The globe uses [world-atlas](https://github.com/topojson/world-atlas) boundaries derived from Natural Earth. The city heat layer smooths visible counts with an adjustable Gaussian kernel (adaptive by default) and scales colour by the square root of relative intensity. The scale changes with the selection. Use grid counts for exact comparisons. Neither area nor population is normalised.

**India.** The contributed NCRB district compilation (2017–2022) has one year, state, district and registration-circle label per row, plus 25 count fields. Counts are reproduced from the supplied CSV and have not been independently reconciled with annual NCRB publications. State codes conflict in the file, so the explorer groups by name within each year. Names and boundaries can change. Select one category at a time because categories may overlap. The optional tile layout is schematic. No street coordinates were inferred.

**Montréal and Buenos Aires.** These are fixed extracts of selected police records. The converter filters by local date and geographic bounds, omitting 1,002 Montréal and 687 Buenos Aires rows with unusable or out-of-window coordinates. It counts rows by category, ignoring the Argentine quantity field. The [converter](scripts/expand.py) specifies exact bounds and field names.

To reproduce these three archives, supply the original India CSV, the complete SPVM JSON responses for [May](https://donnees.montreal.ca/api/3/action/datastore_search?resource_id=c6f482bf-bf0f-4960-8b2f-9982c211addd&q=2024-05&limit=10000) and [June](https://donnees.montreal.ca/api/3/action/datastore_search?resource_id=c6f482bf-bf0f-4960-8b2f-9982c211addd&q=2024-06&limit=10000), and the [2024 Buenos Aires CSV](https://cdn.buenosaires.gob.ar/datosabiertos/datasets/ministerio-de-justicia-y-seguridad/delitos/delitos_2024.csv).

```sh
python scripts/expand.py INDIA.csv montreal-may.json montreal-june.json delitos_2024.csv
```

## Extended coverage

The [input manifest](scripts/inputs.json) records each file name, original URL and download checksum. Download the inputs under their manifest names in a private directory. The snapshot builders consume local files. Revisions to upstream data can change counts. The national and regional datasets have separate units and must not be summed.

```sh
python scripts/coverage.py private
python scripts/extra_areas.py private
python scripts/provinces.py private
python -m scripts.calibrate
```

**Karnataka** · [Vansh Angaria, FIR Details, Kaggle](https://www.kaggle.com/datasets/vanshangaria/fir-details-karnataka-police), listed under Apache 2.0. The 2022–23 extract covers six urban filing jurisdictions. Retain finite coordinates within 0.21° latitude and 0.24° longitude of the reference city. Exclude positions repeated at least ten times after rounding to five decimals across both years within the city. This heuristic reduces possible placeholder concentrations and can also exclude legitimate repeat locations. Remaining coordinates may still reflect administrative offices. No independent completeness or address validation was possible.

Use 0.003° cells in Bengaluru and 0.005° cells elsewhere in Karnataka. These six heatmaps use log(1 + intensity) relative to the peak to reveal smaller peaks. The selected cell’s count remains unsmoothed. Filing unit hints use the most frequent unit across all categories in a cell-year. A filing unit is not a boundary. Includes non-crime records such as accidents and missing-person reports. Avoid interpreting changes as trends in underlying crime. [DataMeet BBMP](https://github.com/datameet/Municipal_Spatial_Data/tree/master/Bangalore) provides simplified reference geometry for 243 Bengaluru wards. DataMeet outlines retain their attribution and share-alike terms.

**US and UK** · [New York complaints](https://data.cityofnewyork.us/d/qgea-i56i) and [Los Angeles reports](https://data.lacity.org/d/2nrs-mtv8) use occurrence dates, bounded coordinates and 0.008° × 0.010° cells. The four new [Police.uk](https://data.police.uk/docs/method/crime-street/) snapshots use a one-mile query and 0.002° × 0.003° cells. Street labels are approximate and show the most frequent published label in the cell-month. New York, Los Angeles and Bristol use additional Inside Airbnb reference outlines, with Bristol clipped to the study disk.

**Regional and national records** · [Statistics Canada table 35-10-0026-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3510002601) supplies a weighted severity index. [Argentina SNIC](https://www.argentina.gob.ar/seguridad/estadisticascriminales/bases-de-datos) supplies intentional homicide victim counts, category 1, by province and department. Select a year to rerank provinces. The regional selectors also include publisher-defined special areas. Base maps adapt [geoBoundaries](https://www.geoboundaries.org/) ADM1 simplified geometry from Statistics Canada (Open Government Licence Canada 2.0) and Wikimedia (CC BY 2.5). Small islands are simplified or omitted. [World Bank / UNODC](https://data.worldbank.org/indicator/VC.IHR.PSRC.P5) provides national intentional homicide rates per 100,000 from 2010 where reported. Missing years are omitted. Rates and dates vary by country.

**Press extracts** · The linked sources in [Context.tsx](web/Context.tsx) supply individual published statistics for Delhi, Tokyo, Seoul, Paris, Berlin and Barcelona. Dates, jurisdiction and offence types differ. They are manually curated context, excluded from heatmaps and clustering.

## District maps

Colour groups rank available counts within a city, period and measure. Grey marks missing or withheld figures. Population, foot traffic and reporting practices vary across districts. A shaded polygon gives no information about individual addresses or personal risk. Local breakdowns appear as tables where the source provides figures below the mapped level.

| Map | Coverage | What the records measure |
| --- | --- | --- |
| Paris, Lyon and Marseille | 45 arrondissements, 2016–25 | Five [SSMSI](https://www.data.gouv.fr/datasets/bases-statistiques-communale-departementale-et-regionale-de-la-delinquance-enregistree-par-la-police-et-la-gendarmerie-nationales) measures joined to [municipal boundaries](https://geo.api.gouv.fr/) by code. Only released figures are shown. |
| Berlin | 12 districts, 2022–25 | [Police atlas](https://www.berlin.de/polizei/service/kriminalitaetsatlas/) offence counts and local reporting areas. Citywide reports without district assignments are excluded. |
| Madrid | 21 districts, 2024 | [Municipal police actions](https://datos.madrid.es/dataset/212616-0-policia-estadisticas) in January, March, May–August and November. The other five monthly downloads were unavailable. No annual estimate is inferred. |
| Tokyo | 23 wards and 26 cities, 2022–25 | [Metropolitan Police](https://www.keishicho.metro.tokyo.lg.jp/about_mpd/jokyo_tokei/jokyo/ninchikensu.html) counts. The builder checks local sums against each published total. Towns and villages are outside this layer. |
| Seoul | 25 districts, 2014–24 | Occurrences in five offence categories from a [public transcription](https://github.com/leeseny09/Seoul-Crime-CCTV-Analysis) of [OA-759](https://data.seoul.go.kr/dataList/OA-759/S/1/datasetView.do). Each subtotal is checked against the category sum. |

Berlin, Madrid and Tokyo use simplified September 2026 [Inside Airbnb](https://insideairbnb.com/get-the-data/) boundaries (CC BY 4.0), grouped by district where needed. Seoul uses [2013 KOSTAT boundaries](https://github.com/southkorea/seoul-maps). All periods use the same reference geometry for each city. Historical boundaries may differ.

To rebuild, install requirements-data.txt, save the [district inputs](scripts/district-inputs.json) under their listed names in a private directory, compare SHA-256 checksums and run `python scripts/districts.py private` from the repository root. The site loads one compressed snapshot per city.

## Reading area colours

The Areas view ranks named areas by the sum of **displayed** cell counts and colours them in five rank bands. Counts are assigned by point-in-polygon at each grid centre. A cell can cross boundaries. Close ranks may receive different colours, and filtering recomputes the bands. Grey includes unmatched cells, which remain in the grid. Areas without a matched cell have no assigned count. A shaded polygon does not establish a uniform level of activity throughout it.

Selecting an area opens its highest-count cell. Dimensions approximate north–south and east–west distances at the centre latitude. The detail view lists up to two leading categories with at least five rows each when all categories are selected. GeoJSON exports each displayed cell as a closed longitude/latitude polygon, its centre’s area and an optional zero-based cluster label (−1 means noise). Cluster centroids can lie outside member cells.

- Chicago uses the city’s community areas. For San Francisco, Montréal, Buenos Aires and London, the simplified outlines adapt [Inside Airbnb’s neighbourhood files](https://insideairbnb.com/get-the-data/) with attribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). These definitions vary from neighbourhoods to boroughs. Reference boundaries can postdate the records. Download the [listed snapshots](scripts/boundary-sources.txt) as sf.geojson, mtl.geojson, ba.geojson and lon.geojson. Run `python scripts/places.py DIRECTORY` followed by `python scripts/london.py` to clip London to its one-mile sample. The dashed ring shows the search extent.
- India uses [COVID19India’s TopoJSON](https://github.com/covid19india/covid19india-react/blob/master/public/maps/india.json) as a reference outline. The explorer joins district names inside each state, ignoring punctuation, spacing, initial “The” and case, with ampersands normalized to “and”. Unmatched rows remain available in the list and export. Grey is missing coverage. A static boundary file cannot represent all historical changes.
- The basemap, area counts and model have different inputs. Street tiles are optional. The street-map link opens the cell or zone centre in OpenStreetMap and shares that coordinate when followed.

## Local imports

- Choose one city per file. Direct CSV uses comma delimiters and supports quoted fields. Accepted date forms include YYYY-MM, YYYY-MM-DD and US M/D/YYYY with optional time. Use geographic degrees. The generic importer rejects missing coordinates, values outside ±85° latitude or ±180° longitude, and (0,0). The default grid matches Chicago. Optional approximate metric sizes fix longitude spacing at the first accepted latitude. Keep each import local to one city. JSON arrays use the same fields.
- The worker keeps aggregates rather than raw rows. It stops above 200,000 groups or 500 categories. Select a year and use a categorical field. For a large history, import one year at a time. Browser memory and storage are device-dependent.
- The Chicago converter requires ID, date, latitude, longitude and a category. Only Chicago-area coordinates are accepted. The converter prefers the latest valid Updated On or Updated At value per ID. It then orders by incident timestamp and filters by year. Conflicts count IDs with divergent incident fields across all valid rows. Ties use ascending latitude, longitude and category. Review conflicting revisions separately. Missing IDs or dates are excluded. Invalid CSV structure stops conversion. The converter uses a 512 MB DuckDB memory setting and temporary disk for larger workloads. ZIP files expand one CSV at a time. Use trusted inputs and allow free storage for expansion and sorting.
- The browser suppresses map cells with fewer than five matching records. Totals include them. Snapshots and prepared files contain smaller aggregate bins, so display suppression alone is not a privacy guarantee. Keep confidential data and categories out of public files.
- The browser never posts the raw file to this API. Running both models sends visible cell centres and counts for two periods. External tiles can reveal the viewed area to OpenStreetMap, OpenFreeMap, NASA or the terrain host. Manual route requests disclose endpoints to the configured router. Disable them in Layers before using location or importing private geographic data. GPS requires browser permission and a secure context or localhost. Stop following to remove the marker. GPS is excluded from analytical exports.

## Cluster lab

Cell centres are projected to a local plane using a common mean latitude and 111,195 metres per degree. Limit the analysis to one city. DBSCAN uses a spatial hash, Euclidean radius and minimum neighbouring cells including the query cell. K-Means uses deterministic farthest-first initialisation, report-weighted centroids and a maximum of 50 updates. All clusters count, including those outside the current viewport. Higher thresholds change the input population.

The API measures both periods and evaluation time per algorithm. Silhouette uses up to 100 fixed-seed randomly sampled assigned cells against all assigned neighbours without weighting. Noise is excluded. A single group, all noise or all singletons has no score. Prior centres are matched once in ascending distance within an independent match distance (default 3,200 metres), without enforcing shared membership. Unmatched zones can reflect splits, merges, suppression or changed coverage. No movement of individuals is inferred.

The [offline study](scripts/study.py) uses the Chicago archive and writes [study.json](web/study.json). June benchmarks are unweighted and use a fixed 15-report threshold. The live lab uses its own controls. The space-time experiment uses DBSCAN on the maximum of distance divided by 1,600 metres and month separation, with five neighbours and at least 35 reports per cell-month. Global Moran's I uses June occupied cells and binary 1,600 m neighbours. Its one-sided permutation result is exploratory. The three monthly backtests predict April through June from earlier months only. They are insufficient to validate operational forecasts.

## City calibration

Run `python -m scripts.calibrate` before building to regenerate [the profiles](web/profiles.json). The 17 profiles cover 2,916 trials. Each city has 144 or 180 combinations of nine count floors, four or five distinct radii based on grid height rounded to 100 m, and four minimum neighbourhood sizes. DBSCAN fits anew on each request. A profile supplies starting parameters, not a stored classifier.

The search averages scores over January–May 2024 for Chicago, 2022 for Karnataka and May 2024 elsewhere. Karnataka evaluation uses 2023. Bengaluru starts at ten reports per cell to stay within the API size limit. We inspected June while refining the scoring rule, so June is an exploratory comparison, not an independent test. The original baseline uses a 35-report floor, 1,600 m radius and four cells. All scores use all categories.

- 30% separation, using nonnegative silhouette.
- 25% report coverage, using clustered reports divided by reports in all cells with at least five rows, before the candidate floor.
- 25% stability, using mean Jaccard similarity of pairs clustered together among retained cells after dropping each successive tenth of the coordinate-sorted grid in turn. Noise forms no pairs. Empty unions score zero.
- 20% diversity, computed as one minus the sum of squared cluster shares of grouped reports. This discourages a single dominant component.

Settings with undefined silhouette score zero overall. The weights express a preference for distinct groups. More groups can come at the cost of lower coverage. The procedure measures neither future crime nor risk, and the short histories limit generalisation.

## Serving

Vercel builds the Vite app at the repository root and routes /api to the FastAPI function. Use Python dependencies from requirements.txt for the API only. Offline tools and raw data do not belong in the function. The service is stateless. There is no account, hosted file storage or shared incident database.

- GET /api/v1/health and /api/v1/ready report registered algorithms and sources.
- GET /api/v1/month/{city}/{YYYY-MM} fetches one release from chi, sf or lon.
- POST /api/v1/analyze accepts JSON with current and previous arrays of lat, lng and count plus radius, minimum, match_distance and k. Limit 1,200 unique cells per period, at least five reports each, 300 KB total.
- GET /api/openapi.json describes the contract. Apply request limits and traffic quotas at the hosting layer before exposing the service to heavy traffic.


## City guides and DC

[GeoNames](https://www.geonames.org/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The rounded directory covers 245 country and territory codes, subject to globe geometry availability. Countries of at least 150,000 km² or 35 million residents generally open regions first, with exceptions listed in scripts/geography.py. The index takes up to 28 populated places per region or 70 per direct city list, prioritising featured cities. Region pins use a representative city. Simplified [Natural Earth](https://www.naturalearthdata.com/) boundaries are approximate and incomplete. India uses the existing state layer.

Across 30 featured cities, 7,276 local place entries are selected by distance, up to 390 per city within 8–26 km. Nearby places can cross boundaries. Download cities500.zip, countryInfo.txt, admin1CodesASCII.txt, admin2Codes.txt and the DE, ES, FR, JP, KR, US, IN, CA, GB and AR ZIPs from the [GeoNames dump](https://download.geonames.org/export/dump/). Install requirements-data.txt and run `python scripts/geography.py /path/to/dump /path/to/ne.zip` using the [10m admin 1 ZIP](https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip).

Street and place tiles come from [OpenFreeMap](https://openfreemap.org/) · © [OpenMapTiles](https://openmaptiles.org/) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The street extract in public/roads.txt is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Run `node scripts/roads.mjs /path/to/empty-cache` after npm ci. The saved extract includes 3,643 named segments, up to 150 per featured city. Street search uses one zoom-14 tile at a time. A highlighted segment may cover only part of the road. Tile requests disclose the viewed area and network address to map providers. Coverage depends on mapping, language and provider availability.

[City reports](web/cityReports.ts) link to each 2023–24 source. Spain includes cybercrime in provisional municipal figures. Frankfurt covers the police jurisdiction. Heidelberg uses the city yearbook. Osaka counts Penal Code offences and the previous total is calculated from the published change. Definitions differ. These totals are never distributed to streets, neighbourhoods or pins.

[MPD 2024](https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/MPD/FeatureServer/6) · [DC planning boundaries](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Administrative_Other_Boundaries_WebMercator/MapServer/17). Run `python scripts/dc.py`. Check the layer year before refreshing. This release groups 30,213 published incidents by offence and planning cluster. Four rows lacked assignments. Absent groups count as zero within this extract. Simplified polygons represent planning clusters, which can combine several neighbourhoods. Never attribute their full count to each constituent neighbourhood.

## Chicago historical evaluation

Run `python scripts/history.py` to retrieve monthly totals from Chicago dataset ijzp-q8t2. The fixed 2001–2025 window includes 8,481,505 rows regardless of geocoding. It is separate from the spatial archive. The final 36 months each use a fresh random forest (60 trees, minimum leaf size 3, seed 42) fitted to earlier months. Predictors include calendar month, lags 1, 2 and 12, and prior 3- and 12-month averages. The previous-month baseline achieved MAE 1,141.5 versus 1,197.8 for the forest. This retrospective comparison uses revised publisher records and cannot reproduce historical publication delays. Reserve future releases for prospective validation.

Browser deduplication is optional. It retains the first valid row per ID within the year filter and counts later rows assigned to a different period, grid cell or category as conflicts. Missing IDs are kept. Use the local DuckDB script for revision-aware processing. The raw ID limit is 500,000. Prepared JSON already contains aggregate groups and bypasses raw-data options.

## Chicago community archives

Run `python scripts/communities.py` to retrieve annual counts grouped by the published community area field from [Chicago Police](https://data.cityofchicago.org/d/ijzp-q8t2). The 77-name boundary file follows community code order. Missing or invalid area codes contribute only to the unassigned total. Counts below five are omitted from the area view. Historical completeness varies, particularly in early years. Boundary shapes use the existing simplified snapshot. The monthly and annual extracts may reflect different publisher revisions. Never add them together.

## Fine grids and geographic context

[The extraction script](scripts/detail.py) contains source URLs, bounding boxes, dates and consistency checks. It reuses [publisher queries](mosaic/sources.py) for Chicago, San Francisco and Police.uk. New York uses NYPD complaint start dates and LA uses LAPD occurrence dates. Each resolution uses a fixed reference latitude per city and a spherical approximation. All types are combined. Each bin must contain at least five valid reports. Coverage is the retained count divided by valid points before suppression. London covers a one-mile search around the centre. Repeated releases at multiple scales can reveal information by subtraction. These grids are for public sources only.

The regional tables use NCRB Crime in India 2022 table 1B.3 (official rates, rounded 2011 denominators), NPA 2024 table 3, Seoul district records with the 2017 Q1 population workbook mirrored by PinkWink, and French SSMSI 2025 municipal counts with INSEE denominators. Seoul rates use only 2017 counts. France uses victims of physical violence outside the family. Japan shows counts alone. Check table order against the source PDFs before publishing a refresh.

Chicago rail points use CTA stop identifiers grouped by map ID. Parks use representative interior points from Chicago Park District polygons. Neither measures walking distance to an entrance. The street lookup uses the closest segment among returned OpenFreeMap features. A nearby street or park does not establish an incident location or cause.

## Peak detection and route coverage

The automatic bandwidth minimises absolute leave-one-cell-out error on a deterministic sample of up to 350 visible cells with neighbours. Adaptive widths scale with the square root of mean count divided by local count and are clamped to 0.45–2 cells. Density uses count-weighted Gaussian kernels divided by squared width. Up to ten separated maxima are selected at occupied centres. A peak label shows the raw cell count.

The local Gi* statistic includes the focal cell and observed neighbours within two grid units. Positive scores use a two-sided normal approximation, other scores receive p = 1. Benjamini–Hochberg adjustment covers visible cells in this selection. The purple threshold is exploratory. Suppression, spatial dependence and repeated filter changes limit inference. Missing cells are unknown.

Routes are sampled at segment midpoints after subdivision to at most 20 metres. Haversine lengths weight the reported cell mean over observed portions only. Coverage uses total route length as denominator. Overlapping peak radii count a travelled segment once. Routes with little overlap with mapped cells are difficult to compare. No field estimates the probability of harm. The bundled driving example uses OSRM and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Adaptive category maps

The country index uses each original category's latest matching period. Category families and English, Hindi and Bengali aliases aid discovery without merging source counts. Unrecognised labels keep their original names. The interface does not infer legal equivalence across jurisdictions.

The atlas tests square blocks of 1, 2, 4 and 8 original cells per side. It divides the signed grid indices by the factor and rounds down, summing counts before checking the minimum of five. The first resolution with a qualifying cell wins. The scale is relative to the selected layer. Areas are assigned independently using original cell centres, including when no grid qualifies. Unmatched centres are omitted from area rankings. A wider cell can straddle several areas. Combined ranges sum available periods only. The five-report rule on category grids is a display rule. Underlying downloadable category archives can contain smaller counts.

### Added boundary coverage

- Birmingham, Leeds and Cardiff use simplified December 2023 ward boundaries from [Justice for Tenants](https://github.com/Justice-For-Tenants/uk-administrative-boundaries/tree/main/docs/2023/december). Source: Office for National Statistics licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Contains OS data © Crown copyright and database right 2024 and 2025.
- Belagavi, Hubballi–Dharwad, Kalaburagi, Mysuru and Mangaluru use subdistricts from [One Health ARTPARK's Karnataka collection](https://github.com/One-Health-ARTPARK/geography-data/tree/main/output/maps/subregions), based on KGIS and LGD. District identifiers in that order are 527, 536, 538, 545 and 534. These are taluks. Names and boundaries may differ from those in the reporting year.
- For these eight archives the extract retains polygons containing at least one archived cell centre. Karnataka geometries were simplified with Shapely coverage simplification at 0.0015 degrees. Coordinates were rounded to six decimals. These are reference areas with partial sampling, not citywide statistics.

### India and longitudinal data

The [Ministry of Home Affairs annexure of 17 March 2026](https://www.pib.gov.in/newsite/archiveContent.aspx?lang=2&reg=48&relid=286175) supplies the 36 state and UT cybercrime series. The three annual sums are checked against the published totals. This is a separate series from the contributed district compilation. Population rates reuse the comparison tables with their original units and reference years.

The atlas loads the fixed 2023–25 Chicago and San Francisco research series plus a separate post-study file. The first refresh retrieved January–November 2026 on 2 January 2027 using the [Chicago Police](https://data.cityofchicago.org/d/ijzp-q8t2) and [San Francisco](https://data.sfgov.org/d/wg3w-h783) sources and bounds in `mosaic/sources.py`. These counts cover mapped reports in retained cells, with no category breakdown. The research benchmarks still use their original releases.

Run `python -m scripts.refresh_history` from the project root to stage `candidate/history-updates.json`. The job skips the current and preceding month, rejects empty or capped responses and saves only aggregate cells with at least five reports. It replaces the candidate only when both cities succeed. Compare monthly totals, cell counts, exclusions and date continuity with the previous release before replacing `public/history-updates.json`. Run the Python tests, build and browser suite after promotion.

## Globe imagery

The app projects locally packaged textures onto an orthographic globe with the same rotation used for country hit testing. The [Blue Marble and nighttime images](https://github.com/vasturiano/three-globe/tree/master/example/img) come from the three-globe examples. The daylight composite uses the [three.js cloud layer](https://github.com/mrdoob/three.js/blob/dev/examples/textures/planets/earth_clouds_1024.png). Imagery was resized and adjusted for the canvas. See NASA's [Blue Marble](https://science.nasa.gov/resource/blue-marble/) and [Black Marble](https://science.nasa.gov/svs/black-marble-2016/) projects for background on Earth imagery. Nighttime lights are visual context only. They are not crime markers or current observations.

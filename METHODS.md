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

The UK extract contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Source data retain publisher terms. [Chicago community areas](https://data.cityofchicago.org/d/igwz-8jzy) are simplified for display. Community search navigates to a representative point and does not filter reports. Tiles © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [CARTO](https://carto.com/attributions). Check provider terms and capacity before high-volume use.

**Data sources → Fetch reports** for Chicago, San Francisco and London requests the selected completed month and its predecessor. A provider may publish late or revise data. Empty or capped releases fail explicitly. The atlas keeps the last loaded dataset when a fetch fails. A successful fetch changes the current session only. No background polling or real-time dispatch data.

The browser decodes Base64-encoded gzip snapshots in public/data. To rebuild from the publishers with network access, run `python -m scripts.snapshots` followed by `python scripts/study.py` and rebuild the site. To regenerate area outlines, pass a downloaded Chicago community GeoJSON to `python scripts/boundaries.py`. Source updates can change counts and require reviewing the regression expectations.

## Globe and archived layers

The globe uses [world-atlas](https://github.com/topojson/world-atlas) boundaries derived from Natural Earth. The city heat layer smooths visible counts with a Gaussian kernel (0.74 grid units, cutoff at two units) and scales colour by the square root of relative intensity. The scale changes with the selection. Use grid counts for exact comparisons. Neither area nor population is normalised.

**India.** The contributed NCRB district compilation (2017–2022) has one year, state, district and registration-circle label per row, plus 25 count fields. Counts are reproduced from the supplied CSV and have not been independently reconciled with annual NCRB publications. State codes conflict in the file, so the explorer groups by name within each year. Names and boundaries can change. Select one category at a time because categories may overlap. The state tiles are a schematic. No street coordinates were inferred.

**Montréal and Buenos Aires.** These are fixed extracts of selected police records. The converter filters by local date and geographic bounds, omitting 1,002 Montréal and 687 Buenos Aires rows with unusable or out-of-window coordinates. It counts rows by category, ignoring the Argentine quantity field. The [converter](scripts/expand.py) specifies exact bounds and field names.

To reproduce these three archives, supply the original India CSV, the complete SPVM JSON responses for [May](https://donnees.montreal.ca/api/3/action/datastore_search?resource_id=c6f482bf-bf0f-4960-8b2f-9982c211addd&q=2024-05&limit=10000) and [June](https://donnees.montreal.ca/api/3/action/datastore_search?resource_id=c6f482bf-bf0f-4960-8b2f-9982c211addd&q=2024-06&limit=10000), and the [2024 Buenos Aires CSV](https://cdn.buenosaires.gob.ar/datosabiertos/datasets/ministerio-de-justicia-y-seguridad/delitos/delitos_2024.csv).

```sh
python scripts/expand.py INDIA.csv montreal-may.json montreal-june.json delitos_2024.csv
```

## Local imports

- Choose one city per file. Direct CSV uses comma delimiters and supports quoted fields. Accepted date forms include YYYY-MM, YYYY-MM-DD and US M/D/YYYY with optional time. Use geographic degrees. The generic importer rejects missing coordinates, values outside ±85° latitude or ±180° longitude, and (0,0). It uses the Chicago-sized grid regardless of city. JSON arrays use the same fields.
- The worker keeps aggregates rather than raw rows. It stops above 200,000 groups or 500 categories. Select a year and use a categorical field. For a large history, import one year at a time. Browser memory and storage are device-dependent.
- The Chicago converter requires ID, date, latitude, longitude and a category. Only Chicago-area coordinates are accepted. The converter keeps the most recent valid incident timestamp per ID across inputs, then filters the requested year. Ties use ascending latitude, longitude and category. Review conflicting revisions separately. Missing IDs or dates are excluded. Invalid CSV structure stops conversion. The converter uses a 512 MB DuckDB memory setting and temporary disk for larger workloads. ZIP files expand one CSV at a time. Use trusted inputs and allow free storage for expansion and sorting.
- The browser suppresses map cells with fewer than five matching records. Totals include them. Snapshots and prepared files contain smaller aggregate bins, so display suppression alone is not a privacy guarantee. Keep confidential data and categories out of public files.
- The browser never posts the raw file to this API. Running both models sends visible cell centres and counts for two periods. Street tiles reveal the viewed area to CARTO. Disable them in Layers before using location or importing private geographic data. GPS requires browser permission and a secure context or localhost. Stop following to remove the marker. GPS is excluded from analytical exports.

## Cluster lab

Cell centres are projected to a local plane using a common mean latitude and 111,195 metres per degree. Limit the analysis to one city. DBSCAN uses a spatial hash, Euclidean radius and minimum neighbouring cells including the query cell. K-Means uses deterministic farthest-first initialisation, report-weighted centroids and a maximum of 50 updates. All clusters count, including those outside the current viewport. Higher thresholds change the input population.

The API measures both periods and evaluation time per algorithm. Silhouette uses up to 100 deterministic query cells against all assigned neighbours without weighting. Noise is excluded. A single group, all noise or all singletons has no score. Prior centres are matched once in ascending distance within two radii, without enforcing shared membership. Unmatched zones can reflect splits, merges, suppression or changed coverage. No movement of individuals is inferred.

The [offline study](scripts/study.py) uses the Chicago archive and writes [study.json](web/study.json). June benchmarks are unweighted and use a fixed 15-report threshold. The live lab uses its own controls. The space-time experiment uses DBSCAN on the maximum of distance divided by 1,600 metres and month separation, with five neighbours and at least 35 reports per cell-month. Global Moran's I uses June occupied cells and binary 1,600 m neighbours. Its one-sided permutation result is exploratory. The three monthly backtests predict April through June from earlier months only. They are insufficient to validate operational forecasts.

## Serving

Vercel builds the Vite app at the repository root and routes /api to the FastAPI function. Use Python dependencies from requirements.txt for the API only. Offline tools and raw data do not belong in the function. The service is stateless. There is no account, hosted file storage or shared incident database.

- GET /api/v1/health and /api/v1/ready report registered algorithms and sources.
- GET /api/v1/month/{city}/{YYYY-MM} fetches one release from chi, sf or lon.
- POST /api/v1/analyze accepts JSON with current and previous arrays of lat, lng and count plus radius, minimum and k. Limit 1,200 unique cells per period, at least five reports each, 300 KB total.
- GET /api/openapi.json describes the contract. Apply request limits and traffic quotas at the hosting layer before exposing the service to heavy traffic.

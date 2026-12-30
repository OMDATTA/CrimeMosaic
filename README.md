# CrimeMosaic

Explore published police records by month, compare the same grid across periods and inspect how clustering choices change the map. The crosshair follows **your device** with permission. The incident layer shows historical reports. It cannot identify an emergency in progress or tell you whether a route is safe.

**Try Chicago.** Start in June 2024 with 23,119 geolocated records. Open **Compare** to see May’s 22,206. In **Cluster lab**, change the radius, run both models and inspect which cells DBSCAN leaves out. **Export** saves aggregate CSV, GeoJSON or JSON.

## Large files

Choose **Data sources → Drop a file or browse**. CSV is read on your computer in 1 MiB chunks. Set a year for long histories. Use Date, Latitude, Longitude and optionally Primary Type. Raw JSON arrays and prepared JSON are limited to 32 MB. Files disappear from the workspace on reload. Direct import counts every row.

For overlapping Chicago extracts, use the local DuckDB converter with enough free temporary disk space. It accepts CSV and ZIP files with incident IDs, removes repeated IDs, filters by year and writes aggregate JSON and Parquet.

```sh
python -m pip install duckdb==1.4.3
python scripts/prepare.py private/part1.csv private/part2.zip --year 2024
```

Open `private/chicago.json` in **Data sources**. Keep the raw data out of Git. [Import rules and limits](METHODS.md#local-imports)

## Run locally

Use Python 3.12 and Node 22 in a fresh environment.

```sh
python -m pip install -r requirements.txt -r requirements-data.txt
npm ci
npm run build
python -m uvicorn main:app --port 8000
```

Open [localhost:8000](http://127.0.0.1:8000). In a second terminal, run `python -m unittest discover -s tests`. The [CI workflow](.github/workflows/verify.yml) exercises the production build in Chrome.

[Sources, experiments and deployment](METHODS.md) · [Apache 2.0](LICENSE)

**KASKr** — Ankita (ML), Kunal (backend and data), Sreemoyee (frontend), Krishnendu (deployment and tests).

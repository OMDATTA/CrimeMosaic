<img src="docs/atlas.svg" width="100%" alt="CrimeMosaic — A geographic atlas by KASKr" />

<p align="center"><a href="#meet-kaskr">Meet KASKr</a> · <a href="#field-guide">Field guide</a> · <a href="#large-files">Bring your own data</a> · <a href="#run-locally">Run locally</a> · <a href="METHODS.md">Methods</a></p>

**Where do reports concentrate, and how much of that pattern comes from the way we draw the map?** Open United States → Illinois → Chicago → View incident map, change the month and compare two ways of grouping the same records. In India, follow a category from a state total down to a registration circle.

## Explore the atlas

- **Start with a country.** Select an orange pin, map outline or list entry. Larger countries open states or regions first. Smaller countries generally open cities directly. Use the breadcrumb to return to a previous level.
- **Follow a street.** Try Spain → Catalonia → Barcelona → Barri Gòtic. Select a road to highlight its mapped segment, or pan and choose **Search this area**. Each of the 30 featured cities includes saved central streets. Live coverage varies.
- **Read the figures.** City totals for Barcelona, Seville, Frankfurt, Heidelberg and Osaka link to their sources. Road names and location pins carry no incident estimates.
- **Washington DC** — Open the district report for 46 planning clusters. The 2024 layer includes 30,209 assigned incidents.
- **Chicago** — Open **25 years of reports & backtests** for citywide totals from 2001 to 2025. Open **Chicago community archives** for public annual totals across 77 community areas. Use **Compare → Compare linked maps** for two archived periods on a shared scale.
- **Dataset quality & totals** — Review exclusions and duplicate counts and download a JSON summary. The archive permalink preserves city, period and category.

[Data sources and validation](METHODS.md#city-guides-and-dc) · [Operations and privacy](OPERATIONS.md)

## Meet KASKr

Four teammates built the original CrimeMosaic. Each took responsibility for a different part of the path from source file to map.

| Contributor | Original contribution |
| --- | --- |
| 🐂 **Ankita** · Machine learning | Designed the model architecture, trained and exported DBSCAN and K-Means models, and integrated inference with FastAPI. |
| 🦂 **Kunal** · Backend & data | Built API routes, prepared and validated incoming records, and integrated error logging and utility data. |
| 📖 **Sreemoyee** · Interface & cartography | Designed the landing page and workspace, including how readers see clusters, shifts and trends on the map. |
| 🖊️ **Krishnendu** · Security & delivery | Worked on request checks, rate limiting and anti-spoofing middleware, tested the application and configured Vercel deployments. |

The current edition runs clustering directly in Python. See [how the algorithms work](METHODS.md#cluster-lab).

## Field guide

Use **View reported counts** from a supported city to explore 198 areas across Paris, Lyon, Marseille, Berlin, Madrid, Tokyo, Seoul and Washington DC. Try Japan → Tokyo → Tokyo → View reported counts, select Shinjuku and change the year or offence category. Search the local breakdown or export the district layer as GeoJSON. Berlin also includes smaller reporting areas.

The [district guide](METHODS.md#district-maps) lists coverage and sources. Madrid shows municipal police activity for seven months in 2024. Grey areas have no published figure for that selection.

**Start in Bengaluru.** Select India → Karnataka → Bengaluru → View incident map. The 2023 heatmap groups FIR records in roughly 334 × 325 metre cells. Choose **Areas** to explore the ward map, search a ward by name or number, and select a row to inspect its busiest displayed cell. The 2017–22 district atlas remains a separate dataset.

**Try Austin in Chicago.** Open Chicago in June 2024, then choose Austin from the neighbourhood list. The map zooms to its busiest displayed grid cell. The panel separates that cell’s count from the wider area total. **Export → GeoJSON** saves the grid footprints with their area names.

**Cluster lab** starts with a separate DBSCAN profile for each city. In Chicago the original settings connected June’s cells into one cluster. The city profile separated three clusters, covering 42.2% of reports in cells with at least five records. [See the tradeoff and reproduce the analysis](METHODS.md#city-calibration).

| Stop | Available records | Explore |
| --- | --- | --- |
| Chicago, USA | Jan–Jun 2024 | Compare June’s 23,119 records with May’s 22,206. Change the search radius in **Cluster lab** and see which cells DBSCAN leaves ungrouped. |
| San Francisco, Montréal, Buenos Aires and central London | May–Jun 2024 | Select a shaded area, then switch between heat, circles and grid cells. Inspect the counts underneath a concentration before interpreting its colour. |
| India | 2017–2022 | Select West Bengal on the map and choose a category. Open a district to inspect its registration circles and change years to follow the counts. |
| Bengaluru, Mysuru, Mangaluru, Hubballi–Dharwad, Belagavi and Kalaburagi | 2022–23 | Explore 58,722 filtered FIR rows. Coverage varies substantially by year. |
| New York City and Los Angeles | May–Jun 2024 | Compare neighbourhood totals and inspect grid cells. |
| Birmingham, Cardiff, Leeds and Bristol | May–Jun 2024 | Explore approximate locations within one mile of each search centre. |

The 17 city archives cover **373,986 geolocated rows**. India’s **5,920 rows** contain annual counts across 25 categories and 36 states and union territories. The globe supports worldwide navigation. The directory includes 40,298 city and town entries. Report controls appear where a dataset is available.

Choose a country to explore its national homicide rate over time. Japan, South Korea, Germany, Spain and France include linked local reporting. Canada and Argentina also have provincial maps and regional time series. National and regional totals never generate point locations.

**Only your GPS position updates live**, with permission. Published records are historical. Differences in reporting, geographic coverage and definitions make comparisons of personal safety unreliable.

## Large files

Choose **Data sources → Drop a file or browse**. CSV is read on your computer in 1 MiB chunks. Set a year for long histories. Use Date, Latitude, Longitude and optionally Primary Type. Raw JSON arrays and prepared JSON are limited to 32 MB. Files disappear from the workspace on reload. Direct import counts valid rows by default. For CSVs from one source you can select multiple files and enable ID deduplication.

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

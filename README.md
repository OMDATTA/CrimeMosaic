<img src="docs/atlas.svg" width="100%" alt="CrimeMosaic — A geographic atlas by KASKr" />

<p align="center"><a href="#about-crimemosaic">About</a> · <a href="#meet-kaskr">Meet KASKr</a> · <a href="#field-guide">Field guide</a> · <a href="#how-the-analysis-works">Analysis</a> · <a href="#model-inputs-and-settings">Model settings</a> · <a href="#roadmap">Roadmap</a> · <a href="#large-files">Bring your own data</a> · <a href="#run-locally">Run locally</a> · <a href="METHODS.md">Methods</a></p>

## About CrimeMosaic

CrimeMosaic is an interactive atlas for exploring historical crime reports. It brings together public records, local geography and spatial clustering so you can investigate **where reports concentrate, how those patterns change over time and how much the result depends on the way you draw the map**.

For example, a Chicago neighbourhood can record more reports in June even as its busiest grid cell records fewer reports. CrimeMosaic lets you check both scales, compare the same offence category across months and export the cells behind the map. In India, you can follow annual counts from a state through a district to a registration circle.

| Coverage | What you can explore |
| --- | --- |
| **245 country and territory codes** | Browse 1,989 regions and 40,298 city and town entries. Places missing from the globe outlines are still searchable in the world index. |
| **30 featured cities** | Explore 7,276 local place entries and 3,643 saved street segments. Live map tiles add nearby roads where available. |
| **17 incident archives** | Filter 373,986 geolocated records by period and category, inspect grid cells and compare clusters. |
| **8 district maps** | Explore published counts across 198 areas. Five additional cities have source-linked totals for 2023 and 2024. |

**Orange pins mark places.** Select a city labelled **Reports** to see which figures are available. Geographic coverage is wider than the crime datasets. A location without a report layer has no published count in this atlas.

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

<table>
  <thead><tr><th align="left">Contributor</th><th align="left">Contribution</th></tr></thead>
  <tbody>
    <tr>
      <td><h3>🐂&nbsp;Ankita</h3><strong>Machine learning</strong></td>
      <td>Designed the model architecture, trained and exported DBSCAN and K-Means models, and integrated inference with FastAPI.</td>
    </tr>
    <tr>
      <td><h3>🦂&nbsp;Kunal</h3><strong>Backend &amp; data</strong></td>
      <td>Built API routes, prepared and validated incoming records, and integrated error logging and utility data.</td>
    </tr>
    <tr>
      <td><h3>📖&nbsp;Sreemoyee</h3><strong>Interface &amp; cartography</strong></td>
      <td>Designed the landing page and workspace, including how readers see clusters, shifts and trends on the map.</td>
    </tr>
    <tr>
      <td><h3>🖊️&nbsp;Krishnendu</h3><strong>Security &amp; delivery</strong></td>
      <td>Worked on request checks, rate limiting and anti-spoofing middleware, tested the application and configured Vercel deployments.</td>
    </tr>
  </tbody>
</table>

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

India’s **5,920 rows** contain annual counts across 25 categories and 36 states and union territories.

Choose a country to explore its national homicide rate over time. Japan, South Korea, Germany, Spain and France include linked local reporting. Canada and Argentina also have provincial maps and regional time series. National and regional totals never generate point locations.

**Only your GPS position updates live**, with permission. Published records are historical. Differences in reporting, geographic coverage and definitions make comparisons of personal safety unreliable.

## How the analysis works

1. **Choose comparable records.** Pick one city, one offence category and two periods. Keep the filters and map scale consistent so you can distinguish a change in counts from a change in the display.
2. **Check the grid.** CrimeMosaic groups coordinates into cells. The map hides cells with fewer than five matching records by default, while dataset totals still include them. This explains why adding visible counts can give a smaller number than the headline total.
3. **Compare two clustering methods.** Both use cell centres projected into metres. Try changing one setting at a time and watch which cells move between groups.
4. **Inspect the result.** Check the share of reports covered, the ungrouped cells and the separation between clusters. Export the grid as GeoJSON to examine it in another mapping tool.

| Method | Question it answers | What to watch |
| --- | --- | --- |
| **DBSCAN** | Where do nearby cells form dense groups? | Increasing the radius can join separate groups. Sparse cells may remain unassigned. |
| **K-Means** | How do the cells divide into a chosen number of groups? | Every cell gets a group. Cells with more reports pull the centre closer. |

A shift in a cluster centre can result from a change in reporting volume or coverage. It does not establish that people moved or predict where an incident will occur. [Read the evaluation methods and limitations](METHODS.md#cluster-lab).

## Model inputs and settings

The [analysis service](mosaic/analysis.py) receives **three fields per grid cell**. Latitude and longitude give the two spatial dimensions. Report count gives the cell's weight. Each period can contain up to 1,200 distinct cells. The next nine rows after those three describe experiments that would require additional data or processing.

| Input | Current use or proposed experiment |
| --- | --- |
| 1. Latitude | **Active.** Convert the cell centre's latitude to a north–south distance in metres. |
| 2. Longitude | **Active.** Scale the east–west distance using the city's mean latitude. |
| 3. Report count | **Active.** Filter cells, weight K-Means and calculate both methods' reported centres. DBSCAN counts neighbouring cells equally. |
| 4. Hour of occurrence | **Proposed.** Use local event time and cyclic encoding so 23:00 stays close to midnight. |
| 5. Day of week | **Proposed.** Compare weekdays and weekends and test a seven-day cycle. |
| 6. Month or season | **Period filter today.** Test seasonality across multiple years. |
| 7. Offence category | **Filter today.** Compare category-specific models and encoded categories after harmonising definitions. |
| 8. Historical frequency | **Proposed.** Compute trailing counts for the same cell using only earlier periods. |
| 9. Recent growth | **Proposed.** Compare complete periods and flag small or zero baselines. |
| 10. Population density | **Proposed context.** Match census boundaries and years before comparing rates. |
| 11. Land use | **Proposed context.** Compare residential, commercial and mixed areas using dated land-use maps. |
| 12. Distance to transport hubs | **Proposed context.** Calculate distance in metres to the nearest mapped station or interchange. |

Keep the spatial model as a baseline. Test each additional feature separately on the same held-out periods. Monthly aggregates cannot recover an incident's hour or weekday. Exclude unavailable features and record which inputs each experiment used.

### Five controls in Cluster lab

Three hyperparameters determine cluster membership directly. The report threshold changes which cells enter both algorithms. The match limit links the results after clustering.

| Control | Starting value | Slider range | Effect |
| --- | ---: | ---: | --- |
| DBSCAN radius (`eps`) | 1,600 m | 200–5,000 m | Maximum distance to a neighbouring cell |
| DBSCAN minimum (`min_samples`) | 4 | 2–15 cells | Minimum neighbourhood size, including the cell itself |
| K-Means centres (`k`) | 5 | 2–12 | Requested groups, capped at the available cell count |
| Reports per cell (`floor`) | 35 | 5–100 | Minimum count for inclusion |
| Match limit (`match_distance`) | 3,200 m | 100–20,000 m | Maximum separation for matching centres across periods |

[City profiles](web/profiles.json) override the baseline radius, minimum and report threshold. K-Means starts at the busiest cell, adds distant centres and stops when assignments stabilise or after 50 iterations.

**Try Chicago in June 2024.** The calibrated profile uses 2,300 m, three cells and 80 reports per cell. It finds three groups covering 42.2% of reports in cells with at least five records. The baseline finds one group covering 82.3%. The profile separates concentrations at the cost of leaving more reports outside them. The live lab's grouped percentage uses only cells passing the selected threshold.

<details>
<summary><strong>Proposed advanced settings and model evaluation</strong></summary>

| Method | Experiments |
| --- | --- |
| DBSCAN | Suggest `eps` from a k-distance curve, tune `min_samples` by density, compare projected Euclidean with Haversine distance, test report weights and add a temporal radius for space-time clustering. |
| K-Means | Compare farthest-first with K-Means++, evaluate `k` automatically, test 10–20 initialisations, a 300-iteration cap and a convergence tolerance. Fix the random seed for repeatable comparisons. |

The [calibration script](scripts/calibrate.py) evaluated 2,916 combinations across 17 city profiles. Sixteen profiles use one earlier month for tuning. Chicago uses five. Each reserves the last month for evaluation. These short histories limit conclusions about seasonality.

A model comparison dashboard should use identical cells, categories and periods. Keep silhouette, stability, coverage, noise and runtime visible. Show the sample size and distinguish an undefined score from zero. Add Davies–Bouldin, Calinski–Harabasz, K-Means inertia, adjusted Rand agreement across repeated fits and density-based validation (DBCV). For forecasts, measure MAE, RMSE and interval coverage on successive unseen periods.

</details>

## Inside the project

| Component | Implementation |
| --- | --- |
| [Globe](web/Globe.tsx) and [place navigator](web/Locator.tsx) | React and TypeScript coordinate the interactive D3 globe, Leaflet maps, place search and breadcrumbs. |
| [Data preparation](scripts/prepare.py) and [browser import](web/import.ts) | DuckDB prepares large extracts locally. The browser processes smaller imports and groups records for display. |
| [Analysis service](mosaic/analysis.py) | The FastAPI backend runs the clustering algorithms in Python and compares results across periods. |
| [Automated checks](.github/workflows/verify.yml) | GitHub Actions builds the Vite frontend, runs Python tests and exercises the atlas in Chrome with Playwright. |

**What leaves your device?** The browser processes imported CSV and JSON files locally. Running Cluster lab sends aggregate cell centres and counts for both selections to the API. External map services receive requests for the area you view. Small counts can still be sensitive, so use only records you have permission to analyse. [Data handling and deployment](OPERATIONS.md#data-handling)

## Roadmap

The priorities below describe proposed work. Start with longer, better documented histories so that model comparisons have enough evidence behind them.

<details open>
<summary><strong>1. Expand the data and validate changes over time</strong></summary>

- Target 24–36 months of comparable incident records per selected city. Start with Chicago and additional Indian metros. Annual community totals alone cannot support a street-level study.
- Automate permitted refreshes from official police and municipal portals. Version each snapshot and publish source dates, definitions, licences, coverage gaps and a downloadable quality report.
- Extend duplicate and coordinate checks to flag repeated placeholder locations. Harmonise offence categories while preserving the original labels. Show population-normalised rates only where geography, time and denominators match.
- Use rolling evaluation windows, compare against simple baselines and publish performance by city. Move a feature into the default model only when the improvement holds across multiple periods.

</details>

<details>
<summary><strong>2. Compare clustering methods and test spatial significance</strong></summary>

- Make the existing offline space-time experiment interactive with ST-DBSCAN. Compare HDBSCAN for variable densities and OPTICS across distance scales. Test Gaussian mixtures for overlapping groups.
- Use Getis–Ord Gi* to test local concentrations, define the neighbourhood in advance and correct for multiple comparisons. Keep the existing global Moran's I study for context.
- Put automatic parameter selection, repeatable experiments and sensitivity plots in an advanced panel. Let readers compare models on a shared map scale and export the settings alongside results.

</details>

<details>
<summary><strong>3. Improve the map and everyday navigation</strong></summary>

- Smooth the transition from city to street, group overlapping markers and improve address search, reverse geocoding and road and building outlines. Evaluate optional Google Maps, satellite and terrain layers against licensing, cost and privacy requirements.
- Add full-screen browsing, bookmarked locations, GPS accuracy indicators, historical animation and side-by-side neighbourhood comparisons. Extend shared links to preserve map position, filters and layer choices.
- Add an onboarding tour, interactive legend, advanced filters, loading previews and clearer missing-data indicators. Improve mobile layouts, keyboard support, colour-blind palettes and multilingual labels.
- Offer accessible explanations of each result, a methodology view and PDF reports with the data period, source, settings and limitations.

</details>

<details>
<summary><strong>4. Scale ingestion and storage as usage grows</strong></summary>

- Keep React, FastAPI, DuckDB, Docker, Vercel and GitHub Actions. The [optional local stack](OPERATIONS.md#optional-local-postgis-and-redis-services) already provides PostgreSQL, PostGIS and Redis. Benchmark spatial queries and cache behaviour before moving shared traffic to it.
- Evaluate S3-compatible storage for versioned snapshots, Celery workers for background refreshes, Pandas for data preparation where useful and MLflow for comparing experiment runs. Track processing time and failed jobs.

</details>

<details>
<summary><strong>5. Evaluate aggregate forecasting and anomaly detection</strong></summary>

- With sufficiently detailed histories, compare day and night, weekday and weekend, seasonal patterns, emerging concentrations and persistence. Use Isolation Forest to flag unusual aggregate changes for review.
- For 7-day and 30-day counts, compare seasonal baselines, Random Forest and XGBoost. Consider LSTM only when longer sequences justify it. Check forecast intervals, explain feature contributions with SHAP and monitor drift.
- Distinguish observations from forecasts, show uncertainty and avoid scoring individuals or promising route safety. Historical report volumes reflect differences in reporting and collection.

</details>

<details>
<summary><strong>6. Strengthen privacy, security and operations</strong></summary>

- Expand upload validation, dependency scanning and automated checks. Apply per-client rate limits at the public edge, manage secrets outside Git and track errors and latency without logging sensitive records.
- Require authentication for private saved workspaces, separate administrator and ingestion permissions, and support consent withdrawal and deletion for stored location data.
- Review aggregation thresholds and rare combinations before release. Test backup restoration and deployment rollback. Keep private imports out of public archives.

</details>

<details>
<summary><strong>7. Make the research reproducible</strong></summary>

Publish a benchmark and research paper comparing spatial and space-time methods across cities. Include dataset versions, preprocessing decisions, parameter grids, seeds, evaluation periods, failed trials and limitations. Provide scripts that reproduce the figures without distributing restricted records.

</details>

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

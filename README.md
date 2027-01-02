<img src="docs/atlas.svg" width="100%" alt="CrimeMosaic — A geographic atlas by KASKr" />

<p align="center"><a href="#about-crimemosaic">About</a> · <a href="#meet-kaskr">Meet KASKr</a> · <a href="#field-guide">Field guide</a> · <a href="#how-the-analysis-works">Analysis</a> · <a href="#model-inputs-and-settings">Model settings</a> · <a href="#roadmap">Roadmap</a> · <a href="#large-files">Bring your own data</a> · <a href="#run-locally">Run locally</a> · <a href="METHODS.md">Methods</a></p>

[Watch the 24-second walkthrough](docs/CrimeMosaic.mp4) · [Validation methods and results](RESEARCH.md) · [Operations](OPERATIONS.md)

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

## Explore Earth by day and night

The Earth rotates automatically at overview zoom unless reduced motion is enabled. Pause or resume it from the globe toolbar. Use the sun or moon button to change the globe while keeping your view. Daylight shows terrain, oceans and clouds. Night shows illuminated cities. The orange markers identify countries with report archives. Use **Country labels** to clear the labels, arrow keys to rotate and the reset button to return to the initial view. The imagery is illustrative and independent of the time of day and crime data.

**Offline access.** After the first complete production load, the browser can reopen the globe, bundled public data and research dashboard without a connection. Install the app using your browser’s install option where supported. External street tiles, route requests and live services still need a connection. Local files and location fixes stay out of the offline cache.

**Research.** Open **Atlas → Cluster lab → Research lab · Compare models → Validation**. Compare the latest spatial and space-time models with persistence, inspect the tuning grid and compare one-month forecasts with and without seasonal or trend features. Select a model to see its empirical uncertainty band, monthly observations and test coverage.

## Near me and local files

Open **Near me → Local datasets** and select both Tokyo CSVs together. The local preview shows annual neighbourhood-centre density. Expand **Inspect nearby cells** to read the nearest station and listed walk time where available. Choose **Cluster nearby cells** to compare DBSCAN and weighted K-Means. See the [file review, coverage and model checks](docs/FIELD_VALIDATION.md).

**Use my location** starts foreground tracking. Set a category and radius, then expand **Foreground alerts** to monitor up to five historical peak rules for that city and period. A hidden tab stops tracking. Reopen the view and start again to resume. Only explicitly saved city IDs persist between visits. Uploaded reports and exact positions stay out of the public cache.

Open **Globe → South Korea → Jeonbuk** and choose the provincial CSV to view trends. Seoul has a separate district map with annual reference links.

## Search a country by crime type

Choose a country on the globe and use **Search by crime type**. **Browse recorded types** lists the source labels. Expand a region and select a city series, or select a nationwide series where available. Check the date beside each result. The map opens the latest matching period and keeps the source's own category.

| Try this search | Follow the results |
| --- | --- |
| India · theft | Choose **Theft Property Crimes → West Bengal**. Select a district to see its crime breakdown and ranked registration circles. |
| United States · theft | Expand **Illinois → Theft · Chicago**. Switch between **Heat** and **Districts**. Select a neighbourhood in the ranked list to zoom in and compare recorded types. |
| France · burglary | Expand **Île-de-France** and choose the Paris series. Select a shaded district or a ranked row to see the other categories recorded there. |

Blue indicates fewer reports and red indicates more within the selected map. The eight district archives and India's annual data colour reporting areas. Only geocoded archives support cell heatmaps. In all 17 grid archives, the atlas assigns each grid cell to an area by its centre before hiding small cells. Area totals can therefore exceed the sum of visible cells. The grid view hides cells below five reports, and its area rankings and profiles hide counts below five. When cells are sparse, the atlas can still show qualifying area totals.

Rankings describe historical report volume. Population, reporting practices, incomplete boundaries and differing dates affect the order. A shaded district cannot establish individual risk or an exact incident address. Places without classified data remain available for geographic browsing.

### When reports are sparse

Search results show the finest available grid for the latest matching period, an area-only view, or limited coverage. Try **United States → Stalking → Illinois → Chicago**. In June 2024 the map groups cells into blocks eight times wider before applying the five-report threshold. A peak marks a grid centre. Use the area list for administrative counts, which use the original grid.

- Choose **Combine latest 3 periods** where available or **Combine all** to pool the displayed archive periods. The range is shown explicitly. **Back to category archive** restores individual periods.
- In Chicago and San Francisco, open **Monthly history · all types** for January 2023 through November 2026. These files contain visible cells only. They overlap the category archives.
- In India, try **चोरी**, **হত্যা** or **সাইবার**. Search groups are approximate. The separate [NCRB cybercrime table](https://www.pib.gov.in/newsite/archiveContent.aspx?lang=2&reg=48&relid=286175) includes all 36 states and union territories for 2021–23. This table has no district breakdown.
- India, South Korea and France show rate tables in the country panel. Check each table’s geography, denominator and date before comparing places.
- On phones, **Expand map** hides the location panel. **Show places and crimes** brings it back.

The build generates the search index from local archives. Run `node scripts/coverage.mjs` and `node tests/coverage.mjs` to check availability. The current 699 city and category combinations include 195 original grids, 130 wider grids, 60 area-only results and 314 with insufficient spatial data in their latest matching period.

## Find and compare hotspots

Open the [Chicago heatmap locally](http://127.0.0.1:8000/workspace?city=chi&month=2024-06&layer=heat) after following [Run locally](#run-locally). MapLibre GL JS renders OpenFreeMap vector tiles through the existing Leaflet bridge. No API key is required. Heat and numbered peaks use the filtered archive cells. Street tiles are the fallback when WebGL or the vector style is unavailable. Location access requires localhost or HTTPS and browser permission.

On the globe, choose **United States → Illinois → Chicago**. On maps with a geocoded archive, use the yellow **Heat** control to switch the overlay on or off. Pick a period and crime type, then tap a numbered peak or **#1**. Swipe sideways on the detail card or use its arrows to browse other peaks. The leading label gives a category and its count in that cell. The bars show the share of the displayed cell total. Types below five reports are hidden. The heat colours run from blue through yellow to red and rescale for each selection.

Only historical cells with published locations support this view. Area totals cannot locate street hotspots. Combined fine grids have no type breakdown. The standard archive offers crime types where recorded.

1. Open **Chicago → Atlas → High-resolution grids**. Choose 100, 250 or 500 metres and select **Open detailed heatmap**. Compare retained reports before switching resolution. Hiding small cells changes apparent density.
2. In **Hotspots & routes**, select a numbered peak. The outline shows the cell behind the pin. Yellow indicates a local maximum. Purple indicates a positive local statistic that passes the adjusted threshold. Inspect the month, cell size, report count and nearby streets. Chicago also shows rail stations, park reference points and a citywide hourly distribution.
3. Choose **Locate me** to see the approximate distance to a displayed peak. The radius and optional notifications apply while Heat is open. A historical cluster does not predict personal risk. The app keeps fixes in memory only. If a fix falls outside the view, external tiles pause before recentering. Select **Stop** to clear your position and restore the map.
4. Open **Compare travel routes → Compare two Chicago routes** for a bundled example. Compare distance, estimated travel time, the fraction with visible data and distance near peaks. You can load GeoJSON locally. Choosing **Request driving routes** sends two manually selected endpoints to a third-party router. Avoid sensitive endpoints.
5. On the globe, **Compare cities & regions** puts two areas from the same statistical series side by side. Export the comparison as JSON. The tables cover 19 Indian metros, 47 Japanese prefectures, 25 Seoul districts and 20 French municipalities. Definitions, population years and units are shown with the comparison.

Fine grids cover May and June 2024 for Chicago, San Francisco and central London, plus June and December 2025 for central London and June 2024 for New York and Los Angeles. These are separate historical extracts. Some series are partial, especially Los Angeles. The markers identify **approximate grid centres**. Suppression, geocoding and source rounding limit spatial precision.

Open **Cluster lab → Research lab → Monthly change → Spatial validation** to compare graph and transformer models, two Gamma–Poisson estimators and two baselines. See [evaluation results](RESEARCH.md), [data sources and map methods](METHODS.md) and [deployment settings](OPERATIONS.md).

## Research lab

Open **Atlas → Cluster lab → Research lab** from any incident archive. The four tabs answer different questions.

| Tab | What to try |
| --- | --- |
| Model comparison | Compare DBSCAN, HDBSCAN, OPTICS, K-Means++ and a Gaussian mixture on the same final-period cells from any of 17 published archives. Change the density minimum or export the benchmark. |
| Advanced settings | Run a local experiment on your selected filters. Compare two-period ST-DBSCAN, weighted density, Haversine distances, automatic radius and k selection, seeded starts and corrected local Gi* statistics. |
| Monthly change | Play 36 months of Chicago or San Francisco grids from 2023–25. Check persistent and newly elevated cells, paired increases and 24 rolling DBSCAN evaluations per city. |
| Forecast tests | Compare 7-day and 30-day Chicago estimates with actual counts. Inspect intervals, unusual days and Tree SHAP explanations. The 28-day moving average achieved the lowest mean absolute error at both horizons. |

[Read the study and reproduce the results](RESEARCH.md) · [Local feature engineering](OPERATIONS.md#feature-engineering)

Use **Print / PDF** to save a lab view. **Quick guide & saved views** provides instructions in English, Hindi, Bengali, Spanish and French. Saved archive links preserve the period, category, mode, comparison selection and clustering settings.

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

The Atlas lab uses Python. Near me clusters on the device. See [how the algorithms work](METHODS.md#cluster-lab).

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

The [analysis service](mosaic/analysis.py) receives **three fields per grid cell**. Latitude and longitude give the two spatial dimensions. Report count gives the cell's weight. Each period can contain up to 1,200 distinct cells. The remaining fields are available through the local feature builder where inputs permit. They are not silently added to spatial distances.

| Input | Current use or proposed experiment |
| --- | --- |
| 1. Latitude | **Active.** Convert the cell centre's latitude to a north–south distance in metres. |
| 2. Longitude | **Active.** Scale the east–west distance using the city's mean latitude. |
| 3. Report count | **Active.** Filter cells, weight K-Means and calculate both methods' reported centres. DBSCAN counts neighbouring cells equally. |
| 4. Hour of occurrence | **Local feature builder.** Use local event time and cyclic encoding so 23:00 stays close to midnight. |
| 5. Day of week | **Local feature builder.** Compare weekdays and weekends and test a seven-day cycle. |
| 6. Month or season | **Period filter today.** Test seasonality across multiple years. |
| 7. Offence category | **Filter today.** Compare category-specific models and encoded categories after harmonising definitions. |
| 8. Historical frequency | **Local feature builder.** Compute trailing counts for the same cell using only earlier periods. |
| 9. Recent growth | **Local feature builder.** Compare complete periods and flag small or zero baselines. |
| 10. Population density | **Optional context CSV.** Match census boundaries and years before comparing rates. |
| 11. Land use | **Optional context CSV.** Compare residential, commercial and mixed areas using dated land-use maps. |
| 12. Distance to transport hubs | **Optional stations CSV.** Calculate distance in metres to the nearest mapped station or interchange. |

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
<summary><strong>Advanced settings and model evaluation</strong></summary>

| Method | Experiments |
| --- | --- |
| DBSCAN | Suggest `eps` from a k-distance curve, tune `min_samples` by density, compare projected Euclidean with Haversine distance, test report weights and add a temporal radius for space-time clustering. |
| K-Means | Compare farthest-first with K-Means++, evaluate `k` automatically, test 10–20 initialisations, a 300-iteration cap and a convergence tolerance. Fix the random seed for repeatable comparisons. |

The [calibration script](scripts/calibrate.py) evaluated 2,916 combinations across 17 city profiles. Sixteen profiles use one earlier month for tuning. Chicago uses five. Each reserves the last month for evaluation. These short histories limit conclusions about seasonality.

The published model comparison uses common cells per archive and reports silhouette, coverage, noise, runtime, Davies–Bouldin, Calinski–Harabasz, weighted K-Means inertia, adjusted Rand stability and DBCV where defined. Forecast evaluation reports MAE, RMSE, interval coverage and error drift. See [the study](RESEARCH.md) for exclusions and denominators.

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

| Area | Available now | Remaining deployment or data work |
| --- | --- | --- |
| Maps | Orange marker groups, full screen, loaded-street proximity, optional building outlines, vector streets, shaded relief, regional satellite imagery and route comparison | Coverage depends on providers. Use a dedicated routing service for sustained traffic. House-number precision is outside the scope of the records. |
| India | District reports for 2017–22, state cybercrime totals for 2021–23 and 19 metro comparisons | District counts remain distinct from municipal incidents. Additional verified incident archives are needed. |
| Analysis | Interactive experiments, published five-model benchmarks and 48 rolling density evaluations plus six spatial forecast comparisons | Extend comparable time series beyond Chicago and San Francisco and validate the remaining cities. |
| Forecasting | Seasonal and moving-average baselines, Random Forest, XGBoost, LSTM, Isolation Forest and SHAP | Validate on new periods and geographies before considering operational use. |
| Operations | Local bookmarks, opt-in authenticated server bookmarks, role checks, process quotas, optional PostGIS and Redis, batch release tools, audit and recovery scripts | Configure persistent storage, protected credentials, edge quotas, retention, monitoring and scheduled jobs on the chosen host. |
| Research | [Methods and results](RESEARCH.md), exportable trials and reproducible scripts | Independent review, external replication and formal publication remain open. |

See [operations](OPERATIONS.md) for the optional Celery, MLflow and S3 integrations. Public deployments never require a private incident upload.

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

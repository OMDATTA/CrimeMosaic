# How much does a hotspot map change when the method changes?

**CrimeMosaic reproducibility report · project study, December 2026**

## Abstract

We compared five spatial clustering methods on 17 archives, repeated density clustering with and without a preceding month in two cities and tested five approaches to forecasting aggregate Chicago reports. High spatial coverage did not guarantee stable membership. A simple 28-day average produced the lowest mean absolute error at both forecast horizons. The experiments describe historical police reports and cannot establish personal risk.

## Sources and study design

The [source register](METHODS.md) describes the 17 grid archives, their categories, collection limits and exclusions. The separate longitudinal data use [Chicago Police records](https://data.cityofchicago.org/d/ijzp-q8t2) and [San Francisco incident reports](https://data.sfgov.org/d/wg3w-h783) for January 2023 through December 2025. Within the [configured study bounds](mosaic/sources.py) there are 753,636 and 318,384 geolocated rows respectively. These series overlap with the original atlas. Adding their totals to the atlas would double-count observations.

The public monthly files include only grid cells with at least five reports. Their totals include smaller cells. Separate Chicago citywide daily totals cover 1,461 days from 2022 through 2025, including records without coordinates. There are 1,002,545 reports in that series. Publisher revisions may change a subsequent download.

## Study 1 · same cells, different grouping rules

For the last period of each original archive, we applied its [profile](web/profiles.json) threshold and projected the surviving cell centres into metres. K-Means++ fitted report-weighted centres with ten starts and seed 42. We selected k by maximum unweighted silhouette from 2 through the smaller of 12 and the number of cells minus one. The Gaussian mixture shared that k. Density algorithms used the city's minimum cell count. The interactive benchmark also offers alternative minimum sizes.

| Method | Median groups | Median report coverage | Median silhouette | Scorable archives | Median stability |
| --- | ---: | ---: | ---: | ---: | ---: |
| DBSCAN | 2 | 95.2% | 0.455 | 14/17 | 0.952 |
| HDBSCAN | 3 | 94.4% | 0.425 | 16/17 | 0.848 |
| OPTICS | 5 | 83.5% | 0.323 | 16/17 | 0.750 |
| K-Means++ | 3 | 100% | 0.446 | 17/17 | 0.976 |
| Gaussian mixture | 3 | 100% | 0.441 | 17/17 | 0.887 |

Silhouette excludes unassigned cells. Single-group results have no silhouette and are omitted from that median. Coverage uses eligible reports. For stability we dropped three different systematic tenths of the sorted cells, refitted the model and calculated mean adjusted Rand agreement on retained cells, treating noise as a label. An unsplit group can score highly. K selection and evaluation use the same period here, so this is a descriptive comparison.

The [benchmark](scripts/benchmark.py) also computes Davies–Bouldin, Calinski–Harabasz, density-based cluster validity where defined, inertia and elapsed fit time. Runtime depends on hardware. Cluster colours are local to each plot. Numbers and colours have no consistent identity between fits.

## Study 2 · what changes when we include last month?

For each month of 2024 and 2025 we chose one of nine DBSCAN settings using the preceding twelve months. The three radii scale with grid height and the minimum cell counts are 3, 4 and 5. We maximised the mean of coverage times (1 + silhouette) / 2, assigning zero to undefined silhouettes. We then applied the selected settings to the held-out month. The second fit also allowed links to the previous month with the same spatial radius and a one-month temporal radius. Only current cells were compared.

| City | Median spatial coverage | Median two-period coverage | Median adjusted Rand agreement | Months with fewer groups after including the previous month |
| --- | ---: | ---: | ---: | ---: |
| Chicago | 99.85% | 100% | 0.733 | 5/24 |
| San Francisco | 99.41% | 99.84% | 0.951 | 0/24 |

Membership changed more in Chicago. Adding the earlier month can connect previously separate concentrations or provide enough neighbours for new groups. Spatial silhouette was undefined in three Chicago and six San Francisco windows. The coverage term rewards broad, connected groups. Changing that objective is a useful sensitivity test.

## Study 3 · historical Chicago forecast errors

We compared non-overlapping future windows per horizon. The first ten windows calibrated error bands and the following 24 were scored. Inputs for the tree models include trailing means, change, the corresponding total 364 days earlier and cyclic calendar terms. Training targets ended before each forecast window. The LSTM used a fixed 2022 fit with 14 daily inputs, eight hidden units and 60 full-batch Adam updates. The different training schedules limit direct interpretation of architecture effects.

| Method | 7-day MAE | 7-day interval coverage | 30-day MAE | 30-day interval coverage |
| --- | ---: | ---: | ---: | ---: |
| Prior year, weekday aligned | 423.0 | 83.3% | 1,249.3 | 91.7% |
| Trailing 28-day daily mean × horizon | **203.0** | 83.3% | **886.6** | 83.3% |
| Random Forest | 259.8 | 83.3% | 1,157.6 | 75.0% |
| XGBoost | 247.5 | 79.2% | 1,215.6 | 87.5% |
| LSTM | 239.2 | 75.0% | 980.7 | 83.3% |

MAE is measured in reports per window. Each interval uses the empirical 90th percentile of absolute errors from earlier windows. Most measured coverages fell below 90%. The dashboard reports RMSE, a descriptive change in error between the first and last six windows, final-window XGBoost Tree SHAP contributions and 2025 daily anomalies from an Isolation Forest fitted on 2022–24. An anomaly can reflect a data issue. A contribution explains a model estimate and does not establish causation.

## Reproduction

Use Python 3.12 on Linux. The full refresh depends on the two public data services. The checked-in study can be verified without contacting either publisher.

```sh
python -m pip install -r requirements-research.txt
python -m scripts.release --offline
python -m scripts.spacetime
python -m scripts.test_features
python -m unittest discover -s tests -p test_research.py
```

Run `python -m scripts.release` to fetch new copies of the same study periods, recompute all five research artifacts and stage a versioned candidate in the ignored private directory. Inspect its manifest and differences before replacing the published files. The original 17 profiles remain fixed. The [live experiment](web/experiment.ts) is independent of the published benchmark and runs on the chosen cells in a browser worker. Its automatic radius is the 85th percentile of k-neighbour distances and its automatic k uses up to 150 sampled silhouette queries. The local Gi* overlay includes the focal cell, uses a normal approximation and applies Benjamini–Hochberg correction within the current selection. Suppression, choice of radius and repeated exploration affect interpretation.

## Limits

The archives differ in definitions, missingness, geography and period. We did not estimate an individual outcome or validate operational deployment. No incident-level times, resident populations, transport distances or land uses were inferred for datasets lacking them. Future work should examine calendar drift, changing boundaries, held-out cities and alternate grid resolutions before any operational use.

## Spatial holdout study

[Training code](scripts/spatial_models.py) and [full scores](public/spatial-models.json) cover 36 months in Chicago and San Francisco. The first 24 months define a panel of consistently visible cells. Deterministic 4 × 4 blocks hold out 80 of 400 Chicago cells and 31 of 164 San Francisco cells. The first 24 target months after six months of history train the models. The last six evaluate one-month-ahead estimates using observed rolling histories. Missing windows are excluded. Holdout cells supply neither training targets nor neighbour messages. Their own lagged observations are available at prediction time, so this evaluates transfer with history.

| Model | Chicago held-block MAE | San Francisco held-block MAE |
| --- | ---: | ---: |
| Last month | 10.34 | 12.53 |
| Six-month mean | 9.31 | 9.29 |
| Gamma–Poisson | 9.28 | 9.29 |
| Spatial Gamma–Poisson | 9.28 | 9.30 |
| Graph network | 10.14 | 11.01 |
| Spatial transformer | 9.87 | 11.08 |

Gamma–Poisson shrinkage uses a training-only empirical prior, with optional adjacent-cell means. The graph network combines each encoded history with a mean over adjacent cells. The transformer attends over six paired local and neighbour values with learned positions. Both train for 40 epochs with Adam, learning rate 0.01 and seed 42. The simple mean remains a strong benchmark. Small MAE gaps on one split provide limited evidence of generalisation. The experiment excludes sparsely reported locations and cannot predict individual incidents.

## Study 5 · Can clustered areas stay busy next month?

Use **Cluster lab → Research lab → Validation** to explore Chicago and San Francisco. The inputs are the public 2023–25 cell histories and the 2026 monthly extension. The evaluation keeps the original grid and five-report threshold. The target is the sum of visible reports or the membership of busy cells, depending on the test. The experiment is independent of the category and period currently selected in the atlas.

For each monthly origin, take the cells at or above the 75th percentile of counts among retained cells. Tie inclusion can select more than one quarter. DBSCAN clusters the preceding month. The space-time variant considers three preceding months and treats two cell-months as neighbours only when both their centre distance and calendar gap satisfy the limits. Each cell-month counts once, including the point itself. Distances use a local equirectangular projection at the mean latitude of the input points. Current cluster membership in the most recent input month predicts next month's high-volume set. Score using the mean of monthly F1 values, with false positives including cells that disappear below the reporting threshold.

Search radii of 900, 1,400 and 2,100 metres and minimum sizes of 3 and 5. The temporal variant also tries one- and two-month gaps. For each method choose the highest 2025 F1 across its settings. Ties keep the first setting in ascending search order. Evaluate January through November 2026 one month at a time with those settings fixed.

| Test city | Carry forward all busy cells | Spatial DBSCAN | ST-DBSCAN |
| --- | ---: | ---: | ---: |
| Chicago | 0.840 | 0.822 | 0.841 |
| San Francisco | 0.826 | 0.825 | 0.824 |

The Chicago advantage over persistence was less than 0.001. San Francisco slightly favoured persistence. With only eleven overlapping monthly windows in each city these scores provide little evidence of a general improvement. This is a persistence study, not an incident-level risk model.

### Forecasts and feature removal

At each origin the model learns only from preceding months, including earlier test observations once they are available. Standardisation is fitted again on each training set. The first twelve observations provide lags. The full ridge model uses the preceding count, three-month mean, one-month change, year-ago count and sine and cosine of the calendar month. One experiment removes the seasonal terms and year-ago count. Another removes the mean and change. Choose the ridge penalty from 0.1, 1, 10 and 100 by lowest 2025 MAE separately for each feature set. The dashboard includes last month, trailing three-month mean and previous year baselines.

The empirical band uses the earlier absolute one-step errors of the selected configuration, starting with the 2025 validation errors. Its width is the order statistic at rank ceil(0.9 × (n+1)), capped at n. The lower end is clipped at zero. Validation errors also informed tuning. Time dependence and selection mean that 90% coverage is a target, not a guarantee. Check observed coverage and the individual months. These counts cannot be compared directly with the 7-day and 30-day citywide experiment.

### Reproduce this release

Install the study packages with `python -m pip install -r requirements-data.txt`. Run `python -m scripts.validation`, then `python -m unittest discover -s tests -p test_validation.py`. The deterministic output in `public/validation.json` includes per-city input fingerprints, source URLs, the complete search, chosen parameters, monthly predictions and observed results. Use **Export evaluation** to save a city's results. Recompute after any change to either input release. Never concatenate overlapping months from the separate category archives.

# Coverage and validation for the January 2027 release

Select compatible datasets in **Near me → Local datasets**. Choose the Tokyo crime table and station list together. Other tables appear as separate summaries. A new selection replaces previous imports. Never infer incident positions from administrative totals. Confirm origin and reuse terms before redistributing any file.

For regional trends use **Globe → South Korea → Jeonbuk** with the CSV from the [provincial police catalogue](https://www.data.go.kr/data/15040603/fileData.do). The chart checks that each year contains both occurrence and clearance records. For Seoul, compare [annual offences](https://data.seoul.go.kr/dataList/DT201004O160019/S/2/datasetView.do) with the [five major offences table](https://data.seoul.go.kr/dataList/DT201004L030001/S/2/datasetView.do). These references do not replace the district archive.

## Model checks

Run `python -m scripts.check_models` after a refresh. For each city, train on the earlier visible grid and compare the largest cluster by report mass against the next month's highest-count 10% of cells, including ties. Cells with previously unseen IDs count as misses. This is an exploratory screen. It does not measure personal safety or real-world notification accuracy.

| November to December 2026 | Precision | Recall |
| --- | ---: | ---: |
| Chicago DBSCAN 1,600 m | 9.5% | 100% |
| Chicago DBSCAN 1,200 m | 10.8% | 100% |
| Chicago weighted K-Means, k = 5 | 19.1% | 30% |
| San Francisco DBSCAN 1,600 m | 11.3% | 100% |
| San Francisco DBSCAN 1,200 m | 12.3% | 100% |
| San Francisco weighted K-Means, k = 5 | 18.5% | 55.6% |

DBSCAN's largest zone included most cells. The model comparison uses the same two cities for exploratory tuning. Publication lag, suppressed low counts, different grid widths and incomplete December coverage limit generalization. The user interface also offers a top-decile persistence baseline. Neither clustering method triggers notifications.

Atlas compares two deterministic K-Means seeds and chooses the lower weighted squared error. Near me uses one deterministic seed and at most 500 visible intersecting cells, including edge cells. Both count the query cell toward the DBSCAN minimum. Near me uses a local tangent plane. Its results change when the radius moves. Tokyo points represent neighbourhood centres and cannot trigger alerts.

## Field tests still needed

Browser tests cover movement, stopping, private imports checked separately, model switching, keyboard navigation, reduced motion and offline reopening. GPS alerts use the device's accuracy estimate. A boundary overlap is uncertain. Retest with real devices across indoor and outdoor routes with known reference positions, consent and elapsed-time measurements. Compare battery use, missed entries and extra alerts across devices. Record only aggregate results. Native background tracking, independent validation in other jurisdictions and assisted usability studies remain untested.

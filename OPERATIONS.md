# Running CrimeMosaic

Use the [README](README.md#run-locally) for the local server. With the server running, set CHROMIUM to a Chrome or Chromium executable and run `npm test` for both browser workflows. The tests deliberately exercise missing third-party tiles. Run `python -m unittest discover -s tests` for the backend checks.

## Data handling

Use the public site only with public or appropriately authorised records. CSVs and raw JSON are processed inside the browser. Running Cluster lab sends aggregate centres and counts for both selections to the API. Tile requests disclose the requested map extent to CARTO. GPS is optional. The theme preference persists locally. Reloading clears imported records from the app. Downloads remain on your device.

Display thresholds do not anonymise published archives. Review source rights, rare categories and disclosure risk before publishing a snapshot. Never commit private inputs, credentials or environment files. Report sensitive issues privately to the repository owner. Omit raw records from logs and issue reports.

## Release checks

Run the TypeScript production build, Python tests and both Chrome workflows. Check the counts and scope of each changed source before merging a refresh. Keep previous releases in Git. Roll back by reverting the release commit and redeploying. Verify /api/v1/health, /workspace?city=chi&month=2024-05 and the district selector in the deployed environment. Serverless functions remain stateless. Set request quotas at the deployment edge and monitor latency, rejected requests, provider failures and function timeouts.

## Standalone container

Build with `docker build -t crimemosaic .` and start with `docker run --rm -p 127.0.0.1:8000:8000 crimemosaic`. The image serves built assets and the API. Place it behind a TLS proxy with equivalent response headers and quotas for external access. The Vercel deployment continues to use its own build configuration.

## Optional local PostGIS and Redis services

Set ATLAS_PASSWORD to a new local database password in the shell. Run `docker compose -f ops/compose.yaml up --build`. The web port binds to loopback only. This separate development stack adds an ingestion job, PostGIS and Redis. The default browser still loads the static archives. It never inserts local imports into the warehouse.

The ingest service reads the 17 public grid snapshots, assigns a content digest to each release and switches active versions in one transaction. Previous releases remain in the database volume. Use `docker compose -f ops/compose.yaml run --rm ingest` after rebuilding the image to refresh them. The source files remain authoritative.

Try `/api/v1/tiles/chi/2024-06?west=-87.8&south=41.7&east=-87.6&north=41.9`. This endpoint returns aggregate centres with at least five reports inside the requested extent. Redis caches public query results for five minutes and enforces a shared 120-request budget per minute for analytic, tile and publisher routes. This is a single-team development limit. Install per-client edge quotas for public hosting. The Compose database uses its bootstrap account. Provision separate read and ingestion roles before using shared infrastructure.

## Optional server bookmarks

The public site stores up to 25 archive URLs in browser storage when requested. The URLs include filters and clustering settings. The server option is disabled by default and on Vercel. On a persistent single-instance host, set ATLAS_VIEW_DB to a writable SQLite file outside the web root and ATLAS_ACCOUNTS to a secret JSON object keyed by account name. Each account has a role and a unique token of at least 32 ASCII letters, digits, dots, underscores or hyphens. Generate tokens with a secure password manager and use TLS for remote access. Keep those values outside Git.

A viewer can read its bookmarks, an analyst can also update its own list and an admin can additionally query aggregate account usage at /api/v1/admin/usage. Authenticate using a Bearer token. Users can remove individual bookmarks or sign out under **Quick guide & saved views**. Rotation requires changing the secret configuration and restarting the service. Tokens are held in component memory. No incident rows or GPS fields are accepted by the bookmarks endpoint. Protect backups of this separate file and delete it according to the host's retention policy.

The API enforces an in-process request budget of 90 per client per minute on analysis, publisher, tile and account routes. This budget is per instance. Configure trusted proxy handling, shared edge quotas and alerting on the actual host. The Compose stack has a separate shared Redis budget. Bookmark events log role and count only.

## Feature engineering

Install requirements-research.txt. Use one authorised source city and local time zone per invocation. Supply date, latitude, longitude and category. An optional ID enables first-valid-row deduplication. A JSON dictionary passed to --aliases maps source categories to common labels. The input is preserved. Use real day-level timestamps for weekday calculations. Missing hours remain null.

```sh
python -m scripts.features private/incidents.csv --context private/context.csv --stations private/stations.csv --aliases private/categories.json
```

All three flags are optional. Context CSV columns are i, j, year, population, area_km2 and land_use. Use one row per year and grid cell, with i = floor(latitude / 0.01) and j = floor(longitude / 0.013). Station CSV columns are latitude and longitude. Use matching census years and boundaries. The grid is specific to this converter. The output under private/features contains monthly category groups of five or more reports and a quality summary. Historical means require three preceding eligible months. Suppressed lags are missing. Never distribute this output without reviewing disclosure risk. The benchmark and public forecast do not ingest these local files.

## Batch tasks, audits and recovery

Install requirements-ops.txt in a separate environment for integrations. Set ATLAS_BROKER to an access-controlled Celery broker and use one worker and one scheduler.

```sh
celery -A scripts.jobs:app worker --concurrency=1
celery -A scripts.jobs:app beat
```

The scheduled job stages refreshed copies of the study periods on the fourth of each month at 04:15 UTC. It leaves the published site untouched. A full run needs access to Chicago and San Francisco open data. Partial releases fail validation or remain in temporary storage. Monitor task failures and compare manifests before promotion. The research code runs outside the Vercel function.

Only invoke the optional flags on an authorised deployment. With MLFLOW_TRACKING_URI configured, --track logs the public model errors and settings. With ATLAS_BUCKET, standard AWS credentials and optionally ATLAS_S3_ENDPOINT, --upload sends the five public artifacts and their manifest to a versioned object prefix. Both flags belong to python -m scripts.release. They are off by default.

Run `sh ops/check-dependencies.sh` to check npm and Python dependencies. The scan needs registry access. For the Compose database, `sh ops/backup.sh` creates a restricted dump and verifies its catalog. Run `sh ops/restore-drill.sh private/backups/FILE.dump` with an actual dump name to restore into a disposable database and inspect row counts. Keep encrypted backups outside the host and schedule checks using the deployment's approved retention policy. These scripts do not back up the optional SQLite bookmark file.

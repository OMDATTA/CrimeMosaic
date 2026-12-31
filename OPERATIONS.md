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

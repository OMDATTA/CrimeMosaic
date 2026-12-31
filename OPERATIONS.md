# Running CrimeMosaic

Use the [README](README.md#run-locally) for the local server. With the server running, set CHROMIUM to a Chrome or Chromium executable and run `npm test` for both browser workflows. The tests deliberately exercise missing third-party tiles. Run `python -m unittest discover -s tests` for the backend checks.

## Data handling

Use the public site only with public or appropriately authorised records. CSVs and raw JSON are processed inside the browser. Running Cluster lab sends aggregate centres and counts for both selections to the API. Tile requests disclose the requested map extent to CARTO. GPS is optional. The theme preference persists locally. Reloading clears imported records from the app. Downloads remain on your device.

Display thresholds do not anonymise published archives. Review source rights, rare categories and disclosure risk before publishing a snapshot. Never commit private inputs, credentials or environment files. Report sensitive issues privately to the repository owner. Omit raw records from logs and issue reports.

## Release checks

Run the TypeScript production build, Python tests and both Chrome workflows. Check the counts and scope of each changed source before merging a refresh. Keep previous releases in Git. Roll back by reverting the release commit and redeploying. Verify /api/v1/health, /workspace?city=chi&month=2024-05 and the district selector in the deployed environment. Serverless functions remain stateless. Set request quotas at the deployment edge and monitor latency, rejected requests, provider failures and function timeouts.

## Standalone container

Build with `docker build -t crimemosaic .` and start with `docker run --rm -p 127.0.0.1:8000:8000 crimemosaic`. The image serves built assets and the API. Place it behind a TLS proxy with equivalent response headers and quotas for external access. The Vercel deployment continues to use its own build configuration.

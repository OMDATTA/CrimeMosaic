# Bring a city into CrimeMosaic

Start with one jurisdiction and one complete month. For Kolkata, include Bidhannagar, Howrah and New Town separately when the providers differ. Attach the public landing page, file or API URL and reuse terms. For access-controlled sources, send only a permitted de-identified export. Keep passwords and API tokens out of chat and GitHub.

## Preferred files

1. [Monthly counts](area-counts.csv) in UTF-8 CSV. One row per official area code, YYYY-MM and offence category. Use nonnegative integer counts. Preserve suppression flags separately. Include explicit zeros only when measured. Provide 12–36 months if possible.
2. Matching WGS84 GeoJSON FeatureCollection with Polygon or MultiPolygon geometries, area_id as a string preserving leading zeros, name, district and city. Include boundary vintage and a crosswalk for changes. A police station point cannot represent a police jurisdiction.
3. A source note giving publisher, coverage start and end, last publication, update schedule, reuse permission, time zone, units, offence definitions, missing-value rules, corrections and exclusions. Distinguish reports, cases and charges.
4. For radius heatmaps, prefer provider-aggregated cells with cell polygons and stable IDs. If authorized, an alternative is de-identified report data with stable opaque row ID, occurrence date, category, generalized latitude and longitude and location precision in metres. Add time band, report time, updated time and publication date only where recorded. Do not send names, FIR numbers, exact addresses, narratives, device trails or victim details.

District or city totals support area comparisons only. Never spread totals over streets or assign a single point to a jurisdiction. Provide matching population or footfall denominators only for rate analysis.

## First checks

Copy the files into private/ and run the following locally from the repository root.

```sh
python -m scripts.check_areas private/counts.csv private/areas.geojson
```

This checks schema, coordinate ranges, ring closure, keys and duplicate counts. Review geometry validity, overlapping jurisdictions, gaps, naming, suppression and licensing with the publisher before building a public layer. A passing file is not automatically published.

## Recent US grids

Run `python -m scripts.recent` from the repository root. The adapter reads the three preceding calendar months from [Chicago](https://data.cityofchicago.org/d/ijzp-q8t2) and [DataSF](https://data.sfgov.org/d/wg3w-h783). Chicago uses local occurrence and update times. San Francisco uses local incident and report times. Row publication time is unknown. The checked date is UTC. Treat the trailing month as provisional.

The private SQLite file stores provider keys and cell indices for reconciliation. Repeated runs on a persistent machine apply additions, corrections and removals in that window. Access should be restricted. Daily GitHub Actions runners start fresh and rebuild the window. Only candidate/recent.json is staged. Compare dates, row counts, excluded coordinates, category drift and coverage with the prior release. Investigate abrupt losses before copying the reviewed candidate to public/recent.json and running the build and tests. Never upload the private database. Older corrections need separate backfills.

Near me reads grouped monthly category cells with at least five rows. It displays these separately from the older Atlas archives. A blue ring denotes search radius. The smaller device accuracy estimate can also exceed that radius. Counts in intersecting cells are shown separately. A rising label compares a visible cell with the prior two consecutive visible periods using a 25% threshold. This is a descriptive comparison, with no forecast or safety guarantee.

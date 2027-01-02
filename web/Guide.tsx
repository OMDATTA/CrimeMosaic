import { cities, fmt } from "./data";
import study from "./study.json";
const repo = "https://github.com/OMDATTA/CrimeMosaic";
export default function Guide({
  annual,
  modal,
}: {
  annual: boolean;
  modal: string;
}) {
  return (
    <>
      {" "}
      {modal === "Chicago study" && (
        <>
          <small>Archived benchmark · June 2024</small>
          <p>
            How much does the algorithm change the map? We used the same{" "}
            {study.cells} Chicago cells with at least 15 reports each. Each grid
            centre gets one vote in this offline experiment.
          </p>
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>Zones</th>
                <th>Noise cells</th>
                <th>Silhouette</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(study.spatial).map(([name, row]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{row.clusters}</td>
                  <td>{row.noise_cells}</td>
                  <td>{"silhouette" in row ? row.silhouette : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Noise is excluded from silhouette. A dash means too few groups.
            HDBSCAN leaves half these cells out, so a similar score does not
            mean similar coverage.
          </p>
          <h3>Geographic pattern</h3>
          <p>
            June report counts in observed cells show positive spatial
            autocorrelation (Moran’s I {study.moran_i}, one-sided permutation p
            = {study.permutation_p}). The test uses a 1.6 km neighbourhood and
            199 shuffles. It does not adjust for population.
          </p>
          <h3>Time matters</h3>
          <p>
            Across January–June, grouping cells with 35+ reports using a 1.6 km
            and one-month neighbourhood yielded {study.space_time.clusters}{" "}
            space-time clusters with {study.space_time.noise} unassigned
            cell-months.
          </p>
          <h3>Forecast check</h3>
          <p>
            On the three citywide monthly totals from April through June, the
            previous month baseline missed by{" "}
            {fmt(study.backtest.previous_month.mae)} reports on average. The
            trailing three-month mean missed by{" "}
            {fmt(study.backtest.trailing_3.mae)}. Three trials are too few to
            justify a public forecast.
          </p>
          <a href={repo + "/blob/main/scripts/study.py"}>
            Inspect the experiment ↗
          </a>
        </>
      )}
      {modal === "Methods" && (
        <>
          <h3>How to read the city maps</h3>
          <p>
            Areas group visible grid cells by the neighbourhood or borough
            containing their centre. Select an area to zoom to its busiest cell.
            Boundaries are simplified and may cut across cells. Unmatched cells
            retain their grid footprint. London covers only a small part of each
            borough. The colours rank mapped counts within this selection,
            without population adjustment.
          </p>
          <p>
            Boundaries from the City of Chicago and{" "}
            <a href="https://insideairbnb.com/get-the-data/">Inside Airbnb</a>.
            DBSCAN defaults are tuned for each archive on earlier{" "}
            {annual ? "year" : "month"}s. The final period is an exploratory
            comparison, not a predictive accuracy test.
          </p>
          <p>
            Heat smooths visible counts over neighbouring cell centres. Colours
            are relative to the selected period and category, not comparable
            across maps. For large or dispersed imports, use Grid.
          </p>
          <p>
            Each marker counts reported rows within a grid cell. Colours
            indicate volume. They do not estimate personal safety. Unreported
            events, enforcement practices and population differences affect the
            patterns.
          </p>
          <p>
            Cells with fewer than five matching rows are hidden. Totals include
            them. Grid sizes in degrees vary by source. Circles mark cell
            centres, not individual addresses. Dates follow each publisher’s
            calendar. City totals are not directly comparable.
          </p>
          <h3>Comparing clusters</h3>
          <p>
            DBSCAN groups nearby grid centres, including the centre itself in
            the minimum. K-Means weights each centre by report count. Local
            distances use an equirectangular approximation. Silhouette uses up
            to 100 sampled query cells, excluding noise, without weights.
          </p>
          <p>
            Centre pairs are matched greedily by shortest distance within the
            independent match limit. Lines show differences between weighted
            centres, not tracked people or proven migration. Recorded times
            cover both periods and model scoring on the server.
          </p>
          <h3>Location & privacy</h3>
          <p>
            Choose Locate me to show a blue marker and accuracy circle while
            this map is open. Stop clears your location. The app keeps fixes in
            memory only and excludes them from network requests and exports.
            Online maps request tiles for the area you browse. If your location
            is off screen, tiles pause before the map moves and resume after the
            previous view is restored.
          </p>
          <h3>Sources</h3>
          <p>
            The globe shows archive coverage, not risk. Geography via Natural
            Earth and{" "}
            <a href="https://github.com/topojson/world-atlas">World Atlas</a>.
            India uses an independent user-supplied district compilation
            labelled NCRB, 2017–2022. See the India view for definitions.
            Montréal and Buenos Aires are archived extracts.
          </p>
          {Object.values(cities).map((v) => (
            <p key={v.name}>
              <a target="_blank" rel="noreferrer" href={v.link}>
                {v.source} ↗
              </a>
              <br />
              {v.scope}
            </p>
          ))}
          <p>
            Contains public sector information licensed under the{" "}
            <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">
              Open Government Licence v3.0
            </a>
            . Chicago{" "}
            <a href="https://data.cityofchicago.org/d/igwz-8jzy">
              community areas
            </a>{" "}
            simplified for context.
          </p>
          <section>
            <h3>KASKr · CrimeMosaic</h3>
            <p>
              Ankita · machine learning
              <br />
              Kunal · backend and data
              <br />
              Sreemoyee · frontend
              <br />
              Krishnendu · deployment and testing
            </p>
            <a href={repo}>Repository &amp; methodology ↗</a>
          </section>
        </>
      )}
    </>
  );
}

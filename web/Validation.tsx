import { useState } from "react";
import { fmt, period, save } from "./data";
import { useAsset } from "./useAsset";
type Point = [string, number, number, number, number];
type Trial = { params: [number, number, number]; f1: number };
type Series = {
  persistence: number;
  version: string;
  source: string;
  search: Trial[];
  clusters: (Trial & {
    test: number;
    rows: {
      period: string;
      groups: number;
      hits: number;
      targets: number;
      selected: number;
      f1: number;
    }[];
  })[];
  forecasts: {
    name: string;
    alpha: number | null;
    validation: number;
    errors: number[];
    mae: number;
    rmse: number;
    hits: number;
    points: Point[];
  }[];
};
const pct = (x: number) => (100 * x).toFixed(1) + "%";
function IntervalChart({ points }: { points: Point[] }) {
  const top =
    Math.ceil(Math.max(...points.map((p) => Math.max(p[1], p[4]))) / 1000) *
    1000;
  const x = (i: number) => 62 + (i * 612) / Math.max(1, points.length - 1),
    y = (v: number) => 183 - (166 * v) / top;
  const line = (j: 1 | 2 | 3 | 4) => points.map((p, i) => x(i) + "," + y(p[j]));
  return (
    <figure>
      <figcaption>Monthly reports in retained cells</figcaption>
      <svg
        viewBox="0 0 730 220"
        role="img"
        aria-label="Recorded and predicted monthly counts with an empirical 90% interval. Values follow in the data table."
      >
        {[0, top / 2, top].map((n) => (
          <g key={n}>
            <text
              fill="currentColor"
              x="52"
              textAnchor="end"
              y={y(n) + 4}
              fontSize="12"
            >
              {fmt(n)}
            </text>
            <path
              d={"M62 " + y(n) + "h612"}
              stroke="currentColor"
              opacity=".15"
            />
          </g>
        ))}
        <polygon
          points={[...line(3), ...line(4).reverse()].join(" ")}
          fill="#749ac6"
          opacity=".28"
        />
        <polyline
          points={line(2).join(" ")}
          fill="none"
          stroke="#e18032"
          strokeWidth="3"
          strokeDasharray="7 4"
        />
        <polyline
          points={line(1).join(" ")}
          fill="none"
          stroke="var(--teal)"
          strokeWidth="3"
        />
        {points.map(([t, n], i) => (
          <g key={t}>
            <circle cx={x(i)} cy={y(n)} r="4" fill="var(--teal)" />
            {i % Math.ceil(points.length / 6) === 0 && (
              <text
                fontSize="12"
                x={x(i)}
                y="205"
                textAnchor="middle"
                fill="currentColor"
              >
                {period(t)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p>
        Solid line shows observed reports. Dashes show forecasts. The band
        targets 90% coverage using earlier errors. Small samples and changes in
        reporting can reduce coverage.
      </p>
    </figure>
  );
}
export function Validation({ initial }: { initial: string | null }) {
  const [city, set] = useState<"chi" | "sf">(initial === "sf" ? "sf" : "chi");
  const [model, pick] = useState(3);
  const { data, loading } = useAsset<Record<string, Series>>("validation.json");
  if (!data) return loading;
  const d = data[city],
    f = d.forecasts[model],
    n = f.points.length;
  const best = d.forecasts.reduce((a, b) =>
    a.validation <= b.validation ? a : b,
  );
  return (
    <div className="validation">
      <div className="rTools">
        <label>
          Study city
          <select
            value={city}
            onChange={(e) => set(e.target.value as "chi" | "sf")}
          >
            <option value="chi">Chicago</option>
            <option value="sf">San Francisco</option>
          </select>
        </label>
        <button
          onClick={() =>
            save(city + "-validation.json", JSON.stringify(d, null, 2))
          }
        >
          Export evaluation
        </button>
      </div>
      <h3>
        {period(f.points[0][0])} – {period(f.points[n - 1][0])} · {n} monthly
        tests
      </h3>
      <p>
        2023–24 history · 2025 tuning · one month ahead. Uses published cells
        with five or more reports, all types combined. This study runs
        independently of atlas filters.
      </p>
      <h3>Does time help locate persistent hotspots?</h3>
      <p>
        We check whether the busiest cells in clusters last month are still in
        the busiest quarter the following month. F1 balances missed cells and
        false positives. Higher is better.
      </p>
      <div className="rTable">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Radius</th>
              <th>Min points</th>
              <th>Gap</th>
              <th>Tuning F1</th>
              <th>Test F1</th>
            </tr>
          </thead>
          <tbody>
            {d.clusters.map(({ params: [r, m, g], f1, test }) => (
              <tr key={g}>
                <td>{g ? "ST-DBSCAN" : "DBSCAN"}</td>
                <td>{fmt(r)} m</td>
                <td>{m}</td>
                <td>{g ? g + " mo" : "Same month"}</td>
                <td>{f1.toFixed(3)}</td>
                <td>
                  <b>{test.toFixed(3)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Keeping every cell in last month’s busiest quarter without clustering
        scored {d.persistence.toFixed(3)} test F1.
      </p>
      <details>
        <summary>Parameter search · {d.search.length} combinations</summary>
        <p>
          The spatial model uses only the preceding month. The temporal model
          checks three months, linking points only when both distance and month
          gap meet their limits. Each method uses its best average 2025 F1.
        </p>
        <div className="rTable">
          <table>
            <thead>
              <tr>
                <th>Radius (m)</th>
                <th>Minimum</th>
                <th>Gap (months)</th>
                <th>2025 F1</th>
              </tr>
            </thead>
            <tbody>
              {d.search.map(({ params: [r, m, g], f1 }) => (
                <tr key={[r, m, g].join("-")}>
                  <td>{r}</td>
                  <td>{m}</td>
                  <td>{g}</td>
                  <td>{f1.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <h3>Forecasts and feature removal</h3>
      <p>
        {best.name} had the lowest 2025 tuning error. Select a row to inspect
        its test months. Lower mean absolute error (MAE) and root mean squared
        error (RMSE) are better.
      </p>
      <div className="rTable">
        <table>
          <thead>
            <tr>
              <th>Model</th>
              <th>2025 MAE</th>
              <th>Test MAE</th>
              <th>RMSE</th>
              <th>Coverage</th>
            </tr>
          </thead>
          <tbody>
            {d.forecasts.map((r, i) => (
              <tr key={r.name}>
                <td>
                  <button aria-pressed={model === i} onClick={() => pick(i)}>
                    {r.name}
                  </button>
                </td>
                <td>{fmt(r.validation)}</td>
                <td>{fmt(r.mae)}</td>
                <td>{fmt(r.rmse)}</td>
                <td>{pct(r.hits / n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>
        {f.name} · {f.hits} of {n} observations inside the band
      </h3>
      {f.alpha && (
        <p>
          Selected penalty {f.alpha}. Tuning MAE for each penalty ·{" "}
          {f.errors
            .map((e, i) => [0.1, 1, 10, 100][i] + " → " + fmt(e))
            .join(" · ")}
          .
        </p>
      )}
      <IntervalChart points={f.points} />
      <details>
        <summary>Monthly results and reproducibility</summary>
        <p>
          Full ridge uses the last count, trailing three-month mean, monthly
          change, year-ago count and two calendar terms. No season removes the
          year-ago count and calendar terms. No recent trend removes the
          trailing mean and change.
        </p>
        <div className="rTable">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Observed</th>
                <th>Predicted</th>
                <th>90% band</th>
                <th>ST groups</th>
                <th>ST F1</th>
              </tr>
            </thead>
            <tbody>
              {f.points.map(([t, a, p, l, h], i) => (
                <tr key={t}>
                  <td>{period(t)}</td>
                  <td>{fmt(a)}</td>
                  <td>{fmt(p)}</td>
                  <td>
                    {fmt(l)} – {fmt(h)}
                  </td>
                  <td>{d.clusters[1].rows[i].groups}</td>
                  <td>{d.clusters[1].rows[i].f1.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          <a href={d.source} target="_blank" rel="noreferrer">
            Publisher
          </a>{" "}
          · Input SHA-256 <code>{d.version}</code>
        </p>
      </details>
      <p>
        Historical report concentration depends on reporting and data
        suppression. Individual safety cannot be inferred from these tests.
      </p>
    </div>
  );
}

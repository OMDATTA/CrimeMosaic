import { useRef, useState, useEffect } from "react";
import { Cell, City, save, cities, fmt } from "./data";
import type { Settings, fit } from "./experiment";
import "./research.css";
type Props = {
  city: City | null;
  now: Cell[];
  past: Cell[];
  period: string;
  previous: string;
  radius: number;
  minimum: number;
  k: number;
  floor: number;
  category: string;
  name: string;
};
type Trial = ReturnType<typeof fit>;
type Result = {
  model: string;
  minimum: number;
  labels: number[];
  groups: number;
  noise: number;
  coverage: number;
  ms: number;
  ari: number;
  sil?: number;
  db?: number;
  ch?: number;
  dbcv?: number;
};
type Bench = {
  period: string;
  minimum: number;
  floor: number;
  radius: number;
  cells: number[][];
  results: Result[];
  k: number;
  choices: number[][];
};
type History = {
  city: City;
  version: string;
  source: string;
  dy: number;
  dx: number;
  series: {
    period: string;
    total: number;
    excluded: number;
    cells: number[][];
  }[];
};
type Outlook = {
  daily: number[];
  hour: number[];
  weekday: number[];
  unusual: string[];
  models: string[];
  runs: {
    days: number;
    mae: number[];
    rmse: number[];
    coverage: number[];
    drift: number[];
    shap: Record<string, number>;
    rows: {
      start: string;
      actual: number;
      predictions: number[];
      margin: number[];
    }[];
  }[];
};
const tones = [
  "#0072b2",
  "#d55e00",
  "#009e73",
  "#cc79a7",
  "#c48600",
  "#574fa0",
  "#388699",
];
const percent = (n: number) => (100 * n).toFixed(1) + "%";
const num = (n?: number) => (n == null ? "—" : n.toFixed(3));
const download = (file: string, value: unknown) =>
  save(file + ".json", JSON.stringify(value, null, 2));
function useAsset<T>(file: string) {
  const [state, set] = useState<{ file: string; data?: T; error?: boolean }>({
    file,
  });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set({ file });
    fetch("/" + file)
      .then(async (r) => {
        if (!r.ok) throw Error();
        if (file.endsWith(".json")) return r.json();
        const b = Uint8Array.from(atob(await r.text()), (c) => c.charCodeAt(0));
        return new Response(
          new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip")),
        ).json();
      })
      .then((data) => {
        if (active) set({ file, data });
      })
      .catch(() => {
        if (active) set({ file, error: true });
      });
    return () => {
      active = false;
    };
  }, [file, attempt]);
  return {
    data: state.file === file ? state.data : undefined,
    loading: state.error ? (
      <button onClick={() => retry(attempt + 1)}>
        Archive unavailable · Retry
      </button>
    ) : (
      <p role="status">Loading archive…</p>
    ),
  };
}
function Plot({
  cells,
  labels,
  title,
  heat = false,
}: {
  cells: Cell[];
  labels: number[];
  title: string;
  heat?: boolean;
}) {
  const x = cells.map((c) => c.lng * Math.cos((cells[0].lat * Math.PI) / 180)),
    y = cells.map((c) => c.lat);
  const mid = (a: number[]) => (Math.min(...a) + Math.max(...a)) / 2;
  const scale = Math.min(
    380 / (Math.max(...x) - Math.min(...x) || 1e-6),
    235 / (Math.max(...y) - Math.min(...y) || 1e-6),
  );
  const cx = mid(x),
    cy = mid(y);
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <svg
        viewBox="0 0 420 270"
        role="img"
        aria-label={title + " · north up, one dot per cell"}
      >
        {cells.map((c, i) => (
          <circle
            key={i}
            cx={210 + (x[i] - cx) * scale}
            cy={135 - (y[i] - cy) * scale}
            r={labels[i] < 0 ? 2 : Math.min(7, 2 + Math.sqrt(c.count) / 4)}
            fill={
              labels[i] < 0
                ? "#97a5af"
                : heat
                  ? ["#0072b2", "#d55e00"][labels[i]]
                  : tones[labels[i] % tones.length]
            }
            stroke="white"
            strokeWidth=".45"
          >
            <title>
              {c.lat.toFixed(4)}, {c.lng.toFixed(4)} ·{" "}
              {c.count ? c.count + " reports" : "suppressed or absent"} ·{" "}
              {labels[i] < 0
                ? "unassigned"
                : heat
                  ? labels[i]
                    ? "high"
                    : "low"
                  : "group " + (labels[i] + 1)}
            </title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}
function Benchmark({ city }: { city: City | null }) {
  const [id, choose] = useState(city || "chi"),
    { data, loading } = useAsset<Record<City, Bench>>("benchmark.txt");
  const [minimum, set] = useState(0),
    [left, first] = useState("HDBSCAN"),
    [right, second] = useState("K-Means++");
  if (!data) return loading;
  const b = data[id],
    m = minimum || b.minimum,
    cells = b.cells.map(([lat, lng, count]) => ({ lat, lng, count }));
  const rows = b.results.filter(
    (r) =>
      r.minimum === m || ["Gaussian mixture", "K-Means++"].includes(r.model),
  );
  const chart = (name: string, change: (s: string) => void) => {
    const row = rows.find((v) => v.model === name)!;
    return (
      <div>
        <select
          aria-label={name + " comparison"}
          value={name}
          onChange={(e) => change(e.target.value)}
        >
          {rows.map((v) => (
            <option key={v.model}>{v.model}</option>
          ))}
        </select>
        <Plot
          cells={cells}
          labels={row.labels}
          title={row.groups + " groups · " + percent(row.coverage) + " grouped"}
        />
      </div>
    );
  };
  return (
    <>
      <div className="rTools">
        <label>
          Archive
          <select
            value={id}
            onChange={(e) => {
              choose(e.target.value as City);
              set(0);
            }}
          >
            {Object.keys(data).map((k) => (
              <option key={k} value={k}>
                {cities[k as City].name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Density minimum
          <select value={m} onChange={(e) => set(+e.target.value)}>
            {Array.from(new Set(b.results.map((r) => r.minimum))).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button onClick={() => download(id + "-benchmark", b)}>
          Export trials ↓
        </button>
      </div>
      <p>
        Published benchmark · {b.period} · all categories · {cells.length} cells
        with {b.floor}+ reports · DBSCAN radius {b.radius} m · K-Means and
        mixture k = {b.k}. The density minimum also sets HDBSCAN’s minimum group
        size.
      </p>
      <div className="rPair">
        {chart(left, first)}
        {chart(right, second)}
      </div>
      <p>
        North is up. Grey dots are unassigned. Colours repeat and group numbers
        are independent across models.
      </p>
      <div className="rTable">
        <table>
          <thead>
            <tr>
              {[
                "Model",
                "Groups",
                "Noise¹",
                "Grouped",
                "Silhouette",
                "DB ↓",
                "CH ↑",
                "DBCV",
                "ARI",
                "ms",
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.model}>
                <td>{r.model}</td>
                <td>{r.groups}</td>
                <td>{fmt(r.noise)}</td>
                <td>{percent(r.coverage)}</td>
                <td>{num(r.sil)}</td>
                <td>{num(r.db)}</td>
                <td>{num(r.ch)}</td>
                <td>{num(r.dbcv)}</td>
                <td>{num(r.ari)}</td>
                <td>{r.ms.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        ¹ Unassigned reports. Lower Davies–Bouldin (DB) and higher
        Calinski–Harabasz (CH) suggest separation. DBCV measures density
        separation. Adjusted Rand (ARI) checks stability after dropping subsets.
        A dash means undefined. Runtime is from the benchmark machine.
      </p>
      <details>
        <summary>K selection · silhouette and weighted inertia</summary>
        <table>
          <tbody>
            {b.choices.map(([k, s, i]) => (
              <tr key={k}>
                <td>k = {k}</td>
                <td>{num(s)}</td>
                <td>{fmt(Math.round(i))} m² × reports</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
function Advanced(p: Props) {
  const [o, set] = useState<Settings>({
    radius: p.radius,
    minimum: p.minimum,
    k: p.k,
    weighted: false,
    haversine: false,
    temporal: 1,
    seed: 42,
    repeats: 10,
    iterations: 300,
    tolerance: 1,
    plus: true,
    auto: false,
  });
  const [result, show] = useState<Trial>(),
    [error, fail] = useState(""),
    [running, busy] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const index = (s: string) => +s.slice(0, 4) * 12 + Number(s.slice(5, 7) || 1);
  const gap = Math.abs(index(p.period) - index(p.previous));
  function run() {
    busy(true);
    fail("");
    show(undefined);
    const w = (worker.current = new Worker(
      new URL("./experiment.ts", import.meta.url),
      { type: "module" },
    ));
    const done = () => {
      busy(false);
      w.terminate();
    };
    w.onmessage = (e) => {
      if (e.data.error) fail(e.data.error);
      else show(e.data);
      done();
    };
    w.onerror = () => {
      fail("Worker unavailable. Reload to retry.");
      done();
    };
    w.postMessage({ options: o, now: p.now, past: p.past, gap });
  }
  const input = (
    key: keyof Settings,
    label: string,
    min: number,
    max: number,
    step = 1,
  ) => (
    <label>
      {label} · {String(o[key])}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number(o[key])}
        onChange={(e) => {
          show(undefined);
          set({ ...o, [key]: +e.target.value });
        }}
      />
    </label>
  );
  const check = (key: keyof Settings, label: string) => (
    <label>
      <input
        type="checkbox"
        checked={!!o[key]}
        onChange={(e) => {
          show(undefined);
          set({ ...o, [key]: e.target.checked });
        }}
      />{" "}
      {label}
    </label>
  );
  return (
    <>
      <p>
        {p.name} · {p.period} · {p.category || "All categories"} · {p.floor}+
        reports per cell · {p.now.length} current cells{" "}
        {p.past.length
          ? "and " + p.past.length + " from " + p.previous
          : "· no comparison cells"}
        . Runs locally in a worker.
      </p>
      <fieldset disabled={running} className="rSettings">
        {check("auto", "Suggest radius and k")}
        {check("haversine", "Haversine neighbourhoods")}
        {check("weighted", "Weight density by reports")}
        {check("plus", "K-Means++")}
        {!o.auto && input("radius", "Radius (m)", 200, 5000, 100)}
        {input(
          "minimum",
          o.weighted ? "Minimum reports" : "Minimum cells",
          2,
          o.weighted ? 500 : 30,
        )}
        {input("temporal", "Time radius (months)", 0, 60)}
        {!o.auto && input("k", "Centres", 2, 12)}
        {o.plus && input("repeats", "Starts", 1, 20)}
        {input("iterations", "Iteration cap", 10, 300, 10)}
        {input("tolerance", "Tolerance (m)", 0, 20)}
        {input("seed", "Seed", 1, 999)}
      </fieldset>
      <div className="rTools">
        <button className="primary" disabled={running} onClick={run}>
          {running ? "Calculating…" : "Run experiment"}
        </button>
        {result && (
          <button
            onClick={() =>
              download("spatial-experiment", { ...p, options: o, result })
            }
          >
            Export settings and cells ↓
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <h3>
            Radius {result.radius} m · k = {result.chosen.k}
          </h3>
          <p>
            Suggested radius {result.suggested} m uses the 85th percentile of
            neighbour distances by cell count. Automatic k maximises sampled
            silhouette. K-Means always uses projected metres and report weights.
          </p>
          <div className="rPair">
            <Plot cells={p.now} labels={result.db} title="DBSCAN" />
            <Plot cells={p.now} labels={result.chosen.label} title="K-Means" />
            {p.past.length > 0 && (
              <Plot
                cells={p.now}
                labels={result.st}
                title={"ST-DBSCAN · " + gap + " months apart"}
              />
            )}
            <Plot
              cells={p.now}
              labels={result.hot}
              heat
              title="Getis–Ord Gi* · adjusted q ≤ 0.05"
            />
          </div>
          <p>
            Grey marks unassigned cells or inconclusive Gi* results. Orange
            indicates high counts and blue low counts relative to eligible
            cells. Gi* uses a normal approximation and Benjamini–Hochberg
            adjustment. ST-DBSCAN links two periods only within the time radius
            and shows current cells.
          </p>
          <div className="rBars">
            {result.candidates.map((a) => (
              <label key={a.k}>
                k {a.k} · {num(a.sil)}
                <meter min={-1} max={1} value={a.sil} />
              </label>
            ))}
          </div>
        </>
      )}
    </>
  );
}
type Roll = {
  period: string;
  radius: number;
  minimum: number;
  groups: number;
  coverage: number;
  silhouette?: number;
};
function Trends() {
  type Score = { mae: number; rmse: number; n: number };
  const { data: models } = useAsset<
    Record<
      string,
      {
        version: string;
        cells: number;
        held: number;
        results: Record<string, { time: Score; block: Score }>;
      }
    >
  >("spatial-models.json");
  const { data: history } =
    useAsset<Record<string, { version: string; tests: Roll[] }>>(
      "rolling.json",
    );
  const [city, pick] = useState("chi"),
    [pos, set] = useState(35),
    [threshold, update] = useState(50),
    [play, toggle] = useState(false);
  const { data: d, loading } = useAsset<History>(city + "-history.txt");
  useEffect(() => {
    if (!play) return;
    const i = setInterval(() => set((p) => (p >= 35 ? 1 : p + 1)), 1400);
    return () => clearInterval(i);
  }, [play]);
  if (!d) return loading;
  const current = d.series[pos],
    before = d.series[pos - 1],
    indices = new Map<string, number[]>();
  for (const [i, s] of d.series.slice(0, pos + 1).entries())
    for (const [y, x, n] of s.cells) {
      const key = y + "," + x;
      if (!indices.has(key)) indices.set(key, Array(pos + 1).fill(null));
      indices.get(key)![i] = n;
    }
  const rows = current.cells.map(([y, x, n]) => {
    const series = indices.get(y + "," + x)!,
      prior = series[pos - 1];
    const periods = series.filter((v) => v >= threshold).length;
    return {
      lat: (y + 0.5) * d.dy,
      lng: (x + 0.5) * d.dx,
      count: n,
      prior,
      periods,
      delta: prior == null ? null : n - prior,
      flag:
        n < threshold
          ? -1
          : prior != null && prior < threshold
            ? 1
            : periods >= (pos + 1) * 0.75
              ? 0
              : 2,
    };
  });
  const evaluation =
    history?.[city]?.version === d.version
      ? history[city].tests.find((t) => t.period === current.period)
      : undefined;
  const peak = Math.max(...d.series.map((v) => v.total));
  return (
    <>
      <div className="rTools">
        <select
          aria-label="History archive"
          value={city}
          onChange={(e) => {
            toggle(false);
            pick(e.target.value);
          }}
        >
          <option value="chi">Chicago</option>
          <option value="sf">San Francisco</option>
        </select>
        <button onClick={() => toggle(!play)}>
          {play ? "Pause history" : "Play history"}
        </button>
        <label>
          Report threshold · {threshold}
          <input
            type="range"
            min="5"
            max="150"
            step="5"
            value={threshold}
            onChange={(e) => update(+e.target.value)}
          />
        </label>
        <button
          onClick={() =>
            download(city + "-trends", {
              source: d.source,
              version: d.version,
              period: current.period,
              threshold,
              rows,
            })
          }
        >
          Export trends ↓
        </button>
      </div>
      <h3>
        {current.period} · {fmt(current.total)} geolocated reports
      </h3>
      <p>
        Previous month {fmt(before.total)} ·{" "}
        {percent((current.total - before.total) / before.total)} change. Select
        a month to compare it with the month before.
      </p>
      <div className="rTimeline">
        {d.series.map((s, i) => (
          <button
            key={s.period}
            disabled={!i}
            title={s.period + " · " + s.total}
            aria-label={s.period}
            aria-pressed={i === pos}
            style={{ height: (100 * s.total) / peak + "%" }}
            onClick={() => {
              toggle(false);
              set(i);
            }}
          />
        ))}
      </div>
      <div className="line">
        <span>Jan 2023</span>
        <span>Jan 2024</span>
        <span>Jan 2025</span>
        <span>Dec 2025</span>
      </div>
      <div className="rPair">
        <Plot
          title={before.period}
          cells={rows.map((c) => ({ ...c, count: c.prior ?? 0 }))}
          labels={rows.map((c) => (c.prior >= threshold ? 0 : -1))}
        />
        <Plot
          title={current.period}
          cells={rows}
          labels={rows.map((c) => c.flag)}
        />
      </div>
      <p>
        Current cells only. Left blue dots met the previous threshold. Right
        orange dots crossed it this month. Blue dots met it in at least 75% of
        months from January 2023, green dots also meet it now. Grey means below
        threshold or missing. Cells with fewer than five reports are suppressed.
      </p>
      {evaluation && (
        <details open>
          <summary>Rolling DBSCAN check · {current.period}</summary>
          <p>
            Selected on the preceding 12 months · {evaluation.radius} m radius ·{" "}
            {evaluation.minimum} cells minimum. On {current.period} these
            settings found {evaluation.groups} groups covering{" "}
            {percent(evaluation.coverage)} of visible reports. Silhouette{" "}
            {num(evaluation.silhouette)}.
          </p>
          <button onClick={() => download(city + "-rolling", history?.[city])}>
            Export 24 checks ↓
          </button>
        </details>
      )}
      {models?.[city]?.version === d.version && models?.[city] && (
        <details>
          <summary>Spatial validation · Graph network and transformer</summary>
          <p>
            Next-month report counts · final six months. Each estimate uses six
            prior months. {models[city].held} of {models[city].cells} cells in 4
            × 4 blocks were withheld from training as targets and neighbours.
            Their own histories remain available. Only complete windows are
            scored.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Time MAE / RMSE</th>
                  <th>Held blocks MAE / RMSE</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(models[city].results).map(([name, v]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    {[v.time, v.block].map((r, i) => (
                      <td key={i}>
                        {r.mae} / {r.rmse} · n={r.n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Lower errors are better. Sparse locations are underrepresented.
            These are historical evaluations.
          </p>
        </details>
      )}
      <h3>Largest increases · paired cells</h3>
      <div className="rTable">
        <table>
          <thead>
            <tr>
              <th>Centre</th>
              <th>Previous</th>
              <th>Current</th>
              <th>Change</th>
              <th>Periods above</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((v) => v.delta != null && v.delta > 0)
              .sort((a, b) => b.delta! - a.delta!)
              .slice(0, 6)
              .map((r) => (
                <tr key={r.lat + "," + r.lng}>
                  <td>
                    {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                  </td>
                  <td>{r.prior}</td>
                  <td>{r.count}</td>
                  <td>+{r.delta}</td>
                  <td>
                    {r.periods}/{pos + 1}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p>
        <a href={d.source} target="_blank" rel="noreferrer">
          Publisher ↗
        </a>{" "}
        · snapshot {d.version.slice(0, 10)} · {current.excluded} exclusions from
        the retrieved rows. Counts include small cells.
      </p>
    </>
  );
}
function Forecast() {
  const { data: d, loading } = useAsset<Outlook>("outlook.json");
  const [i, set] = useState(0),
    [which, pick] = useState(3);
  if (!d) return loading;
  const r = d.runs[i],
    best = r.mae.indexOf(Math.min(...r.mae));
  const peak = Math.max(
    ...r.rows.flatMap((v) => [
      v.actual,
      v.predictions[which] + v.margin[which],
    ]),
  );
  const path = (fn: (p: (typeof r.rows)[number]) => number) =>
    r.rows.map((p, j) => [j * 30, 180 - (170 * fn(p)) / peak].join(","));
  const night = d.hour.reduce((s, v, h) => s + (h >= 18 || h < 6 ? v : 0), 0);
  return (
    <>
      <div className="rTools">
        <strong>Chicago · citywide</strong>
        {d.runs.map((v, j) => (
          <button key={j} aria-pressed={i === j} onClick={() => set(j)}>
            {v.days} days
          </button>
        ))}
        <button onClick={() => download("chicago-outlook", d)}>
          Download study ↓
        </button>
      </div>
      <h3>{d.models[best]} had the smallest mean absolute error</h3>
      <p>
        24 held-out {r.days}-day windows ending December 2025. Each prediction
        uses only earlier observations. Select a model to inspect its historical
        estimates.
      </p>
      <div className="rTable">
        <table>
          <thead>
            <tr>
              <th>Model</th>
              <th>MAE ↓</th>
              <th>RMSE ↓</th>
              <th>Interval coverage</th>
              <th>Δ error</th>
            </tr>
          </thead>
          <tbody>
            {d.models.map((m, j) => (
              <tr key={m}>
                <td>
                  <button aria-pressed={which === j} onClick={() => pick(j)}>
                    {m}
                  </button>
                </td>
                <td>{r.mae[j]}</td>
                <td>{r.rmse[j]}</td>
                <td>{percent(r.coverage[j])}</td>
                <td>{r.drift[j]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figure>
        <figcaption>
          Teal · recorded &nbsp; / &nbsp; Orange · {d.models[which]} &nbsp; /
          &nbsp; Shading · estimated 90% interval
        </figcaption>
        <svg
          viewBox="-5 0 700 190"
          role="img"
          aria-label="Recorded and estimated counts by window"
        >
          <polygon
            fill="#f08a2630"
            points={[
              ...path((v) => v.predictions[which] + v.margin[which]),
              ...path((v) =>
                Math.max(0, v.predictions[which] - v.margin[which]),
              ).reverse(),
            ].join(" ")}
          />
          {[path((v) => v.actual), path((v) => v.predictions[which])].map(
            (a, j) => (
              <polyline
                key={j}
                points={a.join(" ")}
                fill="none"
                stroke={j ? "#ea771d" : "var(--teal)"}
                strokeWidth="3"
              />
            ),
          )}
        </svg>
        <div className="line">
          {r.rows[0].start}
          <span>{r.rows.at(-1)!.start} · window starts</span>
        </div>
      </figure>
      <p>
        Errors are in reports. Δ error compares mean absolute error in the last
        six windows with the first six. The LSTM uses a fixed 2022 training
        window. The interval uses the 90th percentile of earlier absolute
        errors. Its measured coverage can be lower than 90%.
      </p>
      <details>
        <summary>XGBoost explanation · last window</summary>
        <p>
          Tree SHAP contributions in reports, added to the base estimate. These
          describe model behaviour, not causes.
        </p>
        {Object.entries(r.shap).map(([k, v]) => (
          <div key={k} className="line">
            {k}
            <b>{v}</b>
          </div>
        ))}
      </details>
      <details>
        <summary>Time patterns and unusual days</summary>
        <p>
          2022–25 · {percent(night / d.hour.reduce((a, b) => a + b))} from 18:00
          to 05:59 local time. Weekend share{" "}
          {percent(
            (d.weekday[5] + d.weekday[6]) / d.daily.reduce((a, b) => a + b),
          )}
          .
        </p>
        <div className="rBars">
          {d.hour.map((n, h) => (
            <label key={h}>
              {h}:00 · {fmt(n)}
              <meter value={n} max={Math.max(...d.hour)} />
            </label>
          ))}
        </div>
        <p>
          Isolation Forest fitted on daily totals for 2022–24 flagged{" "}
          {d.unusual.length} unusual days in 2025. Investigate coverage and
          reporting changes first.
        </p>
        <p>{d.unusual.join(", ")}</p>
      </details>
      <p>
        <a href="https://data.cityofchicago.org/d/ijzp-q8t2">
          Chicago Police public records ↗
        </a>{" "}
        · 1,461 calendar days, including reports without map coordinates. No
        live or personal risk estimates.
      </p>
    </>
  );
}
const tabs = [
  "Model comparison",
  "Advanced settings",
  "Monthly change",
  "Forecast tests",
];
export function Research(p: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const [tab, pick] = useState(-1);
  return (
    <>
      <button
        className="full researchLaunch"
        onClick={() => {
          pick(0);
          box.current?.showModal();
        }}
      >
        Research lab · Compare models ↗
      </button>
      <dialog
        className="research"
        aria-label="Research lab"
        ref={box}
        onClose={() => pick(-1)}
      >
        <div className="line">
          <h2>Research lab</h2>
          <div className="rTools">
            <button onClick={() => window.print()}>Print / PDF</button>
            <button onClick={() => box.current?.close()}>Close</button>
          </div>
        </div>
        <div className="rTools rTabs">
          {tabs.map((v, j) => (
            <button key={v} aria-pressed={tab === j} onClick={() => pick(j)}>
              {v}
            </button>
          ))}
        </div>
        {tab === 0 ? (
          <Benchmark city={p.city} />
        ) : tab === 1 ? (
          <Advanced {...p} />
        ) : tab === 2 ? (
          <Trends />
        ) : tab === 3 ? (
          <Forecast />
        ) : null}
      </dialog>
    </>
  );
}

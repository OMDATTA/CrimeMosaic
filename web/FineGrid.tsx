import { useState, useEffect } from "react";
import { City, Data, Row, fmt } from "./data";
import { packed } from "./packed";
import "./signals.css";
type Grid = {
  dx: number;
  dy: number;
  cells: [number, number, number][];
  valid: number;
  excluded: number;
  hours: number[];
};
type Archive = Record<string, Grid>;
export function FineGrid({
  city,
  period,
  active,
  back,
  installGrid,
}: {
  city: City;
  period: string;
  active: boolean;
  back: () => void;
  installGrid: (data: Data, label: string, period: string) => void;
}) {
  const [size, choose] = useState("250"),
    [archive, set] = useState<Archive>(),
    [load, open] = useState(active),
    [error, fail] = useState(false);
  const supported = ["chi", "ny", "la", "sf", "lon"].includes(city);
  useEffect(() => {
    if (!supported || !load || archive) return;
    let live = true;
    packed<Archive>("fine")
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [load, supported, archive]);
  if (!supported) return null;
  const entries = Object.entries(archive || {})
    .filter(([key]) => key.startsWith(city + "/") && key.endsWith("/" + size))
    .map(([key, g]) => ({ month: key.split("/")[1], g }));
  const selected =
    entries.find((e) => e.month === period) ||
    entries.find((e) => e.month === "2024-06");
  function apply() {
    if (!selected) return;
    const rows = entries.flatMap(({ month, g }) =>
      g.cells.map(([i, j, n]): Row => [month, i, j, "Combined reports", n]),
    );
    installGrid(
      {
        rows,
        dx: selected.g.dx,
        dy: selected.g.dy,
        excluded: entries.reduce((n, e) => n + e.g.excluded, 0),
      },
      "Fine · " + size + " m",
      selected.month,
    );
  }
  const g = selected?.g,
    h = g?.hours || [],
    peak = h.indexOf(Math.max(...h));
  return (
    <details
      className="fineChoice"
      onToggle={(e) => {
        if (e.currentTarget.open) open(true);
      }}
    >
      <summary>High-resolution grids</summary>
      <p>
        Historical sample · all categories combined. Cells with fewer than five
        reports are hidden. Smaller grids hide more reports.
      </p>
      <select
        aria-label="Grid precision"
        value={size}
        onChange={(e) => choose(e.target.value)}
      >
        {[100, 250, 500].map((n) => (
          <option value={n} key={n}>
            {n} m
          </option>
        ))}
      </select>
      {g ? (
        <>
          <p>
            Preview · {selected?.month} · {size} m<br />
            {fmt(g.cells.reduce((n, c) => n + c[2], 0))} of {fmt(g.valid)} valid
            reports retained · {fmt(g.excluded)} excluded before grouping.
          </p>
          {h.length > 0 && (
            <>
              <div
                style={{
                  display: "flex",
                  height: 38,
                  alignItems: "end",
                  gap: 2,
                }}
              >
                {h.map((n, i) => (
                  <span
                    key={i}
                    title={i + ":00 · " + fmt(n)}
                    style={{
                      flex: 1,
                      height: (100 * n) / h[peak] + "%",
                      background: i === peak ? "#f57825" : "var(--teal)",
                    }}
                  />
                ))}
              </div>
              <p>
                Chicago · 00–23 local time. Peak hour {peak}:00 with{" "}
                {fmt(h[peak])} reports citywide before suppression.
              </p>
            </>
          )}
          <button className="primary full" onClick={apply}>
            Open detailed heatmap
          </button>
        </>
      ) : (
        <p>
          {error
            ? "Detailed grids unavailable. Reload to retry."
            : "Loading grid…"}
        </p>
      )}
      {active && <button onClick={back}>Return to archive</button>}
    </details>
  );
}

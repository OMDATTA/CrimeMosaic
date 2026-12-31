import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import history from "./history.json";
import { Cell, Data, fmt, period, save } from "./data";
export function History() {
  const [year, choose] = useState(2025);
  const { counts, months, predictions, mae, rmse } = history;
  const pos = (year - 2001) * 12;
  return (
    <>
      <h3>Chicago · 2001–2025</h3>
      <p>
        Monthly citywide rows from{" "}
        <a
          href="https://data.cityofchicago.org/d/ijzp-q8t2"
          target="_blank"
          rel="noreferrer"
        >
          Chicago Police
        </a>
        , including rows without map coordinates. The six-month grid has
        different coverage.
      </p>
      <label>
        Calendar year
        <select value={year} onChange={(e) => choose(+e.target.value)}>
          {Array.from({ length: 25 }, (_, i) => (
            <option key={i}>{2025 - i}</option>
          ))}
        </select>
      </label>
      <h3>
        {fmt(counts.slice(pos, pos + 12).reduce((a, b) => a + b))} rows in{" "}
        {year}
      </h3>
      <table>
        <thead>
          <tr>
            <th>Month</th>
            <th>Recorded</th>
            <th>Forest estimate</th>
          </tr>
        </thead>
        <tbody>
          {counts.slice(pos, pos + 12).map((n, i) => (
            <tr key={i}>
              <td>{period(months[pos + i])}</td>
              <td
                style={{
                  background:
                    "linear-gradient(to right,var(--active) " +
                    (100 * n) / Math.max(...counts) +
                    "%, transparent 0)",
                }}
              >
                {fmt(n)}
              </td>
              <td>{year >= 2023 ? fmt(predictions[pos + i - 264][2]) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>36 one-month backtests · 2023–25</h3>
      <p>
        Each estimate uses earlier months only. Lower errors are better.
        Historical records may have been revised after the forecast date.
      </p>
      <table>
        <thead>
          <tr>
            <th>Method</th>
            <th>MAE</th>
            <th>RMSE</th>
          </tr>
        </thead>
        <tbody>
          {["Previous month", "Same month last year", "Random forest"].map(
            (s, i) => (
              <tr key={s}>
                <td>{s}</td>
                <td>{fmt(mae[i])}</td>
                <td>{fmt(rmse[i])}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      <button
        className="outline full"
        onClick={() =>
          save(
            "chicago-months.csv",
            [
              "month,rows,previous_month,prior_year,random_forest",
              ...months.map((m, i) =>
                [m, counts[i], ...(predictions[i - 264] || ["", "", ""])].join(
                  ",",
                ),
              ),
            ].join("\n"),
          )
        }
      >
        Download monthly series ↓
      </button>
    </>
  );
}
export function Quality({
  data,
  name,
  months,
  counts,
  cat,
}: {
  data: Data;
  name: string;
  months: string[];
  counts: number[];
  cat: string;
}) {
  const total = data.rows.reduce((n, r) => n + r[4], 0);
  const metrics = {
    source: name,
    accepted: total,
    excluded: data.excluded,
    duplicates: data.duplicates ?? null,
    conflictingBins: data.conflicts ?? null,
    missingIds: data.missingIds ?? null,
    outsideYear: data.outsideYear ?? null,
    categories: new Set(data.rows.map((r) => r[3])).size,
    groups: data.rows.length,
    grid: [data.dy, data.dx],
  };
  return (
    <>
      <h3>{name} · Import and coverage</h3>
      <table>
        <tbody>
          {Object.entries(metrics)
            .slice(1, -1)
            .map(([label, v]) => (
              <tr key={label}>
                <th>{label.replace(/([A-Z])/g, " $1").toLowerCase()}</th>
                <td>{typeof v === "number" ? fmt(v) : "Unavailable"}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p>
        Counts above cover the whole dataset. Totals below include cells hidden
        by the display threshold.
      </p>
      <button
        className="outline full"
        onClick={() =>
          save(
            "quality.json",
            JSON.stringify(
              { metrics, category: cat || "All", months, counts },
              null,
              2,
            ),
          )
        }
      >
        Download quality report ↓
      </button>
      <h3>{cat || "All categories"}</h3>
      <table>
        <tbody>
          {months.map((m, i) => (
            <tr key={m}>
              <td>{period(m)}</td>
              <td>{fmt(counts[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
export function Pair({
  now,
  then,
  month,
  previous,
  data,
  dark,
}: {
  now: Cell[];
  then: Cell[];
  month: string;
  previous: string;
  data: Data;
  dark: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const max = Math.max(
    1,
    ...[now, then].map((ps) => ps.reduce((n, p) => Math.max(n, p.count), 0)),
  );
  useEffect(() => {
    const maps = Array.from(
      root.current!.querySelectorAll<HTMLElement>(".pairedMap"),
    ).map((el, i) => {
      const m = L.map(el, {
        preferCanvas: true,
        zoomControl: i === 0,
        zoomAnimation: false,
      });
      L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/" +
          (dark ? "dark_all" : "light_all") +
          "/{z}/{x}/{y}.png",
        {
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>',
        },
      ).addTo(m);
      for (const { lat, lng, count } of i ? now : then)
        L.rectangle(
          [
            [lat - data.dy / 2, lng - data.dx / 2],
            [lat + data.dy / 2, lng + data.dx / 2],
          ],
          {
            weight: 0.4,
            color: dark ? "#ffbd72" : "#00665f",
            fillOpacity: Math.sqrt(count / max),
          },
        )
          .bindTooltip(fmt(count) + " records")
          .addTo(m);
      return m;
    });
    const bounds = L.latLngBounds(
      [...now, ...then].map((p) => [p.lat, p.lng] as [number, number]),
    );
    let syncing = false;
    const fit = () => {
      maps.forEach((m) => m.invalidateSize());
      if (bounds.isValid())
        maps[0].fitBounds(bounds, {
          padding: [8, 8],
          maxZoom: 15,
          animate: false,
        });
    };
    maps.forEach((m, i) =>
      m.on("move", () => {
        if (syncing) return;
        syncing = true;
        maps[1 - i].setView(m.getCenter(), m.getZoom(), { animate: false });
        syncing = false;
      }),
    );
    const resize = new ResizeObserver(fit);
    resize.observe(root.current!);
    fit();
    return () => {
      resize.disconnect();
      maps.forEach((m) => m.remove());
    };
  }, []);
  return (
    <>
      <p>
        Pan either map. Both use the same intensity scale up to {fmt(max)} rows
        per cell. Only cells with at least five rows appear.
      </p>
      <div className="paired" ref={root}>
        {[then, now].map((ps, i) => (
          <div key={i}>
            <b>
              {period(i ? month : previous)} ·{" "}
              {fmt(ps.reduce((n, p) => n + p.count, 0))} mapped
            </b>
            <div className="pairedMap" />
          </div>
        ))}
      </div>
    </>
  );
}

import years from "./communities.json";
import type { Area } from "./places";
export function Communities() {
  const [year, choose] = useState<keyof typeof years>("2025");
  const [query, setQuery] = useState(""),
    [name, pick] = useState("Austin");
  const [areas, set] = useState<Area[]>([]);
  const [error, fail] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const row = years[year];
  const pairs = Object.entries(row.areas).sort((a, b) => b[1] - a[1]);
  const maximum = pairs[0]?.[1] || 1;
  const annual = history.counts
    .slice((+year - 2001) * 12, (+year - 2000) * 12)
    .reduce((a, b) => a + b);
  const value = (a: string) => (row.areas as Record<string, number>)[a];
  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/areas.json", { signal: controller.signal })
      .then((r) => r.json())
      .then((a) => {
        if (!Array.isArray(a)) throw Error();
        set(a);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!areas.length) return;
    const m = L.map(box.current!, {
      attributionControl: false,
      scrollWheelZoom: false,
    });
    const group = L.featureGroup().addTo(m);
    for (const [a, , rings] of areas) {
      const n = value(a);
      const title = document.createElement("span");
      title.textContent = a + " · " + (n ? fmt(n) : "Unlisted");
      L.polygon(rings, {
        weight: a === name ? 3 : 1,
        color: a === name ? "#f19c28" : "#fff",
        fillColor: n ? "#036d76" : "#888",
        fillOpacity: n ? 0.15 + 0.85 * Math.sqrt(n / maximum) : 0.2,
      })
        .bindTooltip(title)
        .on("click", () => pick(a))
        .addTo(group);
    }
    m.fitBounds(group.getBounds(), { padding: [6, 6] });
    return () => {
      m.remove();
    };
  }, [areas, year, name]);
  const filtered = pairs.filter(([a]) =>
    a.toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <>
      <p>
        Chicago Police · 77 community areas. Area codes come from published
        records, independently of the grid map.
      </p>
      <label>
        Extract year
        <select
          value={year}
          onChange={(e) => choose(e.target.value as keyof typeof years)}
        >
          {Object.keys(years)
            .reverse()
            .map((y) => (
              <option key={y}>{y}</option>
            ))}
        </select>
      </label>
      <p>
        <strong>{fmt(row.total)} rows</strong> in this extract ·{" "}
        {fmt(row.unassigned)} lack a valid area. The monthly snapshot sums to{" "}
        {fmt(annual)} rows for {year}.
      </p>
      <p>
        Area coverage varies by year. Shading scales to the highest area count
        in each year. Grey means missing or fewer than five rows.
      </p>
      <h3>
        {name} · {value(name) ? fmt(value(name)) : "Unlisted"}
      </h3>
      <div ref={box} style={{ height: "37dvh", background: "var(--wash)" }} />
      {error && <p>Boundary layer unavailable. The table remains available.</p>}
      <p>
        City of Chicago ·{" "}
        <a
          href="https://data.cityofchicago.org/d/igwz-8jzy"
          target="_blank"
          rel="noreferrer"
        >
          Chicago boundaries
        </a>
      </p>
      <input
        type="search"
        aria-label="Find Chicago community"
        placeholder="Search community areas"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button
        className="outline full"
        onClick={() =>
          save(
            "chicago-areas-" + year + ".csv",
            [
              "year,community_area,archive_count",
              ...filtered.map(([a, n]) => [year, a, n].join(",")),
            ].join("\n"),
          )
        }
      >
        Export {filtered.length} {filtered.length === 1 ? "area" : "areas"} ↓
      </button>
      {filtered.map(([a, n]) => (
        <button
          key={a}
          style={{ width: "100%", justifyContent: "space-between" }}
          aria-pressed={a === name}
          onClick={() => pick(a)}
        >
          {a}
          <b>{fmt(n)}</b>
        </button>
      ))}
    </>
  );
}

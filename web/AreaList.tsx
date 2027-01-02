import { useMemo, useState } from "react";
import { type Area, contains } from "./places";
import { type City, type Data, hasOutlines, fmt } from "./data";
import "./crimeFinder.css";
export type AreaSummary = {
  area: Area;
  total: number;
  types: [string, number][];
};
export function useSummary(
  data: Data | null,
  city: City | null,
  areas: Area[],
  when: string,
  cat: string,
) {
  return useMemo(() => {
    if (!city || !hasOutlines(city) || !data || !cat || !areas.length)
      return [];
    const grouped = new Map<Area, Map<string, number>>();
    const byCell = new Map<string, Area | undefined>();
    const boxes = areas.map((a) => {
      let north = -90,
        south = 90,
        east = -180,
        west = 180;
      for (const ring of a[2])
        for (const [lat, lng] of ring) {
          north = Math.max(north, lat);
          south = Math.min(south, lat);
          east = Math.max(east, lng);
          west = Math.min(west, lng);
        }
      return { a, north, south, east, west };
    });
    for (const [time, i, j, name, n] of data.rows) {
      if (time !== when) continue;
      const k = i + ":" + j;
      if (!byCell.has(k)) {
        const p = {
          lat: (i + 0.5) * data.dy,
          lng: (j + 0.5) * data.dx,
          count: 0,
        };
        byCell.set(
          k,
          boxes.find(
            ({ a, north, south, east, west }) =>
              p.lat >= south &&
              p.lat <= north &&
              p.lng >= west &&
              p.lng <= east &&
              contains(a, p),
          )?.a,
        );
      }
      const area = byCell.get(k);
      if (!area) continue;
      const types = grouped.get(area) || new Map<string, number>();
      types.set(name, (types.get(name) || 0) + n);
      grouped.set(area, types);
    }
    return Array.from(
      grouped,
      ([area, counts]): AreaSummary => ({
        area,
        total: counts.get(cat) ?? 0,
        types: [...counts]
          .filter(([, n]) => n >= 5)
          .sort((a, b) => b[1] - a[1]),
      }),
    )
      .filter((a) => a.total >= 5)
      .sort((a, b) => b.total - a.total);
  }, [data, city, areas, when, cat]);
}
export function AreaList({
  summary,
  selected,
  choose,
  cat,
}: {
  summary: AreaSummary[];
  selected: string;
  choose: (s: string) => void;
  cat: string;
}) {
  const active = summary.find((a) => a.area[0] === selected);
  const [query, search] = useState("");
  const visible = summary.filter((a) =>
    a.area[0].toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="rankHeat">
      <b>Highest reported counts · {cat}</b>
      <p>
        Grouped by cell centre before hiding small cells. Areas and types below
        five are hidden. Counts vary with population and reporting.
      </p>
      {active && (
        <>
          <button onClick={() => choose("")}>← All areas</button>
          <b>
            {selected} · {fmt(active.total)} {cat}
          </b>
          <Profile items={active.types} />
        </>
      )}
      <input
        className="areaFilter"
        type="search"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder="Find a district or neighbourhood"
        aria-label="Find ranked area"
      />
      <div className="crimeList">
        {visible.map(({ area: [name], total }) => (
          <button
            key={name}
            aria-pressed={name === selected}
            onClick={() => choose(name)}
          >
            <span>{name}</span>
            <b>{fmt(total)}</b>
          </button>
        ))}
      </div>
      {!visible.length && <p>No matching area.</p>}
    </div>
  );
}
export function Profile({ items }: { items: [string, number | null][] }) {
  const rows = items
    .filter(
      ([label, n]) =>
        n != null &&
        ![
          "All published offences",
          "Five major offences",
          "Recorded offences",
        ].includes(label),
    )
    .sort((a, b) => b[1]! - a[1]!);
  return (
    <div className="crimeProfile">
      <b>Crime types in this area</b>
      {rows.map(([label, n]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{fmt(n!)}</b>
          <i style={{ width: (100 * n!) / Math.max(1, rows[0][1]!) + "%" }} />
        </div>
      ))}
    </div>
  );
}

import L from "leaflet";
import { useState, useEffect, type RefObject } from "react";
import { fmt, period } from "./data";

import { packed } from "./packed";
import type { DistrictCity } from "./Districts";
import type { Geometry } from "geojson";
import { matchLabel } from "./CrimeFinder";

type DistrictData = {
  cats: string[];
  records: Record<string, Record<string, (number | null)[]>>;
  parts: [string, Geometry, [number, number]][];
};
const ramp = ["#54b6ff", "#25c8c1", "#ffdf45", "#ff802d", "#de2447"];
export function DistrictHeat({
  query,
  preview,
  id,
  map,
  open,
  dark,
}: {
  query: string;
  preview: (v: { label: string; time: string }) => void;
  id: DistrictCity;
  map: RefObject<L.Map | null>;
  open: (id: DistrictCity, measure: string, name: string) => void;
  dark: boolean;
}) {
  const [data, set] = useState<DistrictData>(),
    [idx, choose] = useState(0),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    packed<DistrictData>("districts/" + id)
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    if (data)
      choose(Math.max(0, data.cats.indexOf(matchLabel(data.cats, query))));
  }, [data, query]);
  const time =
    Object.keys(data?.records || {})
      .sort()
      .at(-1) || "";
  useEffect(() => {
    if (data) preview({ label: data.cats[idx], time });
  }, [preview, data, idx, time]);
  useEffect(() => {
    const m = map.current;
    if (!data || !m) return;
    const group = L.layerGroup().addTo(m);
    const rows = data.records[time];
    const counts = Object.values(rows)
      .map((a) => a[idx])
      .filter((n): n is number => n !== null)
      .sort((a, b) => a - b);
    if (!m.getPane("districtHeat"))
      m.createPane("districtHeat").style.zIndex = "425";
    for (const [name, geometry] of data.parts) {
      const n = rows[name]?.[idx];
      const color =
        n == null
          ? "#8999aa"
          : ramp[Math.floor((5 * counts.indexOf(n)) / counts.length)];
      const shape = L.geoJSON(geometry, {
        pane: "districtHeat",
        style: {
          fillColor: color,
          fillOpacity: n == null ? 0.15 : 0.69,
          color: "#ffffff",
          weight: 1.3,
        },
      }).addTo(group);
      const text = document.createElement("span");
      text.textContent =
        name +
        " · " +
        data.cats[idx] +
        " · " +
        (n == null ? "No count" : fmt(n));
      shape
        .bindTooltip(text, { sticky: true })
        .on("click", () => open(id, data.cats[idx], name));
    }
    return () => {
      group.remove();
    };
  }, [map, id, time, data, idx, dark, open]);
  if (error) return <div className="heatDock">District counts unavailable</div>;
  if (!data) return null;
  return (
    <div className="heatDock districtDock">
      <b>{period(time)}</b>
      <select
        aria-label="Map crime type"
        value={idx}
        onChange={(e) => choose(+e.target.value)}
      >
        {data.cats.map((label, i) => (
          <option key={label} value={i}>
            {label}
          </option>
        ))}
      </select>
      <button onClick={() => open(id, data.cats[idx], "")}>
        Rank districts
      </button>
    </div>
  );
}

import type { AreaSummary } from "./AreaList";
export { useSummary, type AreaSummary } from "./AreaList";
export function RankedLayer({
  map,
  summary,
  selected,
  choose,
  category,
}: {
  map: RefObject<L.Map | null>;
  summary: AreaSummary[];
  selected: string;
  choose: (s: string) => void;
  category: string;
}) {
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const group = L.featureGroup().addTo(m);
    for (const {
      area: [name, , rings],
      total,
    } of summary) {
      const active = selected === name;
      const index = Math.min(
        4,
        Math.floor(5 * Math.sqrt(total / summary[0].total)),
      );
      const polygon = L.polygon(rings, {
        color: active ? "#172239" : "#fff",
        weight: active ? 3 : 1,
        fillColor: ramp[index],
        fillOpacity: selected && !active ? 0.13 : 0.71,
      }).addTo(group);
      const tip = document.createElement("b");
      tip.textContent = name + " · " + fmt(total) + " " + category;
      polygon
        .bindTooltip(tip, { sticky: true })
        .on("click", () => choose(name));
      if (active)
        m.fitBounds(polygon.getBounds(), {
          padding: [48, 56],
          maxZoom: 15,
          animate: false,
        });
    }
    if (!selected && group.getBounds().isValid())
      m.fitBounds(group.getBounds(), { padding: [42, 56], animate: false });
    return () => {
      group.remove();
    };
  }, [map, summary, selected, choose, category]);
  return null;
}

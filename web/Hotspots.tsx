import { resolution, coarsen } from "./resolution.mjs";
import { RankedLayer, useSummary } from "./AreaHeat";
import { matchLabel } from "./CrimeFinder";
import { useAreas } from "./places";
import { useMemo, useState, useEffect, useRef, type RefObject } from "react";
import { ChevronLeft, ChevronRight, X, Flame } from "lucide-react";
import L from "leaflet";
import {
  type City,
  type Data,
  type Cell,
  grid,
  fmt,
  cities,
  archive,
  period,
} from "./data";
import { type Peak, surface } from "./spatial";
import { heatLayer } from "./heat";
import "./hotspots.css";

type Counts = [string, number][];
const cellKey = (p: Cell, d: Data) =>
  Math.floor(p.lat / d.dy) + ":" + Math.floor(p.lng / d.dx);
export function useTypes(d: Data | undefined, time: string, category: string) {
  return useMemo(() => {
    const index = new Map<string, Map<string, number>>();
    if (d)
      for (const [t, i, j, name, n] of d.rows) {
        if (
          t !== time ||
          (category && name !== category) ||
          name === "Combined reports"
        )
          continue;
        const key = i + ":" + j,
          totals = index.get(key) ?? new Map<string, number>();
        totals.set(name, (totals.get(name) ?? 0) + n);
        index.set(key, totals);
      }
    return (p: Cell): Counts =>
      [...((d && index.get(cellKey(p, d))) || [])]
        .filter(([, n]) => n >= 5)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [d, time, category]);
}

export function TypeBars({
  types,
  total,
  combined,
}: {
  types: Counts;
  total: number;
  combined: boolean;
}) {
  if (combined)
    return (
      <p className="mixNote">
        Combined totals only. Return to the archive for crime types.
      </p>
    );
  return (
    <div className="typeBars" aria-label="Reported types in this cell">
      {types.map(([name, n]) => (
        <div key={name}>
          <div>
            <span>{name}</span>
            <strong>{fmt(n)}</strong>
          </div>
          <div className="mixTrack">
            <i style={{ width: (100 * n) / total + "%" }} />
          </div>
        </div>
      ))}
      {types.reduce((a, [, n]) => a + n, 0) < total && (
        <p className="mixNote">Types with fewer than 5 reports are hidden.</p>
      )}
    </div>
  );
}

export function framePeak(m: L.Map, p: Peak, minZoom: number) {
  const zoom = Math.max(m.getZoom(), minZoom);
  const { x, y } = m.getSize();
  const offset =
    x < 720 || innerHeight <= 610
      ? L.point(0, Math.max(0, y / 2 - 82))
      : L.point(96, 0);
  const target = m.unproject(m.project(p, zoom).add(offset), zoom);
  m.flyTo(target, zoom, {
    duration: 0.5,
    animate: !matchMedia("(prefers-reduced-motion:reduce)").matches,
  });
}
export function hotspotPin(p: Peak, types: Counts, active: boolean) {
  const main = types[0]?.[0];
  const title =
    "Peak " +
    p.rank +
    " · " +
    fmt(p.count) +
    " reports" +
    (main ? " · " + main : "") +
    " · " +
    (p.q <= 0.05 ? "Gi* q ≤ 0.05" : "descriptive");
  const badge = document.createElement("span");
  badge.textContent = String(p.rank);
  if (main && (p.rank === 1 || active)) {
    const type = document.createElement("span");
    type.className = "peakType";
    type.textContent = main + " · " + fmt(types[0][1]);
    badge.append(type);
  }
  const marker = L.marker(p, {
    title,
    alt: title,
    icon: L.divIcon({
      className:
        "signalDot" +
        (p.q <= 0.05 ? " confirmed" : "") +
        (active ? " picked" : ""),
      html: badge,
      iconSize: [30, 30],
    }),
    zIndexOffset: (active ? 2000 : 850) - p.rank,
  });
  const label = document.createElement("span");
  label.textContent = title;
  return marker.bindTooltip(label, { direction: "top", offset: [0, -15] });
}

export function HotCard({
  peak,
  peaks,
  types,
  time,
  location,
  combined = false,
  select,
  close,
}: {
  peak: Peak;
  peaks: Peak[];
  types: Counts;
  time: string;
  location: string;
  combined?: boolean;
  select: (p: Peak) => void;
  close: () => void;
}) {
  const i = peaks.indexOf(peak);
  const touch = useRef<number | null>(null);
  const step = (dir: number) =>
    select(peaks[(i + dir + peaks.length) % peaks.length]);
  if (i < 0) return null;
  return (
    <section
      className="heatSheet"
      aria-label="Hotspot details"
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
        if (touch.current != null && Math.abs(dx) > 65) step(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      <header>
        <div>
          <small>
            <Flame size={14} /> HOTSPOT {peak.rank} · {period(time)}
          </small>
          <h3>{location || "Grid centre"}</h3>
        </div>
        <button aria-label="Close hotspot" onClick={close}>
          <X size={18} />
        </button>
      </header>
      <div className="mixBody">
        <b>{fmt(peak.count)} reports in this cell</b>
        <TypeBars types={types} total={peak.count} combined={combined} />
      </div>
      <div className="mixFooter">
        <span>
          Approximate centre
          <br />
          {peak.lat.toFixed(4)}, {peak.lng.toFixed(4)}
        </span>
        {peaks.length > 1 && (
          <>
            <button aria-label="Previous hotspot" onClick={() => step(-1)}>
              <ChevronLeft size={19} />
            </button>
            {i + 1}/{peaks.length}
            <button aria-label="Next hotspot" onClick={() => step(1)}>
              <ChevronRight size={19} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}

export function CityHeat({
  query,
  preview,
  city,
  map,
  dark,
}: {
  query: string;
  preview: (v: { label: string; time: string }) => void;
  city: City;
  map: RefObject<L.Map | null>;
  dark: boolean;
}) {
  const [data, set] = useState<Data>(),
    [failed, fail] = useState(false),
    [enabled, toggle] = useState(true),
    [category, filter] = useState(""),
    [month, change] = useState(""),
    [picked, pick] = useState<Peak>();
  useEffect(() => {
    let live = true;
    archive(city)
      .then((d) => {
        if (live) set(d);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [city]);
  const times = useMemo(
    () => [...new Set(data?.rows.map((r) => r[0]))].sort().reverse(),
    [data],
  );
  useEffect(() => {
    if (!data) return;
    const label = matchLabel([...new Set(data.rows.map((r) => r[3]))], query);
    const last =
      label &&
      times.find((t) => data.rows.some((r) => r[0] === t && r[3] === label));
    change(last || "");
    filter(label);
    pick(undefined);
  }, [query, data, times]);
  const time = month || times[0] || "";
  useEffect(() => {
    if (data) preview({ label: category, time });
  }, [category, time, data, preview]);
  const size = useMemo(
    () => (data ? resolution(data.rows, time, category) : 1),
    [data, time, category],
  );
  const mapped = useMemo(
    () => (data ? coarsen(data, size) : undefined),
    [data, size],
  );
  const types = useTypes(mapped, time, category);
  const categories = useMemo(
    () =>
      [
        ...new Set(
          data?.rows
            .filter((r) => r[0] === time && r[3] && r[3] !== "(Null)")
            .map((r) => r[3]),
        ),
      ].sort(),
    [data, time, category],
  );
  const points = useMemo(
    () => (mapped && enabled ? grid(mapped, time, category) : []),
    [mapped, time, category, enabled],
  );
  const result = useMemo(
    () =>
      mapped && points.length
        ? surface(points, mapped.dx, mapped.dy, 0, true)
        : null,
    [points, mapped],
  );
  const { place, areas } = useAreas(city, result?.peaks ?? []);
  const summary = useSummary(
    data ?? null,
    city,
    areas,
    time,
    enabled && !size ? category : "",
  );
  const [district, selectDistrict] = useState("");
  useEffect(() => {
    selectDistrict("");
  }, [category, time]);
  const focus = (p: Peak) => {
    pick(p);
    const m = map.current;
    if (m) framePeak(m, p, 13);
  };
  useEffect(() => {
    const m = map.current;
    if (!m || !result || !mapped) return;
    const layer = L.layerGroup().addTo(m);
    heatLayer(
      points,
      mapped.dx,
      mapped.dy,
      layer,
      cities[city].country === "India",
      result.widths,
      0.85,
    );
    return () => {
      layer.remove();
    };
  }, [result, mapped, city, dark, map, points]);
  useEffect(() => {
    const m = map.current;
    if (!m || !result) return;
    const layer = L.layerGroup().addTo(m);
    for (const p of result.peaks)
      hotspotPin(p, types(p), p === picked)
        .on("click", () => focus(p))
        .addTo(layer);
    return () => {
      layer.remove();
    };
  }, [map, result, types, picked, dark]);
  if (failed)
    return <div className="heatDock">Hotspot archive unavailable</div>;
  if (!data) return null;
  return (
    <>
      {summary.length > 0 && (
        <RankedLayer
          map={map}
          summary={summary}
          selected={district}
          choose={selectDistrict}
          category={category}
        />
      )}
      <div className="heatDock">
        <button
          aria-pressed={enabled}
          onClick={() => {
            toggle(!enabled);
            pick(undefined);
          }}
        >
          <Flame size={17} /> Heat
        </button>
        {enabled && (
          <>
            <select
              aria-label="Hotspot period"
              value={time}
              onChange={(e) => {
                change(e.target.value);
                filter("");
                pick(undefined);
              }}
            >
              {times.map((t) => (
                <option key={t} value={t}>
                  {period(t)}
                </option>
              ))}
            </select>
            <select
              aria-label="Hotspot crime type"
              value={category}
              onChange={(e) => {
                filter(e.target.value);
                pick(undefined);
              }}
            >
              <option value="">All types</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {size > 1 && <small>{size}× grid</small>}
            {result ? (
              <button
                className="topPeak"
                aria-label="Open highest hotspot"
                onClick={() => focus(result.peaks[0])}
              >
                #1
              </button>
            ) : (
              <small>{summary.length ? "Areas only" : "Limited data"}</small>
            )}
          </>
        )}
      </div>
      {picked && result && (
        <HotCard
          peak={picked}
          peaks={result.peaks}
          types={types(picked)}
          time={time}
          location={
            size > 1
              ? size + "× grid centre"
              : place(picked) || cities[city].name
          }
          select={focus}
          close={() => pick(undefined)}
        />
      )}
    </>
  );
}

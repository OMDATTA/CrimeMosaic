/// <reference types="vite/client" />
import { HotCard, hotspotPin, framePeak } from "./Hotspots";
import { packed } from "./packed";
import { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import { Cell, City, cities, fmt, save } from "./data";
import {
  Pair,
  Peak,
  coord,
  metres,
  radians,
  Route,
  parsePoint,
  routeFrom,
  coverage,
  surface,
} from "./spatial";
import { streetsAt } from "./streets";
import { heatLayer } from "./heat";
import "./signals.css";
type Context = {
  stops: [string, number, number][];
  parks: [string, number, number][];
  routes: Route[];
};
const distance = (v: number) =>
  v < 1000 ? Math.round(v) + " m" : (v / 1000).toFixed(2) + " km";
const percent = (v: number) => (100 * v).toFixed(1) + "%";
let nextRequest = 0;
function RoutePanel({
  m,
  cells,
  peaks,
  dx,
  dy,
  radius,
  example,
  period,
  category,
  city,
  gps,
}: {
  m: L.Map;
  cells: Cell[];
  peaks: Peak[];
  dx: number;
  dy: number;
  radius: number;
  example?: Route[];
  period: string;
  category: string;
  city: City | null;
  gps: boolean;
}) {
  const [from, start] = useState(""),
    [to, end] = useState(""),
    [routes, set] = useState<Route[]>([]),
    [selected, pick] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [source, label] = useState("");
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  function show(data: Route[], name: string) {
    if (!data.length) throw Error("No routes returned.");
    label(name);
    set(data);
    pick(0);
    fail("");
    const b = L.latLngBounds([]);
    data.forEach((r) => r.line.forEach(([x, y]) => b.extend([y, x])));
    m.fitBounds(b, { padding: [52, 60], maxZoom: 16, animate: false });
  }
  async function find() {
    try {
      const a = parsePoint(from),
        b = parsePoint(to);
      if (metres(a, b) > 100000 || metres(a, b) < 30)
        throw Error("Choose points between 30 m and 100 km apart.");
      if (Date.now() < nextRequest)
        throw Error("Wait a moment before retrying.");
      nextRequest = Date.now() + 2000;
      const c = (control.current = new AbortController());
      wait(true);
      fail("");
      const timer = setTimeout(() => c.abort(), 16000);
      try {
        const r = await fetch(
          (import.meta.env.VITE_ROUTER_URL ||
            "https://router.project-osrm.org") +
            "/route/v1/driving/" +
            a.join(",") +
            ";" +
            b.join(",") +
            "?alternatives=true&overview=full&geometries=geojson",
          { signal: c.signal },
        );
        if (!r.ok) throw Error();
        const data = await r.json();
        show(
          data.routes
            .slice(0, 3)
            .map((v: { geometry: { coordinates: Pair[] }; duration: number }) =>
              routeFrom(v.geometry.coordinates, v.duration),
            ),
          "OSRM · driving estimates",
        );
      } catch {
        fail(
          "No road route available. Check coordinates, retry or load GeoJSON.",
        );
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function load(file: File) {
    try {
      if (file.size > 3000000) throw Error();
      const json = JSON.parse(await file.text());
      const lines = json.type === "FeatureCollection" ? json.features : [json];
      if (lines.length > 4) throw Error();
      show(
        lines.map((f: any) => {
          const g = f.geometry || f;
          if (g.type !== "LineString") throw Error();
          return routeFrom(g.coordinates);
        }),
        "Local GeoJSON",
      );
    } catch {
      fail(
        "Use 1–4 GeoJSON LineStrings, up to 3 MB. Each route must be under 150 km.",
      );
    }
  }
  useEffect(() => {
    const layer = L.layerGroup().addTo(m);
    routes.forEach((r, i) => {
      const points = r.line.map(([x, y]): L.LatLngTuple => [y, x]);
      L.polyline(points, {
        weight: i === selected ? 8 : 5,
        color: "#fff",
        opacity: 0.85,
        interactive: false,
      }).addTo(layer);
      L.polyline(points, {
        weight: i === selected ? 5 : 3,
        color: i === selected ? "#2450d4" : "#8436a0",
        dashArray: i === selected ? undefined : "6 5",
      })
        .bindTooltip("Route " + (i + 1))
        .on("click", () => pick(i))
        .addTo(layer);
      if (i === selected)
        for (const j of [0, points.length - 1])
          L.circleMarker(points[j], {
            radius: 6,
            color: "#193689",
            fillColor: "white",
            fillOpacity: 1,
          })
            .bindTooltip(j ? "B" : "A", { permanent: true })
            .addTo(layer);
    });
    return () => {
      layer.remove();
    };
  }, [routes, selected, m]);
  const scores = useMemo(
    () => routes.map((r) => coverage(r, cells, peaks, dx, dy, radius)),
    [routes, cells, peaks, dx, dy, radius],
  );
  function position(fn: (s: string) => void) {
    const c = m.getCenter().wrap();
    fn(c.lat.toFixed(5) + ", " + c.lng.toFixed(5));
  }
  return (
    <details className="routeStudy">
      <summary>Compare travel routes</summary>
      <p>
        Enter latitude, longitude or pan to a point and use the centre. A route
        request shares both endpoints with{" "}
        {import.meta.env.VITE_ROUTER_URL || "the OSRM demo service"}. Driving
        times exclude live traffic.
      </p>
      {gps && (
        <p>Turn off GPS and choose endpoints manually before using routing.</p>
      )}
      <label>
        Origin
        <div className="line">
          <input
            aria-label="Origin coordinates"
            value={from}
            onChange={(e) => start(e.target.value)}
            placeholder="41.880, -87.634"
          />
          <button disabled={gps} onClick={() => position(start)}>
            Centre A
          </button>
        </div>
      </label>
      <label>
        Destination
        <div className="line">
          <input
            aria-label="Destination coordinates"
            value={to}
            onChange={(e) => end(e.target.value)}
            placeholder="41.897, -87.620"
          />
          <button disabled={gps} onClick={() => position(end)}>
            Centre B
          </button>
        </div>
      </label>
      <button
        className="primary full"
        disabled={busy || gps || !from || !to}
        onClick={find}
      >
        {busy ? "Finding routes…" : "Request driving routes"}
      </button>
      {example && (
        <button
          disabled={busy}
          onClick={() => show(example, "Chicago sample · OSRM")}
        >
          Compare two Chicago routes
        </button>
      )}
      <label>
        Or load local GeoJSON
        <input
          type="file"
          disabled={busy}
          accept=".geojson,.json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {!!routes.length && (
        <>
          <p>
            {source} · {period} · {category || "All categories"} · within{" "}
            {distance(radius)} of displayed peaks
          </p>
          {routes.map((r, i) => {
            const v = scores[i];
            return (
              <button
                key={i}
                className="routeScore"
                aria-pressed={i === selected}
                onClick={() => pick(i)}
              >
                <b>
                  Route {i + 1} · {distance(r.distance)}{" "}
                  {r.duration != null
                    ? " · " + Math.round(r.duration / 60) + " min"
                    : ""}
                </b>
                <span>
                  {v.hits.length} peaks nearby · {distance(v.close)} near peaks
                </span>
                <span>Visible cells cover {percent(v.coverage)} of route</span>
                <span>
                  {v.mean == null
                    ? "No observations"
                    : v.mean.toFixed(1) +
                      " reports per cell · distance weighted"}
                </span>
              </button>
            );
          })}
          <p>
            Missing cells are unknown. Compare similar coverage only. Counts
            describe historical reporting, not journey risk. Lines use{" "}
            <a href="https://project-osrm.org/">OSRM</a> /{" "}
            <a href="https://www.openstreetmap.org/copyright">
              © OpenStreetMap contributors
            </a>{" "}
            or your local file.
          </p>
          <button
            onClick={() =>
              save(
                "route-comparison.json",
                JSON.stringify({
                  city,
                  period,
                  category,
                  source,
                  radius,
                  dx,
                  dy,
                  results: scores.map((s, i) => ({
                    ...s,
                    distance: routes[i].distance,
                    duration: routes[i].duration,
                  })),
                }),
              )
            }
          >
            Export metrics ↓
          </button>
          <button
            onClick={() => {
              set([]);
              start("");
              end("");
              fail("");
            }}
          >
            Clear routes
          </button>
        </>
      )}
    </details>
  );
}
type Props = {
  coarse: boolean;
  typesFor: (p: Cell) => [string, number][];
  combined: boolean;
  selected: boolean;
  clearSelection: () => void;
  map: React.RefObject<L.Map | null>;
  points: Cell[];
  city: City | null;
  period: string;
  category: string;
  dx: number;
  dy: number;
  gps: Pair | null;
  accuracy: number;
  heat: boolean;
  activate: () => void;
  stop: () => void;
  place: (v: Cell) => string;
  tiles: boolean;
};
export default function Signals({
  coarse,
  typesFor,
  combined,
  selected,
  clearSelection,
  map,
  points,
  city,
  period,
  category,
  dx,
  dy,
  gps,
  accuracy,
  heat,
  activate,
  stop,
  place,
  tiles,
}: Props) {
  const [target, mount] = useState<HTMLElement | null>(null);
  const [radius, adjust] = useState(500),
    [opacity, fade] = useState(78),
    [adaptive, adapt] = useState(true),
    [width, tune] = useState(0),
    [only, significant] = useState(false),
    [notify, enable] = useState(false);
  const [peak, choose] = useState<Peak>(),
    [context, set] = useState<Context>(),
    [street, describe] = useState(""),
    [unavailable, warn] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    mount(document.getElementById("signals"));
  }, []);
  useEffect(() => {
    let live = true;
    set(undefined);
    if (city === "chi" && !coarse)
      packed<Context>("context-chi")
        .then((c) => {
          if (live) set(c);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [city, coarse]);
  const result = useMemo(
    () => surface(points, dx, dy, width, adaptive),
    [points, dx, dy, width, adaptive],
  );
  const peaks = useMemo(
    () => result.peaks.filter((p) => !only || p.q <= 0.05),
    [result, only],
  );
  useEffect(() => {
    choose(undefined);
    describe("");
  }, [peaks]);
  const nearest = useMemo(
    () =>
      gps
        ? peaks
            .map((p) => ({ p, d: metres(gps, coord(p)) }))
            .sort((a, b) => a.d - b.d)[0]
        : undefined,
    [gps, peaks],
  );
  const close = nearest && nearest.d + accuracy <= radius;
  const seen = useRef(false);
  useEffect(() => {
    if (!close || !notify || !heat) {
      seen.current = false;
      return;
    }
    if (
      !seen.current &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification("CrimeMosaic · historical peak nearby", {
          body: "Within your chosen centre radius. Check the mapped period and grid size.",
          tag: "cm-peak",
        });
      } catch {}
    }
    seen.current = true;
  }, [close, notify, heat]);
  useEffect(() => {
    if (selected || !heat) choose(undefined);
  }, [selected, heat]);
  function focus(p: Peak) {
    clearSelection();
    stop();
    activate();
    choose(p);
    if (panel.current) panel.current.open = true;
    if (map.current) framePeak(map.current, p, 14);
  }
  useEffect(() => {
    if (!heat || !map.current) return;
    const layer = L.layerGroup().addTo(map.current);
    warn(
      !heatLayer(
        points,
        dx,
        dy,
        layer,
        !!city && cities[city].country === "India",
        result.widths,
        opacity / 100,
      ),
    );
    return () => {
      layer.remove();
    };
  }, [heat, city, points, dx, dy, result, opacity]);
  useEffect(() => {
    const m = map.current;
    if (!heat || !m) return;
    const layer = L.layerGroup().addTo(m);
    const radiusRenderer = gps ? L.svg() : undefined;
    if (gps)
      L.circle([gps[1], gps[0]], {
        className: "privateLocation",
        renderer: radiusRenderer,
        radius,
        interactive: false,
        color: "#1958bb",
        dashArray: "3 6",
        fillOpacity: 0.04,
      }).addTo(layer);
    for (const p of peaks) {
      hotspotPin(p, typesFor(p), p === peak)
        .on("click", () => focus(p))
        .addTo(layer);
    }
    if (peak) {
      L.rectangle(
        [
          [peak.lat - dy / 2, peak.lng - dx / 2],
          [peak.lat + dy / 2, peak.lng + dx / 2],
        ],
        { color: "#e85921", weight: 3, fillOpacity: 0.08, interactive: false },
      ).addTo(layer);
    }
    return () => {
      layer.remove();
      radiusRenderer?.remove();
    };
  }, [peaks, peak, heat, gps, radius, dx, dy, typesFor]);
  useEffect(() => {
    describe("");
    if (!peak || !tiles || !heat) return;
    const c = new AbortController();
    streetsAt(peak.lat, peak.lng, c.signal)
      .then((rows) => {
        const best = rows
          .map((s) => {
            let d = Infinity;
            const lines =
              s.geometry?.type === "MultiLineString"
                ? s.geometry.coordinates
                : [];
            for (const line of lines)
              for (let i = 1; i < line.length; i++) {
                const a = line[i - 1],
                  b = line[i],
                  q = L.LineUtil.closestPointOnSegment(
                    L.CRS.EPSG3857.project(L.latLng(peak)),
                    L.CRS.EPSG3857.project(L.latLng(a[1], a[0])),
                    L.CRS.EPSG3857.project(L.latLng(b[1], b[0])),
                  );
                const v = L.CRS.EPSG3857.unproject(q);
                d = Math.min(d, metres(coord(peak), [v.lng, v.lat]));
              }
            return { name: s.name, d };
          })
          .sort((a, b) => a.d - b.d)[0];
        if (!c.signal.aborted)
          describe(
            best
              ? "Nearest loaded road · " + best.name + " · " + distance(best.d)
              : "No labelled street in this tile.",
          );
      })
      .catch(() => {
        if (!c.signal.aborted) describe("Street lookup unavailable.");
      });
    return () => c.abort();
  }, [peak, tiles, heat]);
  const nearestLabel = (list: Context["stops"]) => {
    if (!peak) return "";
    const s = list
      .map(([name, y, x]) => ({ name, d: metres([x, y], coord(peak)) }))
      .sort((a, b) => a.d - b.d)[0];
    return s.name + " · " + distance(s.d);
  };
  const m = map.current;
  if (!target || !m) return null;
  const span =
    distance(dy * 111195) +
    " × " +
    distance(dx * 111195 * Math.cos(points[0].lat * radians));
  const text = nearest
    ? "Peak " +
      nearest.p.rank +
      " · " +
      distance(nearest.d) +
      " from centre · device accuracy ±" +
      accuracy +
      " m"
    : "No matching peaks";
  return (
    <>
      {heat && peak && !selected && (
        <HotCard
          peak={peak}
          peaks={peaks}
          time={period}
          location={place(peak) || (city ? cities[city].name : "Grid centre")}
          combined={combined}
          types={typesFor(peak)}
          select={focus}
          close={() => choose(undefined)}
        />
      )}
      {heat && gps && (
        <div className={"nearAlert" + (close ? " inside" : "")} role="status">
          {text}
          {close
            ? " · inside radius"
            : nearest && nearest.d <= radius + accuracy
              ? " · uncertain near radius boundary"
              : ""}
        </div>
      )}
      {createPortal(
        <details className="signals" ref={panel}>
          <summary>Hotspots &amp; routes · {peaks.length} peaks</summary>
          {!heat && (
            <button className="primary full" onClick={activate}>
              Show heat and pins
            </button>
          )}
          <p>
            {period} · {category || "All categories"} · {span} cells. Peaks mark
            local density maxima at cell centres. Positions are approximate.
          </p>
          <label>
            Heat opacity · {opacity}%
            <input
              type="range"
              min="15"
              max="100"
              value={opacity}
              onChange={(e) => fade(+e.target.value)}
            />
          </label>
          <label>
            Bandwidth · {width || "Auto (" + result.h + ")"} cells
            <input
              type="range"
              min="0"
              max="2"
              step=".1"
              value={width}
              onChange={(e) => tune(+e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={adaptive}
              onChange={(e) => adapt(e.target.checked)}
            />{" "}
            Adaptive smoothing
          </label>
          <label>
            <input
              type="checkbox"
              checked={only}
              onChange={(e) => significant(e.target.checked)}
            />{" "}
            Only Gi* peaks with q ≤ 0.05
          </label>
          {unavailable && heat && (
            <p>Raster too large. Narrow the geographic extent.</p>
          )}
          <div className="peakList">
            {peaks.map((p) => (
              <button
                key={p.rank}
                aria-pressed={peak === p}
                onClick={() => focus(p)}
              >
                #{p.rank} · {fmt(p.count)}
              </button>
            ))}
          </div>
          {!peaks.length && <p>No peaks match these filters.</p>}
          {peak && (
            <div className="peakCard">
              <b>
                #{peak.rank} · {place(peak) || "Grid centre"} ·{" "}
                {fmt(peak.count)} reports
              </b>
              <p>
                {peak.lat.toFixed(5)}, {peak.lng.toFixed(5)} ·{" "}
                {peak.q <= 0.05
                  ? "Elevated Gi* (adjusted q ≤ 0.05)"
                  : "Descriptive peak only"}
              </p>
              {street && <p>{street} · © OpenStreetMap / OpenFreeMap</p>}
              {context && (
                <>
                  <p>CTA rail · {nearestLabel(context.stops)}</p>
                  <p>Park reference point · {nearestLabel(context.parks)}</p>
                </>
              )}
            </div>
          )}
          <label>
            Proximity radius · {radius} m
            <input
              type="range"
              min={100}
              max={3000}
              step={100}
              value={radius}
              onChange={(e) => adjust(+e.target.value)}
            />
          </label>
          {gps ? (
            <p className="privateLocation">
              {text}. Distance is to the cell centre, not an incident.
            </p>
          ) : (
            <p>
              Choose Locate me to follow your position. Distances use the
              displayed peaks. A missing peak does not indicate safety.
            </p>
          )}
          <label>
            <input
              type="checkbox"
              checked={notify}
              onChange={async (e) => {
                const on = e.target.checked;
                enable(on);
                if (
                  on &&
                  typeof Notification !== "undefined" &&
                  Notification.permission === "default"
                )
                  await Notification.requestPermission().catch(() => {});
              }}
            />{" "}
            Notify on entering radius in Heat view
          </label>
          {notify && (
            <small>
              While this page is open. System alerts require browser permission
              and support. In-page distances remain available.
            </small>
          )}
          <RoutePanel
            m={m}
            cells={points}
            peaks={peaks}
            dx={dx}
            dy={dy}
            radius={radius}
            example={context?.routes}
            period={period}
            category={category}
            city={city}
            gps={!!gps}
          />
        </details>,
        target,
      )}
    </>
  );
}

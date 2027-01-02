import { clusters } from "./localModels";
import { useState, useRef, useMemo, useEffect } from "react";
import L from "leaflet";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import {
  archive,
  cities,
  City,
  Data,
  Cell,
  grid,
  period,
  fmt,
  offset,
  key,
} from "./data";
import { inside } from "./resolution.mjs";
import { Area, contains } from "./places";
import { heatLayer } from "./heat";
import { surface } from "./spatial";

type Fix = { lat: number; lng: number; accuracy: number };
type Recent = Data & { checked: string; through: string; total: number };
import { LocalReports, Tokyo, tokyo } from "./LocalReports";
import { Proximity, Validation } from "./Proximity";
type Place = City | "tokyo";
const locations = { ...cities, tokyo };
type Entry = { id: Place; areas: Area[]; data: Data; recent?: Recent };
type Geo = GeometryCollection<{ st_nm: string; district: string }>;
const ids = Object.keys(cities) as City[];
async function load() {
  // Always request the same files before GPS starts. Never fetch based on a fix.
  const recent = fetch("/recent.json")
    .then((r) => r.json() as Promise<Partial<Record<City, Recent>>>)
    .catch(() => undefined);
  const regions = archive<Topology<{ districts: Geo }>>("regions")
    .then((d) =>
      feature(d, d.objects.districts).features.map((f) => {
        const g = f.geometry;
        const polys =
          g.type === "Polygon"
            ? [g.coordinates]
            : g.type === "MultiPolygon"
              ? g.coordinates
              : [];
        return {
          name: [f.properties.district, f.properties.st_nm]
            .filter(Boolean)
            .join(", "),
          shapes: polys.map((poly) =>
            poly.map((r) => r.map(([x, y]) => [y, x])),
          ),
        };
      }),
    )
    .catch(() => []);
  const entries = await Promise.allSettled(
    ids.map(async (id) => {
      const [data, areas] = await Promise.all([
        archive(id),
        fetch("/data/" + (id === "chi" ? "" : id + "-") + "areas.json").then(
          (r) => r.json() as Promise<Area[]>,
        ),
      ]);
      return { id, data, areas, recent: (await recent)?.[id] };
    }),
  );
  return {
    entries: entries.flatMap((v) =>
      v.status === "fulfilled" ? [v.value] : [],
    ),
    regions: await regions,
    latest: !!(await recent),
  };
}

export default function Nearby({ india }: { india: () => void }) {
  const [local, importData] = useState<Tokyo>();
  const extra = useMemo<Entry | undefined>(
    () => (local ? { id: "tokyo", areas: [], data: local } : undefined),
    [local],
  );
  const [saved, save] = useState<City[]>(() => {
    try {
      return ids.filter(
        (id) => localStorage.getItem("cm-city-" + id) === "yes",
      );
    } catch {
      return [];
    }
  });
  function bookmark(id: City) {
    try {
      const pinned = saved.includes(id);
      if (pinned) localStorage.removeItem("cm-city-" + id);
      else localStorage.setItem("cm-city-" + id, "yes");
      save(pinned ? saved.filter((s) => s !== id) : [...saved, id]);
    } catch {
      tell("Browser storage unavailable");
    }
  }
  useEffect(() => {
    const pause = () => {
      if (document.hidden) {
        track(false);
        locate(undefined);
        tell("Location stopped while this tab was hidden.");
      }
    };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  const [bundle, set] = useState<Awaited<ReturnType<typeof load>>>();
  const [fix, locate] = useState<Fix>(),
    [manual, pick] = useState<Place | "">(""),
    [watch, track] = useState(false),
    [message, tell] = useState("");
  useEffect(() => {
    let live = true;
    load().then((v) => {
      if (live) set(v);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!watch) return;
    let previous: Fix | undefined;
    let live = true;
    function fail() {
      if (live) {
        track(false);
        locate(undefined);
        tell("Location unavailable. Check permission or preview a city below.");
      }
    }
    if (!navigator.geolocation) {
      fail();
      return;
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        if (!live) return;
        if (
          previous &&
          previous.accuracy === Math.ceil(c.accuracy) &&
          L.latLng(previous).distanceTo([c.latitude, c.longitude]) < 2
        )
          return;
        previous = {
          lat: c.latitude,
          lng: c.longitude,
          accuracy: Math.ceil(c.accuracy),
        };
        locate(previous);
      },
      fail,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => {
      live = false;
      navigator.geolocation.clearWatch(id);
    };
  }, [watch]);
  const here = useMemo(() => {
    if (!fix || !bundle) return;
    const cell = { ...fix, count: 0 };
    for (const e of bundle.entries) {
      const area = e.areas.find((a) => contains(a, cell));
      if (area) return { entry: e, name: area[0] };
    }
    if (
      local &&
      extra &&
      fix.lat > 35.4 &&
      fix.lat < 35.95 &&
      fix.lng > 139.1 &&
      fix.lng < 140 &&
      local.rows.some(
        ([, i, j]) =>
          Math.abs(i * local.dy - fix.lat) < 0.02 &&
          Math.abs(j * local.dx - fix.lng) < 0.025,
      )
    )
      return { entry: extra, name: "Near Tokyo sample centres" };
    const region = bundle.regions.find((a) =>
      a.shapes.some((r) => inside(r, fix.lat, fix.lng)),
    );
    return { name: region?.name };
  }, [fix, bundle, extra, local]);
  const entry =
    manual === "tokyo"
      ? extra
      : manual
        ? bundle?.entries.find((e) => e.id === manual)
        : here?.entry;
  const center = useMemo(
    () => (manual ? { ...locations[manual], accuracy: 0 } : fix),
    [manual, fix],
  );
  return (
    <div className="nearPage">
      <div className="nearTop">
        <div>
          <h1>Reports near me</h1>
          <span>
            Foreground GPS stays on this device. No external map tiles.
          </span>
        </div>
        <button
          className="primary"
          disabled={!bundle}
          onClick={() => {
            tell("");
            pick("");
            locate(undefined);
            track(!watch);
          }}
        >
          {watch
            ? "Stop locating"
            : bundle
              ? "Use my location"
              : "Loading local maps…"}
        </button>
        <select
          aria-label="Preview city"
          value={manual}
          disabled={!bundle}
          onChange={(e) => {
            track(false);
            locate(undefined);
            tell("");
            pick(e.target.value as Place | "");
          }}
        >
          <option value="">Preview a city</option>
          {local && <option value="tokyo">Tokyo · local</option>}
          {bundle?.entries.map((e) => (
            <option key={e.id} value={e.id}>
              {cities[e.id].name}
            </option>
          ))}
        </select>
      </div>
      {(saved.length > 0 || (manual && manual !== "tokyo")) && (
        <div className="savedCities">
          {manual && manual !== "tokyo" && (
            <button onClick={() => bookmark(manual)}>
              {saved.includes(manual)
                ? "Remove city"
                : "Save city on this device"}
            </button>
          )}
          {saved.map((id) => (
            <button
              key={id}
              onClick={() => {
                track(false);
                locate(undefined);
                pick(id);
              }}
            >
              ★ {cities[id].name}
            </button>
          ))}
        </div>
      )}
      <LocalReports
        apply={(v) => {
          importData(v);
          if (v && !watch) pick("tokyo");
          else if (!v && manual === "tokyo") pick("");
        }}
      />
      {bundle &&
        (!bundle.latest ||
          bundle.entries.length !== ids.length ||
          !bundle.regions.length) && (
          <p role="alert">
            Some archives could not load. Coverage or dates may be limited.
          </p>
        )}
      {entry && center ? (
        <Dashboard
          key={entry.id + manual}
          entry={entry}
          fix={center}
          label={manual ? "City centre preview" : here?.name || "GPS"}
        />
      ) : (
        <div className="nearIntro" role="status">
          {message ||
            (fix ? (
              <>
                <h2>{here?.name || "Outside available grids"}</h2>No local
                report grid covers this position. Missing data cannot indicate
                safety.{" "}
                {here?.name && (
                  <button onClick={india}>Browse India district totals</button>
                )}
              </>
            ) : watch ? (
              "Waiting for GPS…"
            ) : (
              <>
                <h2>Which reports are nearby?</h2>
                <p>
                  Choose a location to see the heatmap, filter by offence and
                  compare reporting periods. The map uses historical records. It
                  cannot detect an incident in progress.
                </p>
                <p>Stopping GPS or leaving this view clears your position.</p>
              </>
            ))}
        </div>
      )}
    </div>
  );
}

function classify(p: Cell, fix: Fix, d: Data, r: number) {
  const dist = (lat: number, lng: number) =>
    L.latLng(fix).distanceTo([lat, lng]);
  const y = d.dy / 2,
    x = d.dx / 2;
  const clamp = (a: number, b: number, h: number) =>
    Math.max(b - h, Math.min(a, b + h));
  if (
    dist(clamp(fix.lat, p.lat, y), clamp(fix.lng, p.lng, x)) >
    r + fix.accuracy
  )
    return "out";
  const far = Math.max(
    ...[-y, y].flatMap((i) => [-x, x].map((j) => dist(p.lat + i, p.lng + j))),
  );
  return far + fix.accuracy <= r ? "full" : "edge";
}

function Dashboard({
  entry,
  fix,
  label,
}: {
  entry: Entry;
  fix: Fix;
  label: string;
}) {
  const { id, areas, recent, data } = entry;
  const city = locations[id];
  const [radius, resize] = useState(2000),
    [follow, lock] = useState(true);
  const dates = useMemo(
    () =>
      Array.from(
        new Set([...data.rows, ...(recent?.rows || [])].map((r) => r[0])),
      )
        .sort()
        .reverse(),
    [entry],
  );
  const [date, change] = useState(dates[0]),
    [cat, filter] = useState("");
  const latest = recent?.rows.some((r) => r[0] === date) ? recent : undefined;
  const d = latest || data;
  const types = useMemo(
    () =>
      Array.from(
        new Set(d.rows.filter((r) => r[0] === date).map((r) => r[3])),
      ).sort(),
    [d, date],
  );
  const cells = useMemo(() => grid(d, date, cat), [d, date, cat]);
  const { peaks, widths } = useMemo(
    () => surface(cells, d.dx, d.dy, 0, true),
    [cells, d],
  );
  const trends = useMemo(() => {
    const previous = [1, 2].map(
      (i) =>
        new Map(grid(d, offset(date, -i), cat).map((p) => [key(p), p.count])),
    );
    return new Map(
      cells.map((p) => {
        const [a, b] = previous.map((m) => m.get(key(p)));
        return [
          key(p),
          !a || !b
            ? "Insufficient history"
            : p.count >= Math.max(a, b) * 1.25
              ? "Rising"
              : "Present for 3 periods",
        ];
      }),
    );
  }, [cells, d, date, cat]);
  const nearby = useMemo(
    () =>
      cells
        .map((p) => ({
          p,
          state: classify(p, fix, d, radius),
          dist: L.latLng(fix).distanceTo(p),
        }))
        .filter((v) => v.state !== "out")
        .sort((a, b) => a.dist - b.dist),
    [cells, fix, radius, d],
  );
  const [method, model] = useState(""),
    [epsilon, setEpsilon] = useState(900),
    [k, setK] = useState(4);
  const groups = useMemo(
    () =>
      clusters(
        nearby.map((v) => v.p),
        method,
        method === "DBSCAN" ? epsilon : k,
      ),
    [nearby, method, epsilon, k],
  );
  const breakdown = useMemo(() => {
    const selected = new Map(
      nearby.map((v) => [
        Math.floor(v.p.lat / d.dy) + ":" + Math.floor(v.p.lng / d.dx),
        v.state,
      ]),
    );
    const totals = new Map<string, { full: number; edge: number }>();
    for (const [m, i, j, type, count] of d.rows) {
      if (m !== date || count < 5 || (cat && cat !== type)) continue;
      const part = selected.get(i + ":" + j);
      if (part !== "full" && part !== "edge") continue;
      const t = totals.get(type) || { full: 0, edge: 0 };
      t[part] += count;
      totals.set(type, t);
    }
    return Array.from(totals).sort(
      (a, b) => b[1].full - a[1].full || b[1].edge - a[1].edge,
    );
  }, [nearby, d, date, cat]);
  const sum = (state: string) =>
    nearby.reduce((s, v) => s + (v.state === state ? v.p.count : 0), 0);
  const nearest = peaks
    .map((p) => L.latLng(fix).distanceTo(p))
    .sort((a, b) => a - b)[0];
  function place(p: Cell) {
    return id === "tokyo"
      ? (data as Tokyo).names.get(
          date +
            ":" +
            Math.floor(p.lat / d.dy) +
            ":" +
            Math.floor(p.lng / d.dx),
        ) + " · "
      : "";
  }
  const node = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  useEffect(() => {
    const m = (map.current = L.map(node.current!, {
      preferCanvas: true,
      attributionControl: false,
    }).setView(fix, 13));
    m.on("dragstart", () => lock(false));
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(node.current!);
    for (const [name, , rings] of areas)
      L.polygon(rings, { color: "#7896a6", weight: 1, fillOpacity: 0.04 })
        .bindTooltip(tooltip(name))
        .addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    return () => {
      obs.disconnect();
      m.remove();
    };
  }, [areas]);
  useEffect(() => {
    const layer = L.layerGroup().addTo(map.current!);
    heatLayer(cells, d.dx, d.dy, layer, false, widths);
    for (const p of cells) {
      const y = d.dy / 2,
        x = d.dx / 2;
      L.rectangle(
        [
          [p.lat - y, p.lng - x],
          [p.lat + y, p.lng + x],
        ],
        { color: "#c46021", weight: 0.7, fillOpacity: 0.06 },
      )
        .bindTooltip(
          tooltip(place(p) + fmt(p.count) + " reports · " + trends.get(key(p))),
        )
        .addTo(layer);
    }
    return () => {
      layer.remove();
    };
  }, [cells, d, trends, widths]);
  useEffect(() => {
    const overlay = L.layerGroup().addTo(map.current!);
    for (const [p, id] of groups) {
      L.circleMarker(p, {
        radius: 5,
        color: "#fff",
        weight: 1,
        fillOpacity: 1,
        fillColor:
          id < 0 ? "#728191" : "hsl(" + ((id * 137 + 200) % 360) + ",85%,37%)",
      })
        .bindTooltip(
          tooltip(
            (id < 0 ? "Noise" : "Group " + (id + 1)) +
              " · " +
              p.count +
              " reports",
          ),
        )
        .addTo(overlay);
    }
    return () => {
      overlay.remove();
    };
  }, [groups]);
  useEffect(() => {
    const m = map.current!,
      layer = L.layerGroup().addTo(m);
    const ring = L.circle(fix, {
      radius,
      color: "#2287df",
      weight: 2,
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(layer);
    if (fix.accuracy)
      L.circle(fix, {
        radius: fix.accuracy,
        color: "#3182f6",
        weight: 1,
        interactive: false,
      }).addTo(layer);
    L.circleMarker(fix, {
      radius: 7,
      color: "white",
      fillColor: "#005edf",
      fillOpacity: 1,
      interactive: false,
    }).addTo(layer);
    if (follow)
      m.fitBounds(ring.getBounds(), { animate: false, padding: [12, 12] });
    return () => {
      layer.remove();
    };
  }, [fix, radius, follow]);
  return (
    <div className="nearGrid">
      <div className="nearPanel">
        <h2>{city.name}</h2>
        {label} {fix.accuracy > 0 && " · ±" + fix.accuracy + " m"}
        <div className="nearFilters">
          <select
            aria-label="Reporting period"
            value={date}
            onChange={(e) => {
              change(e.target.value);
              filter("");
            }}
          >
            {dates.map((v) => (
              <option key={v} value={v}>
                {period(v)}
              </option>
            ))}
          </select>
          <select
            aria-label="Nearby radius"
            value={radius}
            onChange={(e) => resize(+e.target.value)}
          >
            {[250, 500, 1000, 2000, 5000].map((r) => (
              <option value={r} key={r}>
                {fmt(r)} m
              </option>
            ))}
          </select>
        </div>
        <select
          aria-label="Nearby category"
          value={cat}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All visible categories</option>
          {types.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        {id === "tokyo" && <p>{tokyo.scope}</p>}
        <Proximity
          key={date}
          active={label !== "City centre preview" && id !== "tokyo"}
          data={d}
          date={date}
          fix={fix}
          category={cat}
          radius={radius}
        />
        <details>
          <summary>Cluster nearby cells</summary>
          <select
            aria-label="Nearby model"
            value={method}
            onChange={(e) => model(e.target.value)}
          >
            <option value="">Heat only</option>
            <option>DBSCAN</option>
            <option>K-Means</option>
          </select>
          {method === "DBSCAN" && (
            <label>
              Radius in metres · minimum 4 cells
              <select
                value={epsilon}
                onChange={(e) => setEpsilon(+e.target.value)}
              >
                {[300, 600, 900, 1200, 1600].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          {method === "K-Means" && (
            <label>
              Weighted centres
              <select value={k} onChange={(e) => setK(+e.target.value)}>
                {[2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
          {method && (
            <p>
              {nearby.length > 500
                ? "Reduce radius to at most 500 cells."
                : new Set([...groups.values()].filter((n) => n >= 0)).size +
                  " groups · " +
                  [...groups.values()].filter((n) => n < 0).length +
                  " noise cells. Includes boundary cells. Colours identify groups only."}
            </p>
          )}
        </details>
        <Validation data={d} date={date} category={cat} />
        <h3>
          {fmt(sum("full"))}{" "}
          {id === "tokyo"
            ? "reports assigned to enclosed centre cells"
            : "reports in fully enclosed cells"}
        </h3>
        <p>
          {fmt(sum("edge"))} reports in cells touching the boundary. Their exact
          distance is unknown. Both groups account for location accuracy.
        </p>
        {!nearby.length && (
          <p role="status">
            No visible cells here for these filters. This does not establish
            safety.
          </p>
        )}
        {!!breakdown.length && (
          <details open>
            <summary>Categories near this point</summary>
            {breakdown.map(([type, t]) => (
              <button key={type} onClick={() => filter(cat ? "" : type)}>
                {type} · {fmt(t.full)} enclosed · {fmt(t.edge)} edge
              </button>
            ))}
            <small>
              Only category counts of five or more per cell are shown. Smaller
              groups can contribute to historical totals.
            </small>
          </details>
        )}
        {nearest !== undefined && (
          <p>
            Nearest heat peak centre · {fmt(Math.round(nearest))} m{" "}
            {nearest + fix.accuracy <= radius
              ? "inside radius"
              : nearest <= radius + fix.accuracy
                ? "near uncertain boundary"
                : "outside radius"}
          </p>
        )}
        <div className="nearScale" />
        Low density → high within this selection
        <details>
          <summary>Inspect {nearby.length} nearby cells</summary>
          {nearby.map(({ p, state, dist }) => (
            <button
              key={key(p)}
              onClick={() => {
                lock(false);
                map.current?.setView(p, 15);
              }}
            >
              {place(p)}
              {Math.round(dist)} m · {state} · {p.count} reports ·{" "}
              {trends.get(key(p))}
            </button>
          ))}
        </details>
        <p>
          <a href={city.link} target="_blank" rel="noreferrer">
            {city.source}
          </a>{" "}
          · {period(date)}
        </p>
        <p>{city.scope}</p>
        {latest && (
          <p>
            Checked {latest.checked} · latest record {latest.through} ·{" "}
            {fmt(latest.excluded)} of {fmt(latest.total)} rows excluded across
            the refresh. Recent months may be incomplete.
          </p>
        )}
        <small>
          Cells ≈ {Math.round(d.dy * 111195)} ×{" "}
          {Math.round(d.dx * 111195 * Math.cos((city.lat * Math.PI) / 180))} m.{" "}
          {latest
            ? "Counts below five per cell, month and category are omitted."
            : "Cells below five after filtering are omitted."}{" "}
          Rising means at least 25% above both previous visible consecutive
          periods. Counts measure reports, not personal risk.
        </small>
      </div>
      <div className="nearFrame">
        <div className="nearMap" ref={node} aria-label="Local report density" />
        <button onClick={() => lock(!follow)}>
          {follow ? "Pause following" : "Recenter and follow"}
        </button>
      </div>
    </div>
  );
}
function tooltip(text: string) {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

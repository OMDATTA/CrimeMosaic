import { Jeonbuk } from "./Jeonbuk";
import { DistrictHeat } from "./AreaHeat";
import { indiaState, CrimeFinder, type SearchState } from "./CrimeFinder";
import { CityHeat } from "./Hotspots";
import { overlayRenderer, openMap } from "./basemap";
import { cityReports } from "./cityReports";
import L from "leaflet";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronRight, ArrowLeft, Search, MapPin } from "lucide-react";
import type { Geometry } from "geojson";
import { cities, City, hasOutlines, save } from "./data";
import { districtCities, DistrictCity } from "./Districts";
import { Context, countriesInfo } from "./Context";
import { streetsAt, footprints } from "./streets";
import "./navigator.css";
export type Row = {
  name: string;
  lat: number;
  lng: number;
  id?: string;
  kind: string;
  geometry?: Geometry;
};
export type Country = { name: string; code: string; center: [number, number] };
export type Journey = {
  country: Country;
  region?: Row;
  city?: Row;
  area?: Row;
};
type Entry = [string, number, number, string];
type Index = Record<string, Record<string, Entry[]>>;
const cache = new Map<string, Promise<any>>();
function read<T>(name: string): Promise<T> {
  if (!cache.has(name))
    cache.set(
      name,
      fetch("/" + name + ".txt")
        .then(async (r) => {
          if (!r.ok) throw Error();
          const bytes = Uint8Array.from(atob(await r.text()), (c) =>
            c.charCodeAt(0),
          );
          return new Response(
            new Blob([bytes])
              .stream()
              .pipeThrough(new DecompressionStream("gzip")),
          ).json();
        })
        .catch((e) => {
          cache.delete(name);
          throw e;
        }),
    );
  return cache.get(name)!;
}
import { fold } from "./fold";
const cityRow = ([name, lat, lng, id]: Entry): Row => ({
  name,
  lat,
  lng,
  id,
  kind: "City",
});
const regionRow = (
  name: string,
  entries: Entry[],
  geometry?: Geometry,
): Row => {
  const [, lat, lng] = entries[0];
  return { name, lat, lng, geometry, kind: "Region" };
};
const names: Record<string, string> = {
  "840": "States & federal district",
  "392": "Prefectures",
  "124": "Provinces & territories",
  "356": "States & union territories",
  "724": "Autonomous communities & cities",
  "276": "States",
  "826": "Constituent countries",
  "032": "Provinces & capital",
};
type Layer = { parts: [string, Geometry, [number, number]][] };
type Outline = [string, [number, number], [number, number][][]];
async function children(j: Journey, signal: AbortSignal) {
  const { country, region, city } = j;
  if (!city) {
    const groups = (await read<Index>("cities"))[country.code] || {};
    if (region || groups[""])
      return (groups[region?.name || ""] || []).map(cityRow);
    if (country.code === "356") {
      const file =
        await read<Topology<{ states: GeometryCollection<{ st_nm: string }> }>>(
          "data/regions",
        );
      const states = feature(file, file.objects.states).features;
      return Object.entries(groups)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, entries]) =>
          regionRow(
            name,
            entries,
            states.find(
              (f) =>
                f.properties.st_nm.replace("Nicobar Islands", "Nicobar") ===
                name,
            )?.geometry,
          ),
        );
    }
    const geo =
      (
        await read<Record<string, Record<string, Geometry>>>("outlines").catch(
          () => ({}) as Record<string, Record<string, Geometry>>,
        )
      )[country.code] || {};
    return Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, items]) => regionRow(name, items, geo[name]));
  }
  const id = city.id || "";
  const rows: Row[] = [];
  if (Object.hasOwn(districtCities, id)) {
    const layer = await read<Layer>("districts/" + id);
    for (const [name, geometry, [lat, lng]] of layer.parts)
      rows.push({ name, lat, lng, kind: "District", geometry });
  } else if (hasOutlines(id as City)) {
    const r = await fetch(
      "/data/" + (id === "chi" ? "" : id + "-") + "areas.json",
    );
    if (r.ok)
      for (const [name, [lat, lng], rings] of (await r.json()) as Outline[]) {
        const geometry: Geometry = {
          type: "Polygon",
          coordinates: rings.map((r) => r.map(([a, b]) => [b, a])),
        };
        rows.push({ name, lat, lng, kind: "Area", geometry });
      }
  }
  const seen = new Set(rows.map((r) => fold(r.name)));
  const entries = (await read<Record<string, Entry[]>>("cityareas"))[id] || [];
  if (!id) {
    const additional = await streetsAt(city.lat, city.lng, signal, true).catch(
      () => empty,
    );
    for (const p of additional) {
      if (fold(p.name) !== fold(city.name)) rows.push(p);
      seen.add(fold(p.name));
    }
    const points =
      (await read<Record<string, Entry[]>>("localities"))[country.code] || [];
    for (const [name, lat, lng] of points)
      if (
        !seen.has(fold(name)) &&
        name !== city.name &&
        Math.hypot(
          lat - city.lat,
          (lng - city.lng) * Math.cos((city.lat * Math.PI) / 180),
        ) < 0.14
      )
        rows.push({ name, lat, lng, kind: "Locality" });
  }
  for (const [name, lat, lng] of entries)
    if (!seen.has(fold(name))) rows.push({ name, lat, lng, kind: "Locality" });
  return rows;
}
async function centreRoads(id: string): Promise<Row[]> {
  const data = await read<{
    out: Record<string, [string, [number, number][]][]>;
  }>("roads");
  return (data.out[id] || []).map(([name, coordinates]) => ({
    name,
    kind: "Street",
    geometry: { type: "LineString", coordinates },
    lat: coordinates[0][1],
    lng: coordinates[0][0],
  }));
}
const pin = (selected = false) =>
  L.divIcon({
    className: "orangeSpot" + (selected ? " chosen" : ""),
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
const empty: Row[] = [];
export function Navigator({
  crimeQuery,
  searchCrime,
  route,
  change,
  exit,
  openArchive,
  openStats,
  india,
  dark,
  busy,
  error,
}: {
  crimeQuery: SearchState;
  searchCrime: (v: SearchState) => void;
  route: Journey;
  change: (v: Journey) => void;
  exit: () => void;
  openArchive: (id: City, category?: string, time?: string) => void;
  openStats: (id: DistrictCity, measure?: string, name?: string) => void;
  india: (field?: number) => void;
  dark: boolean;
  busy: string;
  error: string;
}) {
  const { country, region, city, area } = route;
  const [rows, setRows] = useState<Row[]>(),
    [query, search] = useState(""),
    [failed, fail] = useState(false),
    [retry, again] = useState(0),
    [selected, pick] = useState<Row>(),
    [tileError, warn] = useState(false);
  const [buildings, outline] = useState(false);
  const [nearby, describe] = useState("");
  const [address, lookup] = useState("");
  const [liveTiles, switchTiles] = useState(false);
  const [at, center] = useState<[number, number]>([
    area?.lat ?? city?.lat ?? country.center[1],
    area?.lng ?? city?.lng ?? country.center[0],
  ]);
  const map = useRef<L.Map | null>(null),
    box = useRef<HTMLDivElement>(null);
  const current = area || city || region;
  const id = city?.id || "";
  const [preview, setPreview] = useState({ label: "", time: "" });
  const [mapOnly, expandMap] = useState(false);
  const [matched, match] = useState(false);
  useEffect(() => {
    let active = true;
    if (city && region && !area && country.code === "356")
      read<{ rows: string[][] }>("data/india")
        .then((d) => {
          if (active)
            match(
              d.rows.some(
                (r) =>
                  r[0] === "2022" &&
                  r[1] === indiaState(region.name) &&
                  r[2] === city.name,
              ),
            );
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [city, region, country, area]);
  const report = cityReports[id];
  const parent = area
    ? { country, region, city }
    : city
      ? { country, region }
      : region
        ? { country }
        : null;
  const heading = area
    ? "Roads & lanes"
    : city
      ? "Districts & localities"
      : region || rows?.[0]?.kind === "City"
        ? "Cities & towns"
        : names[country.code] || "Regions";
  const filtered = useMemo(
    () =>
      query
        ? (rows || empty).filter((p) => fold(p.name).includes(fold(query)))
        : rows || empty,
    [rows, query],
  );
  useEffect(() => {
    let live = true;
    const ctrl = new AbortController();
    setRows(undefined);
    fail(false);
    const timeout = setTimeout(() => ctrl.abort(), 14000);
    const request = area
      ? area.id === "central" && !liveTiles
        ? centreRoads(id)
        : streetsAt(...at, ctrl.signal)
      : children(route, ctrl.signal);
    request
      .then((d) => {
        if (live) setRows(d);
      })
      .catch(() => {
        if (live) fail(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      live = false;
      clearTimeout(timeout);
      ctrl.abort();
    };
  }, [at, retry]);
  function locate() {
    const m = map.current;
    if (!m || !rows?.length) return;
    const c = m.getCenter();
    let nearest: Row | undefined,
      best = Infinity;
    for (const row of rows) {
      let distance = m.distance(c, row);
      if (
        row.geometry?.type === "LineString" ||
        row.geometry?.type === "MultiLineString"
      ) {
        const lines =
          row.geometry.type === "LineString"
            ? [row.geometry.coordinates]
            : row.geometry.coordinates;
        for (const line of lines)
          for (let i = 1; i < line.length; i++) {
            const a = line[i - 1],
              b = line[i];
            const pt = L.LineUtil.closestPointOnSegment(
              m.latLngToLayerPoint(c),
              m.latLngToLayerPoint([a[1], a[0]]),
              m.latLngToLayerPoint([b[1], b[0]]),
            );
            distance = Math.min(
              distance,
              m.distance(c, m.layerPointToLatLng(pt)),
            );
          }
      }
      if (distance < best) {
        nearest = row;
        best = distance;
      }
    }
    if (nearest) {
      describe(
        nearest.name +
          " · approximately " +
          Math.round(best).toLocaleString() +
          " m from map centre",
      );
      if (area) {
        search("");
        pick(nearest);
      }
    }
  }
  useEffect(() => {
    describe("");
    outline(false);
  }, [rows]);
  useEffect(() => {
    const m = map.current;
    if (!m || !rows || !buildings) return;
    const layer = L.layerGroup().addTo(m);
    for (const shape of footprints(rows))
      L.geoJSON(shape, {
        interactive: false,
        style: { color: "#9c7846", weight: 0.7, fillOpacity: 0.12 },
      }).addTo(layer);
    return () => {
      layer.remove();
    };
  }, [rows, buildings, dark]);
  function choose(p: Row) {
    if (area) {
      pick(p);
      return;
    }
    if (city) change({ ...route, area: p });
    else if (p.kind === "City") change({ ...route, city: p });
    else change({ ...route, region: p });
  }
  useEffect(() => {
    const m = (map.current = L.map(box.current!, {
      zoomControl: false,
      minZoom: 1,
      maxZoom: 20,
      zoomSnap: 0.25,
      renderer: overlayRenderer(),
      worldCopyJump: true,
    }).setView(
      current
        ? [current.lat, current.lng]
        : [country.center[1], country.center[0]],
      area ? 16 : city ? 12 : region ? 7 : 5,
    ));
    L.control.zoom({ position: "topright" }).addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    m.attributionControl.addAttribution(
      '<a href="https://www.geonames.org/">GeoNames</a> · Natural Earth',
    );
    warn(false);
    const closeMap = openMap(m, dark, warn);
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => {
      resize.disconnect();
      closeMap();
      m.eachLayer((layer) => {
        if (layer instanceof L.Path) layer.remove();
      });
      m.remove();
    };
  }, [dark]);
  useEffect(() => {
    const m = map.current!;
    const layer = L.featureGroup().addTo(m);
    if (area) L.marker(at, { icon: pin(true), title: area.name }).addTo(layer);
    if (!rows)
      return () => {
        layer.remove();
      };
    const chosen =
      selected && filtered.includes(selected) ? selected : undefined;
    const marks: Row[] = [];
    const districts = L.latLngBounds([]);
    if (region?.geometry && !city)
      L.geoJSON(region.geometry, {
        interactive: false,
        style: { fillOpacity: 0.09, color: "#288f84", weight: 2 },
      }).addTo(layer);
    const bounds = L.latLngBounds([]);
    for (const p of filtered) {
      const label = document.createElement("span");
      label.textContent = p.name;
      const act = () => choose(p);
      if (p.geometry) {
        const g = L.geoJSON(p.geometry, {
          style: area
            ? {
                color: p === chosen ? "#ff7300" : dark ? "#ffbd69" : "#be681f",
                weight: p === chosen ? 6 : 2.5,
                opacity: p === chosen ? 1 : 0.66,
              }
            : {
                color: dark ? "#7cdacd" : "#2a786f",
                fillColor: "#39aa9c",
                fillOpacity: 0.19,
                weight: 1.2,
              },
        })
          .bindTooltip(label, { sticky: true })
          .on("click", act)
          .addTo(layer);
        if (city && !area && g.getBounds().isValid())
          districts.extend(g.getBounds());
        if (chosen === p) {
          g.bringToFront();
          m.fitBounds(g.getBounds(), {
            padding: [32, 32],
            maxZoom: 18,
            animate: false,
          });
        }
      }
      if (!area) {
        marks.push(p);
        bounds.extend([p.lat, p.lng]);
      }
    }
    if (
      area &&
      area.id === "central" &&
      !liveTiles &&
      !selected &&
      !query &&
      layer.getBounds().isValid()
    )
      m.fitBounds(layer.getBounds(), {
        padding: [28, 28],
        maxZoom: 17,
        animate: false,
      });
    if (!area && bounds.isValid()) {
      if (city && districts.isValid() && !query)
        m.fitBounds(districts, {
          animate: false,
          padding: [18, 18],
          maxZoom: 14,
        });
      else if (country.code === "840" && !region && !city && !query)
        m.fitBounds(
          [
            [23, -126],
            [50, -66],
          ],
          { animate: false, padding: [18, 18] },
        );
      else if (filtered.length === 1)
        m.setView(bounds.getCenter(), city ? 15 : region ? 11 : 7, {
          animate: false,
        });
      else
        m.fitBounds(bounds, {
          padding: [28, 28],
          maxZoom: city ? 13 : region ? 10 : 7,
          animate: false,
        });
    }
    const pins = L.layerGroup().addTo(layer);
    function render() {
      pins.clearLayers();
      const buckets = new Map<string, Row[]>();
      for (const p of marks) {
        const xy = m.latLngToContainerPoint([p.lat, p.lng]);
        if (!m.getBounds().contains([p.lat, p.lng])) continue;
        const cell = marks.length > 70 ? 52 : 34;
        const key = Math.round(xy.x / cell) + ":" + Math.round(xy.y / cell);

        if (
          city &&
          districts.isValid() &&
          !query &&
          !p.geometry &&
          m.getZoom() < 13
        )
          continue;
        const bucketKey = p.id ? "city:" + p.id : key;
        const list = buckets.get(bucketKey) || [];
        list.push(p);
        buckets.set(bucketKey, list);
      }
      for (const group of buckets.values()) {
        const p = group[0];
        if (group.length > 1 && m.getZoom() < 18) {
          const label = group.length + " places · zoom in";
          L.marker([p.lat, p.lng], {
            icon: L.divIcon({
              className: "orangeSpot placeCount",
              html: String(group.length),
              iconSize: [29, 29],
            }),
            title: label,
            alt: label,
          })
            .on("click", () =>
              m.flyTo([p.lat, p.lng], Math.min(18, m.getZoom() + 2), {
                duration: 0.45,
                animate: !matchMedia("(prefers-reduced-motion:reduce)").matches,
              }),
            )
            .addTo(pins);
          continue;
        }
        const l = document.createElement("span");
        l.textContent = p.name;
        L.marker([p.lat, p.lng], { icon: pin(), title: p.name, alt: p.name })
          .bindTooltip(l, {
            permanent:
              marks.length <= 7 ||
              !!p.id ||
              (!city &&
                marks.length <= 22 &&
                p.kind === "Region" &&
                m.getZoom() >= 6.5),
            direction: "top",
            offset: [0, -8],
            className: "placeLabel",
          })
          .on("click", () => choose(p))
          .addTo(pins);
      }
    }
    render();
    m.on("moveend", render);
    return () => {
      m.off("moveend", render);
      layer.remove();
    };
  }, [filtered, rows, selected, dark]);
  function here() {
    const point = map.current!.getCenter().wrap();
    if (area) {
      switchTiles(true);
      search("");
      pick(undefined);
      center([point.lat, point.lng]);
    } else
      change({
        ...route,
        area: {
          name: "Map centre",
          lat: point.lat,
          lng: point.lng,
          kind: "Locality",
        },
      });
  }
  return (
    <main className={mapOnly ? "journey compact" : "journey"}>
      <aside>
        <button
          className="handle"
          aria-expanded={!mapOnly}
          onClick={() => expandMap(!mapOnly)}
        >
          {mapOnly ? "Show places and crimes" : "Expand map"}
        </button>
        <div className="trail">
          <button onClick={exit}>Globe</button>
          <button onClick={() => change({ country })}>{country.name}</button>
          {region && (
            <button onClick={() => change({ country, region })}>
              {region.name}
            </button>
          )}
          {city && (
            <button onClick={() => change({ country, region, city })}>
              {city.name}
            </button>
          )}
          {area && <span>{area.name}</span>}
        </div>
        <div className="scroll">
          <button
            className="returnPlace"
            onClick={() => (parent ? change(parent) : exit())}
          >
            <ArrowLeft size={16} />
            {parent
              ? parent.city?.name || parent.region?.name || country.name
              : "World"}
          </button>
          <h1>{current?.name || country.name}</h1>
          {!area && (
            <CrimeFinder
              matched={matched}
              code={country.code}
              scope={region?.name}
              city={city?.name}
              search={crimeQuery}
              update={searchCrime}
              open={openArchive}
              stats={openStats}
              india={india}
            />
          )}
          {(!city || matched) && !area && country.code === "356" && (
            <button className="primary full" onClick={() => india()}>
              Annual district reports · 2017–22
            </button>
          )}
          {city && !area && Object.hasOwn(cities, id) && (
            <button
              className="primary full"
              disabled={!!busy}
              onClick={() =>
                openArchive(id as City, preview.label, preview.time)
              }
            >
              View incident map
            </button>
          )}
          {city && !area && Object.hasOwn(districtCities, id) && (
            <button
              className="primary full"
              onClick={() => openStats(id as DistrictCity, preview.label)}
            >
              View reported counts
            </button>
          )}
          {city && !area && report && (
            <section className="citySummary">
              {report.scope}
              <strong>{report.total.toLocaleString("en-US")} in 2024</strong>
              {report.previous.toLocaleString("en-US")} in 2023
              <a href={report.url} target="_blank" rel="noreferrer">
                {report.source} ↗
              </a>
            </section>
          )}
          {busy || error ? <p role="status">{busy || error}</p> : null}
          {city && !area && (
            <p>
              Named places can extend beyond city limits. Select one to see
              nearby streets.
            </p>
          )}
          {area && (
            <p>
              {area.id === "central" && !liveTiles
                ? "Selected streets near the city centre."
                : "Named streets in the tile at the orange pin."}{" "}
              Pan and choose “Search this area” to see roads nearby.
            </p>
          )}
          {city && !area && id && (
            <button
              className="centralLink"
              onClick={() =>
                change({
                  ...route,
                  area: { ...city, id: "central", name: "City centre" },
                })
              }
            >
              City centre streets →
            </button>
          )}
          {city &&
            area &&
            id &&
            (failed || rows?.length === 0) &&
            area.id !== "central" && (
              <button
                className="centralLink"
                onClick={() =>
                  change({
                    ...route,
                    area: { ...city, id: "central", name: "City centre" },
                  })
                }
              >
                Show saved streets in central {city.name} →
              </button>
            )}
          {!region && !city && country.code === "410" && <Jeonbuk />}
          {!region && !city && countriesInfo[country.code] && (
            <details className="national">
              <summary>National data & trends</summary>
              <Context id={country.code} />
            </details>
          )}
          <details className="quickGuide">
            <summary>Map tools &amp; address search</summary>
            <button
              onClick={() => {
                const el = box.current?.closest("article");
                if (el?.requestFullscreen)
                  el.requestFullscreen().catch(() =>
                    describe("Full screen unavailable."),
                  );
                else describe("Full screen unavailable.");
              }}
            >
              Full screen
            </button>
            {rows?.length ? (
              <button onClick={locate}>
                Nearest listed {area ? "street" : "place"} to centre
              </button>
            ) : null}
            {nearby && <p role="status">{nearby}</p>}
            {area && rows && footprints(rows).length > 0 && (
              <label>
                <input
                  type="checkbox"
                  checked={buildings}
                  onChange={(e) => outline(e.target.checked)}
                />{" "}
                Building outlines
              </label>
            )}
            <input
              aria-label="Street address"
              placeholder="House number and street"
              value={address}
              onChange={(e) => lookup(e.target.value)}
              maxLength={150}
            />
            <a
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(
                  [
                    address || selected?.name,
                    area?.name,
                    city?.name,
                    region?.name,
                    country.name,
                  ]
                    .filter(Boolean)
                    .join(", "),
                )
              }
              target="_blank"
              rel="noreferrer"
            >
              Search Google Maps ↗
            </a>
            <div className="line">
              {["satellite", "terrain"].map((layer) => (
                <button
                  key={layer}
                  onClick={() => {
                    const m = map.current!,
                      p = m.getCenter().wrap();
                    window.open(
                      "https://www.google.com/maps/@?api=1&map_action=map&center=" +
                        p.lat +
                        "," +
                        p.lng +
                        "&zoom=" +
                        Math.round(m.getZoom()) +
                        "&basemap=" +
                        layer,
                      "_blank",
                      "noopener,noreferrer",
                    );
                  }}
                >
                  {layer} ↗
                </button>
              ))}
            </div>
            <small>
              External links share the search or map centre with Google. Nearest
              matches use loaded features only.
            </small>
          </details>
          <div className="routeSearch">
            <div className="line">
              <h2>{heading}</h2>
              <small>{rows ? filtered.length : ""}</small>
            </div>
            <label>
              <Search size={15} />
              <input
                aria-label="Filter places"
                type="search"
                placeholder={"Search " + heading.toLowerCase()}
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  pick(undefined);
                }}
              />
            </label>
          </div>
          {failed ? (
            <button onClick={() => again((i) => i + 1)}>
              Map data unavailable · Retry
            </button>
          ) : !rows ? (
            <p role="status">Loading map data…</p>
          ) : !filtered.length ? (
            <p>
              {query
                ? "No matching names in this list."
                : area
                  ? "No named roads in this tile. Try a nearby location."
                  : "No local entries here. Zoom or pan to a location to see roads."}
            </p>
          ) : null}
          {selected && (
            <p className="roadChoice" aria-live="polite">
              <b>{selected.name}</b> · highlighted on map
            </p>
          )}
          <div className="placeList">
            {filtered.map((p, i) => (
              <button
                className="placeRow"
                aria-pressed={selected === p}
                key={p.name + i}
                onClick={() => choose(p)}
              >
                <i />
                <span>{p.name}</span>
                {p.id &&
                (Object.hasOwn(cities, p.id) ||
                  Object.hasOwn(cityReports, p.id) ||
                  Object.hasOwn(districtCities, p.id)) ? (
                  <small>Reports</small>
                ) : city && !area ? (
                  <small>{p.kind}</small>
                ) : null}
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
          {!area && !!filtered.length && (
            <button
              onClick={() =>
                save(
                  "locations.geojson",
                  JSON.stringify({
                    type: "FeatureCollection",
                    source:
                      "GeoNames CC BY 4.0, Natural Earth and CrimeMosaic source layers",
                    features: filtered.map((p) => ({
                      type: "Feature",
                      properties: { name: p.name, kind: p.kind },
                      geometry: p.geometry || {
                        type: "Point",
                        coordinates: [p.lng, p.lat],
                      },
                    })),
                  }),
                )
              }
            >
              Export selection · GeoJSON ↓
            </button>
          )}
        </div>
      </aside>
      <article>
        <div ref={box} className="routeMap" />
        {city && !area && Object.hasOwn(districtCities, id) && (
          <DistrictHeat
            query={crimeQuery.q}
            preview={setPreview}
            id={id as DistrictCity}
            key={id}
            map={map}
            open={openStats}
            dark={dark}
          />
        )}
        {city && Object.hasOwn(cities, id) && (
          <CityHeat
            query={crimeQuery.q}
            preview={setPreview}
            key={id}
            city={id as City}
            map={map}
            dark={dark}
          />
        )}
        {(city || rows?.length === 0) && (
          <button className="here" onClick={here}>
            <MapPin size={16} />
            {area ? "Search this area" : "Streets at map centre"}
          </button>
        )}
        {tileError && (
          <small className="offlineTiles">
            Some background tiles unavailable
          </small>
        )}
      </article>
    </main>
  );
}

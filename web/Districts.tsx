import { Profile } from "./CrimeFinder";
import { openMap } from "./basemap";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { Geometry } from "geojson";
import { ArrowLeft, Download, Maximize, ArrowUpRight } from "lucide-react";
import { fmt, period, save } from "./data";
import "./districts.css";

const france = {
  country: "France",
  source: "SSMSI · Police and gendarmerie",
  link: "https://www.data.gouv.fr/datasets/bases-statistiques-communale-departementale-et-regionale-de-la-delinquance-enregistree-par-la-police-et-la-gendarmerie-nationales",
  scope:
    "Counts use the units in each category. Grey indicates missing or withheld data.",
  years: "2016–25",
};
export const districtCities = {
  dc: {
    name: "Washington DC",
    country: "United States",
    count: 46,
    years: "2024",
    source: "DC GIS · Metropolitan Police Department",
    link: "https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/MPD/FeatureServer/6",
    scope:
      "2024 published incidents by DC planning cluster. Names describe combined areas. Four unassigned rows excluded. Missing offence groups count as zero in this release.",
  },
  paris: { ...france, name: "Paris", count: 20 },
  lyon: { ...france, name: "Lyon", count: 9 },
  marseille: { ...france, name: "Marseille", count: 16 },
  berlin: {
    name: "Berlin",
    country: "Germany",
    count: 12,
    years: "2022–25",
    source: "Berlin Police · Kriminalitätsatlas",
    link: "https://www.berlin.de/polizei/service/kriminalitaetsatlas/",
    scope:
      "District totals exclude reports unassigned to a district. Select a district for its local reporting areas.",
  },
  madrid: {
    name: "Madrid",
    country: "Spain",
    count: 21,
    years: "7 months · 2024",
    source: "Policía Municipal de Madrid",
    link: "https://datos.madrid.es/dataset/212616-0-policia-estadisticas",
    scope:
      "Municipal police actions. Seven separate months are available. These counts reflect enforcement activity.",
  },
  tokyo: {
    name: "Tokyo",
    country: "Japan",
    count: 49,
    years: "2022–25",
    source: "Tokyo Metropolitan Police",
    link: "https://www.keishicho.metro.tokyo.lg.jp/about_mpd/jokyo_tokei/jokyo/ninchikensu.html",
    scope:
      "23 special wards and 26 cities. Select an area for the local breakdown. Towns and villages are excluded.",
  },
  seoul: {
    name: "Seoul",
    country: "South Korea",
    count: 25,
    years: "2014–24",
    source: "Seoul Open Data · OA-759",
    link: "https://data.seoul.go.kr/dataList/OA-759/S/1/datasetView.do",
    scope:
      "Five major offences, recorded occurrences only. Counts use a public transcription and reference boundaries from 2013.",
  },
};
export type DistrictCity = keyof typeof districtCities;
type Rows = Record<string, (number | null)[]>;
type Layer = {
  parts: [string, Geometry, L.LatLngTuple][];
  records: Record<string, Rows>;
  cats: string[];
  detail: Record<string, Record<string, Rows>>;
};
const colors = ["#94d9ff", "#35bdca", "#ffdc66", "#fc873e", "#d72543"];
const norm = (n: string) =>
  n
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const display = (v: number | null) => (v == null ? "No data" : fmt(v));
export function Districts({
  initialDistrict,
  initialMeasure,
  city,
  go,
  back,
  dark,
}: {
  initialDistrict?: string;
  initialMeasure?: string;
  city: DistrictCity;
  go: (v: DistrictCity) => void;
  back: () => void;
  dark: boolean;
}) {
  const [data, load] = useState<Layer>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/districts/" + city + ".txt", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.text();
      })
      .then((text) =>
        new Response(
          new Blob([Uint8Array.from(atob(text), (s) => s.charCodeAt(0))])
            .stream()
            .pipeThrough(new DecompressionStream("gzip")),
        ).json(),
      )
      .then(load)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [city]);
  if (!data)
    return (
      <div className="loading">
        {failed ? "District data unavailable" : "Opening district map…"}
        <button onClick={back}>Globe</button>
      </div>
    );
  return (
    <Explorer
      {...{ city, go, back, dark, data, initialDistrict, initialMeasure }}
    />
  );
}
function Explorer({
  initialDistrict,
  initialMeasure,
  city,
  go,
  back,
  data,
  dark,
}: {
  initialDistrict?: string;
  initialMeasure?: string;
  city: DistrictCity;
  go: (v: DistrictCity) => void;
  back: () => void;
  dark: boolean;
  data: Layer;
}) {
  const c = districtCities[city],
    times = Object.keys(data.records).sort();
  const [time, setTime] = useState(times.at(-1)!),
    [cat, choose] = useState(
      Math.max(0, data.cats.indexOf(initialMeasure || "")),
    ),
    [q, search] = useState(""),
    [selected, pick] = useState(initialDistrict || ""),
    [tiles, show] = useState(true);
  const root = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    panel = useRef<HTMLDivElement>(null);
  const rows = data.records[time];
  const value = (name: string) => rows[name][cat];
  const order = Object.keys(rows).sort(
    (a, b) => (value(b) ?? -1) - (value(a) ?? -1) || a.localeCompare(b),
  );
  const counts = order
    .map(value)
    .filter((v): v is number => v != null)
    .reverse();
  const shade = (v: number | null) =>
    v == null
      ? "#989da8"
      : colors[Math.floor((counts.indexOf(v) * 5) / counts.length)];
  const filtered = order.filter((n) => norm(n).includes(norm(q.trim())));
  const detail = data.detail[time]?.[selected];
  const earlier = times[times.indexOf(time) - 1],
    previous =
      earlier && selected ? data.records[earlier][selected][cat] : null;
  const fit = useRef(() => {});
  useEffect(() => {
    const m = (map.current = L.map(root.current!, {
      zoomControl: false,
      minZoom: 1,
      maxZoom: 18,
      zoomAnimation: false,
      markerZoomAnimation: false,
      fadeAnimation: false,
      zoomSnap: 0.25,
      attributionControl: false,
    }));
    L.control.zoom({ position: "topright" }).addTo(m);
    L.control.attribution({ prefix: false }).addTo(m);
    L.control.scale({ imperial: false, position: "bottomright" }).addTo(m);
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(root.current!);
    return () => {
      obs.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    if (!tiles) return;
    return openMap(map.current!, dark);
  }, [dark, tiles]);
  useEffect(() => {
    const m = map.current!,
      group = L.featureGroup().addTo(m);
    const placed: { pt: L.Point; w: number }[] = [];
    let target: L.LatLngBounds | undefined;
    const labels: { name: string; at: L.LatLng }[] = [];
    for (const name of order) {
      const [, geometry, anchor] = data.parts.find(([n]) => n === name)!;
      const active = selected === name;
      const style = {
        color: active ? "#ffab38" : dark ? "#b0cdd9" : "#fff",
        weight: active ? 3 : 1.4,
        fillColor: shade(value(name)),
        fillOpacity: active ? 0.9 : selected ? 0.44 : 0.79,
      };
      const polygon = L.geoJSON(geometry, { style }).addTo(group);
      const tip = document.createElement("b");
      tip.textContent = name + " · " + display(value(name));
      polygon
        .bindTooltip(tip, { sticky: true })
        .on("click", () => pick(name))
        .on("mouseover", () =>
          polygon.setStyle({ weight: 3, color: "#ffa535" }),
        )
        .on("mouseout", () => polygon.setStyle(style));
      if (active) target = polygon.getBounds();
      labels.push({ name, at: L.latLng(anchor) });
    }
    const markerLayer = L.layerGroup().addTo(m);
    function redraw() {
      markerLayer.clearLayers();
      placed.length = 0;
      for (const { name, at } of labels) {
        const pt = m.latLngToContainerPoint(at);
        const label = document.createElement("div");
        const text = name.split(" · ")[0].replace(" arrondissement", "");
        const w = Math.max(48, text.length * 6 + 20);
        if (
          placed.some(
            (a) =>
              Math.abs(a.pt.x - pt.x) < (a.w + w) / 2 &&
              Math.abs(a.pt.y - pt.y) < 40,
          )
        )
          continue;
        placed.push({ pt, w });
        label.textContent = text;
        const b = document.createElement("b");
        b.textContent = display(value(name));
        label.append(b);
        L.marker(at, {
          icon: L.divIcon({
            className: "areaName districtLabel",
            html: label,
            iconSize: [w, 36],
          }),
          interactive: false,
        }).addTo(markerLayer);
      }
    }
    const bounds = group.getBounds();
    fit.current = () =>
      m.fitBounds(bounds, {
        paddingTopLeft: [26, 50],
        paddingBottomRight: [26, 60],
        animate: false,
      });
    if (target)
      m.fitBounds(target.pad(0.2), {
        maxZoom: 15,
        padding: [25, 54],
        animate: false,
      });
    if (!selected) fit.current();
    m.on("zoomend", redraw);
    redraw();
    return () => {
      m.off("zoomend", redraw);
      markerLayer.remove();
      group.remove();
    };
  }, [time, cat, selected, dark]);
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [selected]);
  function download() {
    const features = data.parts.map(([name, geometry]) => ({
      type: "Feature",
      geometry,
      properties: {
        city: c.name,
        area: name,
        period: time,
        measure: data.cats[cat],
        value: value(name),
        source: c.link,
      },
    }));
    save(
      city + "-" + time + ".geojson",
      JSON.stringify({ type: "FeatureCollection", features }),
    );
  }
  return (
    <main className="districtView">
      <aside>
        <div className="scroll" ref={panel}>
          <div className="line">
            <button className="text" onClick={back}>
              <ArrowLeft /> Back to city
            </button>
            <small>{c.country}</small>
          </div>
          <h1>{c.name}</h1>
          <div className="districtFilters">
            <select
              aria-label="District measure"
              value={cat}
              onChange={(e) => choose(+e.target.value)}
            >
              {data.cats.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
            <select
              aria-label="District period"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            >
              {times.map((t) => (
                <option key={t} value={t}>
                  {period(t)}
                </option>
              ))}
            </select>
          </div>
          {selected ? (
            <section className="districtDetail">
              <div className="line">
                <b>{selected}</b>
                <button className="text" onClick={() => pick("")}>
                  All areas
                </button>
              </div>
              <strong>{display(value(selected))}</strong>
              <p>
                {data.cats[cat]} · {period(time)}
              </p>
              {earlier && (
                <p>
                  {period(earlier)} · {display(previous)}
                </p>
              )}
              <div className="seriesBars">
                {times.map((t) => (
                  <button
                    key={t}
                    title={
                      period(t) +
                      " · " +
                      display(data.records[t][selected][cat])
                    }
                    aria-pressed={time === t}
                    onClick={() => setTime(t)}
                  >
                    <i
                      style={{
                        height: Math.max(
                          2,
                          (55 * (data.records[t][selected][cat] ?? 0)) /
                            Math.max(
                              1,
                              ...times.map(
                                (y) => data.records[y][selected][cat] ?? 0,
                              ),
                            ),
                        ),
                      }}
                    />
                    {t.slice(-2)}
                  </button>
                ))}
              </div>
              <Profile
                items={data.cats.map((label, i) => [label, rows[selected][i]])}
              />
              {detail && (
                <details open>
                  <summary>
                    Local breakdown · {Object.keys(detail).length}
                  </summary>
                  <div className="subplaces">
                    {Object.entries(detail)
                      .sort((a, b) => (b[1][cat] ?? 0) - (a[1][cat] ?? 0))
                      .map(([n, a]) => (
                        <div className="line" key={n}>
                          <span>{n}</span>
                          <b>{display(a[cat])}</b>
                        </div>
                      ))}
                  </div>
                </details>
              )}
            </section>
          ) : (
            <p>{c.scope}</p>
          )}
          <div className="line">
            <small>Highest counts first · {filtered.length} areas</small>
            <button className="text" onClick={download}>
              <Download /> GeoJSON
            </button>
          </div>
          <input
            className="areaFilter"
            aria-label="Search districts"
            placeholder="Search districts or wards"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {filtered.map((n) => (
            <button
              className="districtRow"
              aria-pressed={n === selected}
              key={n}
              onClick={() => pick(n)}
            >
              <i style={{ background: shade(value(n)) }} />
              {n}
              <b>{display(value(n))}</b>
            </button>
          ))}
          {!filtered.length && (
            <p>
              No matching area.{" "}
              <button className="text" onClick={() => search("")}>
                Clear search
              </button>
            </p>
          )}
        </div>
        <footer>
          <a href={c.link} target="_blank" rel="noreferrer">
            {c.source} <ArrowUpRight />
          </a>
          {city === "seoul" && (
            <details>
              <summary>Seoul annual reference tables</summary>
              <a
                href="https://data.seoul.go.kr/dataList/DT201004O160019/S/2/datasetView.do"
                target="_blank"
                rel="noreferrer"
              >
                Crime by type
              </a>{" "}
              ·{" "}
              <a
                href="https://data.seoul.go.kr/dataList/DT201004L030001/S/2/datasetView.do"
                target="_blank"
                rel="noreferrer"
              >
                Five major offences
              </a>
              <p>
                Annual occurrences and clearances are separate measures. These
                tables provide context and are not added to district counts.
              </p>
            </details>
          )}
        </footer>
      </aside>
      <article>
        <div
          className="basemap"
          ref={root}
          aria-label={c.name + " district map"}
        />
        <div className="districtTools">
          <button
            title="Fit city"
            aria-label="Fit city"
            onClick={() => {
              pick("");
              fit.current();
            }}
          >
            <Maximize />
          </button>
          <button aria-pressed={tiles} onClick={() => show(!tiles)}>
            Streets {tiles ? "on" : "off"}
          </button>
        </div>
        <div className="districtKey">
          <b>Lower</b>
          {colors.map((x) => (
            <i key={x} style={{ background: x }} />
          ))}
          <b>Higher</b>
          <span>Relative counts · {period(time)}</span>
        </div>
      </article>
    </main>
  );
}

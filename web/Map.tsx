import { RankedLayer, type AreaSummary } from "./AreaHeat";
import { overlayRenderer, streets } from "./basemap";
import type { Pair } from "./spatial";
const Signals = React.lazy(() => import("./Signals"));
import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  LocateFixed,
  Maximize,
  Plus,
  Minus,
  Layers,
  Navigation,
  ChevronRight,
} from "lucide-react";
import { unitName, Cell, City, cities, fmt, key, Result } from "./data";
export const colors = ["#16818d", "#e9ad32", "#e66a39", "#b7294d"];
export const classes = ["5–9", "10–24", "25–49", "50+"];
export const palette = [
  "#3e78c4",
  "#c34566",
  "#15806f",
  "#8554a8",
  "#d1772f",
  "#4f753b",
  "#af518c",
  "#436770",
  "#ab5044",
  "#747432",
  "#5251ab",
  "#905830",
];
export const shade = (n: number) =>
  colors[n < 10 ? 0 : n < 25 ? 1 : n < 50 ? 2 : 3];
import type { useAreas } from "./places";
type Props = {
  scaleFactor: number;
  rankArea: string;
  focusRank: (s: string) => void;
  summary: AreaSummary[];
  typesFor: (p: Cell) => [string, number][];
  period: string;
  category: string;
  fine: boolean;
  archiveLink: string;
  city: City | null;
  mode: string;
  points: Cell[];
  previous: Cell[];
  selected: Cell | null;
  select: (p: Cell | null) => void;
  dark: boolean;
  report?: Result;
  reset: number;
  geo: ReturnType<typeof useAreas>;
  hint: (p: Cell) => string;
  dx: number;
  dy: number;
};
export default function AtlasMap({
  scaleFactor,
  rankArea,
  focusRank,
  summary,
  typesFor,
  period,
  category,
  fine,
  archiveLink,
  city,
  mode,
  points,
  previous,
  selected,
  select,
  dark,
  report,
  reset,
  geo,
  hint,
  dx,
  dy,
}: Props) {
  const el = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const { areas, ranked, place } = geo;
  const [base, baseLayer] = useState("Vector"),
    [device, locate] = useState<Pair | null>(null);
  const [tilesEnabled, setTiles] = useState(true),
    [outline, setOutline] = useState(true),
    [failed, setFailed] = useState(false);
  const [band, chooseBand] = useState(-1);
  const [gps, setGps] = useState(false),
    [notice, setNotice] = useState(""),
    [layers, setLayers] = useState(false),
    [zoom, setZoom] = useState(11),
    [preferred, setStyle] = useState<"areas" | "circles" | "grid" | "heat">(
      "areas",
    );
  useEffect(() => chooseBand(-1), [mode, preferred, points, report]);
  const heatOK =
    mode === "Atlas" &&
    points.length > 0 &&
    points.length <= 10000 &&
    points.every(
      (p) =>
        Math.abs(p.lat - points[0].lat) <= 1 &&
        Math.abs(p.lng - points[0].lng) <= 1,
    );
  const showAreas =
    mode === "Atlas" && (ranked.length > 0 || summary.length > 0);
  useEffect(() => {
    if (rankArea) {
      setGps(false);
      select(null);
      setStyle("areas");
    }
  }, [rankArea]);
  const style =
    preferred === "heat" && !heatOK && summary.length
      ? "areas"
      : (preferred === "areas" && !showAreas) ||
          (preferred === "heat" && !heatOK)
        ? "grid"
        : preferred;
  const [position, setPosition] = useState(""),
    [accuracy, setAccuracy] = useState(0);
  const [privateView, setPrivateView] = useState(false);
  const tiles = tilesEnabled && !privateView;
  const priorView = useRef<{ center: L.LatLng; zoom: number } | null>(null);
  const [area, setArea] = useState("");
  const [focus, setFocus] = useState(0);
  useEffect(() => {
    const m = (map.current = L.map(el.current!, {
      zoomSnap: 0.25,
      renderer: overlayRenderer(),
      zoomControl: false,
      minZoom: 2,
      maxZoom: 18,
      attributionControl: false,
    }).setView([41.87, -87.68], 11));
    L.control.scale({ imperial: false, position: "bottomright" }).addTo(m);
    L.control.attribution({ prefix: false }).addTo(m);
    function moved() {
      const c = m.getCenter();
      setZoom(m.getZoom());
      setPosition(c.lat.toFixed(3) + " / " + c.lng.toFixed(3));
    }
    m.on("moveend", moved);
    moved();
    let narrow = innerWidth < 760;
    const obs = new ResizeObserver(() => {
      m.invalidateSize();
      if (narrow !== innerWidth < 760) {
        narrow = !narrow;
        setFocus((f) => f + 1);
      }
    });
    obs.observe(el.current!);
    return () => {
      obs.disconnect();
      // Paths schedule redraws on removal. Dispose them before the shared
      // canvas renderer so its final cleanup cancels every queued frame.
      m.eachLayer((layer) => {
        if (layer instanceof L.Path) layer.remove();
      });
      m.remove();
    };
  }, []);
  // Restore a non-GPS viewport before allowing any external layer to reattach.
  useEffect(() => {
    if (gps || !privateView) return;
    const prior = priorView.current;
    if (prior)
      map.current!.stop().setView(prior.center, prior.zoom, { animate: false });
    priorView.current = null;
    setPrivateView(false);
  }, [gps, privateView]);
  useEffect(() => {
    const m = map.current!;
    setFailed(false);
    if (!tiles) return;
    if (base === "Vector" || base === "Terrain") {
      let live = true,
        remove: (() => void) | undefined;
      const fallback = () => {
        if (live) {
          baseLayer("Street");
          setNotice("Vector map unavailable. Using street tiles.");
        }
      };
      import("./vector")
        .then((v) => {
          if (live) remove = v.vector(m, dark, fallback, base === "Terrain");
        })
        .catch(fallback);
      return () => {
        live = false;
        remove?.();
      };
    }
    const satellite = base === "Satellite";
    const day = period.length === 7 ? period + "-15" : period + "-06-15";
    const layer = (
      satellite
        ? L.tileLayer(
            "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/" +
              day +
              "/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg",
            {
              maxNativeZoom: 9,
              attribution: "NASA GIBS · MODIS Terra · regional imagery",
              maxZoom: 18,
            },
          )
        : streets()
    ).addTo(m);
    let failures = 0,
      loaded = 0;
    layer.on("tileerror", () => {
      if (++failures >= 3 && !loaded) setFailed(true);
    });
    layer.on("tileload", () => {
      loaded++;
      setFailed(false);
    });
    return () => {
      layer.remove();
    };
  }, [tiles, dark, base, period]);
  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    if (style === "areas" && summary.length)
      return () => {
        layer.remove();
      };
    const used: L.Point[] = [];
    const byName = new Map(ranked.map((a, i) => [a.name, { ...a, i }]));
    const current = selected ? place(selected) : area;
    if (city && cities[city].country === "United Kingdom")
      L.circle([cities[city].lat, cities[city].lng], {
        radius: 1609.344,
        interactive: false,
        fill: false,
        weight: 2,
        dashArray: "5 4",
        color: dark ? "#badbd7" : "#436777",
      }).addTo(layer);
    if (outline || style === "areas") {
      for (const [name, pos, rings] of [...areas].sort(
        (a, b) => (byName.get(a[0])?.i ?? 999) - (byName.get(b[0])?.i ?? 999),
      )) {
        const data = byName.get(name);
        const active = name === current;
        const band = data
          ? Math.min(4, Math.floor((data.i * 5) / ranked.length))
          : 5;
        const fill = [
          "#be3b40",
          "#e97142",
          "#f3bb63",
          "#7ac6b8",
          "#31999a",
          "#aac0c4",
        ][band];
        const poly = L.polygon(rings, {
          color: active ? "#102639" : dark ? "#c7e0ea" : "#436777",
          weight: active ? 3 : 1,
          opacity: active ? 1 : 0.65,
          fillColor: style === "areas" ? fill : dark ? "#537486" : "#bfd9d4",
          fillOpacity:
            style === "areas" && data
              ? current && !active
                ? 0.28
                : tiles && !failed
                  ? 0.59
                  : 0.82
              : failed || !tiles
                ? 0.2
                : 0.04,
          interactive: style === "areas" && !!data,
        }).addTo(layer);
        if (style === "areas" && data) {
          const tip = document.createElement("strong");
          tip.textContent =
            name + " · " + fmt(data.count) + " mapped reports · inspect cells";
          poly.bindTooltip(tip, { sticky: true }).on("click", () => {
            setStyle("grid");
            setArea(name);
            select(data.cells[0]);
          });
        }
        const pt = m.latLngToContainerPoint(pos);
        if (
          !data ||
          (style === "heat" && zoom < 13 && data.i >= 12 && !active) ||
          used.some(
            (q) => Math.abs(q.x - pt.x) < 112 && Math.abs(q.y - pt.y) < 36,
          )
        )
          continue;
        used.push(pt);
        const label = document.createElement("div");
        label.textContent = name;
        if (style === "areas") {
          const b = document.createElement("b");
          b.textContent = fmt(data.count);
          label.append(b);
        }
        L.marker(pos, {
          icon: L.divIcon({
            className: "areaName",
            html: label,
            iconSize: [110, 32],
          }),
          interactive: false,
        }).addTo(layer);
      }
    }
    return () => {
      layer.remove();
    };
  }, [
    geo,
    area,
    selected,
    style,
    outline,
    dark,
    zoom,
    failed,
    tiles,
    city,
    summary,
  ]);
  useEffect(() => {
    setStyle(mode === "Atlas" && city ? "heat" : "grid");
  }, [reset, mode]);
  useEffect(() => {
    const m = map.current!;
    setArea("");
    if (city && !["chi", "lon", "sf", "mtl", "ba"].includes(city)) {
      const c = cities[city];
      const km =
        c.country === "United Kingdom"
          ? 3.8
          : city === "ny"
            ? 56
            : city === "la"
              ? 81
              : city === "blr"
                ? 34
                : city === "hub"
                  ? 27
                  : 19;
      m.fitBounds(L.latLng(c.lat, c.lng).toBounds(km * 1000), {
        paddingTopLeft: [18, 44],
        paddingBottomRight: [18, 72],
        maxZoom: 15,
        animate: false,
      });
    } else if (city) {
      const bounds: L.LatLngBoundsLiteral =
        city === "mtl"
          ? [
              [45.39, -74.02],
              [45.72, -73.45],
            ]
          : city === "ba"
            ? [
                [-34.72, -58.55],
                [-34.5, -58.31],
              ]
            : city === "chi"
              ? [
                  [41.64, -87.94],
                  [42.03, -87.52],
                ]
              : city === "sf"
                ? [
                    [37.7, -122.52],
                    [37.82, -122.36],
                  ]
                : [
                    [51.491, -0.145],
                    [51.523, -0.094],
                  ];
      m.fitBounds(bounds, {
        paddingTopLeft: [18, 40],
        paddingBottomRight: [18, 82],
        maxZoom: 15,
        animate: false,
      });
    } else if (points.length)
      m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
        padding: [50, 50],
        maxZoom: 13,
      });
  }, [city, reset, focus]);
  useEffect(() => {
    if (!report || mode !== "Cluster lab" || gps || selected) return;
    const assigned = report.points.filter((p) => (p.label ?? -1) >= 0);
    if (!assigned.length) return;
    const bounds = L.latLngBounds([]);
    for (const p of assigned) {
      bounds.extend([p.lat - dy / 2, p.lng - dx / 2]);
      bounds.extend([p.lat + dy / 2, p.lng + dx / 2]);
    }
    const m = map.current!;
    if (m.getSize().y > 240)
      m.fitBounds(bounds, {
        maxZoom: 15,
        paddingTopLeft: [46, 70],
        paddingBottomRight: [46, 90],
        animate: false,
      });
  }, [report, mode]);
  useEffect(() => {
    const m = map.current!,
      layer = L.layerGroup().addTo(m);
    if (style === "areas" && summary.length)
      return () => {
        layer.remove();
      };
    const old = new Map(previous.map((p) => [key(p), p.count]));
    const items = mode === "Cluster lab" && report ? report.points : points;
    if (!areas.length && city && style === "heat") {
      const labels: L.Point[] = [];
      const names = new Set<string>();
      for (const p of points) {
        const name = hint(p);
        if (!name || names.has(name)) continue;
        const pos = m.latLngToContainerPoint(p);
        if (
          labels.some(
            (q) => Math.abs(q.x - pos.x) < 126 && Math.abs(q.y - pos.y) < 52,
          )
        )
          continue;
        labels.push(pos);
        names.add(name);
        const label = document.createElement("div");
        label.textContent =
          (cities[city].country === "India" ? "Filed · " : "") + name;
        L.marker(p, {
          interactive: false,
          icon: L.divIcon({
            className: "areaName reportHint",
            html: label,
            iconSize: [116, 32],
            iconAnchor: [58, 43],
          }),
        }).addTo(layer);
      }
    }
    const byCount = items
      .filter((p) => band === -1 || shade(p.count) === colors[band])
      .sort((a, b) => a.count - b.count);
    for (const p of byCount) {
      if (
        style === "areas" &&
        place(p) &&
        (!selected || key(selected) !== key(p))
      )
        continue;
      const before = old.get(key(p)),
        delta = before ? p.count - before : null;
      const color =
        p.label !== undefined
          ? p.label < 0
            ? "#808c97"
            : palette[p.label % palette.length]
          : mode === "Compare"
            ? delta === null
              ? "#8c98a2"
              : delta > 0
                ? "#c43c4e"
                : delta < 0
                  ? "#037e8a"
                  : "#7555af"
            : shade(p.count);
      const active =
        selected &&
        ("id" in selected ? selected.id === p.label : key(selected) === key(p));
      const props = {
        color: active ? "#152943" : dark ? "#1b2733" : "#ffffff",
        weight: active ? 3 : 1,
        opacity: 0.85,
        fillColor: style === "areas" ? "#64798c" : color,
        fillOpacity: active ? 1 : style === "grid" ? 0.48 : 0.79,
      };
      const r = Math.min(
        23,
        Math.max(
          2.5,
          Math.sqrt(p.count) *
            1.08 *
            Math.min(2, Math.pow(1.55, zoom - (city ? cities[city].zoom : 11))),
        ),
      );
      if (style === "heat" && !active) {
        props.opacity = 0;
        props.fillOpacity = 0;
      }
      const marker =
        style !== "circles"
          ? L.rectangle(
              [
                [p.lat - dy / 2, p.lng - dx / 2],
                [p.lat + dy / 2, p.lng + dx / 2],
              ],
              props,
            )
          : L.circleMarker([p.lat, p.lng], { ...props, radius: r });
      const label = document.createElement("b");
      label.textContent =
        (place(p) || hint(p) ? (place(p) || hint(p)) + " · " : "") +
        fmt(p.count) +
        " reports" +
        (mode === "Compare" && delta !== null
          ? " · " + (delta > 0 ? "+" : "") + delta
          : "") +
        (p.label !== undefined
          ? p.label < 0
            ? " · Noise"
            : " · Zone " + (p.label + 1)
          : "");
      marker
        .bindTooltip(label, { direction: "top" })
        .on("click", () => {
          setGps(false);
          setNotice("");
          select(p);
        })
        .addTo(layer);
    }
    if (mode === "Cluster lab" && report)
      for (const z of report.zones) {
        if (z.prior)
          L.polyline(
            [
              [z.prior.lat, z.prior.lng],
              [z.lat, z.lng],
            ],
            {
              color: dark ? "white" : "#112b42",
              weight: 3,
              dashArray: "5 5",
              interactive: false,
            },
          ).addTo(layer);
        L.marker(z, {
          icon: L.divIcon({
            className: "zone",
            html: String(z.id + 1),
            iconSize: [24, 24],
          }),
          interactive: false,
        }).addTo(layer);
      }
    return () => {
      layer.remove();
    };
  }, [
    band,
    summary,
    points,
    previous,
    mode,
    selected,
    style,
    zoom,
    report,
    dark,
    city,
    geo,
    dx,
    dy,
  ]);
  useEffect(() => {
    if (selected) {
      if (style === "areas") setStyle("grid");
      const m = map.current!;
      setGps(false);
      setNotice("");
      if ("id" in selected && report) {
        const group = report.points.filter((p) => p.label === selected.id);
        if (group.length)
          m.fitBounds(L.latLngBounds(group.map((p) => [p.lat, p.lng])), {
            maxZoom: 14,
            padding: [76, 105],
            animate: false,
          });
      } else {
        m.setView(
          selected,
          Math.max(m.getZoom(), city ? cities[city].zoom + 2 : 13),
          { animate: false },
        );
      }
    }
  }, [selected]);
  useEffect(() => {
    if (!gps) return;
    const m = map.current!;
    if (!navigator.geolocation) {
      setGps(false);
      setNotice("GPS unavailable. Use HTTPS or localhost.");
      return;
    }
    setNotice("Waiting for device location…");
    const layer = L.layerGroup().addTo(m);
    let active = true;
    const accuracyRenderer = L.svg();
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!active) return;
        const p: L.LatLngTuple = [coords.latitude, coords.longitude];
        layer.clearLayers();
        setAccuracy(Math.round(coords.accuracy));
        locate([coords.longitude, coords.latitude]);
        L.circle(p, {
          radius: coords.accuracy,
          interactive: false,
          className: "privateLocation",
          renderer: accuracyRenderer,
          weight: 1,
          fillOpacity: 0.11,
          color: "#2868ed",
        }).addTo(layer);
        L.marker(p, {
          interactive: false,
          keyboard: false,
          zIndexOffset: 1200,
          icon: L.divIcon({ className: "gpspoint", iconSize: [18, 18] }),
        }).addTo(layer);
        // Adding a marker never changes the tile viewport. Off-screen fixes
        // must wait for the external tile layer cleanup before moving the map.
        if (!priorView.current && !m.getBounds().pad(-0.05).contains(p)) {
          priorView.current = { center: m.getCenter(), zoom: m.getZoom() };
          setPrivateView(true);
        }
        setNotice(
          points.some((c) => m.distance(c, p) < 5000)
            ? ""
            : "No displayed reports within 5 km. Coverage may be absent.",
        );
      },
      () => {
        if (active) {
          active = false;
          setGps(false);
          setNotice(
            "Location unavailable. Check browser permissions and retry.",
          );
        }
      },
      { enableHighAccuracy: true, timeout: 16000, maximumAge: 0 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
      layer.remove();
      accuracyRenderer.remove();
      setAccuracy(0);
      locate(null);
    };
  }, [gps, reset, points]);
  useEffect(() => {
    if (!gps || !device || !privateView) return;
    const m = map.current!;
    m.stop().setView([device[1], device[0]], m.getZoom(), { animate: false });
  }, [gps, device, privateView]);
  const usedGPS = useRef(false);
  useEffect(() => {
    if (gps) usedGPS.current = true;
  }, [gps]);
  useEffect(() => {
    const args = new URLSearchParams(location.search);
    if (!city || args.get("city") !== city || !archiveLink) return;
    const layer = args.get("layer");
    if (
      layer === "areas" ||
      layer === "circles" ||
      layer === "grid" ||
      layer === "heat"
    )
      setStyle(layer);
    const pos = args.get("view")?.split(",").map(Number);
    if (
      pos?.length === 3 &&
      Math.abs(pos[0] - cities[city].lat) < 2 &&
      Math.abs(pos[1] - cities[city].lng) < 2 &&
      pos[2] >= 2 &&
      pos[2] <= 18
    )
      map.current?.setView([pos[0], pos[1]], pos[2], { animate: false });
  }, []);
  async function copyView() {
    if (gps || usedGPS.current) {
      setNotice("Use Fit study area before sharing after GPS.");
      return;
    }
    const m = map.current!,
      c = m.getCenter().wrap(),
      u = new URL(archiveLink);
    u.searchParams.set(
      "view",
      [c.lat.toFixed(4), c.lng.toFixed(4), m.getZoom()].join(","),
    );
    u.searchParams.set("layer", preferred);
    try {
      await navigator.clipboard.writeText(u.href);
      setNotice("Map link copied.");
    } catch {
      window.prompt("Copy the map link", u.href);
    }
  }
  function home() {
    focusRank("");
    usedGPS.current = false;
    setGps(false);
    setNotice("");
    select(null);
    setFocus((n) => n + 1);
  }
  useEffect(() => {
    setGps(false);
    setNotice("");
  }, [reset]);
  return (
    <>
      <div
        className="basemap"
        ref={el}
        aria-label="Map of aggregated reports"
      />
      {style === "areas" && !!summary.length && (
        <RankedLayer
          map={map}
          summary={summary}
          selected={rankArea}
          choose={focusRank}
          category={category}
        />
      )}
      {heatOK && (
        <React.Suspense
          fallback={
            <div role="status" className="mapnote">
              Loading hotspot analysis…
            </div>
          }
        >
          <Signals
            key={reset}
            typesFor={typesFor}
            combined={fine}
            selected={!!selected}
            clearSelection={() => select(null)}
            map={map}
            points={points}
            city={city}
            coarse={scaleFactor > 1}
            period={period}
            category={category}
            dx={dx}
            dy={dy}
            gps={gps ? device : null}
            accuracy={accuracy}
            heat={style === "heat"}
            activate={() => setStyle("heat")}
            stop={() => setGps(false)}
            place={
              scaleFactor > 1 ? () => scaleFactor + "× grid centre" : place
            }
            tiles={tiles && scaleFactor === 1}
          />
        </React.Suspense>
      )}
      <div className="mapbar">
        <div className="seg">
          {(["areas", "grid", "heat", "circles"] as const)
            .filter(
              (s) => (s !== "heat" || heatOK) && (s !== "areas" || showAreas),
            )
            .map((s) => (
              <button
                key={s}
                aria-pressed={style === s}
                onClick={() => {
                  focusRank("");
                  setStyle(s);
                }}
              >
                {s === "areas"
                  ? summary.length
                    ? "Districts"
                    : "Areas"
                  : s === "grid"
                    ? "Grid"
                    : s === "heat"
                      ? "Heat"
                      : "Circles"}
              </button>
            ))}
        </div>
        <button
          className="square"
          title="Map layers"
          aria-label="Map layers"
          onClick={() => setLayers(!layers)}
        >
          <Layers />
        </button>
        {areas.length > 0 && (
          <select
            className="find"
            aria-label="Go to neighbourhood"
            value={selected ? place(selected) : area}
            onChange={(e) => {
              const v = e.target.value;
              setArea(v);
              const place = areas.find((a) => a[0] === v);
              if (place) {
                select(null);
                setGps(false);
                setNotice("");
                map.current?.fitBounds(L.latLngBounds(place[2].flat()), {
                  padding: [40, 65],
                  maxZoom: 15,
                });
              } else home();
            }}
          >
            <option value="">{unitName(city)}</option>
            {areas
              .map((a) => a[0])
              .sort()
              .map((a) => (
                <option key={a}>{a}</option>
              ))}
          </select>
        )}
        {layers && (
          <div className="pop">
            <label>
              Base map
              <select
                aria-label="Base map"
                disabled={privateView}
                value={base}
                onChange={(e) => {
                  baseLayer(e.target.value);
                  setTiles(true);
                }}
              >
                <option>Street</option>
                <option value="Vector">OpenFreeMap vector</option>
                <option value="Terrain">Terrain · hillshade</option>
                <option value="Satellite">Satellite · NASA</option>
              </select>
            </label>
            {base === "Satellite" && (
              <small>
                Regional MODIS imagery · 15th of selected month or June for
                annual data. Cloud cover and gaps possible. Zoom out for
                context.
              </small>
            )}
            {archiveLink && (
              <button onClick={copyView}>Copy link with map centre</button>
            )}
            <label>
              <input
                type="checkbox"
                checked={tiles}
                disabled={privateView}
                onChange={() => setTiles(!tiles)}
              />{" "}
              Street tiles
            </label>
            {areas.length > 0 && style !== "areas" && (
              <label>
                <input
                  type="checkbox"
                  checked={outline}
                  onChange={() => setOutline(!outline)}
                />{" "}
                Area boundaries
              </label>
            )}
            <small>
              Map requests reveal the viewed area to the selected tile provider.
            </small>
          </div>
        )}
      </div>
      <div className="tools">
        <button
          aria-label="Toggle full screen"
          title="Full screen"
          onClick={() => {
            const a = el.current?.closest("article");
            if (document.fullscreenElement) document.exitFullscreen();
            else if (a?.requestFullscreen)
              a.requestFullscreen().catch(() =>
                setNotice("Full screen unavailable"),
              );
            else setNotice("Full screen unavailable");
          }}
        >
          ⛶
        </button>
        <button
          className="locateButton"
          title={
            gps
              ? "Stop locating and clear position"
              : "Show your location on this device"
          }
          aria-label={gps ? "Stop locating" : "Locate me"}
          aria-pressed={gps}
          onClick={() => {
            setNotice("");
            setGps(!gps);
          }}
        >
          <LocateFixed />
          <span>{gps ? "Stop" : "Locate me"}</span>
        </button>
        <button
          title="Fit study area"
          aria-label="Fit study area"
          onClick={home}
        >
          <Maximize />
        </button>
        <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}>
          <Plus />
        </button>
        <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}>
          <Minus />
        </button>
      </div>
      {(notice || gps) && (
        <div className="mapnote" role="status">
          {gps && accuracy > 0 && <b>GPS ±{accuracy} m · </b>}
          {privateView && gps && "Map tiles paused for privacy. "}
          {notice} <button onClick={home}>Recenter</button>
        </div>
      )}
      <div className="legend">
        {style === "areas" && summary.length ? (
          <>
            <b>
              {category} · {period}
            </b>
            <div>
              Lower <span className="ramp" /> Higher
            </div>
            <small>
              {rankArea
                ? rankArea +
                  " · " +
                  fmt(summary.find((a) => a.area[0] === rankArea)?.total || 0)
                : "Select an area for counts"}
            </small>
          </>
        ) : style === "areas" ? (
          <>
            <b>Mapped reports by area · quintiles</b>
            <div>
              Lower{" "}
              {["#31999a", "#7ac6b8", "#f3bb63", "#e97142", "#be3b40"].map(
                (c) => (
                  <i key={c} style={{ background: c }} />
                ),
              )}{" "}
              Higher
            </div>
            <small>Grey · unassigned or no cells</small>
          </>
        ) : style === "heat" ? (
          <>
            <b>
              Relative intensity ·{" "}
              {city && cities[city].country === "India"
                ? "log scale"
                : "smoothed"}
            </b>
            <div>
              Low <span className="ramp" /> Peak
            </div>
            <small>Yellow · local maximum &nbsp; Purple · Gi* q ≤ .05</small>
          </>
        ) : (
          <>
            <b>
              {mode === "Compare"
                ? "Count change"
                : mode === "Cluster lab" && report
                  ? "Cluster ID · grey = noise"
                  : "Reports per cell"}
            </b>
            <div>
              {mode === "Compare" ? (
                ["Fewer", "Same", "More", "No pair"].map((v, i) => (
                  <span key={v}>
                    <i
                      style={{
                        background: [
                          "#037e8a",
                          "#7555af",
                          "#c43c4e",
                          "#8c98a2",
                        ][i],
                      }}
                    />
                    {v}
                  </span>
                ))
              ) : mode === "Cluster lab" && report ? (
                <span>{report.zones.length} zones · numbered centres</span>
              ) : (
                classes.map((v, i) => (
                  <button
                    key={v}
                    className="band"
                    aria-pressed={band === i}
                    title="Toggle report count range"
                    onClick={() => chooseBand(band === i ? -1 : i)}
                  >
                    <i style={{ background: colors[i] }} />
                    {v}
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>
      {failed && <div className="offline">Street tiles unavailable</div>}
      <div className="coords">
        {privateView ? "Private view" : position} · Z{zoom}
      </div>
    </>
  );
}

import { heatLayer } from "./heat";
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
import { Cell, City, cities, fmt, key, Result } from "./data";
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
type Area = [string, L.LatLngTuple, L.LatLngTuple[][]];
type Props = {
  city: City | null;
  mode: string;
  points: Cell[];
  previous: Cell[];
  selected: Cell | null;
  select: (p: Cell | null) => void;
  dark: boolean;
  report?: Result;
  reset: number;
  local: boolean;
};
export default function AtlasMap({
  city,
  mode,
  points,
  previous,
  selected,
  select,
  dark,
  report,
  reset,
  local,
}: Props) {
  const el = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const [tiles, setTiles] = useState(true),
    [outline, setOutline] = useState(true),
    [areas, setAreas] = useState<Area[]>([]),
    [failed, setFailed] = useState(false);
  const [gps, setGps] = useState(false),
    [notice, setNotice] = useState(""),
    [layers, setLayers] = useState(false),
    [zoom, setZoom] = useState(11),
    [preferred, setStyle] = useState<"circles" | "grid" | "heat">("circles");
  const heatOK =
    mode === "Atlas" &&
    points.length > 0 &&
    points.length <= 10000 &&
    points.every(
      (p) =>
        Math.abs(p.lat - points[0].lat) <= 1 &&
        Math.abs(p.lng - points[0].lng) <= 1,
    );
  const style = preferred === "heat" && !heatOK ? "circles" : preferred;
  const [position, setPosition] = useState(""),
    [accuracy, setAccuracy] = useState(0);
  const [area, setArea] = useState("");
  const [focus, setFocus] = useState(0);
  useEffect(() => {
    const m = (map.current = L.map(el.current!, {
      zoomSnap: 0.25,
      preferCanvas: true,
      zoomControl: false,
      minZoom: 2,
      maxZoom: 18,
      attributionControl: false,
    }).setView([41.87, -87.68], 11));
    L.control.attribution({ prefix: false }).addTo(m);
    function moved() {
      const c = m.getCenter();
      setZoom(m.getZoom());
      setPosition(c.lat.toFixed(3) + " / " + c.lng.toFixed(3));
    }
    m.on("moveend", moved);
    moved();
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(el.current!);
    fetch("/data/areas.json")
      .then((r) => r.json())
      .then(setAreas)
      .catch(() => {});
    return () => {
      obs.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current!;
    setFailed(false);
    if (!tiles) return;
    const layer = L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/" +
        (dark ? "dark_all" : "light_all") +
        "/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
        maxZoom: 18,
        subdomains: "abcd",
      },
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
  }, [tiles, dark]);
  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    if (city === "chi" && outline)
      for (const [name, p, rings] of areas) {
        for (const ring of rings)
          L.polygon(ring, {
            color: dark ? "#a6c4cf" : "#638498",
            opacity: 0.42,
            weight: 1,
            fillColor: "#458891",
            fillOpacity: failed || !tiles ? 0.1 : 0.02,
            interactive: false,
          }).addTo(layer);
        if (
          zoom >= 12 ||
          (zoom > 10 &&
            [
              "Rogers Park",
              "Austin",
              "Loop",
              "Beverly",
              "Hyde Park",
              "West Ridge",
              "Clearing",
              "South Shore",
              "Roseland",
              "South Deering",
              "Norwood Park",
              "Humboldt Park",
              "Lincoln Park",
            ].includes(name))
        )
          L.marker(p, {
            icon: L.divIcon({
              className: "areaName",
              html: name.replace(/[^a-zA-Z .-]/g, ""),
              iconSize: [100, 15],
            }),
            interactive: false,
          }).addTo(layer);
      }
    return () => {
      layer.remove();
    };
  }, [areas, city, outline, dark, zoom, failed, tiles]);
  useEffect(() => {
    const m = map.current!;
    setArea("");
    if (city) {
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
    const m = map.current!,
      layer = L.layerGroup().addTo(m);
    const old = new Map(previous.map((p) => [key(p), p.count]));
    const items = mode === "Cluster lab" && report ? report.points : points;
    const dx = city === "lon" ? 0.005 : city === "sf" ? 0.008 : 0.013,
      dy = city === "lon" ? 0.003 : city === "sf" ? 0.006 : 0.01;
    if (style === "heat") heatLayer(points, dx, dy, layer);
    const byCount = [...items].sort((a, b) => a.count - b.count);
    for (const p of byCount) {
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
      const active = selected && key(selected) === key(p);
      const props = {
        color: active ? "#152943" : dark ? "#1b2733" : "#ffffff",
        weight: active ? 3 : 1,
        opacity: 0.85,
        fillColor: color,
        fillOpacity: active ? 1 : style === "grid" ? 0.57 : 0.79,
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
        style === "grid"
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
        .on("click", () => select(p))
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
  }, [points, previous, mode, selected, style, zoom, report, dark, city]);
  useEffect(() => {
    if (selected) {
      map.current!.panTo(selected, { animate: false });
    }
  }, [selected]);
  useEffect(() => {
    if (!gps) return;
    const m = map.current!,
      layer = L.layerGroup().addTo(m);
    if (!navigator.geolocation) {
      setGps(false);
      setNotice("GPS unavailable. Use HTTPS or localhost.");
      return;
    }
    setNotice("Waiting for device location…");
    let active = true,
      first = true;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!active) return;
        const p: L.LatLngTuple = [coords.latitude, coords.longitude];
        layer.clearLayers();
        setAccuracy(Math.round(coords.accuracy));
        L.circle(p, {
          radius: coords.accuracy,
          weight: 1,
          fillOpacity: 0.11,
          color: "#2868ed",
        }).addTo(layer);
        L.marker(p, {
          icon: L.divIcon({ className: "gpspoint", iconSize: [18, 18] }),
        }).addTo(layer);
        m.setView(p, first ? 14 : m.getZoom());
        first = false;
        setNotice(
          points.some((c) => m.distance(c, p) < 5000)
            ? ""
            : "No displayed reports within 5 km. Coverage may be absent.",
        );
      },
      () => {
        if (active) {
          setGps(false);
          setNotice(
            "Location unavailable. Check browser permissions and retry.",
          );
        }
      },
      { enableHighAccuracy: true, timeout: 16000, maximumAge: 5000 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
      layer.remove();
      setAccuracy(0);
    };
  }, [gps, reset, points]);
  function home() {
    setGps(false);
    setNotice("");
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
      <div className="mapbar">
        <div className="seg">
          {(["circles", "grid", "heat"] as const)
            .filter((s) => s !== "heat" || heatOK)
            .map((s) => (
              <button
                key={s}
                aria-pressed={style === s}
                onClick={() => setStyle(s)}
              >
                {s === "grid" ? "Grid" : s === "heat" ? "Heat" : "Circles"}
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
        {city === "chi" && (
          <select
            className="find"
            aria-label="Go to Chicago community"
            value={area}
            onChange={(e) => {
              const v = e.target.value;
              setArea(v);
              const place = areas.find((a) => a[0] === v);
              if (place) {
                select(null);
                setGps(false);
                setNotice("");
                map.current?.setView(place[1], 13);
              } else home();
            }}
          >
            <option value="">Find community</option>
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
              <input
                type="checkbox"
                checked={tiles}
                onChange={() => setTiles(!tiles)}
              />{" "}
              Street tiles
            </label>
            {city === "chi" && (
              <label>
                <input
                  type="checkbox"
                  checked={outline}
                  onChange={() => setOutline(!outline)}
                />{" "}
                Community areas
              </label>
            )}
            <small>
              Street tiles from CARTO reveal the viewed area to the tile
              provider.
            </small>
          </div>
        )}
      </div>
      <div className="tools">
        <button
          title="Follow my live location"
          aria-label="Follow my live location"
          aria-pressed={gps}
          onClick={() => {
            setNotice("");
            setGps(!gps);
          }}
        >
          <LocateFixed />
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
          {notice} <button onClick={home}>Recenter</button>
        </div>
      )}
      <div className="legend">
        {style === "heat" ? (
          <>
            <b>Relative intensity · smoothed</b>
            <div>
              Low <span className="ramp" /> Peak
            </div>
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
                  <span key={v}>
                    <i style={{ background: colors[i] }} />
                    {v}
                  </span>
                ))
              )}
            </div>
          </>
        )}
      </div>
      {failed && <div className="offline">Basemap offline · grid only</div>}
      <div className="coords">
        {position} · Z{zoom}
      </div>
    </>
  );
}

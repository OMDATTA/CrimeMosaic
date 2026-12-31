import L from "leaflet";
import { useState, useEffect, useRef } from "react";
import { save } from "./data";
import locations from "./locations.json";
import { districtCities, DistrictCity } from "./Districts";
export const pins = Object.entries(locations).map(
  ([code, [name, iso, y, x, alias]]) => ({
    code,
    name: String(name),
    iso: String(iso),
    alias: String(alias),
    center: [+x, +y] as [number, number],
  }),
);
type Place = [string, number, number, string, number];
type Directory = Record<string, Place[]>;
let cache: Directory | undefined;
async function directory() {
  if (cache) return cache;
  const r = await fetch("/localities.txt");
  if (!r.ok) throw Error();
  const bytes = Uint8Array.from(atob(await r.text()), (s) => s.charCodeAt(0));
  const d: Directory = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
  cache = d;
  return d;
}
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function Locator({
  place,
  close,
  open,
  dark,
}: {
  place: { name: string; code: string; center: [number, number] };
  close: () => void;
  open: (id: DistrictCity) => void;
  dark: boolean;
}) {
  const box = useRef<HTMLDivElement>(null),
    el = useRef<HTMLDialogElement>(null),
    map = useRef<L.Map | null>(null);
  const [rows, set] = useState<Place[]>(),
    [error, fail] = useState(false),
    [q, search] = useState(""),
    [current, pick] = useState<Place>(),
    [tiles, unavailable] = useState(false);
  const pin = pins.find((p) => p.code === place.code);
  const selected = place.code as DistrictCity;
  const shown =
    rows?.filter(([name]) => fold(name).includes(fold(q.trim()))) || [];
  useEffect(() => {
    el.current!.showModal();
    let live = true;
    directory()
      .then((d) => {
        if (live) set(d[place.code] || []);
      })
      .catch(() => {
        if (live) fail(true);
      });
    const m = (map.current = L.map(box.current!).setView(
      [place.center[1], place.center[0]],
      pin ? 12 : 5,
    ));
    L.tileLayer(
      "https://{s}.basemaps.cartocdn.com/" +
        (dark ? "dark_all" : "light_all") +
        "/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>',
      },
    )
      .on("tileerror", () => {
        if (live) unavailable(true);
      })
      .addTo(m);
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => {
      live = false;
      resize.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current!;
    const layer = L.layerGroup().addTo(m);
    for (const p of shown) {
      const label = document.createElement("span");
      label.textContent = p[0];
      L.circleMarker([p[1], p[2]], {
        radius: p === current ? 9 : 5,
        color: dark ? "#122b40" : "white",
        weight: 1.5,
        fillColor: p === current ? "#e37623" : "#008987",
        fillOpacity: 0.94,
      })
        .bindTooltip(label, {
          permanent: p === current,
          direction: "top",
          offset: [0, -8],
        })
        .on("click", () => pick(p))
        .addTo(layer);
    }
    if (current) m.setView([current[1], current[2]], 15, { animate: false });
    else if (shown.length)
      m.fitBounds(
        shown.map((p) => [p[1], p[2]] as [number, number]),
        { padding: [24, 24], maxZoom: 14, animate: false },
      );
    return () => {
      layer.remove();
    };
  }, [rows, q, current]);
  return (
    <dialog
      className="locator"
      ref={el}
      onCancel={close}
      aria-label="Neighbourhood explorer"
    >
      <section>
        <div className="line">
          <small>LOCAL GEOGRAPHY</small>
          <button onClick={close}>Close ×</button>
        </div>
        <h2>{place.name}</h2>
        <p>
          {pin
            ? "Nearby named places can cross city boundaries."
            : "Selected settlements and localities."}{" "}
          Pins show locations only.
        </p>
        {districtCities[selected] && (
          <button className="primary full" onClick={() => open(selected)}>
            Open {place.name} district reports →
          </button>
        )}
        <input
          type="search"
          aria-label="Filter localities"
          placeholder="Find a neighbourhood or place"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            pick(undefined);
          }}
        />
        <div aria-live="polite">
          {error
            ? "Directory unavailable. Reopen to retry."
            : !rows
              ? "Loading places…"
              : !rows.length
                ? "No local entries in this extract."
                : shown.length + " of " + rows.length + " places"}
        </div>
        <div className="placeRows">
          {shown.map((p) => (
            <button
              key={p[4]}
              aria-pressed={p === current}
              onClick={() => pick(p)}
            >
              {p[0]}
              <small>{p[3]}</small>
            </button>
          ))}
        </div>
        <div className="line">
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
            GeoNames · CC BY 4.0
          </a>
          <button
            disabled={!shown.length}
            onClick={() =>
              save(
                place.code + "-places.geojson",
                JSON.stringify({
                  type: "FeatureCollection",
                  source: "GeoNames CC BY 4.0",
                  features: shown.map(([name, y, x, kind, id]) => ({
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [x, y] },
                    properties: { name, kind, id },
                  })),
                }),
              )
            }
          >
            GeoJSON ↓
          </button>
        </div>
      </section>
      <div className="placePanel">
        <div ref={box} className="placeMap" />
        <div className="placeCaption">
          {current ? (
            <>
              <a
                href={"https://www.geonames.org/" + current[4]}
                target="_blank"
                rel="noreferrer"
              >
                {current[0]} ↗
              </a>{" "}
              · {current[1]}, {current[2]}{" "}
              <button onClick={() => pick(undefined)}>Fit results</button>
            </>
          ) : (
            "Select a pin or a name to zoom"
          )}
          {tiles && <small>Some base tiles unavailable</small>}
        </div>
      </div>
    </dialog>
  );
}

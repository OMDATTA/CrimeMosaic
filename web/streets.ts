import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import type { Geometry } from "geojson";
import type { Row } from "./Locator";
let template = "";
const tiles = new Map<string, Row[]>();
export async function streetsAt(
  lat: number,
  lng: number,
  signal: AbortSignal,
  places = false,
) {
  if (!template) {
    const r = await fetch("https://tiles.openfreemap.org/planet", { signal });
    if (!r.ok) throw Error();
    const u = (await r.json()).tiles[0];
    if (!u?.startsWith("https://tiles.openfreemap.org/planet/")) throw Error();
    template = u;
  }
  const z = places ? 11 : 14,
    n = 2 ** z,
    x = Math.floor(((lng + 180) / 360) * n),
    y = Math.floor(
      ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n,
    );
  const url = template
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
  const key = places ? url + "#" + lat + "," + lng : url;
  if (tiles.has(key)) return tiles.get(key)!;
  const r = await fetch(url, { signal });
  if (!r.ok) throw Error();
  const { layers } = new VectorTile(
    new Pbf(new Uint8Array(await r.arrayBuffer())),
  );
  const layer = places ? layers.place : layers.transportation_name;
  const names = new Map<string, Row>();
  for (let i = 0; i < (layer?.length || 0); i++) {
    const f = layer.feature(i);
    const label = String(f.properties.name || f.properties["name:en"] || "");
    if (!label) continue;
    if (places) {
      if (
        f.type !== 1 ||
        ![
          "suburb",
          "quarter",
          "neighbourhood",
          "neighborhood",
          "borough",
          "village",
          "hamlet",
          "town",
          "locality",
        ].includes(String(f.properties.class))
      )
        continue;
      const geom = f.toGeoJSON(x, y, z).geometry;
      if (geom.type !== "Point") continue;
      const [lon, a] = geom.coordinates;
      if (
        Math.hypot(a - lat, (lon - lng) * Math.cos((lat * Math.PI) / 180)) <
        0.14
      )
        names.set(label, { name: label, lat: a, lng: lon, kind: "Locality" });
      continue;
    }
    if (f.type !== 2) continue;
    const g = f.toGeoJSON(x, y, z).geometry;
    if (g.type !== "LineString" && g.type !== "MultiLineString") continue;
    const lines = g.type === "LineString" ? [g.coordinates] : g.coordinates;
    const old = names.get(label);
    if (old?.geometry?.type === "MultiLineString") {
      old.geometry.coordinates.push(...lines);
      continue;
    }
    const [lon, a] = lines[0][0];
    const geometry: Geometry = { type: "MultiLineString", coordinates: lines };
    names.set(label, {
      name: label,
      lat: a,
      lng: lon,
      kind: "Street",
      geometry,
    });
  }
  const rows = Array.from(names.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  if (tiles.size >= 12) tiles.delete(tiles.keys().next().value!);
  tiles.set(key, rows);
  return rows;
}

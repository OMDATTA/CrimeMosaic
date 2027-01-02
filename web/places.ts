import { inside } from "./resolution.mjs";
import { useEffect, useState, useMemo } from "react";
import { Cell, City, key, hasOutlines } from "./data";
import type { LatLngTuple } from "leaflet";
export type Area = [string, LatLngTuple, LatLngTuple[][]];
export function contains([, , rings]: Area, p: Cell) {
  return inside(rings, p.lat, p.lng);
}
const empty: Area[] = [];
export function useAreas(city: City | null, points: Cell[]) {
  const [failed, fail] = useState<City | null>(null);
  const [data, set] = useState<{ city: City; areas: Area[] }>();
  useEffect(() => {
    if (!city || !hasOutlines(city)) return;
    const ctrl = new AbortController();
    fetch("/data/" + (city === "chi" ? "" : city + "-") + "areas.json", {
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((areas) => {
        if (!Array.isArray(areas) || !areas.length) throw Error();
        set({ city, areas });
        fail(null);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(city);
      });
    return () => ctrl.abort();
  }, [city]);
  const areas = data && data.city === city ? data.areas : empty;
  return useMemo(() => {
    const index = new Map<string, string>(),
      groups = new Map<string, Cell[]>();
    for (const p of points) {
      const name = areas.find((a) => contains(a, p))?.[0];
      if (!name) continue;
      index.set(key(p), name);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)!.push(p);
    }
    const ranked = [...groups]
      .map(([name, cells]) => ({
        name,
        cells,
        count: cells.reduce((n, p) => n + p.count, 0),
      }))
      .sort((a, b) => b.count - a.count);
    return {
      unavailable: !!city && failed === city,
      areas,
      ranked,
      place: (p: Cell) =>
        index.get(key(p)) || areas.find((a) => contains(a, p))?.[0] || "",
    };
  }, [points, areas, failed, city]);
}
export function polygon(p: Cell, dx: number, dy: number) {
  const w = p.lng - dx / 2,
    e = p.lng + dx / 2,
    n = p.lat + dy / 2,
    s = p.lat - dy / 2;
  return {
    type: "Polygon",
    coordinates: [
      [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
      ],
    ],
  };
}

const fir = (name: string, lat: number, lng: number) => ({
  name,
  lat,
  lng,
  zoom: 13,
  country: "India",
  link: "https://www.kaggle.com/datasets/vanshangaria/fir-details-karnataka-police",
  source: "Karnataka FIR sample · Vansh Angaria",
  scope:
    "Karnataka · 2022–23 · partial geocoded FIR rows. Includes accidents and non-crime reports. Repeated locations filtered.",
});
const uk = (name: string, lat: number, lng: number) => ({
  name,
  lat,
  lng,
  zoom: 14,
  country: "United Kingdom",
  link: "https://data.police.uk/docs/method/crime-street/",
  source: "Police.uk · Open Government Licence",
  scope:
    "One mile around the city centre · approximate street locations · includes anti-social behaviour",
});
export const cities = {
  blr: fir("Bengaluru", 12.97, 77.59),
  mys: fir("Mysuru", 12.31, 76.65),
  mng: fir("Mangaluru", 12.88, 74.85),
  hub: fir("Hubballi–Dharwad", 15.4, 75.07),
  bel: fir("Belagavi", 15.85, 74.5),
  kal: fir("Kalaburagi", 17.33, 76.83),
  bir: uk("Birmingham", 52.48, -1.9),
  lee: uk("Leeds", 53.8, -1.55),
  bri: uk("Bristol", 51.45, -2.59),
  car: uk("Cardiff", 51.48, -3.18),
  ny: {
    name: "New York City",
    lat: 40.72,
    lng: -73.97,
    zoom: 11,
    country: "United States",
    source: "NYPD · Historic complaints",
    link: "https://data.cityofnewyork.us/d/qgea-i56i",
    scope: "New York · geocoded complaints by occurrence start date",
  },
  la: {
    name: "Los Angeles",
    lat: 34.05,
    lng: -118.27,
    zoom: 11,
    country: "United States",
    source: "LAPD · Crime data from 2020",
    link: "https://data.lacity.org/d/2nrs-mtv8",
    scope:
      "California · recorded offences by occurrence date, approximate coordinates",
  },
  mtl: {
    name: "Montréal",
    country: "Canada",
    zoom: 11,
    lat: 45.53,
    lng: -73.7,
    link: "https://donnees.montreal.ca/dataset/actes-criminels",
    source: "Ville de Montréal · SPVM",
    scope:
      "Selected recorded offences • CC BY 4.0 • geolocated rows only, not official totals",
  },
  ba: {
    name: "Buenos Aires",
    country: "Argentina",
    zoom: 12,
    lat: -34.61,
    lng: -58.43,
    link: "https://data.buenosaires.gob.ar/dataset/delitos/resource/49f58c2e-21d7-4766-84e0-4bb753d28478",
    source: "Buenos Aires Data · Delitos 2024",
    scope:
      "Selected offences in the autonomous city • CC BY • rows, not the cantidad field",
  },
  chi: {
    name: "Chicago",
    country: "United States",
    zoom: 11,
    lat: 41.86,
    lng: -87.68,
    link: "https://data.cityofchicago.org/d/ijzp-q8t2",
    source: "Chicago Police Department",
    scope: "Chicago city reports • coordinates generalized by the source",
  },
  sf: {
    name: "San Francisco",
    country: "United States",
    zoom: 12,
    lat: 37.764,
    lng: -122.432,
    link: "https://data.sfgov.org/d/wg3w-h783",
    source: "DataSF • Police incident reports",
    scope:
      "San Francisco • includes non-criminal records and multiple categories per incident",
  },
  lon: {
    name: "Central London",
    country: "United Kingdom",
    zoom: 14,
    lat: 51.507,
    lng: -0.12,
    link: "https://data.police.uk/docs/method/crime-street/",
    source: "Police.uk • Open Government Licence",
    scope:
      "One-mile search around 51.507, −0.120 • approximate street locations",
  },
};
export type City = keyof typeof cities;
export const cityPeriod = (id: City) =>
  cities[id].country === "India"
    ? "2022–2023"
    : id === "chi"
      ? "Jan–Jun 2024"
      : "May–Jun 2024";
export const hasOutlines = (id: City) => Object.hasOwn(cities, id);
export const unitName = (id: City | null) =>
  id && ["bel", "kal", "hub", "mng", "mys"].includes(id)
    ? "Taluks"
    : id && ["bir", "car", "lee", "blr"].includes(id)
      ? "Wards"
      : "Areas";
export type Row = [string, number, number, string, number];
export type Data = {
  rows: Row[];
  hints?: Record<string, string>;
  dy: number;
  dx: number;
  excluded: number;
  conflicts?: number;
  missingIds?: number;
  duplicates?: number;
  outsideYear?: number;
};
export type Cell = { lat: number; lng: number; count: number; label?: number };
export type Zone = Cell & {
  id: number;
  cells: number;
  metres?: number;
  prior?: Cell;
  bearing?: number;
};
export type Result = {
  effective_k: number | null;
  coverage: number;
  sample_size: number;
  zones: Zone[];
  points: Cell[];
  noise: number;
  silhouette: number | null;
  ms: number;
  unmatched_previous: number;
};
export type Report = { dbscan: Result; kmeans: Result };
export const fmt = (n: number) => n.toLocaleString("en-US");
export const period = (s: string): string =>
  s.includes("..")
    ? s.split("..").map(period).join(" – ")
    : s.length === 4
      ? s
      : s
        ? new Date(s + "-01T12:00:00Z").toLocaleDateString("en-GB", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        : "—";
export function offset(m: string, delta: number) {
  if (m.includes("..")) return "";
  if (m.length === 4) return String(Number(m) + delta);
  const d = new Date(m + "-01T00:00Z");
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}
export const key = (p: Cell) => p.lat + "," + p.lng;
export function grid(d: Data, month: string, cat: string) {
  const cells = new Map<string, Cell>();
  for (const [m, i, j, name, n] of d.rows) {
    if (m !== month || (cat && name !== cat)) continue;
    const id = i + ":" + j;
    let p = cells.get(id);
    if (!p) {
      p = {
        lat: +((i + 0.5) * d.dy).toFixed(6),
        lng: +((j + 0.5) * d.dx).toFixed(6),
        count: 0,
      };
      cells.set(id, p);
    }
    p.count += n;
  }
  return Array.from(cells.values())
    .filter((p) => p.count >= 5)
    .sort((a, b) => b.count - a.count);
}
export async function archive<T = Data>(
  city: City | "india" | "regions" | "series",
): Promise<T> {
  const res = await fetch("/data/" + city + ".txt");
  if (!res.ok) throw Error("Archive unavailable");
  const bytes = Uint8Array.from(atob(await res.text()), (s) => s.charCodeAt(0));
  return new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
export function save(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], {
      type: name.endsWith(".csv") ? "text/csv" : "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function change(a: number, b: number) {
  return b ? (a > b ? "+" : "") + ((a / b - 1) * 100).toFixed(1) + "%" : "—";
}

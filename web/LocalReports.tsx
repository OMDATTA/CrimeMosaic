import Papa from "papaparse";
import { useState } from "react";
import { Data, Row, fmt } from "./data";

export const tokyo = {
  lat: 35.69,
  lng: 139.7,
  name: "Tokyo · local",
  source: "Local neighbourhood table",
  link: "https://www.keishicho.metro.tokyo.lg.jp/about_mpd/jokyo_tokei/jokyo/ninchikensu.html",
  scope:
    "Annual neighbourhood totals grouped by representative centre. Distance refers to centres only. These are not incident coordinates. Source and reuse rights unverified.",
};
export type Tokyo = Data & { names: Map<string, string> };
type Summary = {
  name: string;
  note: string;
  values: Map<string, number>;
  data?: Tokyo;
};
function number(s: string) {
  if (!/^\d+(,\d{3})*$/.test(s.trim())) throw Error("Invalid count");
  return Number(s.replaceAll(",", ""));
}
const names = ["Serious offences", "Assault", "Burglary", "Theft", "Other"];
async function parse(
  file: File,
  stations: Map<string, string>,
): Promise<Summary> {
  if (file.size > 20000000) throw Error("Limit 20 MB per file");
  const b = await file.arrayBuffer();
  let text = new TextDecoder().decode(b);
  if (text.includes("�"))
    text = new TextDecoder("euc-kr", { fatal: true }).decode(b);
  const values = new Map<string, number>();
  const add = (k: string, n: number) => values.set(k, (values.get(k) || 0) + n);
  if (text.trimStart().startsWith("{")) {
    const geo = JSON.parse(text);
    if (
      geo.type !== "FeatureCollection" ||
      geo.features.length !== 1 ||
      geo.features[0].geometry.type !== "MultiPolygon"
    )
      throw Error("Expected one national multipolygon");
    return {
      name: file.name,
      note: "National outline only · no district or incident precision",
      values,
    };
  }
  if (text.includes("<osm ")) {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const bounds = doc.querySelector("bounds");
    if (!bounds || doc.querySelector("parsererror")) throw Error("Invalid OSM");
    for (const tag of doc.querySelectorAll('way > tag[k="highway"]'))
      add(tag.getAttribute("v") || "Unknown", 1);
    return {
      name: "OpenStreetMap contributors · ODbL",
      note:
        "Road segments only · " +
        ["minlat", "minlon", "maxlat", "maxlon"]
          .map((k) => bounds.getAttribute(k))
          .join(" / "),
      values,
    };
  }
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    delimiter: text.startsWith("S. No\t") ? "\t" : ",",
  });
  const [h, ...raw] = parsed.data;
  if (
    parsed.errors.length ||
    !raw.length ||
    raw.some((r) => r.length !== h.length)
  )
    throw Error("Malformed CSV");
  const rows = Array.from(
    new Map(raw.map((r) => [JSON.stringify(r), r])).values(),
  );
  const keys = new Set<string>();
  const unique = (...k: string[]) => {
    const id = JSON.stringify(k);
    if (keys.has(id)) throw Error("Conflicting keys");
    keys.add(id);
  };
  let name = file.name,
    note = "",
    data: Tokyo | undefined;
  if (
    h[0] === "year" &&
    h.slice(5, 13).join() ===
      "latitude,longitude,total_crimes,serious_crimes,assault_crimes,burglary_crimes,theft_crimes,other_crimes"
  ) {
    name = "Tokyo · annual reports";
    const mapped: Row[] = [],
      labels = new Map<string, string>();
    let excluded = 0;
    for (const r of rows) {
      const [year, ward, region, place, , lat, lng, total] = r;
      unique(year, ward, place);
      const counts = r.slice(8, 13).map(number);
      if (
        !/^20\d\d$/.test(year) ||
        counts.reduce((a, b) => a + b, 0) !== number(total)
      )
        throw Error("Year or totals mismatch");
      add(year, number(total));
      if (!(+lat >= 35.4 && +lat <= 35.95 && +lng >= 139.1 && +lng <= 140)) {
        excluded++;
        continue;
      }
      const i = Math.floor(+lat / 0.005),
        j = Math.floor(+lng / 0.006);
      const id = year + ":" + i + ":" + j;
      const station = stations.get(region + "|" + place);
      const label = region + " · " + place + (station ? " · " + station : "");
      labels.set(id, labels.has(id) ? labels.get(id) + " / " + label : label);
      counts.forEach((n, k) => {
        if (n) mapped.push([year, i, j, names[k], n]);
      });
    }
    if (!mapped.length) throw Error("No mapped rows");
    data = { rows: mapped, excluded, dy: 0.005, dx: 0.006, names: labels };
    note =
      fmt(excluded) +
      " rows without usable centres excluded from map. Totals below include all rows.";
  } else if (h[0] === "neighborhood_en" && h[7] === "rank") {
    for (const r of rows) {
      unique(r[2], r[1], r[7]);
      if (r[7] === "1") {
        stations.set(
          r[2] + "|" + r[1],
          r[4] + " · " + number(r[6]) + " min listed walk",
        );
        add(r[2], 1);
      }
    }
    note =
      "Nearest station per neighbourhood · load together with Tokyo crime data";
  } else if (h[0] === "년도별" && h[1] === "유형") {
    name = "Jeonbuk · occurrences only";
    for (const r of rows) {
      if (r[1] !== "발생") continue;
      unique(r[0]);
      const a = r.slice(4).map(number);
      if (a.reduce((x, y) => x + y) !== number(r[2]))
        throw Error("Totals mismatch");
      a.forEach((v, i) =>
        add(
          r[0] +
            " · " +
            ["Homicide", "Robbery", "Sexual violence", "Theft", "Violence"][i],
          v,
        ),
      );
    }
  } else if (h[0] === "County" && h[41] === "Total Incidents") {
    name = "New York · county hate incidents";
    for (const r of rows) {
      unique(...r.slice(0, 3));
      add(r.slice(0, 3).join(" · "), number(r[41]));
    }
  } else if (h[0] === "Month" && h[1] === "Incident Number") {
    name = "Austin · 2020 hate incidents";
    for (const r of rows) {
      unique(r[1]);
      add(r[0], 1);
    }
  } else if (h[0] === "State" && h[9]?.includes("quarter")) {
    name = "US · 2019 agency reports";
    for (const r of rows) {
      if (!r[0] || !r[2]) continue;
      for (let q = 1; q <= 4; q++)
        if (r[8 + q].trim()) add(r[0] + " · Q" + q, number(r[8 + q]));
    }
    note = "Agency sums only. Reporting coverage varies.";
  } else if (h[0] === "S. No" && h[3] === "2016") {
    name = "India · cybercrime";
    for (const r of rows) {
      if (!/^\d+$/.test(r[0])) continue;
      unique(r[2]);
      for (let i = 3; i <= 5; i++) add(r[2] + " · " + h[i], number(r[i]));
    }
  } else if (h[0] === "Report Number" && h[4] === "City") {
    name = "India · quarantined";
    note =
      "Unverified origin, mixed date formats and no coordinates. Excluded from counts and models.";
  } else throw Error("Unknown schema");
  return {
    name,
    note:
      fmt(rows.length) +
      " unique rows · " +
      (raw.length - rows.length) +
      " duplicates removed. " +
      note,
    values,
    data,
  };
}
export function LocalReports({ apply }: { apply: (data?: Tokyo) => void }) {
  const [tables, set] = useState<Summary[]>([]),
    [busy, loading] = useState(false),
    [term, search] = useState("");
  async function run(files: File[]) {
    loading(true);
    const list: Summary[] = [],
      stations = new Map<string, string>();
    for (const f of files.sort(
      (a, b) =>
        Number(b.name.includes("stations")) -
        Number(a.name.includes("stations")),
    )) {
      try {
        list.push(await parse(f, stations));
      } catch (e) {
        list.push({
          name: f.name,
          note: "Skipped · " + String(e),
          values: new Map(),
        });
      }
    }
    set(list);
    apply(list.find((t) => t.data)?.data);
    loading(false);
  }
  return (
    <details className="localReports">
      <summary>
        Local datasets{" "}
        {busy
          ? "· checking…"
          : tables.length
            ? "· " + tables.length + " files"
            : ""}
      </summary>
      <p>
        Choose the Tokyo crime and station files together or add regional
        tables. Files stay in this view. Reuse rights and provenance are
        unverified. Regional counts stay separate from GPS.
      </p>
      <input
        aria-label="Local datasets"
        type="file"
        multiple
        disabled={busy}
        accept=".csv,.geojson,.osm"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) void run(files);
          e.target.value = "";
        }}
      />
      {!!tables.length && (
        <>
          <button
            onClick={() => {
              set([]);
              apply();
            }}
          >
            Clear imports
          </button>
          <input
            placeholder="Filter areas or years"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </>
      )}
      {tables.map((t, i) => (
        <details key={i}>
          <summary>{t.name}</summary>
          <p>{t.note}</p>
          {Array.from(t.values)
            .filter(([k]) => k.toLowerCase().includes(term.toLowerCase()))
            .sort()
            .map(([k, n]) => (
              <div key={k}>
                {k} · {fmt(n)}
              </div>
            ))}
        </details>
      ))}
    </details>
  );
}

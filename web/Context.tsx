import { useState, useEffect } from "react";
import { archive, fmt, save } from "./data";
import provinces from "./provinces.json";
export const countriesInfo: Record<string, [string, string, number, number]> = {
  "356": ["India", "IND", 22, 79],
  "124": ["Canada", "CAN", 55, -105],
  "032": ["Argentina", "ARG", -35, -64],
  "840": ["United States", "USA", 39, -98],
  "826": ["United Kingdom", "GBR", 54, -2],
  "392": ["Japan", "JPN", 36, 138],
  "410": ["South Korea", "KOR", 36, 128],
  "276": ["Germany", "DEU", 51, 10],
  "724": ["Spain", "ESP", 40, -4],
  "250": ["France", "FRA", 46, 2],
};
const stories: Record<string, [string, string, string, [string, number][]]> = {
  IND: [
    "Delhi · Snatching reports through 23 Mar 2022",
    "The Indian Express",
    "https://indianexpress.com/article/cities/delhi/15-police-stations-report-most-snatching-cases-in-city-7839593/",
    [
      ["Shastri Park", 63],
      ["Nand Nagri", 41],
      ["Bhajanpura", 36],
      ["New Usmanpur", 29],
      ["Jyoti Nagar", 28],
    ],
  ],
  ESP: [
    "Barcelona · Recorded thefts",
    "Catalan News",
    "https://www.catalannews.com/society-science/item/crime-in-barcelona-drops-47-in-2024-reaching-lowest-theft-figures-in-a-decade",
    [
      ["2023", 100896],
      ["2024", 94517],
    ],
  ],
  FRA: [
    "Paris · Murders within city limits",
    "Europe 1",
    "https://www.europe1.fr/Police-Justice/le-bilan-en-trompe-loeil-de-la-lutte-contre-la-delinquance-a-paris-298303",
    [["2024", 34]],
  ],
  DEU: [
    "Berlin · Registered offences",
    "Berlin.de",
    "https://www.berlin.de/en/news/9550225-5559700-number-of-criminal-offences-increased-in.en.html",
    [["2024", 539049]],
  ],
  KOR: [
    "Seoul · Reported crimes",
    "The Korea Times",
    "https://www.koreatimes.co.kr/amp/southkorea/society/20240519/no-of-crimes-in-seoul-falls-yet-public-anxiety-rises-report",
    [
      ["2020", 296178],
      ["2022", 279507],
    ],
  ],
  JPN: [
    "Tokyo prefecture · Penal code offences",
    "Statistics Japan",
    "https://www.statistics-japan.jp/pages/2024/graphs/p08-c01.html",
    [
      ["2023", 89098],
      ["2024", 94752],
    ],
  ],
};
type Series = Record<string, number>;
type Data = Record<
  "canada" | "argentina" | "countries",
  Record<string, Series>
>;
function Chart({
  values,
  title,
  yearValue,
  update,
}: {
  values: Series;
  title: string;
  yearValue?: string;
  update?: (y: string) => void;
}) {
  const years = Object.keys(values);
  const [choice, set] = useState("");
  const year = yearValue ?? (choice in values ? choice : years.at(-1)!);
  return (
    <div className="series">
      <p>{title}</p>
      <div className="line">
        <strong>{values[year] == null ? "No data" : fmt(values[year])}</strong>
        <b>{year}</b>
      </div>
      <div className="seriesBars">
        {years.map((y) => (
          <button
            key={y}
            aria-pressed={year === y}
            title={y + " · " + values[y]}
            onClick={() => (update ? update(y) : set(y))}
          >
            <i
              style={{
                height: Math.max(
                  2,
                  (values[y] / Math.max(...Object.values(values), 1)) * 57,
                ),
              }}
            />
            {y.slice(2)}
          </button>
        ))}
      </div>
    </div>
  );
}
function Regional({ data, code }: { data: Data; code: "CAN" | "ARG" }) {
  const can = code === "CAN";
  const records = can ? data.canada : data.argentina;
  const [name, select] = useState(
    can ? "Toronto, Ontario" : "Rosario, Santa Fe",
  );
  const [year, set] = useState("2024");
  const [query, filter] = useState("");
  const parts = provinces[code];
  const levels = parts
    .map(([k]) => records[k]?.[year])
    .filter((n) => n != null)
    .sort((a, b) => a - b);
  return (
    <section>
      <div className="line">
        <h3>{can ? "Crime severity index" : "Intentional homicide victims"}</h3>
        <select
          aria-label="Province map year"
          value={year}
          onChange={(e) => set(e.target.value)}
        >
          {[...new Set(Object.values(records).flatMap(Object.keys))]
            .sort()
            .map((y) => (
              <option key={y}>{y}</option>
            ))}
        </select>
      </div>
      <svg
        className="province"
        viewBox={can ? "-144 -85 95 46" : "-77 20 28 38"}
        preserveAspectRatio="xMidYMid meet"
      >
        {parts.map(([k, path]) => {
          const v = records[k]?.[year];
          const label = k + " · " + (v ?? "No value");
          return (
            <path
              key={k}
              d={path}
              tabIndex={0}
              role="button"
              aria-label={label}
              aria-pressed={k === name}
              onClick={() => select(k)}
              onKeyDown={(e) => {
                if (e.key === "Enter") select(k);
              }}
              fill={
                v == null
                  ? "#98a2ad"
                  : ["#aae0d1", "#69c5ac", "#349895", "#196c7b", "#103e58"][
                      Math.floor((levels.indexOf(v) * 5) / levels.length)
                    ]
              }
            >
              <title>{label}</title>
            </path>
          );
        })}
      </svg>
      <p>
        Darker provinces have higher {can ? "index values" : "counts"} in {year}
        . Grey indicates missing data.
      </p>
      <input
        className="areaFilter"
        aria-label="Filter regional list"
        placeholder={
          can ? "Find a metro or province" : "Find a department or province"
        }
        value={query}
        onChange={(e) => {
          const q = e.target.value;
          filter(q);
          const match = Object.keys(records).find((k) =>
            k.toLowerCase().startsWith(q.toLowerCase()),
          );
          if (match && q) select(match);
        }}
      />
      <select
        aria-label="Region or metro"
        value={name}
        onChange={(e) => select(e.target.value)}
      >
        {Object.keys(records)
          .filter(
            (k) => k === name || k.toLowerCase().includes(query.toLowerCase()),
          )
          .sort()
          .map((k) => (
            <option key={k}>{k}</option>
          ))}
      </select>
      <Chart
        key={name}
        values={records[name]}
        yearValue={year}
        update={set}
        title={name + " · " + (can ? "severity index" : "victims")}
      />
      <a
        target="_blank"
        rel="noreferrer"
        href={
          can
            ? "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3510002601"
            : "https://www.argentina.gob.ar/seguridad/estadisticascriminales/bases-de-datos"
        }
      >
        {can ? "Statistics Canada · 35-10-0026-01" : "Argentina · SNIC"} ↗
      </a>
    </section>
  );
}
export function Context({ id }: { id: string }) {
  const [d, load] = useState<Data>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    archive<Data>("series")
      .then(load)
      .catch(() => fail(true));
  }, []);
  const [name, code] = countriesInfo[id],
    story = stories[code];
  if (!d)
    return (
      <p>
        {failed
          ? "Records unavailable. Reload to try again."
          : "Loading series…"}
      </p>
    );
  return (
    <div className="context">
      {(code === "CAN" || code === "ARG") && <Regional data={d} code={code} />}
      <section>
        <small>National series · {name}</small>
        <Chart
          values={d.countries[code]}
          title="Intentional homicides per 100,000 people"
        />
        <div className="line">
          <a
            href="https://data.worldbank.org/indicator/VC.IHR.PSRC.P5"
            target="_blank"
            rel="noreferrer"
          >
            World Bank · UNODC ↗
          </a>
          <button
            className="text"
            onClick={() =>
              save(
                code + ".csv",
                [
                  "year,homicides_per_100k",
                  ...Object.entries(d.countries[code]).map((r) => r.join(",")),
                ].join("\n"),
              )
            }
          >
            CSV ↓
          </button>
        </div>
      </section>
      {story && (
        <section>
          <small>Local reporting</small>
          <h3>{story[0]}</h3>
          {story[3].map(([label, value]) => (
            <div key={label} className="line">
              <span>{label}</span>
              <b>{fmt(value)}</b>
            </div>
          ))}
          <a href={story[2]} target="_blank" rel="noreferrer">
            {story[1]} ↗
          </a>
          <p>
            Published totals only. Definitions vary by source. These figures
            never enter the heatmap.
          </p>
        </section>
      )}
    </div>
  );
}

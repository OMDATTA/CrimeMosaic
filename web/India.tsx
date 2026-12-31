import { Profile, indiaState } from "./CrimeFinder";
import Regions from "./Regions";
import { useEffect, useState, useMemo } from "react";
import { Download, ChevronRight } from "lucide-react";
import { archive, fmt, save, cities, City } from "./data";
type Entry = [string, string, string, string, ...number[]];
type IndiaData = { rows: Entry[]; fields: string[] };
const years = ["2017", "2018", "2019", "2020", "2021", "2022"];
const tile: Record<string, string> = {
  "Andaman And Nicobar Islands": "AN 9 9",
  "Andhra Pradesh": "AP 5 8",
  "Arunachal Pradesh": "AR 11 3",
  Assam: "AS 10 4",
  Bihar: "BR 7 4",
  Chandigarh: "CH 3 3",
  Chhattisgarh: "CG 5 6",
  Delhi: "DL 4 4",
  Goa: "GA 2 8",
  Gujarat: "GJ 1 5",
  Haryana: "HR 3 4",
  "Himachal Pradesh": "HP 4 2",
  "Jammu And Kashmir": "JK 3 1",
  Jharkhand: "JH 7 5",
  Karnataka: "KA 3 8",
  Kerala: "KL 3 9",
  Ladakh: "LA 4 1",
  Lakshadweep: "LD 1 9",
  "Madhya Pradesh": "MP 4 5",
  Maharashtra: "MH 3 6",
  Manipur: "MN 11 5",
  Meghalaya: "ML 9 5",
  Mizoram: "MZ 10 6",
  Nagaland: "NL 11 4",
  Odisha: "OD 6 6",
  Puducherry: "PY 5 9",
  Punjab: "PB 2 3",
  Rajasthan: "RJ 2 4",
  Sikkim: "SK 8 3",
  "Tamil Nadu": "TN 4 9",
  Telangana: "TS 4 7",
  "The Dadra And Nagar Haveli And Daman And Diu": "DH 1 6",
  Tripura: "TR 9 6",
  "Uttar Pradesh": "UP 5 4",
  Uttarakhand: "UK 5 3",
  "West Bengal": "WB 8 5",
};
const colors = ["#94d9ff", "#35bdca", "#ffdc66", "#fc873e", "#d72543"];
const readable = (s: string) =>
  s
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace("Pocso", "POCSO")
    .replace("Ipc", "IPC");
export default function India({
  initialField = 0,
  initial,
  sample,
  busy,
  error,
}: {
  initialField?: number;
  initial?: { state: string; district: string };
  sample: (id: City) => void;
  busy: string;
  error: string;
}) {
  const [mapMode, setMap] = useState(true);
  const [d, set] = useState<IndiaData | null>(null),
    [failed, fail] = useState(false),
    [y, year] = useState("2022"),
    [field, choose] = useState(initialField),
    [s, state] = useState(indiaState(initial?.state || "")),
    [district, pick] = useState(initial?.district || ""),
    [filter, search] = useState("");
  useEffect(() => {
    archive<IndiaData>("india")
      .then(set)
      .catch(() => fail(true));
  }, []);
  const { totals, byState, byDistrict, detail } = useMemo(() => {
    const totals = new Map<string, number>(),
      byState = new Map<string, number>(),
      byDistrict = new Map<string, number>(),
      detail: Entry[] = [];
    for (const r of d?.rows || []) {
      const [time, name, dist] = r,
        n = Number(r[4 + field]);
      if (time === y) byState.set(name, (byState.get(name) || 0) + n);
      if (s && s !== name) continue;
      if (s && time === y)
        byDistrict.set(dist, (byDistrict.get(dist) || 0) + n);
      if (district && district !== dist) continue;
      totals.set(time, (totals.get(time) || 0) + n);
      if (time === y) detail.push(r);
    }
    return { totals, byState, byDistrict, detail };
  }, [d, s, district, y, field]);
  if (!d)
    return (
      <p className="loading">
        {failed
          ? "India archive unavailable. Retry after reloading."
          : "Preparing annual records…"}
      </p>
    );
  const fieldName = readable(d.fields[field]);
  const ranks = [...byState.values()].sort((a, b) => a - b);
  const visible = [...(s ? byDistrict : byState)]
    .sort((a, b) => b[1] - a[1])
    .filter(([name]) => name.toLowerCase().includes(filter.toLowerCase()));
  function select(name: string) {
    state(name);
    pick("");
    search("");
  }
  function setYear(v: string) {
    year(v);
    if (
      district &&
      !d!.rows.some((r) => r[0] === v && r[1] === s && r[2] === district)
    )
      pick("");
  }
  function exportRows() {
    const lines = detail.map((r) =>
      [r[0], r[1], r[2], r[3], r[4 + field]]
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    );
    save(
      "india-" + y + ".csv",
      [
        "year,state,district,registration_circle," + d!.fields[field],
        ...lines,
      ].join("\n"),
    );
  }
  return (
    <div className="india">
      <div className="inhead">
        <div>
          <small>India / Annual records</small>
          <h1>District explorer</h1>
        </div>
        <div className="incontrols">
          <select
            value={field}
            aria-label="India category"
            onChange={(e) => choose(+e.target.value)}
          >
            {d.fields.map((f, i) => (
              <option key={f} value={i}>
                {readable(f)}
              </option>
            ))}
          </select>
          <select
            aria-label="India year"
            value={y}
            onChange={(e) => setYear(e.target.value)}
          >
            {years.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button className="primary" onClick={exportRows}>
            <Download /> CSV
          </button>
        </div>
      </div>
      <section className="firStrip">
        <div>
          <small>Local heatmaps · Karnataka</small>
          <p>2022–23 FIR sample · separate from district totals</p>
        </div>
        {(Object.keys(cities) as City[])
          .filter((k) => cities[k].country === "India")
          .map((k) => (
            <button key={k} disabled={!!busy} onClick={() => sample(k)}>
              {cities[k].name} ↗
            </button>
          ))}
        {busy || error}
      </section>
      <div className="inbody">
        <div className="tilemap">
          <div className="line">
            <h2>
              {mapMode && s ? s + " districts" : "States & union territories"}
            </h2>
            <button onClick={() => setMap(!mapMode)}>
              {mapMode ? "Show tiles" : "Show map"}
            </button>
            {s && <button onClick={() => select("")}>Reset India</button>}
          </div>
          {mapMode ? (
            <Regions
              key={s}
              state={s}
              district={district}
              values={s ? byDistrict : byState}
              colors={colors}
              choose={s ? pick : select}
            />
          ) : (
            <>
              {" "}
              <p>
                Choose a tile to explore its districts. Positions are schematic.
              </p>
              <div className="tiles">
                {Object.entries(tile).map(([name, v]) => {
                  const [code, x, z] = v.split(" "),
                    n = byState.get(name);
                  const rank =
                    n == null
                      ? -1
                      : Math.floor((5 * ranks.indexOf(n)) / ranks.length);
                  return (
                    <button
                      key={code}
                      style={{
                        gridColumn: x,
                        gridRow: z,
                        background: colors[rank] || "var(--wash)",
                        color: rank > 2 ? "white" : "#102d41",
                      }}
                      title={name + " · " + (n == null ? "No value" : fmt(n))}
                      aria-label={name}
                      aria-pressed={s === name}
                      onClick={() => select(name)}
                    >
                      <b>{code}</b>
                      <span>{n == null ? "—" : fmt(n)}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <div className="inkey">
            Lower count{" "}
            {colors.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}{" "}
            Higher count
          </div>
          <p>
            Five relative bands for {fieldName} in {y}. Counts reflect reporting
            and population. These are not rates or precise incident locations.
          </p>
        </div>
        <div className="sideIndia">
          <small>
            {fieldName} · {y}
          </small>
          <h2>{district || s || "India"}</h2>
          <strong>{totals.has(y) ? fmt(totals.get(y)!) : "No data"}</strong>
          <div className="annual">
            {years.map((v) => (
              <button aria-pressed={v === y} key={v} onClick={() => setYear(v)}>
                <span>{totals.has(v) ? fmt(totals.get(v)!) : "—"}</span>
                <i
                  style={{
                    height: Math.max(
                      2,
                      (50 * (totals.get(v) || 0)) /
                        Math.max(1, ...totals.values()),
                    ),
                  }}
                />
                {v}
              </button>
            ))}
          </div>
          <section>
            {district ? (
              <>
                <button onClick={() => pick("")}>← {s} districts</button>
                <Profile
                  items={d.fields.map((name, i) => [
                    readable(name),
                    detail.reduce((sum, r) => sum + Number(r[i + 4]), 0),
                  ])}
                />
                <h3>Registration circles</h3>
                {[...detail]
                  .sort((a, b) => Number(b[field + 4]) - Number(a[field + 4]))
                  .map((r, i) => (
                    <div className="cell" key={i}>
                      {r[3]}
                      <b>{fmt(Number(r[field + 4]))}</b>
                    </div>
                  ))}
              </>
            ) : (
              <>
                <div className="line">
                  <h3>
                    {s ? "Districts" : "Regions"} · {visible.length} · highest
                    counts first
                  </h3>
                  {s && <button onClick={() => select("")}>All India</button>}
                </div>
                <input
                  aria-label="Filter India list"
                  value={filter}
                  placeholder={s ? "Search districts" : "Search regions"}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="inlist">
                  {visible.map(([name, n]) => (
                    <button
                      className="cell"
                      key={name}
                      onClick={() => (s ? pick(name) : select(name))}
                    >
                      {name}
                      <b>{fmt(n)}</b>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
      <p>
        Source · User-supplied NCRB-labelled district compilation, 2017–2022.{" "}
        {fmt(d.rows.length)} rows, 25 potentially overlapping categories. Values
        sum the selected column by supplied names, including registration-circle
        variants. Code and boundary changes can affect comparisons. No
        independent reconciliation with official totals.
      </p>
    </div>
  );
}

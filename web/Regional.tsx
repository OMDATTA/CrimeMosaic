import { useState } from "react";
import Regions from "./Regions";
import { fmt } from "./data";
import cyber from "./india-cyber.json";

const rates: Record<string, [string, string, string, number]> = {
  "356": [
    "IN",
    "2022 metro cases per 100,000",
    "NCRB · IPC and special and local laws, Table 1B.3. Rounded 2011 population.",
    4,
  ],
  "410": [
    "KR",
    "2017 district reports per 100,000",
    "Five offence groups · Q1 2017 population.",
    2,
  ],
  "250": [
    "FR",
    "2025 victims per 1,000",
    "SSMSI · physical violence outside the family. INSEE census year shown per city.",
    3,
  ],
};
const names: Record<string, string> = {
  "A&N Islands": "Andaman and Nicobar Islands",
  "D&N Haveli and Daman & Diu": "Dadra and Nagar Haveli and Daman and Diu",
};
export function Regional({ code, q }: { code: string; q: string }) {
  const [rows, setRows] = useState<Record<string, number[]>>();
  const [failed, fail] = useState(false);
  const [year, setYear] = useState(2);
  const [picked, pick] = useState("");
  if (!rates[code]) return null;
  const [key, title, note, index] = rates[code];
  async function load() {
    if (rows) return;
    try {
      const res = await fetch("/regions-extra.json");
      if (!res.ok) throw Error();
      const table = (await res.json())[key];
      if (!table) throw Error();
      setRows(table);
      fail(false);
    } catch {
      fail(true);
    }
  }
  const data = new Map(
    Object.entries(cyber).map(([n, v]) => [names[n] || n, v[year]]),
  );
  return (
    <section className="regional">
      {code === "356" && (
        <details key={String(q.includes("cyber"))} open={q.includes("cyber")}>
          <summary>Cybercrime · 36 states and UTs · 2021–23</summary>
          <select
            aria-label="Cybercrime reporting year"
            value={year}
            onChange={(e) => setYear(+e.target.value)}
          >
            {[2021, 2022, 2023].map((y, i) => (
              <option key={y} value={i}>
                {y}
              </option>
            ))}
          </select>
          <p>
            {fmt([...data.values()].reduce((a, b) => a + b, 0))} registered
            cases ·{" "}
            <a
              href="https://www.pib.gov.in/newsite/archiveContent.aspx?lang=2&reg=48&relid=286175"
              target="_blank"
              rel="noreferrer"
            >
              NCRB via PIB
            </a>
            . State totals only. The separate district archive ends in 2022.
          </p>
          <Regions
            state=""
            district={picked}
            values={data}
            colors={["#54b6ff", "#25c8c1", "#ffdf45", "#ff802d", "#de2447"]}
            choose={pick}
          />
          {picked && (
            <strong>
              {picked} · {fmt(data.get(picked)!)}
            </strong>
          )}
          <div className="crimeList">
            {[...data]
              .sort((a, b) => b[1] - a[1])
              .map(([n, v]) => (
                <button
                  key={n}
                  aria-pressed={n === picked}
                  onClick={() => pick(n)}
                >
                  {n}
                  <b>{fmt(v)}</b>
                </button>
              ))}
          </div>
        </details>
      )}
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) void load();
        }}
      >
        <summary>{title}</summary>
        <p>{note} This table is independent of the map filter.</p>
        {failed ? (
          <button onClick={load}>Retry rates</button>
        ) : !rows ? (
          "Loading rates…"
        ) : (
          <div className="crimeList">
            {Object.entries(rows)
              .filter(([, a]) => Number.isFinite(a[index]))
              .sort((a, b) => b[1][index] - a[1][index])
              .map(([n, a]) => (
                <div className="rateRow" key={n}>
                  {n}
                  {key === "FR" ? " · " + a[2] : ""}
                  <b>{fmt(a[index])}</b>
                </div>
              ))}
          </div>
        )}
      </details>
    </section>
  );
}

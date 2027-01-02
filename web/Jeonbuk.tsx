import { useState } from "react";
import Papa from "papaparse";
import { fmt } from "./data";

export function Jeonbuk() {
  const [reports, set] = useState<Record<string, number[][]>>({});
  const [error, warn] = useState("");
  async function open(file: File) {
    set({});
    warn("");
    try {
      if (file.size > 1000000) throw Error();
      const buffer = await file.arrayBuffer();
      let text = new TextDecoder().decode(buffer);
      if (text.includes("�"))
        text = new TextDecoder("euc-kr", { fatal: true }).decode(buffer);
      const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
      const [head, ...rows] = parsed.data;
      if (
        parsed.errors.length ||
        head.join() !== "년도별,유형,계,검거율,살인,강도,강간추행,절도,폭력"
      )
        throw Error();
      const values: Record<string, number[][]> = {};
      for (const row of rows) {
        const year = row[0].replace(/년$/, "");
        const index = ["발생", "검거"].indexOf(row[1]);
        if (!/^20[0-9]{2}$/.test(year) || index < 0 || row.length !== 9)
          throw Error();
        const counts = [row[2], ...row.slice(4)].map((s) => {
          if (!/^\d+(,\d{3})*$/.test(s)) throw Error();
          return Number(s.replaceAll(",", ""));
        });
        if (counts[0] !== counts.slice(1).reduce((x, y) => x + y, 0))
          throw Error();
        const target = (values[year] ??= []);
        if (target[index] && target[index].join() !== counts.join())
          throw Error();
        target[index] = counts;
      }
      if (!rows.length || Object.values(values).some((a) => !a[0] || !a[1]))
        throw Error();
      set(values);
    } catch {
      warn("Check the Jeonbuk CSV headings, paired years and category totals.");
    }
  }
  const [measure, select] = useState(0);
  const years = Object.keys(reports) as (keyof typeof reports)[];
  const maximum = Math.max(...years.map((y) => reports[y][0][measure]));
  return (
    <details className="quickGuide provincial">
      <summary>Jeonbuk · local trends</summary>
      <p>Province totals. Clearances can relate to earlier reports.</p>
      <input
        type="file"
        aria-label="Jeonbuk Police CSV"
        accept=".csv"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void open(file);
          e.target.value = "";
        }}
      />
      <p role="status">
        {error || "Select the provincial CSV to compare years on this device."}
      </p>
      {!!years.length && (
        <>
          <select
            aria-label="Jeonbuk offence"
            value={measure}
            onChange={(e) => select(+e.target.value)}
          >
            {[
              "Five major offences",
              "Homicide",
              "Robbery",
              "Sexual violence",
              "Theft",
              "Violence",
            ].map((n, i) => (
              <option value={i} key={i}>
                {n}
              </option>
            ))}
          </select>
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th>Reported</th>
                <th>Cleared</th>
              </tr>
            </thead>
            <tbody>
              {years.reverse().map((y) => {
                const [a, b] = reports[y];
                return (
                  <tr key={y}>
                    <th>{y}</th>
                    <td>
                      {fmt(a[measure])}
                      <meter
                        aria-label={y + " occurrences"}
                        value={a[measure]}
                        max={maximum}
                      />
                    </td>
                    <td>{fmt(b[measure])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      <a
        target="_blank"
        rel="noreferrer"
        href="https://www.data.go.kr/data/15040603/fileData.do"
      >
        Jeonbuk Police · public data portal
      </a>
    </details>
  );
}

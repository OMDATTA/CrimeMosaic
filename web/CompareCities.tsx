import { useRef, useState } from "react";
import { save } from "./data";
import "./research.css";
const groups = {
  IN: [
    "India · 19 metros",
    "NCRB · IPC and special and local law cases, table 1B.3. Population rounded.",
    "2020 cases",
    "2021 cases",
    "2022 cases",
    "2011 population",
    "2022 per 100,000",
  ],
  JP: [
    "Japan · 47 prefectures",
    "National Police Agency · reported Penal Code offences, table 3. Raw counts depend on population.",
    "2024 offences",
  ],
  KR: [
    "Seoul · 25 districts",
    "Five offence groups. The population denominator applies only to 2017.",
    "2017 offences",
    "Q1 2017 population",
    "2017 per 100,000",
    "2024 offences",
  ],
  FR: [
    "France · 20 municipalities",
    "SSMSI · physical violence outside the family, recorded victims.",
    "2025 victims",
    "INSEE population",
    "Census year",
    "2025 per 1,000",
  ],
};
type Key = keyof typeof groups;
type Archive = Record<Key, Record<string, number[]>>;
export function CompareCities() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, set] = useState<Archive>(),
    [key, change] = useState<Key>("IN"),
    [left, a] = useState(0),
    [right, b] = useState(1),
    [error, fail] = useState(false);
  const rows = all?.[key],
    names = Object.keys(rows || {}).sort(),
    x = names[left],
    y = names[right];
  const [title, note, ...labels] = groups[key];
  async function launch() {
    dialog.current?.showModal();
    if (all) return;
    fail(false);
    try {
      const r = await fetch("/regions-extra.json");
      if (!r.ok) throw Error();
      set(await r.json());
    } catch {
      fail(true);
    }
  }
  return (
    <>
      <button className="researchLaunch" onClick={launch}>
        Compare cities &amp; regions
      </button>
      <dialog
        ref={dialog}
        className="research"
        aria-label="Regional comparisons"
      >
        <button onClick={() => dialog.current?.close()}>
          Close comparison
        </button>
        <h2>Compare cities &amp; regions</h2>
        <select
          aria-label="Comparison dataset"
          value={key}
          onChange={(e) => {
            change(e.target.value as Key);
            a(0);
            b(1);
          }}
        >
          {Object.entries(groups).map(([k, v]) => (
            <option key={k} value={k}>
              {v[0]}
            </option>
          ))}
        </select>
        <p>
          {note} Reporting practices and population differences affect
          comparisons.
        </p>
        {rows ? (
          <>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {[left, right].map((v, i) => (
                <select
                  style={{ maxWidth: "100%" }}
                  key={i}
                  aria-label={"Area " + (i + 1)}
                  value={v}
                  onChange={(e) => (i ? b : a)(+e.target.value)}
                >
                  {names.map((n, j) => (
                    <option
                      key={n}
                      value={j}
                      disabled={j === (i ? left : right)}
                    >
                      {n}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th>{x}</th>
                    <th>{y}</th>
                  </tr>
                </thead>
                <tbody>
                  {labels.map((label, i) => (
                    <tr key={label}>
                      <td>{label}</td>
                      {[x, y].map((n, j) => (
                        <td key={n}>
                          {rows[n][i].toLocaleString("en-US")}
                          {label !== "Census year" && (
                            <div
                              style={{
                                height: 5,
                                background: j ? "#ec8437" : "var(--teal)",
                                width:
                                  (100 * rows[n][i]) /
                                    Math.max(rows[x][i], rows[y][i], 1) +
                                  "%",
                              }}
                            />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Each row uses its own scale. These totals cannot locate individual
              reports.
            </p>
            <button
              onClick={() =>
                save(
                  key + "-comparison.json",
                  JSON.stringify(
                    { title, note, labels, [x]: rows[x], [y]: rows[y] },
                    null,
                    2,
                  ),
                )
              }
            >
              Export comparison
            </button>
          </>
        ) : (
          <p>
            {error
              ? "Archive unavailable. Close and reopen to retry."
              : "Loading…"}
          </p>
        )}
      </dialog>
    </>
  );
}

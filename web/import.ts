import Papa from "papaparse";
import type { Data, Row } from "./data";
const error = (message: string) => self.postMessage({ error: message });
function month(s: string) {
  const iso = s?.trim().match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[ T]|$)/);
  const us = s?.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: |$)/);
  if (!iso && !us) return "";
  const [y, m, d] = iso
    ? [+iso[1], +iso[2], +(iso[3] || 1)]
    : [+us![3], +us![1], +us![2]];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    y >= 1900 &&
    y <= 2100
    ? dt.toISOString().slice(0, 7)
    : "";
}
self.onmessage = async ({
  data: { file, year },
}: {
  data: { file: File; year: string };
}) => {
  const ext = file.name.split(".").pop()?.toLowerCase();
  let excluded = 0,
    outsideYear = 0;
  const bins = new Map<string, Row>();
  function add(r: Record<string, string>) {
    const a = r.latitude || r.lat,
      b = r.longitude || r.lng || r.lon,
      date = month(r.date || r.timestamp || r.incident_date || r.month);
    if (
      !date ||
      !a?.trim() ||
      !b?.trim() ||
      !(Math.abs(+a) <= 85 && Math.abs(+b) <= 180) ||
      (+a === 0 && +b === 0)
    ) {
      excluded++;
      return;
    }
    if (year && !date.startsWith(year)) {
      outsideYear++;
      return;
    }
    const i = Math.floor(+a / 0.01),
      j = Math.floor(+b / 0.013),
      name =
        (r.primary_type || r.category || r.incident_category || "Unknown")
          .trim()
          .slice(0, 70) || "Unknown";
    const id = [date, i, j, name].join("|"),
      row = bins.get(id);
    if (row) row[4]++;
    else bins.set(id, [date, i, j, name, 1]);
  }
  function finish(d: Data) {
    if (!d.rows.length)
      return error(
        "No usable records. Check dates, coordinates and the selected year.",
      );
    if (new Set(d.rows.map((r) => r[3])).size > 500)
      return error(
        "Too many categories. Use a category column, not a description.",
      );
    self.postMessage({ data: d });
  }
  const header = (s: string) => s.toLowerCase().trim().replace(/\s+/g, "_");
  const done = () =>
    finish({
      rows: [...bins.values()],
      dy: 0.01,
      dx: 0.013,
      excluded,
      outsideYear,
    });
  try {
    if (ext === "json") {
      if (file.size > 32000000)
        throw Error("Use CSV or a smaller prepared atlas for large imports.");
      const d = JSON.parse(await file.text());
      if (Array.isArray(d)) {
        for (const row of d)
          add(
            Object.fromEntries(
              Object.entries(row).map(([k, v]) => [header(k), String(v ?? "")]),
            ),
          );
        return done();
      }
      if (
        d.dy !== 0.01 ||
        d.dx !== 0.013 ||
        !Array.isArray(d.rows) ||
        d.rows.length > 200000 ||
        !d.rows.every(
          (r: Row) =>
            Array.isArray(r) &&
            r.length === 5 &&
            typeof r[0] === "string" &&
            r[0] &&
            month(r[0]) === r[0] &&
            Number.isInteger(r[1]) &&
            Math.abs(r[1] * d.dy) < 85 &&
            Number.isInteger(r[2]) &&
            Math.abs(r[2] * d.dx) < 180 &&
            typeof r[3] === "string" &&
            r[3].length <= 70 &&
            Number.isInteger(r[4]) &&
            r[4] > 0 &&
            r[4] <= 1e8,
        )
      )
        throw Error(
          "Choose a prepared atlas JSON or an array of incident records.",
        );
      return finish({
        rows: d.rows,
        dy: 0.01,
        dx: 0.013,
        excluded: +d.excluded || 0,
        duplicates: +d.duplicates || 0,
        outsideYear: +d.outsideYear || 0,
      });
    }
    if (ext !== "csv")
      throw Error("Use CSV or JSON. For ZIPs use the archive converter.");
    let chunks = 0;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      transformHeader: header,
      delimiter: ",",
      skipEmptyLines: "greedy",
      chunkSize: 1024 * 1024,
      chunk(result, parser) {
        const fields = result.meta.fields || [];
        if (
          !chunks &&
          ![
            ["lat", "latitude"],
            ["lng", "lon", "longitude"],
            ["month", "timestamp", "date", "incident_date"],
          ].every((names) => names.some((k) => fields.includes(k)))
        ) {
          parser.abort();
          return error(
            "Missing columns. Include Date, Latitude and Longitude. Chicago headers work directly.",
          );
        }
        if (result.errors.length) {
          parser.abort();
          return error(
            "Malformed CSV. Check quoting and field counts around chunk " +
              (chunks + 1),
          );
        }
        for (const row of result.data) add(row);
        if (bins.size > 200000) {
          parser.abort();
          return error(
            "Too many groups. Select one year or use the archive converter.",
          );
        }
        self.postMessage({
          progress: Math.min(
            99,
            Math.floor((++chunks * 104857600) / file.size),
          ),
        });
      },
      complete: (r) => {
        if (!r?.meta?.aborted) done();
      },
      error: (e) => error(e.message),
    });
  } catch (e) {
    error((e as Error).message);
  }
};

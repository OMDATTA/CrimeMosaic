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
  data: { file, year, files, dedup, metres },
}: {
  data: {
    file: File;
    year: string;
    files?: File[];
    dedup: boolean;
    metres: number;
  };
}) => {
  if (!file || (files?.length || 1) > 100)
    return error("Choose between one and 100 files.");
  const queue = files?.slice(1) ?? [];
  if (
    queue.length &&
    files?.some((f) => !f.name.toLowerCase().endsWith(".csv"))
  )
    return error("Select only CSVs for a multi-file import.");
  const seen = new Map<string, string>(),
    categories = new Set<string>();
  let duplicates = 0,
    conflicts = 0,
    missingIds = 0,
    dy = 0.01,
    dx = 0.013,
    origin: number | undefined;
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
    if (metres && origin === undefined) {
      origin = +a;
      dy = metres / 111195;
      dx = dy / Math.cos((origin * Math.PI) / 180);
    }
    const i = Math.floor(+a / dy),
      j = Math.floor(+b / dx),
      name =
        (r.primary_type || r.category || r.incident_category || "Unknown")
          .trim()
          .slice(0, 70) || "Unknown";
    const id = [date, i, j, name].join("|"),
      row = bins.get(id);
    if (dedup) {
      const incident = (r.id || r.incident_id || "").trim();
      if (!incident) missingIds++;
      else if (seen.has(incident)) {
        duplicates++;
        if (seen.get(incident) !== id) conflicts++;
        return;
      } else {
        if (seen.size >= 500000)
          throw Error("Over 500,000 IDs. Use the DuckDB converter.");
        seen.set(incident, id);
      }
    }
    categories.add(name);
    if (categories.size > 500)
      throw Error("Too many categories. Select a categorical field.");
    if (!row && bins.size >= 200000)
      throw Error("Too many groups. Select one year or use the converter.");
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
      dy,
      dx,
      duplicates: dedup ? duplicates : undefined,
      conflicts,
      missingIds,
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
      const unique = new Set(
        d.rows.map((r: Row) => JSON.stringify(r.slice(0, 4))),
      );
      if (unique.size !== d.rows.length)
        throw Error("Duplicate prepared groups. Rebuild the aggregate file.");
      for (const key of ["excluded", "duplicates", "conflicts", "outsideYear"])
        if (d[key] != null && (!Number.isSafeInteger(d[key]) || d[key] < 0))
          throw Error("Invalid quality counts.");
      return finish({
        rows: d.rows,
        dy: 0.01,
        dx: 0.013,
        excluded: +d.excluded || 0,
        duplicates: +d.duplicates || 0,
        conflicts: +d.conflicts || 0,
        outsideYear: +d.outsideYear || 0,
      });
    }
    if (ext !== "csv")
      throw Error("Use CSV or JSON. For ZIPs use the archive converter.");
    let chunks = 0;
    function parseCSV(input: File) {
      chunks = 0;
      let stopped = false;
      function stop(parser: Papa.Parser, reason: string) {
        stopped = true;
        parser.abort();
        error(reason);
      }
      Papa.parse<Record<string, string>>(input, {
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
            return stop(
              parser,
              "Missing columns. Include Date, Latitude and Longitude. Chicago headers work directly.",
            );
          }
          if (result.errors.length) {
            return stop(
              parser,
              "Malformed CSV. Check quoting and field counts around chunk " +
                (chunks + 1),
            );
          }
          try {
            for (const row of result.data) add(row);
          } catch (e) {
            return stop(parser, (e as Error).message);
          }
          if (bins.size > 200000) {
            return stop(
              parser,
              "Too many groups. Select one year or use the archive converter.",
            );
          }
          self.postMessage({
            progress: Math.min(
              99,
              Math.floor((++chunks * 104857600) / input.size),
            ),
          });
        },
        complete: (r) => {
          if (stopped || r?.meta?.aborted) return;
          const next = queue.shift();
          if (next) parseCSV(next);
          else done();
        },
        error: (e) => error(e.message),
      });
    }
    parseCSV(file);
  } catch (e) {
    error((e as Error).message);
  }
};

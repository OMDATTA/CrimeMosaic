import { useState, useEffect, useMemo } from "react";
import { Search, ArrowUpRight, ChevronDown } from "lucide-react";
import { cities, City, Data, period, fmt } from "./data";
import { districtCities, DistrictCity } from "./Districts";
import { packed } from "./packed";
import "./crimeFinder.css";

type Option = {
  region: string;
  city: string;
  label: string;
  time: string;
  kind: "national" | "district" | "grid";
  id: string;
};
type Places = Record<
  string,
  Record<string, [string, number, number, string][]>
>;
type Table = { cats: string[]; records: Record<string, unknown> };
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const aliases = [
  ["theft", "larceny", "stolen", "hurto", "vol"],
  ["homicide", "murder", "homicidios"],
  ["burglary", "burglaries", "introduction"],
  ["robbery", "robo", "vols qualifies"],
  ["drug", "narcotic"],
  ["cybercrime", "cyber crime"],
  ["assault", "bodily harm"],
];
export const pretty = (s: string) =>
  s
    .replaceAll("_", " ")
    .replace(/\b\w/g, (v) => v.toUpperCase())
    .replace("Pocso", "POCSO")
    .replace("Ipc", "IPC");
function matches(label: string, q: string) {
  const name = norm(label);
  if (name.includes(q)) return true;
  return aliases.some(
    (group) =>
      group.includes(q) &&
      group.some((word) => (" " + name + " ").includes(" " + word + " ")),
  );
}
export function matchLabel(labels: string[], query: string) {
  const q = norm(query);
  if (!q) return "";
  const exact = labels.find((l) => norm(l) === q);
  if (exact) return exact;
  const hits = labels.filter((l) => matches(l, q));
  return hits.length === 1 ? hits[0] : "";
}
export function indiaState(name: string) {
  const names: Record<string, string> = {
    "Jammu and Kashmir": "Jammu And Kashmir",
    "Andaman and Nicobar": "Andaman And Nicobar Islands",
    "Dadra and Nagar Haveli and Daman and Diu":
      "The Dadra And Nagar Haveli And Daman And Diu",
  };
  return names[name] || name;
}
const saved = new Map<
  string,
  Promise<{ options: Option[]; partial: boolean }>
>();
async function catalog(code: string) {
  const groups = (await packed<Places>("cities"))[code] || {};
  const options: Option[] = [];
  const jobs: Promise<void>[] = [];
  if (code === "356")
    jobs.push(
      packed<{ fields: string[]; rows: string[][] }>("data/india").then((d) => {
        const time = [...new Set(d.rows.map((r) => r[0]))].sort().at(-1)!;
        d.fields.forEach((field, i) =>
          options.push({
            kind: "national",
            region: "",
            city: "India",
            label: pretty(field),
            id: String(i),
            time,
          }),
        );
      }),
    );
  for (const [region, items] of Object.entries(groups))
    for (const [city, , , id] of items) {
      if (!id) continue;
      if (Object.hasOwn(cities, id))
        jobs.push(
          packed<Data>("data/" + id).then((data) => {
            const latest = new Map<string, string>();
            for (const [t, , , label] of data.rows)
              if (label && label !== "(Null)" && t > (latest.get(label) || ""))
                latest.set(label, t);
            latest.forEach((time, label) =>
              options.push({ region, city, label, time, id, kind: "grid" }),
            );
          }),
        );
      if (Object.hasOwn(districtCities, id))
        jobs.push(
          packed<Table>("districts/" + id).then((d) => {
            const time = Object.keys(d.records).sort().at(-1)!;
            d.cats.forEach((label) =>
              options.push({ region, city, label, time, id, kind: "district" }),
            );
          }),
        );
    }
  const done = await Promise.allSettled(jobs);
  const partial = done.some((r) => r.status === "rejected");
  if (partial) saved.delete(code);
  return { options, partial };
}
export type SearchState = { q: string; bucket: string };
export function CrimeFinder({
  code,
  scope,
  matched,
  city,
  search,
  update,
  open,
  stats,
  india,
}: {
  code: string;
  scope?: string;
  matched: boolean;
  city?: string;
  search: SearchState;
  update: (v: SearchState) => void;
  open: (id: City, label: string, time: string) => void;
  stats: (id: DistrictCity, label: string) => void;
  india: (field: number) => void;
}) {
  const [ready, set] = useState<Awaited<ReturnType<typeof catalog>>>(),
    [attempt, retry] = useState(0),
    [browse, show] = useState(false);
  const q = norm(search.q);
  useEffect(() => {
    let live = true;
    if (!saved.has(code)) saved.set(code, catalog(code));
    saved
      .get(code)!
      .then((x) => {
        if (live) set(x);
      })
      .catch(() => {
        saved.delete(code);
        if (live) set({ options: [], partial: true });
      });
    return () => {
      live = false;
    };
  }, [code, attempt]);
  const options = useMemo(
    () =>
      ready?.options.filter((o) =>
        o.kind === "national"
          ? (!city || matched) && code === "356"
          : city
            ? o.city === city
            : !scope || o.region === scope,
      ) ?? [],
    [ready, city, scope, code, matched],
  );
  const filtered = options
    .filter((o) => matches(o.label, q))
    .sort(
      (a, b) =>
        Number(norm(b.label) === q) - Number(norm(a.label) === q) ||
        a.label.localeCompare(b.label) ||
        a.city.localeCompare(b.city),
    );
  const states = [
    ...new Set(
      filtered
        .filter((o) => o.kind !== "national")
        .map((o) => o.region || o.city),
    ),
  ].sort();
  const national = filtered.filter((o) => o.kind === "national");
  const labels = [...new Set(options.map((o) => o.label))].sort();
  function result(o: Option) {
    return (
      <button
        key={o.kind + o.id + o.label}
        className="crimeResult"
        onClick={() => {
          if (o.kind === "national") india(+o.id);
          else if (o.kind === "district") stats(o.id as DistrictCity, o.label);
          else open(o.id as City, o.label, o.time);
        }}
      >
        <span>
          <b>{o.label}</b>
          <small>
            {o.kind === "national"
              ? city
                ? city + " · registration circles"
                : scope
                  ? scope + " · districts"
                  : "India · states & districts"
              : o.city +
                " · " +
                (o.kind === "grid" ? "heatmap" : "districts")}{" "}
            · {period(o.time)}
          </small>
        </span>
        <ArrowUpRight size={16} />
      </button>
    );
  }
  if (ready && !options.length && !ready.partial)
    return (
      <p className="noArchive">
        No searchable crime types at this level. Place pins show geography only.
      </p>
    );
  return (
    <div className="crimeSearch">
      <div className="crimeTitle">Search by crime type</div>
      <label>
        <Search size={17} />
        <input
          type="search"
          aria-label="Search crime type"
          placeholder="Theft, robbery, assault…"
          value={search.q}
          onChange={(e) => {
            update({ q: e.target.value, bucket: "" });
            show(false);
          }}
        />
      </label>
      {ready?.partial && (
        <button onClick={() => retry(attempt + 1)}>
          Some sources unavailable · Retry
        </button>
      )}
      {!ready ? (
        <small>Loading reported types…</small>
      ) : !q ? (
        <>
          <button
            className="seeTypes"
            aria-expanded={browse}
            onClick={() => show(!browse)}
          >
            Browse {labels.length} recorded types <ChevronDown size={15} />
          </button>
          {browse && (
            <div className="crimeList">
              {labels.map((l) => (
                <button key={l} onClick={() => update({ q: l, bucket: "" })}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="crimeHead">
            <small>{filtered.length} matching series</small>
            <button onClick={() => update({ q: "", bucket: "" })}>
              Clear search
            </button>
          </div>
          {!filtered.length && (
            <p>
              No matching series in this archive. Clear the search to see
              available types.
            </p>
          )}
          {national.map(result)}
          {states.map((state) => {
            const hits = filtered.filter(
              (o) => o.kind !== "national" && (o.region || o.city) === state,
            );
            const expanded =
              scope || city || state === search.bucket || !hits[0].region;
            return (
              <div key={state}>
                {!scope && !city && hits[0].region && (
                  <button
                    className="crimeState"
                    aria-expanded={!!expanded}
                    onClick={() =>
                      update({ ...search, bucket: expanded ? "" : state })
                    }
                  >
                    <b>{state}</b>
                    <span>
                      {new Set(hits.map((o) => o.city)).size}{" "}
                      {new Set(hits.map((o) => o.city)).size === 1
                        ? "city"
                        : "cities"}
                    </span>
                    <ChevronDown size={16} />
                  </button>
                )}
                {expanded && hits.map(result)}
              </div>
            );
          })}
          {!!filtered.length && (
            <small>
              Choose a source to rank places by recorded counts. Dates and
              definitions vary.
            </small>
          )}
        </>
      )}
    </div>
  );
}

export function Profile({ items }: { items: [string, number | null][] }) {
  const rows = items
    .filter(
      ([label, n]) =>
        n != null &&
        ![
          "All published offences",
          "Five major offences",
          "Recorded offences",
        ].includes(label),
    )
    .sort((a, b) => b[1]! - a[1]!);
  return (
    <div className="crimeProfile">
      <b>Crime types in this area</b>
      {rows.map(([label, n]) => (
        <div key={label}>
          <span>{label}</span>
          <b>{fmt(n!)}</b>
          <i style={{ width: (100 * n!) / Math.max(1, rows[0][1]!) + "%" }} />
        </div>
      ))}
    </div>
  );
}

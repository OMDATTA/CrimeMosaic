import { useSummary, AreaList } from "./AreaHeat";
import type { SearchState } from "./CrimeFinder";
import { TypeBars, useTypes } from "./Hotspots";
import { Workspace } from "./Workspace";
const Research = lazy(() =>
  import("./Research").then((m) => ({ default: m.Research })),
);
import { lazy, Suspense } from "react";
import { FineGrid } from "./FineGrid";
import { Navigator, Journey } from "./Locator";
import { Communities, History, Quality, Pair } from "./Insights";
import { Districts, DistrictCity } from "./Districts";
import { resolution, coarsen } from "./resolution.mjs";
import { packed } from "./packed";
import { unitName, cityPeriod } from "./data";
import { useAreas, polygon } from "./places";
import profiles from "./profiles.json";
import { useState, useRef, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  MapPinned,
  ChartNoAxesCombined,
  Scan,
  Database,
  Upload,
  Download,
  Sun,
  Moon,
  Info,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Play,
  Pause,
  X,
  LocateFixed,
  Search,
  BookOpen,
  ArrowRight,
  RefreshCw,
  Check,
  Layers,
  MapPin,
  FolderOpen,
  Globe2,
  FileDown,
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "./style.css";
import "./world.css";
import Globe from "./Globe";
import India from "./India";
import study from "./study.json";
import AtlasMap, { shade, palette } from "./Map";
import {
  Data,
  Report,
  City,
  Cell,
  archive,
  cities,
  grid,
  change,
  key,
  period,
  fmt,
  offset,
  save,
} from "./data";
function csvField(v: unknown) {
  if (typeof v === "number") return String(v);
  const s = String(v ?? "");
  return (
    '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
  );
}
const repo = "https://github.com/OMDATTA/CrimeMosaic";
const modes = ["Atlas", "Compare", "Cluster lab"];
const fmtPos = (c: Cell) => c.lat.toFixed(3) + " / " + c.lng.toFixed(3);
type Source = { data: Data; city: City | null; name: string; origin: string };
const total = (d: Data, m: string, c: string) =>
  d.rows.reduce(
    (n, [s, , , cat, k]) => (s === m && (!c || c === cat) ? n + k : n),
    0,
  );
function App() {
  const [dedup, setDedup] = useState(false),
    [metres, setMetres] = useState(0),
    [matchDistance, setMatch] = useState(3200);
  const [districtCity, openDistrict] = useState<DistrictCity>("paris");
  const [crimeQuery, searchCrime] = useState<SearchState>({
    q: "",
    bucket: "",
  });
  const [initialDistrict, focusDistrict] = useState("");
  const [initialMeasure, setMeasure] = useState("");
  const [indiaField, changeField] = useState(0);
  const [route, setRoute] = useState<Journey>();
  function navigate(path: Journey) {
    invalidate();
    setRoute(path);
    view("places");
  }
  const [screen, view] = useState<
    "world" | "places" | "atlas" | "india" | "districts"
  >(location.pathname === "/workspace" ? "atlas" : "world");
  function travel(next: "world" | "atlas" | "india") {
    invalidate();
    setModal("");
    if (next === "world") {
      setRoute(undefined);
      searchCrime({ q: "", bucket: "" });
      changeField(0);
      setMeasure("");
    }
    view(next);
  }

  const panel = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<Source | null>(null),
    [month, setMonth] = useState(""),
    [cat, setCat] = useState(""),
    [mode, setMode] = useState("Atlas"),
    [modal, setModal] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(""),
    [selected, select] = useState<Cell | null>(null),
    [reset, bump] = useState(0),
    [dark, setDark] = useState(localStorage.getItem("cm-theme") === "dark");
  const [areaFilter, filterAreas] = useState("");
  const [play, setPlay] = useState(false),
    [prior, setPrior] = useState(""),
    [min, setMin] = useState(4),
    [radius, setRadius] = useState(1600),
    [k, setK] = useState(5),
    [floor, setFloor] = useState(35),
    [model, setModel] = useState<"dbscan" | "kmeans">("dbscan"),
    [report, setReport] = useState<Report | null>(null);
  const [city, setCity] = useState<City>("chi"),
    [target, setTarget] = useState(
      offset(new Date().toISOString().slice(0, 7), -2),
    ),
    [year, setYear] = useState(""),
    [collapsed, setCollapsed] = useState(false);
  const worker = useRef<Worker | null>(null),
    request = useRef<AbortController | null>(null),
    epoch = useRef(0);
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [mode, reset]);
  const dialog = useRef<HTMLDialogElement>(null);
  const adaptive =
    mode === "Atlas" &&
    (src?.origin === "Archive" || src?.origin === "Combined periods");
  const factor = useMemo(
    () =>
      adaptive && src && cat ? resolution(src.data.rows, month, cat) || 1 : 1,
    [adaptive, src, month, cat],
  );
  const data = useMemo(
      () => (src ? coarsen(src.data, factor) : undefined),
      [src, factor],
    ),
    c = src?.city ? cities[src.city] : null;
  const months = useMemo(
    () => [...new Set(data?.rows.map((r) => r[0]))].sort(),
    [data],
  );
  const previous = month ? prior || offset(month, -1) : "";
  const hasPrior = months.includes(previous);
  const list = useMemo(
    () => (data ? grid(data, month, cat) : []),
    [data, month, cat],
  );
  const prev = useMemo(
    () => (data && hasPrior ? grid(data, previous, cat) : []),
    [data, previous, cat, hasPrior],
  );
  const counts = useMemo(
    () => months.map((m) => total(data!, m, cat)),
    [data, months, cat],
  );
  const n = counts[months.indexOf(month)] || 0,
    old = counts[months.indexOf(previous)] || 0;
  const categories = useMemo(() => {
    const vals = new Map<string, number>();
    for (const [m, , , label, v] of data?.rows || [])
      if (m === month) vals.set(label, (vals.get(label) || 0) + v);
    return [...vals].sort((a, b) => b[1] - a[1]);
  }, [data, month]);
  const points = useMemo(
    () =>
      mode === "Cluster lab" ? list.filter((p) => p.count >= floor) : list,
    [mode, list, floor],
  );
  const prevPoints = useMemo(
    () =>
      mode === "Cluster lab" ? prev.filter((p) => p.count >= floor) : prev,
    [mode, prev, floor],
  );
  const geo = useAreas(src?.city ?? null, points);
  const summary = useSummary(
    src?.data ?? null,
    src?.city ?? null,
    geo.areas,
    month,
    adaptive ? cat : "",
  );
  const [rankArea, focusRank] = useState("");
  useEffect(() => {
    focusRank("");
  }, [cat, month, reset, mode]);
  const annual = month.length === 4;
  const hint = (p: Cell) =>
    data?.hints?.[
      [month, Math.floor(p.lat / data.dy), Math.floor(p.lng / data.dx)].join(
        ":",
      )
    ] || "";
  const profile =
    src?.city && !src.origin.startsWith("Fine") ? profiles[src.city] : null;
  const selectedName = selected ? geo.place(selected) : "";
  const selectedArea =
    factor === 1 && geo.ranked.find((a) => a.name === selectedName);
  function applyProfile(id: City | null) {
    const params = id ? profiles[id] : { floor: 35, minimum: 4, radius: 1600 };
    setMin(params.minimum);
    setRadius(params.radius);
    setFloor(params.floor);
  }
  const typesFor = useTypes(data ?? undefined, month, cat);
  const paired =
    selected &&
    !("cells" in selected) &&
    prev.find((p) => selected && key(p) === key(selected));
  const zone = report?.[model];
  function cancel() {
    epoch.current++;
    worker.current?.terminate();
    worker.current = null;
    request.current?.abort();
    setBusy("");
  }
  function invalidate() {
    cancel();
    setReport(null);
    setErr("");
    select(null);
    setPlay(false);
  }
  function close() {
    cancel();
    setModal("");
    setErr("");
  }
  function open(name: string) {
    cancel();
    setPlay(false);
    setErr("");
    setModal(name);
  }
  function periodAge(value: string) {
    value = value.split("..").at(-1)!;
    const [year, m] = value.split("-").map(Number);
    if (!year) return "Period unknown";
    const now = new Date();
    const age =
      (now.getUTCFullYear() - year) * 12 + now.getUTCMonth() + 1 - (m || 12);
    if (age < 0) return m ? "Future period" : "Current or future year";
    return age === 0
      ? "Current period · may be incomplete"
      : age + " month" + (age === 1 ? "" : "s") + " since period end";
  }
  function install(s: Source) {
    view("atlas");
    invalidate();
    setSrc(s);
    filterAreas("");
    applyProfile(s.city);
    setModel("dbscan");
    setMonth(
      s.data.rows
        .map((r) => r[0])
        .sort()
        .at(-1)!,
    );
    setCat("");
    setMode("Atlas");
    setPrior("");
    setModal("");
    bump((v) => v + 1);
    setCollapsed(false);
  }
  function combine(span: number) {
    if (!src) return;
    const periods = months.slice(-span);
    if (periods.length < 2) return;
    const time = periods[0] + ".." + periods.at(-1);
    install({
      ...src,
      origin: "Combined periods",
      data: {
        ...src.data,
        hints: undefined,
        rows: src.data.rows
          .filter((r) => periods.includes(r[0]))
          .map(([, i, j, k, n]) => [time, i, j, k, n]),
      },
    });
    setCat(cat);
  }
  async function historyGrid(id: "chi" | "sf") {
    invalidate();
    const ticket = epoch.current;
    setBusy("Loading historical cells…");
    try {
      const d = await packed<{
        city: string;
        dx: number;
        dy: number;
        series: {
          period: string;
          cells: [number, number, number][];
          excluded: number;
        }[];
      }>(id + "-history");
      const update = await fetch("/history-updates.json");
      if (update.ok) {
        const extra = (await update.json())[id] as typeof d.series;
        if (Array.isArray(extra))
          for (const row of extra) {
            if (
              row.period > d.series.at(-1)!.period &&
              row.cells.length &&
              row.cells.every(
                ([i, j, n]) =>
                  Number.isInteger(i) &&
                  Number.isInteger(j) &&
                  Number.isInteger(n) &&
                  n >= 5,
              )
            )
              d.series.push(row);
          }
      }
      if (ticket !== epoch.current) return;
      if (d.city !== id || !d.series.length) throw Error();
      install({
        city: id,
        name: cities[id].name,
        origin: "Monthly history",
        data: {
          dx: d.dx,
          dy: d.dy,
          excluded: d.series.reduce((sum, s) => sum + s.excluded, 0),
          rows: d.series.flatMap((s) =>
            s.cells.map(
              ([i, j, n]): [string, number, number, string, number] => [
                s.period,
                i,
                j,
                "Combined reports",
                n,
              ],
            ),
          ),
        },
      });
    } catch {
      if (ticket === epoch.current)
        setErr(
          "Monthly history unavailable. The current archive is still open.",
        );
    } finally {
      if (ticket === epoch.current) setBusy("");
    }
  }
  async function sample(id: City, linked = false, category = "", when = "") {
    invalidate();
    const ticket = epoch.current;
    setBusy("Opening archive…");
    try {
      const d = await archive(id);
      if (ticket === epoch.current) {
        setCity(["lon", "sf"].includes(id) ? id : "chi");
        install({
          data: d,
          city: id,
          name: cities[id].name,
          origin: "Archive",
        });
        if (
          when &&
          d.rows.some((r) => r[0] === when && (!category || r[3] === category))
        ) {
          setCat(category);
          setMonth(when);
        }
        if (linked) {
          const q = new URLSearchParams(location.search),
            m = q.get("month"),
            v = q.get("category");
          if (m && d.rows.some((r) => r[0] === m)) setMonth(m);
          if (v && d.rows.some((r) => r[3] === v)) setCat(v);
          const tab = q.get("mode"),
            prior = q.get("prior");
          if (tab && modes.includes(tab as (typeof modes)[number]))
            setMode(tab);
          if (prior && prior !== m && d.rows.some((r) => r[0] === prior))
            setPrior(prior);
          for (const [name, low, hi, fn] of [
            ["floor", 5, 100, setFloor],
            ["min", 2, 15, setMin],
            ["radius", 200, 5000, setRadius],
            ["k", 2, 12, setK],
            ["match", 100, 20000, setMatch],
          ] as const) {
            const n = Number(q.get(name));
            if (Number.isInteger(n) && n >= low && n <= hi) fn(n);
          }
        }
      }
    } catch {
      if (ticket === epoch.current) {
        setErr("Archive unavailable. Retry or import your own file.");
        setBusy("");
      }
    }
  }
  useEffect(() => {
    if (location.pathname === "/workspace") {
      const id = new URLSearchParams(location.search).get("city") || "chi";
      sample(Object.hasOwn(cities, id) ? (id as City) : "chi", true);
    }
    return cancel;
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("cm-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    if (!play) return;
    const timer = setInterval(() => {
      setReport(null);
      select(null);
      setPrior("");
      setMonth((m) => months[(months.indexOf(m) + 1) % months.length]);
    }, 1700);
    return () => clearInterval(timer);
  }, [play, months]);
  function importFile(inputs: FileList | null) {
    const files = Array.from(inputs || []),
      file = files[0];
    if (!file) return;
    invalidate();
    setBusy("Reading file…");
    const w = (worker.current = new Worker(
      new URL("./import.ts", import.meta.url),
      { type: "module" },
    ));
    w.onmessage = ({ data: msg }) => {
      if (worker.current !== w) return;
      if (msg.progress != null) setBusy("Reading " + msg.progress + "%");
      else if (msg.error) {
        cancel();
        setErr(msg.error);
      } else
        install({
          data: msg.data,
          city: null,
          name: "My dataset",
          origin: "Local",
        });
    };
    w.onerror = () => {
      cancel();
      setErr("File reader stopped. Use the converter for large datasets.");
    };
    w.postMessage({ file, year, files, dedup, metres });
  }
  async function fetchData(analysis = false) {
    invalidate();
    const ticket = epoch.current,
      ctrl = (request.current = new AbortController());
    setBusy(analysis ? "Comparing models…" : "Checking published records…");
    const timer = setTimeout(() => ctrl.abort(), 30000);
    async function get(url: string, body?: string) {
      const res = await fetch("/api/v1/" + url, {
        signal: ctrl.signal,
        ...(body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body,
            }
          : {}),
      });
      if (!res.headers.get("content-type")?.includes("application/json"))
        throw Error(
          "Analysis service unavailable. The local atlas still works.",
        );
      const d = await res.json();
      if (!res.ok) throw Error(d.detail || "Request failed");
      return d;
    }
    try {
      if (analysis) {
        const result = await get(
          "analyze",
          JSON.stringify({
            current: points,
            previous: prevPoints,
            radius,
            minimum: min,
            k: Math.min(k, points.length),
            match_distance: matchDistance,
          }),
        );
        if (epoch.current === ticket) setReport(result);
      } else {
        const [a, b] = await Promise.all(
          [offset(target, -1), target].map((m) =>
            get("month/" + city + "/" + m),
          ),
        );
        if (ticket === epoch.current)
          install({
            city,
            name: cities[city].name,
            origin: "Published",
            data: {
              ...b,
              excluded: a.excluded + b.excluded,
              rows: a.rows.concat(b.rows),
            },
          });
      }
    } catch (e) {
      if (ticket === epoch.current)
        setErr(
          ctrl.signal.aborted
            ? "Request timed out. Try the archive."
            : (e as Error).message,
        );
    } finally {
      clearTimeout(timer);
      if (ticket === epoch.current) setBusy("");
    }
  }
  function pickMonth(v: string) {
    invalidate();
    setPrior("");
    setMonth(v);
  }
  function pickCat(v: string) {
    invalidate();
    setCat(v);
  }
  function download(kind: string) {
    const base = "crimemosaic-" + month;
    const metadata = {
      city: src?.name,
      country: c?.country,
      algorithm: report ? model : null,
      exportedAt: new Date().toISOString(),
      excluded: data?.excluded,
      duplicates: data?.duplicates,
      conflicts: data?.conflicts,
      source: c?.link || "Local",
      gridScale: factor,
      origin: src?.origin,
      month,
      previous: hasPrior ? previous : null,
      category: cat || "All",
      grid: [data?.dy, data?.dx],
      reports: n,
      displayThreshold: mode === "Cluster lab" ? floor : 5,
      scope: c?.scope,
      units: "reported rows per grid cell",
      parameters: report
        ? { radius, minimum: min, k: Math.min(k, points.length), matchDistance }
        : null,
    };
    const labels = new Map(zone?.points.map((p) => [key(p), p.label]));
    if (kind === "JSON")
      save(
        base + ".json",
        JSON.stringify({ metadata, points, report }, null, 2),
      );
    if (kind === "GeoJSON")
      save(
        base + ".geojson",
        JSON.stringify({
          type: "FeatureCollection",
          metadata,
          features: points.map((p) => ({
            type: "Feature",
            geometry: polygon(p, data!.dx, data!.dy),
            properties: {
              count: p.count,
              centre_area: geo.place(p) || null,
              cluster: labels.get(key(p)) ?? null,
            },
          })),
        }),
      );
    if (kind === "CSV")
      save(
        base + ".csv",
        [
          "month,center_lat,center_lng,report_count,area,city,country,category,source,algorithm,cluster,grid_lat,grid_lng,threshold,exported_at,radius,minimum,k,match_distance",
          ...points.map((p) =>
            [
              month,
              p.lat,
              p.lng,
              p.count,
              geo.place(p),
              metadata.city,
              metadata.country,
              metadata.category,
              metadata.source,
              metadata.algorithm,
              labels.get(key(p)),
              data?.dy,
              data?.dx,
              metadata.displayThreshold,
              metadata.exportedAt,
              metadata.parameters?.radius,
              metadata.parameters?.minimum,
              metadata.parameters?.k,
              metadata.parameters?.matchDistance,
            ]
              .map(csvField)
              .join(","),
          ),
        ].join("\n"),
      );
    if (kind === "Print") {
      close();
      setCollapsed(false);
      setTimeout(() => window.print(), 150);
    }
  }
  const archiveLink =
    src?.origin === "Archive" && src.city
      ? location.origin +
        "/workspace?" +
        new URLSearchParams({
          city: src.city,
          month,
          category: cat,
          mode,
          prior,
          floor: String(floor),
          min: String(min),
          radius: String(radius),
          k: String(k),
          match: String(matchDistance),
        })
      : "";
  const canRun =
    points.length >= 2 && points.length <= 1200 && prevPoints.length <= 1200;
  const alert = err && (
    <p role="alert" className="error">
      {err}
    </p>
  );
  const current = (
    <select
      aria-label={annual ? "Year" : "Month"}
      value={month}
      onChange={(e) => pickMonth(e.target.value)}
    >
      {months.map((m) => (
        <option key={m} value={m}>
          {period(m)}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <header>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          CrimeMosaic
        </div>
        <nav>
          <button
            aria-pressed={screen === "world"}
            onClick={() => travel("world")}
          >
            <Globe2 />
            Globe
          </button>
          {route && screen !== "places" && screen !== "world" && (
            <button onClick={() => navigate(route)}>
              ← {route.city?.name || route.region?.name || route.country.name}
            </button>
          )}
          {screen === "india" && (
            <button aria-pressed="true" onClick={() => travel("india")}>
              India
            </button>
          )}

          {(screen === "atlas" ? modes : ["Atlas"]).map((v, i) => {
            const Icon = [MapPinned, ChartNoAxesCombined, Scan][i];
            return (
              <button
                key={v}
                aria-pressed={screen === "atlas" && mode === v}
                onClick={() => {
                  if (screen !== "atlas") {
                    if (src) travel("atlas");
                    else sample("chi");
                    return;
                  }
                  if (v !== mode) {
                    invalidate();
                    setMode(v);
                  }
                  setCollapsed(false);
                }}
              >
                <Icon />
                {v}
              </button>
            );
          })}
        </nav>
        <div className="actions">
          <button
            aria-label="About this atlas"
            title="Methods and sources"
            onClick={() => open("Methods")}
          >
            <Info />
          </button>
          <button aria-label="Toggle theme" onClick={() => setDark(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="primary"
            aria-label="Data sources"
            onClick={() => open("Data sources")}
          >
            <Database />
            <span>Data sources</span>
          </button>
        </div>
      </header>
      {screen === "places" && route ? (
        <Navigator
          key={JSON.stringify([
            route.country.code,
            route.region?.name,
            route.city?.name,
            route.area?.name,
            route.area?.lat,
            route.area?.lng,
          ])}
          route={route}
          change={navigate}
          exit={() => travel("world")}
          dark={dark}
          busy={busy}
          error={err}
          searchCrime={searchCrime}
          crimeQuery={crimeQuery}
          india={(field = 0) => {
            changeField(field);
            travel("india");
          }}
          openStats={(id, measure = "", district = "") => {
            focusDistrict(district);
            setMeasure(measure);
            openDistrict(id);
            view("districts");
          }}
          openArchive={(id, category, when) =>
            sample(id, false, category, when)
          }
        />
      ) : screen === "districts" ? (
        <Districts
          city={districtCity}
          key={districtCity}
          initialDistrict={initialDistrict}
          initialMeasure={initialMeasure}
          go={(v) => {
            focusDistrict("");
            setMeasure("");
            openDistrict(v);
          }}
          dark={dark}
          back={() => (route ? navigate(route) : travel("world"))}
        />
      ) : screen === "world" ? (
        <Globe
          enter={(country) => navigate({ country })}
          dark={dark}
          error={err}
          upload={() => open("Data sources")}
        />
      ) : screen === "india" ? (
        <India
          initialField={indiaField}
          initial={
            route?.country.code === "356" && route.region
              ? { state: route.region.name, district: route.city?.name || "" }
              : undefined
          }
          sample={sample}
          busy={busy}
          error={err}
        />
      ) : (
        <main className={collapsed ? "compact" : ""}>
          <aside>
            <button className="handle" onClick={() => setCollapsed(!collapsed)}>
              {collapsed ? "Show filters" : "Show map"} <ChevronDown />
            </button>
            <div ref={panel} className="scroll">
              <button className="city" onClick={() => open("Data sources")}>
                <div>
                  <small>
                    {c?.country || "Private session"} /{" "}
                    {src?.origin || "Loading"}
                  </small>
                  <h1>{src?.name || "CrimeMosaic"}</h1>
                </div>
                <ChevronDown />
              </button>
              {src && (
                <>
                  <Workspace url={archiveLink} />
                  {src.city &&
                    mode === "Atlas" &&
                    src.origin !== "Monthly history" &&
                    src.origin !== "Combined periods" && (
                      <FineGrid
                        key={src.city}
                        city={src.city}
                        period={month}
                        active={src.origin.startsWith("Fine")}
                        back={() => sample(src.city!)}
                        installGrid={(data, label, period) => {
                          install({
                            data,
                            name: src.name,
                            city: src.city,
                            origin: label,
                          });
                          setMonth(period);
                          setFloor(5);
                        }}
                      />
                    )}
                  <div id="signals" />
                  <div className="filters">
                    {current}
                    <select
                      aria-label="Category"
                      value={cat}
                      onChange={(e) => pickCat(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {[
                        ...new Set([
                          ...(cat ? [cat] : []),
                          ...categories.map(([v]) => v),
                        ]),
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                  {mode === "Atlas" &&
                    src.city &&
                    (adaptive || src.origin === "Monthly history") && (
                      <div className="availability">
                        <strong>
                          {src.origin === "Monthly history"
                            ? "Visible cells only · all types"
                            : factor > 1
                              ? factor + "× wider cells · approximate"
                              : "Original grid"}
                        </strong>
                        <small>
                          {period(month)} ·{" "}
                          {fmt(points.reduce((s, p) => s + p.count, 0))} mapped
                          of {fmt(n)}{" "}
                          {src.origin === "Monthly history"
                            ? "retained"
                            : "reports"}{" "}
                          · {unitName(src.city)} by cell centre
                        </small>
                        {factor > 1 && (
                          <small>
                            Grouped before the five-report cutoff. Area counts
                            use the original cell centres.
                          </small>
                        )}
                        {src.origin === "Archive" && (
                          <small>
                            {periodAge(month)} ·{" "}
                            {n
                              ? Math.round(
                                  (100 *
                                    points.reduce((s, p) => s + p.count, 0)) /
                                    n,
                                ) + "% of records visible on grid"
                              : "No records"}
                          </small>
                        )}
                        {src.origin === "Monthly history" && (
                          <small>
                            Small cells omitted. No category breakdown. Overlaps
                            the category archive.
                          </small>
                        )}
                        {geo.unavailable && (
                          <small role="alert">
                            Boundaries could not load. Reload to retry.
                          </small>
                        )}
                        {src.origin === "Archive" &&
                          cat &&
                          months.length > 1 && (
                            <>
                              {months.length > 3 && (
                                <button onClick={() => combine(3)}>
                                  Combine latest 3 periods
                                </button>
                              )}
                              <button onClick={() => combine(months.length)}>
                                Combine all {months.length} periods ·{" "}
                                {period(months[0])} – {period(months.at(-1)!)}
                              </button>
                            </>
                          )}
                        {src.origin === "Archive" &&
                          (src.city === "chi" || src.city === "sf") && (
                            <button
                              disabled={!!busy}
                              onClick={() =>
                                historyGrid(src.city as "chi" | "sf")
                              }
                            >
                              Monthly history · all types
                            </button>
                          )}
                        {src.origin !== "Archive" && (
                          <button
                            onClick={() =>
                              sample(
                                src.city!,
                                false,
                                cat === "Combined reports" ? "" : cat,
                                src.origin === "Combined periods"
                                  ? month.split("..")[1]
                                  : "",
                              )
                            }
                          >
                            Back to category archive
                          </button>
                        )}
                      </div>
                    )}
                  {summary.length > 0 && (
                    <AreaList
                      key={cat + month}
                      summary={summary}
                      cat={cat}
                      selected={rankArea}
                      choose={focusRank}
                    />
                  )}
                  {mode === "Atlas" &&
                    cat &&
                    !summary.length &&
                    !geo.unavailable &&
                    !points.length && (
                      <p role="status">
                        {n === 0
                          ? "No matching records in this period."
                          : "No qualifying map for this selection. Try combining periods or select another category."}
                      </p>
                    )}
                  {mode !== "Atlas" && (
                    <label className="compare">
                      Compare with{" "}
                      <select
                        aria-label="Compare with"
                        value={previous}
                        onChange={(e) => {
                          invalidate();
                          setPrior(e.target.value);
                        }}
                      >
                        {!hasPrior && (
                          <option value={previous}>Unavailable</option>
                        )}
                        {months
                          .filter((m) => m !== month)
                          .map((m) => (
                            <option key={m} value={m}>
                              {period(m)}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <div className="metric">
                    <div>
                      <small>
                        {src.origin === "Monthly history"
                          ? "Visible reports"
                          : annual
                            ? "Mapped FIR sample"
                            : "Reported records"}
                      </small>
                      <strong>{fmt(n)}</strong>
                    </div>
                    {hasPrior && old > 0 && (
                      <div className="delta">
                        <b>{change(n, old)}</b>
                        <span>vs {period(previous)}</span>
                      </div>
                    )}
                  </div>
                  {annual && (
                    <div className="coverageNote">
                      Partial Karnataka records ·{" "}
                      {Math.round(data!.dy * 111195)} m cells. Repeated
                      coordinates filtered. Changes may reflect reporting
                      coverage.
                    </div>
                  )}
                  <p className="sub">
                    {points.length} mapped{" "}
                    {points.length === 1 ? "cell" : "cells"} ·{" "}
                    {fmt(n - points.reduce((s, p) => s + p.count, 0))} records
                    below display threshold
                  </p>
                  <button
                    className="outline full"
                    onClick={() => open("Dataset quality")}
                  >
                    Dataset quality & totals
                  </button>
                  {src.city === "chi" && (
                    <button
                      className="text"
                      onClick={() => open("Community archives")}
                    >
                      Chicago community archives ↗
                    </button>
                  )}
                  {src.city === "chi" && (
                    <button
                      className="text"
                      onClick={() => open("Chicago history")}
                    >
                      25 years of reports & backtests ↗
                    </button>
                  )}
                  {mode === "Atlas" && (
                    <>
                      <section>
                        <div className="line">
                          <h2>Report categories</h2>
                          {cat && (
                            <button
                              className="text"
                              onClick={() => pickCat("")}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {categories.slice(0, 5).map(([v, num]) => (
                          <button
                            key={v}
                            className="cat"
                            aria-pressed={v === cat}
                            onClick={() => pickCat(v === cat ? "" : v)}
                          >
                            <span>{v}</span>
                            <b>{fmt(num)}</b>
                            <i
                              style={{
                                width: (100 * num) / categories[0][1] + "%",
                              }}
                            />
                          </button>
                        ))}
                      </section>
                      <section>
                        {factor === 1 &&
                          !summary.length &&
                          geo.ranked.length > 0 && (
                            <>
                              <h2>
                                {src.city === "lon"
                                  ? "Boroughs · partial coverage"
                                  : src.city === "blr"
                                    ? "BBMP wards"
                                    : unitName(src.city)}{" "}
                                · {geo.ranked.length}
                              </h2>
                              <p>
                                By mapped reports. Select an area to inspect its
                                busiest cell.
                              </p>
                              <input
                                className="areaFilter"
                                aria-label="Filter neighbourhoods"
                                placeholder={
                                  src.city === "blr"
                                    ? "Ward name or number"
                                    : "Search by area name"
                                }
                                value={areaFilter}
                                onChange={(e) => filterAreas(e.target.value)}
                              />
                              <div className="areaRanks">
                                {geo.ranked
                                  .filter((a) =>
                                    a.name
                                      .toLowerCase()
                                      .includes(
                                        areaFilter.trim().toLowerCase(),
                                      ),
                                  )
                                  .map(({ name, cells, count }) => (
                                    <button
                                      key={name}
                                      className="cell"
                                      aria-pressed={name === selectedName}
                                      onClick={() => {
                                        select({ ...cells[0] });
                                        if (innerWidth < 760)
                                          setCollapsed(true);
                                      }}
                                    >
                                      <span>{name}</span>
                                      <b>{fmt(count)}</b>
                                      <ChevronRight />
                                      <em
                                        style={{
                                          width:
                                            (count / geo.ranked[0].count) *
                                              100 +
                                            "%",
                                        }}
                                      />
                                    </button>
                                  ))}
                              </div>
                              <p>
                                {fmt(
                                  points.reduce((n, p) => n + p.count, 0) -
                                    geo.ranked.reduce((n, p) => n + p.count, 0),
                                )}{" "}
                                mapped reports outside matched areas. Each cell
                                is assigned by its centre.
                              </p>
                            </>
                          )}
                        <h2>Highest cell counts</h2>
                        {points.slice(0, 5).map((p) => (
                          <button
                            key={key(p)}
                            className="cell"
                            onClick={() => {
                              select(p);
                              if (innerWidth < 760) setCollapsed(true);
                            }}
                          >
                            <i style={{ background: shade(p.count) }} />
                            {geo.place(p) || hint(p) || fmtPos(p)}{" "}
                            <b>{fmt(p.count)}</b>
                            <ChevronRight />
                          </button>
                        ))}
                      </section>
                    </>
                  )}
                  {mode === "Compare" && (
                    <section>
                      <h2>Period comparison</h2>
                      {hasPrior && !!(points.length + prevPoints.length) && (
                        <button
                          className="outline full"
                          onClick={() => open("Side by side")}
                        >
                          Compare linked maps
                        </button>
                      )}
                      {!hasPrior ? (
                        <p>Choose another month to compare.</p>
                      ) : (
                        <>
                          <p>
                            {period(previous)} had <b>{fmt(old)}</b> reports.
                            The selected period has{" "}
                            <b>
                              {fmt(Math.abs(n - old))}{" "}
                              {n >= old ? "more" : "fewer"}
                            </b>
                            . Counts are unadjusted for month length.
                          </p>
                          <h3>Largest changes</h3>
                          <p className="sub">
                            Only cells with at least five reports in both
                            months.
                          </p>
                          {list
                            .map((p) => ({
                              p,
                              b:
                                prev.find((b) => key(p) === key(b))?.count || 0,
                            }))
                            .filter((x) => x.b)
                            .sort(
                              (a, b) =>
                                Math.abs(b.p.count - b.b) -
                                Math.abs(a.p.count - a.b),
                            )
                            .slice(0, 9)
                            .map(({ p, b }) => (
                              <button
                                key={key(p)}
                                className="cell"
                                onClick={() => {
                                  select(p);
                                  if (innerWidth < 760) setCollapsed(true);
                                }}
                              >
                                {geo.place(p) || hint(p) || fmtPos(p)}
                                <b>
                                  {b} → {p.count}
                                </b>
                              </button>
                            ))}
                          <p>
                            Grey cells have no visible counterpart. Cells below
                            threshold in the selected period are omitted.
                          </p>
                        </>
                      )}
                    </section>
                  )}
                  {mode === "Cluster lab" && (
                    <section>
                      <h2>Spatial clustering</h2>
                      <Suspense fallback={<p>Loading research tools…</p>}>
                        <Research
                          city={src.city}
                          now={points}
                          past={prevPoints}
                          period={month}
                          previous={previous}
                          radius={radius}
                          minimum={min}
                          k={k}
                          floor={floor}
                          category={cat}
                          name={src.name}
                        />
                      </Suspense>
                      {profile && (
                        <div className="fit">
                          <small>DBSCAN / {c?.name} · All categories</small>
                          <h3>
                            {profile.radius.toLocaleString("en-US")} m ·{" "}
                            {profile.minimum} cells · {profile.floor}+
                            reports/cell
                          </h3>
                          <p>
                            {profile.trials} settings tested over{" "}
                            {profile.months} earlier {annual ? "year" : "month"}
                            {profile.months === 1 ? "" : "s"}.{" "}
                            {annual ? "2023" : "June 2024"} check against the
                            original settings.
                          </p>
                          <table>
                            <thead>
                              <tr>
                                <th>{annual ? "2023" : "June"}</th>
                                <th>Original</th>
                                <th>City fit</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td>Zones</td>
                                <td>{profile.baseline.clusters}</td>
                                <td>{profile.evaluation.clusters}</td>
                              </tr>
                              <tr>
                                <td>Coverage</td>
                                <td>
                                  {(profile.baseline.coverage * 100).toFixed(1)}
                                  %
                                </td>
                                <td>
                                  {(profile.evaluation.coverage * 100).toFixed(
                                    1,
                                  )}
                                  %
                                </td>
                              </tr>
                              <tr>
                                <td>Stability</td>
                                <td>{profile.baseline.stability}</td>
                                <td>{profile.evaluation.stability}</td>
                              </tr>
                              <tr>
                                <td>Silhouette</td>
                                <td>{profile.baseline.silhouette ?? "—"}</td>
                                <td>{profile.evaluation.silhouette ?? "—"}</td>
                              </tr>
                            </tbody>
                          </table>
                          <p>
                            Coverage is the share of displayed reports grouped.
                            Stability measures agreement after removing cells.
                            These benchmarks stay fixed when you filter.
                          </p>
                          <button
                            className="outline full"
                            onClick={() => {
                              invalidate();
                              applyProfile(src.city);
                            }}
                          >
                            Restore city settings
                          </button>
                        </div>
                      )}
                      <button
                        className="outline full"
                        onClick={() => open("Chicago study")}
                      >
                        <BookOpen />
                        Chicago benchmark study
                      </button>
                      {(
                        [
                          ["Reports per cell", floor, 5, 100, 5, setFloor],
                          ["Radius (m)", radius, 200, 5000, 100, setRadius],
                          ["Minimum cells", min, 2, 15, 1, setMin],
                          [
                            "Match limit (m)",
                            matchDistance,
                            100,
                            20000,
                            100,
                            setMatch,
                          ],
                          [
                            "K-Means centres",
                            Math.max(2, Math.min(k, points.length)),
                            2,
                            Math.max(2, Math.min(12, points.length)),
                            1,
                            setK,
                          ],
                        ] as const
                      ).map(([label, val, low, hi, step, set]) => (
                        <label className="slider" key={label}>
                          {label}
                          <b>{val}</b>
                          <input
                            type="range"
                            min={low}
                            max={hi}
                            step={step}
                            value={val}
                            onChange={(e) => {
                              invalidate();
                              set(+e.target.value);
                            }}
                          />
                        </label>
                      ))}
                      <p>
                        {canRun
                          ? "Sends aggregate cell centres and counts for both periods to the analysis API."
                          : "Select 2–1,200 cells and up to 1,200 comparison cells. Adjust the threshold or category."}
                      </p>
                      <button
                        className="primary full"
                        disabled={!canRun || !!busy}
                        onClick={() => fetchData(true)}
                      >
                        <Scan />
                        {busy || "Run both models"}
                      </button>
                      {zone && (
                        <>
                          <div className="switch">
                            {(["dbscan", "kmeans"] as const).map((m) => (
                              <button
                                key={m}
                                aria-pressed={model === m}
                                onClick={() => {
                                  select(null);
                                  setModel(m);
                                }}
                              >
                                {m === "dbscan" ? "DBSCAN" : "K-Means"}
                              </button>
                            ))}
                          </div>
                          <p>
                            <b>{zone.zones.length} zones</b> · {fmt(zone.noise)}{" "}
                            unassigned reports
                            <br />
                            Silhouette {zone.silhouette ?? "unavailable"} ·{" "}
                            {zone.ms} ms compute
                          </p>
                          <p>
                            Rows show weighted centres and distance from the
                            nearest matched centre in{" "}
                            {hasPrior
                              ? period(previous)
                              : "an unavailable period"}
                            . {zone.unmatched_previous} unmatched prior centres.
                          </p>
                          {zone.zones.map((z) => (
                            <button
                              className="cell"
                              key={z.id}
                              onClick={() => {
                                select(z);
                                if (innerWidth < 760) setCollapsed(true);
                              }}
                            >
                              <i
                                style={{
                                  background: palette[z.id % palette.length],
                                }}
                              />
                              {geo.place(z) || "Zone " + (z.id + 1)} · {z.count}
                              <b>
                                {z.metres == null
                                  ? "No pair"
                                  : fmt(z.metres) + " m"}
                              </b>
                            </button>
                          ))}
                        </>
                      )}
                    </section>
                  )}
                  {!points.length && (
                    <p className="error">
                      No cells meet these filters. Try a different period or
                      category.
                    </p>
                  )}
                  {zone && (
                    <p>
                      Grouped {(zone.coverage * 100).toFixed(1)}% of eligible
                      reports · {zone.sample_size} silhouette samples{" "}
                      {zone.effective_k != null
                        ? "· Effective K " + zone.effective_k
                        : ""}
                    </p>
                  )}
                  <section className="source">
                    <small>Source & coverage</small>
                    <p>
                      {month} · {periodAge(month)}. Reporting delays and
                      revisions may apply.
                    </p>
                    {archiveLink && (
                      <p>
                        <a href={archiveLink} target="_blank" rel="noreferrer">
                          Permalink to these filters ↗
                        </a>
                      </p>
                    )}
                    <p>
                      {c ? (
                        <a href={c.link} target="_blank" rel="noreferrer">
                          {c.source} ↗
                        </a>
                      ) : (
                        "Local file"
                      )}
                      <br />
                      {c?.scope || "Raw file stays in this tab."}
                    </p>
                    <p>
                      {fmt(data!.excluded)} excluded ·{" "}
                      {data!.duplicates != null
                        ? fmt(data!.duplicates) + " duplicates removed"
                        : src.origin === "Local"
                          ? "No deduplication"
                          : "Geolocated rows only"}
                      {data!.conflicts
                        ? " · " + fmt(data!.conflicts) + " conflicting groups"
                        : ""}
                      {data!.missingIds
                        ? " · " + fmt(data!.missingIds) + " missing IDs"
                        : ""}
                      {data!.outsideYear
                        ? " · " + fmt(data!.outsideYear) + " outside year"
                        : ""}
                    </p>
                  </section>
                </>
              )}
              {!modal && alert}
            </div>
            <footer>
              <button onClick={() => open("Export")} disabled={!points.length}>
                <Download /> Export
              </button>
              <button onClick={() => open("Methods")}>
                <BookOpen /> Methods
              </button>
            </footer>
          </aside>
          <article>
            {src && (
              <AtlasMap
                scaleFactor={factor}
                rankArea={rankArea}
                focusRank={focusRank}
                summary={summary}
                typesFor={typesFor}
                period={month}
                category={cat}
                fine={
                  src.origin.startsWith("Fine") ||
                  src.origin === "Monthly history"
                }
                archiveLink={archiveLink}
                {...{
                  city: src.city,
                  mode,
                  points,
                  previous: prevPoints,
                  selected,
                  select,
                  dark,
                  report: zone,
                  reset,
                  geo,
                  hint,
                  dx: data!.dx,
                  dy: data!.dy,
                }}
              />
            )}
            {busy && !modal && (
              <div className="loading" role="status">
                {busy}
              </div>
            )}
            {selected && (
              <div className="popup">
                <button
                  aria-label="Close selection"
                  onClick={() => select(null)}
                >
                  <X />
                </button>
                <small>
                  {period(month)} ·{" "}
                  {"cells" in selected ? "Cluster" : "Grid centre"}
                </small>
                <strong>
                  {selectedName || hint(selected) || c?.name || "Selected cell"}
                </strong>
                <span>{[c?.name, c?.country].filter(Boolean).join(" · ")}</span>
                <b>
                  {fmt(selected.count)} reports ·{" "}
                  {"cells" in selected
                    ? String(selected.cells) + " cells"
                    : Math.round(data!.dy * 111195) +
                      " × " +
                      Math.round(
                        data!.dx *
                          111195 *
                          Math.cos((selected.lat * Math.PI) / 180),
                      ) +
                      " m grid"}
                </b>
                {hint(selected) && !("cells" in selected) && (
                  <span>
                    {annual
                      ? "Most frequent filing unit"
                      : "Most frequent street label"}{" "}
                    · {hint(selected)}
                  </span>
                )}
                {selectedArea && !("cells" in selected) && (
                  <span>
                    {fmt(selectedArea.count)} mapped in area ·{" "}
                    {selectedArea.cells.length} cells
                  </span>
                )}
                {!("cells" in selected) && (
                  <TypeBars
                    types={typesFor(selected)}
                    total={selected.count}
                    combined={
                      !!src?.origin.startsWith("Fine") ||
                      src?.origin === "Monthly history"
                    }
                  />
                )}
                <span>
                  {fmtPos(selected)}{" "}
                  {c && (
                    <a
                      href={
                        "https://www.openstreetmap.org/#map=16/" +
                        selected.lat +
                        "/" +
                        selected.lng
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      Street map ↗
                    </a>
                  )}
                </span>
                {paired && (
                  <p>
                    {paired.count} in {period(previous)} ·{" "}
                    {change(selected.count, paired.count)}
                  </p>
                )}
              </div>
            )}
            {src && (
              <div className="timeline">
                <button
                  aria-label={play ? "Pause" : "Play history"}
                  disabled={
                    months.length < 2 || mode === "Cluster lab" || !!busy
                  }
                  onClick={() => setPlay(!play)}
                >
                  {play ? <Pause /> : <Play />}
                </button>
                <div>
                  <small>
                    {src.origin} ·{" "}
                    {month.includes("..")
                      ? "range"
                      : annual
                        ? "annual"
                        : "monthly"}
                  </small>
                  <b>{period(month)}</b>
                </div>
                <div className="bars">
                  {months.map((m, i) => (
                    <button
                      key={m}
                      aria-label={"View " + period(m)}
                      aria-pressed={month === m}
                      title={period(m) + " · " + fmt(counts[i])}
                      onClick={() => pickMonth(m)}
                    >
                      <i
                        style={{
                          height: Math.max(
                            4,
                            (26 * counts[i]) / Math.max(1, ...counts),
                          ),
                        }}
                      />
                      <span>
                        {months.length <= 12
                          ? annual
                            ? m
                            : period(m).slice(0, 3)
                          : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </article>
        </main>
      )}
      <dialog ref={dialog} onCancel={close} aria-label={modal || "Details"}>
        <div className="line">
          <h2>{modal}</h2>
          <button onClick={close} aria-label="Close dialog">
            <X />
          </button>
        </div>
        {modal === "Chicago history" && <History />}
        {modal === "Community archives" && <Communities />}
        {modal === "Dataset quality" && src && (
          <Quality
            data={src.data}
            name={src.name}
            months={months}
            counts={counts}
            cat={cat}
          />
        )}
        {modal === "Side by side" && data && (
          <Pair
            now={points}
            then={prevPoints}
            {...{ month, previous, data, dark }}
          />
        )}
        {modal === "Data sources" && (
          <>
            <h3>Open a historical archive</h3>
            <button className="dataset" onClick={() => travel("india")}>
              <MapPin />
              <div>
                <b>India</b>
                <span>2017 – 2022 · Annual district tables</span>
              </div>
              <ArrowUpRight />
            </button>
            {(Object.keys(cities) as City[]).map((id) => (
              <button
                key={id}
                className="dataset"
                disabled={!!busy}
                onClick={() => sample(id)}
              >
                <MapPin />
                <div>
                  <b>{cities[id].name}</b>
                  <span>
                    {cityPeriod(id)} · {cities[id].country}
                  </span>
                </div>
                <ArrowUpRight />
              </button>
            ))}
            <section>
              <h3>Check a public release</h3>
              <p>
                Request two adjacent months from the publisher. Releases lag and
                may be incomplete. GPS tracks your device only.
              </p>
              <div className="filters">
                <select
                  aria-label="Publisher"
                  value={city}
                  onChange={(e) => setCity(e.target.value as City)}
                >
                  {(["chi", "sf", "lon"] as City[]).map((id) => (
                    <option key={id} value={id}>
                      {cities[id].name}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Release month"
                  type="month"
                  value={target}
                  min="2018-02"
                  onChange={(e) => setTarget(e.target.value)}
                />
              </div>
              <button
                disabled={!target || !!busy}
                className="outline full"
                onClick={() => fetchData()}
              >
                <RefreshCw />
                Fetch reports
              </button>
            </section>
            <section>
              <h3>Import from your computer</h3>
              <p>
                Choose a CSV, JSON array or prepared atlas. Include Date,
                Latitude, Longitude and optionally Primary Type. Use ISO dates
                or US month/day/year.
              </p>
              <label>
                Year for CSV or raw JSON{" "}
                <input
                  aria-label="Import year"
                  type="number"
                  min="1900"
                  max="2100"
                  placeholder="All"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
              </label>
              <label>
                Raw import grid
                <select
                  value={metres}
                  onChange={(e) => setMetres(+e.target.value)}
                >
                  <option value={0}>Chicago reference grid</option>
                  {[100, 250, 500, 1000, 2000, 5000].map((m) => (
                    <option value={m} key={m}>
                      ≈ {m} m at first valid latitude
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={dedup}
                  onChange={(e) => setDedup(e.target.checked)}
                />{" "}
                Deduplicate raw ID / Incident ID across files
              </label>
              <p>
                Choose CSV files from one source, or one JSON file. First valid
                ID in the selected year wins. Rows without IDs count separately.
                Prepared files keep their grid and totals.
              </p>
              <label
                className="drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  importFile(e.dataTransfer.files);
                }}
              >
                <Upload />
                Drop a file or browse
                <input
                  disabled={!!busy}
                  type="file"
                  multiple
                  accept=".csv,.json"
                  onChange={(e) => {
                    importFile(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              <p>
                CSV streams locally in 1 MiB chunks. Select one year for large
                files. By default each valid row counts. For overlapping Chicago
                CSVs or ZIP archives,{" "}
                <a target="_blank" href={repo + "#large-files"}>
                  prepare a deduplicated file
                </a>
                . JSON limit 32 MB. Filter by year to limit memory. For large
                sources keep this tab open until the import finishes.
              </p>
              <p>
                Only run clustering if you agree to send grouped cells to the
                API. External basemaps request tiles for the visible area.
              </p>
            </section>
            {busy && (
              <button className="primary full" onClick={cancel}>
                {busy} · Cancel
              </button>
            )}
            {alert}
          </>
        )}

        {modal === "Chicago study" && (
          <>
            <small>Archived benchmark · June 2024</small>
            <p>
              How much does the algorithm change the map? We used the same{" "}
              {study.cells} Chicago cells with at least 15 reports each. Each
              grid centre gets one vote in this offline experiment.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Zones</th>
                  <th>Noise cells</th>
                  <th>Silhouette</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(study.spatial).map(([name, row]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{row.clusters}</td>
                    <td>{row.noise_cells}</td>
                    <td>{"silhouette" in row ? row.silhouette : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Noise is excluded from silhouette. A dash means too few groups.
              HDBSCAN leaves half these cells out, so a similar score does not
              mean similar coverage.
            </p>
            <h3>Geographic pattern</h3>
            <p>
              June report counts in observed cells show positive spatial
              autocorrelation (Moran’s I {study.moran_i}, one-sided permutation
              p = {study.permutation_p}). The test uses a 1.6 km neighbourhood
              and 199 shuffles. It does not adjust for population.
            </p>
            <h3>Time matters</h3>
            <p>
              Across January–June, grouping cells with 35+ reports using a 1.6
              km and one-month neighbourhood yielded {study.space_time.clusters}{" "}
              space-time clusters with {study.space_time.noise} unassigned
              cell-months.
            </p>
            <h3>Forecast check</h3>
            <p>
              On the three citywide monthly totals from April through June, the
              previous month baseline missed by{" "}
              {fmt(study.backtest.previous_month.mae)} reports on average. The
              trailing three-month mean missed by{" "}
              {fmt(study.backtest.trailing_3.mae)}. Three trials are too few to
              justify a public forecast.
            </p>
            <a href={repo + "/blob/main/scripts/study.py"}>
              Inspect the experiment ↗
            </a>
          </>
        )}

        {modal === "Methods" && (
          <>
            <h3>How to read the city maps</h3>
            <p>
              Areas group visible grid cells by the neighbourhood or borough
              containing their centre. Select an area to zoom to its busiest
              cell. Boundaries are simplified and may cut across cells.
              Unmatched cells retain their grid footprint. London covers only a
              small part of each borough. The colours rank mapped counts within
              this selection, without population adjustment.
            </p>
            <p>
              Boundaries from the City of Chicago and{" "}
              <a href="https://insideairbnb.com/get-the-data/">Inside Airbnb</a>
              . DBSCAN defaults are tuned for each archive on earlier{" "}
              {annual ? "year" : "month"}s. The final period is an exploratory
              comparison, not a predictive accuracy test.
            </p>
            <p>
              Heat smooths visible counts over neighbouring cell centres.
              Colours are relative to the selected period and category, not
              comparable across maps. For large or dispersed imports, use Grid.
            </p>
            <p>
              Each marker counts reported rows within a grid cell. Colours
              indicate volume. They do not estimate personal safety. Unreported
              events, enforcement practices and population differences affect
              the patterns.
            </p>
            <p>
              Cells with fewer than five matching rows are hidden. Totals
              include them. Grid sizes in degrees vary by source. Circles mark
              cell centres, not individual addresses. Dates follow each
              publisher’s calendar. City totals are not directly comparable.
            </p>
            <h3>Comparing clusters</h3>
            <p>
              DBSCAN groups nearby grid centres, including the centre itself in
              the minimum. K-Means weights each centre by report count. Local
              distances use an equirectangular approximation. Silhouette uses up
              to 100 sampled query cells, excluding noise, without weights.
            </p>
            <p>
              Centre pairs are matched greedily by shortest distance within the
              independent match limit. Lines show differences between weighted
              centres, not tracked people or proven migration. Recorded times
              cover both periods and model scoring on the server.
            </p>
            <h3>Location & privacy</h3>
            <p>
              Choose Locate me to show a blue marker and accuracy circle while
              this map is open. Stop clears your location. The app keeps fixes
              in memory only and excludes them from network requests and
              exports. Online maps request tiles for the area you browse. If
              your location is off screen, tiles pause before the map moves and
              resume after the previous view is restored.
            </p>
            <h3>Sources</h3>
            <p>
              The globe shows archive coverage, not risk. Geography via Natural
              Earth and{" "}
              <a href="https://github.com/topojson/world-atlas">World Atlas</a>.
              India uses an independent user-supplied district compilation
              labelled NCRB, 2017–2022. See the India view for definitions.
              Montréal and Buenos Aires are archived extracts.
            </p>
            {Object.values(cities).map((v) => (
              <p key={v.name}>
                <a target="_blank" rel="noreferrer" href={v.link}>
                  {v.source} ↗
                </a>
                <br />
                {v.scope}
              </p>
            ))}
            <p>
              Contains public sector information licensed under the{" "}
              <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">
                Open Government Licence v3.0
              </a>
              . Chicago{" "}
              <a href="https://data.cityofchicago.org/d/igwz-8jzy">
                community areas
              </a>{" "}
              simplified for context.
            </p>
            <section>
              <h3>KASKr · CrimeMosaic</h3>
              <p>
                Ankita · machine learning
                <br />
                Kunal · backend and data
                <br />
                Sreemoyee · frontend
                <br />
                Krishnendu · deployment and testing
              </p>
              <a href={repo}>Repository &amp; methodology ↗</a>
            </section>
          </>
        )}
        {modal === "Export" && (
          <>
            <p>
              {src?.name} · {period(month)} · {cat || "All categories"}
              <br />
              {points.length} displayed cells. No GPS or individual records.
            </p>
            {["CSV", "GeoJSON", "JSON", "Print"].map((v, i) => (
              <button className="dataset" key={v} onClick={() => download(v)}>
                <FileDown />
                <div>
                  <b>{v}</b>
                  <span>
                    {
                      [
                        "Grid centres and counts",
                        "Map geometry for GIS",
                        "Parameters and any model results",
                        "Print view or save to PDF",
                      ][i]
                    }
                  </span>
                </div>
                <ArrowRight />
              </button>
            ))}
          </>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

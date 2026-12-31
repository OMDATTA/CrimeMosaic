import { Locator, pins } from "./Locator";
import { districtCities, DistrictCity } from "./Districts";
import { countriesInfo, Context } from "./Context";
import { cityPeriod } from "./data";
import { useEffect, useRef, useState } from "react";
import {
  geoOrthographic,
  geoPath,
  geoGraticule10,
  geoCentroid,
  geoContains,
  geoDistance,
} from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import dataUrl from "world-atlas/countries-50m.json?url";
import simple from "world-atlas/countries-110m.json";
import {
  ArrowUpRight,
  Plus,
  Minus,
  RotateCcw,
  Upload,
  Search,
  Globe2,
} from "lucide-react";
import { cities, City } from "./data";
function geography(raw: unknown) {
  const map = raw as Topology<{
    countries: GeometryCollection<{ name: string }>;
  }>;
  return {
    countries: feature(map, map.objects.countries).features,
    borders: mesh(map, map.objects.countries, (a, b) => a !== b),
  };
}
const low = geography(simple);
let high = low;
const detailed = fetch(dataUrl)
  .then((r) => r.json())
  .then((raw) => {
    high = geography(raw);
  })
  .catch(() => {});
const grid = geoGraticule10();
const sphere = { type: "Sphere" } as const;
const regions = {
  ...cities,
  india: { name: "India", country: "India", lat: 22.4, lng: 79 },
};
type Region = keyof typeof regions;
const archives: Region[] = [
  "india",
  "blr",
  "lon",
  "mtl",
  "chi",
  "sf",
  "ba",
  "ny",
  "la",
  "bir",
  "lee",
  "bri",
  "car",
  "mys",
  "hub",
  "mng",
  "bel",
  "kal",
];
const iso: Record<string, Region[]> = {
  "356": ["india", "blr", "mys", "hub", "bel", "kal", "mng"],
  "826": ["lon", "bir", "lee", "bri", "car"],
  "124": ["mtl"],
  "840": ["chi", "sf", "ny", "la"],
  "032": ["ba"],
};
const countryList = () =>
  high.countries
    .map((f) => ({
      name: countriesInfo[String(f.id)]?.[0] ?? f.properties.name,
      center: countriesInfo[String(f.id)]
        ? ([countriesInfo[String(f.id)][3], countriesInfo[String(f.id)][2]] as [
            number,
            number,
          ])
        : geoCentroid(f),
      code: String(f.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
const places = archives.map((id) => ({
  name: regions[id].name,
  center: [regions[id].lng, regions[id].lat] as [number, number],
  code: id,
}));
export default function Globe({
  openDistrict,
  select,
  busy,
  error,
  upload,
  dark,
}: {
  openDistrict: (id: DistrictCity) => void;
  select: (id: Region) => void;
  busy: string;
  error: string;
  upload: () => void;
  dark: boolean;
}) {
  const [loc, locate] = useState<{
    name: string;
    code: string;
    center: [number, number];
  }>();
  const ref = useRef<HTMLCanvasElement>(null),
    labels = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(""),
    [country, setCountry] = useState(""),
    [search, setSearch] = useState(false);
  const [focus, setFocus] = useState<Region | null>(null);
  const controls = useRef({
    move: (x: number, y: number, z: number) => {},
    zoom: (factor: number) => {},
  });
  const [countries, update] = useState(countryList);
  const aliases: Record<string, string> = {
    "356": "Karnataka Bangalore Delhi",
    "840": "USA California Illinois",
    "826": "UK England Wales",
    "410": "Korea Seoul",
    "392": "Tokyo",
    "724": "Barcelona Madrid",
    "250": "Paris Marseille Lyon",
    "276": "Berlin",
    "124": "Toronto Vancouver Ontario Alberta Quebec",
    "032": "Rosario Santa Fe Mendoza Córdoba",
    blr: "Bangalore",
    mys: "Mysore",
    mng: "Mangalore",
  };
  const matches = [
    ...pins,
    ...countries,
    ...places.filter((f) => f.code !== "india"),
  ]
    .filter((f) =>
      norm(
        f.name +
          " " +
          (pins.find((p) => p.code === f.code)?.alias || "") +
          " " +
          (aliases[f.code] || ""),
      ).includes(norm(query.trim())),
    )
    .slice(0, 7);
  const highlighted = useRef("");

  const active = countries.find((c) => c.name === country);
  highlighted.current = active?.code || "";
  const [hover, setHover] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
  }, [active?.code, focus]);
  useEffect(() => {
    const node = ref.current!,
      ctx = node.getContext("2d")!,
      badges = labels.current!;
    const projection = geoOrthographic(),
      path = geoPath(projection, ctx);
    let w = 0,
      h = 0,
      x = -24,
      y = 23,
      z = 1,
      anim = 0,
      finish = 0,
      drag: { x: number; y: number; a: number; b: number } | null = null;
    const limit = (n: number, a: number, b: number) =>
      Math.min(b, Math.max(a, n));
    function draw(moving = false) {
      const r = Math.min(w * 0.42, h * 0.414) * z,
        cx = w * 0.5,
        cy = h * 0.5;
      if (!r) return;
      const geo = moving && z < 1.65 ? low : high;
      projection
        .scale(r)
        .translate([cx, cy])
        .rotate([-x, -y, 0])
        .precision(moving ? 1.2 : 0.38);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      const halo = ctx.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.14);
      halo.addColorStop(0, "#5ce6ff75");
      halo.addColorStop(0.35, "#47b9ea22");
      halo.addColorStop(1, "#1271b000");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#56858e65";
      ctx.lineWidth = 0.7;
      for (const delta of [7, 18]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r + delta, 0, 7);
        ctx.stroke();
      }
      ctx.translate(cx, cy);
      for (let i = 0; i < 120; i++) {
        ctx.rotate(Math.PI / 60);
        ctx.beginPath();
        ctx.moveTo(0, -r - 18);
        ctx.lineTo(0, -r - (i % 5 ? 14 : 9));
        ctx.stroke();
      }
      ctx.restore();
      const sea = ctx.createRadialGradient(
        cx - r * 0.34,
        cy - r * 0.4,
        1,
        cx,
        cy,
        r,
      );
      sea.addColorStop(0, "#27678c");
      sea.addColorStop(0.76, "#0b3453");
      sea.addColorStop(1, "#06192f");
      ctx.beginPath();
      path(sphere);
      ctx.fillStyle = sea;
      ctx.fill();
      ctx.strokeStyle = "#98d1db36";
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      path(grid);
      ctx.stroke();
      for (const f of geo.countries) {
        ctx.fillStyle =
          highlighted.current && highlighted.current === String(f.id)
            ? "#eabc71"
            : countriesInfo[String(f.id)]
              ? "#55b9a4"
              : dark
                ? "#345b67"
                : "#416978";
        ctx.beginPath();
        path(f);
        ctx.fill();
      }
      ctx.beginPath();
      path(geo.borders);
      ctx.strokeStyle = "#102f3fcc";
      ctx.lineWidth = 0.7;
      ctx.stroke();
      const shade = ctx.createRadialGradient(
        cx - r * 0.29,
        cy - r * 0.39,
        0,
        cx,
        cy,
        r * 1.07,
      );
      shade.addColorStop(0, "#e0fff515");
      shade.addColorStop(0.67, "#01112705");
      shade.addColorStop(0.93, "#01132b73");
      shade.addColorStop(1, "#88ffff61");
      ctx.beginPath();
      path(sphere);
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.strokeStyle = "#88d7e6";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const used: { x: number; y: number; w: number }[] = [];
      [...places, ...pins].forEach(({ code: id, name, center: p }, i) => {
        const local = i >= places.length;
        const tag = badges.children[i] as HTMLElement;
        const [px, py] = projection(p)!;
        tag.hidden = true;
        if (
          z < 2.3 &&
          [
            "mys",
            "mng",
            "hub",
            "bel",
            "kal",
            "lee",
            "bir",
            "car",
            "bri",
          ].includes(id)
        )
          return;
        if (
          geoDistance([x, y], p) > 1.565 ||
          px < 0 ||
          px > w ||
          py < 0 ||
          py > h
        )
          return;
        if (
          local &&
          z < 2 &&
          !["madrid", "berlin", "tokyo", "dc"].includes(id)
        ) {
          ctx.beginPath();
          ctx.arc(px, py, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = "#bcfbf9";
          ctx.fill();
          return;
        }
        const left = px < cx - 30,
          space = ctx.measureText(name).width * 1.23 + 24;
        const sx = limit(px + (left ? -space - 18 : 18), 4, w - space - 4);
        let sy = py - 13;
        for (let j = 0; j < 9; j++) {
          sy = py - 13 + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * 31;
          if (
            sy < 4 ||
            sy > h - 38 ||
            used.some(
              (q) =>
                sx < q.x + q.w + 4 &&
                sx + space > q.x &&
                Math.abs(q.y - sy) < 30,
            )
          )
            continue;
          used.push({ x: sx, y: sy, w: space });
          tag.hidden = false;
          tag.style.left = sx + "px";
          tag.style.top = sy + "px";
          tag.style.width = space + "px";
          ctx.strokeStyle = local ? "#85eeec" : "#f7ce8a";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx + space * 0.5, sy + 13);
          ctx.stroke();
          break;
        }
        for (const [radius, color] of [
          [10, local ? "#5cffff36" : "#ffae5036"],
          [5, local ? "#27cdcb" : "#ffac53"],
          [2.6, "#fff8d6"],
        ] as const) {
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, 7);
          ctx.fillStyle = color;
          ctx.fill();
        }
      });
    }
    function next() {
      cancelAnimationFrame(anim);
      anim = requestAnimationFrame(() => draw(true));
      clearTimeout(finish);
      finish = window.setTimeout(() => draw(), 140);
    }
    function move(lon: number, lat: number, zoom: number) {
      cancelAnimationFrame(anim);
      clearTimeout(finish);
      const a = x,
        b = y,
        c = z,
        t = performance.now(),
        diff = ((lon - x + 540) % 360) - 180;
      function frame(now: number) {
        const f = matchMedia("(prefers-reduced-motion:reduce)").matches
            ? 1
            : Math.min(1, (now - t) / 620),
          v = f * f * (3 - 2 * f);
        x = a + diff * v;
        y = b + (lat - b) * v;
        z = c + (zoom - c) * v;
        draw(f < 1);
        if (f < 1) anim = requestAnimationFrame(frame);
      }
      anim = requestAnimationFrame(frame);
    }
    function zoom(n: number) {
      z = limit(z * n, 0.65, 12);
      next();
    }
    controls.current = { move, zoom };
    function resize() {
      const d = Math.min(2, devicePixelRatio);
      w = node.clientWidth;
      h = node.clientHeight;
      node.width = w * d;
      node.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.font = "600 11px sans-serif";
      draw();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    let live = true;
    detailed.then(() => {
      if (live) {
        update(countryList());
        draw();
      }
    });
    const pointers = new Map<number, [number, number]>();
    const gap = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    };
    let lastHover = 0;
    node.onpointerleave = () => setHover("");
    node.onpointerdown = (e) => {
      setHover("");
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size > 1) {
        node.setPointerCapture(e.pointerId);
        drag = null;
        return;
      }
      node.setPointerCapture(e.pointerId);
      cancelAnimationFrame(anim);
      drag = { x: e.clientX, y: e.clientY, a: x, b: y };
    };
    node.onpointermove = (e) => {
      if (pointers.has(e.pointerId)) {
        const before = gap();
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        if (before > 0 && gap() > 0) {
          zoom(gap() / before);
          return;
        }
      }
      if (!drag) {
        if (e.pointerType === "mouse" && performance.now() - lastHover > 70) {
          lastHover = performance.now();
          const p = projection.invert!([e.offsetX, e.offsetY]);
          const f =
            p &&
            Math.hypot(e.offsetX - w / 2, e.offsetY - h / 2) <
              projection.scale()
              ? low.countries.find((f) => geoContains(f, p))
              : null;
          setHover(
            f ? countriesInfo[String(f.id)]?.[0] || f.properties.name : "",
          );
        }
        return;
      }
      const speed = 145 / Math.min(w, h) / z;
      x = ((((drag.a - (e.clientX - drag.x) * speed) % 360) + 540) % 360) - 180;
      y = limit(drag.b + (e.clientY - drag.y) * speed, -89, 89);
      next();
    };
    node.onpointerup = (e) => {
      pointers.delete(e.pointerId);
      if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
        const rect = node.getBoundingClientRect(),
          px = e.clientX - rect.left,
          py = e.clientY - rect.top;
        const point = projection.invert!([px, py]);
        if (point && Math.hypot(px - w / 2, py - h / 2) <= projection.scale()) {
          const near = pins
            .map((pin) => ({
              pin,
              d: geoDistance(pin.center, point) * projection.scale(),
            }))
            .sort((a, b) => a.d - b.d)[0];
          if (near.d < 7) {
            drag = null;
            pick(near.pin);
            return;
          }
          const f = high.countries.find((f) => geoContains(f, point));
          if (!f) next();
          setCountry(
            countriesInfo[String(f?.id)]?.[0] || f?.properties.name || "",
          );
          setFocus(null);
          setSearch(false);
          setQuery("");
        }
      }
      drag = null;
    };
    node.onpointercancel = (e) => {
      pointers.delete(e.pointerId);
      drag = null;
    };
    node.onwheel = (e) => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 0.88 : 1.13);
    };
    node.onkeydown = (e) => {
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        x += e.key === "ArrowRight" ? 12 : e.key === "ArrowLeft" ? -12 : 0;
        y = limit(
          y + (e.key === "ArrowUp" ? 10 : e.key === "ArrowDown" ? -10 : 0),
          -89,
          89,
        );
        next();
      }
    };
    return () => {
      live = false;
      observer.disconnect();
      node.onpointerleave = null;
      cancelAnimationFrame(anim);
      clearTimeout(finish);
      node.onpointerup =
        node.onpointerdown =
        node.onpointermove =
        node.onwheel =
        node.onkeydown =
        node.onpointercancel =
          null;
    };
  }, [dark]);
  useEffect(() => {
    if (active)
      controls.current.move(
        ...active.center,
        ["356", "826", "392", "410", "250", "276", "724"].includes(active.code)
          ? 3.25
          : active.code === "124"
            ? 1.15
            : 1.55,
      );
  }, [active, dark]);
  function pick(p: (typeof countries)[number]) {
    setQuery("");
    setSearch(false);
    if (pins.some((pin) => pin.code === p.code)) {
      controls.current.move(...p.center, 5);
      locate(p);
      return;
    }
    if (archives.includes(p.code as Region)) {
      setFocus(p.code as Region);
      setCountry("");
      controls.current.move(...p.center, 1.55);
    } else {
      setFocus(null);
      setCountry(p.name);
    }
  }
  const options = focus ? [focus] : active ? iso[active.code] || [] : archives;
  function countryPick(id: string) {
    setFocus(null);
    setQuery("");
    setSearch(false);
    setCountry(countriesInfo[id][0]);
  }
  function reset() {
    setFocus(null);
    setCountry("");
    setQuery("");
    setSearch(false);
    controls.current.move(-24, 23, 1);
  }
  return (
    <main className="world">
      <aside>
        <div className="scroll" ref={scroll}>
          <small>CrimeMosaic / World</small>
          <h1>Incident globe</h1>
          <p>17 grid maps · 8 district maps · 13 city guides</p>
          <div className="lookup">
            <Search />
            <input
              aria-label="Find a country or archive"
              placeholder="Find a city or country"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearch(true);
              }}
              onFocus={() => setSearch(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches.length) {
                  e.preventDefault();
                  pick(matches[0]);
                }
                if (e.key === "Escape") setSearch(false);
              }}
            />
            {search && query && (
              <div className="suggest">
                {matches.map((m) => (
                  <button key={m.code + m.name} onClick={() => pick(m)}>
                    {m.name}
                  </button>
                ))}
                {!matches.length && <p>No matching location</p>}
              </div>
            )}
          </div>
          {!active && !focus && (!search || !query) && (
            <div className="countryList">
              {Object.entries(countriesInfo).map(([id, [name]]) => (
                <button key={id} onClick={() => countryPick(id)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          {!focus && !active && (
            <>
              <details className="cityMenu">
                <summary>Explore neighbourhoods</summary>
                <div className="pinMenu">
                  {pins.map((p) => (
                    <button key={p.code} onClick={() => pick(p)}>
                      {p.name}
                    </button>
                  ))}
                </div>
              </details>
              <details className="cityMenu">
                <summary>Explore district maps</summary>
                {Object.entries(districtCities).map(([id, v]) => (
                  <button
                    className="districtLink"
                    key={id}
                    onClick={() => openDistrict(id as DistrictCity)}
                  >
                    {v.name} · {v.count} areas <ArrowUpRight />
                  </button>
                ))}
              </details>
            </>
          )}
          <section>
            <div className="line">
              <h2>
                {active?.name ||
                  (focus && regions[focus].name) ||
                  "Available archives"}
              </h2>
              {active || focus ? (
                <button className="text" onClick={reset}>
                  View all
                </button>
              ) : (
                <small>{archives.length}</small>
              )}
            </div>
            {active && (
              <>
                <button className="localOpen" onClick={() => locate(active)}>
                  Browse local places in {active.name} ↗
                </button>
                <div className="pinMenu">
                  {pins
                    .filter((p) => p.iso === active.code)
                    .map((p) => (
                      <button key={p.code} onClick={() => pick(p)}>
                        {p.name} ↗
                      </button>
                    ))}
                </div>
              </>
            )}
            {!!active && options.length > 0 && (
              <small>Open local archive</small>
            )}
            {options.map((id) => (
              <button
                key={id}
                className="dataset"
                onClick={() => select(id)}
                disabled={!!busy}
              >
                <i />
                <div>
                  <b>{regions[id].name}</b>
                  <span>
                    {id === "india"
                      ? "36 regions · 2017–2022"
                      : regions[id].country + " · " + cityPeriod(id)}
                  </span>
                </div>
                <ArrowUpRight />
              </button>
            ))}
            {active &&
              Object.entries(districtCities)
                .filter(([, v]) => v.country === active.name)
                .map(([id, v]) => (
                  <button
                    key={id}
                    className="districtLink"
                    onClick={() => openDistrict(id as DistrictCity)}
                  >
                    <div>
                      <b>{v.name} district map</b>
                      <span>
                        {v.count} areas · {v.years}
                      </span>
                    </div>
                    <ArrowUpRight />
                  </button>
                ))}
            {active && countriesInfo[active.code] && (
              <Context key={active.code} id={active.code} />
            )}
            {!options.length && !(active && countriesInfo[active.code]) && (
              <p>
                No published archive connected here. Import a local CSV to
                explore this area.
              </p>
            )}
          </section>
          <p className="sub">
            Historical records only. Unmarked places have no connected data.
            They are not zero-crime areas.
          </p>
          {focus && (
            <button
              className="text"
              onClick={() =>
                countryPick(
                  Object.keys(iso).find((k) => iso[k].includes(focus))!,
                )
              }
            >
              View country records →
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer>
          <button onClick={upload}>
            <Upload />
            Import local data
          </button>
        </footer>
      </aside>
      <article className="sky">
        <canvas
          ref={ref}
          aria-label="Rotating world map. Drag or use arrow keys to rotate."
          tabIndex={0}
        />
        <div className="tags" ref={labels}>
          {archives.map((id) => (
            <button hidden key={id} onClick={() => select(id)}>
              {regions[id].name}
            </button>
          ))}
          {pins.map((p) => (
            <button
              hidden
              className="placeTag"
              key={p.code}
              aria-label={"Explore " + p.name}
              onClick={() => pick(p)}
            >
              {p.name}
            </button>
          ))}
        </div>
        {loc && (
          <Locator
            place={loc}
            dark={dark}
            close={() => locate(undefined)}
            open={openDistrict}
          />
        )}
        <div className="worldkey">
          <i />
          {hover || "Archives   ·   ◈ City guides"}
        </div>
        <div className="orbit">
          <button
            aria-label="Zoom globe in"
            onClick={() => controls.current.zoom(1.3)}
          >
            <Plus />
          </button>
          <button
            aria-label="Zoom globe out"
            onClick={() => controls.current.zoom(0.76)}
          >
            <Minus />
          </button>
          <button aria-label="Reset globe" onClick={reset}>
            <RotateCcw />
          </button>
        </div>
        <div className="hint">
          {busy || "Drag to rotate · pinch or scroll to zoom"}
        </div>
      </article>
    </main>
  );
}

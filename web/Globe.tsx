import { earthTexture } from "./earth";
import { CompareCities } from "./CompareCities";
import fallback from "./countryIndex.json";
import { countriesInfo } from "./Context";
import type { Country } from "./Locator";
import { fold } from "./fold";
import { useEffect, useRef, useState } from "react";
import {
  geoOrthographic,
  geoPath,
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
  Pause,
  Play,
  Tags,
  Upload,
  Search,
} from "lucide-react";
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

const sphere = { type: "Sphere" } as const;
const pins: Country[] = Object.entries(countriesInfo).map(
  ([code, [name, _, lat, lng]]) => ({ code, name, center: [lng, lat] }),
);
const codeFor = (f: (typeof high.countries)[number]) =>
  f.id != null
    ? String(f.id)
    : f.properties.name === "Kosovo"
      ? "0"
      : "map-" + f.properties.name;
function countryList() {
  const mapped = high.countries.map((f) => ({
    name: countriesInfo[codeFor(f)]?.[0] ?? f.properties.name,
    center: countriesInfo[codeFor(f)]
      ? ([countriesInfo[codeFor(f)][3], countriesInfo[codeFor(f)][2]] as [
          number,
          number,
        ])
      : geoCentroid(f),
    code: codeFor(f),
  }));
  const codes = new Set(mapped.map((c) => c.code));
  for (const c of fallback)
    if (!codes.has(c.code))
      mapped.push({ ...c, center: [c.center[0], c.center[1]] });
  return mapped.sort((a, b) => a.name.localeCompare(b.name));
}
export default function Globe({
  enter,
  upload,
  dark,
  error,
}: {
  enter: (p: Country) => void;
  upload: () => void;
  dark: boolean;
  error: string;
}) {
  const view = useRef({ lon: 36, lat: 23, zoom: 1 });
  const [showLabels, labelsOn] = useState(true);
  const timer = useRef<number | undefined>(undefined);
  const activate = useRef<(v: Country) => void>(() => {});
  const ref = useRef<HTMLCanvasElement>(null),
    labels = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(false);
  const controls = useRef({
    move: (x: number, y: number, z: number) => {},
    zoom: (factor: number) => {},
  });
  const [countries, update] = useState(countryList);
  const index = useRef(countries);
  index.current = countries;
  const aliases: Record<string, string> = {
    "840":
      "USA Washington DC Chicago New York Los Angeles San Francisco California Illinois",
    "356": "Bengaluru Kolkata West Bengal Bangalore Karnataka India Delhi",
    "826": "UK London England Wales Cardiff Birmingham Leeds Bristol",
    "124": "Quebec Montréal Toronto",
    "032": "Buenos Aires",
    "392": "Tokyo Osaka",
    "410": "Seoul Korea",
    "724": "Madrid Barcelona Sevilla Seville",
    "250": "Paris Lyon Marseille",
    "276": "Frankfurt Berlin Heidelberg Heidelburg",
  };
  const matches = countries
    .filter((c) =>
      fold(c.name + " " + (aliases[c.code] || "")).includes(fold(query)),
    )
    .sort(
      (a, b) =>
        Number(fold(b.name) === fold(query)) -
        Number(fold(a.name) === fold(query)),
    )
    .slice(0, 9);
  const [spinning, spin] = useState(
    () => !matchMedia("(prefers-reduced-motion:reduce)").matches,
  );
  const running = useRef(spinning);
  running.current = spinning;
  const highlighted = useRef("");
  const [hover, setHover] = useState("");
  const [opening, setOpening] = useState("");
  function stop() {
    clearTimeout(timer.current);
    setOpening("");
    highlighted.current = "";
  }
  function pick(p: Country) {
    stop();
    setSearch(false);
    setQuery("");
    setOpening(p.name);
    highlighted.current = p.code;
    controls.current.move(...p.center, 1.75);
    timer.current = window.setTimeout(
      () => enter(p),
      matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 460,
    );
  }
  activate.current = pick;
  function reset() {
    stop();
    setQuery("");
    setSearch(false);
    controls.current.move(36, 23, 1);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const node = ref.current!,
      ctx = node.getContext("2d")!,
      badges = labels.current!;
    const projection = geoOrthographic(),
      path = geoPath(projection, ctx);
    let prevX = 0,
      prevY = 0,
      last = 0,
      vx = 0,
      vy = 0,
      goal = view.current.zoom;
    const reduce = matchMedia("(prefers-reduced-motion:reduce)");
    let w = 0,
      h = 0,
      x = view.current.lon,
      y = view.current.lat,
      z = view.current.zoom,
      anim = 0,
      finish = 0,
      drag: { x: number; y: number; a: number; b: number } | null = null;
    const limit = (n: number, a: number, b: number) =>
      Math.min(b, Math.max(a, n));
    let photo: Awaited<ReturnType<typeof earthTexture>> | undefined;
    function draw(moving = false, orbit = false) {
      const r = Math.min(w * 0.42, h * 0.414) * z,
        cx = w * 0.5,
        cy = h * 0.5;
      if (!r) return;
      const geo = moving ? low : high;
      projection
        .scale(r)
        .translate([cx, cy])
        .rotate([-x, -y, 0])
        .precision(moving ? 1.2 : 0.38);
      ctx.clearRect(0, 0, w, h);
      view.current = { lon: x, lat: y, zoom: z };
      const halo = ctx.createRadialGradient(cx, cy, r * 0.99, cx, cy, r * 1.07);
      halo.addColorStop(0, dark ? "#5277aa88" : "#6294c6ac");
      halo.addColorStop(0.3, dark ? "#45578424" : "#739ccd33");
      halo.addColorStop(1, "#779eca00");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      path(sphere);
      ctx.clip();
      if (photo) photo(ctx, w, h, r, x, y, moving);
      else {
        ctx.fillStyle = dark ? "#081626" : "#28557f";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = dark ? "#273649" : "#90996e";
        for (const f of geo.countries) {
          ctx.beginPath();
          path(f);
          ctx.fill();
        }
      }
      if (!moving && z > 1.25) {
        ctx.beginPath();
        path(geo.borders);
        ctx.strokeStyle = dark ? "#c2d2e150" : "#faf8e898";
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }
      const active =
        highlighted.current &&
        geo.countries.find((f) => codeFor(f) === highlighted.current);
      if (active) {
        ctx.beginPath();
        path(active);
        ctx.fillStyle = "#fab15936";
        ctx.fill();
        ctx.strokeStyle = "#ffbc75";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      path(sphere);
      ctx.lineWidth = 1;
      ctx.strokeStyle = dark ? "#91b0d573" : "#e4efffc0";
      ctx.stroke();
      const used: { x: number; y: number; w: number }[] = [];
      pins.forEach(({ code: id, name, center: p }, i) => {
        const tag = badges.children[i] as HTMLElement;
        const [px, py] = projection(p)!;
        tag.hidden = true;
        if (
          geoDistance([x, y], p) > 1.565 ||
          px < 0 ||
          px > w ||
          py < 0 ||
          py > h
        )
          return;
        if (moving && !orbit) {
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fillStyle = "#ff8a24";
          ctx.fill();
          ctx.strokeStyle = "#fff2d8";
          ctx.stroke();
          return;
        }
        if (badges.hidden) {
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fillStyle = "#ff8a24";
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
          ctx.strokeStyle = "#ffac58";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx + space * 0.5, sy + 13);
          ctx.stroke();
          break;
        }
        for (const [radius, color] of [
          [10, "#ff962949"],
          [5, "#ff811a"],
          [2.6, "#fff8d6"],
        ] as const) {
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, 7);
          ctx.fillStyle = color;
          ctx.fill();
        }
      });
    }
    const refresh = () => draw();
    node.addEventListener("redraw", refresh);
    let dragFrame = 0;
    function next() {
      clearTimeout(finish);
      if (!dragFrame)
        dragFrame = requestAnimationFrame(() => {
          dragFrame = 0;
          draw(true);
        });
      finish = window.setTimeout(() => draw(), 135);
    }
    let resume = 0;
    function hold() {
      resume = performance.now() + 3500;
    }
    function move(lon: number, lat: number, zoom: number) {
      hold();
      cancelAnimationFrame(anim);
      clearTimeout(finish);
      zooming = false;
      const a = x,
        b = y,
        c = z,
        t = performance.now(),
        diff = ((((lon - x + 540) % 360) + 360) % 360) - 180;
      goal = zoom;
      function frame(now: number) {
        const f = reduce.matches ? 1 : limit((now - t) / 450, 0, 1),
          v = f * f * f * (f * (f * 6 - 15) + 10);
        x = a + diff * v;
        y = b + (lat - b) * v;
        z = c + (zoom - c) * v;
        draw(f < 1);
        if (f < 1) anim = requestAnimationFrame(frame);
      }
      anim = requestAnimationFrame(frame);
    }
    let zooming = false;
    function zoom(n: number) {
      hold();
      goal = limit(goal * n, 0.65, 12);
      if (zooming) return;
      hold();
      cancelAnimationFrame(anim);
      clearTimeout(finish);
      zooming = true;
      let t = performance.now();
      function tick(now: number) {
        const f = reduce.matches ? 1 : 1 - Math.exp(-Math.max(1, now - t) / 63);
        t = now;
        z += (goal - z) * f;
        if (Math.abs(goal - z) < 0.003) {
          z = goal;
          zooming = false;
          draw();
          return;
        }
        draw(true);
        anim = requestAnimationFrame(tick);
      }
      anim = requestAnimationFrame(tick);
    }
    function coast() {
      hold();
      cancelAnimationFrame(anim);
      clearTimeout(finish);
      let t = performance.now();
      function tick(now: number) {
        const dt = limit(now - t, 1, 36);
        t = now;
        const k = Math.exp(-dt / 210);
        vx *= k;
        vy *= k;
        if (reduce.matches || Math.hypot(vx, vy) < 0.002) {
          draw();
          return;
        }
        x = ((x + vx * dt + 540) % 360) - 180;
        y = limit(y + vy * dt, -89, 89);
        draw(true);
        anim = requestAnimationFrame(tick);
      }
      anim = requestAnimationFrame(tick);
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
    node.dataset.surface = "base";
    earthTexture(dark)
      .then((texture) => {
        if (!live) return;
        photo = texture;
        node.dataset.surface = dark ? "night" : "day";
        draw();
      })
      .catch(() => {
        if (live) node.dataset.surface = "fallback";
      });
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
      stop();
      zooming = false;
      goal = z;
      clearTimeout(finish);
      last = e.timeStamp;
      prevX = e.clientX;
      prevY = e.clientY;
      vx = vy = 0;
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
            f ? countriesInfo[codeFor(f)]?.[0] || f.properties.name : "",
          );
        }
        return;
      }
      const speed = 145 / Math.min(w, h) / z;
      const dt = Math.max(5, e.timeStamp - last);
      vx = limit(
        vx * 0.45 + (0.55 * (prevX - e.clientX) * speed) / dt,
        -0.24,
        0.24,
      );
      vy = limit(
        vy * 0.45 + (0.55 * (e.clientY - prevY) * speed) / dt,
        -0.18,
        0.18,
      );
      prevX = e.clientX;
      prevY = e.clientY;
      last = e.timeStamp;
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
            activate.current(near.pin);
            return;
          }
          const f = high.countries.find((f) => geoContains(f, point));
          if (f)
            activate.current(
              index.current.find(
                (c) =>
                  c.code === codeFor(f) &&
                  c.name ===
                    (countriesInfo[codeFor(f)]?.[0] || f.properties.name),
              ) || {
                name: f.properties.name,
                code: codeFor(f),
                center: point,
              },
            );
          else next();
        }
      } else if (drag && e.timeStamp - last < 95) coast();
      drag = null;
    };
    node.onpointercancel = (e) => {
      next();
      pointers.delete(e.pointerId);
      drag = null;
    };
    node.onwheel = (e) => {
      e.preventDefault();
      stop();
      zoom(
        Math.exp(-limit(e.deltaY * (e.deltaMode ? 16 : 1), -150, 150) * 0.0016),
      );
    };
    node.onkeydown = (e) => {
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        stop();
        move(
          x + (e.key === "ArrowRight" ? 12 : e.key === "ArrowLeft" ? -12 : 0),
          limit(
            y + (e.key === "ArrowUp" ? 10 : e.key === "ArrowDown" ? -10 : 0),
            -89,
            89,
          ),
          z,
        );
      }
    };
    let frameId = 0,
      tick = 0,
      turning = false;
    function revolve(now: number) {
      frameId = requestAnimationFrame(revolve);
      if (
        document.hidden ||
        !running.current ||
        drag ||
        pointers.size ||
        zooming ||
        now < resume ||
        z > 1.25 ||
        highlighted.current ||
        badges.contains(document.activeElement)
      ) {
        if (turning && !drag && !zooming && now >= resume) draw();
        turning = false;
        tick = now;
        return;
      }
      if (now - tick < 40) return;
      x = ((x + Math.min(70, now - tick) * 0.0038 + 540) % 360) - 180;
      tick = now;
      turning = true;
      draw(true, true);
    }
    const sky = node.parentElement!;
    sky.addEventListener("pointermove", hold);
    frameId = requestAnimationFrame(revolve);
    return () => {
      cancelAnimationFrame(frameId);
      sky.removeEventListener("pointermove", hold);
      live = false;
      cancelAnimationFrame(dragFrame);
      node.removeEventListener("redraw", refresh);
      observer.disconnect();
      node.onpointerleave = null;
      hold();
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
    ref.current?.dispatchEvent(new Event("redraw"));
  }, [showLabels]);
  return (
    <main className="world">
      <aside>
        <div className="scroll">
          <small>CrimeMosaic / World</small>
          <h1>Incident globe</h1>
          <p>
            Select a country to start. Follow the map from regions to cities and
            streets.
          </p>
          <div className="lookup">
            <Search />
            <input
              aria-label="Find a country or archive"
              placeholder="Find a country or city"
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
          <CompareCities />
          <div className="worldHead">
            <small>Countries with reports</small>
            <span>{pins.length}</span>
          </div>
          <div className="countryList">
            {[...pins]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((p) => (
                <button key={p.code} onClick={() => pick(p)}>
                  {p.name}
                </button>
              ))}
          </div>
          <div className="worldHead">
            <small>World index</small>
            <span>{countries.length}</span>
          </div>
          <div className="worldIndex">
            {countries.map((c) => (
              <button key={c.code + c.name} onClick={() => pick(c)}>
                <span>{c.name}</span>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
        <footer>
          <button onClick={upload}>
            <Upload />
            Import local data
          </button>
        </footer>
      </aside>
      <article className={"sky " + (dark ? "night" : "day")}>
        <svg
          className="starfield"
          aria-hidden="true"
          viewBox="0 0 1000 760"
          preserveAspectRatio="xMidYMid slice"
        >
          {Array.from({ length: 580 }, (_, i) => (
            <circle
              key={i}
              cx={500 + 499 * Math.sin(i * 321.7)}
              cy={380 + 379 * Math.cos(i * 217.3)}
              r={i % 19 === 0 ? 1.5 : 0.45 + (i % 4) * 0.18}
              opacity={0.25 + (i % 8) * 0.09}
            />
          ))}
        </svg>
        <div className="earthPhase">
          {dark ? "Earth at night" : "Earth by day"}
        </div>
        <canvas
          ref={ref}
          aria-label="Rotating world map. Drag or use arrow keys to rotate."
          tabIndex={0}
        />
        <div className="tags" hidden={!showLabels} ref={labels}>
          {pins.map((p) => (
            <button
              hidden
              key={p.code}
              aria-label={"Open " + p.name}
              onClick={() => pick(p)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="worldkey">
          <i />
          {opening || hover || "Countries with reports"}
        </div>
        <div className="orbit">
          <button
            aria-label={spinning ? "Pause rotation" : "Start rotation"}
            onClick={() => spin((v) => !v)}
          >
            {spinning ? <Pause /> : <Play />}
          </button>
          <button
            aria-label="Country labels"
            title="Country labels"
            aria-pressed={showLabels}
            onClick={() => labelsOn((v) => !v)}
          >
            <Tags />
          </button>
          <button
            aria-label="Zoom globe in"
            onClick={() => {
              stop();
              controls.current.zoom(1.3);
            }}
          >
            <Plus />
          </button>
          <button
            aria-label="Zoom globe out"
            onClick={() => {
              stop();
              controls.current.zoom(0.76);
            }}
          >
            <Minus />
          </button>
          <button aria-label="Reset globe" onClick={reset}>
            <RotateCcw />
          </button>
        </div>
        <div className="hint">
          {opening
            ? "Opening " + opening
            : "Drag to rotate · pinch or scroll to zoom"}
        </div>
      </article>
    </main>
  );
}

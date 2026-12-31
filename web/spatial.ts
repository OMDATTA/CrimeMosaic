import type { Cell } from "./data";
export type Pair = [number, number]; // longitude first for GeoJSON
export type Route = { duration: number | null; distance: number; line: Pair[] };
export type Peak = Cell & { score: number; q: number; rank: number };
export const radians = Math.PI / 180;
export const metres = (a: Pair, b: Pair) =>
  12742000 *
  Math.asin(
    Math.sqrt(
      Math.min(
        1,
        Math.sin(((b[1] - a[1]) * radians) / 2) ** 2 +
          Math.cos(a[1] * radians) *
            Math.cos(b[1] * radians) *
            Math.sin(((a[0] - b[0]) * radians) / 2) ** 2,
      ),
    ),
  );
export const coord = (p: Cell): Pair => [p.lng, p.lat];
export function parsePoint(s: string): Pair {
  const a = s.split(",");
  if (
    a.length !== 2 ||
    a.some((x) => !x.trim() || !Number.isFinite(+x)) ||
    Math.abs(+a[0]) > 85 ||
    Math.abs(+a[1]) > 180
  )
    throw Error("Enter latitude, longitude or use the map centre.");
  return [+a[1], +a[0]];
}
export function routeFrom(
  line: unknown,
  duration: number | null = null,
): Route {
  if (!Array.isArray(line) || line.length < 2 || line.length > 15000)
    throw Error("Choose a GeoJSON line with 2–15,000 vertices.");
  let distance = 0;
  const points: Pair[] = line.map((p) => {
    if (
      !Array.isArray(p) ||
      !Number.isFinite(p[0]) ||
      !Number.isFinite(p[1]) ||
      Math.abs(p[0]) > 180 ||
      Math.abs(p[1]) > 85
    )
      throw Error("Invalid route coordinates.");
    return [p[0], p[1]];
  });
  for (let i = 1; i < points.length; i++)
    distance += metres(points[i - 1], points[i]);
  if (distance < 1 || distance > 150000)
    throw Error("Use a local route between 1 m and 150 km.");
  return {
    line: points,
    distance,
    duration:
      duration != null && Number.isFinite(duration) && duration > 0
        ? duration
        : null,
  };
}
export function coverage(
  route: Route,
  points: Cell[],
  peaks: Peak[],
  dx: number,
  dy: number,
  radius: number,
) {
  const index = new Map(
    points.map((p) => [
      Math.floor(p.lng / dx) + ":" + Math.floor(p.lat / dy),
      p.count,
    ]),
  );
  let length = 0,
    observed = 0,
    exposure = 0,
    close = 0;
  const hits = new Set<number>();
  for (let i = 1; i < route.line.length; i++) {
    const a = route.line[i - 1],
      b = route.line[i],
      d = metres(a, b);
    const steps = Math.ceil(d / 20);
    for (let j = 0; j < steps; j++) {
      const t = (j + 0.5) / steps,
        point: Pair = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        w = d / steps;
      const n = index.get(
        Math.floor(point[0] / dx) + ":" + Math.floor(point[1] / dy),
      );
      length += w;
      if (n != null) {
        observed += w;
        exposure += w * n;
      }
      let near = false;
      for (const peak of peaks)
        if (metres(coord(peak), point) <= radius) {
          near = true;
          hits.add(peak.rank);
        }
      if (near) close += w;
    }
  }
  return {
    coverage: length ? observed / length : 0,
    mean: observed ? exposure / observed : null,
    close,
    hits: [...hits],
  };
}
// Bandwidth selection on the visible support. Withhold each pilot cell's own mass.
export function surface(
  points: Cell[],
  dx: number,
  dy: number,
  band: number,
  adaptive: boolean,
) {
  const n = points.length;
  const mean = points.reduce((a, b) => a + b.count, 0) / Math.max(1, n);
  const sd = Math.sqrt(
    points.reduce((a, b) => a + (b.count - mean) ** 2, 0) / Math.max(1, n),
  );
  const bins = new Map(
    points.map((p) => [
      Math.floor(p.lng / dx) + ":" + Math.floor(p.lat / dy),
      p,
    ]),
  );
  const neighbors = (p: Cell, r: number) => {
    const row: { p: Cell; d: number }[] = [];
    const x = Math.floor(p.lng / dx),
      y = Math.floor(p.lat / dy);
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        const q = bins.get(x + i + ":" + (y + j));
        if (q && i * i + j * j <= r * r) row.push({ p: q, d: i * i + j * j });
      }
    return row;
  };
  const candidates = [0.6, 0.85, 1.1, 1.5, 2];
  const loss = candidates.map(() => 0);
  for (let a = 0; a < n; a += Math.max(1, Math.ceil(n / 350))) {
    const near = neighbors(points[a], 5).filter((v) => v.d > 0);
    if (!near.length) continue;
    candidates.forEach((h, i) => {
      let sum = 0,
        w = 0;
      for (const v of near) {
        const k = Math.exp(-v.d / (2 * h * h));
        sum += k * v.p.count;
        w += k;
      }
      loss[i] += Math.abs(points[a].count - sum / w);
    });
  }
  const h = band || candidates[loss.indexOf(Math.min(...loss))];
  const widths = points.map((p) =>
    adaptive ? Math.min(2, Math.max(0.45, h * Math.sqrt(mean / p.count))) : h,
  );
  const spread = new Map(points.map((p, i) => [p, widths[i]]));
  const all = points.map((p, i) => {
    let score = 0,
      m = 0,
      s = 0;
    for (const v of neighbors(p, 5)) {
      const sigma = spread.get(v.p)!;
      if (v.d <= Math.ceil(2.5 * sigma) ** 2)
        score +=
          (v.p.count * Math.exp(-v.d / (2 * sigma * sigma))) / (sigma * sigma);
      if (v.d <= 4) {
        m++;
        s += v.p.count;
      }
    }
    const z =
      sd && m < n
        ? (s - m * mean) / (sd * Math.sqrt((m * (n - m)) / (n - 1)))
        : 0;
    const a = Math.abs(z),
      t = 1 / (1 + 0.2316419 * a);
    const prob =
      z > 0
        ? Math.min(
            1,
            ((2 * Math.exp((-a * a) / 2)) / Math.sqrt(2 * Math.PI)) *
              t *
              (0.31938153 +
                t *
                  (-0.356563782 +
                    t * (1.781477937 + t * (-1.821255978 + 1.330274429 * t)))),
          )
        : 1;
    return { ...p, score, q: prob, rank: i };
  });
  all.sort((a, b) => a.q - b.q);
  for (let i = n - 1; i >= 0; i--)
    all[i].q = Math.min(all[i + 1]?.q ?? 1, (all[i].q * n) / (i + 1));
  all.sort((a, b) => b.score - a.score || b.count - a.count);
  const peaks: Peak[] = [];
  const scores = new Map(
    all.map((c) => [
      Math.floor(c.lng / dx) + ":" + Math.floor(c.lat / dy),
      c.score,
    ]),
  );
  for (const v of all) {
    if (
      neighbors(v, 2).some(
        ({ p }) =>
          scores.get(Math.floor(p.lng / dx) + ":" + Math.floor(p.lat / dy))! >
          v.score,
      )
    )
      continue;
    if (
      peaks.some(
        (a) =>
          Math.hypot((a.lat - v.lat) / dy, (a.lng - v.lng) / dx) <
          Math.max(2.5, h * 2),
      )
    )
      continue;
    peaks.push({ ...v, rank: peaks.length + 1 });
    if (peaks.length >= 10) break;
  }
  return { peaks, widths, h };
}

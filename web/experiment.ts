import type { Cell } from "./data";
export type Settings = {
  radius: number;
  minimum: number;
  weighted: boolean;
  haversine: boolean;
  temporal: number;
  k: number;
  seed: number;
  repeats: number;
  iterations: number;
  tolerance: number;
  plus: boolean;
  auto: boolean;
};
export type Input = {
  now: Cell[];
  past: Cell[];
  gap: number;
  options: Settings;
};
export function fit({ now, past, gap, options: o }: Input) {
  const data = now.concat(past),
    n = now.length,
    N = data.length;
  if (n < 3 || N > 1200)
    throw Error(
      "Use at least 3 current cells and no more than 1,200 cells combined. Adjust the report threshold.",
    );
  const rad = Math.PI / 180,
    scale = Math.cos((now.reduce((s, p) => s + p.lat, 0) / n) * rad);
  const dx = (a: Cell, b: Cell) => (a.lng - b.lng) * 111195 * scale;
  const dy = (a: Cell, b: Cell) => (a.lat - b.lat) * 111195;
  function distance(a: Cell, b: Cell) {
    if (!o.haversine) return Math.hypot(dx(a, b), dy(a, b));
    const h =
      Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
      Math.cos(a.lat * rad) *
        Math.cos(b.lat * rad) *
        Math.sin(((a.lng - b.lng) * rad) / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
  }
  const d = data.map((a, i) =>
    Float64Array.from(data, (b, j) =>
      i < n !== j < n && gap > o.temporal ? Infinity : distance(a, b),
    ),
  );
  const near = d
    .slice(0, n)
    .map((row) => row.slice(0, n).sort()[Math.min(n, o.minimum) - 1])
    .sort((a, b) => a - b);
  const suggested = Math.max(100, Math.round(near[Math.floor(0.85 * (n - 1))]));
  const radius = o.auto ? suggested : o.radius;
  function density(limit: number) {
    const labels = Array(limit).fill(-2) as number[];
    const neighbors = d
      .slice(0, limit)
      .map((row) =>
        Array.from(row.slice(0, limit).keys()).filter((j) => row[j] <= radius),
      );
    const core = neighbors.map(
      (row) =>
        row.reduce((s, j) => s + (o.weighted ? data[j].count : 1), 0) >=
        o.minimum,
    );
    let group = 0;
    for (let i = 0; i < limit; i++) {
      if (labels[i] !== -2) continue;
      if (!core[i]) {
        labels[i] = -1;
        continue;
      }
      const queue = new Set([i]);
      for (const j of queue) {
        if (labels[j] === -1) labels[j] = group;
        if (labels[j] !== -2) continue;
        labels[j] = group;
        if (core[j]) for (const v of neighbors[j]) queue.add(v);
      }
      group++;
    }
    return labels.slice(0, n);
  }
  // Local Gi* with self included. Benjamini-Hochberg corrects across visible cells.
  const avg = now.reduce((s, p) => s + p.count, 0) / n;
  const sd = Math.sqrt(now.reduce((s, p) => s + (p.count - avg) ** 2, 0) / n);
  const gi = now
    .map((p, i) => {
      let m = 0,
        sum = 0;
      now.forEach((q, j) => {
        if (d[i][j] <= radius) {
          m++;
          sum += q.count;
        }
      });
      const z =
        sd && m < n
          ? (sum - m * avg) / (sd * Math.sqrt((m * (n - m)) / (n - 1)))
          : 0;
      const a = Math.abs(z),
        t = 1 / (1 + 0.2316419 * a);
      const prob = Math.min(
        1,
        ((2 * Math.exp((-a * a) / 2)) / Math.sqrt(2 * Math.PI)) *
          t *
          (0.31938153 +
            t *
              (-0.356563782 +
                t * (1.781477937 + t * (-1.821255978 + 1.330274429 * t)))),
      );
      return { i, z, prob, q: 1 };
    })
    .sort((a, b) => a.prob - b.prob);
  for (let i = n - 1; i >= 0; i--)
    gi[i].q = Math.min(gi[i + 1]?.q ?? 1, (gi[i].prob * n) / (i + 1));
  gi.sort((a, b) => a.i - b.i);
  let seed = o.seed >>> 0;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const xy = now.map((p) => [dx(p, now[0]), dy(p, now[0])]);
  const dist = (a: number[], b: number[]) =>
    (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  function trial(k: number) {
    let centers: number[][] = [];
    for (let j = 0; j < k; j++) {
      const cost = xy.map((p, i) =>
        centers.length
          ? Math.min(...centers.map((c) => dist(p, c))) *
            (o.plus ? now[i].count : 1)
          : now[i].count,
      );
      let index = cost.indexOf(Math.max(...cost));
      if (o.plus) {
        let r = random() * cost.reduce((a, b) => a + b, 0);
        index = cost.findIndex((w) => (r -= w) < 0);
      }
      centers.push(xy[index < 0 ? 0 : index]);
    }
    let label: number[] = [];
    function assign() {
      return xy.map((p) => {
        let j = 0;
        for (let i = 1; i < k; i++)
          if (dist(p, centers[i]) < dist(p, centers[j])) j = i;
        return j;
      });
    }
    for (let it = 0; it < o.iterations; it++) {
      label = assign();
      const sum = centers.map(() => [0, 0, 0]);
      xy.forEach(([x, y], i) => {
        const a = sum[label[i]],
          w = now[i].count;
        a[0] += x * w;
        a[1] += y * w;
        a[2] += w;
      });
      const next = sum.map(([x, y, w], i) => (w ? [x / w, y / w] : centers[i]));
      const shift = Math.max(...next.map((p, i) => dist(p, centers[i])));
      centers = next;
      if (shift <= o.tolerance ** 2) break;
    }
    label = assign();
    return {
      k,
      label,
      inertia: label.reduce(
        (s, l, i) => s + dist(xy[i], centers[l]) * now[i].count,
        0,
      ),
    };
  }
  const ks = o.auto
    ? Array.from({ length: Math.min(n - 2, 9) }, (_, i) => i + 2)
    : [Math.min(o.k, n)];
  const candidates = ks.map((k) => {
    let best = trial(k);
    for (let j = 1; j < (o.plus ? o.repeats : 1); j++) {
      const a = trial(k);
      if (a.inertia < best.inertia) best = a;
    }
    const size = Math.min(n, 150);
    let sil = 0;
    for (let j = 0; j < size; j++) {
      const i = Math.floor((j * n) / size),
        l = best.label[i],
        s = Array(k).fill(0),
        c = Array(k).fill(0);
      best.label.forEach((v, h) => {
        if (h !== i) {
          s[v] += Math.sqrt(dist(xy[i], xy[h]));
          c[v]++;
        }
      });
      if (!c[l]) continue;
      const a = s[l] / c[l],
        b = Math.min(
          ...s.map((v, r) => (r !== l && c[r] ? v / c[r] : Infinity)),
        );
      if (Number.isFinite(b) && Math.max(a, b) > 0)
        sil += (b - a) / Math.max(a, b);
    }
    return { ...best, sil: sil / size };
  });
  const chosen = candidates.reduce((a, b) => (a.sil > b.sil ? a : b));
  return {
    radius,
    suggested,
    gi,
    chosen,
    candidates,
    db: density(n),
    st: density(N),
    hot: gi.map((p) => (p.q > 0.05 ? -1 : p.z > 0 ? 1 : 0)),
  };
}
self.onmessage = (e: MessageEvent<Input>) => {
  try {
    postMessage(fit(e.data));
  } catch (err) {
    postMessage({ error: String(err) });
  }
};

import type { Cell } from "./data";
// Local tangent plane within the selected radius. Never send a GPS subset to the API.
export function clusters(cells: Cell[], method: string, parameter: number) {
  const labels = new Map<Cell, number>();
  if (!cells.length || !method || cells.length > 500) return labels;
  const origin = cells[0];
  const scale = 111195 * Math.cos((origin.lat * Math.PI) / 180);
  const points = cells.map((p) => ({
    x: (p.lng - origin.lng) * scale,
    y: (p.lat - origin.lat) * 111195,
    w: p.count,
  }));
  type Point = (typeof points)[number];
  const dist = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  if (method === "DBSCAN") {
    const near = points.map((p) =>
      points.flatMap((q, i) => (dist(p, q) <= parameter ** 2 ? [i] : [])),
    );
    let id = 0;
    near.forEach((group, i) => {
      if (labels.has(cells[i]) || group.length < 4) return;
      const queue = new Set(group);
      for (const j of queue) {
        if (labels.has(cells[j])) continue;
        labels.set(cells[j], id);
        if (near[j].length >= 4) near[j].forEach((k) => queue.add(k));
      }
      id++;
    });
    for (const c of cells) if (!labels.has(c)) labels.set(c, -1);
  } else {
    let centres = [points.reduce((a, b) => (a.w >= b.w ? a : b))];
    const distance = (p: Point) => Math.min(...centres.map((c) => dist(c, p)));
    while (centres.length < Math.min(parameter, cells.length)) {
      const p = points.reduce((a, b) => (distance(a) >= distance(b) ? a : b));
      if (distance(p) === 0) break;
      centres.push(p);
    }
    for (let n = 0; n < 50; n++) {
      const sums = centres.map(() => ({ x: 0, y: 0, w: 0 }));
      let changed = false;
      points.forEach((p, i) => {
        let best = 0;
        centres.forEach((c, k) => {
          if (dist(c, p) < dist(centres[best], p)) best = k;
        });
        if (labels.get(cells[i]) !== best) changed = true;
        labels.set(cells[i], best);
        const s = sums[best];
        s.x += p.x * p.w;
        s.y += p.y * p.w;
        s.w += p.w;
      });
      if (!changed) break;
      centres = sums.map((s, k) =>
        s.w ? { x: s.x / s.w, y: s.y / s.w, w: s.w } : centres[k],
      );
    }
  }
  return labels;
}

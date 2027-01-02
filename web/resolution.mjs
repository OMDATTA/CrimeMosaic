// Grid indices are signed. Anchoring to the origin keeps neighbouring
// periods aligned and makes the same cell reproducible in exports.
export function resolution(rows, time, label) {
  if (!label) return 1;
  const subset = rows.filter((r) => r[0] === time && r[3] === label);
  for (const size of [1, 2, 4, 8]) {
    const counts = new Map();
    for (const [, i, j, , n] of subset) {
      const id = Math.floor(i / size) + ":" + Math.floor(j / size);
      const total = (counts.get(id) || 0) + n;
      if (total >= 5) return size;
      counts.set(id, total);
    }
  }
  return 0;
}

/** @param {import('./data').Data} source
 * @returns {import('./data').Data} */
export function coarsen(source, factor) {
  if (factor <= 1) return source;
  return {
    ...source,
    hints: undefined,
    dx: source.dx * factor,
    dy: source.dy * factor,
    rows: source.rows.map(([t, i, j, k, n]) => [
      t,
      Math.floor(i / factor),
      Math.floor(j / factor),
      k,
      n,
    ]),
  };
}

export function inside(rings, lat, lng) {
  let result = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [y, x] = ring[i],
        [v, u] = ring[j];
      if (y > lat !== v > lat && lng < ((u - x) * (lat - y)) / (v - y) + x)
        result = !result;
    }
  }
  return result;
}

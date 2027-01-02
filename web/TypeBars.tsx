import { useMemo } from "react";
import { type Cell, type Data, fmt } from "./data";
export type Counts = [string, number][];
const cellKey = (p: Cell, d: Data) =>
  Math.floor(p.lat / d.dy) + ":" + Math.floor(p.lng / d.dx);
export function useTypes(d: Data | undefined, time: string, category: string) {
  return useMemo(() => {
    const index = new Map<string, Map<string, number>>();
    if (d)
      for (const [t, i, j, name, n] of d.rows) {
        if (
          t !== time ||
          (category && name !== category) ||
          name === "Combined reports"
        )
          continue;
        const key = i + ":" + j,
          totals = index.get(key) ?? new Map<string, number>();
        totals.set(name, (totals.get(name) ?? 0) + n);
        index.set(key, totals);
      }
    return (p: Cell): Counts =>
      [...((d && index.get(cellKey(p, d))) || [])]
        .filter(([, n]) => n >= 5)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [d, time, category]);
}

export function TypeBars({
  types,
  total,
  combined,
}: {
  types: Counts;
  total: number;
  combined: boolean;
}) {
  if (combined)
    return (
      <p className="mixNote">
        Combined totals only. Return to the archive for crime types.
      </p>
    );
  return (
    <div className="typeBars" aria-label="Reported types in this cell">
      {types.map(([name, n]) => (
        <div key={name}>
          <div>
            <span>{name}</span>
            <strong>{fmt(n)}</strong>
          </div>
          <div className="mixTrack">
            <i style={{ width: (100 * n) / total + "%" }} />
          </div>
        </div>
      ))}
      {types.reduce((a, [, n]) => a + n, 0) < total && (
        <p className="mixNote">Types with fewer than 5 reports are hidden.</p>
      )}
    </div>
  );
}

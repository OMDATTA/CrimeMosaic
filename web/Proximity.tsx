import { useEffect, useMemo, useRef, useState } from "react";
import { Data, grid, period, offset, key } from "./data";
import { surface, metres } from "./spatial";
type Rule = { category: string; radius: number };
export function Proximity({
  data,
  date,
  category,
  radius,
  fix,
  active,
}: {
  data: Data;
  date: string;
  category: string;
  radius: number;
  fix: { lat: number; lng: number; accuracy: number };
  active: boolean;
}) {
  const [rules, set] = useState<Rule[]>([]),
    [notice, tell] = useState("");
  const cooldown = useRef(new Map<string, number>());
  const [minutes, delay] = useState(10);
  const zones = useMemo(
    () =>
      rules.map((rule) => {
        const cells = grid(data, date, rule.category);
        return {
          ...rule,
          peaks: surface(cells, data.dx, data.dy, 0, true).peaks,
        };
      }),
    [rules, date, data],
  );
  const states = zones.map((z) => {
    const d = z.peaks.reduce(
      (m, p) => Math.min(m, metres([fix.lng, fix.lat], [p.lng, p.lat])),
      Infinity,
    );
    return {
      ...z,
      state: !isFinite(d)
        ? "no peaks"
        : d + fix.accuracy <= z.radius
          ? "inside"
          : d - fix.accuracy <= z.radius
            ? "uncertain"
            : "outside",
    };
  });
  const current = states
    .filter((s) => s.state === "inside")
    .map((s) => (s.category || "All") + " · " + s.radius + " m")
    .join(" / ");
  useEffect(() => {
    if (!active || !current) {
      tell("");
      return;
    }
    const now = Date.now();
    const fresh = current
      .split(" / ")
      .filter((id) => now - (cooldown.current.get(id) || 0) >= minutes * 60000);
    fresh.forEach((id) => cooldown.current.set(id, now));
    tell(
      fresh.length
        ? "Entered historical peak radius · " + fresh.join(", ")
        : "",
    );
  }, [active, current, minutes]);
  return (
    <details open={!!rules.length}>
      <summary>Foreground alerts · {rules.length}/5</summary>
      <p>
        Monitor distance to peak centres for this period. Only while this view
        is open. No background tracking.
      </p>
      <button
        disabled={
          !active ||
          rules.length >= 5 ||
          rules.some((r) => r.category === category && r.radius === radius)
        }
        onClick={() => set([...rules, { category, radius }])}
      >
        Watch {category || "all categories"} · {radius} m
      </button>
      <label>
        Repeat cooldown{" "}
        <select value={minutes} onChange={(e) => delay(+e.target.value)}>
          {[5, 10, 30, 60].map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </select>
      </label>
      {states.map((s, i) => (
        <button key={i} onClick={() => set(rules.filter((_, j) => i !== j))}>
          {s.category || "All"} · {s.radius} m · {s.state} · Remove
        </button>
      ))}
      <strong role="status">{notice}</strong>
    </details>
  );
}
export function Validation({
  data,
  date,
  category,
}: {
  data: Data;
  date: string;
  category: string;
}) {
  const result = useMemo(() => {
    const prior = grid(data, offset(date, -1), category),
      test = grid(data, date, category);
    if (!prior.length || !test.length) return;
    const top = (cells: typeof prior) => {
      const threshold = cells[Math.ceil(cells.length * 0.1) - 1].count;
      return new Set(cells.filter((p) => p.count >= threshold).map(key));
    };
    const a = top(prior),
      b = top(test);
    const tp = Array.from(a).filter((k) => b.has(k)).length;
    return {
      tp,
      miss: b.size - tp,
      extra: a.size - tp,
      precision: Math.round((100 * tp) / a.size),
      recall: Math.round((100 * tp) / b.size),
    };
  }, [data, date, category]);
  return (
    <details>
      <summary>Check hotspot persistence</summary>
      {result ? (
        <>
          <p>
            {period(offset(date, -1))} → {period(date)} · {result.precision}%
            precision · {result.recall}% recall
          </p>
          <p>
            {result.tp} repeated · {result.extra} previous only · {result.miss}{" "}
            new. Compares the highest-count 10% of visible cells including ties.
            Excluded or suppressed cells can distort comparisons. This measures
            persistence, not GPS alert accuracy.
          </p>
        </>
      ) : (
        <p>Two consecutive visible periods required.</p>
      )}
    </details>
  );
}

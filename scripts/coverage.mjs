// Generate a small per-source search index from the same archives as the map.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { inside, resolution } from "../web/resolution.mjs";
const index = {};
const totals = { native: 0, coarser: 0, areas: 0, limited: 0 };
for (const file of readdirSync("public/data").sort()) {
  if (
    !file.endsWith(".txt") ||
    ["india.txt", "regions.txt", "series.txt"].includes(file)
  )
    continue;
  const id = file.split(".")[0];
  const d = JSON.parse(
    gunzipSync(
      Buffer.from(readFileSync("public/data/" + file, "utf8"), "base64"),
    ),
  );
  const areas = JSON.parse(
    readFileSync(
      "public/data/" + (id === "chi" ? "" : id + "-") + "areas.json",
      "utf8",
    ),
  );
  assert(areas.length && new Set(areas.map((a) => a[0])).size === areas.length);
  const cells = new Map(),
    groups = new Map();
  for (const row of d.rows) {
    const [t, i, j, label, n] = row;
    assert(
      Number.isInteger(i) &&
        Number.isInteger(j) &&
        Number.isInteger(n) &&
        n > 0 &&
        /^\d{4}(-\d{2})?$/.test(t),
    );
    if (!label || label === "(Null)") continue;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(row);
  }
  index[id] = [];
  for (const [label, rows] of groups) {
    const time = rows.reduce((a, [t]) => (t > a ? t : a), "");
    const size = resolution(rows, time, label);
    let areasAvailable = false;
    if (!size) {
      const sums = new Map();
      for (const [t, i, j, , n] of rows) {
        if (t !== time) continue;
        const key = i + ":" + j;
        if (!cells.has(key))
          cells.set(
            key,
            areas.find((a) => inside(a[2], (i + 0.5) * d.dy, (j + 0.5) * d.dx)),
          );
        const a = cells.get(key);
        if (!a) continue;
        sums.set(a, (sums.get(a) || 0) + n);
        if (sums.get(a) >= 5) {
          areasAvailable = true;
          break;
        }
      }
    }
    totals[
      size === 1
        ? "native"
        : size
          ? "coarser"
          : areasAvailable
            ? "areas"
            : "limited"
    ]++;
    index[id].push([label, time, size, areasAvailable]);
  }
}
assert(Object.keys(index).length >= 17);
console.log("Category availability", totals);
writeFileSync("public/coverage.json", JSON.stringify(index));

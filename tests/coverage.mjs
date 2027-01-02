import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { resolution, coarsen, inside } from "../web/resolution.mjs";
const index = JSON.parse(readFileSync("public/coverage.json", "utf8"));
let checked = 0;
for (const [city, rows] of Object.entries(index)) {
  const archive = JSON.parse(
    gunzipSync(
      Buffer.from(
        readFileSync("public/data/" + city + ".txt", "utf8"),
        "base64",
      ),
    ),
  );
  const areas = JSON.parse(
    readFileSync(
      "public/data/" + (city === "chi" ? "" : city + "-") + "areas.json",
    ),
  );
  const labels = new Map();
  for (const r of archive.rows) {
    if (!r[3] || r[3] === "(Null)") continue;
    if (!labels.has(r[3])) labels.set(r[3], []);
    labels.get(r[3]).push(r);
  }
  assert.equal(labels.size, rows.length);
  for (const [label, t, size, shade] of rows) {
    const group = labels.get(label);
    assert.equal(
      group
        .map((r) => r[0])
        .sort()
        .at(-1),
      t,
    );
    const subset = group.filter((r) => r[0] === t);
    const d = coarsen({ ...archive, rows: subset }, size);
    const totals = new Map();
    for (const [, i, j, , n] of d.rows) {
      const key = i + ":" + j;
      totals.set(key, (totals.get(key) || 0) + n);
    }
    assert.equal(
      [...totals.values()].some((n) => n >= 5),
      size > 0,
    );
    if (!size) {
      const counts = new Map();
      for (const [, i, j, , n] of subset) {
        const a = areas.find((a) =>
          inside(a[2], (i + 0.5) * archive.dy, (j + 0.5) * archive.dx),
        );
        if (a) counts.set(a, (counts.get(a) || 0) + n);
      }
      assert.equal(
        [...counts.values()].some((n) => n >= 5),
        shade,
      );
    }
    checked++;
  }
}
assert.equal(
  resolution(
    [
      ["t", -1, 0, "X", 3],
      ["t", 0, 0, "X", 2],
    ],
    "t",
    "X",
  ),
  0,
);
assert.equal(
  resolution(
    [
      ["t", -1, 0, "X", 3],
      ["t", -2, 0, "X", 2],
    ],
    "t",
    "X",
  ),
  2,
);
console.log(checked, "search labels checked against original archives");

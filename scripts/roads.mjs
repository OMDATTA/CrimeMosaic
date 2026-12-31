// Extract named street lines for one central tile per featured city.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { gzipSync, gunzipSync } from "node:zlib";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
const root = process.argv[2] || "private/tiles";
mkdirSync(root, { recursive: true });
const get = (url) =>
  execFileSync(
    "curl",
    ["--compressed", "--max-time", "30", "--retry", "2", "-fsSL", url],
    { maxBuffer: 12000000 },
  );
const template = JSON.parse(get("https://tiles.openfreemap.org/planet"))
  .tiles[0];
if (!template.startsWith("https://tiles.openfreemap.org/planet/"))
  throw Error("Unexpected tile source");
const cities = JSON.parse(
  gunzipSync(Buffer.from(readFileSync("public/cities.txt", "utf8"), "base64")),
);
const out = {};
for (const regions of Object.values(cities))
  for (const entries of Object.values(regions))
    for (const [name, lat, lng, id] of entries) {
      if (!id) continue;
      const x = Math.floor(((lng + 180) / 360) * 16384),
        y = Math.floor(
          ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) *
            16384,
        );
      const path = root + "/" + x + "-" + y + ".pbf";
      if (!existsSync(path))
        writeFileSync(
          path,
          get(template.replace("{x}", x).replace("{y}", y).replace("{z}", 14)),
        );
      const layer = new VectorTile(new Pbf(readFileSync(path))).layers
        .transportation_name;
      const lines = new Map();
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i),
          label = f.properties.name;
        if (!label || f.type !== 2) continue;
        const g = f.toGeoJSON(x, y, 14).geometry;
        for (const line of g.type === "LineString"
          ? [g.coordinates]
          : g.coordinates) {
          const coords = line.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);
          const dist = Math.min(
            ...coords.map(([a, b]) =>
              Math.hypot((a - lng) * Math.cos((lat * Math.PI) / 180), b - lat),
            ),
          );
          if (!lines.has(label) || dist < lines.get(label)[0])
            lines.set(label, [dist, coords]);
        }
      }
      out[id] = [...lines]
        .sort((a, b) => a[1][0] - b[1][0])
        .slice(0, 150)
        .map(([n, [, coords]]) => [n, coords]);
      console.log(name, out[id].length);
    }
writeFileSync(
  "public/roads.txt",
  gzipSync(JSON.stringify({ template, out })).toString("base64"),
);

import assert from "node:assert/strict";
const origin = process.env.ATLAS_ORIGIN;
if (!origin) throw Error("ATLAS_ORIGIN is required");
async function read(path, type) {
  const res = await fetch(origin + path, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  assert.equal(res.status, 200, path);
  assert.ok(res.headers.get("content-type")?.includes(type), path);
  return res;
}
assert.match(await (await read("/", "text/html")).text(), /CrimeMosaic/);
assert.equal(
  (await (await read("/api/v1/health", "json")).json()).service,
  "CrimeMosaic",
);
const report = await (await read("/validation.json", "json")).json();
for (const id of ["chi", "sf"]) assert.ok(report[id].forecasts.length >= 6);
const coverage = await (await read("/coverage.json", "json")).json();
assert.ok(Object.keys(coverage).length >= 17);
for (const mode of ["day", "night"])
  assert.ok(
    (await (await read("/" + mode + ".webp", "image/webp")).arrayBuffer())
      .byteLength > 10000,
  );
assert.match(await (await read("/sw.js", "javascript")).text(), /cm-public-/);
console.log(
  "Atlas, API, validation, coverage, offline worker and globe textures passed",
);

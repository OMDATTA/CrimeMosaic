import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    permissions: ["geolocation"],
    geolocation: { latitude: 41.88, longitude: -87.63, accuracy: 10 },
  });
  const errors = [],
    requests = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(15000);
  await p.route(/^https:\/\//, (r) => {
    if (r.request().url().startsWith("https://tiles.openfreemap.org/styles/"))
      return r.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [
            {
              id: "background",
              type: "background",
              paint: { "background-color": "#efeceb" },
            },
          ],
        },
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    return r.abort();
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(
    "http://127.0.0.1:" +
      (process.env.ATLAS_TEST_PORT || 8000) +
      "/workspace?city=chi&month=2024-06&layer=heat",
  );
  await p.locator(".signalDot").first().waitFor();
  await p.locator("img.leaflet-image-layer").waitFor();
  const supported = await p.evaluate(
    () => !!document.createElement("canvas").getContext("webgl2"),
  );
  console.log("WebGL2 available", supported);
  if (supported) await p.locator("canvas.leaflet-image-layer").waitFor();
  await p.waitForLoadState("networkidle");
  const center = () => p.locator(".coords").innerText();
  const before = await center();
  assert.equal(await p.locator(".gpspoint").count(), 0);
  p.on("request", (r) => requests.push(r.url() + " " + (r.postData() || "")));
  await click("Locate me");
  await p.locator(".gpspoint").waitFor();
  assert.equal(await center(), before);
  await click("Stop locating");
  await p.locator(".gpspoint").waitFor({ state: "detached" });
  await p.context().setGeolocation({
    latitude: 22.572631,
    longitude: 88.363927,
    accuracy: 15,
  });
  await click("Locate me");
  await p.getByText(/Map tiles paused for privacy/).waitFor();
  await p.getByText(/Private view · Z/).waitFor();
  await click("Zoom in");
  await p.waitForTimeout(500);
  assert.deepEqual(requests, []);
  assert.doesNotMatch(
    await p.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage, location.href]),
    ),
    /22\.572|88\.363/,
  );
  await click("Stop locating");
  await p.locator(".gpspoint").waitFor({ state: "detached" });
  // Unmounting the location marker and restoring the viewport are separate
  // React updates. Network idle can already be true while tiles are paused.
  await p.waitForFunction(
    (expected) => document.querySelector(".coords")?.innerText === expected,
    before,
  );
  await p.waitForLoadState("networkidle");
  assert.equal(await center(), before);
  assert.doesNotMatch(requests.join(" "), /22\.572|88\.363/);
  // The country explorer is mounted separately from the incident atlas.
  requests.length = 0;
  await p.goto(new URL("/", p.url()).href);
  await p.locator(".countryList").getByText("Spain", { exact: true }).click();
  await p.locator(".routeMap .orangeSpot").first().waitFor();
  if (supported) {
    await p.locator(".routeMap canvas.leaflet-image-layer").waitFor();
    await p.waitForLoadState("networkidle");
    assert.ok(
      requests.some((url) =>
        url.startsWith("https://tiles.openfreemap.org/styles/"),
      ),
    );
  }
  assert.equal(
    requests.some((url) => url.includes("cartocdn.com")),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Hotspots, in-view GPS, private off-screen view and restoration passed",
  );
} finally {
  await browser.close();
}

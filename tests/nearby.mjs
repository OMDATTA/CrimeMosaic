import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    permissions: ["geolocation"],
    geolocation: { latitude: 41.88, longitude: -87.63, accuracy: 12 },
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(20000);
  const errors = [],
    requests = [];
  const move = async (coords) => {
    await p.waitForFunction(() => !!window.deliver);
    await p.evaluate((c) => window.deliver(c), coords);
  };
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.goto(
    "http://127.0.0.1:" + (process.env.ATLAS_TEST_PORT || 8000) + "/",
  );
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Near me");
  await p.getByText("Use my location", { exact: true }).waitFor();
  await p.waitForLoadState("networkidle");
  p.on("request", (r) => requests.push(r.url()));
  await click("Use my location");
  await p.locator(".nearPanel h2").filter({ hasText: "Chicago" }).waitFor();
  await click("Stop locating");
  await p.locator(".nearMap").waitFor({ state: "detached" });
  await p.evaluate(() => {
    navigator.geolocation.watchPosition = (callback) => {
      window.deliver = (coords) => callback({ coords });
      return 7;
    };
    navigator.geolocation.clearWatch = (id) => {
      if (id === 7) window.deliver = null;
    };
  });
  await click("Use my location");
  await move({ latitude: 41.88, longitude: -87.63, accuracy: 12 });
  await p.locator(".nearPanel h2").filter({ hasText: "Chicago" }).waitFor();
  await p.locator(".nearMap img.leaflet-image-layer").waitFor();
  await p.getByText("Categories near this point").waitFor();
  assert.match(
    await p.locator(".nearPanel").innerText(),
    /latest record \d{4}-\d{2}-\d{2}/,
  );
  await p.getByText("Cluster nearby cells", { exact: true }).click();
  for (const method of ["DBSCAN", "K-Means"]) {
    await p.getByLabel("Nearby model").selectOption(method);
    await p.getByText(/groups · .*noise cells/).waitFor();
  }
  await p.getByText(/Foreground alerts/).click();
  await p.getByText(/Watch all categories/).click();
  await p.getByText(/Foreground alerts · 1/).waitFor();
  await p.getByLabel("Nearby category").selectOption({ index: 1 });
  await p.getByLabel("Nearby radius").selectOption("250");
  await click("Pause following");
  await move({ latitude: 37.77, longitude: -122.42, accuracy: 30 });
  await p
    .locator(".nearPanel h2")
    .filter({ hasText: "San Francisco" })
    .waitFor();
  await move({ latitude: 22.5726, longitude: 88.3639, accuracy: 28 });
  await p.getByText(/No local report grid/).waitFor();
  assert.match(await p.locator(".nearIntro").innerText(), /West Bengal/i);
  await click("Stop locating");
  assert.equal(await p.locator(".nearMap").count(), 0);
  await p.waitForFunction(() => window.deliver === null);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    "Private GPS, temporal heatmap, moving between cities, and district fallback passed",
  );
} finally {
  await browser.close();
}

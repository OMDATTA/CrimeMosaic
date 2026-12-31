import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.stack);
  });
  p.setDefaultTimeout(20000);
  await p.route("https://**", (r) => r.abort());
  const url = "http://127.0.0.1:" + (process.env.ATLAS_TEST_PORT || 8000);
  await p.goto(url + "/workspace?city=chi&month=2024-06");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.getByText("High-resolution grids").click();
  await p.getByLabel("Grid precision").selectOption("100");
  await p.getByText(/valid reports retained/).waitFor();
  await click("Open detailed heatmap");
  await p.locator(".signalDot").first().waitFor();
  await p.locator(".signals summary").first().click();
  await p.locator(".peakList button").first().click();
  await p.getByText(/CTA rail/).waitFor();
  await p.getByText("Compare travel routes").click();
  await click("Compare two Chicago routes");
  await p.locator(".routeScore").nth(1).click();
  assert.equal(await p.locator(".routeScore").count(), 2);
  await click("Clear routes");
  const upload = (data) =>
    p.locator(".routeStudy input[type=file]").setInputFiles({
      name: "test.geojson",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await upload({ type: "Point", coordinates: [0, 0] });
  await p.locator(".routeStudy [role=alert]").waitFor();
  await upload({
    type: "LineString",
    coordinates: [
      [-87.62, 41.87],
      [-87.63, 41.88],
    ],
  });
  await p.locator(".routeScore").waitFor();
  await click("Clear routes");
  await p.getByLabel("Origin coordinates").fill("41.88, -87.634");
  await p.getByLabel("Destination coordinates").fill("41.897, -87.620");
  await p.evaluate(() => {
    const request = window.fetch.bind(window);
    window.fetch = (url, options) => {
      if (String(url).includes("/route/v1/driving/")) {
        window.routeRequest = String(url);
        return Promise.resolve(new Response("Unavailable", { status: 503 }));
      }
      return request(url, options);
    };
  });
  await p
    .getByRole("button", { name: "Request driving routes", exact: true })
    .press("Enter");
  assert.match(
    await p.evaluate(() => window.routeRequest),
    /driving\/-87\.634,41\.88;-87\.62,41\.897/,
  );
  await p.getByText(/No road route available/).waitFor();
  await p.evaluate(() =>
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition: (_ok, deny) => {
          setTimeout(deny, 5);
          return 1;
        },
        clearWatch: () => {},
      },
    }),
  );
  await click("Follow my live location");
  await p.getByText(/Location unavailable/).waitFor();
  await click("Map layers");
  await p.getByLabel("Base map", { exact: true }).selectOption("Satellite");
  await p.getByText(/Regional MODIS imagery/).waitFor();
  await p.goto(url);
  await click("Compare cities & regions");
  await p.getByLabel("Area 1", { exact: true }).waitFor();
  for (const [k, n] of [
    ["IN", 19],
    ["JP", 47],
    ["KR", 25],
    ["FR", 20],
  ]) {
    await p.getByLabel("Comparison dataset").selectOption(k);
    assert.equal(
      await p.getByLabel("Area 1", { exact: true }).locator("option").count(),
      n,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Fine grids, peaks, local route comparison and regional tables passed",
  );
} finally {
  await browser.close();
}

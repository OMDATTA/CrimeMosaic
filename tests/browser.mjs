import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 920 },
    geolocation: { latitude: 41.89, longitude: -87.63, accuracy: 12 },
    permissions: ["geolocation"],
    ignoreHTTPSErrors: true,
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.stack);
  });
  p.on("console", (e) => {
    if (e.type() === "error" && !e.text().includes("Failed to load"))
      console.log(e.text().slice(0, 75));
  });
  const click = (s) => p.getByRole("button", { name: s, exact: true }).click();
  const body = () => p.locator("body").innerText();
  async function shot(name) {
    if (process.env.PREVIEW)
      await p.screenshot({ path: "/tmp/cm-" + name + ".jpg", quality: 85 });
  }
  if (!process.env.PREVIEW) await p.route(/^https:\/\//, (r) => r.abort());
  await p.goto("http://127.0.0.1:8000/", { waitUntil: "domcontentloaded" });
  await p.getByText("Incident globe", { exact: true }).waitFor();
  await p.waitForTimeout(950);
  await shot("world");
  await click("Zoom globe in");
  await click("Reset globe");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(400);
  await shot("smallworld");
  await p.setViewportSize({ width: 1440, height: 920 });
  await p.emulateMedia({ reducedMotion: "reduce" });
  const country = async (n) =>
    p.locator(".countryList").getByText(n, { exact: true }).click();
  const place = async (n) =>
    p.locator(".placeList").getByText(n, { exact: true }).first().click();
  const world = async () =>
    p.locator("nav").getByText("Globe", { exact: true }).click();
  const via = async (c, r, n) => {
    await country(c);
    if (r) await place(r);
    await place(n);
  };
  const cityPaths = {
    tokyo: ["Japan", "Tokyo", "Tokyo"],
    berlin: ["Germany", "State of Berlin", "Berlin"],
    seoul: ["South Korea", "", "Seoul"],
    madrid: ["Spain", "Madrid", "Madrid"],
    lyon: ["France", "Auvergne-Rhône-Alpes", "Lyon"],
    marseille: ["France", "Provence-Alpes-Côte d'Azur", "Marseille"],
    paris: ["France", "Île-de-France", "Paris"],
  };
  for (const [city, n] of Object.entries({
    tokyo: 49,
    berlin: 12,
    seoul: 25,
    madrid: 21,
    lyon: 9,
    marseille: 16,
    paris: 20,
  })) {
    if (city !== "tokyo") await world();
    await via(...cityPaths[city]);
    await click("View reported counts");
    await p
      .locator(".districtRow")
      .nth(n - 1)
      .waitFor();
    assert.equal(await p.locator(".districtRow").count(), n);
    assert.equal(
      await p.locator(".districtView .leaflet-overlay-pane path").count(),
      n,
    );
    await shot(city);
    await p.locator(".districtRow").first().click();
    await p.locator(".districtDetail").waitFor();
    if (city === "berlin" || city === "tokyo")
      await p.locator(".subplaces").waitFor();
    await p.getByLabel("District measure").selectOption("1");
    await p.getByLabel("District period").selectOption({ index: 0 });
    await click("Fit city");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByLabel("Search districts").fill("18e");
  await p.locator(".districtRow").first().click();
  await p.waitForTimeout(550);
  await shot("parMobile");
  await p.setViewportSize({ width: 1440, height: 920 });
  await p.locator("nav").getByText("Globe").click();

  for (const country of [
    "South Korea",
    "Germany",
    "Spain",
    "France",
    "Argentina",
    "Canada",
  ]) {
    await world();
    await p.locator(".countryList").getByText(country, { exact: true }).click();
    await p.locator(".national summary").click();
    await p.locator(".context .series").first().waitFor();
    if (country === "Canada" || country === "Argentina") {
      await p.getByLabel("Province map year").selectOption("2022");
      await p.getByLabel("Region or metro").selectOption({ index: 3 });
      await shot(country);
    }
  }
  await world();
  await p.getByLabel("Find a country or archive").fill("Iceland");
  await p.locator(".suggest").getByText("Iceland", { exact: true }).click();
  await p.locator(".placeList button").first().waitFor();
  await world();
  const openArchive = async (name) => {
    if (name === "India") {
      await country("India");
      await p.getByText(/Annual district reports/).click();
      return;
    }
    const [nation, region] = {
      Chicago: ["United States", "Illinois"],
      "New York City": ["United States", "New York"],
      "Los Angeles": ["United States", "California"],
      "Buenos Aires": ["Argentina", "Buenos Aires F.D."],
      Montréal: ["Canada", "Quebec"],
      Cardiff: ["United Kingdom", "Wales"],
      Bristol: ["United Kingdom", "England"],
      Birmingham: ["United Kingdom", "England"],
      Leeds: ["United Kingdom", "England"],
    }[name] || ["India", "Karnataka"];
    await via(nation, region, name);
    await click("View incident map");
  };
  await openArchive("India");
  await p.getByText("29,949", { exact: true }).first().waitFor();
  await shot("india");
  await p.locator(".inmap [aria-label^='West Bengal']").focus();
  await p.keyboard.press("Enter");
  await p.getByText("West Bengal districts", { exact: true }).waitFor();
  await shot("districts");
  await p.getByLabel("India year").selectOption("2018");
  await p.getByLabel("India category").selectOption("15");
  await p.locator(".firStrip button").first().click();
  await p.locator("img.leaflet-image-layer").waitFor();
  await p.locator(".areaRanks button").first().waitFor();
  await shot("blr");
  await p.getByLabel("Year", { exact: true }).selectOption("2022");
  await click("Areas");
  await shot("wards");
  await world();
  for (const city of [
    "Mysuru",
    "Kalaburagi",
    "Hubballi–Dharwad",
    "Belagavi",
    "Mangaluru",
    "Cardiff",
    "Birmingham",
    "Bristol",
    "Leeds",
    "New York City",
    "Los Angeles",
  ]) {
    await openArchive(city);
    await p.locator(".metric").waitFor();
    if (["New York City", "Los Angeles"].includes(city))
      await p.locator(".areaRanks button").first().waitFor();
    else await p.locator("img.leaflet-image-layer").waitFor();
    await world();
  }
  await openArchive("India");
  await world();
  for (const [name, count] of [
    ["Montréal", "2,329"],
    ["Buenos Aires", "12,551"],
  ]) {
    await openArchive(name);
    await p.locator(".metric").getByText(count, { exact: true }).waitFor();
    await p.locator(".areaRanks button").first().waitFor();
    await shot(name);
    await world();
  }
  await openArchive("Chicago");
  await p.getByText("23,119", { exact: true }).waitFor();
  await p.waitForTimeout(1900);
  console.log((await body()).slice(0, 330));
  await p.locator("img.leaflet-image-layer").waitFor();
  await shot("atlas");
  await click("Areas");
  await p.locator(".areaRanks button").first().click();
  await p
    .locator(".popup")
    .getByText(/mapped in area/)
    .waitFor();
  assert.equal(
    await p
      .getByRole("button", { name: "Grid", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.match(await p.locator(".popup").innerText(), /Austin/);
  await shot("detail");
  await click("Export");
  const geoDownload = p.waitForEvent("download");
  await p.locator("dialog .dataset").nth(1).click();
  const geo = JSON.parse(
    (await import("node:fs")).readFileSync(
      await (await geoDownload).path(),
      "utf8",
    ),
  );
  assert.equal(geo.features[0].geometry.type, "Polygon");
  assert.equal(geo.features[0].geometry.coordinates[0].length, 5);
  assert.ok(geo.features.some((f) => f.properties.centre_area === "Austin"));
  await click("Close dialog");
  await click("Close selection");
  await click("Fit study area");
  await click("Heat");
  await p.locator("img.leaflet-image-layer").waitFor();
  await shot("heat");
  await click("Grid");
  await click("Circles");
  await click("Locate me");
  await p.getByText(/GPS ±12/).waitFor();
  await click("Fit study area");
  await click("Compare");
  assert.match(await body(), /22,206/);
  await click("Cluster lab");
  await click("Chicago benchmark study");
  await p.getByRole("dialog").getByText(/HDBSCAN/).first().waitFor();
  assert.match(await body(), /HDBSCAN/);
  await click("Close dialog");
  await click("Run both models");
  await p
    .getByText(/Silhouette/)
    .first()
    .waitFor();
  await p.getByRole("button", { name: "K-Means", exact: true }).waitFor();
  await shot("dbscan");
  await click("K-Means");
  await shot("clusters");
  await click("Export");
  const pending = p.waitForEvent("download");
  await p.locator("dialog .dataset").nth(2).click();
  const dl = await pending;
  const json = JSON.parse(
    (await import("node:fs")).readFileSync(await dl.path(), "utf8"),
  );
  assert.equal(json.report.kmeans.zones.length, 5);
  assert.equal(json.report.kmeans.noise, 0);
  assert.equal(
    json.report.dbscan.noise +
      json.report.dbscan.zones.reduce((a, z) => a + z.count, 0),
    json.points.reduce((a, z) => a + z.count, 0),
  );
  await click("Close dialog");
  await click("Data sources");
  await p.getByRole("button", { name: /Central London/ }).click();
  await p.getByText("5,338", { exact: true }).waitFor();
  await p.locator(".areaRanks button").first().waitFor();
  await shot("london");
  await click("Data sources");
  await p.getByRole("button", { name: /San Francisco/ }).click();
  await p.getByText("8,643", { exact: true }).waitFor();
  await click("Toggle theme");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(750);
  await shot("mobile");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await p.locator(".actions button").last().click();
  const file = p.locator("input[type=file][multiple]");
  await file.setInputFiles({
    name: "demo.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Date,Latitude,Longitude,Primary Type,Description\n" +
        '05/12/2024 10:15:00 PM,41.878,-87.629,THEFT,"one, two"\n'.repeat(6) +
        "2024-05-01,121,256,T,Test\n",
    ),
  });
  await p.getByText("My dataset", { exact: true }).waitFor();
  assert.match(await body(), /1 excluded/);
  assert.match(await body(), /1 mapped cells?/);
  if (process.env.BIG) {
    await p.locator(".actions button").last().click();
    await file.setInputFiles(process.env.BIG);
    await p
      .locator(".metric")
      .getByText("182,600", { exact: true })
      .waitFor({ timeout: 300000 });
    console.log("Large CSV verified");
  }
  assert.deepEqual(errors, []);
  console.log("Browser workflow OK");
} finally {
  await browser.close();
}

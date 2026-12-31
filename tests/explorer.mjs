import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const requests = [];
  p.on("request", (r) => requests.push(r.url()));
  await p.route(/^https:\/\//, (r) => r.abort());
  const base = "http://127.0.0.1:8000";
  await p.goto(base);
  await p.emulateMedia({ reducedMotion: "reduce" });

  assert.equal(
    await p.getByText(/Explore neighbourhoods|Explore district maps/).count(),
    0,
  );
  const place = async (n) =>
    p.locator(".placeList").getByText(n, { exact: true }).first().click();
  for (const [nation, region, name] of [
    ["Spain", "Andalusia", "Seville"],
    ["Spain", "Madrid", "Madrid"],
    ["France", "Île-de-France", "Paris"],
    ["Germany", "State of Berlin", "Berlin"],
    ["Germany", "Hesse", "Frankfurt"],
    ["Germany", "Baden-Wurttemberg", "Heidelberg"],
    ["Japan", "Osaka", "Osaka"],
    ["Japan", "Tokyo", "Tokyo"],
    ["South Korea", "", "Seoul"],
    ["Spain", "Catalonia", "Barcelona"],
    ["United States", "District of Columbia", "Washington DC"],
  ]) {
    console.log(name);
    await p.locator(".countryList").getByText(nation, { exact: true }).click();
    if (name === "Seville") {
      await p
        .locator(".routeMap img.leaflet-tile")
        .first()
        .waitFor({ state: "attached" });
      assert.ok(
        requests.some((url) =>
          url.startsWith("https://tile.openstreetmap.org/"),
        ),
      );
    }
    if (region) await place(region);
    await place(name);
    await p.locator(".placeList button").first().waitFor();
    await p.locator(".routeMap .orangeSpot").first().waitFor();
    if (
      ["Seville", "Barcelona", "Osaka", "Frankfurt", "Heidelberg"].includes(
        name,
      )
    ) {
      assert.match(await p.locator(".citySummary").innerText(), /in 2024/);
    }
    if (name === "Barcelona") {
      await p.setViewportSize({ width: 390, height: 844 });
      await p.getByLabel("Filter places").fill("gotic");
      await place("Barri Gòtic");
      await p.getByText("Roads & lanes", { exact: true }).waitFor();
      await p.getByText(/Map data unavailable/).waitFor();
      await p.getByText(/Show saved streets/).click();
      await p.locator(".placeRow").first().click();
      await p.locator(".roadChoice").waitFor();
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        390,
      );
      await p.locator(".trail").getByText("Barcelona").click();
      await p.setViewportSize({ width: 1280, height: 800 });
    }
    if (name !== "Washington DC")
      await p.locator("nav").getByText("Globe").click();
  }
  await p.getByText("View reported counts", { exact: true }).click();
  await p.locator(".districtRow").nth(45).waitFor();
  await p.goto(base + "/workspace?city=chi&month=2024-05");
  await p.locator(".metric strong").getByText("22,206").waitFor();
  await p.getByText(/Chicago community archives/).click();
  await p.getByText(/77 community areas/).waitFor();
  await p.getByLabel("Find Chicago community").fill("Austin");
  await p.getByText(/Export 1 area/).waitFor();
  await p.getByLabel("Close dialog").click();
  await p.getByText(/25 years of reports/).click();
  await p.getByText(/36 one-month/).waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Compare", exact: true }).click();
  await p.getByText("Compare linked maps").click();
  await p.locator(".pairedMap").nth(1).waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Data sources", exact: true }).click();
  await p.getByLabel(/Deduplicate/).check();
  const f = {
    name: "a.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "ID,Date,Latitude,Longitude\n" +
        [1, 2, 3, 4, 5].map((i) => i + ",2024-02-01,41.87,-87.65").join("\n"),
    ),
  };
  await p
    .locator("input[type=file][multiple]")
    .setInputFiles([f, { ...f, name: "b.csv" }]);
  await p.getByText(/5 duplicates removed/).waitFor();
  assert.equal(await p.locator(".metric strong").innerText(), "5");
  await p.getByRole("button", { name: "Data sources", exact: true }).click();
  const rows = Array.from({ length: 200001 }, (_, i) => ({
    date: "2024-01",
    lat: 41.001 + Math.floor(i / 1000) * 0.01,
    lng: -87.001 + (i % 1000) * 0.013,
  }));
  await p.locator("input[type=file][multiple]").setInputFiles({
    name: "cap.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(rows)),
  });
  await p
    .getByText(/Too many groups/)
    .first()
    .waitFor({ timeout: 30000 });
  assert.equal(
    requests.some((url) => url.includes("cartocdn.com")),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "City guides, DC, deep links, history, comparison and multi-file import passed",
  );
} finally {
  await browser.close();
}

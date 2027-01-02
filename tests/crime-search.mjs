import { chromium } from "playwright";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage({
    viewport: { width: 1320, height: 890 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(22000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.stack);
  });
  await p.route(/^https:\/\//, (r) => r.abort());
  const url = "http://127.0.0.1:" + (process.env.ATLAS_TEST_PORT || 8000);
  const open = async (n, q) => {
    await p.goto(url);
    await p.locator(".countryList").getByText(n, { exact: true }).click();
    await p.getByLabel("Search crime type", { exact: true }).fill(q);
  };

  const shot = async (name) => {
    if (process.env.SHOT)
      await p.screenshot({ path: "/tmp/crime" + name + ".png" });
  };
  await open("India", "theft");
  await p.locator(".crimeResult").first().waitFor();
  await shot("in");
  await p
    .locator(".crimeResult")
    .filter({ hasText: "Theft Property Crimes" })
    .click();
  await p.locator(".inmap").waitFor();
  assert.equal(await p.getByLabel("India category").inputValue(), "21");
  await p.locator(".inlist button").filter({ hasText: "West Bengal" }).click();
  await p.getByText("West Bengal districts", { exact: true }).waitFor();
  const india = JSON.parse(
    gunzipSync(
      Buffer.from(readFileSync("public/data/india.txt", "utf8"), "base64"),
    ),
  );
  const counts = {};
  for (const row of india.rows)
    if (row[0] === "2022" && row[1] === "West Bengal")
      counts[row[2]] = (counts[row[2]] || 0) + row[25];
  const [name, total] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const top = p.locator(".inlist button").first();
  assert.ok((await top.innerText()).includes(name));
  assert.equal(
    Number((await top.locator("b").innerText()).replaceAll(",", "")),
    total,
  );
  await top.click();
  await p.getByText("Registration circles", { exact: true }).waitFor();
  await p.locator(".crimeProfile").waitFor();
  console.log("India type, state, ranked district and circles passed");
  await open("United States", "theft");
  await p.locator(".crimeState").filter({ hasText: "Illinois" }).click();
  await shot("us");
  await p
    .locator(".crimeResult")
    .filter({ has: p.getByText("Theft", { exact: true }) })
    .click();
  await p.locator(".rankHeat .crimeList button").first().waitFor();
  assert.equal(
    await p.getByLabel("Category", { exact: true }).inputValue(),
    "Theft",
  );
  await p.locator("img.leaflet-image-layer").waitFor();
  await p.locator(".rankHeat .crimeList button").first().click();
  await p.locator(".rankHeat .crimeProfile").waitFor();
  await p.getByRole("button", { name: "Districts", exact: true }).waitFor();
  await shot("chi");
  console.log("USA query to Chicago heat and ranked neighbourhoods passed");
  await open("France", "burglary");
  await p.locator(".crimeState").filter({ hasText: "Île-de-France" }).click();
  await p.locator(".crimeResult").filter({ hasText: "Paris" }).first().click();
  await p.locator(".districtRow").first().click();
  await p.locator(".districtDetail .crimeProfile").waitFor();
  assert.equal(await p.getByLabel("District measure").inputValue(), "1");
  await shot("fr");
  console.log("France to Paris district profile passed");
  await open("Germany", "robbery");
  for (const n of ["State of Berlin", "Berlin"])
    await p.locator(".placeList").getByText(n, { exact: true }).first().click();
  await p.waitForFunction(
    () =>
      document.querySelector('[aria-label="Map crime type"]')
        ?.selectedOptions[0]?.textContent === "Robbery",
  );
  await p
    .locator(".leaflet-districtHeat-pane path")
    .first()
    .waitFor({ state: "attached" });
  await p.getByRole("button", { name: "Rank districts" }).click();
  await p.locator(".districtRow").first().waitFor();
  assert.equal(await p.getByLabel("District measure").inputValue(), "1");
  await open("United States", "Stalking");
  await p.locator(".crimeState").filter({ hasText: "Illinois" }).click();
  const stalk = p
    .locator(".crimeResult")
    .filter({ hasText: "Chicago" })
    .first();
  assert.match(await stalk.innerText(), /8× wider grid/);
  await stalk.click();
  await p.locator("img.leaflet-image-layer").waitFor();
  assert.match(await p.locator(".availability").innerText(), /8× wider/);
  await p.getByLabel("Category", { exact: true }).selectOption("Kidnapping");
  await p.getByText(/No qualifying map/).waitFor();
  await p.getByRole("button", { name: /Combine all 6/ }).click();
  await p.getByText("Combined periods", { exact: false }).first().waitFor();
  assert.equal(
    await p.getByLabel("Category", { exact: true }).inputValue(),
    "Kidnapping",
  );
  await p.getByText("Back to category archive").click();
  await p.getByText("Monthly history · all types").click();
  await p.getByText(/Visible cells only/).waitFor();
  assert.ok(
    (await p.getByLabel("Month", { exact: true }).locator("option").count()) >=
      36,
  );
  const updates = JSON.parse(
    readFileSync("public/history-updates.json", "utf8"),
  );
  assert.equal(
    await p.getByLabel("Month", { exact: true }).inputValue(),
    updates.chi.at(-1)?.period ?? "2025-12",
  );
  await p.locator("img.leaflet-image-layer").waitFor();
  await p.getByLabel("Month", { exact: true }).selectOption("2025-12");
  await p.locator("img.leaflet-image-layer").waitFor();
  console.log("Sparse cells, combined periods and history passed");
  await open("India", "हत्या");
  await p.locator(".crimeState").filter({ hasText: "Karnataka" }).click();
  await p
    .locator(".crimeResult")
    .filter({ hasText: "Mysuru" })
    .filter({ has: p.getByText("Murder", { exact: true }) })
    .click();
  await p.locator(".rankHeat .crimeList button").first().waitFor();
  await p.getByRole("button", { name: "Districts", exact: true }).waitFor();
  await open("India", "সাইবার");
  await p.getByText(/86,420 registered cases/).waitFor();
  await p.getByLabel("Cybercrime reporting year").selectOption("0");
  await p.getByText(/52,974 registered cases/).waitFor();
  await p.locator(".regional summary").last().click();
  await p.locator(".rateRow").first().waitFor();
  assert.equal(await p.locator(".rateRow").count(), 19);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole("button", { name: "Expand map", exact: true }).click();
  await p.getByRole("button", { name: "Show places and crimes" }).click();
  await p.getByLabel("Search crime type", { exact: true }).fill("চুরি");
  await p
    .locator(".crimeResult")
    .filter({ hasText: "Theft Property Crimes" })
    .waitFor();
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log("Taluk fallback, Indian statistics and mobile controls passed");
  assert.deepEqual(errors, []);
  console.log("Berlin preview and category handoff passed");
} finally {
  await browser.close();
}

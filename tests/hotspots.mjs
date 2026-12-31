import { chromium } from "playwright";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 850 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(18000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.route(/^https:\/\//, (r) => r.abort());
  const base = "http://127.0.0.1:" + (process.env.ATLAS_TEST_PORT || 8000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(base);
  await p
    .locator(".countryList")
    .getByText("United States", { exact: true })
    .click();
  for (const place of ["Illinois", "Chicago"])
    await p
      .locator(".placeList")
      .getByText(place, { exact: true })
      .first()
      .click();
  const sheet = p.locator(".heatSheet");
  await p.locator("img.leaflet-image-layer").waitFor();
  await p.getByLabel("Hotspot period").selectOption("2024-06");
  await click("Open highest hotspot");
  await sheet.waitFor();
  if (process.env.SHOT) await p.screenshot({ path: "/tmp/ht.png" });
  const data = JSON.parse(
    gunzipSync(
      Buffer.from(readFileSync("public/data/chi.txt", "utf8"), "base64"),
    ),
  );
  const verify = async (category = "") => {
    const [lat, lng] = (await sheet.locator(".mixFooter span").innerText())
      .split("\n")
      .at(-1)
      .split(", ")
      .map(Number);
    const rows = data.rows.filter(
      ([t, i, j, c]) =>
        t === "2024-06" &&
        i === Math.floor(lat / data.dy) &&
        j === Math.floor(lng / data.dx) &&
        (!category || category === c),
    );
    const expected = rows
      .filter((r) => r[4] >= 5)
      .map((r) => [r[3], r[4]])
      .sort();
    assert.ok(expected.length > 0);
    const shown = await sheet
      .locator(".typeBars > div")
      .evaluateAll((items) =>
        items.map((el) => [
          el.querySelector("span").textContent,
          Number(el.querySelector("strong").textContent.replaceAll(",", "")),
        ]),
      );
    assert.deepEqual(shown.sort(), expected);
    assert.equal(
      parseInt(
        (await sheet.locator(".mixBody b").innerText()).replaceAll(",", ""),
      ),
      rows.reduce((n, r) => n + r[4], 0),
    );
  };
  await verify();
  await click("Next hotspot");
  await sheet.getByText(/HOTSPOT 2 ·/).waitFor();
  await click("Close hotspot");
  await p.getByLabel("Hotspot crime type").selectOption("Theft");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByLabel("Hotspot crime type").waitFor();
  await click("Open highest hotspot");
  await verify("Theft");
  await p.waitForTimeout(350);
  if (process.env.SHOT) await p.screenshot({ path: "/tmp/htm.png" });
  assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
  await click("Close hotspot");
  await click("Heat");
  assert.equal(await p.locator(".signalDot").count(), 0);
  await p.goto(base + "/workspace?city=chi&month=2024-06&layer=heat");
  await p.locator(".signalDot").first().click();
  await sheet.waitFor();
  await verify();
  assert.deepEqual(errors, []);
  console.log("City and atlas hotspot type counts agree with Chicago archive");
} finally {
  await browser.close();
}

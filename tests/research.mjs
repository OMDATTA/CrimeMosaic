import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("https://**", (r) => r.abort());
  await page.goto("http://127.0.0.1:8000/workspace?city=chi&month=2024-06");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page
    .getByRole("heading", { name: "Chicago", exact: true })
    .first()
    .waitFor();
  await page.getByText("Quick guide & saved views").click();
  await click("Save archive view");
  await click("Remove");
  await click("Cluster lab");
  await click("Research lab · Compare models ↗");
  const lab = page.getByRole("dialog", { name: "Research lab" });
  await lab
    .locator("td")
    .getByText("OPTICS", { exact: true })
    .first()
    .waitFor();
  console.log("model comparison ready");
  await click("Advanced settings");
  await click("Run experiment");
  await lab
    .getByText(/Getis–Ord Gi\* ·/)
    .first()
    .waitFor();
  assert.equal(await lab.locator("figure").count(), 4);
  await click("Forecast tests");
  await click("30 days");
  await lab.getByText(/smallest mean absolute error/).waitFor();
  await click("Monthly change");
  await lab.getByText(/Largest increases/).waitFor();
  await lab.getByText(/Spatial validation/).click();
  await lab.getByText("Spatial transformer", { exact: true }).waitFor();
  await lab.getByText(/Rolling DBSCAN check/).waitFor();
  await lab.getByLabel("History archive").selectOption("sf");
  await lab.locator('a[href*="data.sfgov.org"]').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await lab.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
    true,
  );
  await click("Close");
  assert.deepEqual(errors, []);
  console.log("Research workflows passed");
} finally {
  await browser.close();
}

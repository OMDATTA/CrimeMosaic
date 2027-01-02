import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 820 },
    reducedMotion: "reduce",
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  await p.route(/^https:/, (r) => r.abort());
  const base = "http://127.0.0.1:" + (process.env.ATLAS_TEST_PORT || 8000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const shot = async (name) => {
    if (process.env.SHOT)
      await p.screenshot({ path: "/tmp/frame-" + name + ".png" });
  };
  await p.goto(base);
  await p.locator("[data-surface=day]").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await shot("day");
  await p.getByRole("button", { name: "Start rotation" }).waitFor();
  assert.ok((await p.locator(".starfield circle").count()) > 100);
  await click("Start rotation");
  await click("Pause rotation");
  await click("Country labels");
  assert.equal(await p.locator(".tags").isVisible(), false);
  await click("Country labels");
  await click("Toggle theme");
  await p.locator("[data-surface=night]").waitFor();
  await shot("night");
  await p.locator(".sky canvas").press("ArrowRight");
  await p.waitForFunction(
    () => navigator.serviceWorker?.controller?.state === "activated",
  );
  assert.ok(
    await p.evaluate(async () => {
      const files = (
        await Promise.all(
          (await caches.keys())
            .filter((k) => k.startsWith("cm-public-"))
            .map(async (k) => (await caches.open(k)).keys()),
        )
      ).flat();
      return (
        files.length > 20 &&
        files.every(
          ({ url }) =>
            url.startsWith(location.origin + "/") &&
            !url.includes("?") &&
            !url.includes("/api/"),
        )
      );
    }),
  );
  await ctx.setOffline(true);
  await p.reload();
  await p.locator("[data-surface=night]").waitFor();
  await click("Toggle theme");
  await p.locator("[data-surface=day]").waitFor();
  await click("Near me");
  await p.getByLabel("Preview city").selectOption("chi");
  await p.locator(".nearMap img.leaflet-image-layer").waitFor();
  await click("Save city on this device");
  await click("Remove city");
  console.log("Both Earth themes, keyboard and offline reload passed");
  await p.goto(base + "/workspace?city=chi&month=2024-06&category=Theft");
  await p.locator("img.leaflet-image-layer").waitFor();
  await click("Cluster lab");
  await click("Research lab · Compare models ↗");
  await click("Validation");
  await p.getByText("ST-DBSCAN", { exact: true }).waitFor();
  await shot("lab");
  await click("No season");
  await p.getByLabel("Study city").selectOption("sf");
  await p.locator(".validation summary").last().click();
  await p.locator(".validation svg").scrollIntoViewIfNeeded();
  await shot("forecast");
  await p.setViewportSize({ width: 390, height: 844 });
  const lab = p.getByRole("dialog", { name: "Research lab" });
  assert.ok(await lab.evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
  await click("Close");
  assert.deepEqual(errors, []);
  console.log("Offline Chicago heatmap and mobile model dashboard passed");
} finally {
  await browser.close();
}

import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
});
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 820 },
    });
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://127.0.0.1:4173/Myreptrack/");
    await p.getByText("Start training").waitFor();
    assert.equal(await p.locator("nav a").count(), 5);
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await p.screenshot({ path: "/tmp/myrep-" + width + ".png" });
    await p.locator(".cta").click();
    await p.getByText("Vrije training").click();
    await p.getByText(/Geen vaste/).waitFor();
    await p.locator(".settings").click();
    await p.getByText("Controleer op updates").click();
    await p.getByText("Geen nieuwe update gevonden.").waitFor();
    await p.getByText("Taal").click();
    await p.getByText("Theme").click();
    await context.setOffline(true);
    await p.reload();
    await p.getByText("Light", { exact: false }).waitFor();
    for (const name of ["Exercises", "Progress", "Body", "Home"]) {
      await p.getByRole("link", { name, exact: true }).click();
      if (name === "Exercises") {
        await p.getByText("Personal", { exact: true }).click();
        assert.equal(await p.locator(".panel .row").count(), 2);
      }
      if (["Progress", "Body"].includes(name))
        await p.locator(".recharts-area-curve").waitFor();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.getByText("Start workout").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      width,
      "navigation, preferences, offline reload and charts passed",
    );
    await context.close();
  }
} finally {
  await browser.close();
}

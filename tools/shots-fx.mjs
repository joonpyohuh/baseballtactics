// pixelfx visual check: node tools/shots-fx.mjs [baseUrl]
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "http://localhost:3211";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(base, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1600);
await page.screenshot({ path: ".harness/fx-menu.png" });
await page.click('[data-testid="new-game"]');
await page.click('[data-testid="tutorial-skip"]');
// open a 5-cost detail
await page.evaluate(() => { window.__bt.dispatch({ t: "DevSpawn", playerId: "dragons-15" }); });
const id = await page.evaluate(() => window.__bt.state().bench.find(Boolean));
await page.click(`[data-testid="unit-${id}"]`);
await page.click(`[data-testid="unit-${id}"]`);
await page.waitForTimeout(500);
await page.screenshot({ path: ".harness/fx-detail-reveal.png" });
await page.waitForTimeout(1500);
await page.screenshot({ path: ".harness/fx-detail.png" });
await page.keyboard.press("Escape");
// find a match with HR and 2B by trying seeds via new games
let found = null;
for (let i = 0; i < 25 && !found; i++) {
  await page.evaluate(() => window.__bt.dispatch({ t: "StartMatch" }));
  const ev = await page.evaluate(() => window.__bt.state().match.result.events.map((e) => (e.t === "PA" ? e.result : e.t)));
  const hr = ev.indexOf("HR"), db = ev.indexOf("2B");
  if (hr >= 0 && db >= 0) found = { hr, db };
  else {
    await page.evaluate(() => { const b = window.__bt; b.dispatch({ t: "SetPlayback", index: 999 }); b.dispatch({ t: "FinishMatch" }); b.dispatch({ t: "NextRound" }); });
  }
}
console.log("found", found);
if (found) {
  await page.waitForSelector('[data-testid="battle"]');
  await page.click('[data-testid="speed-1"]').catch(() => {});
  await page.click('button[aria-label="일시정지"]');
  await page.evaluate((i) => window.__bt.dispatch({ t: "SetPlayback", index: i + 1 }), found.db);
  await page.waitForTimeout(800);
  await page.screenshot({ path: ".harness/fx-double.png" });
  await page.evaluate((i) => window.__bt.dispatch({ t: "SetPlayback", index: i + 1 }), found.hr);
  await page.waitForTimeout(900);
  await page.screenshot({ path: ".harness/fx-homer-1.png" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: ".harness/fx-homer-2.png" });
}
await browser.close();
console.log("errors:", errors.length ? errors : "none");

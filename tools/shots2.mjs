// Secondary screens: node tools/shots2.mjs
import { chromium } from "@playwright/test";
const base = "http://localhost:3210";
const browser = await chromium.launch();
const errors = [];
async function mobile(W, H) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-testid="new-game"]');
  await page.waitForTimeout(300);
  return page;
}
const page = await mobile(390, 844);
await page.screenshot({ path: ".harness/s2-tutorial.png" });
await page.click('[data-testid="tutorial-skip"]');
// give the player a legend + gold to see high-cost cards in the shop
await page.evaluate(() => {
  const bt = window.__bt;
  bt.dispatch({ t: "DevSetGold", value: 200 });
  for (let i = 0; i < 9; i++) bt.dispatch({ t: "BuyXp" });
  for (let i = 0; i < 6; i++) { bt.dispatch({ t: "Reroll" }); const s = bt.state(); if (s.shop.slots.some((id) => id && id.endsWith("-15"))) break; }
});
await page.waitForTimeout(800);
await page.screenshot({ path: ".harness/s2-shop-highlevel.png" });
await page.click('button[aria-label="상대 팀 정보"]');
await page.waitForTimeout(400);
await page.screenshot({ path: ".harness/s2-opponent.png" });
await page.keyboard.press("Escape");
await page.click('[data-testid="order-btn"]');
await page.waitForTimeout(400);
await page.screenshot({ path: ".harness/s2-order.png" });
await page.keyboard.press("Escape");
await page.click('button[aria-label="레벨 및 상점 확률"]');
await page.waitForTimeout(400);
await page.screenshot({ path: ".harness/s2-odds.png" });
await page.keyboard.press("Escape");
// end screens
for (const phase of ["VICTORY", "GAME_OVER"]) {
  await page.evaluate((ph) => {
    const s = structuredClone(window.__bt.state());
    s.phase = ph; s.matchIndex = 24; s.record = { w: 17, l: 6, d: 2 }; s.totalHomeRuns = 31; s.hp = ph === "VICTORY" ? 34 : 0;
    window.__bt.load(s);
  }, phase);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.harness/s2-end-${phase}.png` });
}
// desktop
const d = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const dp = await d.newPage();
dp.on("pageerror", (e) => errors.push(String(e)));
await dp.goto(base, { waitUntil: "networkidle" });
await dp.evaluate(() => localStorage.clear());
await dp.reload({ waitUntil: "networkidle" });
await dp.click('[data-testid="new-game"]');
await dp.waitForTimeout(300);
await dp.click('[data-testid="tutorial-skip"]');
await dp.waitForTimeout(400);
await dp.screenshot({ path: ".harness/s2-desktop.png" });
await browser.close();
console.log("errors:", errors.length ? errors : "none");

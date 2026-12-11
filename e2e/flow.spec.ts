import { expect, test, type Page } from "@playwright/test";

type Cmd = Record<string, unknown> & { t: string };
const bt = (page: Page, cmd: Cmd) => page.evaluate((c) => (window as unknown as { __bt: { dispatch: (x: unknown) => string | undefined } }).__bt.dispatch(c), cmd);
const state = <T,>(page: Page, fn: string) => page.evaluate((f) => {
  const s = (window as unknown as { __bt: { state: () => unknown } }).__bt.state();
  return new Function("s", `return ${f}`)(s);
}, fn) as Promise<T>;
const gold = async (page: Page) => Number(await page.getByTestId("gold").innerText());

async function inViewport(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  const vp = page.viewportSize()!;
  expect(box, testId).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
}

test("full season loop on mobile", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // 1. new game (+ tutorial skip)
  await page.getByTestId("new-game").click();
  await page.getByTestId("tutorial-skip").click();
  await expect(page.getByTestId("start-btn")).toHaveText(/경기 시작/);
  expect(await state<number>(page, "s.units.length")).toBe(10);
  for (const id of ["start-btn", "reroll-btn", "xp-btn", "lock-btn"]) await inViewport(page, id);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

  // 2. player detail from shop name
  await page.locator('[aria-label$="상세 정보"]').first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("능력치");
  await page.keyboard.press("Escape");

  // 3. buy
  await bt(page, { t: "DevSetGold", value: 30 });
  const before = await gold(page);
  const cost = await state<number>(page, "s.shop.slots[0] ? 1 : 0");
  await page.getByTestId("shop-0").click();
  await expect.poll(() => gold(page)).toBeLessThan(before);
  expect(cost).toBe(1);
  expect(await state<number>(page, "s.bench.filter(Boolean).length")).toBe(1);

  // 4. swap bench <-> field via tap-select-tap
  const benchId = await state<string>(page, "s.bench.find(Boolean)");
  const pitcher = await page.evaluate((id) => (window as unknown as { __bt: { isPitcher: (i: string) => boolean } }).__bt.isPitcher(id), benchId);
  // same player already on the field? then the only legal swap is with that copy
  const dupSlot = await state<string | null>(page, `(() => { const b = s.units.find(u => u.instanceId === '${'${benchId}'}'); const e = Object.entries(s.field).find(([k, v]) => v && s.units.find(u => u.instanceId === v).playerId === b.playerId); return e ? e[0] : null; })()`.replace("${benchId}", benchId));
  const targetSlot = dupSlot ?? (pitcher ? "P" : "DH");
  await page.getByTestId(`unit-${benchId}`).click();
  await expect(page.getByTestId("selection-bar")).toBeVisible();
  const occupant = await state<string>(page, `s.field['${targetSlot}']`);
  await page.getByTestId(`unit-${occupant}`).click();
  await expect.poll(() => state<string>(page, `s.field['${targetSlot}']`)).toBe(benchId);

  // 5. merge: two copies already owned + buy the third from the shop
  const pid = await state<string>(page, "s.shop.slots.find(Boolean)");
  const slot = await state<number>(page, "s.shop.slots.findIndex(Boolean)");
  await bt(page, { t: "DevSpawn", playerId: pid });
  await bt(page, { t: "DevSpawn", playerId: pid });
  await page.getByTestId(`shop-${slot}`).click();
  await expect(page.getByText("2성 승급")).toBeVisible();
  expect(await state<number[]>(page, `s.units.filter(u => u.playerId === '${pid}').map(u => u.stars)`)).toContain(2);

  // 6. reroll
  const g1 = await gold(page);
  await page.getByTestId("reroll-btn").click();
  await expect.poll(() => gold(page)).toBe(g1 - 2);

  // 7. xp buy
  const g2 = await gold(page);
  const lvl = await state<number>(page, "s.level");
  await page.getByTestId("xp-btn").click();
  await expect.poll(() => gold(page)).toBe(g2 - 4);
  expect(await state<number>(page, "s.level")).toBeGreaterThanOrEqual(lvl);

  // 8. chemistry
  await page.getByTestId("chem-strip").click();
  await expect(page.getByRole("dialog")).toContainText("팀 케미스트리");
  await page.keyboard.press("Escape");

  // batting order sheet
  await page.getByTestId("order-btn").click();
  await page.getByTestId("order-row-0").click();
  await page.getByTestId("order-row-1").click();
  await page.keyboard.press("Escape");

  // 9-11. start, speed, skip, result
  await page.getByTestId("auto-btn").click();
  await page.getByTestId("start-btn").click();
  await expect(page.getByTestId("battle")).toBeVisible();
  await page.getByTestId("speed-2").click();
  await page.getByTestId("speed-4").click();
  await page.waitForTimeout(1200);
  const expectedHome = await state<number>(page, "s.match.result.homeScore");
  await page.getByTestId("skip-btn").click();
  await expect(page.getByTestId("result")).toBeVisible();
  await expect(page.getByTestId("income-total")).toBeVisible();
  expect(await state<number>(page, "s.lastSummary.homeScore")).toBe(expectedHome);
  const goldAfter = await state<number>(page, "s.gold");

  // 12. next round
  await page.getByTestId("next-round").click();
  await expect(page.getByTestId("start-btn")).toBeVisible();
  expect(await state<number>(page, "s.matchIndex")).toBe(1);
  expect(await state<number>(page, "s.gold")).toBe(goldAfter);

  // 13. reload and continue
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("start-btn")).toBeVisible();
  expect(await state<number>(page, "s.matchIndex")).toBe(1);
  expect(errors).toEqual([]);
});

test("refresh during a match keeps the same result and pays once", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId("new-game").click();
  await page.getByTestId("tutorial-skip").click();
  await page.getByTestId("start-btn").click();
  await expect(page.getByTestId("battle")).toBeVisible();
  const r1 = await state<string>(page, "JSON.stringify([s.match.result.homeScore, s.match.result.awayScore, s.match.seed])");
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("battle")).toBeVisible();
  expect(await state<number>(page, "s.playback")).toBeGreaterThan(0);
  const r2 = await state<string>(page, "JSON.stringify([s.match.result.homeScore, s.match.result.awayScore, s.match.seed])");
  expect(r2).toBe(r1);
  await page.getByTestId("skip-btn").click();
  await expect(page.getByTestId("result")).toBeVisible();
  const g = await state<number>(page, "s.gold");
  await page.reload();
  await page.getByTestId("continue").click();
  await expect(page.getByTestId("result")).toBeVisible();
  expect(await state<number>(page, "s.gold")).toBe(g);
});

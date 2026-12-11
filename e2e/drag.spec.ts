import { expect, test, type Page } from "@playwright/test";

const state = <T,>(page: Page, expr: string) =>
  page.evaluate((f) => new Function("s", `return ${f}`)((window as unknown as { __bt: { state: () => unknown } }).__bt.state()), expr) as Promise<T>;

async function drag(page: Page, from: string, to: string) {
  const a = (await page.locator(from).boundingBox())!;
  const b = (await page.locator(to).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 - 12, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

test("drag bench -> field swaps, drag to shop sells", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId("new-game").click();
  await page.getByTestId("tutorial-skip").click();

  // put a copy of the CF on the bench: the only legal field drop for it is the CF slot (same player can't stand twice)
  const pid = await state<string>(page, "s.units.find(u => u.instanceId === s.field.CF).playerId");
  await page.evaluate((p) => (window as unknown as { __bt: { dispatch: (c: unknown) => void } }).__bt.dispatch({ t: "DevSpawn", playerId: p }), pid);
  const benchId = await state<string>(page, "s.bench.find(Boolean)");
  const isPitcher = await page.evaluate((id) => (window as unknown as { __bt: { isPitcher: (i: string) => boolean } }).__bt.isPitcher(id), benchId);
  const dupSlot = await state<string | null>(page, `(() => { const b = s.units.find(u => u.instanceId === '${benchId}'); const e = Object.entries(s.field).find(([k, v]) => v && v !== '${benchId}' && s.units.find(u => u.instanceId === v).playerId === b.playerId); return e ? e[0] : null; })()`);
  const slot = dupSlot ?? (isPitcher ? "P" : "DH");
  await drag(page, `[data-testid="unit-${benchId}"]`, `[data-slot="${slot}"]`);
  await expect.poll(() => state<string>(page, `s.field['${slot}']`)).toBe(benchId);

  // drag a bench unit onto the shop -> sold
  const benchNow = await state<string>(page, "s.bench.find(Boolean)");
  const gold = await state<number>(page, "s.gold");
  await drag(page, `[data-testid="unit-${benchNow}"]`, '[data-testid="shop"]');
  await expect.poll(() => state<boolean>(page, `!s.units.some(u => u.instanceId === '${benchNow}')`)).toBe(true);
  expect(await state<number>(page, "s.gold")).toBeGreaterThan(gold);

  // a plain tap still selects (no accidental drag)
  const fieldId = await state<string>(page, "s.field.LF");
  await page.getByTestId(`unit-${fieldId}`).click();
  await expect(page.getByTestId("selection-bar")).toBeVisible();
});

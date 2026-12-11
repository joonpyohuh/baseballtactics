import { expect, test } from "@playwright/test";

// Admin credentials are never committed: provide them via env to run the admin part.
const ADMIN_ID = process.env.E2E_ADMIN_ID;
const ADMIN_PW = process.env.E2E_ADMIN_PW;

test("guest play, signup, and admin gate", async ({ page, browser }) => {
  const uid = `u${Date.now().toString(36).slice(-7)}`;
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId("account-bar")).toContainText("비회원");

  // guest can play a match without an account
  await page.getByTestId("new-game").click();
  await page.getByTestId("tutorial-skip").click();
  await page.getByTestId("start-btn").click();
  await page.getByTestId("skip-btn").click();
  await expect(page.getByTestId("result")).toBeVisible();
  await page.getByTestId("next-round").click();
  await page.getByRole("button", { name: "설정" }).click();
  await page.getByText("메인 메뉴로").click();

  // signup validation + success
  await page.getByTestId("login-open").click();
  await page.getByRole("tab", { name: "회원가입" }).click();
  await page.fill('input[name="id"]', uid);
  await page.fill('input[name="password"]', "pass1234");
  await page.fill('input[name="confirm"]', "different");
  await page.getByTestId("account-submit").click();
  await expect(page.locator("p[role=alert]")).toContainText("일치하지 않습니다");
  await page.fill('input[name="confirm"]', "pass1234");
  await page.getByTestId("account-submit").click();
  await expect(page.getByTestId("account-bar")).toContainText(uid);

  // duplicate id rejected
  const dup = await page.request.post("/api/auth/signup", { data: { id: uid, password: "pass1234", confirm: "pass1234" } });
  expect(dup.status()).toBe(400);

  // logout -> login again
  await page.getByRole("button", { name: "로그아웃" }).click();
  await expect(page.getByTestId("account-bar")).toContainText("비회원");
  await page.getByTestId("login-open").click();
  await page.fill('input[name="id"]', uid);
  await page.fill('input[name="password"]', "wrong");
  await page.getByTestId("account-submit").click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await page.fill('input[name="password"]', "pass1234");
  await page.getByTestId("account-submit").click();
  await expect(page.getByTestId("account-bar")).toContainText(uid);

  // a regular member cannot open the console
  const other = await (await browser.newContext()).newPage();
  await other.goto("/admin");
  await expect(other.getByTestId("admin-login")).toBeVisible();
  await expect(other.getByTestId("admin-dashboard")).toHaveCount(0);
  await other.fill('input[name="id"]', uid);
  await other.fill('input[name="password"]', "pass1234");
  await other.getByTestId("admin-submit").click();
  await expect(other.locator("p[role=alert]")).toContainText("관리자 계정이 아닙니다");

  if (!ADMIN_ID || !ADMIN_PW) return;
  await other.fill('input[name="id"]', ADMIN_ID);
  await other.fill('input[name="password"]', ADMIN_PW);
  await other.getByTestId("admin-submit").click();
  await expect(other.getByTestId("admin-dashboard")).toContainText(uid);
});

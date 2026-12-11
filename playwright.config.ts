import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BASE_URL ?? "http://localhost:3210";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL, trace: "off" },
  webServer: process.env.BASE_URL ? undefined : { command: "npx next dev -p 3210", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "390x844", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, browserName: "chromium" } },
    { name: "360x800", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 800 }, browserName: "chromium" } },
  ],
});

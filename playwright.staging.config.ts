import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/staging", fullyParallel: false, workers: 1, retries: 0,
  timeout: 90000, reporter: "list",
  // Never capture temporary passwords, session cookies or auth tokens in traces.
  use: { headless: true, trace: "off", video: "off", screenshot: "off" },
  outputDir: "output/staging-e2e",
});

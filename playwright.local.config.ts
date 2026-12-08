import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/local", fullyParallel: false, workers: 1, retries: 0,
  timeout: 90000, reporter: "list",
  use: { headless: true, trace: "off", video: "off", screenshot: "off",
    baseURL: "http://127.0.0.1:3000" },
  outputDir: "output/local-e2e-results",
});

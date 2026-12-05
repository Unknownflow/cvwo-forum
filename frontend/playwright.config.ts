import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: false,
    workers: 1,
    retries: 0,
    forbidOnly: !!process.env.CI,
    timeout: 120_000,
    expect: { timeout: 10_000 },
    globalTimeout: 30 * 60_000,
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        actionTimeout: 10_000,
        navigationTimeout: 15_000,
        browserName: "chromium",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
});

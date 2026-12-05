import { test, expect } from "./fixtures";

test("built application submits registration to the real migrated API", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Username").fill("harness_student");
    await page.getByLabel("Password").fill("RegressionPass1");
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
    const response = await page.request.get("/api/topics/?key=title&order=asc");
    expect(response.status()).toBe(200);
});

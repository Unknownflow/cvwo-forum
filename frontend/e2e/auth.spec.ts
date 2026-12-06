import { createHmac } from "crypto";
import { test, expect } from "./fixtures";
import { api, gate, login, logout, nav, password, register } from "./actions";

test("registration, rejected credentials, protected navigation and logout use real sessions", async ({ page }) => {
    for (const path of ["/topics", "/likes", "/users/alice", "/topics/42/posts", "/topics/42/posts/54/comments"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    }
    await register(page);
    await logout(page);
    expect((await page.request.get("/api/topics/")).status()).toBe(401);
    expect((await page.context().cookies()).filter((c) => /^(access_token|refresh_token)$/.test(c.name))).toHaveLength(
        0,
    );
    await nav(page, "Likes").click();
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    await page.getByLabel("Username").fill("alice");
    await page.getByLabel("Password").fill("WrongPassword1");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(/invalid|incorrect|failed|unauthorized/i);
    await expect(page.getByLabel("Username")).toHaveValue("alice");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
    await api(page.request, "GET", "/topics/?key=title&order=asc");
});

test("auth rejects duplicate registration and guards a delayed submission without losing input", async ({ page }) => {
    await api(page.request, "POST", "/auth/signup", { username: "alice", password });
    await page.goto("/register");
    await page.getByLabel("Username").fill("alice");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(/exist|taken|failed|409|400/i);
    await expect(page.getByLabel("Username")).toHaveValue("alice");
    await expect(page.getByLabel("Password")).toHaveValue(password);
    const pending = gate();
    let writes = 0;
    await page.route("**/api/auth/signup", async (route) => {
        writes++;
        await pending.promise;
        await route.continue();
    });
    await page.getByLabel("Username").fill("bob");
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(page.getByRole("button", { name: "Loading...", exact: true })).toBeDisabled();
    await expect(page.getByLabel("Username")).toBeDisabled();
    await expect(page.getByLabel("Password")).toBeDisabled();
    await page.keyboard.press("Enter");
    expect(writes).toBe(1);
    pending.release();
    await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
    await logout(page);
    await login(page, "bob");
});

test("expired access is refreshed while the original browser submission persists once", async ({ page }) => {
    await register(page);
    await expect(page.getByRole("status")).toContainText("No topics yet.");
    await page.getByRole("button", { name: "Create topic", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "New topic name" });
    await dialog.getByLabel("Title").fill("Refreshed submission");
    const cookies = await page.context().cookies();
    const access = cookies.find((c) => c.name === "access_token")!;
    const refresh = cookies.find((c) => c.name === "refresh_token")!;
    const parts = access.value.split(".");
    const payload = JSON.parse(Buffer.from(parts[1], "base64").toString());
    const encode = (value: Buffer) =>
        value.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    const unsigned = `${parts[0]}.${encode(Buffer.from(JSON.stringify({ ...payload, exp: 1 })))}`;
    // This explicit harness-only signing key is never a deployed credential.
    const expired = `${unsigned}.${encode(
        createHmac("sha256", "forum-regression-only-access-signing-secret").update(unsigned).digest(),
    )}`;
    await page.context().addCookies([{ ...access, value: expired }]);
    let submissions = 0;
    page.on("request", (r) => {
        if (r.method() === "POST" && new URL(r.url()).pathname === "/api/topics/") submissions++;
    });
    await dialog.getByRole("button", { name: "Create topic", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Refreshed submission", exact: true })).toBeVisible();
    expect(submissions).toBe(1);
    expect(await api(page.request, "GET", "/topics/?key=title&order=asc")).toEqual([
        expect.objectContaining({ title: "Refreshed submission", author: "alice" }),
    ]);
    const renewed = await page.context().cookies();
    expect(renewed.find((c) => c.name === "access_token")!.value).not.toBe(expired);
    expect(renewed.find((c) => c.name === "refresh_token")!.value).not.toBe(refresh.value);
});

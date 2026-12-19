import { test, expect } from "./fixtures";
import { api, card, gate, nav, openTopic, register, seedPost, seedTopic } from "./actions";

test("loading and failed topic reads recover through navigation and empty discussions stay usable", async ({
    page,
}) => {
    const delayed = gate(),
        entered = gate();
    await page.route(
        (url) => url.pathname === "/api/topics/",
        async (route) => {
            if (route.request().method() !== "GET") return route.continue();
            entered.release();
            await delayed.promise;
            await route.fulfill({ status: 500, contentType: "text/plain", body: "Controlled read failure" });
        },
    );
    await register(page);
    await entered.promise;
    await expect(page.getByRole("status", { name: "Loading content" })).toBeVisible();
    await expect(nav(page, "Likes")).toBeEnabled();
    delayed.release();
    await expect(page.getByRole("alert")).toContainText("Error loading topics", { timeout: 20_000 });
    await page.unrouteAll({ behavior: "wait" });
    await nav(page, "Likes").click();
    await nav(page, "Topics").click();
    await expect(page.getByRole("status")).toContainText("No topics yet.");
    await expect(page.getByRole("button", { name: "Create topic", exact: true })).toBeEnabled();
    const topic = await seedTopic(page.request, "Read recovery topic");
    const post = await seedPost(page.request, topic.id, "Read recovery post");
    await openTopic(page, topic.title);
    const commentRead = `/api/posts/${post.id}/comments`;
    await page.route(
        (url) => url.pathname === commentRead,
        async (route) =>
            route.fulfill({ status: 500, contentType: "text/plain", body: "Controlled comment read failure" }),
    );
    await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Error loading comments", { timeout: 20_000 });
    await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: topic.title, exact: true }),
    ).toBeEnabled();
    await page.unrouteAll({ behavior: "wait" });
    await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: topic.title, exact: true })
        .click();
    await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
    await expect(page.getByRole("status")).toContainText("No comments yet.");
    await expect(page.getByRole("button", { name: "Create comment", exact: true })).toBeEnabled();
});

for (const kind of ["topic", "post"] as const) {
    test(`unavailable ${kind} reports a failed read without breaking discussion navigation`, async ({ page }) => {
        await register(page);
        const topic = await seedTopic(page.request, "Unavailable topic");
        const post = await seedPost(page.request, topic.id, "Unavailable post");
        await openTopic(page, topic.title);
        if (kind === "post") {
            await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
            await expect(page.getByRole("status").filter({ hasText: "No comments yet." })).toBeVisible();
        }
        const discussionURL = page.url();
        // Visit while present, then return through browser history after deletion.
        // A list refetch may correctly remove the deleted card before a click.
        await nav(page, "Topics").click();
        // Wait for the discussion to unmount before going back so its reads refetch.
        await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
        await api(page.request, "DELETE", kind === "topic" ? `/topics/${topic.id}` : `/posts/${post.id}`);
        expect((await page.request.get(kind === "topic" ? `/api/topics/${topic.id}` : `/api/posts/${post.id}`)).ok()).toBe(false);
        await page.goBack();
        await expect(page).toHaveURL(discussionURL);
        await expect(
            page
                .getByRole("alert")
                .filter({ hasText: /Error loading/ })
                .first(),
        ).toBeVisible({ timeout: 20_000 });
        await nav(page, "Topics").click();
        await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
        if (kind === "topic") await expect(page.getByRole("status")).toContainText("No topics yet.");
        else {
            await openTopic(page, topic.title);
            await expect(page.getByRole("status")).toContainText("No posts found.");
        }
    });
}

test("unknown routes offer a usable return home", async ({ page }) => {
    await page.goto("/no-such-forum-page");
    await expect(page.getByRole("heading", { name: "404 error", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Return to home", exact: true }).click();
    await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
});

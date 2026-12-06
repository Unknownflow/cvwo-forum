import { test, expect } from "./fixtures";
import { api, card, chooseSort, gate, openTopic, register, seedComment, seedPost, seedTopic } from "./actions";

test("topic sorts use titles and stored post totals", async ({ page }) => {
    await register(page);
    const a = await seedTopic(page.request, "Alpha topic");
    const z = await seedTopic(page.request, "Zeta topic");
    await seedPost(page.request, a.id, "Alpha post one");
    await seedPost(page.request, a.id, "Alpha post two");
    await seedPost(page.request, z.id, "Zeta post");
    await openTopic(page, "Alpha topic");
    await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Topics", exact: true })
        .click();
    for (const [sort, expected] of [
        ["Top", ["Alpha topic", "Zeta topic"]],
        ["Descending", ["Zeta topic", "Alpha topic"]],
        ["Ascending", ["Alpha topic", "Zeta topic"]],
    ] as const) {
        await chooseSort(page, sort);
        await expect(page.getByRole("article").getByRole("heading")).toHaveText([...expected]);
    }
    await expect(
        card(page, "Alpha topic").getByRole("button", { name: "2 posts in Alpha topic", exact: true }),
    ).toBeVisible();
});

for (const kind of ["post", "comment"] as const) {
    test(`${kind} search stays scoped, preserves literal query text and latest intent with all sorts`, async ({
        page,
    }) => {
        await register(page);
        const topic = await seedTopic(page.request, "Search discussion");
        const elsewhere = await seedTopic(page.request, "Unrelated discussion");
        const first = await seedPost(page.request, topic.id, "route & + # ?");
        const second = await seedPost(page.request, topic.id, "route alternative");
        const foreign = await seedPost(page.request, elsewhere.id, "route foreign");
        let targetFirst = first,
            targetSecond = second;
        if (kind === "comment") {
            targetFirst = await seedComment(page.request, first.id, "route & + # ?");
            targetSecond = await seedComment(page.request, first.id, "route alternative");
            await seedComment(page.request, second.id, "route wrong post");
            await seedComment(page.request, foreign.id, "route foreign");
        }
        const plural = `${kind}s`;
        const idKey = kind === "post" ? "postID" : "commentID";
        await api(page.request, "POST", `/${plural}/likes/`, { [idKey]: targetFirst.id, likeType: 1 });
        await api(page.request, "POST", `/${plural}/likes/`, { [idKey]: targetSecond.id, likeType: -1 });
        await openTopic(page, "Search discussion");
        if (kind === "comment")
            await card(page, first.header).getByRole("link", { name: first.header, exact: true }).click();
        const items = page
            .getByRole("article")
            .filter({ has: page.getByRole("button", { name: `Like ${kind}`, exact: true }) });
        const labels = kind === "post" ? items.getByRole("heading") : items.getByText(/^route/);
        for (const [sort, expected] of [
            ["Top", ["route & + # ?", "route alternative"]],
            ["Newest", ["route alternative", "route & + # ?"]],
            ["Oldest", ["route & + # ?", "route alternative"]],
        ] as const) {
            await chooseSort(page, sort);
            await expect(labels).toHaveText([...expected]);
        }
        const search = page.getByRole("searchbox", { name: `Search ${plural}` });
        await search.fill("route & + # ?");
        await expect(items).toHaveCount(1);
        await expect(items).toContainText("route & + # ?");
        const endpoint = kind === "post" ? `/api/topics/${topic.id}/posts` : `/api/posts/${first.id}/comments`;
        const oldRequest = gate(),
            releaseOld = gate();
        await page.route(
            (url) => url.pathname === endpoint,
            async (route) => {
                if (new URL(route.request().url()).searchParams.get("searchTerm") === "route") {
                    const response = await route.fetch();
                    oldRequest.release();
                    await releaseOld.promise;
                    await route.fulfill({ response });
                } else await route.continue();
            },
        );
        await search.fill("route");
        await oldRequest.promise;
        await search.fill("alternative");
        await expect(items).toHaveCount(1);
        await expect(items).toContainText("route alternative");
        const oldFinished = page.waitForResponse(
            (r) =>
                new URL(r.url()).pathname === endpoint && new URL(r.url()).searchParams.get("searchTerm") === "route",
        );
        releaseOld.release();
        await (await oldFinished).finished();
        await search.press("Tab");
        await expect(items).toHaveCount(1);
        await expect(items).toContainText("route alternative");
        await search.clear();
        await chooseSort(page, "Newest");
        await expect(labels).toHaveText(["route alternative", "route & + # ?"]);
        await search.fill("no matching result");
        await expect(items).toHaveCount(0);
        await expect(page.getByRole("status")).toContainText(kind === "post" ? "No posts found." : "No comments yet.");
        await expect(page.getByRole("button", { name: `Create ${kind}`, exact: true })).toBeEnabled();
        await search.clear();
        await expect(items).toHaveCount(2);
    });
}

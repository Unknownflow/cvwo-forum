import { test, expect } from "./fixtures";
import { api, card, failOnce, openTopic, register, seedComment, seedPost, seedTopic } from "./actions";

for (const kind of ["post", "comment"] as const) {
    test(`${kind} failed vote creation reversal and removal report failure, recover stored state and retry`, async ({
        page,
    }) => {
        await register(page);
        const topic = await seedTopic(page.request, "Recovery discussion");
        const post = await seedPost(page.request, topic.id, "Recovery question");
        const comment = await seedComment(page.request, post.id, "Recovery answer");
        await openTopic(page, topic.title);
        if (kind === "comment")
            await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
        const plural = `${kind}s`,
            id = kind === "post" ? post.id : comment.id;
        const item = card(page, kind === "post" ? post.header : comment.body);
        const up = item.getByRole("button", { name: `Like ${kind}`, exact: true });
        const down = item.getByRole("button", { name: `Dislike ${kind}`, exact: true });
        for (const phase of ["create", "reverse", "remove"] as const) {
            const method = phase === "remove" ? "DELETE" : "POST";
            await page.route(
                (url) => url.pathname === `/api/${plural}/likes/${method === "DELETE" ? id : ""}`,
                async (route) => {
                    if (route.request().method() === method) await failOnce(route);
                    else await route.continue();
                },
            );
            const rejected = page.waitForResponse(
                (r) =>
                    r.request().method() === method &&
                    new URL(r.url()).pathname.startsWith(`/api/${plural}/likes/`) &&
                    r.status() === 500,
            );
            await (phase === "reverse" ? down : up).click();
            await rejected;
            await expect(page.getByRole("alert")).toContainText(/failed.*vote/i);
            await expect(up).toBeEnabled();
            const stored = phase === "create" ? 0 : 1;
            await expect(up).toHaveAttribute("aria-pressed", String(stored === 1));
            await expect(down).toHaveAttribute("aria-pressed", "false");
            await expect(up).toHaveText(String(stored));
            expect(await api(page.request, "GET", `/${plural}/likes/${id}`)).toMatchObject({ likeType: stored });
            expect(await api(page.request, "GET", `/${plural}/${id}`)).toMatchObject({ likesCount: stored });
            await page.unrouteAll({ behavior: "wait" });
            if (phase === "create") {
                await up.click();
                await expect(up).toHaveAttribute("aria-pressed", "true");
                await expect(up).toHaveText("1");
            } else if (phase === "reverse") {
                await down.click();
                await expect(down).toHaveAttribute("aria-pressed", "true");
                await expect(up).toHaveText("-1");
                await up.click();
                await expect(up).toHaveAttribute("aria-pressed", "true");
                await expect(up).toHaveText("1");
            } else {
                await up.click();
                await expect(up).toHaveAttribute("aria-pressed", "false");
                await expect(up).toHaveText("0");
            }
            await expect(up).toBeEnabled();
        }
        expect(await api(page.request, "GET", `/${plural}/likes/${id}`)).toMatchObject({ likeType: 0 });
        await openTopic(page, topic.title);
        if (kind === "comment")
            await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
        await expect(up).toHaveText("0");
        await expect(up).toHaveAttribute("aria-pressed", "false");
    });
}

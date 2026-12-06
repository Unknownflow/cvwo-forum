import { test, expect } from "./fixtures";
import { api, card, gate, openTopic, password, register, seedComment, seedPost, seedTopic } from "./actions";

for (const kind of ["post", "comment"] as const) {
    test(`${kind} votes persist every transition and prevent overlapping submissions`, async ({ page, request }) => {
        await api(request, "POST", "/auth/signup", { username: "bob", password });
        const topic = await seedTopic(request, "Bob discussion", "bob");
        const post = await seedPost(request, topic.id, "Bob question", "bob");
        const comment = await seedComment(request, post.id, "Bob answer", "bob");
        await register(page);
        await openTopic(page, topic.title);
        if (kind === "comment")
            await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
        const item = card(page, kind === "post" ? post.header : comment.body);
        const plural = `${kind}s`,
            id = kind === "post" ? post.id : comment.id;
        const up = item.getByRole("button", { name: `Like ${kind}`, exact: true });
        const down = item.getByRole("button", { name: `Dislike ${kind}`, exact: true });
        let previous = 0;
        for (const next of [1, 0, -1, 0, 1, -1, 1]) {
            await expect(up).toBeEnabled();
            await expect(down).toBeEnabled();
            await (next === 1 || (next === 0 && previous === 1) ? up : down).click();
            await expect(up).toBeEnabled();
            await expect(up).toHaveAttribute("aria-pressed", String(next === 1));
            await expect(down).toHaveAttribute("aria-pressed", String(next === -1));
            await expect(up).toHaveText(String(next));
            expect(await api(page.request, "GET", `/${plural}/likes/${id}`)).toMatchObject({ likeType: next });
            expect(await api(page.request, "GET", `/${plural}/${id}`)).toMatchObject({ likesCount: next });
            previous = next;
        }
        // Revisit through actual navigation: selection must come from stored vote state.
        await openTopic(page, topic.title);
        if (kind === "comment")
            await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
        await expect(up).toHaveAttribute("aria-pressed", "true");
        const delayed = gate(),
            entered = gate();
        let writes = 0;
        await page.route(
            (url) => url.pathname === `/api/${plural}/likes/${id}`,
            async (route) => {
                if (route.request().method() === "DELETE") {
                    writes++;
                    entered.release();
                    await delayed.promise;
                }
                await route.continue();
            },
        );
        await up.click();
        await entered.promise;
        await expect(up).toBeDisabled();
        await expect(down).toBeDisabled();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        expect(writes).toBe(1);
        delayed.release();
        await expect(up).toBeEnabled();
        await expect(up).toHaveAttribute("aria-pressed", "false");
        await expect(up).toHaveText("0");
        expect(await api(page.request, "GET", `/${plural}/likes/${id}`)).toMatchObject({ likeType: 0 });
        expect(await api(page.request, "GET", `/${plural}/${id}`)).toMatchObject({ likesCount: 0 });
    });
}

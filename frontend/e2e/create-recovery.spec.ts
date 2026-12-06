import { test, expect } from "./fixtures";
import { api, card, gate, nav, openTopic, register, seedPost, seedTopic } from "./actions";

for (const kind of ["topic", "post", "comment"] as const) {
    test(`${kind} create drafts dismiss retain cancel reset, failed pending submissions retry exactly once`, async ({
        page,
    }) => {
        await register(page);
        const topic = await seedTopic(page.request, "Draft parent topic");
        const post = await seedPost(page.request, topic.id, "Draft parent post");
        if (kind === "topic") {
            await nav(page, "Profile").click();
            await nav(page, "Topics").click();
        } else {
            await openTopic(page, topic.title);
            if (kind === "comment")
                await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
        }
        const scenario = {
            topic: {
                dialog: "New topic name",
                labels: ["Title"],
                listPath: "/topics/?key=title&order=asc",
                expected: { title: "Retried Title", author: "alice" },
            },
            post: {
                dialog: "Create new post",
                labels: ["Header", "Body"],
                listPath: `/topics/${topic.id}/posts?key=created_at&order=asc`,
                expected: { header: "Retried Header", body: "Retried Body", topicID: topic.id, author: "alice" },
            },
            comment: {
                dialog: "Create new comment",
                labels: ["Body"],
                listPath: `/posts/${post.id}/comments?key=created_at&order=asc`,
                expected: { body: "Retried Body", postID: post.id, author: "alice" },
            },
        }[kind];
        const { labels, listPath, expected } = scenario;
        const open = page.getByRole("button", { name: `Create ${kind}`, exact: true });
        const dialog = page.getByRole("dialog", { name: scenario.dialog });
        const before = ((await api(page.request, "GET", listPath)) ?? []).length;
        const delayed = gate(),
            entered = gate();
        let writes = 0;
        await page.route(
            (url) => url.pathname === `/api/${kind}s/`,
            async (route) => {
                if (route.request().method() !== "POST") return route.continue();
                writes++;
                entered.release();
                await delayed.promise;
                await route.fulfill({ status: 500, contentType: "text/plain", body: "Controlled create failure" });
            },
        );
        await open.click();
        await dialog.getByRole("button", { name: `Create ${kind}`, exact: true }).click();
        expect(writes).toBe(0);
        for (const label of labels) await dialog.getByLabel(label).fill("   ");
        await dialog.getByRole("button", { name: `Create ${kind}`, exact: true }).click();
        expect(writes).toBe(0);
        for (const label of labels) await dialog.getByLabel(label).fill(`  Draft ${label}  `);
        await dialog.press("Escape");
        await expect(dialog).toBeHidden();
        await open.click();
        for (const label of labels) await expect(dialog.getByLabel(label)).toHaveValue(`  Draft ${label}  `);
        await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(dialog).toBeHidden();
        await open.click();
        for (const label of labels) await expect(dialog.getByLabel(label)).toHaveValue("");
        for (const label of labels) await dialog.getByLabel(label).fill(`  Retried ${label}  `);
        await dialog.getByRole("button", { name: `Create ${kind}`, exact: true }).click();
        await entered.promise;
        for (const label of labels) await expect(dialog.getByLabel(label)).toBeDisabled();
        await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
        await expect(dialog.getByRole("button", { name: "Creating...", exact: true })).toBeDisabled();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Escape");
        await expect(dialog).toBeVisible();
        expect(writes).toBe(1);
        delayed.release();
        await expect(page.getByText(`Failed to create ${kind}.`, { exact: true })).toBeVisible();
        await expect(dialog.getByRole("button", { name: `Create ${kind}`, exact: true })).toBeEnabled();
        for (const label of labels) await expect(dialog.getByLabel(label)).toHaveValue(`  Retried ${label}  `);
        expect(((await api(page.request, "GET", listPath)) ?? []).length).toBe(before);
        await page.unrouteAll({ behavior: "wait" });
        await dialog.getByRole("button", { name: `Create ${kind}`, exact: true }).click();
        await expect(dialog).toBeHidden();
        const persisted = (await api(page.request, "GET", listPath)) ?? [];
        expect(persisted).toHaveLength(before + 1);
        expect(persisted).toEqual(expect.arrayContaining([expect.objectContaining(expected)]));
        await open.click();
        for (const label of labels) await expect(dialog.getByLabel(label)).toHaveValue("");
        await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(dialog).toBeHidden();
        if (kind === "post")
            expect(await api(page.request, "GET", `/topics/${topic.id}`)).toMatchObject({ postsCount: 2 });
        if (kind === "comment")
            expect(await api(page.request, "GET", `/posts/${post.id}`)).toMatchObject({ commentsCount: 1 });
    });
}

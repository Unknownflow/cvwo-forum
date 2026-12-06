import { test, expect } from "./fixtures";
import {
    api,
    card,
    confirmDelete,
    failOnce,
    nav,
    openTopic,
    register,
    seedComment,
    seedPost,
    seedTopic,
} from "./actions";

for (const kind of ["topic", "post", "comment"] as const) {
    test(`${kind} failed edit and delete retain stored content, allow cancel and recover on retry`, async ({
        page,
    }) => {
        await register(page);
        const topic = await seedTopic(page.request, "Editable topic");
        const post = await seedPost(page.request, topic.id, "Editable post");
        const comment = await seedComment(page.request, post.id, "Editable comment");
        const show = async () => {
            if (kind === "topic") {
                await nav(page, "Profile").click();
                await nav(page, "Topics").click();
            } else {
                await openTopic(page, topic.title);
                if (kind === "comment")
                    await card(page, post.header).getByRole("link", { name: post.header, exact: true }).click();
            }
        };
        await show();
        const { original, id, field, property, listPath } = {
            topic: {
                original: topic.title,
                id: topic.id,
                field: "Title",
                property: "title",
                listPath: "/topics/?key=title&order=asc",
            },
            post: {
                original: post.header,
                id: post.id,
                field: "Header",
                property: "header",
                listPath: `/topics/${topic.id}/posts?key=created_at&order=asc`,
            },
            comment: {
                original: comment.body,
                id: comment.id,
                field: "Body",
                property: "body",
                listPath: `/posts/${post.id}/comments?key=created_at&order=asc`,
            },
        }[kind];
        const endpoint = `/${kind}s/${id}`;
        await card(page, original)
            .getByRole("button", { name: `Edit ${kind}`, exact: true })
            .click();
        await page.getByLabel(field).fill("Discarded edit");
        await page.getByRole("button", { name: "Cancel edit", exact: true }).click();
        await card(page, original)
            .getByRole("button", { name: `Edit ${kind}`, exact: true })
            .click();
        await expect(page.getByLabel(field)).toHaveValue(original);
        const updated = `Updated ${kind}`;
        await page.getByLabel(field).fill(updated);
        await page.route(
            (url) => url.pathname === `/api${endpoint}`,
            async (route) => {
                if (route.request().method() === "PUT") await failOnce(route);
                else await route.continue();
            },
        );
        await page.getByRole("button", { name: "Confirm edit", exact: true }).click();
        await expect(page.getByText(new RegExp(`Failed to update ${kind}`, "i"))).toBeVisible();
        await expect(page.getByLabel(field)).toHaveValue(updated);
        await expect(page.getByRole("button", { name: "Confirm edit", exact: true })).toBeEnabled();
        expect(await api(page.request, "GET", endpoint)).toMatchObject({ [property]: original });
        await page.unrouteAll({ behavior: "wait" });
        await page.getByRole("button", { name: "Confirm edit", exact: true }).click();
        await expect(card(page, updated)).toBeVisible();
        expect(await api(page.request, "GET", endpoint)).toMatchObject({ [property]: updated });
        if (kind === "post") {
            await nav(page, "Profile").click();
            await expect(card(page, updated)).toBeVisible();
            await openTopic(page, topic.title);
        }
        await card(page, updated)
            .getByRole("button", { name: `Delete ${kind}`, exact: true })
            .click();
        await page
            .getByRole("dialog", { name: "Confirm delete" })
            .getByRole("button", { name: "Cancel", exact: true })
            .click();
        await expect(card(page, updated)).toBeVisible();
        await page.route(
            (url) => url.pathname === `/api${endpoint}`,
            async (route) => {
                if (route.request().method() === "DELETE") await failOnce(route);
                else await route.continue();
            },
        );
        await confirmDelete(page, card(page, updated), kind);
        await expect(page.getByText(new RegExp(`Failed to delete ${kind}`, "i"))).toBeVisible();
        await expect(card(page, updated)).toBeVisible();
        expect(await api(page.request, "GET", endpoint)).toMatchObject({ [property]: updated });
        if (kind === "post")
            expect(await api(page.request, "GET", `/topics/${topic.id}`)).toMatchObject({ postsCount: 1 });
        if (kind === "comment")
            expect(await api(page.request, "GET", `/posts/${post.id}`)).toMatchObject({ commentsCount: 1 });
        await page.unrouteAll({ behavior: "wait" });
        await confirmDelete(page, card(page, updated), kind);
        await expect(card(page, updated)).toHaveCount(0);
        expect((await page.request.get(`/api${endpoint}`)).ok()).toBe(false);
        expect(((await api(page.request, "GET", listPath)) ?? []).filter((entry: any) => entry.id === id)).toHaveLength(
            0,
        );
        if (kind === "post") {
            expect(await api(page.request, "GET", `/topics/${topic.id}`)).toMatchObject({ postsCount: 0 });
            await nav(page, "Profile").click();
            await expect(page.getByRole("article")).toHaveCount(0);
        }
        if (kind === "comment")
            expect(await api(page.request, "GET", `/posts/${post.id}`)).toMatchObject({ commentsCount: 0 });
    });
}

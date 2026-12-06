import { test, expect } from "./fixtures";
import { api, card, confirmDelete, nav, openTopic, register } from "./actions";

test("topic post comment participation persists edits, hierarchy, profile links, counters and confirmed deletes", async ({
    page,
}) => {
    await register(page);
    await expect(page.getByRole("status")).toContainText("No topics yet.");
    await page.getByRole("button", { name: "Create topic", exact: true }).click();
    let dialog = page.getByRole("dialog", { name: "New topic name" });
    await dialog.getByLabel("Title").fill("Campus transport");
    await dialog.getByLabel("Title").press("Enter");
    await expect(dialog).toBeHidden();
    let topic = (await api(page.request, "GET", "/topics/?key=title&order=asc"))[0];
    expect(topic).toMatchObject({ title: "Campus transport", author: "alice", postsCount: 0 });
    let item = card(page, "Campus transport");
    await item.getByRole("button", { name: "Edit topic" }).click();
    await page.getByLabel("Title").fill("Discard title");
    await page.getByRole("button", { name: "Cancel edit" }).click();
    await item.getByRole("button", { name: "Edit topic" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Campus transport");
    await page.getByLabel("Title").fill("Campus shuttle");
    await page.getByRole("button", { name: "Confirm edit" }).click();
    await expect(card(page, "Campus shuttle").getByRole("heading")).toHaveText("Campus shuttle");
    expect(await api(page.request, "GET", `/topics/${topic.id}`)).toMatchObject({ title: "Campus shuttle" });
    await openTopic(page, "Campus shuttle");
    await expect(page.getByRole("status")).toContainText("No posts found.");
    await page.getByRole("button", { name: "Create post", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "Create new post" });
    await dialog.getByLabel("Header").fill("Which shuttle?");
    await dialog.getByLabel("Body").fill("Route from UTown");
    await dialog.getByLabel("Body").press("Enter");
    await expect(dialog.getByLabel("Body")).toHaveValue("Route from UTown\n");
    await dialog.getByRole("button", { name: "Create post", exact: true }).click();
    await expect(dialog).toBeHidden();
    const post = (await api(page.request, "GET", `/topics/${topic.id}/posts?key=created_at&order=asc`))[0];
    expect(post).toMatchObject({
        header: "Which shuttle?",
        body: "Route from UTown",
        author: "alice",
        topicID: topic.id,
        commentsCount: 0,
    });
    item = card(page, "Which shuttle?");
    await item.getByRole("button", { name: "Edit post" }).click();
    await page.getByLabel("Header").fill("Shuttle schedule");
    await page.getByLabel("Body").fill("Updated shuttle question");
    await page.getByRole("button", { name: "Confirm edit" }).click();
    await expect(card(page, "Shuttle schedule")).toContainText("Updated shuttle question");
    expect(await api(page.request, "GET", `/posts/${post.id}`)).toMatchObject({
        header: "Shuttle schedule",
        body: "Updated shuttle question",
    });
    await card(page, "Shuttle schedule").getByRole("link", { name: "alice", exact: true }).click();
    await expect(page.getByRole("heading", { name: "alice's posts", exact: true })).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Campus shuttle", exact: true })).toHaveAttribute(
        "href",
        `/topics/${topic.id}/posts`,
    );
    await card(page, "Shuttle schedule").getByRole("link", { name: "Shuttle schedule", exact: true }).click();
    await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Campus shuttle" }),
    ).toHaveAttribute("href", `/topics/${topic.id}/posts`);
    await expect(page.getByRole("status")).toContainText("No comments yet.");
    await page.getByRole("button", { name: "Create comment", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "Create new comment" });
    await dialog.getByLabel("Body").fill("Take D2");
    await dialog.getByRole("button", { name: "Create comment", exact: true }).click();
    await expect(dialog).toBeHidden();
    const comment = (await api(page.request, "GET", `/posts/${post.id}/comments?key=created_at&order=asc`))[0];
    expect(comment).toMatchObject({ body: "Take D2", author: "alice", postID: post.id, topicID: topic.id });
    item = card(page, "Take D2");
    await item.getByRole("button", { name: "Edit comment" }).click();
    await page.getByLabel("Body").fill("Take A1 instead");
    await page.getByRole("button", { name: "Confirm edit" }).click();
    await expect(card(page, "Take A1 instead")).toBeVisible();
    expect(await api(page.request, "GET", `/comments/${comment.id}`)).toMatchObject({ body: "Take A1 instead" });
    await expect(
        card(page, "Shuttle schedule").getByRole("button", { name: "1 comments on Shuttle schedule", exact: true }),
    ).toBeVisible();
    await card(page, "Take A1 instead").getByRole("button", { name: "Delete comment" }).click();
    await page
        .getByRole("dialog", { name: "Confirm delete" })
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
    expect(await api(page.request, "GET", `/posts/${post.id}/comments?key=created_at&order=asc`)).toHaveLength(1);
    await card(page, "Take A1 instead").getByRole("button", { name: "Delete comment" }).click();
    await page.keyboard.press("Escape");
    await expect(card(page, "Take A1 instead")).toBeVisible();
    await confirmDelete(page, card(page, "Take A1 instead"), "comment");
    await expect(card(page, "Take A1 instead")).toHaveCount(0);
    expect(await api(page.request, "GET", `/posts/${post.id}`)).toMatchObject({ commentsCount: 0 });
    await openTopic(page, "Campus shuttle");
    await expect(
        card(page, "Shuttle schedule").getByRole("button", { name: "0 comments on Shuttle schedule", exact: true }),
    ).toBeVisible();
    await confirmDelete(page, card(page, "Shuttle schedule"), "post");
    await expect(card(page, "Shuttle schedule")).toHaveCount(0);
    await nav(page, "Profile").click();
    await expect(page.getByRole("article")).toHaveCount(0);
    await nav(page, "Topics").click();
    await expect(
        card(page, "Campus shuttle").getByRole("button", { name: "0 posts in Campus shuttle", exact: true }),
    ).toBeVisible();
    expect(await api(page.request, "GET", `/topics/${topic.id}`)).toMatchObject({ postsCount: 0 });
    await confirmDelete(page, card(page, "Campus shuttle"), "topic");
    await expect(page.getByRole("status")).toContainText("No topics yet.");
    expect((await api(page.request, "GET", "/topics/?key=title&order=asc")) ?? []).toHaveLength(0);
});

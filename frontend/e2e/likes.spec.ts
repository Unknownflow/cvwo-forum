import { test, expect } from "./fixtures";
import {
    api,
    card,
    chooseSort,
    login,
    logout,
    nav,
    openTopic,
    password,
    register,
    seedComment,
    seedPost,
    seedTopic,
} from "./actions";

test("both Likes views sort and navigate discussions, update membership, and isolate switched accounts", async ({
    page,
    request,
}) => {
    await api(request, "POST", "/auth/signup", { username: "bob", password });
    const topic = await seedTopic(request, "Bob campus topic", "bob");
    const oldPost = await seedPost(request, topic.id, "First Bob post", "bob");
    const newPost = await seedPost(request, topic.id, "Second Bob post", "bob");
    const oldComment = await seedComment(request, oldPost.id, "First Bob comment", "bob");
    const newComment = await seedComment(request, oldPost.id, "Second Bob comment", "bob");
    const unrelated = await seedTopic(request, "Other topic", "bob");
    await seedPost(request, unrelated.id, "Unliked Bob post", "bob");
    await api(request, "POST", "/auth/signup", { username: "charlie", password });
    await api(request, "POST", "/posts/likes/", { postID: newPost.id, likeType: 1 });
    await api(request, "POST", "/comments/likes/", { commentID: newComment.id, likeType: 1 });
    await register(page);
    for (const p of [oldPost, newPost]) await api(page.request, "POST", "/posts/likes/", { postID: p.id, likeType: 1 });
    for (const c of [oldComment, newComment])
        await api(page.request, "POST", "/comments/likes/", { commentID: c.id, likeType: 1 });
    await nav(page, "Likes").click();
    for (const [sort, names] of [
        ["Top", [newPost.header, oldPost.header]],
        ["Newest", [newPost.header, oldPost.header]],
        ["Oldest", [oldPost.header, newPost.header]],
    ] as const) {
        await chooseSort(page, sort);
        await expect(page.getByRole("article").getByRole("heading")).toHaveText([...names]);
    }
    await page
        .getByRole("tabpanel", { name: "Posts", exact: true })
        .getByRole("link", { name: topic.title, exact: true })
        .first()
        .click();
    await expect(page.getByRole("heading", { name: topic.title, exact: true, level: 1 })).toBeVisible();
    await card(page, oldPost.header).getByRole("link", { name: "bob", exact: true }).click();
    await expect(page.getByRole("heading", { name: "bob's posts", exact: true })).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(3);
    await expect(card(page, oldPost.header).getByRole("link", { name: oldPost.header, exact: true })).toHaveAttribute(
        "href",
        `/topics/${topic.id}/posts/${oldPost.id}/comments`,
    );
    await card(page, oldPost.header)
        .getByRole("button", { name: `2 comments on ${oldPost.header}`, exact: true })
        .click();
    await expect(card(page, oldComment.body)).toBeVisible();
    await nav(page, "Likes").click();
    await card(page, oldPost.header).getByRole("button", { name: "Like post", exact: true }).click();
    await expect(card(page, oldPost.header)).toHaveCount(0);
    expect((await api(page.request, "GET", "/posts/likes/?key=created_at&order=asc")).map((p: any) => p.id)).toEqual([
        newPost.id,
    ]);
    await page.getByRole("tab", { name: "Comments", exact: true }).click();
    for (const [sort, names] of [
        ["Top", [newComment.body, oldComment.body]],
        ["Newest", [newComment.body, oldComment.body]],
        ["Oldest", [oldComment.body, newComment.body]],
    ] as const) {
        await chooseSort(page, sort);
        await expect(page.getByRole("article").getByText(/^(First|Second) Bob comment$/)).toHaveText([...names]);
    }
    await page
        .getByRole("tabpanel", { name: "Comments", exact: true })
        .getByRole("link", { name: oldPost.header, exact: true })
        .first()
        .click();
    await expect(card(page, oldComment.body)).toBeVisible();
    await nav(page, "Likes").click();
    await page.getByRole("tab", { name: "Comments", exact: true }).click();
    await card(page, oldComment.body).getByRole("button", { name: "Dislike comment", exact: true }).click();
    await expect(card(page, oldComment.body)).toHaveCount(0);
    expect((await api(page.request, "GET", "/comments/likes/?key=created_at&order=asc")).map((c: any) => c.id)).toEqual(
        [newComment.id],
    );
    await logout(page);
    await login(page, "bob");
    await nav(page, "Likes").click();
    await expect(page.getByRole("status")).toContainText("No liked posts yet.");
    await page.getByRole("tab", { name: "Comments", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("No liked comments yet.");
    await openTopic(page, topic.title);
    await expect(card(page, newPost.header).getByRole("button", { name: "Like post", exact: true })).toHaveAttribute(
        "aria-pressed",
        "false",
    );
    await expect(card(page, newPost.header).getByRole("button", { name: "Edit post", exact: true })).toBeVisible();
    await card(page, oldPost.header).getByRole("link", { name: oldPost.header, exact: true }).click();
    await expect(
        card(page, newComment.body).getByRole("button", { name: "Like comment", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
    await logout(page);
    await login(page, "alice");
    await nav(page, "Likes").click();
    await expect(page.getByRole("article").getByRole("heading")).toHaveText([newPost.header]);
    await expect(card(page, newPost.header).getByRole("button", { name: "Like post", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    await expect(card(page, newPost.header).getByRole("button", { name: "Edit post", exact: true })).toHaveCount(0);
    await page.getByRole("tab", { name: "Comments", exact: true }).click();
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(
        card(page, newComment.body).getByRole("button", { name: "Like comment", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
});

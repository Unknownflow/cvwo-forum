import { APIRequestContext, Locator, Page, Route } from "@playwright/test";
import { expect } from "./fixtures";
export const password = "RegressionPass1";
export async function api(request: APIRequestContext, method: string, path: string, data?: unknown) {
    const response = await request.fetch(`/api${path}`, { method, data });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBeTruthy();
    if (response.headers()["content-type"]?.includes("json")) return response.json();
}
export async function register(page: Page, username = "alice") {
    await page.goto("/register");
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
}
export async function login(page: Page, username: string) {
    await page.getByRole("link", { name: "Log in", exact: true }).click();
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
}
export async function logout(page: Page) {
    const completed = page.waitForResponse((r) => r.url().includes("/api/auth/logout"));
    await page.getByRole("button", { name: "Log out", exact: true }).click();
    expect((await completed).ok()).toBeTruthy();
    await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
}
export const card = (page: Page, text: string) => page.getByRole("article").filter({ hasText: text });
export const nav = (page: Page, text: string) =>
    page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: text, exact: true });
export async function seedTopic(request: APIRequestContext, title: string, author = "alice") {
    await api(request, "POST", "/topics/", { title, author });
    return (await api(request, "GET", "/topics/?key=title&order=asc")).find((t: any) => t.title === title);
}
export async function seedPost(
    request: APIRequestContext,
    topicID: number,
    header: string,
    author = "alice",
    body = `${header} body`,
) {
    await api(request, "POST", "/posts/", { topicID, header, body, author });
    return (await api(request, "GET", `/topics/${topicID}/posts?key=created_at&order=asc`)).find(
        (p: any) => p.header === header,
    );
}
export async function seedComment(request: APIRequestContext, postID: number, body: string, author = "alice") {
    await api(request, "POST", "/comments/", { postID, body, author });
    return (await api(request, "GET", `/posts/${postID}/comments?key=created_at&order=asc`)).find(
        (c: any) => c.body === body,
    );
}
export async function openTopic(page: Page, title: string) {
    await nav(page, "Profile").click();
    await nav(page, "Topics").click();
    await card(page, title).getByRole("heading", { name: title, exact: true }).click();
    await expect(page.getByRole("heading", { name: title, exact: true, level: 1 })).toBeVisible();
}
export async function chooseSort(page: Page, label: string) {
    await page.getByRole("combobox", { name: "Sort by" }).click();
    await page.getByRole("option", { name: label, exact: true }).click();
}
export function gate() {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
        release = resolve;
    });
    return { promise, release };
}
export async function confirmDelete(page: Page, item: Locator, kind: string) {
    await item.getByRole("button", { name: `Delete ${kind}`, exact: true }).click();
    await page
        .getByRole("dialog", { name: "Confirm delete" })
        .getByRole("button", { name: "Delete", exact: true })
        .click();
}
export async function failOnce(route: Route) {
    await route.fulfill({ status: 500, contentType: "text/plain", body: "Controlled regression failure" });
}

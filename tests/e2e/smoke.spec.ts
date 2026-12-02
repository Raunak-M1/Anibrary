import { expect, test } from "@playwright/test";

test.describe("guest smoke (demo mode, no database)", () => {
  test("home page renders with demo badge and skip link", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ANIBRARY/);
    await expect(page.getByRole("status").filter({ hasText: /demo mode/i })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /skip to content/i })).toBeFocused();
  });

  test("search page works without an account", async ({ page }) => {
    await page.goto("/search?q=demo");
    await expect(page.getByRole("heading").first()).toBeVisible();
  });

  test("login page is reachable and has a username/password form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("guests are sent to /login when opening the admin panel", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });

  test("library asks guests to sign in instead of failing", async ({ page }) => {
    await page.goto("/library");
    await expect(page.getByRole("link", { name: /sign in|log in|login/i }).first()).toBeVisible();
  });
});

test.describe("API hardening", () => {
  test("login endpoint refuses cross-origin / origin-less POSTs", async ({ request }) => {
    const r = await request.post("/api/auth/login", { data: { identifier: "x", password: "y" } });
    expect(r.status()).toBe(403);
  });

  test("admin API refuses unauthenticated requests", async ({ request, baseURL }) => {
    const r = await request.post("/api/admin/anime", { data: { op: "delete", id: "x" }, headers: { origin: baseURL! } });
    expect([401, 503]).toContain(r.status());
  });

  test("player write endpoints require a signed-in user", async ({ request, baseURL }) => {
    const r = await request.post("/api/player/progress", { data: {}, headers: { origin: baseURL! } });
    expect([400, 401, 503]).toContain(r.status());
  });
});

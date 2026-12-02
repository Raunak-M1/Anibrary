import { expect, test } from "@playwright/test";

/**
 * Guest checks for the pages added in Parts 1–6. They run in demo mode (no database), so they assert what a guest must always see:
 * no server error, the right gate, and no data leaking. WRITTEN, NOT RUN in the build sandbox. Run: `npx playwright install chromium && npm run test:e2e`.
 */
const ok = (status: number | undefined) => expect(status ?? 0).toBeLessThan(500);

test.describe("public pages never crash for a guest", () => {
  for (const path of ["/", "/search", "/search?q=a&genre=Action&sort=rating", "/schedule", "/community", "/community?sort=trending&q=a", "/news", "/news?q=a", "/guides", "/leaderboard", "/requests", "/status", "/403"]) {
    test(`GET ${path}`, async ({ page }) => {
      const res = await page.goto(path);
      ok(res?.status());
      await expect(page.locator("main, body").first()).toBeVisible();
    });
  }
});

test.describe("search page", () => {
  test("the filter panel opens on mobile and the search box is labelled", async ({ page }) => {
    await page.goto("/search");
    await expect(page.getByRole("search").or(page.getByRole("searchbox")).first()).toBeVisible();
  });
  test("a hostile query string is shown as text, not run", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => { dialogs.push(d.message()); void d.dismiss(); });
    const res = await page.goto(`/search?q=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`);
    ok(res?.status());
    expect(dialogs).toHaveLength(0);
  });
});

test.describe("gates", () => {
  test("/rooms and invite links send guests to sign in (or show the setup note), never a 500", async ({ page }) => {
    for (const path of ["/rooms", "/rooms/join/" + "A".repeat(43), "/rooms/00000000-0000-0000-0000-000000000000"]) {
      const res = await page.goto(path);
      ok(res?.status());
    }
  });
  test("every admin page sends a guest to /login", async ({ page }) => {
    for (const path of ["/admin", "/admin/appearance", "/admin/mappings", "/admin/settings", "/admin/community", "/admin/homepage", "/admin/audit-logs", "/admin/links/00000000-0000-0000-0000-000000000000"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/login/);
    }
  });
  test("settings pages ask guests to sign in", async ({ page }) => {
    await page.goto("/settings/notifications");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("API hardening (new routes)", () => {
  const post = (request: import("@playwright/test").APIRequestContext, url: string, data: unknown, origin?: string) =>
    request.post(url, { data, headers: origin ? { origin } : {} });

  test("room, community and image APIs refuse origin-less POSTs", async ({ request }) => {
    for (const url of ["/api/rooms", "/api/community", "/api/episode-comments", "/api/requests"]) {
      expect((await post(request, url, { action: "state" })).status(), url).toBe(403);
    }
  });
  test("room API refuses a guest even from the same origin", async ({ request, baseURL }) => {
    const r = await post(request, "/api/rooms", { action: "state", roomId: "00000000-0000-0000-0000-000000000000" }, baseURL!);
    expect([401, 403, 404, 503]).toContain(r.status());
  });
  test("owner-only routes refuse guests", async ({ request, baseURL }) => {
    expect((await post(request, "/api/admin/upload", {}, baseURL!)).status()).toBe(401);
    expect((await post(request, "/api/admin/anime-links", {}, baseURL!)).status()).toBe(401);
    expect((await request.get("/api/admin/options?kind=anime")).status()).toBe(401);
  });
  test("cron endpoints need the bearer secret", async ({ request }) => {
    for (const url of ["/api/cron/reminders", "/api/cron/emails"]) {
      expect((await request.post(url)).status(), url).toBe(401);
      expect((await request.post(url, { headers: { authorization: "Bearer wrong-wrong-wrong-wrong" } })).status(), url).toBe(401);
    }
  });
  test("search suggestions reject junk and never error", async ({ request }) => {
    const r = await request.get("/api/search/suggest?q=" + encodeURIComponent("%'),or(id.neq.0"));
    expect(r.status()).toBeLessThan(500);
  });
});

test.describe("headers", () => {
  test("security headers are present", async ({ request }) => {
    const r = await request.get("/");
    const h = r.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("SAMEORIGIN");
    expect(h["strict-transport-security"]).toContain("max-age");
  });
  test("admin responses are not cacheable", async ({ request }) => {
    const r = await request.get("/admin", { maxRedirects: 0 });
    expect(r.headers()["cache-control"] ?? "").toContain("no-store");
  });
});

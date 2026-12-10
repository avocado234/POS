import { expect, test } from "@playwright/test";

test.describe("the prow Mobile Auth, Setup & PWA", () => {
  test("redirects unauthenticated root / to /login with clean mobile layout", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);

    await expect(
      page.getByRole("heading", { name: "the prow" })
    ).toBeVisible();
    await expect(page.getByLabel("ชื่อผู้ใช้ (Username)")).toBeVisible();
    await expect(page.getByLabel("รหัสผ่าน")).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test("shows Thai error alert when logging in with invalid credentials", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("ชื่อผู้ใช้ (Username)").fill("nonexistent_user");
    await page.getByLabel("รหัสผ่าน").fill("wrongpass123");
    await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();

    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" })
    ).toBeVisible();
  });

  test("handles /setup cleanly on mobile (either setup form or redirect to /login when already initialized)", async ({
    page,
  }) => {
    await page.goto("/setup");

    const hasHorizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    if (page.url().endsWith("/login")) {
      await expect(
        page.getByRole("heading", { name: "the prow" })
      ).toBeVisible();
      return;
    }

    await expect(
      page.getByRole("heading", { name: "ตั้งค่าร้านค้าครั้งแรก" })
    ).toBeVisible();

    await page.getByLabel("ชื่อร้านเสื้อผ้า").fill("ร้านทดสอบ");
    await page
      .getByLabel("เบอร์พร้อมเพย์ / เลข 13 หลัก (ไม่บังคับ ใส่ภายหลังได้)")
      .fill("12345");
    await page.getByLabel("ชื่อเจ้าของร้าน").fill("พี่เมย์");
    await page
      .getByLabel("ชื่อผู้ใช้สำหรับล็อกอิน (ภาษาอังกฤษ)")
      .fill("owner_test");
    await page
      .getByLabel("รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)")
      .fill("secret123");

    await page
      .getByRole("button", { name: "สร้างบัญชีเจ้าของร้านและเริ่มใช้งาน" })
      .click();

    await expect(
      page.getByRole("alert").filter({ hasText: "เลขพร้อมเพย์" })
    ).toBeVisible();
  });

  test("serves valid PWA manifest", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json.display).toBe("standalone");
    expect(json.start_url).toBe("/pos");
    expect(json.name).toContain("the prow");
  });

  test("redirects all protected app routes to /login when unauthenticated", async ({
    page,
  }) => {
    for (const route of [
      "/pos",
      "/inventory",
      "/cashflow",
      "/reports",
      "/reports/audit",
      "/settings",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login$/);
    }
  });

  test("blocks unauthorized cron requests and serves security headers", async ({
    request,
  }) => {
    const cronRes = await request.get("/api/cron/daily-line-summary");
    expect(cronRes.status()).toBe(401);

    const loginRes = await request.get("/login");
    expect(loginRes.status()).toBe(200);
    expect(loginRes.headers()["x-content-type-options"]).toBe("nosniff");
    expect(loginRes.headers()["x-frame-options"]).toBe("DENY");
  });
});

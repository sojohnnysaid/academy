import { test, expect } from "@playwright/test";

// Happy-path smoke: sign in (dev bypass), browse the app, grant a manual
// award as admin, see it on the trophy wall, then revoke it (self-cleaning).
test("sign in, browse, grant and revoke a manual award", async ({ page }) => {
  // signed-out home shows the Agentic sign-in CTA
  await page.goto("/");
  await expect(page.getByRole("link", { name: /sign in with agentic/i }).first()).toBeVisible();

  // dev-bypass login
  await page.goto("/api/auth/login");
  await page.goto("/");
  await expect(page.getByRole("navigation")).toContainText("Learning paths");

  // learner pages render
  await page.goto("/paths");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: /my progress/i })).toBeVisible();

  // admin: grant a manual badge to the dev user
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /learners & manual awards/i })).toBeVisible();
  const section = page.locator("section", { hasText: "Learners & manual awards" });
  await section.locator('select[name="userId"]').selectOption({ label: "Dev User" });
  await section.locator('input[name="title"]').fill("E2E Smoke Badge");
  await section.locator('input[name="reason"]').fill("Granted by the smoke test");
  await section.getByRole("button", { name: /grant award/i }).click();
  await expect(section.getByText("E2E Smoke Badge").first()).toBeVisible();

  // learner sees it on the trophy wall
  await page.goto("/me");
  await expect(page.getByText("E2E Smoke Badge")).toBeVisible();
  await expect(page.getByText("Granted by the smoke test")).toBeVisible();

  // revoke it again from admin (confirm dialog)
  await page.goto("/admin");
  page.on("dialog", (d) => d.accept());
  const awardRow = page.locator("li", { hasText: "E2E Smoke Badge" });
  await awardRow.getByRole("button", { name: /revoke/i }).click();
  await expect(page.locator("li", { hasText: "E2E Smoke Badge" })).toHaveCount(0);

  // gone from the trophy wall too
  await page.goto("/me");
  await expect(page.getByText("E2E Smoke Badge")).toHaveCount(0);
});

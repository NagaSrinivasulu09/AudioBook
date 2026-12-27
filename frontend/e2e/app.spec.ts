import { test, expect } from "@playwright/test";

test("landing page renders PDF2Audio branding and auth links", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("PDF2Audio")).toBeVisible();
  await expect(page.getByRole("link", { name: /create free account/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /log in/i }).first()).toBeVisible();
});

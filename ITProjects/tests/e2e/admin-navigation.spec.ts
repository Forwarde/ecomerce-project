import { expect, test } from "@playwright/test";
import { createAdminSessionToken } from "../../lib/admin-session";

test("admin session persists while navigating between sections", async ({ page }) => {
  await page.context().addCookies([{
    name: "auth-token",
    value: createAdminSessionToken({ githubId: 1, login: "test-collaborator" }),
    url: "http://127.0.0.1:3100",
    httpOnly: true,
    sameSite: "Lax",
  }]);

  await page.goto("/admin");

  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/inventory");
  await expect(page).toHaveURL(/\/admin\/inventory$/);
  await expect(page.getByRole("heading", { name: "Склад тканей" })).toBeVisible();

  await page.getByRole("link", { name: "Заказы" }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
  await expect(page.getByRole("heading", { name: "Заказы" })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/admin\/orders$/);
  await expect(page.getByRole("heading", { name: "Заказы" })).toBeVisible();
});

test("rejects forged session cookies and unauthenticated API requests", async ({ page }) => {
  await page.context().addCookies([{
    name: "auth-token",
    value: "true",
    url: "http://127.0.0.1:3100",
  }]);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);

  const response = await page.request.get("/api/orders");
  expect(response.status()).toBe(401);
});

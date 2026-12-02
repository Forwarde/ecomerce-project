import { expect, test } from "@playwright/test";

test("admin session persists while navigating between sections", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@atelier.kz");
  await page.getByLabel("Пароль").fill(process.env.ADMIN_PASSWORD ?? "");
  await page.getByRole("button", { name: "Войти" }).click();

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

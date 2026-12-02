import { expect, test } from "@playwright/test";

test("homepage loads and displays its heading", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/AtelierFlow/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Одежда, созданная именно для вас" }),
  ).toBeVisible();
});

test("both hero buttons open the request form and submit a request", async ({ page }) => {
  await page.goto("/");

  const heroButtons = page.locator(".hero-actions a");
  await expect(heroButtons).toHaveCount(2);
  await expect(heroButtons.nth(0)).toHaveText(/Оставить заявку/);
  await expect(heroButtons.nth(1)).toHaveText(/Оставить заявку/);
  await expect(heroButtons.nth(0)).toHaveAttribute("href", "#request");
  await expect(heroButtons.nth(1)).toHaveAttribute("href", "#request");
  await heroButtons.nth(1).click();

  await page.getByLabel("Ваше имя").fill("Анна");
  await page.getByLabel("Телефон для связи").fill("+77012345678");
  await page.getByLabel("Комментарий (необязательно)").fill("Нужна консультация");
  await page.getByRole("button", { name: "Отправить заявку" }).click();

  await expect(page.getByText("Заявка отправлена. Мы свяжемся с вами по указанному телефону.")).toBeVisible();
});

import { expect, test } from '@playwright/test';
import { expectNoErrorState, login, main } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page, 'client');
});

test('головна показує активний абонемент і вітає повним імʼям', async ({ page }) => {
  await expect(main(page).getByText('Вітаємо, Ірина Мельник!')).toBeVisible();
  await expect(main(page).getByText('Поточний абонемент')).toBeVisible();
  await expect(main(page).getByRole('meter', { name: 'Залишок днів абонемента' })).toBeVisible();
});

test('запис на групове заняття наступного тижня і його скасування', async ({ page }) => {
  const cancelButtons = main(page).getByRole('button', { name: /^Скасувати запис на / });
  await page.goto('/client/bookings');
  await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const before = await cancelButtons.count();

  await page.goto('/client/schedule');
  await main(page).getByRole('button', { name: 'Наступний тиждень' }).click();

  const week = main(page).getByRole('region', { name: 'Розклад на тиждень' });
  const tiles = week.getByRole('button');
  await expect(tiles.first()).toBeVisible();
  // Pin the chosen session by its position in the week grid: a filtered locator would
  // re-resolve to another session once this one is booked, and titles repeat across days.
  const texts = await tiles.allTextContents();
  const index = texts.findIndex((t) => t.includes('Групове') && !t.includes('ви записані'));
  expect(index, 'на наступному тижні має бути вільне групове заняття').toBeGreaterThanOrEqual(0);
  const chosen = tiles.nth(index);
  await chosen.click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Записатися', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^Ви записані на «/)).toBeVisible();
  await expect(chosen).toContainText('ви записані');

  await page.goto('/client/bookings');
  await expect(cancelButtons).toHaveCount(before + 1);
  await cancelButtons.last().click();
  await page.getByRole('dialog').or(page.getByRole('alertdialog')).getByRole('button', { name: 'Скасувати запис' }).click();
  await expect(cancelButtons).toHaveCount(before);
});

test('купівля абонемента онлайн', async ({ page }) => {
  await page.goto('/client/buy');
  await main(page).getByRole('button', { name: 'Купити за 200 ₴: Разове відвідування' }).click();
  const confirm = page.getByRole('dialog').or(page.getByRole('alertdialog'));
  await expect(confirm).toContainText('Разове відвідування');
  await confirm.getByRole('button', { name: /Оплатити 200/ }).click();
  await expect(page.getByText(/Абонемент «Разове відвідування» оформлено/)).toBeVisible();
});

test('сторінки кабінету клієнта відкриваються без помилок', async ({ page }) => {
  for (const path of ['/client/schedule', '/client/bookings', '/client/visits', '/client/notifications', '/client/profile']) {
    await page.goto(path);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoErrorState(page);
  }
});

test('зміна профілю зберігається', async ({ page }) => {
  await page.goto('/client/profile');
  await main(page).getByLabel('Телефон').fill('+380501234500');
  await main(page).getByRole('button', { name: /Зберегти/ }).click();
  await expect(page.getByText('Профіль збережено')).toBeVisible();
  await page.reload();
  await expect(main(page).getByLabel('Телефон')).toHaveValue('+380501234500');
});

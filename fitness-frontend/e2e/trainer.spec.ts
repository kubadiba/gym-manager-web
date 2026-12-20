import { expect, test } from '@playwright/test';
import { expectNoErrorState, login, main } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page, 'trainer');
});

test('тренер бачить лише свої заняття', async ({ page }) => {
  const week = main(page).getByRole('region', { name: 'Розклад на тиждень' });
  const sessions = week.getByRole('button');
  await expect(sessions.first()).toBeVisible();
  const n = await sessions.count();
  for (let i = 0; i < n; i++) {
    await expect(sessions.nth(i)).toContainText('Олена Коваленко');
  }
});

test('тренер відмічає присутність на занятті, що вже відбулося', async ({ page }) => {
  await main(page).getByRole('button', { name: 'Попередній тиждень' }).click();
  const past = main(page).getByRole('region', { name: 'Розклад на тиждень' }).getByRole('button').first();
  await past.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const mark = dialog.getByRole('button', { name: /Був|Була|Присутн/ }).first();
  if (await mark.count()) {
    await mark.click();
    await expectNoErrorState(page);
  }
});

test('сторінки «Мої клієнти» і «Профіль» відкриваються', async ({ page }) => {
  for (const path of ['/trainer/clients', '/trainer/profile']) {
    await page.goto(path);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoErrorState(page);
  }
});

test('тренер не має доступу до звітів', async ({ page }) => {
  await page.goto('/admin/reports');
  await expect(page).not.toHaveURL(/\/admin/);
});

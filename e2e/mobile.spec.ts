import { expect, test } from '@playwright/test';
import { login, main } from './helpers';

test('мобільне меню відкривається, переходить на сторінку і закривається', async ({ page }) => {
  await login(page, 'admin');
  const openBtn = page.getByRole('button', { name: 'Відкрити меню' });
  await expect(openBtn).toBeVisible();
  await openBtn.click();

  const nav = page.getByRole('navigation', { name: 'Основна навігація' });
  await expect(nav).toBeVisible();
  await nav.getByRole('link', { name: 'Клієнти', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/clients$/);
  await expect(nav).toBeHidden();
  await expect(main(page).getByRole('heading', { level: 1, name: 'Клієнти' })).toBeVisible();

  await openBtn.click();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(openBtn).toBeFocused();
});

test('на вузькому екрані сторінка не прокручується горизонтально', async ({ page }) => {
  await login(page, 'client');
  for (const path of ['/client', '/client/schedule', '/client/buy', '/client/bookings']) {
    await page.goto(path);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `горизонтальне переповнення на ${path}`).toBeLessThanOrEqual(1);
  }
});

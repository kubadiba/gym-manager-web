import { expect, test } from '@playwright/test';
import { expectNoErrorState, login, main, uid } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page, 'admin');
});

test('огляд показує показники, вітає адміністратора повним імʼям', async ({ page }) => {
  await expect(main(page).getByRole('heading', { level: 1, name: 'Вітаємо, Адміністратор клубу' })).toBeVisible();
  const kpis = main(page).getByRole('region', { name: 'Ключові показники' });
  await expect(kpis).toContainText('Клієнтів');
  await expect(kpis).toContainText('Дохід за місяць');
});

const ADMIN_PAGES: [string, string][] = [
  ['Відвідування', '/admin/visits'],
  ['Розклад', '/admin/sessions'],
  ['Клієнти', '/admin/clients'],
  ['Абонементи', '/admin/memberships'],
  ['Тренери', '/admin/trainers'],
  ['Зали', '/admin/halls'],
  ['Тарифні плани', '/admin/tariffs'],
  ['Платежі', '/admin/payments'],
  ['Звіти', '/admin/reports'],
  ['Сповіщення', '/admin/notifications'],
  ['Налаштування', '/admin/settings'],
];

test('кожен пункт меню відкриває сторінку без помилок', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Основна навігація' });
  for (const [label, path] of ADMIN_PAGES) {
    await nav.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoErrorState(page);
  }
});

test('клієнт: створення, пошук, редагування та видалення', async ({ page }) => {
  const name = `Перевірочний Клієнт ${uid()}`;
  await page.goto('/admin/clients');
  await main(page).getByRole('button', { name: 'Додати клієнта' }).click();

  const dialog = page.getByRole('dialog', { name: 'Новий клієнт' });
  await dialog.getByLabel('ПІБ').fill(name);
  await dialog.getByLabel('Телефон').fill('+380501112233');
  await dialog.getByLabel('Дата народження').fill('1990-01-15');
  await dialog.getByRole('button', { name: 'Додати клієнта' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Клієнта «${name}» додано`)).toBeVisible();

  await main(page).getByRole('searchbox', { name: 'Пошук' }).fill(name);
  const row = main(page).getByRole('row', { name: new RegExp(name) });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Без абонемента');

  await row.getByRole('button', { name: `Редагувати: ${name}` }).click();
  const edit = page.getByRole('dialog', { name: 'Редагувати клієнта' });
  await edit.getByLabel('Телефон').fill('+380509998877');
  await edit.getByRole('button', { name: 'Зберегти зміни' }).click();
  await expect(edit).toBeHidden();
  await expect(row).toContainText('+380509998877');

  await row.getByRole('button', { name: `Видалити: ${name}` }).click();
  const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await confirm.getByRole('button', { name: 'Видалити клієнта' }).click();
  await expect(row).toBeHidden();
});

test('форма клієнта не відправляється без обовʼязкових полів', async ({ page }) => {
  await page.goto('/admin/clients');
  await main(page).getByRole('button', { name: 'Додати клієнта' }).click();
  const dialog = page.getByRole('dialog', { name: 'Новий клієнт' });
  await dialog.getByRole('button', { name: 'Додати клієнта' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('ПІБ')).toBeFocused();
  await expect(dialog.getByLabel('ПІБ')).toHaveAttribute('aria-invalid', 'true');
});

test('прихід без абонемента відхиляється, після продажу абонемента — проходить', async ({ page }) => {
  const name = 'Андрій Литвиненко'; // seed: client without a membership
  await page.goto('/admin/visits');
  const search = main(page).getByRole('searchbox', { name: 'Клієнт' });
  await search.fill('Литвиненко');
  await main(page).getByRole('button', { name: `Відмітити прихід: ${name}` }).click();
  const status = main(page).getByRole('status').filter({ hasText: /\S/ }).first();
  await expect(status).toContainText(/абонемент/i);
  await expect(main(page).getByRole('button', { name: `Відмітити вихід: ${name}` })).toHaveCount(0);

  // Sell a membership from the client's page.
  await main(page).getByRole('link', { name }).click();
  await main(page).getByRole('button', { name: 'Продати абонемент' }).click();
  const sell = page.getByRole('dialog', { name: 'Продати абонемент' });
  await sell.getByLabel('Тарифний план').selectOption({ label: 'Місячний безлім — 900 ₴' });
  await sell.getByRole('button', { name: /Оформити за/ }).click();
  await expect(sell).toBeHidden();
  await expect(main(page).getByRole('table', { name: 'Абонементи клієнта' })).toContainText('Активний');

  // Now check-in succeeds and the client is listed as inside; then check out.
  await page.goto('/admin/visits');
  await main(page).getByRole('searchbox', { name: 'Клієнт' }).fill('Литвиненко');
  await main(page).getByRole('button', { name: `Відмітити прихід: ${name}` }).click();
  const checkout = main(page).getByRole('listitem').getByRole('button', { name: `Відмітити вихід: ${name}` });
  await expect(checkout).toBeVisible();
  await checkout.click();
  await expect(checkout).toHaveCount(0);
});

test('повторний прихід клієнта, що вже в клубі, відхиляється', async ({ page }) => {
  await page.goto('/admin/visits');
  // Seed has "Олександр Петренко" checked in today.
  await main(page).getByRole('searchbox', { name: 'Клієнт' }).fill('Петренко');
  await main(page).getByRole('button', { name: 'Відмітити прихід: Олександр Петренко' }).click();
  await expect(main(page).getByRole('status').filter({ hasText: /\S/ }).first()).toContainText(/уже перебуває в клубі/i);
});

test('звіти: усі чотири звіти відображаються', async ({ page }) => {
  await page.goto('/admin/reports');
  const tabs = main(page).getByRole('tab');
  await expect(tabs.first()).toBeVisible();
  const count = await tabs.count();
  expect(count).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < count; i++) {
    await tabs.nth(i).click();
    await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
    await expect(main(page).getByRole('tabpanel')).toBeVisible();
    await expectNoErrorState(page);
  }
});

test('перевірка термінів абонементів запускається вручну', async ({ page }) => {
  await page.goto('/admin/notifications');
  await main(page).getByRole('button', { name: /Перевірити терміни/ }).click();
  await expect(page.getByText(/сповіщен/i).first()).toBeVisible();
  await expectNoErrorState(page);
});

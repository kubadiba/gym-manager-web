import { expect, test } from '@playwright/test';
import { login, main, uid, USERS } from './helpers';

test.describe('Автентифікація', () => {
  test('неправильний пароль показує помилку і не пускає в систему', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(USERS.admin.email);
    await page.getByLabel('Пароль').fill('wrong-password');
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(main(page).getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('порожня форма показує підказки біля полів', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page.getByText('Введіть email у форматі name@example.com')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();
  });

  test('кнопка демо-доступу заповнює форму', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Заповнити як: Тренер' }).click();
    await expect(page.getByLabel('Email')).toHaveValue(USERS.trainer.email);
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page).toHaveURL(/\/trainer$/);
  });

  for (const role of ['admin', 'trainer', 'client'] as const) {
    test(`вхід як ${role} відкриває його кабінет і вихід повертає на сторінку входу`, async ({ page }) => {
      await login(page, role);
      await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Вийти з акаунта' }).click();
      await expect(page).toHaveURL(/\/login$/);
    });
  }

  test('клієнт не може відкрити адмін-частину', async ({ page }) => {
    await login(page, 'client');
    await page.goto('/admin/clients');
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test('без входу захищена сторінка перенаправляє на вхід', async ({ page }) => {
    await page.goto('/admin/reports');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('реєстрація нового клієнта відкриває його кабінет', async ({ page }) => {
    const id = uid();
    await page.goto('/register');
    await page.getByLabel('Прізвище та імʼя').fill(`Тестовий Клієнт ${id}`);
    await page.getByLabel('Email').fill(`e2e${id}@test.ua`);
    await page.getByLabel('Телефон').fill('+380671234567');
    await page.getByLabel('Дата народження').fill('1998-05-20');
    await page.getByLabel('Пароль').fill('secret123');
    await page.getByRole('button', { name: 'Створити акаунт' }).click();
    await expect(page).toHaveURL(/\/client$/);
    await expect(main(page).getByText(`Вітаємо, Тестовий Клієнт ${id}!`)).toBeVisible();
  });
});

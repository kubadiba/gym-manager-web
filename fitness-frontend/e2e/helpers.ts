import { expect, type Page } from '@playwright/test';

export const USERS = {
  admin: { email: 'admin@club.ua', password: 'admin123', home: '/admin' },
  trainer: { email: 'trainer@club.ua', password: 'trainer123', home: '/trainer' },
  client: { email: 'client@club.ua', password: 'client123', home: '/client' },
} as const;

export type Role = keyof typeof USERS;

/** Logs in through the real login form and waits for the role's home page. */
export async function login(page: Page, role: Role) {
  const u = USERS[role];
  await page.goto('/login');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Пароль').fill(u.password);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL(new RegExp(`${u.home}$`));
}

/** The main content area — keeps locators away from the sidebar navigation. */
export const main = (page: Page) => page.getByRole('main');

/** Fails if a page rendered its error state instead of data. */
export async function expectNoErrorState(page: Page) {
  await expect(main(page).getByText('Не вдалося', { exact: false })).toHaveCount(0);
}

/** Unique suffix so tests can create records without clashing on reruns. */
export const uid = () => Date.now().toString().slice(-6);

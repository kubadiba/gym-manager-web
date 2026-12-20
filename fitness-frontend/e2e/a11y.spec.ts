import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { login, main, type Role } from './helpers';

/** Automated WCAG 2.2 AA scan (axe-core). Fails on serious and critical violations. */
const PAGES: [Role | null, string][] = [
  [null, '/login'],
  [null, '/register'],
  [null, '/tariffs'],
  ['admin', '/admin'],
  ['admin', '/admin/clients'],
  ['admin', '/admin/visits'],
  ['admin', '/admin/sessions'],
  ['admin', '/admin/memberships'],
  ['admin', '/admin/reports'],
  ['admin', '/admin/settings'],
  ['trainer', '/trainer'],
  ['client', '/client'],
  ['client', '/client/schedule'],
  ['client', '/client/buy'],
];

for (const [role, path] of PAGES) {
  test(`доступність: ${path}`, async ({ page }) => {
    if (role) await login(page, role);
    await page.goto(path);
    await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    const report = serious.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('\n  ')}`);
    expect(serious, report.join('\n')).toEqual([]);
  });
}

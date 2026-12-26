// Opens the full sheet's own page through the campaign's menu (≡'s drawer, on a phone and, since the Menu bar, on a
// tablet too: mpd-1, mpd-2, #1168): the Player tab's own row "Full character sheet" is gone (row C10, tfr-4, tfr-5); the
// page stays while ⚑ 11 is open.
import { expect, type Page } from '@playwright/test';

export async function openFullSheetFromMenu(page: Page): Promise<void> {
  await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
  const row = page.getByRole('dialog').getByRole('button', { name: 'Full character sheet', exact: true });
  await expect(row, 'the menu holds the row to the full sheet').toBeVisible();
  await row.click();
  await expect(page.locator('.top-row__title', { hasText: /^Full sheet$/ })).toBeVisible();
}

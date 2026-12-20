// The layout checks' way through End expedition's pop-up (STL4, #1142; page 87, 87-D1): after the menu's End
// expedition, where nothing is picked yet a settlement is typed under Where?'s Other… first, then the pop-up's own End
// expedition is tapped. Shared by the specs so the flow lives in one place, as `src/testing/endExpedition.ts` is for
// the screen tests.
import type { Page } from '@playwright/test';

/** The settlement a check's expedition ends at when it gives none. */
export const ANY_SETTLEMENT = 'Fenwick';

/** End expedition's pop-up (its name ends "End expedition"). */
export const endSheet = (page: Page) => page.getByRole('dialog', { name: /(^|: )End expedition$/ });

/** Taps the open pop-up's End expedition, typing `where` under Where?'s Other… first if nothing is picked. */
export async function endExpeditionAt(page: Page, where: string = ANY_SETTLEMENT): Promise<void> {
  const sheet = endSheet(page);
  await sheet.waitFor();
  const unpicked = sheet.getByRole('button', { name: 'Where?: Pick a place' });
  if ((await unpicked.count()) > 0) {
    await unpicked.click();
    await page.getByRole('button', { name: /^Other: / }).click();
    await page.getByRole('textbox', { name: "A place that isn't listed" }).fill(where);
    await page.getByRole('button', { name: 'Set place' }).click();
  }
  await sheet.getByRole('button', { name: 'End expedition' }).click();
}

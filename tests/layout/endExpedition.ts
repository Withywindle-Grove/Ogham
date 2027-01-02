// The layout checks' way through End expedition away from a town (#2251, #2496; the drawing `near-and-tree`): ⋯'s End
// expedition opens the pop-up; a settlement is typed under New place, then the pop-up's own main button is tapped. The
// party is at a place now, so the end card waits in Notices (#1334). Shared by the specs so the flow lives in one place,
// as `src/testing/endExpedition.ts` is for the screen tests.
import type { Locator, Page } from '@playwright/test';
import { timeOption } from './depart.ts';

/** The settlement a check's expedition ends at when it gives none. */
export const ANY_SETTLEMENT = 'Fenwick';

/** End expedition's pop-up. */
export const endSheet = (page: Page): Locator => page.getByRole('dialog', { name: 'Where does the party end up?' });

/** The pop-up's main button: "End at …" with a place picked, "End expedition" with none, or a name too long for it. */
export const endButton = (page: Page): Locator => endSheet(page).getByRole('button', { name: /^End (at .+|expedition)$/ });

/** Types `where` under the open pop-up's New place, a button until it is tapped (a field from the start with nothing to pick). */
export async function typeEndPlace(page: Page, where: string = ANY_SETTLEMENT): Promise<void> {
  const closed = endSheet(page).getByRole('button', { name: 'New place' });
  const field = endSheet(page).getByRole('textbox', { name: 'New place' });
  await closed.or(field).waitFor();
  if (await closed.isVisible()) await closed.click();
  await field.fill(where);
}

/** ⋯'s End expedition, ended at `where`; gives the end card, opened from Notices. */
export async function endExpeditionAway(page: Page, where: string = ANY_SETTLEMENT): Promise<Locator> {
  await timeOption(page, 'End expedition');
  await typeEndPlace(page, where);
  await endButton(page).click();
  await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await card.waitFor();
  return card;
}

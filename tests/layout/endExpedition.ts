// The layout checks' way through End expedition away from a town (#2251; page 87, 87-D1): ⋯'s End expedition opens the
// sheet; a settlement is typed under Where's Other… first, then the sheet's own End expedition is tapped. The party is at
// a place now, so the end card waits in Notices (#1334). Shared by the specs so the flow lives in one place, as
// `src/testing/endExpedition.ts` is for the screen tests.
import type { Locator, Page } from '@playwright/test';
import { timeOption } from './depart.ts';

/** The settlement a check's expedition ends at when it gives none. */
export const ANY_SETTLEMENT = 'Fenwick';

/** End expedition's sheet. */
export const endSheet = (page: Page): Locator => page.getByRole('dialog', { name: 'End expedition' });

/** Types `where` under the open sheet's Where, Other…. */
export async function typeEndPlace(page: Page, where: string = ANY_SETTLEMENT): Promise<void> {
  await endSheet(page).getByRole('button', { name: 'Where: Pick a place' }).click();
  await page.getByRole('button', { name: /^Other: / }).click();
  await page.getByRole('textbox', { name: "A place that isn't listed" }).fill(where);
  await page.getByRole('button', { name: 'Set place' }).click();
}

/** ⋯'s End expedition, ended at `where`; gives the end card, opened from Notices. */
export async function endExpeditionAway(page: Page, where: string = ANY_SETTLEMENT): Promise<Locator> {
  await timeOption(page, 'End expedition');
  await typeEndPlace(page, where);
  await endSheet(page).getByRole('button', { name: 'End expedition' }).click();
  await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await card.waitFor();
  return card;
}

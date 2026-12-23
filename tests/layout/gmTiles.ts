// The GM's Scene page's two bottom tiles (#1669, #1742; 97-G67, 97-G25), for layout checks that tap through them. As the
// unit tests' src/testing/nextStep.ts and regionTile.ts. Rules holds Region and Adventure; Move on holds the step and
// Travel, or opens Travel at once where the scene has no step.
import { expect, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

/** Unfolds a tile's small ones, unless they show. */
async function unfold(page: Page, name: 'Move on' | 'Rules', within: Page | Locator = page) {
  const tile = within.getByRole('button', { name, exact: true });
  await expect(tile).toHaveAttribute('aria-expanded', /true|false/);
  if ((await tile.getAttribute('aria-expanded')) === 'false') await tile.click();
}

/** The step's button ("Next turn"), Move on unfolded. */
export async function stepTile(page: Page, name: string | RegExp = 'Next turn') {
  await unfold(page, 'Move on');
  return button(page, name);
}

/** Opens Travel, the sheet Move on opened before the page had tiles. */
export async function travelOn(page: Page) {
  const moveOn = button(page, 'Move on');
  await moveOn.waitFor();
  if ((await moveOn.getAttribute('aria-expanded')) !== 'true') await moveOn.click();
  if ((await moveOn.getAttribute('aria-expanded')) !== null) await button(page, 'Travel').click();
}

/** Moves the party from the jetty to the wreck (the page needs `&ways=1`), so the harbour's check on every move comes due. */
export async function moveToWreck(page: Page) {
  await travelOn(page);
  const list = page.getByRole('dialog', { name: /where to\?$/ });
  await list.getByRole('button', { name: 'Rowing, 1 turn, to 2. The wreck' }).click();
  await expect(list).toHaveCount(0);
  await expect(button(page, 'Encounter: a check is due')).toBeVisible();
}

/** A small tile under Rules (97-G67): Region or Adventure. */
export async function rulesTile(page: Page, name: 'Region' | 'Adventure') {
  // Inside the row of tiles: a phone's tab bar has a Rules button too.
  await unfold(page, 'Rules', page.getByRole('group', { name: 'Where to' }));
  return page.getByRole('group', { name: 'Rules', exact: true }).getByRole('button', { name, exact: true });
}

/** One of the Region sheet's own tabs (not the campaign's Rules tab, which openTab opens). */
export const regionTab = (sheet: Locator, name: 'Knowledge' | 'Rules') => sheet.getByRole('button', { name, exact: true });

/** Region's sheet (97-G68), turned to a tab. */
export async function openRegion(page: Page, tab: 'Knowledge' | 'Rules' = 'Knowledge') {
  await (await rulesTile(page, 'Region')).click();
  const sheet = page.getByRole('dialog', { name: 'Region' });
  await regionTab(sheet, tab).click();
  return sheet;
}

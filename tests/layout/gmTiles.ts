// The GM's Scene page's two bottom tiles (#1669; 97-G22, 97-G25), for layout checks that tap through them. As the unit
// tests' src/testing/nextStep.ts. Move on holds the step and Travel, or opens Travel at once where the scene has no step.
import { expect, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

/** Unfolds a tile's two small ones, unless they show. */
async function unfold(page: Page, name: 'Move on' | 'Region') {
  const tile = button(page, name);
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

/** Region's small tile: Knowledge or Rules (a phone's tab bar has a Rules button too). */
export async function regionTile(page: Page, name: 'Knowledge' | 'Rules') {
  await unfold(page, 'Region');
  return page.getByRole('group', { name: 'Region' }).getByRole('button', { name, exact: true });
}

// The player's tabs, opened as a person would on each width (#1168): on a phone (and a phone on its side) the tab bar,
// the "Main" navigation; on a tablet and a PC the Menu bar's ≡, then the tab's row in the drawer's Sections (mpd-1,
// mpd-2). A Sections row keeps a count in its words ("Pack, 2 new"), so the row is found by its first word.
import { expect, type Page } from '@playwright/test';

/** Opens the player's tab `name` ("Player", "Scene", "Pack", "Magic", "Log") the way this width offers it. */
export async function openTab(page: Page, name: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Main' });
  const bar = page.locator('.top-row--menu-bar');
  const named = new RegExp(`^${name}(,|$)`);
  await expect(nav.or(bar).first()).toBeVisible();
  if (await nav.isVisible()) {
    await nav.getByRole('button', { name: named }).click();
    return;
  }
  await bar.getByRole('button', { name: 'Menu' }).click();
  const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
  await drawer.getByRole('button', { name: named }).click();
  await expect(drawer).toBeHidden();
}

/**
 * Checks that `name` is the open tab: on a phone the tab bar marks it; on a tablet and a PC its Sections row in the
 * drawer does (`aria-current="page"`, mpd-2), and the drawer is closed again with ✕.
 */
export async function expectTab(page: Page, name: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Main' });
  const bar = page.locator('.top-row--menu-bar');
  const named = new RegExp(`^${name}(,|$)`);
  await expect(nav.or(bar).first()).toBeVisible();
  if (await nav.isVisible()) {
    await expect(nav.getByRole('button', { name: named })).toHaveAttribute('aria-current', 'page');
    return;
  }
  await bar.getByRole('button', { name: 'Menu' }).click();
  const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
  await expect(drawer.getByRole('button', { name: named })).toHaveAttribute('aria-current', 'page');
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(drawer).toBeHidden();
}

// The player's tabs, opened as a person would on each width (#1168): on a phone (and a phone on its side) the tab bar,
// the "Main" navigation; on a tablet and a PC the Menu bar's ≡, then the tab's row in the drawer's Sections (mpd-1,
// mpd-2). A Sections row keeps a count in its words ("Pack, 2 new"), so the row is found by its first word. The GM's
// sections (#1169) are reached the same way: their tab bar is "Campaign sections".
// Plain Node also loads this file, from scripts/perf-run.mjs, scripts/perf-feel.mjs and scripts/bench-steps.mjs (#1244):
// keep it to TypeScript Node can strip (no enum, no parameter property, imports with their extension), and use nothing
// of Playwright's runner but `expect`.
import { expect, type Page } from '@playwright/test';

/** The tab bar: the player's "Main" or the GM's "Campaign sections". */
const ROW = /^(Main|Campaign sections)$/;

/**
 * A tab's accessible name starts with its word: a Sections row adds what waits after it ("Players, 1 waiting"), the
 * phone's tab bar too ("Players: 1 to approve"), or its badge's figure before it ("2Players", Design on #549).
 */
const tabName = (name: string) => new RegExp(`^(\\d+\\+?)?${name}([,:]|$)`);

/**
 * How long a campaign may take to show its bar after it was opened, in ms. The dev server sends its code as about 1,000
 * files: 4 to 5.7 s on a cloud machine on 2 Jan 2027, where `expect` gives 5 s (#537; the built app took 1.1 s at most,
 * #2866). The wait ends as soon as the bar shows. This is no measure of the app's speed (docs/testing.md, perf-feel).
 */
const OPENING = { timeout: 20_000 };

/**
 * Opens the tab `name` (the player's "Player", "Scene", "Pack", "Magic", "Log"; the GM's "Scene", "Players", "Rules",
 * "Log") the way this width offers it.
 */
export async function openTab(page: Page, name: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: ROW });
  const bar = page.locator('.top-row--menu-bar');
  const named = tabName(name);
  await expect(nav.or(bar).first()).toBeVisible(OPENING);
  if (await nav.isVisible()) {
    await nav.getByRole('button', { name: named }).click();
    // The bar's mark moves before the page is drawn (std-42): until then the old tab's page still stands.
    await expect(nav).not.toHaveAttribute('data-going');
    return;
  }
  await bar.getByRole('button', { name: 'Menu' }).click();
  const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
  await drawer.getByRole('button', { name: named }).click();
  await expect(drawer).toBeHidden();
}

/**
 * Opens a button the top row holds on a phone ("Log" on a sub-screen) or, where the row has no such button, the drawer's
 * row of the same name, from the row's ≡: the Menu bar's drawer on a tablet and a PC (mpd-3, #1169), and the GM's
 * Reference on a phone, the first row of As the GM (#1336, 92-P5r).
 */
export async function openBarItem(page: Page, name: string): Promise<void> {
  const top = page.locator('.top-row').first();
  const row = top.getByRole('button', { name, exact: true });
  const menu = top.getByRole('button', { name: 'Menu' });
  await expect(row.or(menu).first()).toBeVisible(OPENING);
  if (await row.isVisible()) {
    await row.click();
    return;
  }
  await menu.click();
  const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
  await drawer.getByRole('button', { name, exact: true }).click();
  await expect(drawer).toBeHidden();
}

/**
 * Checks that `name` is the open tab: on a phone the tab bar marks it; on a tablet and a PC its Sections row in the
 * drawer does (`aria-current="page"`, mpd-2), and the drawer is closed again with ✕.
 */
export async function expectTab(page: Page, name: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: ROW });
  const bar = page.locator('.top-row--menu-bar');
  const named = tabName(name);
  await expect(nav.or(bar).first()).toBeVisible(OPENING);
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

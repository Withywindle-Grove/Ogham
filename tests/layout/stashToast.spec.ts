// The party stash's toast (K18e of docs/specs/scene-pack.md, piece F; page 45's FD2 and FD2b, approved 2026-11-26), in a
// real browser on the layout page (`window.__stashArrives(name, qty)`: the GM sends a thing to the party stash while the
// page is open). What it checks, in plain words:
//   1. On a phone, a long name ×999 wraps and is never cut; the toast sits above the tab bar, between the margins, with
//      no Undo; no sideways scrolling, readable text, no serious accessibility problem, in light and dark (FD2b A, B).
//   2. On a phone with a find card showing, the toast and the card do not touch, and the count stays the card's
//      ("Pack, 1 new") (FD2b C).
//   3. On a tablet's Pack tab, the toast is as wide as its words, with no card, no count and no "New" tag (FD2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };
const LONG = 'The Old Lantern of the Drowned and of the Nine Tides';

async function openPlayer(page: Page, finds: string, theme: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.goto(`/layout.html?as=player&finds=${finds}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(page.locator('.player-head')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const arrives = (page: Page, name: string, qty: number) =>
  page.evaluate(([n, q]) => (window as unknown as { __stashArrives: (n: string, q: number) => Promise<void> }).__stashArrives(n as string, q as number), [name, qty] as const);
const toast = (page: Page) => page.locator('.toast');

/** Whether the toast's words are drawn whole: nothing clipped across or down. */
const wordsWhole = (page: Page) =>
  page.locator('.toast__text').evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1);

test.describe('the party stash’s toast (K18e)', () => {
  for (const theme of ['light', 'dark'] as const) {
    // Purpose 1.
    test(`on a phone a long name ×999 wraps whole above the tab bar (${theme})`, async ({ page }) => {
      await page.setViewportSize(PHONE);
      await openPlayer(page, 'none', theme);
      await arrives(page, LONG, 999);
      await expect(toast(page)).toHaveText(`Your GM put ${LONG} ×999 in the party stash.`);
      expect(await wordsWhole(page)).toBe(true);
      await expect(toast(page).getByRole('button')).toHaveCount(0);
      const box = (await toast(page).boundingBox())!;
      const bar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
      expect(box.x).toBeGreaterThanOrEqual(8);
      expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width - 8);
      await page.screenshot({ path: `test-results/layout-screens/k18e-phone-long-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }

  // Purpose 2.
  test('on a phone with a find card, the toast and the card do not touch and the count stays the card’s', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openPlayer(page, '1');
    const card = page.locator('.find-card').first();
    await expect(card).toBeVisible();
    await arrives(page, 'Lamp oil', 8);
    await expect(toast(page)).toHaveText('Your GM put Lamp oil ×8 in the party stash.');
    const c = (await card.boundingBox())!;
    const t = (await toast(page).boundingBox())!;
    expect(c.y + c.height < t.y || t.y + t.height < c.y).toBe(true);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /^Pack/ })).toHaveAttribute('aria-label', 'Pack, 1 new');
    await page.screenshot({ path: 'test-results/layout-screens/k18e-phone-with-card-light.png' });
  });

  for (const theme of ['light', 'dark'] as const) {
    // Purpose 3.
    test(`on a tablet's Pack tab the toast is as wide as its words, with no card, count or tag (${theme})`, async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, 'none', theme);
      await openTab(page, 'Pack');
      await expect(page.getByRole('heading', { name: /pack$/ })).toBeAttached();
      await arrives(page, 'Lamp oil', 8);
      await expect(toast(page)).toHaveText('Your GM put Lamp oil ×8 in the party stash.');
      expect(await wordsWhole(page)).toBe(true);
      const box = (await toast(page).boundingBox())!;
      expect(box.width).toBeLessThan(TABLET.width / 2);
      await expect(page.locator('.find-card')).toHaveCount(0);
      await expect(page.locator('.pack__new')).toHaveCount(0);
      // No count in the drawer's Pack row (mpd-2) or on the bar's Notices.
      await page.screenshot({ path: `test-results/layout-screens/k18e-tablet-pack-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.locator('.top-row--menu-bar').getByRole('button', { name: 'Menu' }).click();
      await expect(page.locator('.dialog--drawer:not(.dialog--preview)').getByRole('button', { name: /^Pack/ })).toHaveText('Pack');
    });
  }
});

// Row H3 of docs/plans/test-feedback-2026-11-19.md (item 29; fb-6 of 20 Nov): the Player tab on a landscape tablet or a
// desktop window, on the new page (`new=player`; page 99, 99-P1, approved 2026-12-22). Three checks:
// 1. From mpa2 (#1168, ruling mpd-1) the left rail is gone: the ≡ Menu bar opens a drawer with the tabs. Item 29's aim
//    is kept: the drawer does not scroll at these sizes, and every row in it is on screen and is what a tap at its
//    centre lands on.
// 2. The play column scrolls with the page, as one with the right column (ps-scroll-1, Francis 20 Dec 2026; it scrolled
//    on its own from the m4b retest, which clipped its boxes' borders, fb-6). It neither scrolls inside itself nor
//    sticks, so nothing clips its boxes, and a wheel over it moves the page and both columns together.
// 3. Sideways a tab change opens the new tab at the page's top (SB-5).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';
import { openTab } from './playerTabs.ts';

const P1_CAMPAIGN = /The Storm Lantern Road/;
/** The new page's two columns (page 99): the play column at the left, and the right one. */
const LEFT = '.player-page__columns > .player-page__column:first-child';
const RIGHT = '.player-page__columns > .player-page__column:last-child';

/** Opens the P1-like character (Brannoch Fenward, with his class's figures) at a size, at a text size. */
async function openPlayer(page: Page, size: { width: number; height: number }, larger: boolean) {
  await page.setViewportSize(size);
  await page.addInitScript((big) => {
    if (big) localStorage.setItem('grimoire.textSize', 'larger');
  }, larger);
  await page.goto('/layout.html?as=player&new=player&new=pack&p1=1');
  await page.getByRole('button', { name: P1_CAMPAIGN }).click();
  await expect(page.locator('.player-page__level .level-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.top-row--menu-bar')).toBeVisible();
}

const RAIL_SIZES = [
  { name: 'ipad-landscape', width: 1024, height: 768, larger: false },
  { name: 'ipad-landscape-larger-text', width: 1024, height: 768, larger: true },
  { name: 'ipad-air-landscape', width: 1180, height: 820, larger: false },
] as const;

for (const size of RAIL_SIZES) {
  // No rail: the tabs are rows in the drawer, each on screen and what a tap at its centre lands on.
  test(`the drawer's tab rows are all on screen and tappable (${size.name}, ${size.width}×${size.height})`, async ({ page }) => {
    await openPlayer(page, size, size.larger);
    await page.locator('.top-row--menu-bar').getByRole('button', { name: 'Menu' }).click();
    const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
    const rows = drawer.getByRole('region', { name: 'Sections' }).getByRole('button');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThanOrEqual(3);
    const viewport = page.viewportSize()!;
    for (const row of await allOf(rows, { atLeast: 1 })) {
      const box = (await row.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      const hit = await row.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && el.contains(at);
      });
      expect(hit).toBe(true);
    }
  });
}

const COLUMN_SIZES = [
  { name: 'ipad-landscape', width: 1024, height: 768, larger: false },
  { name: 'ipad-landscape-larger-text', width: 1024, height: 768, larger: true },
  { name: 'ipad-air-landscape', width: 1180, height: 820, larger: false },
  { name: 'desktop', width: 1400, height: 900, larger: false },
] as const;

for (const size of COLUMN_SIZES) {
  // The play column is as tall as what is in it: no scroll of its own and no stuck place, so nothing clips its boxes.
  test(`the play column neither scrolls inside itself nor sticks (${size.name}, ${size.width}×${size.height})`, async ({ page }) => {
    await openPlayer(page, size, size.larger);
    await expect(page.locator(`${LEFT} .hp-box`)).toBeVisible();
    const style = await page.locator(LEFT).evaluate((el) => {
      const s = getComputedStyle(el);
      return { position: s.position, overflowY: s.overflowY, maxHeight: s.maxHeight, whole: el.scrollHeight <= el.clientHeight + 1 };
    });
    expect(style).toEqual({ position: 'static', overflowY: 'visible', maxHeight: 'none', whole: true });
  });
}

// A wheel over the play column on a short window moves the page, and both columns go up together.
test('a wheel over the play column scrolls the page and both columns (short-window, 1024×500)', async ({ page }) => {
  await openPlayer(page, { width: 1024, height: 500 }, true);
  const left = page.locator(LEFT);
  const right = page.locator(RIGHT);
  const leftBefore = (await left.boundingBox())!;
  const rightBefore = (await right.boundingBox())!;
  await page.mouse.move(leftBefore.x + leftBefore.width / 2, 300);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  // WebKit eases a wheel scroll over several frames: wait until the page holds still, then read the scroll and both
  // columns' places in the same frame.
  const settled = () =>
    page.evaluate(
      (columns) =>
        new Promise<{ moved: number; left: number; right: number }>((done) => {
          let last = -1;
          const look = () => {
            const y = window.scrollY;
            if (y === last) {
              const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().top;
              done({ moved: y, left: top(columns.left), right: top(columns.right) });
              return;
            }
            last = y;
            setTimeout(() => requestAnimationFrame(look), 100);
          };
          look();
        }),
      { left: LEFT, right: RIGHT },
    );
  const after = await settled();
  expect(Math.abs(leftBefore.y - after.left - after.moved)).toBeLessThanOrEqual(1);
  expect(Math.abs(rightBefore.y - after.right - after.moved)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/layout-screens/ps-scroll-1-player-scrolled.png' });
});

// On a tablet held sideways a tab change opens the new tab at the page's top (SB-5): scrolled down on the Player tab,
// the Pack opens at its top, and back on the Player tab, the Player tab does too.
test('sideways, a tab change opens the new tab at the top of the page (1180×600)', async ({ page }) => {
  await openPlayer(page, { width: 1180, height: 600 }, false);
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await openTab(page, 'Pack');
  await expect(page.getByRole('region', { name: 'Worn and in hand' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await openTab(page, 'Player');
  await expect(page.locator(`${LEFT} .hp-box`)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

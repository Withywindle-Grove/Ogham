// #1168 (T2 of the menu put-away, rulings mpd-1 to mpd-8; frames 89-D1, 89-D2, 89-D3 of
// docs/design/mockups/december/png/, approved 2026-12-11): the player's Menu bar, its drawer, the head and the one-tap
// strip, at a tablet held upright and sideways and a PC, light and dark. Purposes, each a plain sentence:
//   1. The bar holds ≡ then Notices on the left, the name and title in the middle, Messages alone on the right; no tab
//      column, no tab row, no Log and no ⋯ in the bar.
//   2. ≡ opens the drawer: Sections first (Player marked, Scene, Pack, Log), then This campaign.
//   3. The head is the portrait and the rings, each ring over its name, with no time words drawn.
//   4. A notice with a one-tap action ("No light") is a strip beside the rings, never under them, and the bar's
//      Notices counts it; a tap on the strip lights it and the strip goes.
//   5. A phone on its side keeps its tab row and its own top row (no Menu bar).
//   Each with the shared checks. Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'upright', width: 820, height: 1180, frame: '89-D3' },
  { name: 'tablet-small', width: 1024, height: 768, frame: '89-D1' },
  { name: 'tablet', width: 1180, height: 820, frame: '89-D1' },
  { name: 'pc', width: 1440, height: 900, frame: '89-D1' },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function open(page: Page, url: string, campaign: RegExp) {
  await page.goto(url);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.locator('.player-head')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const bar = (page: Page) => page.locator('.top-row--menu-bar');
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`${size.name} ${size.width}×${size.height}, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`1. the bar: ≡ and Notices, the title, Messages; no column, no tab row (${size.frame})`, async ({ page }) => {
        // Frames 89-D3 (upright) and 89-D4 (1180, dark) draw two new notices, the badge reading "2"; 89-D1 draws none
        // (review of PR 1182 round 3, nit 8). ?p1=finish holds two notices.
        const badge = size.name === 'upright' || (size.name === 'tablet' && scheme === 'dark');
        await open(page, `/layout.html?as=player&p1=${badge ? 'finish' : '1'}`, /The Storm Lantern Road/);
        if (badge) await expect(bar(page).getByRole('button', { name: 'Notices, 2 new' })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
        const menu = (await bar(page).getByRole('button', { name: 'Menu' }).boundingBox())!;
        const notices = (await bar(page).getByRole('button', { name: /^Notices/ }).boundingBox())!;
        const title = await box(page, '.top-row--menu-bar .top-row__title');
        const messages = (await bar(page).getByRole('button', { name: /^Messages/ }).boundingBox())!;
        expect(menu.x).toBeLessThan(notices.x);
        expect(notices.x + notices.width).toBeLessThanOrEqual(title.x + 0.5);
        expect(title.x + title.width).toBeLessThanOrEqual(messages.x + 0.5);
        await expect(bar(page).locator('.top-row__title')).toHaveText(/^Brannoch Fenward, the [^,]+(, .+)?$/);
        await expect(bar(page).getByRole('button', { name: 'Log' })).toHaveCount(0);
        await expect(bar(page).getByRole('button', { name: /^(More|Character options)$/ })).toHaveCount(0);
        // 3. Rings over their names, no time words drawn.
        await expect(page.locator('.player-head .status-ring--named').first()).toBeVisible();
        await expect(page.locator('.player-head .status-ring__words')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-${size.frame}-bar-${size.name}-${scheme}.png` });
      });

      test(`2. ≡ opens the drawer: Sections, Player marked, then Log (89-D2)`, async ({ page }) => {
        await open(page, '/layout.html?as=player&p1=1', /The Storm Lantern Road/);
        await bar(page).getByRole('button', { name: 'Menu' }).click();
        const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
        const sections = drawer.getByRole('region', { name: 'Sections' });
        await expect(sections.getByRole('button')).toHaveText(['Player', 'Scene', 'Pack', 'Log']);
        await expect(sections.getByRole('button', { name: 'Player' })).toHaveAttribute('aria-current', 'page');
        const first = (await drawer.locator('.nav-drawer__group').first().getAttribute('aria-label')) ?? '';
        expect(first).toBe('Sections');
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-89-D2-drawer-${size.name}-${scheme}.png` });
        await sections.getByRole('button', { name: 'Scene' }).click();
        await expect(drawer).toBeHidden();
        // None shown (the Player tab stays drawn, hidden: SB-5).
        await expect(page.locator('.player-head:visible')).toHaveCount(0);
        await expect(bar(page)).toBeVisible();
      });

      test('2b. the drawer\'s open Sections row is bold, and only that row (89-D2)', async ({ page }) => {
        // Review of PR 1182, finding 4 (mpd-2): the open tab's row in Sections reads bold, the other rows not; the
        // other groups' current rows keep their weight (89-D2 draws "Brannoch Fenward" plain).
        await open(page, '/layout.html?as=player&p1=1', /The Storm Lantern Road/);
        await bar(page).getByRole('button', { name: 'Menu' }).click();
        const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
        const sections = drawer.getByRole('region', { name: 'Sections' });
        await expect(sections.getByRole('button', { name: 'Player' })).toHaveCSS('font-weight', '700');
        await expect(sections.getByRole('button', { name: 'Scene' })).toHaveCSS('font-weight', '400');
        await expect(drawer.getByRole('region', { name: 'Your characters' }).locator('[aria-current="page"]')).toHaveCSS('font-weight', '400');
      });

      test('4. the one-tap strip sits beside the rings, never under them, and goes once done', async ({ page }) => {
        // &crowd=1 gives Bram his statuses: without them the loop over the rings below ran zero times (#1245).
        await open(page, '/layout.html?as=player&torch=1&crowd=1', /The Weary Causeway/);
        const strip = page.locator('.player-head .notice-strip');
        await expect(strip).toHaveText(/^No light, Light a /);
        await expect(bar(page).getByRole('button', { name: 'Notices, 1 new' })).toBeVisible();
        const s = (await strip.boundingBox())!;
        expect(s.height).toBeGreaterThanOrEqual(44);
        for (const ring of await allOf(page.locator('.player-head .status-ring'), { atLeast: 1 })) {
          const r = (await ring.boundingBox())!;
          const apart = s.x >= r.x + r.width - 0.5 || s.x + s.width <= r.x + 0.5 || s.y >= r.y + r.height - 0.5 || s.y + s.height <= r.y + 0.5;
          expect(apart).toBe(true);
        }
        const head = await box(page, '.player-head');
        expect(s.x + s.width).toBeLessThanOrEqual(head.x + head.width + 0.5);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-strip-${size.name}-${scheme}.png` });
        await strip.click();
        await expect(strip).toHaveCount(0);
        await expect(bar(page).getByRole('button', { name: 'Notices', exact: true })).toBeVisible();
      });

      test('4b. a long-worded strip beside rings: at least one ring, and none under the strip', async ({ page }) => {
        // Review of PR 1182, finding 2 (mpd-8): with rings and a long-worded strip, at least one ring shows, and no
        // ring sits under the strip.
        await open(page, '/layout.html?as=player&torch=long&crowd=1', /The Weary Causeway/);
        const strip = page.locator('.player-head .notice-strip');
        await expect(strip).toHaveText(/^No light, Light a /);
        const rings = await page.locator('.player-head .status-ring').all();
        expect(rings.length).toBeGreaterThan(0);
        const s = (await strip.boundingBox())!;
        for (const ring of rings) {
          const r = (await ring.boundingBox())!;
          const apart = s.x >= r.x + r.width - 0.5 || s.x + s.width <= r.x + 0.5 || s.y >= r.y + r.height - 0.5 || s.y + s.height <= r.y + 0.5;
          expect(apart).toBe(true);
        }
        const head = await box(page, '.player-head');
        expect(s.x + s.width).toBeLessThanOrEqual(head.x + head.width + 0.5);
        // Review of PR 1182 round 3, finding 1 (mpd-4): the head holds the portrait and the statuses only, so a
        // character with no class shows no card line ("Level 1") there either.
        await expect(page.locator('.player-head .player-head__line')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-strip-rings-${size.name}-${scheme}.png` });
      });
    });
  }
}

test.describe('a phone on its side', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test('5. keeps its tab row and its own top row, with no Menu bar', async ({ page }) => {
    await open(page, '/layout.html?as=player&p1=1', /The Storm Lantern Road/);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
  });
});

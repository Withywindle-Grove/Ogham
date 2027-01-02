// #1168 (T2 of the menu put-away, rulings mpd-1 to mpd-8; frames 89-D1, 89-D2, 89-D3 of
// docs/design/mockups/december/png/, approved 2026-12-11): the player's Menu bar, its drawer, the head and the one-tap
// strip, at a tablet held upright and sideways and a PC, light and dark, on the new Player tab (page 99, 99-P1 and U1;
// `?new=player`). Purposes, each a plain sentence:
//   1. The bar holds ≡ then Notices on the left, the clock in the middle, ⋯ then the "!" on the right (99-P1); it shows no
//      name, which stands in the level tile (ptb-27); no tab column, no tab row, no Log and no Messages in the bar.
//   2. ≡ opens the drawer: Sections first (Player marked, Scene, Pack, Log), then This campaign.
//   3. The head is the portrait and the rings alone, with no names and no time words drawn (SB25, gms-1).
//   4. "No light" is no longer a strip in the head (notices-for-the-gm, 92-11): the head holds the rings alone, the
//      bar's Notices does not count it, and the "!" is on; lit from the "!", the "!" goes quiet.
//   4b. A long-worded "No light" (a light with a long name): still no strip, and its item wraps inside the Urgent pop-up.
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

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`${size.name} ${size.width}×${size.height}, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`1. the bar: ≡ and Notices, the clock, ⋯ then the "!"; no name, no column, no tab row (${size.frame})`, async ({ page }) => {
        // Frames 89-D3 (upright) and 89-D4 (1180, dark) draw two new notices, the badge reading "2"; 89-D1 draws none
        // (review of PR 1182 round 3, nit 8). ?p1=finish holds two notices.
        const badge = size.name === 'upright' || (size.name === 'tablet' && scheme === 'dark');
        await open(page, `/layout.html?as=player&new=player&p1=${badge ? 'finish' : '1'}`, /The Storm Lantern Road/);
        if (badge) await expect(bar(page).getByRole('button', { name: 'Notices, 2 new' })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
        const menu = (await bar(page).getByRole('button', { name: 'Menu' }).boundingBox())!;
        const notices = (await bar(page).getByRole('button', { name: /^Notices/ }).boundingBox())!;
        const clock = (await bar(page).getByRole('img', { name: 'Night, 00:20' }).boundingBox())!;
        const options = (await bar(page).getByRole('button', { name: 'Character options' }).boundingBox())!;
        const urgent = (await bar(page).getByRole('button', { name: /^Urgent, / }).boundingBox())!;
        expect(menu.x).toBeLessThan(notices.x);
        expect(notices.x + notices.width).toBeLessThanOrEqual(clock.x + 0.5);
        expect(clock.x + clock.width).toBeLessThanOrEqual(options.x + 0.5);
        expect(options.x + options.width).toBeLessThanOrEqual(urgent.x + 0.5);
        await expect(bar(page).getByText('Brannoch')).toHaveCount(0);
        await expect(page.locator('.player-page .level-tile')).toContainText('Brannoch Fenward');
        await expect(bar(page).getByRole('button', { name: 'Log' })).toHaveCount(0);
        await expect(bar(page).getByRole('button', { name: /^Messages/ })).toHaveCount(0);
        // 3. The rings alone: no names and no time words drawn (SB25, gms-1).
        await expect(page.locator('.player-head .status-ring--head').first()).toBeVisible();
        await expect(page.locator('.player-head').locator('.status-ring__name, .status-ring__words')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-${size.frame}-bar-${size.name}-${scheme}.png` });
      });

      test(`2. ≡ opens the drawer: Sections, Player marked, then Log (89-D2)`, async ({ page }) => {
        await open(page, '/layout.html?as=player&new=player&p1=1', /The Storm Lantern Road/);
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

      test('2b. the drawer\'s picked rows are bold, the open section and the character in play, and no other row', async ({ page }) => {
        // Review of PR 1182, finding 4 (mpd-2): the open tab's row in Sections reads bold, the other rows not. The
        // character in play reads bold too: the sheet menu-player of #2527, approved by Francis 2026-12-29, draws it so,
        // in place of 89-D2's plain "Brannoch Fenward".
        await open(page, '/layout.html?as=player&new=player&p1=1', /The Storm Lantern Road/);
        await bar(page).getByRole('button', { name: 'Menu' }).click();
        const drawer = page.locator('.dialog--drawer:not(.dialog--preview)');
        const sections = drawer.getByRole('region', { name: 'Sections' });
        await expect(sections.getByRole('button', { name: 'Player' })).toHaveCSS('font-weight', '700');
        await expect(sections.getByRole('button', { name: 'Scene' })).toHaveCSS('font-weight', '400');
        const characters = drawer.getByRole('region', { name: 'Your characters' });
        await expect(characters.locator('[aria-current="page"]')).toHaveCSS('font-weight', '700');
        await expect(characters.getByRole('button', { name: 'Your characters' })).toHaveCSS('font-weight', '400');
      });

      test('4. "No light" is no strip in the head: the rings alone, the "!" on; lit from the "!", it goes quiet', async ({ page }) => {
        // &crowd=1 gives Bram his statuses: without them the loop over the rings below ran zero times (#1245).
        await open(page, '/layout.html?as=player&new=player&torch=1&crowd=1', /The Weary Causeway/);
        const urgent = bar(page).getByRole('button', { name: 'Urgent, 1 waiting' });
        await expect(urgent).toBeVisible();
        await expect(page.locator('.player-head .notice-strip')).toHaveCount(0);
        await expect(page.locator('.player-head').getByText('No light')).toHaveCount(0);
        await expect(bar(page).getByRole('button', { name: 'Notices', exact: true })).toBeVisible();
        await allOf(page.locator('.player-head .status-ring'), { atLeast: 1 });
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-no-strip-${size.name}-${scheme}.png` });
        await urgent.click();
        await page.getByRole('dialog', { name: 'Urgent' }).getByRole('button', { name: /^Light a / }).click();
        await expect(page.getByRole('dialog', { name: 'Urgent' })).toHaveCount(0);
        await expect(bar(page).getByRole('button', { name: 'Urgent, nothing waiting' })).toBeVisible();
      });

      test('4b. a long-worded "No light": still no strip, and its item wraps inside the Urgent pop-up', async ({ page }) => {
        // Review of PR 1182, finding 2 (mpd-8) asked for rings beside a long strip; the strip went with
        // notices-for-the-gm, so the long words now wrap in the pop-up, never past it.
        await open(page, '/layout.html?as=player&new=player&torch=long&crowd=1', /The Weary Causeway/);
        await expect(page.locator('.player-head .notice-strip')).toHaveCount(0);
        expect((await page.locator('.player-head .status-ring').all()).length).toBeGreaterThan(0);
        // Review of PR 1182 round 3, finding 1 (mpd-4): the head holds the portrait and the statuses only, so a
        // character with no class shows no card line ("Level 1") there either.
        await expect(page.locator('.player-head .player-head__line')).toHaveCount(0);
        await bar(page).getByRole('button', { name: 'Urgent, 1 waiting' }).click();
        const pop = page.getByRole('dialog', { name: 'Urgent' });
        const item = pop.getByRole('region', { name: 'Your light' });
        await expect(item.getByRole('button', { name: /^Light a / })).toBeVisible();
        const p = (await pop.boundingBox())!;
        const i = (await item.boundingBox())!;
        expect(i.x + i.width).toBeLessThanOrEqual(p.x + p.width + 0.5);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa2-urgent-long-${size.name}-${scheme}.png` });
      });
    });
  }
}

test.describe('a phone on its side', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test('5. keeps its tab row and its own top row, with no Menu bar', async ({ page }) => {
    await open(page, '/layout.html?as=player&new=player&p1=1', /The Storm Lantern Road/);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
  });
});

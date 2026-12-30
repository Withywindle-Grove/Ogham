// Page 71's states of the campaign store on a player's own tabs (perf P8, ticket #731; mockup
// december/71-perf-states-sitting-a.html, approved 2026-12-06: the tablet by Francis, the phone by Claude), in a real
// browser on the stand-in database, whose store reads the harness answers late, not at all, or refused
// (layout.html?…&reads=…, src/testing/layoutHarness.tsx). Purposes, in plain words:
//   1. C1, C2, P3, P3t: on the Pack, a read out past a second puts "Catching up…" in the header (before its icons on a
//      tablet, in the title's place on a phone, where nothing under the bar moves); tapped, its sentence (a pop-up under
//      the pill on a tablet, the page's first line on a phone). The Pack keeps what it held last time, its Coin line
//      first in the drawing, so the world has Wren's coin (&coin=1) and the line is read before the reads are held.
//   2. D1, P4: the server does not answer: the Error line "The server didn't answer." with Try again tops the Player
//      tab, its content under it.
//   3. D2: with nothing read yet, the line alone; D3: offline, the words as built ("Check your connection").
//   4. E2, P6: a refused read: "You can no longer see this." and "See your campaigns" under a nameless bar, no tabs,
//      focus on the line.
//   5. Each at 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px (the back link's
//      too, finding 10), nothing too small (layoutProblems), and no serious accessibility problem.
//   6. On a tablet the Error line runs across both columns, Try again beside it at the right (D1 to D3; #807).
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

// dc-4 (page 80, A2t): the device copy can be from last week, so the words say "last time".
const SAY = 'Showing what this device saw last time. Fresh values are on the way.';

/** Opens Wren's Player screen as Sam; `reads` answers the store's reads from the first (`live`: as the database);
 *  `flags` adds the harness's other flags (`&coin=1`: Wren's purse and the setting's coins). */
async function open(page: Page, width: number, height: number, scheme: 'light' | 'dark', reads = 'live', flags = '') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&reads=${reads}${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
}

/** From now on the store's reads answer as `mode` says; the page wakes, so the store reads again at once. */
async function readsFromNow(page: Page, mode: 'hold' | 'none' | 'refuse') {
  await page.evaluate((m) => {
    (window as unknown as { harnessReads?: string }).harnessReads = m;
    window.dispatchEvent(new Event('focus'));
  }, mode);
}

/**
 * Purpose 6 (#807): on a tablet the Error line stands across the content's full width, over both columns, with Try again
 * beside it at the right (frames D1 to D3), not under it in the first column.
 */
async function lineAcross(page: Page, words: string) {
  const line = await page.getByRole('alert').filter({ hasText: words }).boundingBox();
  const again = await page.getByRole('button', { name: 'Try again' }).boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(line && again).toBeTruthy();
  if (!line || !again) return;
  // Beside: Try again starts after the line ends, at the content's right edge, and shares the line's row.
  expect(again.x).toBeGreaterThanOrEqual(line.x + line.width);
  expect(again.y).toBeLessThan(line.y + line.height);
  expect(again.x + again.width).toBeGreaterThan(width * 0.9);
  // Across: the line runs past the middle of the screen, into the right column's room.
  expect(line.x + line.width).toBeGreaterThan(width * 0.75);
}

async function checked(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

for (const size of SIZES) {
  const tablet = size.name === 'tablet';
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name}, ${scheme}`, () => {
      test(`${tablet ? 'C1, C2' : 'P3, P3t'}: catching up on the Pack, then its sentence`, async ({ page }) => {
        await open(page, size.width, size.height, scheme, 'live', '&new=pack&coin=1');
        // The Player tab finishes its first open before Pack is tapped, or its "Opening…" stays hidden in the page.
        await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
        await openTab(page, 'Pack');
        await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        const coin = page.getByRole('button', { name: /^Purse: 12 crowns, 30 herons/ });
        await expect(coin).toBeVisible();
        const first = await page.locator('.player__pane').boundingBox();
        await readsFromNow(page, 'hold');
        const pill = page.getByRole('button', { name: 'Catching up…' });
        await expect(pill).toBeVisible();
        // In the header: before ⋯ on a tablet; on a phone in the bar's middle, and the list does not move.
        await expect(page.locator('.top-row').getByRole('button', { name: 'Catching up…' })).toBeVisible();
        if (tablet) {
          const more = (await page.locator('.top-row').getByRole('button', { name: 'Character options' }).boundingBox())!;
          const at = (await pill.boundingBox())!;
          expect(at.x + at.width).toBeLessThanOrEqual(more.x);
        }
        else {
          await expect(page.locator('.top-row__title')).toHaveCount(0);
          expect((await page.locator('.player__pane').boundingBox())?.y).toBe(first?.y);
        }
        // What it held last time stays, the Purse tile with it, at full strength and tappable.
        await expect(coin).toBeVisible();
        await expect(coin).toBeEnabled();
        await checked(page, `71-${tablet ? 'C1-catching-up-tablet' : 'P3-catching-up-375'}-${scheme}`);
        await pill.click();
        await expect(page.getByText(SAY)).toBeVisible();
        if (!tablet) await expect(page.locator('.player__pane > .catching-up-say--flow:first-child')).toBeVisible();
        await expect(coin).toBeVisible();
        await checked(page, `71-${tablet ? 'C2-catching-up-tapped-tablet' : 'P3t-catching-up-tapped-375'}-${scheme}`);
        // A tap elsewhere closes it.
        await page.locator('.player__pane').click({ position: { x: 4, y: 4 } });
        await expect(page.getByText(SAY)).toHaveCount(0);
      });

      test(`${tablet ? 'D1' : 'P4'}: no answer, the Error line over the Player tab's content`, async ({ page }) => {
        await open(page, size.width, size.height, scheme);
        await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        await readsFromNow(page, 'none');
        await expect(page.getByRole('alert').filter({ hasText: 'The server didn’t answer.' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
        await expect(page.getByText(/Check your connection/)).toHaveCount(0);
        if (tablet) await lineAcross(page, 'The server didn’t answer.');
        await checked(page, `71-${tablet ? 'D1-no-answer-with-content-tablet' : 'P4-no-answer-375'}-${scheme}`);
      });

      test('D2: no answer with nothing read yet, the line alone', async ({ page }) => {
        await open(page, size.width, size.height, scheme, 'none');
        await expect(page.getByRole('alert').filter({ hasText: 'The server didn’t answer.' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Vitals' })).toBeHidden();
        if (tablet) await lineAcross(page, 'The server didn’t answer.');
        await checked(page, `71-D2-no-answer-nothing-yet-${tablet ? 'tablet' : '375'}-${scheme}`);
      });

      test('D3: offline, the words as built', async ({ page }) => {
        await open(page, size.width, size.height, scheme, 'offline');
        await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t open this character. Check your connection and try again.' })).toBeVisible();
        await expect(page.getByText('The server didn’t answer.')).toHaveCount(0);
        if (tablet) await lineAcross(page, 'Couldn’t open this character.');
        await checked(page, `71-D3-offline-words-kept-${tablet ? 'tablet' : '375'}-${scheme}`);
      });

      test(`${tablet ? 'E2' : 'P6'}: refused, the emptied screen`, async ({ page }) => {
        await open(page, size.width, size.height, scheme);
        await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
        await readsFromNow(page, 'refuse');
        const line = page.getByText('You can no longer see this.');
        await expect(line).toBeVisible();
        await expect(line).toBeFocused();
        await expect(page.getByRole('button', { name: 'See your campaigns' })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
        await expect(page.locator('.top-row__title')).toHaveCount(0);
        await expect(page.getByText(/Drowned Marches|Wren of the Lantern Wardens/)).toHaveCount(0);
        await checked(page, `71-${tablet ? 'E2-campaign-gone-tablet' : 'P6-campaign-gone-375'}-${scheme}`);
      });
    });
  }
}

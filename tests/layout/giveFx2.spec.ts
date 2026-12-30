// A hoard's box and Treasure here (fixes loop FX2, #656; fxl-1; since #1671 the box is the door, in place of the piece's
// Give), on the layout page's wreck with `sf8=sent` (src/testing/layoutHarness.tsx): the Strongbox and the Crate with
// nothing sent, the Bronze ring sent to Wren. In a real browser on a tablet held sideways (1180 × 820), the PC (1440) and
// a phone (375), light and dark. Test pictures under test-results/layout-screens/fx2-*.png. Purposes, in plain words:
//   One door: a box opens Treasure here (#1672), with something left or sent; a sent thing's line there opens where it
//        went.
//   Focus: the sent ring's list opened from its box, "Take it back", then closed: focus is on the box, not the page.
//   Messy (`fx2=messy`): a hoard with a 44-letter name: its words wrap inside the box, beside its eye, and nothing
//        overflows, a phone included.
// (Gone with the card's old rows, #1671: Give's place 8 px from the eye, and the arrow back once all is sent.)
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', frame: '67-2A', width: 1180, height: 820 },
  { name: 'PC', frame: '67-10', width: 1440, height: 900 },
  { name: 'phone', frame: '67-11B', width: 375, height: 812 },
] as const;
const LONG = 'Strongbox of the Drowned Wardens of Saltwick';

const door = (page: Page, name: string) => page.getByRole('button', { name: `Open the treasure: ${name}`, exact: true });

async function open(page: Page, scheme: 'light' | 'dark', messy = false) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&sf8=sent${messy ? '&fx2=messy' : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  // The sent ring's box says so once the sends are read (#2383).
  await expect(door(page, 'Bronze ring, given')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, frame: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/fx2-${frame}-${width}-${scheme}.png`, fullPage: true });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a hoard's box (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: a tap on a hoard's box opens Treasure here (#1672), and so does a sent one's; the sent thing's line there
      // opens where it went.
      test('the box opens Treasure here; so does a sent one, with where the thing went', async ({ page }) => {
        await open(page, scheme);
        expect(await accessibilityProblems(page)).toEqual([]);
        await door(page, 'Strongbox').click();
        await expect(page.getByRole('button', { name: 'Send all to party stash' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await door(page, 'Bronze ring, given').click();
        await page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: /^Bronze ring/ }).click();
        await expect(page.getByRole('button', { name: 'Take it back' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `${size.frame}-sent-sheet`, size.width, scheme);
      });

      // Purpose (the 24 Nov pick, "focus back on the piece"): the sent ring's list opened from its box, "Take it back",
      // then the list closed: focus lands on the box that opened it, not on the page.
      test('Take it back, then close: focus is on the box', async ({ page }) => {
        await open(page, scheme);
        await door(page, 'Bronze ring, given').focus();
        await page.keyboard.press('Enter');
        await page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: /^Bronze ring/ }).click();
        await page.getByRole('button', { name: 'Take it back' }).click();
        await expect(page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: 'Give bronze ring' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(door(page, 'Bronze ring')).toBeFocused();
      });

      // Purpose: messy, a 44-letter hoard name and a count of 999: the box holds every word, left of its eye, and its
      // sheet reads the count whole.
      test('a long name stays whole in its box, beside its eye', async ({ page }) => {
        await open(page, scheme, true);
        await door(page, LONG).scrollIntoViewIfNeeded();
        // The shaded box: the row's words, with the eye outside it.
        const box = page.locator('.book-rows__box > .book-rows__words').filter({ hasText: LONG });
        const m = await box.evaluate((el) => ({
          right: el.getBoundingClientRect().right,
          eye: el.closest('.book-rows__row')!.querySelector('.eye-toggle')!.getBoundingClientRect().left,
          cut: el.scrollWidth > el.clientWidth + 1,
        }));
        expect(m.cut).toBe(false);
        expect(m.right).toBeLessThanOrEqual(m.eye);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `${size.frame}-messy`, size.width, scheme);
        await door(page, LONG).click();
        await expect(page.getByRole('button', { name: 'Give 999 iron nail' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

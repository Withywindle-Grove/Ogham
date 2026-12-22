// Give on a Treasure piece (fixes loop FX2, #656; fxl-1; page 67, frames 67-2 A, 67-10 and 67-11 B, approved
// 2026-12-05), on the layout page's wreck with `sf8=sent` (src/testing/layoutHarness.tsx): the Strongbox (a hoard,
// nothing sent) and the Crate (lamp oil ×8) carry Give, and the Bronze ring, sent to Wren, has its arrow back. In a real
// browser on a tablet held sideways (1180 × 820), the PC (1440) and a phone (375), light and dark. Test pictures under
// test-results/layout-screens/fx2-*.png, to be set beside the frames. Purposes, in plain words:
//   67-2 A, 67-10, 67-11 B. A Treasure piece with something left to give carries Give (the Stacked button, the open
//        palm) where its arrow stood: 44 px or more both ways, 8 px from the eye; its words are no button. A sent piece
//        has its arrow back, named for it. A tap on Give opens Treasure here (#1672).
//   Focus: the sent piece's sheet opened from its arrow, "Take it back", then closed: focus lands on Give, not the page.
//   Messy (`fx2=messy`): a hoard with a 44-letter name beside its Give: its words wrap, the button keeps its size, and
//        nothing overflows, a phone included.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', frame: '67-2A', width: 1180, height: 820 },
  { name: 'PC', frame: '67-10', width: 1440, height: 900 },
  { name: 'phone', frame: '67-11B', width: 375, height: 812 },
] as const;
const LONG = 'Strongbox of the Drowned Wardens of Saltwick';

async function open(page: Page, scheme: 'light' | 'dark', messy = false) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&sf8=sent${messy ? '&fx2=messy' : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Bronze ring: sent. Open it' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, frame: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/fx2-${frame}-${width}-${scheme}.png`, fullPage: true });
const give = (page: Page, name: string) => page.getByRole('button', { name: `${name}: give its things` });

/** The Give button's size, and the gap from its right edge to its row's eye. */
async function measure(button: Locator) {
  return button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const eye = el.closest('li')!.querySelector('.place-page__eye')!.getBoundingClientRect();
    return { width: box.width, height: box.height, gap: Math.round((eye.left - box.right) * 10) / 10 };
  });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Give on a Treasure piece (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 67-2 A, 67-10, 67-11 B, Give in the arrow's place on each piece with something left, 44 px or more
      // both ways and 8 px from the eye; the sent piece's arrow is back; the words are no button.
      test('Give stands where the arrow stood, 8 px from the eye', async ({ page }) => {
        await open(page, scheme);
        for (const name of ['Strongbox', 'Crate']) {
          const button = give(page, name);
          await expect(button).toBeVisible();
          await expect(button).toHaveText('Give');
          const row = page.locator('.place-page__piece').filter({ has: button });
          await expect(row.locator('.place-page__opens')).toHaveCount(0);
          await expect(row.locator('button.place-page__piece-words')).toHaveCount(0);
          const m = await measure(button);
          expect(m.width).toBeGreaterThanOrEqual(44);
          expect(m.height).toBeGreaterThanOrEqual(44);
          expect(m.gap).toBe(8);
        }
        await expect(give(page, 'Bronze ring')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await give(page, 'Strongbox').scrollIntoViewIfNeeded();
        await shot(page, size.frame, size.width, scheme);
      });

      // Purpose: a tap on Give opens Treasure here (#1672), and so does the sent piece's arrow; its line there opens where
      // the thing went.
      test('Give opens Treasure here; so does the arrow, with where the thing went', async ({ page }) => {
        await open(page, scheme);
        await give(page, 'Strongbox').click();
        await expect(page.getByRole('button', { name: 'Send all to party stash' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await page.getByRole('button', { name: 'Bronze ring: sent. Open it' }).click();
        await page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: /^Bronze ring/ }).click();
        await expect(page.getByRole('button', { name: 'Take it back' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `${size.frame}-sent-sheet`, size.width, scheme);
      });

      // Purpose (the 24 Nov pick, "focus back on the piece"): a sent piece's sheet opened from its arrow, "Take it back",
      // then the sheet closed: the arrow that opened it has gone, Give is back in its place, and focus lands on Give,
      // not on the page.
      test('Take it back, then close: focus is on Give', async ({ page }) => {
        await open(page, scheme);
        await page.getByRole('button', { name: 'Bronze ring: sent. Open it' }).focus();
        await page.keyboard.press('Enter');
        await page.getByRole('dialog', { name: 'Treasure here' }).getByRole('button', { name: /^Bronze ring/ }).click();
        await page.getByRole('button', { name: 'Take it back' }).click();
        await expect(give(page, 'Bronze ring')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Bronze ring: sent. Open it' })).toHaveCount(0);
        await expect(give(page, 'Bronze ring')).toBeFocused();
      });

      // Purpose: messy, a 44-letter hoard name beside its Give: the words wrap, the button keeps its size and its 8 px.
      test('a long name wraps beside Give', async ({ page }) => {
        await open(page, scheme, true);
        const button = give(page, LONG);
        await button.scrollIntoViewIfNeeded();
        const m = await measure(button);
        expect(m.width).toBeGreaterThanOrEqual(44);
        expect(m.height).toBeGreaterThanOrEqual(44);
        expect(m.gap).toBe(8);
        await expect(button).toHaveText('Give');
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `${size.frame}-messy`, size.width, scheme);
        await button.click();
        await expect(page.getByRole('button', { name: 'Give 999 iron nail' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

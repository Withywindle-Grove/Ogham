// The Scene's quick fixes, batch B, the place card (docs/plans/dec-scene-quickfix.md, Q6 and Q7), as #1671 leaves them, in
// a real browser on the layout page's invented harbour (`?placePage=spot`, the jetty). What it checks, in plain words:
//   * Q6 (F18): the whole book text shows on the card, its list and boxed aside included, with no book button and no book
//     mode (scene-build SB3);
//   * Q7 (F20 c, F21 b; `&ids=1`): a box names the pack's item, creature and character, never their ids; one that names an
//     id no pack has keeps the book's words and, tapped, says why it opens nothing; a long name wraps whole;
//   * nothing scrolls sideways and axe finds no serious problem, on a phone and a tablet, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openJetty(page: Page, query: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows')).toBeVisible();
}

const IDS = /reed-silver-arrows|reed-lantern-pole|reed-bog-lurker|reed-npc-oswy|reed-no-such-thing/;
for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the place card's words and names (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the whole text is on the card at once, its list and boxed aside included, and nothing switches it.
      test('the whole book text, with no book mode', async ({ page }) => {
        await openJetty(page, '&bare=1');
        const words = page.locator('.book-rows');
        await expect(words.getByRole('listitem')).toHaveCount(3);
        await expect(words.getByText('If the party asks the ferrymen about the ring.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'From the book', exact: true })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: an item, a creature and a character read by name in their boxes; an unknown id shows only the book's
      // words, and its tap says why; a long name wraps whole; no id is on the page.
      test('names, never ids', async ({ page }) => {
        await openJetty(page, '&ids=1');
        for (const name of ['Open Silver-tipped arrows', 'Start the encounter: Bog lurker', 'Open Oswy the ferryman']) await expect(page.getByRole('button', { name })).toBeVisible();
        const long = page.locator('.book-rows__box').filter({ hasText: 'Lantern Warden’s hooked pole of the drowned customs house, with its spare wick' });
        await expect(long).toHaveCount(1);
        expect(await long.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        expect(await page.locator('body').innerText()).not.toMatch(IDS);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.getByRole('button', { name: /^Open A pouch of something that clinks/ }).click();
        await expect(page.getByRole('status').getByText('That isn’t in your packs.')).toBeVisible();
        expect(await page.locator('body').innerText()).not.toMatch(IDS);
      });
    });
  }
}

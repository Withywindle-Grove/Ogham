// The Scene's quick fixes, batch B, the place card (docs/plans/dec-scene-quickfix.md, Q6 and Q7), in a real browser on
// the layout page's invented harbour (`?placePage=spot`, the jetty). What it checks, in plain words:
//   * Q6 (F17; the fold became the book button in pp93-1, 93-16): the GM's book button carries no crossed eye and no
//     "never sent" name; it is one target at least 44 px tall, up and pressed;
//   * Q6 (F18): in book mode the whole text shows, its list and boxed aside included;
//   * Q7 (F20 c, F21 b; `&ids=1`): the GM's small line on a piece names the pack's item, creature and character, never
//     their ids; an unknown id is left out; a long name wraps whole;
//   * nothing scrolls sideways and axe finds no serious problem, on a phone and a tablet, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// The jetty with no pieces (`&bare=1`), so book mode keeps the book's words (fx3-10; a place with pieces drops them).
async function openJetty(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&bare=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'From the book', exact: true })).toBeVisible();
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the book button (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the book button has no crossed eye and keeps its 44 px target, up and pressed, and pressed it shows the
      // whole text with its list and boxed aside; the page passes the layout and accessibility checks.
      test('no crossed eye; a 44 px target; the whole text in book mode', async ({ page }) => {
        await openJetty(page);
        const button = page.getByRole('button', { name: 'From the book', exact: true });
        await expect(button.getByLabel(/never sent/)).toHaveCount(0);
        await expect(button.locator('.icon')).toHaveCount(1);
        for (const state of ['up', 'pressed'] as const) {
          if (state === 'pressed') await button.click();
          const b = (await button.boundingBox())!;
          expect(b.height).toBeGreaterThanOrEqual(44);
          expect(b.width).toBeGreaterThanOrEqual(44);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        }
        const text = page.getByRole('region', { name: 'From the book', exact: true });
        await expect(text.getByRole('listitem').first()).toBeVisible();
        await expect(text.getByText('If the party asks the ferrymen about the ring.')).toBeVisible();
      });
    });
  }
}

// Q7 (F20 c, F21 b): the GM's small line on a piece names the pack's entries as a person would, never their ids.
const IDS = /reed-silver-arrows|reed-lantern-pole|reed-bog-lurker|reed-npc-oswy|reed-no-such-thing/;
for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's small line names things (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: an item beside a value, an item alone, a creature with its count and a character read by name, each
      // on its own detail row since sf-6b (#205), a value kept in the small line; an unknown id says it isn't in your
      // packs; a long name wraps whole; no id is on the page; the page passes the checks.
      test('names, never ids', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&ids=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByText('Value stays yours (40 herons).')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Silver-tipped arrows: read it' })).toBeVisible();
        const long = page.locator('.book-detail__name', { hasText: /^Lantern Warden’s hooked pole of the drowned customs house, with its spare wick$/ });
        await expect(long).toBeVisible();
        await expect(page.getByRole('button', { name: 'Bog lurker: read it' })).toContainText('Bog lurker ×6');
        await expect(page.getByRole('button', { name: 'Oswy the ferryman: read it' })).toBeVisible();
        await expect(page.getByText('Value stays yours (3 sp).')).toBeVisible();
        await expect(page.getByText('Not in your packs: a thing')).toBeVisible();
        expect(await page.locator('body').innerText()).not.toMatch(IDS);
        // The long name wraps, never cut: its box shows all of it.
        expect(await long.evaluate((el) => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow !== 'ellipsis')).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// The Scene after a failed read or save (#1958; no frame: failed states of approved screens, in words the app has), in a
// real browser on the layout page's invented harbour and character, at 1180 and 375 px, light and dark. What it checks,
// in plain words:
//   * Notes closed before their save fails: the toast says whose notes weren't saved, with Try again of 44 px, whole and
//     inside the screen; the GM's on a place, and a player's;
//   * written somewhere else since: the same words, and no Try again;
//   * the marks of a player's notices can't be read: no tile stands over the card, and no gap is left for one;
//   * a chance the pack writes as "5-6" stands so in the party's figures, inside its column;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { rulesTile } from './gmTiles.ts';
import { openTab } from './playerTabs.ts';

const HARBOUR = /The Drowned Marches of the Lantern Coast/;

async function open(page: Page, query: string, campaign: RegExp) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: campaign }).click();
}

/** The GM's Notes on the harbour, typed on and closed at once. */
async function gmNotesClosed(page: Page, notes: 'fail' | 'elsewhere') {
  await open(page, `as=gm&session=running&placePage=spot&map=added&party=six&caller=1&notes=${notes}`, HARBOUR);
  await page.locator('.scene-page__tiles').getByRole('button', { name: /^Caller: / }).click();
  await page.locator('.scene-page__tiles').getByRole('button', { name: 'Notes' }).click();
  await typedAndClosed(page);
}

/** A player's Notes, typed on and closed at once. */
async function playerNotesClosed(page: Page, notes: 'fail' | 'elsewhere') {
  await open(page, `as=player&placePage=spots&session=running&notes=${notes}`, HARBOUR);
  await openTab(page, 'Scene');
  await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await typedAndClosed(page);
}

async function typedAndClosed(page: Page) {
  const sheet = page.getByRole('dialog', { name: 'Notes' });
  await sheet.getByRole('textbox').fill('The ferryman lied about the ledger.');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveCount(0);
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene after a failed read or save (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      /** Its picture, then the checks every state passes. */
      const checked = async (page: Page, name: string) => {
        await page.evaluate(() => document.fonts.ready);
        await waitForSettled(page, name);
        await page.screenshot({ path: `test-results/layout-screens/1958-${name}-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };
      /** The toast stands whole inside the screen, held there while it is looked at. */
      const toastWith = async (page: Page, words: RegExp) => {
        const toast = page.locator('.toast');
        await expect(toast).toContainText(words);
        await toast.hover({ position: { x: 4, y: 4 } });
        const box = (await toast.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
        return toast;
      };

      // Purpose: the GM who closed the page hears that it is not kept, and can try again from where they are.
      test.fails('the GM’s Notes on a place, closed before the save fails', async ({ page }) => {
        await gmNotesClosed(page, 'fail');
        const toast = await toastWith(page, /Notes on .+ weren't saved/);
        const again = (await toast.getByRole('button', { name: 'Try again' }).boundingBox())!;
        expect(again.height).toBeGreaterThanOrEqual(44);
        await checked(page, 'gm-notes-unsaved');
      });

      // Purpose: with the notes written somewhere else since, no Try again that could only fail.
      test.fails('the GM’s Notes, written somewhere else since', async ({ page }) => {
        await gmNotesClosed(page, 'elsewhere');
        const toast = await toastWith(page, /Notes on .+ weren't saved/);
        await expect(toast.getByRole('button')).toHaveCount(0);
        await checked(page, 'gm-notes-changed');
      });

      // Purpose: the player's Notes had the same fault, and say it the same way.
      test.fails('a player’s Notes, closed before the save fails', async ({ page }) => {
        await playerNotesClosed(page, 'fail');
        const toast = await toastWith(page, /Your notes weren't saved/);
        const again = (await toast.getByRole('button', { name: 'Try again' }).boundingBox())!;
        expect(again.height).toBeGreaterThanOrEqual(44);
        await checked(page, 'player-notes-unsaved');
      });

      // Purpose: a player on a weak connection sees the place, not every notice they ever put away; no gap says that
      // something is missing over it.
      test.fails('a player’s notices whose marks can’t be read', async ({ page }) => {
        await open(page, 'as=player&p1=1&levelUp=ready&notices=unread', /The Storm Lantern Road/);
        await openTab(page, 'Scene');
        const first = page.locator('.players-page__area[data-area="card"] .players-page__tile').first();
        await expect(first).toBeVisible();
        await checked(page, 'notices-unread');
        await expect(page.locator('.notice-tile')).toHaveCount(0);
        const pageTop = (await page.locator('.players-page').boundingBox())!.y;
        const top = size.width === 375 ? page.locator('.players-page__area[data-area="top"]') : first;
        expect(Math.abs((await top.boundingBox())!.y - pageTop)).toBeLessThanOrEqual(1);
      });

      // Purpose: the faces of a run are the pack's own, and fit their column beside the others' figures.
      test.fails('a chance the pack writes as 5-6, in the party’s figures', async ({ page }) => {
        await open(page, 'as=gm&session=running&placePage=spot&map=added&caller=1&check=none&dungeon=1&party=six&region=run', HARBOUR);
        await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
        await (await rulesTile(page, 'Adventure')).click();
        const sheet = page.getByRole('dialog', { name: 'Adventure' });
        await sheet.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: 'Doors' }).click();
        const table = sheet.getByRole('table').first();
        await expect(table).toHaveAttribute('aria-busy', 'false');
        await expect(table.locator('.party-figures__faces', { hasText: /^5-6$/ })).toHaveCount(1);
        const over = await table.locator('td, th').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
        expect(over).toEqual([]);
        await checked(page, 'figures-run');
      });
    });
  }
}

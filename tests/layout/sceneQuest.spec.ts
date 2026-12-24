// The players' Quest and Adventure (scene-build SB17; #1691; page 97, 97-P10, 97-P11, 97-P12, 97-P35, approved 2026-12-21
// and 2026-12-22; the phone's 97-Q7 by Claude), in a real browser at 1180, 1024, 820, 1440 and 375 px, light and dark:
// Quest on the layout page's invented character (`&notices=1&quest=1`, =many: src/testing/layoutPlayersQuest.ts),
// Adventure on its invented harbour (`&region=1`, =messy: layoutRegion.ts). What it checks, in plain words:
//   * the two tabs share the ✕'s line, one size, each word and count whole;
//   * a hook's box is at its card's right end; the fold opens under the open hooks; a rumour's area stands over its cards;
//   * the toast's Undo and the GM's "Only Sam can archive this" stand over the sheet, where a finger reaches them;
//   * a player's own chances stand over the rule's words, every figure on one line at the right;
//   * the longest words, names and counts stay inside their card;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture, to stand beside its frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
] as const;

const box = async (at: Locator) => (await at.boundingBox())!;
const settled = async (page: Page) => {
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the sheet');
};
/** The thing under a finger at its middle is itself, so nothing lies over it. */
const onTop = (at: Locator) =>
  expect
    .poll(() =>
      at.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);

async function openQuest(page: Page, quest: '1' | 'many' | 'unread') {
  await page.goto(`/layout.html?as=player&p1=1&levelUp=ready&notices=1&quest=${quest}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Scene');
  await page.getByRole('button', { name: 'Quest', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Quest' });
  // With the ends not read, the one the GM ended stands open.
  await expect(sheet.getByRole('button', { name: quest === 'unread' ? 'Hooks, 3' : 'Hooks, 2' })).toBeVisible();
  await settled(page);
  return sheet;
}

async function openAdventure(page: Page, region: '1' | 'messy', heading: string | RegExp) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spots&session=running&region=${region}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await page.getByRole('button', { name: 'Adventure', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Adventure' });
  await sheet.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: heading }).first().click();
  await expect(sheet.getByRole('article')).toBeVisible();
  await settled(page);
  return sheet;
}

for (const size of SIZES) {
  const phone = size.width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Quest and Adventure (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const checked = async (page: Page, sheet: Locator, name: string) => {
        await page.screenshot({ path: `test-results/layout-screens/${name}-${size.width}-${scheme}.png` });
        expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      };

      // Purpose (97-P10, 97-Q7): the tabs on the ✕'s line, then the open hooks, each with its box at the right, then the fold.
      test('Quest: the hooks', async ({ page }) => {
        const sheet = await openQuest(page, '1');
        const [hooks, rumours, close] = await Promise.all([sheet.getByRole('button', { name: 'Hooks, 2' }), sheet.getByRole('button', { name: 'Rumours, 14' }), sheet.getByRole('button', { name: 'Close' })].map(box));
        expect(Math.abs(hooks!.width - rumours!.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(hooks!.y - rumours!.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(hooks!.y + hooks!.height / 2 - (close!.y + close!.height / 2))).toBeLessThanOrEqual(6);
        expect(close!.x).toBeGreaterThanOrEqual(rumours!.x + rumours!.width);
        for (const card of await allOf(sheet.locator('.quest-card'), { atLeast: 2 })) {
          const [edge, archive, words] = await Promise.all([card, card.locator('.quest-card__archive'), card.locator('.notice-words').first()].map(box));
          expect(archive!.width).toBeGreaterThanOrEqual(44);
          expect(archive!.x + archive!.width).toBeLessThanOrEqual(edge!.x + edge!.width);
          expect(edge!.x + edge!.width - (archive!.x + archive!.width)).toBeLessThanOrEqual(24);
          expect(words!.y).toBeGreaterThanOrEqual(archive!.y + archive!.height - 12);
        }
        const fold = sheet.getByRole('button', { name: 'Archived and ended, 3' });
        expect((await box(fold)).y).toBeGreaterThanOrEqual((await box(sheet.locator('.quest-card').last())).y);
        await checked(page, sheet, '97-P10-quest-hooks');
      });

      // Purpose (97-P11; #2055): a heading over each area's rumours, the newest area open, each card with its own place; the
      // next and the older ones folded.
      test('Quest: the rumours', async ({ page }) => {
        const sheet = await openQuest(page, '1');
        await sheet.getByRole('button', { name: 'Rumours, 14' }).click();
        await expect(sheet.locator('.quest-sheet__place')).toHaveText(['Saltwick, newest first', 'Saltwick Island', 'Older places']);
        await expect(sheet.locator('.quest-card .notice-origin')).toHaveText(['The Tarred Door, Day 4', 'The jetty, Day 3']);
        await settled(page);
        await checked(page, sheet, '97-P11-quest-rumours');
      });

      // Purpose (97-P12; 97-P35): the player's own chances over the rule's words, one row an action, the figures at one right edge.
      test('Adventure: the player’s own chances', async ({ page }) => {
        const sheet = await openAdventure(page, '1', 'Doors');
        const own = sheet.getByRole('region', { name: /chances$/ });
        await expect(own.getByRole('listitem')).toHaveCount(3);
        await expect(sheet.getByRole('table')).toHaveCount(0);
        await expect(sheet.getByText('What listens')).toHaveCount(0);
        const ends = await Promise.all((await allOf(own.locator('.own-chances__figure, .own-chances__cannot'), { atLeast: 3 })).map(async (f) => box(f)));
        for (const end of ends) expect(Math.abs(end.x + end.width - (ends[0]!.x + ends[0]!.width))).toBeLessThanOrEqual(1);
        const [chances, words] = await Promise.all([own, sheet.locator('.rule-text__p, .rule-text p').first()].map(box));
        expect(words!.y).toBeGreaterThanOrEqual(chances!.y + chances!.height);
        await checked(page, sheet, '97-P35-own-chances');
      });

      // Purpose (97-P12): a rule with no action shows its words alone, beside the headings; on a phone its page alone.
      test('Adventure: a rule alone', async ({ page }) => {
        const sheet = await openAdventure(page, '1', 'Marching order');
        await expect(sheet.getByRole('region', { name: /chances$/ })).toHaveCount(0);
        await expect(sheet.getByRole('navigation', { name: 'Contents' })).toHaveCount(phone ? 0 : 1);
        await checked(page, sheet, '97-P12-adventure');
      });
    });
  }
}

for (const size of [SIZES[0], SIZES[4]]) {
  test.describe(`Quest and Adventure, their other states (${size.width} px, light)`, () => {
    test.use({ viewport: size, colorScheme: 'light', reducedMotion: 'reduce' });
    const clean = async (page: Page, sheet: Locator, name: string) => {
      await page.screenshot({ path: `test-results/layout-screens/1691-${name}-${size.width}-light.png` });
      expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    };

    // Purpose (messy data): the longest words, giver and place stay inside their card, folded cards too, "Ended" whole.
    test('the longest words, and the fold open', async ({ page }) => {
      const sheet = await openQuest(page, 'many');
      await sheet.getByRole('button', { name: 'Archived and ended, 3' }).click();
      await expect(sheet.locator('.quest-card')).toHaveCount(5);
      for (const card of await allOf(sheet.locator('.quest-card'), { atLeast: 5 })) expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await clean(page, sheet, 'quest-many');
      await sheet.getByRole('button', { name: 'Rumours, 14' }).click();
      await sheet.getByRole('button', { name: '9 rumours' }).click();
      await sheet.getByRole('button', { name: '3 places, 3 rumours' }).click();
      await expect(sheet.locator('.quest-card')).toHaveCount(14);
      await settled(page);
      await clean(page, sheet, 'quest-rumours-open');
      // The foot of the fold: a place that the player may not know, and an area whose place they may not.
      await sheet.getByText('The priest buys candles by the crate.').scrollIntoViewIfNeeded();
      await expect(sheet.getByRole('heading', { name: 'The Reed Fens' })).toBeInViewport();
      await expect(sheet.getByRole('heading', { name: 'Place not known' })).toBeInViewport();
      await clean(page, sheet, 'quest-place-not-known');
    });

    // Purpose (the empty state): each tab says in words that nothing was given.
    test('nothing given yet', async ({ page }) => {
      await page.goto('/layout.html?as=player&p1=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: 'Quest', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'Quest' });
      await expect(sheet.getByText('No hooks yet.')).toBeVisible();
      await settled(page);
      await clean(page, sheet, 'quest-none');
      await sheet.getByRole('button', { name: 'Rumours, 0' }).click();
      await expect(sheet.getByText('No rumours yet.')).toBeVisible();
      await clean(page, sheet, 'quest-no-rumours');
    });

    // Purpose (the error state): a part that was not read is said over what stands; with every hook put by, "No open hooks."
    test('a part not read, and no open hooks', async ({ page }) => {
      const sheet = await openQuest(page, 'unread');
      await expect(sheet.getByText('Couldn’t read all of it. Close this and open it again.')).toBeVisible();
      await clean(page, sheet, 'quest-unread');
      const read = await openQuest(page, '1');
      await read.locator('.quest-card__archive').first().click();
      await expect(read.locator('.quest-card')).toHaveCount(1);
      await read.locator('.quest-card__archive').first().click();
      await expect(read.getByText('No open hooks.')).toBeVisible();
      await clean(page, read, 'quest-none-open');
    });

    // Purpose (hard rule 10; a pop-up opened from inside a sheet keeps its own form): in the GM's view of the player the
    // archive's tap says whose it is, over the sheet; "Got it" goes back to it.
    test('the GM’s view: whose the archive is, over the sheet', async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=1&notices=1&quest=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Players');
      await page.getByRole('button', { name: 'View Brannoch Fenward’s sheet' }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: 'Quest', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'Quest' });
      await sheet.locator('.quest-card__archive').first().click();
      const why = page.getByRole('dialog', { name: 'Only Sam can archive this' });
      await onTop(why);
      await settled(page);
      await clean(page, why, 'quest-gm-view-why');
      await why.getByRole('button', { name: 'Got it' }).click();
      await expect(why).toHaveCount(0);
      await expect(sheet.locator('.quest-card')).toHaveCount(2);
    });

    // Purpose (Undo over confirm): the toast stands over the sheet, and its Undo answers a tap there.
    test('an archive’s Undo is over the sheet', async ({ page }) => {
      const sheet = await openQuest(page, '1');
      await sheet.locator('.quest-card__archive').first().click();
      await expect(sheet.locator('.quest-card')).toHaveCount(1);
      const undo = page.getByRole('button', { name: 'Undo' });
      await onTop(undo);
      await clean(page, sheet, 'quest-archived');
      await undo.click();
      await expect(sheet.locator('.quest-card')).toHaveCount(2);
    });

    // Purpose (messy data): a very long rule, a very long action and "999" keep every figure whole beside its name.
    test('the longest rule and action', async ({ page }) => {
      const sheet = await openAdventure(page, 'messy', /^The drowned customs house/);
      const own = sheet.getByRole('region', { name: /chances$/ });
      await expect(own).toBeVisible();
      for (const row of await allOf(own.getByRole('listitem'), { atLeast: 3 })) expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await clean(page, sheet, 'own-chances-messy');
    });
  });
}

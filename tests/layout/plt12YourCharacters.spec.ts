// Switching characters (PLT12, #1847; page 99, 99-P30, P31, G4 and, on a phone, 99-Q18, H2, approved 2026-12-22), in a
// real browser on the app's own screens (src/testing/layoutSwitches.ts). What it checks, in plain words:
//   1. Your characters, from ⋯: a row a character, the one played marked "Playing now", the others with Play, all the
//      buttons ending on one line; a request that waits says so beside Take back, on a phone under the name.
//   2. The GM's note: the line, then Yes and No of one width, beside the words; on a phone under them; no ✕.
//   3. What each side is told: the player's toasts, the GM's toast with Undo.
//   4. Long names, levels 0 and 999, nine characters, two notes and larger text: nothing cut, no sideways scroll, every
//      tap 44 px, axe clean. Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;
const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1847-${name}.png` });
const clean = async (page: Page) => {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
};
const inside = (part: { x: number; y: number; width: number; height: number }, edge: typeof part) => {
  expect(part.x).toBeGreaterThanOrEqual(edge.x - 0.5);
  expect(part.x + part.width).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  expect(part.y).toBeGreaterThanOrEqual(edge.y - 0.5);
  expect(part.y + part.height).toBeLessThanOrEqual(edge.y + edge.height + 0.5);
};

async function openPlayer(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&new=player&p1=1&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  // The first open on a cold dev server can take more than the usual 5 s.
  await expect(page.locator('.player-page .score-row').first()).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}
async function openSheet(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Character options' }).click();
  await page.locator('.more-menu__panel').getByRole('button', { name: 'Your characters' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your characters' });
  await expect(sheet).toBeVisible();
  await waitForSettled(page, 'Your characters');
  return sheet;
}
const rowOf = (sheet: Locator, name: string) => sheet.getByRole('listitem').filter({ hasText: name });

/** Every part inside its row, and every button's right edge on one line. */
async function rowsHold(sheet: Locator, atLeast: number) {
  const ends: number[] = [];
  for (const row of await allOf(sheet.getByRole('listitem'), { atLeast })) {
    const edge = await box(row);
    for (const part of await allOf(row.locator(':scope > *'), { atLeast: 3 })) inside(await box(part), edge);
    const button = row.getByRole('button');
    if (await button.count()) {
      const b = await box(button);
      expect(b.height).toBeGreaterThanOrEqual(43.5);
      ends.push(b.x + b.width);
    }
  }
  for (const end of ends) expect(Math.abs(end - ends[0]!)).toBeLessThanOrEqual(1);
}

async function openGm(page: Page, query: string) {
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}
const tiles = (page: Page) => page.locator('.players-notices .notice-tile--gm');

/** The words, Yes and No inside the tile, Yes and No of one width: beside the words, or on a phone under them at the right. */
async function noteDrawn(tile: Locator, phone: boolean) {
  const [edge, words, yes, no] = await Promise.all([tile, tile.locator('.notice-tile__title'), tile.getByRole('button', { name: /^Yes: / }), tile.getByRole('button', { name: /^No: / })].map(box));
  for (const part of [words!, yes!, no!]) inside(part, edge!);
  expect(words!.y - edge!.y).toBeGreaterThanOrEqual(8);
  expect(yes!.height).toBeGreaterThanOrEqual(43.5);
  expect(Math.abs(yes!.width - no!.width)).toBeLessThanOrEqual(1);
  expect(no!.x).toBeGreaterThanOrEqual(yes!.x + yes!.width + 8);
  if (phone) expect(yes!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
  else {
    expect(yes!.x).toBeGreaterThanOrEqual(words!.x + words!.width - 0.5);
    expect(Math.abs(middle(yes!) - middle(words!))).toBeLessThanOrEqual(3);
  }
  await expect(tile.getByRole('button', { name: /^Close/ })).toHaveCount(0);
}

for (const width of [1440, 1180, 1024, 820, 375] as const) {
  const phone = width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${width}-${scheme}`;
    test.describe(`switching characters (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: phone ? 812 : width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (99-P30): the frame's three rows, the one played first and with no button.
      test('99-P30: Your characters', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=1');
        const sheet = await openSheet(page);
        await expect(sheet.getByRole('listitem')).toHaveCount(3);
        await expect(sheet.getByRole('listitem').first()).toContainText(/Brannoch Fenward.*Lantern Warden, level 3.*Playing now/);
        await expect(sheet.getByRole('button', { name: /^Play / })).toHaveCount(2);
        await rowsHold(sheet, 3);
        await shot(page, `99-P30-${at}`);
        await clean(page);
      });

      // Purpose 1 (99-P31, 99-Q18): Play asks; the row waits, with Take back, and the present character stays.
      test('99-P31, 99-Q18: a request waits', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=1');
        const sheet = await openSheet(page);
        await sheet.getByRole('button', { name: 'Play Wren' }).click();
        const row = rowOf(sheet, 'Wren');
        await expect(row).toContainText('Waits for the GM');
        await expect(sheet.getByRole('listitem').first()).toContainText('Playing now');
        await rowsHold(sheet, 3);
        const [name, waits, back] = await Promise.all([row.locator('.your-characters__who'), row.getByRole('status'), row.getByRole('button', { name: 'Take back: Wren' })].map(box));
        expect(Math.abs(middle(waits!) - middle(back!))).toBeLessThanOrEqual(2);
        if (phone) expect(waits!.y).toBeGreaterThanOrEqual(name!.y + name!.height);
        else expect(Math.abs(middle(waits!) - middle(name!))).toBeLessThanOrEqual(2);
        await shot(page, `${phone ? '99-Q18' : '99-P31'}-${at}`);
        await clean(page);
      });

      // Purpose 4: messy data: nine characters, a name of 48 letters that waits at level 999, one word of 30, level 0.
      test('long names, 0 and 999, nine characters', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=messy');
        const sheet = await openSheet(page);
        await expect(sheet.getByRole('listitem')).toHaveCount(9);
        await expect(rowOf(sheet, 'Old Hesper')).toContainText('Level 0');
        await rowsHold(sheet, 9);
        await shot(page, `messy-${at}`);
        await clean(page);
      });

      // Purpose 2 (99-G4, 99-H2): the note as drawn, above the place's card.
      test('99-G4, 99-H2: the GM’s note', async ({ page }) => {
        await openGm(page, 'asks=1');
        await expect(tiles(page)).toHaveCount(1);
        await expect(tiles(page)).toHaveAccessibleName('Wren of the Lantern Wardens’s player asks to play Moss.');
        await noteDrawn(tiles(page), phone);
        expect((await box(tiles(page))).y).toBeLessThan((await box(page.locator('.place-page__name'))).y);
        await shot(page, `${phone ? '99-H2' : '99-G4'}-${at}`);
        await clean(page);
      });

      // Purpose 4: two requests, very long names, and a player who plays nobody.
      test('the GM’s notes with long names', async ({ page }) => {
        await openGm(page, 'asks=long');
        await expect(tiles(page)).toHaveCount(2);
        await noteDrawn(tiles(page).first(), phone);
        await noteDrawn(tiles(page).last(), phone);
        await shot(page, `gm-long-${at}`);
        await clean(page);
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  const phone = width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${width}-${scheme}`;
    test.describe(`switching characters, the other states (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: phone ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const asGm = (page: Page, act: string, yes?: boolean) => page.evaluate(([name, value]) => (window as unknown as Record<string, (v?: unknown) => Promise<void>>)[name as string]!(value), [act, yes] as const);

      // Purpose 3: the GM's Yes: one toast, and the tab is the new character's.
      test('the player is told of a Yes', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=waiting');
        await asGm(page, '__gmAnswers', true);
        await expect(page.locator('.toast')).toContainText('Your GM said yes. You now play Wren.');
        await shot(page, `player-yes-${at}`);
        await clean(page);
      });

      // Purpose 3 (acceptance 6): the character asked for is archived, and the player is told.
      test('the player is told that the request has ended', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=waiting');
        await asGm(page, '__gmArchivesAsked');
        await expect(page.locator('.toast')).toContainText('Wren was archived. Your request has ended.');
        await shot(page, `player-ended-${at}`);
        await clean(page);
      });

      // Purpose 1: a refused Play says why, from its own button, inside the screen.
      test('a refused Play says why', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=dead');
        const sheet = await openSheet(page);
        await sheet.getByRole('button', { name: 'Play Old Hesper' }).click();
        await expect(page.getByText('That character is dead.')).toBeInViewport({ ratio: 1 });
        await shot(page, `refused-${at}`);
        await clean(page);
      });

      // Purpose 1: the built page, under ≡, says the same of the character that waits.
      test('the built page says who waits', async ({ page }) => {
        await openPlayer(page, 'away=1&switch=waiting');
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await page.getByRole('button', { name: 'Your characters' }).click();
        await expect(page.locator('.character-card').filter({ hasText: 'Wren' })).toContainText('Waits for the GM, level 2');
        await shot(page, `page-waits-${at}`);
        await clean(page);
      });

      // Purpose 3: the GM's answer, in the toast, with Undo; the note is gone.
      test('the GM answers', async ({ page }) => {
        await openGm(page, 'asks=1');
        await tiles(page).getByRole('button', { name: /^Yes: / }).click();
        await expect(page.locator('.toast')).toContainText('Wren of the Lantern Wardens’s player now plays Moss.');
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(tiles(page)).toHaveCount(0);
        await shot(page, `gm-yes-${at}`);
        await clean(page);
      });

      // Purpose 4: larger text, on both sides.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPlayer(page, 'away=1&switch=waiting');
        await rowsHold(await openSheet(page), 3);
        await shot(page, `larger-${at}`);
        await clean(page);
        await openGm(page, 'asks=1');
        await noteDrawn(tiles(page), phone);
        await shot(page, `gm-larger-${at}`);
        await clean(page);
      });
    });
  }
}

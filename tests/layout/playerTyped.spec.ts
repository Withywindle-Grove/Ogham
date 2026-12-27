// Figures typed in Edit, on the sheet (#1846; docs/specs/player-tab.md, PLT11; page 99, 99-P35 and Q21, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=…&parts=…`, layoutPlayerPage.ts), at five
// widths, in light and dark. What it checks, in plain words:
//   1. The typed save's tile has its figure and "setting 11" under it, muted, no taller than its neighbours.
//   2. Its pop-up says "Typed in Edit" and, quieter under it, the class and level with the setting's figure.
//   3. A typed skill's page and the full sheet's typed title say the same, each saved as a picture.
//   4. Long names, 0 and 999, and larger text: nothing cut, no sideways scroll, targets of 44 px, axe clean.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('button', { name: /^Mire \d+, setting \d+: where it comes from$/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });
const mire = (page: Page) => page.getByRole('button', { name: /^Mire \d+, setting/ });
/** The tile in the middle of the screen, clear of a phone's tab bar. */
const toMire = (page: Page) => mire(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));

async function clean(page: Page, dialog?: string) {
  if (dialog) await waitForSettled(page, dialog);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The rows as they stand: their words, whether anything spills, and the quiet one's colour against the first's. */
const rowsOf = (page: Page, dialog: string | RegExp) =>
  page
    .getByRole('dialog', { name: dialog })
    .locator('.breakdown__row')
    .evaluateAll((rows) => rows.map((r) => ({ words: [...r.children].map((c) => c.textContent), spills: r.scrollWidth > r.clientWidth + 1, colour: getComputedStyle(r).color })));

async function skillPage(page: Page, skill: string, phone: boolean) {
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Skills', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Skills' });
  await expect(book).toBeVisible();
  if (phone || !(await book.getByRole('heading', { name: skill }).isVisible())) await book.getByRole('button', { name: skill, exact: true }).click();
  await expect(book.locator('.breakdown__row')).toHaveCount(2);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 700;

    test.describe(`figures typed in Edit (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: the tile and its pop-up, as the frame draws them.
      test('99-P35: the typed save’s tile, and what it opens', async ({ page }) => {
        await openPage(page, 'new=player&p1=1&away=1&parts=1');
        await toMire(page);
        await expect(mire(page)).toContainText('setting 11');
        const tiles = await page.locator('.save-tiles > .stat-tile').evaluateAll((all) => all.map((t) => ({ y: Math.round(t.getBoundingClientRect().y), height: Math.round(t.getBoundingClientRect().height) })));
        for (const t of tiles.filter((t) => t.y === tiles[0]!.y)) expect(t.height).toBe(tiles[0]!.height);
        await shot(page, `player-typed-99-P35-tile-${at}`);
        await clean(page);
        await mire(page).click();
        await waitForSettled(page, 'Mire');
        await shot(page, `player-typed-99-P35-${at}`);
        const [typed, given] = await rowsOf(page, 'Mire');
        expect([typed!.words, given!.words]).toEqual([['Typed in Edit', '9'], ['Lantern Warden, level 3', '11']]);
        expect(given!.colour).not.toBe(typed!.colour);
        await clean(page, 'Mire');
      });

      // Purpose 3: the skill's page in its book.
      test('the typed skill’s page', async ({ page }) => {
        await openPage(page, 'new=player&p1=1&away=1&parts=1');
        await skillPage(page, 'Hark', phone);
        await shot(page, `player-typed-skill-${at}`);
        expect((await rowsOf(page, 'Skills'))[0]!.words).toEqual(['Typed in Edit', '50%']);
        await clean(page, 'Skills');
      });

      // Purpose 3, 4: the title is words, so it wraps in the pop-up; here a long one with an unbroken word.
      // The full sheet has a page of its own up to a tablet held upright.
      for (const flag of size.width <= 820 ? (['1', 'messy'] as const) : [])
        test(`the typed title on the full sheet, ${flag === '1' ? 'as usual' : 'long'}`, async ({ page }) => {
          await openPage(page, `p1=1&parts=${flag}`);
          await openFullSheetFromMenu(page);
          await page.getByRole('button', { name: /^Title .*how it's worked out$/ }).click();
          await waitForSettled(page, 'Title');
          await shot(page, `player-typed-title-${flag}-${at}`);
          const rows = await rowsOf(page, 'Title');
          expect(rows[1]!.words).toEqual(['Lantern Warden, level 3', 'Warden']);
          expect(rows.map((r) => r.spills)).toEqual([false, false]);
          await clean(page, 'Title');
          // The same sheet's skill, in the pack's own form.
          await page.keyboard.press('Escape');
          await page.getByRole('region', { name: 'Skills' }).getByRole('button', { name: /^Hark/ }).click();
          await waitForSettled(page, 'Hark');
          await shot(page, `player-typed-skill-sheet-${flag}-${at}`);
          expect((await rowsOf(page, 'Hark')).map((r) => r.words[0])).toEqual(['Typed in Edit', 'Your setting']);
          await clean(page, 'Hark');
        });

      // Purpose 4: 999 on the tile, a skill at 0, and the app's larger text.
      for (const larger of [false, true])
        test(`long names, 0 and 999${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          const name = larger ? 'larger' : 'messy';
          await openPage(page, 'new=player&p1=messy&parts=messy');
          await expect(mire(page)).toContainText('999');
          await toMire(page);
          await shot(page, `player-typed-tile-${name}-${at}`);
          await clean(page);
          await mire(page).click();
          await waitForSettled(page, 'Mire');
          await shot(page, `player-typed-save-${name}-${at}`);
          expect((await rowsOf(page, 'Mire')).map((r) => r.spills)).toEqual([false, false]);
          await clean(page, 'Mire');
          await page.keyboard.press('Escape');
          await skillPage(page, 'Hark', phone);
          await shot(page, `player-typed-skill-${name}-${at}`);
          await clean(page, 'Skills');
        });
    });
  }
}

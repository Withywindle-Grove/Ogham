// LU13 (#1090; the level-up loop, Seam 4; page 86, docs/design/mockups/december/86-foes-xp-and-last-share-out.html,
// approved 2026-12-11, option A): in a real browser on the layout page's invented harbour and P1 character.
// What it checks, in plain words:
//   * Foes' XP (86-A1 to A4, P1): on the GM's encounter card after a run (`&encounter=after&foesXp=1`), Done opens the
//     pop-up: the foes' book table (Foe, How many, XP), the stepper at the card's count, the pack's words in italic and
//     their page, No XP and the accent Add 70 XP on one row; Add closes the card and the toast reads "Added 70 XP to
//     party XP." with Undo; with messy data (`foesXp=messy`) a dice count with its quiet line, 999 of a 45-letter foe,
//     a seven-digit sum and a foe with no XP fit with nothing cut off;
//   * Last share-out (86-C1 to C4, P2, P3): under Party XP in the level block (`&partyXp=1&lastShare=1`) the row
//     "Last share-out, +77" with "Day 14, in Brindle" under it; alone while Party XP is 0 (86-C2); a tap opens
//     where-from (86-C3); with messy data (86-C4) a seven-digit share and a long day and place fit;
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
// It saves pictures in test-results/layout-screens for sitting C to set beside page 86's frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openScene(page: Page, foes: '1' | 'messy') {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running&encounter=after&foesXp=${foes}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.locator('.waiting-encounter__results')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function openPlayer(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&p1=1&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`LU13 foes' XP and Last share-out (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (name: string) => `test-results/layout-screens/${name}-${size.width}-${scheme}.png`;

      // Purpose (86-A1, A2, P1; lu-34; #1330): after a run Done opens Foes' XP: the table, the count, the pack's words,
      // their page behind ⓘ, No XP and the one accent Add 70 XP as one button group, on one row (8 px apart) or, where
      // their words don't fit, its list (B19), 44 px each; the screen passes the layout and accessibility checks.
      test("Done opens Foes' XP", async ({ page }) => {
        await openScene(page, '1');
        const card = page.locator('.waiting-encounter');
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-A1-card-after-run') });
        await card.getByRole('button', { name: 'Done' }).click();
        const pop = page.getByRole('dialog', { name: 'Foes’ XP' });
        await expect(pop).toBeVisible();
        const table = pop.getByRole('table', { name: 'Foes’ XP' });
        await expect(table.getByRole('row')).toHaveCount(2);
        await expect(pop.getByRole('textbox', { name: 'How many Bog lurker' })).toHaveValue('2');
        await expect(pop.getByText('35 each')).toBeVisible();
        await expect(pop.locator('.foes-xp__rule')).toHaveCSS('font-style', 'italic');
        await expect(pop.getByRole('button', { name: /p\. 31/ })).toBeVisible();
        const noXp = pop.getByRole('button', { name: 'No XP' });
        const add = pop.getByRole('button', { name: 'Add 70 XP' });
        await expect(add).toHaveClass(/button-primary/);
        expect(await page.locator('.dialog .button-primary').count()).toBe(1);
        const [a, b] = [await noXp.boundingBox(), await add.boundingBox()];
        expect(a!.height).toBeGreaterThanOrEqual(44);
        expect(b!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: shot('86-A2-foes-xp') });
        // One group (la-4): one row, their middles level, 8 px apart; where the words don't fit their halves (a phone),
        // the group's list, one under the other in reading order (B19).
        if (await page.locator('.foes-xp__foot .button-group--list').count()) {
          expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height + 7.5);
        } else {
          expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(2);
          expect(b!.x).toBeGreaterThanOrEqual(a!.x + a!.width + 7.5);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-A3; lu-35): Add closes the card and says what it added, with Undo.
      test('Add closes the card with its toast', async ({ page }) => {
        await openScene(page, '1');
        await page.locator('.waiting-encounter').getByRole('button', { name: 'Done' }).click();
        await page.getByRole('dialog', { name: 'Foes’ XP' }).getByRole('button', { name: 'Add 70 XP' }).click();
        const toast = page.locator('.toast').filter({ hasText: 'Added 70 XP to party XP.' });
        await expect(toast).toBeVisible();
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(page.locator('.waiting-encounter')).toHaveCount(0);
        await page.screenshot({ path: shot('86-A3-added-toast') });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (86-A4; lu-36): a dice count opens at its average with its quiet line; 999 of a 45-letter foe and the
      // seven-digit sum read whole; a foe with no XP says so and counts 0; nothing is cut off.
      test("Foes' XP with messy data", async ({ page }) => {
        await openScene(page, 'messy');
        await page.locator('.waiting-encounter').getByRole('button', { name: 'Done' }).click();
        const pop = page.getByRole('dialog', { name: 'Foes’ XP' });
        await expect(pop.getByText('Average of 1d4. Set it to how many.')).toBeVisible();
        await expect(pop.getByText('Bartholomew Reedwater-Finch of the Lower Fens')).toBeVisible();
        await expect(pop.getByText('1,248,750')).toBeVisible();
        await expect(pop.getByText('No XP in the pack', { exact: true })).toBeVisible();
        await expect(pop.getByRole('button', { name: 'Add 1,248,820 XP' })).toBeVisible();
        // Nothing cut off: the table's own box never scrolls sideways, even at 375 px.
        await page.screenshot({ path: shot('86-A4-foes-xp-messy') });
        const box = pop.locator('.book-table__box');
        expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C1, P2; lu-37): under Party XP, "Last share-out, +77" with its day and place, 44 px, its chevron.
      test('the Last share-out row under Party XP', async ({ page }) => {
        await openPlayer(page, 'partyXp=1&lastShare=1');
        const level = page.locator('.player-level');
        const party = level.getByRole('button', { name: 'Party XP 55: open the sources' });
        const row = level.getByRole('button', { name: 'Last share-out, plus 77: where it came from' });
        await expect(row).toContainText('Last share-out, +77');
        await expect(row).toContainText('Day 14, in Brindle');
        await expect(row.locator('.list-row__chevron')).toHaveCount(1);
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect((await row.boundingBox())!.y).toBeGreaterThan((await party.boundingBox())!.y);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-C1-last-share-out-row') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C2, C3, P3): with Party XP at 0 the row stands alone; its tap opens where-from.
      test('Last share-out alone, and where-from', async ({ page }) => {
        await openPlayer(page, 'lastShare=1');
        const level = page.locator('.player-level');
        await expect(level.getByRole('button', { name: /^Party XP/ })).toHaveCount(0);
        const row = level.getByRole('button', { name: 'Last share-out, plus 77: where it came from' });
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-C2-only-last-share-out') });
        await row.click();
        const pop = page.getByRole('dialog', { name: /’s? 77 XP$/ });
        await expect(pop.getByRole('table', { name: /share$/ })).toBeVisible();
        await page.screenshot({ path: shot('86-C3-where-from') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (86-C4): a seven-digit share and a long day and place fit the row with nothing cut off.
      test('Last share-out with messy data', async ({ page }) => {
        await openPlayer(page, 'partyXp=messy&lastShare=messy');
        const row = page.locator('.player-level').getByRole('button', { name: 'Last share-out, plus 1,248,820: where it came from' });
        await expect(row).toContainText('3 Reedmonth, spring, in Brindle-under-the-Long-Reed-Marches');
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: shot('86-C4-messy') });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

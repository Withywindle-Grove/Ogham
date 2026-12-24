// A rule's table in Adventure, which the pack names beside the rule's words (#1947; page 97, frame 97-G69, approved
// 2026-12-22; the phone's by Claude), in a real browser on the layout page's invented harbour (`&region=1`), at 1180,
// 1024, 820, 1440 and 375 px, light and dark. What it checks, in plain words:
//   * the table stands under the rule's words and over the line that says where they stand, titled with its name;
//   * a table of nine columns scrolls in its own box where it does not fit: nothing scrolls the page or the sheet
//     sideways, and no figure breaks in two;
//   * the keyboard reaches that box, and scrolls it, only where the table does not fit (#1952);
//   * no text is under 14 px, and axe finds no serious problem;
//   * the setting's rules on a pursuit (#1679, `&pursuit=1`) are a heading of their own, last of the setting's and not
//     marked "Only you": each part under its heading, its chance table under its words.
// Each test saves its picture.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { rulesTile } from './gmTiles.ts';

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a rule's own table (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: the wide table is under its rule's words, whole, and only its own box ever scrolls sideways; that box is a
      // stop for the keyboard while the table does not fit it, and no longer (#1952).
      test('Getting lost: the table under the words', async ({ page }) => {
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&caller=1&check=none&dungeon=1&region=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await (await rulesTile(page, 'Adventure')).click();
        const sheet = page.getByRole('dialog', { name: 'Adventure' });
        await sheet.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: 'Getting lost' }).click();
        const table = sheet.getByRole('table', { name: 'Where the marsh leads' });
        await expect(table).toBeVisible({ timeout: 3000 });
        await expect(table.locator('thead th')).toHaveCount(9);
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
        });
        const [words, wrap, source] = await Promise.all([sheet.locator('.rule-text__p').first(), sheet.locator('.rule-text__table-wrap'), sheet.locator('.rule-reader__source')].map(async (l) => (await l.boundingBox())!));
        expect(wrap!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
        expect(source!.y).toBeGreaterThanOrEqual(wrap!.y + wrap!.height);
        // Each figure on one line: its text's own box is one line high.
        const tall = await table.locator('tbody td').evaluateAll((cells) =>
          cells.flatMap((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell.firstChild!);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1 ? [cell.textContent] : [];
          }),
        );
        expect(tall).toEqual([]);
        expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `test-results/layout-screens/rule-table-97-G69-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        // The nine columns are wider than their box at every width: the keyboard reaches it, and the right arrow scrolls it.
        const box = sheet.locator('.rule-text__table-wrap');
        const stop = sheet.getByRole('region', { name: 'Where the marsh leads' });
        await expect(stop).toHaveCount(1);
        await stop.focus();
        await page.keyboard.press('ArrowRight');
        await expect.poll(() => box.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
        // With two columns it fits, and the box is no stop any more.
        await table.evaluate((el) => el.querySelectorAll('tr').forEach((row) => [...row.children].slice(2).forEach((cell) => cell.remove())));
        await expect(stop).toHaveCount(0);
        expect(await box.getAttribute('tabindex')).toBeNull();
      });

      // Purpose (#1679): the pursuit's page has every part in order, its chance table between its words and the next part.
      test('Pursuit: each part, its chance table under its words', async ({ page }) => {
        await page.goto('/layout.html?as=gm&session=running&placePage=spot&region=1&pursuit=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await (await rulesTile(page, 'Adventure')).click();
        const sheet = page.getByRole('dialog', { name: 'Adventure' });
        const heading = sheet.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: 'Pursuit' });
        await expect(heading).toHaveText('Pursuit');
        await heading.click();
        const table = sheet.getByRole('table', { name: 'Chance to row away' });
        await expect(table).toBeVisible({ timeout: 3000 });
        await page.evaluate(() => document.fonts.ready);
        const [words, chances, next] = await Promise.all([sheet.getByText(/^Whoever rows harder/), table, sheet.getByRole('heading', { name: 'In the reeds' })].map(async (l) => (await l.boundingBox())!));
        expect(chances!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
        expect(next!.y).toBeGreaterThanOrEqual(chances!.y + chances!.height);
        await expect(sheet.getByText(/p\. 15$/)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/rule-pursuit-97-G69-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Memorise (specs/magic-tab.md, MGT8, #2138; page 104, frames 104-C1, C4 and C5, approved 2026-12-23, and Q6, the phone,
// 2026-12-24), in the app: layout.html's ?magic=1&embers=arcane&magicTab=1&levels=…, the Magic tab, then Memorise. At
// 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The first row is one line: the search, the rule book, the ✕; no title and no foot.
//   2. The tiles share the strip in equal parts: two side by side, six in one row, on a phone three in a row; the chosen
//      one has the selected look.
//   3. A chosen spell has − N + in one box and another its plus alone, every plus in one column; the pluses of a full
//      level are grey.
//   4. − frees a place, + fills it, and the row stays where it is (104-C4, C5).
//   5. Nine levels, 999 places, a name of 80 letters and one word of 56 fit, with larger text at 375 px too.
//   6. A reversible spell's two ways stand under its name.
//   7. With every book lost the strip stands over nothing.
//   8. A long list scrolls under the first row, which stays in view.
//   Each: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2138-*), beside the approved frames. Pray: pray-104.spec.ts.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';
import { boxOf, openLevels, shot, SIZES, sound, strip, tilesOf } from './spellLevels.ts';

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const phone = size.width < 700;
    const at = `${size.width}-${scheme}`;

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1, 2, 3. two full levels (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Memorise', 'levels=two');
        await expect(sheet.getByRole('heading')).toHaveCount(0);
        const middles = await Promise.all(
          [sheet.getByRole('searchbox'), sheet.getByRole('button', { name: 'Memorising rules' }), sheet.getByRole('button', { name: 'Close' })].map(async (part) => {
            const box = await boxOf(part);
            return box.y + box.height / 2;
          }),
        );
        expect(Math.max(...middles) - Math.min(...middles), 'the first row is one line').toBeLessThanOrEqual(1);
        await strip(sheet, 2, 2);
        const [one, two] = await tilesOf(sheet, 2);
        const groundOf = (tile: Locator) => tile.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(await groundOf(one!)).not.toBe(await groundOf(two!));
        // One column of pluses, chosen or not; all grey, as the level is full.
        const pluses = await allOf(sheet.getByRole('button', { name: /^More / }), { atLeast: 3 });
        // By their right edges: a round + alone is 48 px wide, the pill's + 56 px (105-4, #2323).
        const rights = await Promise.all(pluses.map((plus) => boxOf(plus).then((box) => box.x + box.width)));
        expect(Math.max(...rights) - Math.min(...rights), 'the pluses stand in one column').toBeLessThanOrEqual(1);
        const inkOf = (part: Locator) => part.evaluate((el) => getComputedStyle(el).color);
        const minus = await inkOf(sheet.getByRole('button', { name: 'Less Hush' }));
        for (const plus of pluses) expect(await inkOf(plus), 'the plus is grey').not.toBe(minus);
        await expect(sheet.getByRole('button', { name: 'Less Reed wall' })).toHaveCount(0);
        await sound(page, sheet);
        await shot(page, `C1-two-levels-${at}`);
      });

      test(`2, 4. six levels: − frees a place, + fills it (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Memorise', 'levels=six');
        await strip(sheet, 6, phone ? 3 : 6);
        await sound(page, sheet);
        await shot(page, `C4-a-free-place-${at}`);
        const order = () => sheet.getByRole('listitem').getByRole('group').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
        const before = await order();
        await sheet.getByRole('button', { name: 'More Reed wall' }).click();
        await expect(sheet.getByRole('button', { name: 'Level 1, 4 of 4 chosen' })).toBeVisible();
        expect(await order()).toEqual(before);
        await sound(page, sheet);
        await shot(page, `C5-filled-${at}`);
        await sheet.getByRole('button', { name: 'Less Hush' }).click();
        await expect(sheet.getByRole('button', { name: 'Level 1, 3 of 4 chosen' })).toBeVisible();
      });

      test(`5. nine levels, 999 and long names (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Memorise', 'levels=messy');
        await strip(sheet, 9, phone ? 3 : 5);
        await expect(sheet.getByRole('button', { name: 'Level 1, 998 of 999 chosen' })).toBeVisible();
        await sound(page, sheet);
        await shot(page, `messy-${at}`);
        await sheet.getByRole('searchbox').fill('e');
        await sound(page, sheet);
        await shot(page, `search-${at}`);
      });

      test(`6. a reversible spell's two ways (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Memorise', 'memorise=1');
        const words = await boxOf(sheet.getByRole('button', { name: /^Mire grip,/ }));
        const ways = await boxOf(sheet.getByRole('group', { name: 'Memorise Mire grip as' }));
        expect(ways.y, 'the ways stand under the name').toBeGreaterThanOrEqual(words.y + words.height - 1);
        await sound(page, sheet);
        await shot(page, `two-ways-${at}`);
      });

      test(`7. every book lost (${at})`, async ({ page }) => {
        const sheet = await openLevels(page, scheme, 'Memorise', 'books=lost&both=1');
        await expect(sheet.getByRole('listitem')).toHaveCount(0);
        await sound(page, sheet);
        await shot(page, `every-book-lost-${at}`);
      });
    });
  }
}

test.describe('larger text at 375 px', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const scheme of ['light', 'dark'] as const) {
    test(`5. the levels, the counters and long names (${scheme})`, async ({ page }) => {
      const sheet = await openLevels(page, scheme, 'Memorise', 'levels=messy', true);
      await sound(page, sheet);
      await shot(page, `larger-messy-375-${scheme}`);
    });
  }
});

for (const { width, height } of SIZES.filter((s) => s.width === 1180 || s.width === 375)) {
  test.describe(`a long list at ${width} px`, () => {
    test.use({ viewport: { width, height } });

    test(`8. forty spells scroll under the first row (${width})`, async ({ page }) => {
      const sheet = await openLevels(page, 'light', 'Memorise', 'books=many');
      const search = sheet.getByRole('searchbox');
      const top = (await boxOf(search)).y;
      await sheet.getByRole('listitem').last().scrollIntoViewIfNeeded();
      await expect(sheet.getByRole('listitem').last()).toBeInViewport();
      expect(Math.abs((await boxOf(search)).y - top), 'the first row stays').toBeLessThanOrEqual(1);
      await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
      await sound(page, sheet);
    });
  });
}

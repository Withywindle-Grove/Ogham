// Start expedition's Where, the tree of places (#2503; the drawing `place-tree`, approved 2026-12-29; the type word, A,
// 2027-01-02), in a real browser. The sheet's own checks: startExpedition.spec.ts (#1695). On the layout page's quay with
// `?places=marches`: the isle's two Areas, an Area with a long name and thirteen places, and a region pack whose
// Thornwater has 45 hexes. What it checks, in plain words:
//   * it opens on the Area of the place last visited, its path in the first row and Recently visited under it;
//   * each row says what its place is, at the row's end on a tablet and under the name on a phone, and the words of one
//     level end on one line down;
//   * a long Area name wraps in its row and as a heading, and its thirteen places come in number order, one with none last;
//   * opened again, the level of the place picked is open and its row is on screen, past the first forty too;
//   * New place with no name typed: Set place stays a button and says why; closing that leaves the step, nothing picked;
//   * every row is a 44 px tap; nothing scrolls sideways and axe finds no serious problem, in light and dark.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { intoPlace, openDepartWhere, startSheet } from './depart.ts';

const LONG = 'The Drowned Harbour and the Wrecks of the Outer Bar';

for (const [width, height] of [[375, 667], [1180, 820]] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Where at Start expedition (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: the level it opens on, World, a long Area, and the type words' place on a row.
      test('the levels, and what each place is', async ({ page }) => {
        test.setTimeout(90_000); // three pictures and three axe runs
        const picker = await openDepartWhere(page, 'marches');
        const shoot = async (name: string) => {
          for (const row of await allOf(picker.locator('.place-row'), { atLeast: 1 })) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          await page.screenshot({ path: `test-results/layout-screens/where-${name}-${width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        };
        const level = (name: string) => picker.getByRole('region', { name, exact: true });
        await expect(level('The Drowned Harbour')).toBeVisible();
        await expect(picker.getByRole('navigation').getByRole('button')).toHaveText(['World', 'Saltwick Island']);
        await expect(level('Recently visited').getByRole('button')).toHaveText('2. The Wreck Location, The Drowned Harbour');
        await shoot('opens');

        await intoPlace(picker);
        await expect(level('World').locator('.place-row__name')).toHaveText(['Saltwick Island', LONG, 'The Reed Marches']);
        await expect(level('World').locator('.place-row__kind')).toHaveText(['Region', 'Area', 'Region']);
        const ends = await level('World')
          .locator('.place-row__words')
          .evaluateAll((all) =>
            all.map((words) => {
              const of = (part: string) => {
                const range = document.createRange();
                range.selectNodeContents(words.querySelector(part)!.firstChild!);
                return range.getBoundingClientRect();
              };
              const [name, kind] = [of('.place-row__name'), of('.place-row__kind')];
              return { under: kind.top >= name.bottom - 1, left: Math.round(kind.left - name.left), right: Math.round(kind.right) };
            }),
          );
        expect(ends.map((one) => one.under)).toEqual(ends.map(() => width === 375));
        if (width === 375) expect(ends.map((one) => one.left)).toEqual(ends.map(() => 0));
        else for (const one of ends) expect(Math.abs(one.right - ends[0]!.right)).toBeLessThanOrEqual(1);
        await shoot('world');

        await intoPlace(picker, LONG);
        const words = ['The Anchorage', 'The Jetty', 'The Wreck', 'The Breakwater', 'The Customs Shed', 'The Sea Cave', 'The Sluice', 'The Net Loft', 'The Chain Tower', 'The Salt Pans', 'The Sea Gate', 'The Outer Mole', 'The Old Mooring'];
        await expect(level(LONG).locator('.place-row__name')).toHaveText(words);
        await expect(level(LONG).locator('.place-row__number')).toHaveText([...words.slice(0, 12).map((_, n) => String(n)), '']);
        await shoot('long');
      });

      // Purpose (the audit's finding 1): opened again, the picked place's level is open, its row ticked and on screen, past
      // the first forty rows too.
      test('the picked place, ticked and in view', async ({ page }) => {
        const picker = await openDepartWhere(page, 'marches');
        await intoPlace(picker, 'The Reed Marches', 'Thornwater');
        await expect(picker.locator('.place-row__kind').nth(1)).toHaveText('Hex');
        await picker.getByRole('button', { name: 'Show 5 more hexes, by map number' }).click();
        await picker.getByRole('button', { name: '1044 Thornwater reach 45 Hex' }).click();
        await startSheet(page).getByRole('button', { name: 'Where: 1044. Thornwater reach 45' }).click();
        const again = page.getByRole('dialog', { name: /Where\?$/ });
        await expect(again.getByRole('region', { name: 'Thornwater', exact: true }).getByRole('button', { name: '1044 Thornwater reach 45 Hex', pressed: true })).toBeInViewport();
        await expect(again.getByRole('button', { name: /^Show \d+ more/ })).toHaveCount(0);
        // More stands under the ticked row, in view or cut: the list never ends just under it.
        const [list, ticked] = [(await again.locator('.place-list').boundingBox())!, (await again.locator('.place-row--picked').boundingBox())!];
        expect(list.y + list.height - (ticked.y + ticked.height)).toBeGreaterThanOrEqual(24);
        await page.screenshot({ path: `test-results/layout-screens/where-again-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (the audit's finding 3; hard rule 10): with no name typed, Set place says why and picks nothing.
      test('Set place with no name says why', async ({ page }) => {
        const picker = await openDepartWhere(page, 'isle');
        await picker.getByRole('button', { name: 'New place' }).click();
        await picker.getByRole('button', { name: 'Set place' }).click();
        const why = page.getByRole('dialog', { name: "Can't set the place" });
        await expect(why.getByText('Type a name first.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/where-new-empty-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(why).toHaveCount(0);
        await expect(picker.getByRole('textbox', { name: "A place that isn't listed" })).toBeVisible();
        await picker.getByRole('button', { name: 'Back to the list' }).click();
        await picker.getByRole('button', { name: 'Close' }).click();
        await expect(startSheet(page).getByRole('button', { name: 'Where: Pick a Location' })).toBeVisible();
      });
    });
  }
}

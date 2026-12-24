// The Scene's quick fixes, batch A, the top (plan docs/plans/dec-scene-quickfix.md). Q3 (F3 a, Francis 2026-11-25:
// "'...' should be the rightmost buttons to the right of '-'"): since #1670 the menu button is in the header, at the left
// of the "!" (97-G2), with no fold mark. What it checks, in plain words, on the layout page's invented harbour
// (`?placePage=spot&session=running`):
//   * the menu button is the header's last but the "!", 44 px, and no fold mark shows;
//   * the Tab key goes from the menu button to the "!", then to the page's first tile, Caller;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark.
// Q4 (F7 a, F11 a, Francis 2026-11-25: "These buttons should be centered"; "These boxes should be centered"): fewer
// than four facts stood centred in the band's row during an expedition. Since gpp-5 (F-046, F-027; 93-18C) the GM's Scene
// draws no facts row during an expedition (the place page's tiles carry them), and the players' facts stand as the
// page's tiles (LA-T6, #902): so this checks only that neither draws the row, with two facts, one (&check=none)
// and three (outdoors, the weather due), Larger text too. The row between expeditions is sceneHeader.spec.ts's.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openExpedition(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Move on' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's top, Q3 (${size.width}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (Q3; 97-G2, #1670): during an expedition the menu button stands at the header's right, left of the "!" alone, a
      // 44 px target, and there is no fold mark.
      test('the menu button beside the "!", and no fold mark', async ({ page }) => {
        await openExpedition(page);
        const header = page.locator('.top-row').first();
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        const menu = (await header.getByRole('button', { name: 'Time options' }).boundingBox())!;
        expect(Math.min(menu.width, menu.height)).toBeGreaterThanOrEqual(44);
        const right = await header.getByRole('button').evaluateAll((all, from) => all.filter((b) => b.getBoundingClientRect().left >= from - 1).map((b) => b.getAttribute('aria-label')), menu.x + menu.width);
        expect(right).toHaveLength(1);
        expect(right[0]).toMatch(/^Urgent/);
        await page.screenshot({ path: `test-results/layout-screens/scene-quick-top-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (Q3; #1669, #1670): the Tab key goes from the menu button to the "!", then straight to the page's first tile.
      test('the Tab key goes from the menu to the "!", then the first tile', async ({ page }) => {
        await openExpedition(page);
        await page.getByRole('button', { name: 'Time options' }).focus();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: /^Urgent/ })).toBeFocused();
        // On a phone the tab bar's four tabs come between the header and the page, on every tab.
        for (let i = 0; i < (size.width === 375 ? 4 : 0); i++) await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: /^Caller: / })).toBeFocused();
      });
    });
  }
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const who of ['gm', 'player'] as const) {
      for (const text of ['standard', 'larger'] as const) {
        test.describe(`the Scene's facts, Q4 (${size.width}, ${scheme}, ${who}, ${text} text)`, () => {
          test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

          // Purpose (Q4, since gpp-5): during an expedition with two facts neither the GM's band nor the players' draws
          // the band's facts row; the players' facts stand as the page's tiles.
          test('no band facts row during an expedition', async ({ page }) => {
            if (text === 'larger') await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
            if (who === 'gm') await openExpedition(page);
            else {
              await page.goto('/layout.html?as=player&placePage=spots&session=running');
              await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
              await openTab(page, 'Scene');
              await page.evaluate(() => document.fonts.ready);
            }
            // The GM's band has no facts row during an expedition (gpp-5; 93-18C). On the players' page the facts stand
            // as the page's tiles instead (LA-T6, #902; 79-12), and playersSceneTiles.spec.ts holds the tiles.
            await expect(page.locator('.scene-facts')).toHaveCount(0);
            if (who === 'player') await expect(page.locator('.players-page').getByRole('group', { name: 'Scene facts' })).toBeVisible();
            await page.screenshot({ path: `test-results/layout-screens/scene-quick-facts-${who}-${text}-${size.width}-${scheme}.png` });
            expect(await layoutProblems(page)).toEqual([]);
            expect(await accessibilityProblems(page)).toEqual([]);
          });
        });
      }
    }
  }
}

// One and three facts (the review of #110), on the GM's Scene: &check=none leaves Light alone; outdoors with the sun's
// daylight and the weather not yet rolled gives Weather, Light and the encounter check. Since gpp-5 the band draws none.
for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const [count, flags] of [
      [1, '&check=none'],
      [3, '&outdoors=1&daylight=1&weather=due'],
    ] as const) {
      test.describe(`the Scene's facts, Q4, ${count} (${size.width}, ${scheme})`, () => {
        test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

        // Purpose (Q4, since gpp-5): with one fact, and with three, the GM's band still draws no facts row during an
        // expedition (93-18C).
        test(`with ${count === 1 ? 'one fact' : 'three facts'}, the GM's band draws no facts row`, async ({ page }) => {
          await page.goto(`/layout.html?as=gm&placePage=spot&session=running${flags}`);
          await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
          await expect(page.getByRole('button', { name: 'Move on' })).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await expect(page.locator('.scene-facts')).toHaveCount(0);
          await page.screenshot({ path: `test-results/layout-screens/scene-quick-facts-${count}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      });
    }
  }
}

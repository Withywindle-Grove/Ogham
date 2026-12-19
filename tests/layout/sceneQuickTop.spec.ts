// The Scene's quick fixes, batch A, the top (plan docs/plans/dec-scene-quickfix.md). Q3 (F3 a, Francis 2026-11-25:
// "'...' should be the rightmost buttons to the right of '-'"): during an expedition the menu button is the GM's band's
// last. Since gpp-5 (#1385; 93-18C) the band has no fold mark: it reads the quick marks, Next turn, the menu button.
// What it checks, in plain words, on the layout page's invented harbour (`?placePage=spot&session=running`):
//   * the menu button is the band's rightmost, 52 px, and no fold mark shows;
//   * the Tab key reaches Next turn, then the menu button;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark.
// Q4 (F7 a, F11 a, Francis 2026-11-25: "These buttons should be centered"; "These boxes should be centered"): fewer
// than four facts stood centred in the band's row during an expedition. Since gpp-5 (F-046, F-027; 93-18C) the GM's band
// draws no facts row during an expedition (the place page's tiles carry them), and the players' facts stand as the
// page's tiles (LA-T6, #902): so this checks only that neither band draws the row, with two facts, one (&check=none)
// and three (outdoors, the weather due), Larger text too. The row's centring between expeditions is sceneBand.spec.ts's.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

/** The band's one height for its controls (p2p-16; page 23, frame LA1). */
const BAND_CONTROL = 52;

async function openExpedition(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Next turn' })).toBeVisible();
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

      // Purpose (Q3, since gpp-5): during an expedition the menu button is the band's last button, and the band has no
      // fold mark (93-18C: nothing is left in it to fold).
      test('the menu button is last, and no fold mark', async ({ page }) => {
        await openExpedition(page);
        const band = page.locator('.scene-band').first();
        const menuButton = page.getByRole('button', { name: 'Time options' });
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        const [menu, next, whole] = await Promise.all([menuButton, page.getByRole('button', { name: 'Next turn' }), band].map(async (l) => (await l.boundingBox())!));
        expect([Math.round(menu!.width), Math.round(menu!.height)]).toEqual([BAND_CONTROL, BAND_CONTROL]);
        // The menu button the band's rightmost button, inside it, after Next turn (on a phone the band's padding stands
        // at its right, where the fold mark used to stand over it).
        const rights = await band.getByRole('button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().right));
        expect(Math.max(...rights) - (menu!.x + menu!.width)).toBeLessThan(1);
        expect(menu!.x + menu!.width).toBeLessThanOrEqual(whole!.x + whole!.width + 1);
        expect(menu!.x).toBeGreaterThan(next!.x);
        await page.screenshot({ path: `test-results/layout-screens/scene-quick-top-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (Q3, since gpp-5): the Tab key goes from Next turn straight to the menu button, with no fold mark between.
      test('the Tab key reaches the menu after Next turn', async ({ page }) => {
        await openExpedition(page);
        await page.getByRole('button', { name: 'Next turn' }).focus();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: 'Time options' })).toBeFocused();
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
            if (who === 'player') await expect(page.locator('.players-facts')).toBeVisible();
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
          // (Outdoors the band's step is "Next day".)
          await expect(page.getByRole('button', { name: /^Next (turn|day)$/ })).toBeVisible();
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

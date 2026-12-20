// Depart's grid and the end card's bonus (FX2-13, #754; fx2-24, #716; page 72 of december, frames 72-G1, 72-E2 and
// 72-P5, approved 2026-12-07), in a real browser on the layout page's invented quay (`?town=…`, its two ways and Point
// to point, with `methods=4|5` one or two more) and the shared party (`?endbonus=1`: Ash holds +4 bonus hit points
// and the long-named Wren +999, both lasting past a full rest). What it checks, in plain words:
//   1. 72-G1, P5: "Exploration method" is a grid of two equal columns, each button 44 px tall or more; at 3 methods the
//      third stands alone at the left, at 4 two rows, at 5 the grid goes on to a third row; a long name wraps inside its
//      button; the chosen one is pressed and bold.
//   2. 72-G1, P5: a Location picked under Where? fills in Point to point, and one quiet line under the grid says it is
//      the place's own way in, from the adventure; a tap by hand takes the line away.
//   3. 72-E2: after End expedition and Full rest, a character with bonus hit points has "+4 bonus" under the hit
//      points ("+999 bonus" for the messy case, inside its row).
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
//   5. On a slow machine (Chromium only, its processor slowed twenty times), Depart tapped while the party's groups
//      still load stays open, and its ways from the rules set arrive in it (nfg-depart-closes: the sheet closed in WebKit
//      on the PC when the groups arrived; before the fix this case failed 3 runs in 4 here).
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { endExpeditionAt } from './endExpedition.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

/** Opens Depart over the quay's downtime with `methods` ways in all, a pack of Locations attached; gives the sheet. */
async function openDepart(page: Page, methods: number) {
  await page.goto(`/layout.html?as=gm&town=downtime&places=isle&methods=${methods}`);
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await page.getByRole('button', { name: 'Depart' }).click();
  const sheet = page.getByRole('dialog', { name: /Depart$/ });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** Each button of the grid's box, in order, once all `methods` are drawn (the rules set can arrive after the sheet opens). */
async function boxes(page: Page, methods: number) {
  const how = page.getByRole('dialog', { name: /Depart$/ }).getByRole('group', { name: 'Exploration method' });
  await expect(how).toHaveClass(/button-row--grid/);
  // The plain fallbacks also draw 3 (Dungeon, Wilderness, Point to point), so the count alone does not say the rules set
  // has come: wait for "Market town", a way only the quay's rules set gives (`readExploration`; PR 1182 delta review).
  await expect(how.getByRole('button', { name: 'Market town' })).toBeVisible();
  const buttons = how.getByRole('button');
  await expect(buttons).toHaveCount(methods);
  return Promise.all((await buttons.all()).map(async (b) => (await b.boundingBox())!));
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Depart's grid and the end card's bonus (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: two equal columns at 3, 4 and 5 methods; an odd last one alone at the left; 44 px each.
      for (const methods of [3, 4, 5]) {
        test(`the grid at ${methods} methods`, async ({ page }) => {
          await openDepart(page, methods);
          const all = await boxes(page, methods);
          expect(all).toHaveLength(methods);
          const [left, right] = [all[0]!, all[1]!];
          // Two columns of one width, side by side.
          expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
          expect(right.x).toBeGreaterThan(left.x + left.width);
          for (const [i, box] of all.entries()) {
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(Math.abs(box.width - left.width)).toBeLessThanOrEqual(1);
            expect(Math.abs(box.x - (i % 2 === 0 ? left.x : right.x))).toBeLessThanOrEqual(1);
          }
          // Rows: ceil(n / 2), the grid going on past four.
          expect(new Set(all.map((b) => Math.round(b.y))).size).toBe(Math.ceil(methods / 2));
          // A long name wraps inside its button, never past it.
          const inside = await page.getByRole('group', { name: 'Exploration method' }).getByRole('button').evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth + 1));
          expect(inside).toBe(true);
          await page.screenshot({ path: `test-results/layout-screens/depart-grid-${methods}-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose 2 (72-G1, P5): a Location's own way, chosen and bold, says where it came from; a tap by hand does not.
      test("the line under a place's own way", async ({ page }) => {
        const sheet = await openDepart(page, 4);
        await sheet.getByRole('button', { name: 'Where?: Pick a Location' }).click();
        await page.getByRole('dialog', { name: /Where\?$/ }).getByRole('button', { name: 'The Anchorage' }).click();
        await expect(sheet.getByRole('button', { name: 'Where?: The Anchorage, The Drowned Harbour' })).toBeVisible();
        const how = sheet.getByRole('group', { name: 'Exploration method' });
        const chosen = how.getByRole('button', { name: 'Point to point' });
        await expect(chosen).toHaveAttribute('aria-pressed', 'true');
        expect(await chosen.evaluate((el) => Number(getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
        const line = sheet.locator('.depart-sheet__source');
        await expect(line).toHaveText('Point to point is The Anchorage’s own way in, from the adventure.');
        // Under the grid, inside the sheet.
        expect((await line.boundingBox())!.y).toBeGreaterThan((await how.boundingBox())!.y + (await how.boundingBox())!.height - 1);
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        const frame = size.name === 'phone' ? '72-P5-depart-375' : `72-G1-depart-grid-${size.name}`;
        await page.screenshot({ path: `test-results/layout-screens/${frame}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await how.getByRole('button', { name: 'By boat' }).click();
        await expect(line).toHaveCount(0);
      });

      // Purpose 3 (72-E2): the end card's rows say a bonus under the hit points, +999 inside its row (a row with none is
      // the unit tests', src/app/endCard.test.tsx: the harness sends two characters, both given one here).
      test("the end card's bonus", async ({ page }) => {
        await page.goto('/layout.html?as=gm&endbonus=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.getByRole('button', { name: 'Start session' }).click();
        await page.getByRole('button', { name: 'Depart' }).click();
        await departStart(page);
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: 'End expedition' }).click();
        await endExpeditionAt(page);
        await page.getByRole('button', { name: 'Full rest' }).click();
        const card = page.getByRole('region', { name: 'Expedition ended' });
        await expect(card.getByText('Rest and day abilities are back.', { exact: false })).toBeVisible();
        const rows = card.locator('.end-card__who');
        const ash = rows.filter({ hasText: /^Ash/ });
        await expect(ash.locator('.end-card__hp-bonus')).toHaveText('+4 bonus');
        const wren = rows.filter({ hasText: 'Wren of the Lantern Wardens' });
        await expect(wren.locator('.end-card__hp-bonus')).toHaveText('+999 bonus');
        // Bold, 14 px, under the hit points' words, inside its row.
        const bonus = ash.locator('.end-card__hp-bonus');
        expect(await bonus.evaluate((el) => [getComputedStyle(el).fontSize, Number(getComputedStyle(el).fontWeight) >= 700])).toEqual(['14px', true]);
        expect((await bonus.boundingBox())!.y).toBeGreaterThan((await ash.locator('.end-card__hp-words').boundingBox())!.y);
        const big = (await wren.locator('.end-card__hp-bonus').boundingBox())!;
        const row = (await wren.boundingBox())!;
        expect(big.x + big.width).toBeLessThanOrEqual(row.x + row.width + 1);
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/72-E2-end-card-bonus-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose 5: Depart opened on a slow machine stays open while the groups and the rules set arrive.
test('on a slow machine, Depart stays open while the groups and the rules set arrive', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can slow its processor');
  await page.setViewportSize({ width: 1180, height: 820 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await openDepart(page, 3);
  await boxes(page, 3);
  await expect(page.getByRole('dialog', { name: /Depart$/ })).toBeVisible();
});

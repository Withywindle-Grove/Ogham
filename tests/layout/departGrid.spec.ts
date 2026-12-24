// The end card's bonus (FX2-13, #754; page 72 of december, frame 72-E2, approved 2026-12-07), in a real browser on the
// layout page's shared party (`?endbonus=1`: Ash holds +4 bonus hit points and the long-named Wren +999, both lasting
// past a full rest), and Start expedition on a slow machine. (The grid of ways this file was named for left with the
// Depart sheet: #1695, startExpedition.spec.ts.) What it checks, in plain words:
//   1. 72-E2: after End expedition and Full rest, a character with bonus hit points has "+4 bonus" under the hit
//      points ("+999 bonus" for the messy case, inside its row).
//   2. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
//   3. On a slow machine (Chromium only, its processor slowed twenty times), Start expedition opened while the party's
//      groups still load stays open, and a place picked in it gets its way of exploring once the rules arrive
//      (nfg-depart-closes: the sheet closed in WebKit on the PC when the groups arrived).
// Named pictures go to test-results/layout-screens for sitting C.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart, openStart, startSheet } from './depart.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the end card's bonus (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (72-E2): the end card's rows say a bonus under the hit points, +999 inside its row (a row with none is
      // the unit tests', src/app/endCard.test.tsx: the harness sends two characters, both given one here).
      test("the end card's bonus", async ({ page }) => {
        await page.goto('/layout.html?as=gm&endbonus=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.getByRole('button', { name: 'Start session' }).click();
        await openStart(page);
        await departStart(page);
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: 'End expedition' }).click();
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

// Purpose 3: Start expedition opened on a slow machine stays open while the groups and the rules set arrive.
test('on a slow machine, Start expedition stays open while the groups and the rules set arrive', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can slow its processor');
  test.setTimeout(120_000); // twenty times slower: the Scene alone can take 30 s here
  await page.setViewportSize({ width: 1180, height: 820 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await page.goto('/layout.html?as=gm&town=downtime&places=isle');
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  const sheet = await openStart(page);
  await sheet.getByRole('button', { name: 'Where: Pick a Location' }).click();
  await page.getByRole('dialog', { name: /Where\?$/ }).getByRole('button', { name: '2. The Wreck', exact: true }).click();
  await expect(sheet.getByRole('group', { name: 'Way of exploring' }).getByRole('button', { name: 'Wilderness' })).toHaveAttribute('aria-pressed', 'true');
  await expect(startSheet(page)).toBeVisible();
});

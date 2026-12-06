// pp-17 (#631; spec docs/specs/player-pack-loop.md, seam 3): a cap that asks first, against page 64's frames 64-D1
// (tablet), 64-D2 (the ward's sheet) and 64-D3 (375) (docs/design/mockups/december/64-player-pack-loop-sitting-a.html,
// approved 2026-12-05), on the P1 test character's `wards` head (`layout.html?p1=wards`, src/testing/layoutCapWards.ts):
// Brannoch's Lantern wards, two at once, Mist ward on himself (the oldest) and Lamp ward on Cole
// Ashgrove-under-the-Long-Causeway (the 37-letter name). Purposes, each a test below, at 1180 × 820 and 375, light and
// dark:
//   1. 64-D1 / D3: the GM's + Status for Lamp ward asks "Whose?" (no frame; pictured for sitting C, pp-27), then "Which
//      ward ends?" (the GM's view; pictured for sitting C): the oldest first and named so; each row 44 px or more and
//      8 px apart, full width; the 37-letter name inside its row; no accent and no Got it; at 375 the sheet from the foot. A row ends that one and
//      puts the new one on: one toast with no Undo, inside the screen.
//   2. 64-D2: the ward's sheet on the player's Player tab says "Yours: 2 of 2 running (on …)." and its Source names the
//      ability.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const COLE = 'Cole Ashgrove-under-the-Long-Causeway';

/** The GM's + Status on Brannoch's card in the marching order (Scene), where the GM puts a status on (pp-25). */
async function openGmAdd(page: Page) {
  await page.goto('/layout.html?as=gm&p1=wards');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: /^Brannoch Fenward, .*Details$/ }).first().click();
  const card = page.getByRole('dialog', { name: 'Brannoch Fenward' });
  await card.getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
  await page.evaluate(() => document.fonts.ready);
  return page.getByRole('dialog', { name: 'Add a status to Brannoch Fenward' });
}

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

/** Each row at least 44 px tall, the next 8 px or more under it, and its words inside it (nothing cut or spilling). */
async function rowsFit(page: Page, selector: string) {
  const boxes = await page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      const words = [...el.querySelectorAll('span')].map((s) => s.getBoundingClientRect());
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, wide: el.scrollWidth > el.clientWidth + 1, words: words.map((w) => ({ left: w.left, right: w.right })) };
    }),
  );
  expect(boxes.length).toBeGreaterThan(0);
  boxes.forEach((b, i) => {
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.wide).toBe(false);
    for (const w of b.words) {
      expect(w.left).toBeGreaterThanOrEqual(b.left - 0.5);
      expect(w.right).toBeLessThanOrEqual(b.right + 0.5);
    }
    if (i > 0) expect(b.top - boxes[i - 1]!.bottom).toBeGreaterThanOrEqual(8);
  });
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a cap that asks first, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`64-D${size.name === 'phone' ? '3' : '1'}: "Whose?", then "Which ward ends?", the oldest first; a row ends it with one toast (${size.name}, ${scheme})`, async ({ page }) => {
        const add = await openGmAdd(page);
        await add.getByRole('button', { name: 'Add Lamp ward' }).click();
        await expect(add.getByRole('heading', { name: 'Whose?' })).toBeVisible();
        await rowsFit(page, '.cap-ask__row');
        await waitForSettled(page, 'Whose? picture');
        await page.screenshot({ path: shot(`pp17-whose-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);

        await add.getByRole('button', { name: /^Brannoch Fenward, Lantern wards: 2 of 2 running/ }).click();
        const ask = page.getByRole('dialog', { name: 'Which ward ends?' });
        await expect(ask).toBeVisible();
        await expect(ask.getByText('The oldest. 2 turns left')).toBeVisible();
        // 64-D3: on a phone, the sheet from the foot, the screen's width.
        if (size.name === 'phone') {
          await expect(ask).toHaveClass(/dialog--sheet/);
          // Once it has come up (the sheet's 200 ms rise).
          await expect.poll(async () => { const b = (await ask.boundingBox())!; return Math.round(b.y + b.height); }).toBe(size.height);
          expect((await ask.boundingBox())!.width).toBeGreaterThanOrEqual(size.width - 1);
        }
        const rows = ask.locator('.cap-ask__row');
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(0)).toHaveAccessibleName('End Mist ward on Brannoch Fenward, the oldest, 2 turns left');
        await expect(rows.nth(1)).toContainText(`Lamp ward on ${COLE}`);
        await expect(ask.locator('.button-primary')).toHaveCount(0);
        await expect(ask.getByRole('button', { name: 'Got it' })).toHaveCount(0);
        await rowsFit(page, '.cap-ask__row');
        // Full-width rows: each as wide as the list holding it.
        const list = (await ask.locator('.cap-ask__rows').boundingBox())!;
        for (const b of await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width))) expect(b).toBeGreaterThanOrEqual(list.width - 1);
        await waitForSettled(page, '64-D1 picture');
        await page.screenshot({ path: shot(`64-D${size.name === 'phone' ? '3' : '1'}-ask-which-ends-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);

        // The choice: one toast with no Undo, inside the screen; the pop-up gone.
        await rows.nth(0).click();
        const toast = page.locator('.toast');
        await expect(toast).toContainText('Mist ward ended for Brannoch Fenward.');
        await expect(toast.getByRole('button')).toHaveCount(0);
        await expect(ask).toHaveCount(0);
        const box = (await toast.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await waitForSettled(page, 'after the choice picture');
        await page.screenshot({ path: shot(`pp17-after-choice-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`64-D2: the ward's sheet says "Yours: 2 of 2 running" and on whom (${size.name}, ${scheme})`, async ({ page }) => {
        await page.goto('/layout.html?as=player&p1=wards');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.locator('.player-head .status-ring').first().click();
        const sheet = page.getByRole('dialog', { name: 'Mist ward' });
        await expect(sheet.getByText(`Yours: 2 of 2 running (on Brannoch Fenward, on ${COLE}).`)).toBeVisible();
        await expect(sheet.getByText("Brannoch Fenward's Lantern wards")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await waitForSettled(page, '64-D2 picture');
        await page.screenshot({ path: shot(`64-D2-ward-sheet-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}

// A trait's bonus hit points (pp-33, ticket #637; page 66 of december, approved 2026-12-06), in a real browser on the
// shared P1-like character (layout.html?as=player&p1=bonushp…; src/testing/layoutSaveBonuses.ts): a level 3 Lantern Warden
// who picked Bark hide (2d4 bonus hit points at level 3, until he rests) and the 48-letter gift.
// Purposes, in plain words:
//   1. 66-A1, A2: Bark hide's entry, opened from Details, has "Take bonus hit points" straight after its Counts line,
//      one plain button, 44 px tall.
//   2. 66-B1, B2, B3: its tap asks for the roll, "Roll 2d4" and the stepper at 5; with +4 held, the line that the roll
//      takes its place; on a phone the ask is the sheet from the foot.
//   3. 66-C1, C3, C4: +4 held: the band under the bar, "+4 bonus", four pips and "Bark hide, until you rest"; the figure
//      stays "11 of 16"; on a PC the pips keep their size.
//   4. 66-C2, C5: the band at 0 (none: no band) and at 999 with the 48-letter name (one block, the name wrapping inside
//      the box).
//   5. 66-D1, D3: six taps of − with +4 held: the toast's two lines, "Took 6 damage, 9 of 16" and "4 from bonus HP, 2
//      from HP", and Undo; the band gone.
//   6. 66-D4: the Hit points pop-up says "+4 bonus stays as it is."
//   8. 92-8: − at 0 says so in the pop-up from the tapped −, never the centred sheet (1180 and 375, light).
//   9. 92-8: a step past what the dice roll says so in the pop-up from the stepper, over the ask (1180, light).
//   7. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { P1_LONG_TRAIT } from '../../src/testing/layoutSaveBonuses.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openHead(page: Page, head: string, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** Bark hide's entry, opened from Details (the picks' first). */
async function openBarkHide(page: Page) {
  const details = page.getByRole('region', { name: 'Details' });
  const fold = details.getByRole('button', { name: 'Details' });
  await fold.scrollIntoViewIfNeeded();
  // Opened once on this device, it stays open on the next visit.
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  const tap = details.getByRole('button', { name: /: Bark hide.*\. Open$/ });
  await tap.scrollIntoViewIfNeeded();
  await tap.click();
  const entry = page.getByRole('dialog', { name: 'Bark hide' });
  await expect(entry).toBeVisible();
  return entry;
}

const box = (page: Page) => page.getByRole('region', { name: 'Vitals' }).getByRole('group', { name: 'Hit points' });

for (const size of SIZES) {
  const tablet = size.name === 'tablet';
  for (const scheme of SCHEMES) {
    test(`${tablet ? '66-A1' : '66-A2'}: the entry's button straight after its Counts line (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushp', size.width, size.height, scheme);
      const entry = await openBarkHide(page);
      const take = entry.getByRole('button', { name: 'Take bonus hit points' });
      await expect(take).toBeVisible();
      // Straight after the Counts line: the line, then the button's own row.
      const counts = entry.getByText(/Bonus hit points at your level \(3\): 2d4, until you rest\./);
      const [line, button] = [await counts.boundingBox(), await take.boundingBox()];
      expect(button!.y).toBeGreaterThan(line!.y);
      expect(button!.height).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${tablet ? '66-A1' : '66-A2'}-entry-take-${size.name}-${scheme}.png` });
    });

    test(`${tablet ? '66-B1, B2' : '66-B3'}: the ask for the roll, and with some left (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, tablet ? 'bonushp' : 'bonushpheld', size.width, size.height, scheme);
      const entry = await openBarkHide(page);
      await entry.getByRole('button', { name: 'Take bonus hit points' }).click();
      const ask = page.getByRole('dialog', { name: 'Take bonus hit points' });
      await expect(ask.getByText('Roll 2d4')).toBeVisible();
      await expect(ask.getByRole('button', { name: 'Take 5 bonus hit points' })).toBeVisible();
      if (!tablet) await expect(ask.getByText('You have +4 bonus left.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${tablet ? '66-B1-ask-roll' : '66-B3-ask-replaces'}-${size.name}-${scheme}.png` });
      if (!tablet) return;
      // 66-B2: the same ask with +4 left from an earlier roll.
      await openHead(page, 'bonushpheld', size.width, size.height, scheme);
      await (await openBarkHide(page)).getByRole('button', { name: 'Take bonus hit points' }).click();
      const again = page.getByRole('dialog', { name: 'Take bonus hit points' });
      await expect(again.getByText('You have +4 bonus left.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/66-B2-ask-replaces-${size.name}-${scheme}.png` });
    });

    if (scheme === 'light') {
      // Purpose 8 (92-8; review of #1337, Important 6): − at 0 says so in the pop-up from the tapped −, beside it and
      // inside the screen, never the centred sheet; its picture for sitting C, at 1180 and 375.
      test(`92-8: − at 0 says so in the pop-up from the − (${size.name}, ${scheme})`, async ({ page }) => {
        await openHead(page, 'bonushp', size.width, size.height, scheme);
        const typed = box(page).getByRole('button', { name: /^Hit points .* Type a value$/ });
        await typed.click();
        const sheet = page.getByRole('dialog', { name: 'Hit points' });
        await sheet.getByRole('spinbutton').fill('0');
        await sheet.getByRole('button', { name: 'Set' }).click();
        await expect(box(page).getByRole('button', { name: 'Hit points 0 of 16. Type a value' })).toBeVisible();
        const minus = box(page).getByRole('button', { name: 'Take 1 damage' });
        await minus.click();
        const tip = page.locator('.button-tip__words');
        await expect(tip.locator('strong')).toHaveText(/^Brannoch Fenward is at the lowest already, 0 of 16/);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        const [at, from] = [await tip.boundingBox(), await minus.boundingBox()];
        expect(at!.x).toBeGreaterThanOrEqual(0);
        expect(at!.x + at!.width).toBeLessThanOrEqual(size.width);
        expect(Math.abs(at!.y - from!.y)).toBeLessThan(size.height / 2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/92-8-hp-minus-at-0-${size.name}-${scheme}.png` });
      });
    }

    if (tablet && scheme === 'light') {
      // Purpose 9 (92-8; review of #1337, Important 6): a step past what the dice roll says so in the pop-up from the
      // stepper's button, over the ask, which stays open; its picture for sitting C.
      test(`92-8: the stepper's pop-up over the bonus ask (${size.name}, ${scheme})`, async ({ page }) => {
        await openHead(page, 'bonushp', size.width, size.height, scheme);
        await (await openBarkHide(page)).getByRole('button', { name: 'Take bonus hit points' }).click();
        const ask = page.getByRole('dialog', { name: 'Take bonus hit points' });
        const more = ask.getByRole('button', { name: 'More Roll 2d4' });
        for (let i = 0; i < 4; i += 1) await more.click();
        await expect(ask.getByRole('button', { name: 'Take 8 bonus hit points' })).toBeVisible();
        const tip = page.locator('.button-tip__words');
        await expect(tip.locator('strong')).toHaveText('2d4 rolls 2 to 8.');
        await expect(ask).toBeVisible();
        const at = await tip.boundingBox();
        expect(at!.x).toBeGreaterThanOrEqual(0);
        expect(at!.x + at!.width).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/92-8-bonus-stepper-tip-${size.name}-${scheme}.png` });
      });
    }

    test(`${tablet ? '66-C1' : '66-C4'}: the band at 4 under the bar (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushpheld', size.width, size.height, scheme);
      const band = box(page).getByRole('img', { name: '4 bonus hit points from Bark hide, until you rest' });
      await expect(band).toBeVisible();
      await expect(band.getByText('+4 bonus')).toBeVisible();
      await expect(band.locator('.hp-band__pip')).toHaveCount(4);
      await expect(box(page).getByRole('button', { name: 'Hit points 11 of 16, and 4 bonus. Type a value' })).toBeVisible();
      // Its own row, under the bar.
      const [bar, row] = [await box(page).locator('.hp-bar').boundingBox(), await band.boundingBox()];
      expect(row!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await box(page).screenshot({ path: `test-results/layout-screens/${tablet ? '66-C1' : '66-C4'}-band-4-${size.name}-${scheme}.png` });
    });

    test(`${tablet ? '66-C2' : '66-C5'}: the band at 0 and at 999 with the 48-letter name (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushp', size.width, size.height, scheme);
      await expect(box(page).locator('.hp-band')).toHaveCount(0);
      await box(page).screenshot({ path: `test-results/layout-screens/${tablet ? '66-C2' : '66-C5'}-band-0-${size.name}-${scheme}.png` });
      await openHead(page, 'bonushp999', size.width, size.height, scheme);
      const band = box(page).getByRole('img', { name: `999 bonus hit points from ${P1_LONG_TRAIT}, until you rest` });
      await expect(band.getByText('+999 bonus')).toBeVisible();
      await expect(band.locator('.hp-band__pip--whole')).toHaveCount(1);
      // The name wraps inside the box, never past it.
      const [outer, inner] = [await box(page).boundingBox(), await band.boundingBox()];
      expect(inner!.x + inner!.width).toBeLessThanOrEqual(outer!.x + outer!.width + 0.5);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await box(page).screenshot({ path: `test-results/layout-screens/${tablet ? '66-C2' : '66-C5'}-band-999-${size.name}-${scheme}.png` });
    });

    test(`${tablet ? '66-D1' : '66-D3'}: six taps cross into hit points, the split on the toast (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushpheld', size.width, size.height, scheme);
      const minus = box(page).getByRole('button', { name: 'Take 1 damage' });
      for (let i = 0; i < 6; i += 1) await minus.click();
      await expect(page.getByText('Took 6 damage, 9 of 16')).toBeVisible();
      await expect(page.getByText('4 from bonus HP, 2 from HP')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(box(page).locator('.hp-band')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${tablet ? '66-D1' : '66-D3'}-split-crosses-${size.name}-${scheme}.png` });
    });

    if (!tablet) continue;
    test(`66-D4: the Hit points pop-up says the bonus stays (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushpheld', size.width, size.height, scheme);
      await box(page).getByRole('button', { name: 'Hit points 11 of 16, and 4 bonus. Type a value' }).click();
      const pop = page.getByRole('dialog', { name: 'Hit points' });
      await expect(pop.getByText('+4 bonus stays as it is.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/66-D4-typed-leaves-bonus-${size.name}-${scheme}.png` });
    });
  }
}

for (const size of SIZES) {
  const tablet = size.name === 'tablet';
  for (const scheme of SCHEMES) {
    test(`${tablet ? '66-E1' : '66-E2'}: the GM takes them in the GM's view (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=gm&p1=bonushp');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Players');
      await page.getByRole('button', { name: /^View Brannoch.*’s sheet$/ }).click();
      await expect(page.getByRole('button', { name: '‹ Players' })).toBeVisible();
      await expect(page.locator('.player-level')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const entry = await openBarkHide(page);
      await expect(entry.getByRole('button', { name: 'Take bonus hit points' })).toBeVisible();
      if (tablet) {
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/66-E1-gm-takes-${size.name}-${scheme}.png` });
      }
      await entry.getByRole('button', { name: 'Take bonus hit points' }).click();
      await expect(page.getByRole('dialog', { name: 'Take bonus hit points' }).getByText('Roll 2d4')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      if (!tablet) await page.screenshot({ path: `test-results/layout-screens/66-E2-gm-takes-${size.name}-${scheme}.png` });
    });
  }
}

for (const scheme of SCHEMES) {
  // Circles only since #1128 (scene loop, PR 1056): no words beside a circle, so the bonus is said in the circle's label.
  test(`66-C6: the party circles say the bonus in their labels (phone, ${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/layout.html?as=gm&placePage=spot&session=running&party=five&bonus=1');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    const order = page.getByRole('list', { name: 'Marching order, front to back' });
    await expect(order).toBeVisible();
    await expect(order.getByRole('button', { name: /, and 4 bonus\b/ })).toHaveCount(1);
    await expect(order.getByRole('button', { name: /, and 999 bonus\b/ })).toHaveCount(1);
    await expect(order.getByText(/\+\d+ bonus/)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await order.screenshot({ path: `test-results/layout-screens/66-C6-circles-bonus-phone-${scheme}.png` });
  });

  test(`66-C3: the band at 4 on a PC, the pips at their size (pc, ${scheme})`, async ({ page }) => {
    await openHead(page, 'bonushpheld', 1440, 900, scheme);
    const band = box(page).getByRole('img', { name: '4 bonus hit points from Bark hide, until you rest' });
    await expect(band).toBeVisible();
    const pip = await band.locator('.hp-band__pip').first().boundingBox();
    expect(Math.round(pip!.width)).toBe(12);
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/66-C3-band-4-pc-${scheme}.png` });
  });
}

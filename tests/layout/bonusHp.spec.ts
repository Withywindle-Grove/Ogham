// A trait's temporary hit points (pp-33, ticket #637; page 66 of december, approved 2026-12-06), in a real browser on the
// shared P1-like character's new Player tab (layout.html?as=player&new=player&p1=bonushp…;
// src/testing/layoutSaveBonuses.ts): a level 3 Lantern Warden who picked Bark hide (2d4 temporary hit points at level 3,
// until he rests) and the 48-letter gift.
// Purposes, in plain words:
//   1. 66-A1, A2: Bark hide's page, opened from the Abilities book, has "Take temporary hit points" straight after its Counts line,
//      one plain button, 44 px tall.
//   2. 66-B1, B2, B3: its tap asks for the roll, "Roll 2d4" and the stepper at 5; with +4 held, the line that the roll
//      takes its place; on a phone the ask is the sheet from the foot.
//   3. 66-C1, C3, C4: +4 held: the band under the bar, "+4 temporary", four pips and "Bark hide, until you rest"; the figure
//      stays "11 of 16"; on a PC the pips keep their size.
//   4. 66-C2, C5: the band at 0 (none: no band) and at 999 with the 48-letter name (one block, the name wrapping inside
//      the box).
//   5. 66-D1, D3: six taps of − with +4 held: the toast's two lines, "Took 6 damage, 9 of 16" and "4 from temporary HP, 2
//      from HP", and Undo; the band gone.
//   6. 107-1, 107-2 (#2380): the Hit points pop-up has a line "Temporary" with its own − and +, between the number box and
//      the foot; − at 0 says why; Set shows them under the bar with no source; a number typed above the most and a + at
//      the most become temporary points; 999 of them stay inside. An ability's roll is added to them, and its next one takes the
//      place of its own points alone.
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
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .level-tile')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** Bark hide's page in the Abilities book (Character, Abilities; #1838). */
async function openBarkHide(page: Page) {
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Abilities', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
  await book.getByRole('button', { name: 'Bark hide', exact: true }).click();
  await expect(book.getByRole('heading', { name: 'Bark hide' })).toBeVisible();
  return book;
}

const box = (page: Page) => page.getByRole('region', { name: 'Vitals' }).getByRole('group', { name: 'Hit points' });

for (const size of SIZES) {
  const tablet = size.name === 'tablet';
  for (const scheme of SCHEMES) {
    test(`${tablet ? '66-A1' : '66-A2'}: the entry's button straight after its Counts line (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushp', size.width, size.height, scheme);
      const entry = await openBarkHide(page);
      const take = entry.getByRole('button', { name: 'Take temporary hit points' });
      await expect(take).toBeVisible();
      // Straight after the Counts line: the line, then the button's own row.
      const counts = entry.getByText(/Temporary hit points at your level \(3\): 2d4, until you rest\./);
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
      await entry.getByRole('button', { name: 'Take temporary hit points' }).click();
      const ask = page.getByRole('dialog', { name: 'Take temporary hit points' });
      await expect(ask.getByText('Roll 2d4')).toBeVisible();
      await expect(ask.getByRole('button', { name: 'Take 5 temporary hit points' })).toBeVisible();
      if (!tablet) await expect(ask.getByText('You have +4 temporary left.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${tablet ? '66-B1-ask-roll' : '66-B3-ask-replaces'}-${size.name}-${scheme}.png` });
      if (!tablet) return;
      // 66-B2: the same ask with +4 left from an earlier roll.
      await openHead(page, 'bonushpheld', size.width, size.height, scheme);
      await (await openBarkHide(page)).getByRole('button', { name: 'Take temporary hit points' }).click();
      const again = page.getByRole('dialog', { name: 'Take temporary hit points' });
      await expect(again.getByText('You have +4 temporary left.')).toBeVisible();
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
        await (await openBarkHide(page)).getByRole('button', { name: 'Take temporary hit points' }).click();
        const ask = page.getByRole('dialog', { name: 'Take temporary hit points' });
        const more = ask.getByRole('button', { name: 'More Roll 2d4' });
        for (let i = 0; i < 4; i += 1) await more.click();
        await expect(ask.getByRole('button', { name: 'Take 8 temporary hit points' })).toBeVisible();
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
      const band = box(page).getByRole('img', { name: '4 temporary hit points from Bark hide, until you rest' });
      await expect(band).toBeVisible();
      await expect(band.getByText('+4 temporary')).toBeVisible();
      await expect(band.locator('.hp-band__pip')).toHaveCount(4);
      await expect(box(page).getByRole('button', { name: 'Hit points 11 of 16, and 4 temporary. Type a value' })).toBeVisible();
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
      const band = box(page).getByRole('img', { name: `999 temporary hit points from ${P1_LONG_TRAIT}, until you rest` });
      await expect(band.getByText('+999 temporary')).toBeVisible();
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
      await expect(page.getByText('4 from temporary HP, 2 from HP')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(box(page).locator('.hp-band')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${tablet ? '66-D1' : '66-D3'}-split-crosses-${size.name}-${scheme}.png` });
    });

    test(`107-1, 107-2: temporary points set by hand in the pop-up, and + at the most (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushp', size.width, size.height, scheme);
      await box(page).getByRole('button', { name: 'Hit points 11 of 16. Type a value' }).click();
      const pop = page.getByRole('dialog', { name: 'Hit points' });
      const less = pop.getByRole('button', { name: 'Less temporary hit points' });
      // At 0, − says why from the button, over the pop-up; a tap on − again only closes the words.
      await less.click();
      const tip = page.locator('.button-tip__words');
      await expect(tip.locator('strong')).toHaveText('Brannoch Fenward has no temporary hit points');
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/107-2-temporary-none-${size.name}-${scheme}.png` });
      await less.click();
      await expect(tip).toHaveCount(0);
      for (let i = 0; i < 3; i += 1) await pop.getByRole('button', { name: 'More temporary hit points' }).click();
      const line = pop.getByRole('group', { name: 'temporary hit points' });
      await expect(line.locator('output')).toHaveText('3');
      // The line sits between the number box and the foot; its − N + ends where the box ends.
      const [field, steps, foot] = [await pop.getByRole('spinbutton').boundingBox(), await line.boundingBox(), await pop.getByRole('button', { name: 'Set' }).boundingBox()];
      expect(steps!.y).toBeGreaterThanOrEqual(field!.y + field!.height);
      expect(foot!.y).toBeGreaterThanOrEqual(steps!.y + steps!.height);
      expect(Math.abs(steps!.x + steps!.width - field!.x - field!.width)).toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/107-2-pop-up-${size.name}-${scheme}.png` });
      await pop.getByRole('button', { name: 'Set' }).click();
      const band = box(page).getByRole('img', { name: '3 temporary hit points', exact: true });
      await expect(band.locator('.hp-band__pip')).toHaveCount(3);
      await expect(band.locator('.hp-band__source')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/107-1-by-hand-${size.name}-${scheme}.png` });
      // A number typed above the most: the most, and the part above joins the 3; then one + at the most.
      await box(page).getByRole('button', { name: 'Hit points 11 of 16, and 3 temporary. Type a value' }).click();
      await pop.getByRole('spinbutton').fill('18');
      await pop.getByRole('button', { name: 'Set' }).click();
      await expect(box(page).getByRole('button', { name: 'Hit points 16 of 16, and 5 temporary. Type a value' })).toBeVisible();
      await box(page).getByRole('button', { name: 'Add 1 temporary' }).click();
      await expect(box(page).getByRole('button', { name: 'Hit points 16 of 16, and 6 temporary. Type a value' })).toBeVisible();
      await box(page).screenshot({ path: `test-results/layout-screens/107-1-plus-at-the-most-${size.name}-${scheme}.png` });
      // An ability's roll is added to them, and the ask says so.
      await (await openBarkHide(page)).getByRole('button', { name: 'Take temporary hit points' }).click();
      const ask = page.getByRole('dialog', { name: 'Take temporary hit points' });
      await expect(ask.getByText('You have +6 temporary left. This roll is added.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/66-B2-ask-added-${size.name}-${scheme}.png` });
      // Taken, then asked again from the book, still open: only the ability's own points give way.
      await ask.getByRole('button', { name: 'Take 5 temporary hit points' }).click();
      await expect(ask).toHaveCount(0);
      await page.getByRole('dialog', { name: 'Abilities', exact: true }).getByRole('button', { name: 'Take temporary hit points' }).click();
      await expect(ask.getByText('You have +11 temporary left. This roll takes the place of the 5 from Bark hide. The rest stay.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/66-B2-ask-own-again-${size.name}-${scheme}.png` });
    });

    // Purpose (#2380): a Set that is refused keeps the pop-up open with the reason in the error band, and the band under
    // the bar goes; a + at the most refused says why in a toast and takes its point back.
    test(`107-2: a refused Set says why in the pop-up (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushp&taps=refuse', size.width, size.height, scheme);
      await box(page).getByRole('button', { name: 'Hit points 11 of 16. Type a value' }).click();
      const pop = page.getByRole('dialog', { name: 'Hit points' });
      await pop.getByRole('button', { name: 'More temporary hit points' }).click();
      await pop.getByRole('button', { name: 'Set' }).click();
      await expect(pop.getByRole('alert')).toBeVisible();
      await expect(box(page).locator('.hp-band')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/107-2-refused-${size.name}-${scheme}.png` });
    });

    test(`107-2: 999 temporary with the 48-letter name stay inside the pop-up (${size.name}, ${scheme})`, async ({ page }) => {
      await openHead(page, 'bonushp999', size.width, size.height, scheme);
      await box(page).getByRole('button', { name: 'Hit points 999 of 999, and 999 temporary. Type a value' }).click();
      await expect(page.getByRole('group', { name: 'temporary hit points' }).locator('output')).toHaveText('999');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/107-2-pop-up-999-${size.name}-${scheme}.png` });
    });
  }
}

for (const size of SIZES) {
  const tablet = size.name === 'tablet';
  for (const scheme of SCHEMES) {
    test(`${tablet ? '66-E1' : '66-E2'}: the GM takes them in the GM's view (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=gm&new=player&p1=bonushp');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Players');
      await page.getByRole('button', { name: /^View Brannoch.*’s sheet$/ }).click();
      await expect(page.getByRole('button', { name: '‹ Players' })).toBeVisible();
      await expect(page.locator('.player-page .level-tile')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const entry = await openBarkHide(page);
      await expect(entry.getByRole('button', { name: 'Take temporary hit points' })).toBeVisible();
      if (tablet) {
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/66-E1-gm-takes-${size.name}-${scheme}.png` });
      }
      await entry.getByRole('button', { name: 'Take temporary hit points' }).click();
      await expect(page.getByRole('dialog', { name: 'Take temporary hit points' }).getByText('Roll 2d4')).toBeVisible();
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
    await expect(order.getByRole('button', { name: /, and 4 temporary\b/ })).toHaveCount(1);
    await expect(order.getByRole('button', { name: /, and 999 temporary\b/ })).toHaveCount(1);
    await expect(order.getByText(/\+\d+ temporary/)).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await order.screenshot({ path: `test-results/layout-screens/66-C6-circles-bonus-phone-${scheme}.png` });
  });

  test(`66-C3: the band at 4 on a PC, the pips at their size (pc, ${scheme})`, async ({ page }) => {
    await openHead(page, 'bonushpheld', 1440, 900, scheme);
    const band = box(page).getByRole('img', { name: '4 temporary hit points from Bark hide, until you rest' });
    await expect(band).toBeVisible();
    const pip = await band.locator('.hp-band__pip').first().boundingBox();
    expect(Math.round(pip!.width)).toBe(12);
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/66-C3-band-4-pc-${scheme}.png` });
  });
}

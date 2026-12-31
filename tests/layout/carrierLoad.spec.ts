// One carried load on the two creation screens (spec carrier-load, ticket #406; ca-1, ca-2; page 59 of december, frames
// 59-1, 59-2 and 59-3, approved 2026-12-02), in a real browser on a phone (375 px), light and dark, in armour mode
// (?as=new&gear=1&armour=on|off). Purposes, in plain words:
//   1. With the GM's Carrying treasure switch on and no treasure (59-1), the Gear step's tally moves at the slower row,
//      "Move 3 paces", and says "Carrying treasure, the GM's call", then "Treasure 0 of 999 coins’ weight. The rules
//      suggest not carrying treasure"; switched off with 999 coins' weight (59-2), "Move 5 paces", "Not carrying
//      treasure, the GM's call" and "The rules suggest carrying treasure" (a small letter where the frames have a capital: #420). The move stays the 44 px tap to the burden.
//   2. The review's Gear card (59-3) says the same move and names the switch: "…, Move 3 paces, carrying treasure (the
//      GM's call)" or "…, Move 5 paces, not carrying treasure (the GM's call)".
//   3. With no switch set, the card's line is as before, "7 items, Move 5 paces" (59-3 "no switch"); with nothing
//      taken, "Nothing yet" (59-3 "nothing yet").
//   4. On a tablet (1180 × 820) the Gear step's tally says the same words as 59-1 and
//      59-2 with the switch set, light and dark, and its picture is saved for sitting C (not a gallery picture).
//   All: nothing runs past the screen, nothing is under 14 px, and they pass the accessibility check.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

/**
 * Guided creation in The Fen Muster to the Gear step; there the GM sets the switch (unless `gmSets` is false), then the
 * Warden's kit is taken (unless `kit` is false).
 */
async function toGear(page: Page, { gmSets = true, kit = true } = {}) {
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  const h1 = () => page.getByRole('heading', { level: 1 }).first();
  // A one-of-many pick moves on by itself (ct-1); otherwise Next.
  const pick = async (name: string) => {
    const title = await h1().textContent();
    await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
    await page.waitForTimeout(150);
    if ((await h1().textContent()) === title) await page.getByRole('button', { name: 'Next', exact: true }).click();
  };
  await expect(h1()).toHaveText(/^Scores/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await pick('Bog folk');
  await pick('Lantern Warden');
  if ((await h1().textContent()) === 'Adjust scores') await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1()).toHaveText('Who they are');
  await page.getByLabel('Name').first().fill('Tam');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1()).toHaveText(/^Gear/);
  if (gmSets) await page.evaluate(() => (window as unknown as { __gmSetsTreasure: () => void }).__gmSetsTreasure());
  if (!kit) return;
  await page.getByRole('checkbox', { name: "Pick Warden's kit" }).click();
  // The take's toast (Undo) goes by itself, once the pointer is off it (on a phone it opens over the kit); the pictures
  // are of the screen under it.
  await page.mouse.move(0, 0);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

/** On to the review: Next on each step until Send to the GM shows, waiting for one or the other each time. */
async function toReview(page: Page) {
  const send = page.getByRole('button', { name: 'Send to the GM' }).first();
  const next = page.getByRole('button', { name: 'Next', exact: true });
  for (let i = 0; i < 6; i++) {
    await expect(send.or(next)).toBeVisible();
    if (await send.isVisible()) break;
    await next.click();
  }
  await expect(send).toBeVisible();
  return page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: /^Gear/ }) }).last();
}

/** The review's Gear card checked and pictured. */
async function pictureGear(page: Page, gear: ReturnType<Page['locator']>, name: string) {
  await gear.scrollIntoViewIfNeeded();
  // A toast from the walk (a pick's Undo) goes by itself; the picture is of the card under it.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await gear.screenshot({ path: `test-results/layout-screens/carrier-load-${name}.png` });
}

/** The smallest text in a part of the page, in px. */
const smallestText = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => Math.min(...[...el.querySelectorAll<HTMLElement>('p, span, strong, button, h2')].filter((n) => n.textContent?.trim()).map((n) => parseFloat(getComputedStyle(n).fontSize))));

const FRAMES = [
  { flag: 'on', tally: '59-1', move: 'Move 3 paces', why: "Carrying treasure, the GM's call", treasure: 'Treasure 0 of 999 coins’ weight. The rules suggest not carrying treasure', line: /^\d+ items, Move 3 paces, carrying treasure \(the GM's call\)$/ },
  { flag: 'off', tally: '59-2', move: 'Move 5 paces', why: "Not carrying treasure, the GM's call", treasure: 'Treasure 999 of 999 coins’ weight. The rules suggest carrying treasure', line: /^\d+ items, Move 5 paces, not carrying treasure \(the GM's call\)$/ },
] as const;

const setUp = async (page: Page, scheme: 'light' | 'dark', flag: string, size = { width: 375, height: 812 }) => {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize(size);
  await page.goto(`/layout.html?as=new&gear=1&armour=${flag}`);
};

for (const scheme of ['light', 'dark'] as const) {
  for (const frame of FRAMES) {
    test(`switch ${frame.flag}: the tally (${frame.tally}) and the review's Gear card (59-3) count the GM's call (phone, ${scheme})`, async ({ page }) => {
      await setUp(page, scheme, frame.flag);
      await toGear(page);

      const tally = page.locator('.gear-tally__load');
      const tier = tally.locator('.pack__tier');
      await expect(tier).toHaveText(frame.move);
      await expect(tally).toContainText(frame.why);
      await expect(tally).toContainText(frame.treasure);
      expect((await tier.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await tally.scrollIntoViewIfNeeded();
      expect(await smallestText(page, '.gear-tally__load')).toBeGreaterThanOrEqual(14);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.locator('.gear-tally').screenshot({ path: `test-results/layout-screens/carrier-load-${frame.tally}-375-${scheme}.png` });

      const gear = await toReview(page);
      await expect(gear.locator('.creation-review__line').filter({ hasText: /^\d+ items/ })).toHaveText(frame.line);
      await pictureGear(page, gear, `59-3-${frame.flag}-375-${scheme}`);
    });
  }

  for (const frame of FRAMES) {
    test(`switch ${frame.flag}: the tally (${frame.tally}) on the tablet's Gear step (1180 × 820, ${scheme})`, async ({ page }) => {
      await setUp(page, scheme, frame.flag, { width: 1180, height: 820 });
      await toGear(page);

      const tally = page.locator('.gear-tally__load');
      const tier = tally.locator('.pack__tier');
      await expect(tier).toHaveText(frame.move);
      await expect(tally).toContainText(frame.why);
      await expect(tally).toContainText(frame.treasure);
      expect((await tier.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await tally.scrollIntoViewIfNeeded();
      expect(await smallestText(page, '.gear-tally__load')).toBeGreaterThanOrEqual(14);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/carrier-load-${frame.tally}-1180-${scheme}.png`, fullPage: true });
    });
  }

  test(`no switch set: the tally and the Gear card's line as before (59-3 "no switch", phone, ${scheme})`, async ({ page }) => {
    await setUp(page, scheme, 'on');
    await toGear(page, { gmSets: false });
    const tally = page.locator('.gear-tally__load');
    await expect(tally.locator('.pack__tier')).toHaveText('Move 5 paces');
    await expect(tally).not.toContainText("the GM's call");
    await expect(tally).not.toContainText('The rules suggest');
    const gear = await toReview(page);
    await expect(gear.locator('.creation-review__line').filter({ hasText: /^\d+ items/ })).toHaveText('7 items, Move 5 paces');
    await pictureGear(page, gear, `59-3-no-switch-375-${scheme}`);
  });

  test(`nothing taken: the Gear card says "Nothing yet" (59-3 "nothing yet", phone, ${scheme})`, async ({ page }) => {
    await setUp(page, scheme, 'on');
    await toGear(page, { kit: false });
    const gear = await toReview(page);
    await expect(gear.locator('.creation-review__line').filter({ hasText: /^Nothing yet/ })).toHaveCount(1);
    await expect(gear).not.toContainText("the GM's call");
    await pictureGear(page, gear, `59-3-nothing-yet-375-${scheme}`);
  });
}

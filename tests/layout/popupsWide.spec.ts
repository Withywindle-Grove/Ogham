// Pop-ups wide enough to read (spec docs/specs/popups-wide.md, ticket #296; rulings pw-1, pw-2; page 55, frames 55-1 B,
// 55-2 A, 55-3 D and 55-6 A, approved 2026-11-30), in a real browser on the layout page. Purposes, in plain words:
//   1. On a tablet held sideways (1180 × 820) and upright (820 × 1180), a rule's ⓘ on the Rules tab whose text is long
//      (?longRule=1) opens 720 px wide with its middle at the screen's middle, across and down (± 1 px).
//   2. On the same tablets, on the GM's place card where a call's giver is (?calls=1&callsAt=giver), a call to
//      adventure with a long text fits out to 720 px (55-3 B), and a short choice (its "Who hears it?") stays 440 px, centred,
//      with the shared Back in its head (prt-7).
//   3. On the same tablets the hook's edit box (Edit before sending) and What players will see (Reveal, on an
//      encounter waiting) open Wide: 720 px, centred (55-3 D; pw-1). The edit box's Cancel and Use these words each
//      draw their icon left of the word (#1133 R3-3).
//   4. On a phone (375 px) What players will see is the sheet from the bottom, the screen's full width, as before; the
//      hook's edit box, being Wide, is the whole screen (Wide's own form on a phone).
//   5. On a phone (375 px) a rule's ⓘ on the Rules tab and a call to adventure are the sheet from the bottom, the
//      screen's full width (55-9, approved 2026-11-30; review of loop 6, leftover item 1).
// Each pop-up leaves no layout problem; its picture is saved for sitting C (layout-screens/popups-wide-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ });

/** The pop-up's box once it has come to rest (the phone's sheet slides up), and the screen's size. */
async function boxOf(dialog: Locator) {
  await expect(dialog).toBeVisible();
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return dialog.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, screenWidth: window.innerWidth, screenHeight: window.innerHeight };
  });
}

/** Centred across and down (± 1 px), and `width` px wide (± 1 px). */
async function expectCentred(dialog: Locator, width: number, what: string) {
  const b = await boxOf(dialog);
  expect(Math.abs(b.width - width), `${what}: ${width} px wide, not ${b.width}`).toBeLessThanOrEqual(1);
  expect(Math.abs((b.left + b.right) / 2 - b.screenWidth / 2), `${what}: its middle across`).toBeLessThanOrEqual(1);
  expect(Math.abs((b.top + b.bottom) / 2 - b.screenHeight / 2), `${what}: its middle down`).toBeLessThanOrEqual(1);
}

async function openRules(page: Page) {
  await page.goto('/layout.html?as=gm&longRule=1');
  await campaignRow(page).click();
  await openTab(page, 'Rules');
  await page.getByRole('button', { name: 'Optional rules, 1 changed' }).click();
  await page.getByRole('button', { name: 'Change rules for this campaign' }).click();
  await expect(page.locator('.campaign-rules .rule-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const ruleInfo = (page: Page) => page.getByRole('dialog', { name: 'Armour class' });

/** The GM's place card where a call's giver is, a long call to adventure open. */
async function openCall(page: Page) {
  await page.goto('/layout.html?as=gm&calls=1&callsAt=giver');
  await campaignRow(page).click();
  await page.getByRole('button', { name: /^Calls to adventure/ }).click();
  await page.getByRole('button', { name: /^A debt come due/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

async function openReveal(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=2');
  await campaignRow(page).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  // The panel's reveal: the eye beside its name, over the place's card (SB7, #1679).
  await page.getByRole('region', { name: /^Encounter waiting, / }).first().getByRole('switch', { name: 'An encounter shown to the players' }).click();
  await page.evaluate(() => document.fonts.ready);
  return page.getByRole('dialog', { name: 'An encounter: Reveal to players' });
}

for (const size of [
  { name: 'sideways', width: 1180, height: 820 },
  { name: 'upright', width: 820, height: 1180 },
] as const) {
  test.describe(`pop-ups on a tablet held ${size.name} (${size.width} × ${size.height})`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    // Purpose 1.
    test("a long rule's ⓘ is 720 and centred", async ({ page }) => {
      await openRules(page);
      await page.getByRole('button', { name: 'About Armour class' }).first().click();
      await expectCentred(ruleInfo(page), 720, "the rule's ⓘ");
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/popups-wide-rule-${size.width}.png` });
    });

    // Purposes 2 and 3: a call, its short choice, and its edit box.
    test("a call fits to 720, its short choice stays 440, its edit box opens Wide at 720", async ({ page }) => {
      await openCall(page);
      await expectCentred(page.getByRole('dialog', { name: 'A debt come due' }), 720, 'the call to adventure');
      await page.screenshot({ path: `test-results/layout-screens/popups-wide-hook-${size.width}.png` });
      await page.getByRole('button', { name: 'Edit before sending' }).click();
      await expectCentred(page.getByRole('dialog', { name: 'Edit before sending' }), 720, "the hook's edit box");
      // #1133 R3-3 (Francis, 2026-12-19): the edit box's Cancel and Use these words each draw their icon left of the word.
      for (const name of ['Cancel', 'Use these words']) await expect(page.getByRole('dialog', { name: 'Edit before sending' }).getByRole('button', { name, exact: true }).locator('svg.icon:first-child')).toHaveCount(1);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/popups-wide-hook-edit-${size.width}.png` });
      await page.getByRole('button', { name: 'Cancel' }).click();
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await expectCentred(page.getByRole('dialog', { name: 'Who hears it?' }), 440, 'the short choice');
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/popups-wide-who-hears-${size.width}.png` });
      // prt-7: the one Back, in the head, goes back to the call.
      await page.getByRole('dialog', { name: 'Who hears it?' }).locator('.dialog__head').getByRole('button', { name: 'Back to A debt come due' }).click();
      await expect(page.getByRole('dialog', { name: 'A debt come due' })).toBeVisible();
    });

    // Purpose 3: What players will see.
    test('What players will see opens Wide, 720 and centred', async ({ page }) => {
      const reveal = await openReveal(page);
      await expectCentred(reveal, 720, 'What players will see');
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/popups-wide-reveal-${size.width}.png` });
    });
  });
}

/** The sheet from the bottom: the screen's full width, its foot on the screen's foot. */
async function expectSheet(dialog: Locator, what: string) {
  const sheet = await boxOf(dialog);
  expect(Math.round(sheet.width), `${what}: the full width`).toBe(sheet.screenWidth);
  expect(Math.round(sheet.left), `${what}: from the left edge`).toBe(0);
  expect(Math.abs(sheet.bottom - sheet.screenHeight), `${what}: on the screen's foot`).toBeLessThanOrEqual(1);
}

// Purposes 4 and 5.
test.describe('on a phone (375 × 812)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose 5.
  test("a rule's ⓘ and a call to adventure are the sheet from the bottom", async ({ page }) => {
    await openRules(page);
    await page.getByRole('button', { name: 'About Armour class' }).first().click();
    await expectSheet(ruleInfo(page), "the rule's ⓘ");
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/popups-wide-rule-375.png' });

    await openCall(page);
    await expectSheet(page.getByRole('dialog', { name: 'A debt come due' }), 'the call to adventure');
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/popups-wide-hook-375.png' });
  });

  test('What players will see is the sheet from the bottom, full width; the edit box is the whole screen', async ({ page }) => {
    await expectSheet(await openReveal(page), 'What players will see');
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/popups-wide-reveal-375.png' });

    await openCall(page);
    await page.getByRole('button', { name: 'Edit before sending' }).click();
    const edit = await boxOf(page.getByRole('dialog', { name: 'Edit before sending' }));
    expect({ left: Math.round(edit.left), top: Math.round(edit.top), width: Math.round(edit.width), bottom: Math.round(edit.bottom) }).toEqual({ left: 0, top: 0, width: 375, bottom: 812 });
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/popups-wide-hook-edit-375.png' });
  });
});

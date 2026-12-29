// "Change how load counts?" (#2100), in a real browser on the layout page (`?la1133cA=load`): The Reed Almanac counts
// load in slots, The Drowned Marches in coins. Purpose: adding the almanac asks first, and the pop-up fits, with nothing
// scrolling sideways, no tap target under 44 px and no serious axe problem, at 1180 px and 375 px, light and dark.
// The red button is the last: at the right where the two are side by side, under the other where they are a list (prt-6;
// page 105, 105-2P, approved 2026-12-27, which replaces his order of 24 Dec).
// Saves `test-results/layout-screens/load-question-<width>-<theme>.png` for Francis's look.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

// Purpose: the row of a rule with no choice for the campaign's way of counting chooses none, says the way in words, and
// fits, in each of its forms: short choices, a two-state rule and a list behind one button
// (`load-row-<form>-<width>-<theme>.png`; the list on a dark screen).
for (const size of SIZES) for (const form of ['', 'Pair', 'List']) {
  test(`a rule's row that says how the campaign counts load, ${form || 'Short'}, ${size.width} px`, async ({ page }) => {
    const theme = form === 'List' ? 'dark' : 'light';
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize(size);
    await page.goto(`/layout.html?as=gm&la1133cA=loadUnmet${form}`);
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await openTab(page, 'Rules');
    await page.getByRole('button', { name: /^Optional rules: The Reed Almanac/ }).click();
    const row = page.getByRole('group', { name: 'Carrying', exact: true });
    await expect(row.getByText(/This campaign counts load another way: Coin weight/)).toBeVisible();
    await expect(row.locator('[aria-pressed="true"]')).toHaveCount(0);
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/load-row-${form || 'Short'}-${size.width}-${theme}.png` });
  });
}

// Purpose: Setting rules' read-only list of such a rule says the campaign's way and that it is not the default, and fits
// (`load-list-<width>-light.png`).
for (const size of SIZES) {
  test(`the pack's own list says how the campaign counts load, ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/layout.html?as=gm&la1133cA=loadUnmet');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await openTab(page, 'Rules');
    // The rows of Rules for this campaign start with "Optional rules:"; the pack's own button does not.
    await page.locator('.setting-rules').getByRole('button', { name: /^Optional rules(?!:)/ }).first().click();
    const list = page.getByRole('group', { name: 'Optional rules for The Reed Almanac' });
    await expect(list.getByText(/Coin weight, changed from default/)).toBeVisible();
    await list.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/load-list-${size.width}-light.png` });
  });
}

// Purpose: two packs answer one topic for load. One tap on the other pack's choice moves the ✓ and the load method, and
// the toast says the method (`load-topic-<before|after>-<width>-light.png`).
for (const size of SIZES) {
  test(`one tap on the topic's card moves the load method, ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/layout.html?as=gm&la1133cA=loadTopic');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await openTab(page, 'Rules');
    await page.getByRole('button', { name: /^Encumbrance, / }).click();
    const ledger = page.getByRole('group', { name: 'The Marsh Ledger', exact: true });
    await ledger.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `test-results/layout-screens/load-topic-before-${size.width}-light.png` });
    await ledger.getByRole('button', { name: /Coin weight/ }).click();
    await expect(page.getByText(/Load method: Coin weight/)).toBeVisible();
    await expect(ledger.locator('[aria-pressed="true"]')).toHaveCount(1);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/load-topic-after-${size.width}-light.png` });
  });
}

// Purpose: where the deciding pack has no choice for the campaign's way, the topic's line and the other pack's row say the
// same, "nothing picked yet", and the deciding pack's row says the way (`load-topic-unmet-<width>-light.png`).
for (const size of SIZES) {
  test(`the topic's card where the deciding pack has no choice for the campaign's way, ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/layout.html?as=gm&la1133cA=loadTopicUnmet');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await openTab(page, 'Rules');
    const topic = page.getByRole('button', { name: 'Encumbrance, nothing picked yet' });
    await expect(topic).toHaveAttribute('aria-expanded', 'true');
    // One group at a time: on a phone, opening one closes the other.
    await page.getByRole('button', { name: /^Optional rules: The Reed Almanac/ }).click();
    await expect(page.getByText(/This campaign counts load another way: Coin weight/)).toBeVisible();
    await page.getByRole('button', { name: /^Optional rules: The Marsh Ledger/ }).click();
    await expect(page.getByText('Decided above: nothing picked yet')).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await topic.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `test-results/layout-screens/load-topic-unmet-${size.width}-light.png` });
  });
}

for (const size of SIZES) {
  for (const theme of ['light', 'dark'] as const) {
    test(`the question about load, ${size.width} px, ${theme}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/layout.html?as=gm&la1133cA=load');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: 'From your library', exact: true }).click();
      await page.getByRole('button', { name: 'Add The Reed Almanac to this campaign' }).click();
      await page.getByRole('button', { name: 'Add to this campaign' }).click();
      const question = page.getByRole('dialog', { name: 'Change how load counts?' });
      await expect(question.getByRole('button', { name: 'Change to Slots' })).toBeVisible();
      await expect(question.getByRole('button', { name: 'Keep Coin weight' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const change = (await question.getByRole('button', { name: 'Change to Slots' }).boundingBox())!;
      const keep = (await question.getByRole('button', { name: 'Keep Coin weight' }).boundingBox())!;
      if (size.width > 700) {
        expect(change.x).toBeGreaterThan(keep.x);
        expect(change.y).toBe(keep.y);
        // On a phone the foot is a list, the main button last (prt-6, #2321).
      } else expect(change.y).toBeGreaterThan(keep.y);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/load-question-${size.width}-${theme}.png` });
    });
  }
}

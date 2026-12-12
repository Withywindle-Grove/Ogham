// The kindred abilities line on a rule's row (spec kindred-abilities-line, seam 3; ticket #781; mockup december/73,
// frames 73-A1, 73-A2, 73-P1 and 73-P2, approved 2026-12-08), in a real browser on the GM's Rules tab and on set-up
// step 3, with page 73's rules in River Rules (`?kindreds=1`): a switch on, a switch off, three choices, the long line
// with a 52-letter kindred, and a rule that gives nothing.
// Purposes:
//   Each line wraps inside its row, under the source line; "and N more ›" is a 44 px tall button that says it opens a
//   pop-up; tapped with the page scrolled, the pop-up fits the screen: a centred card from 700 px, a sheet from the foot
//   on a phone (on set-up step 3 too); nothing scrolls sideways and axe finds no serious problem, in light and dark, at
//   1180 × 820, 1440 × 900 and 375 px. The "Change <rule>?" pop-up of a rule that asks first says who loses which
//   abilities, and fits with a long paragraph (ticket #782, frame 73-A3). Each run saves named pictures into
//   layout-screens, for the built screen beside the approved one.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const LONG = 'The drowned compact';

async function openRulesTab(page: Page): Promise<Locator> {
  await page.goto('/layout.html?as=gm&kindreds=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const head = page.getByRole('button', { name: /^Optional rules: River Rules/ });
  await head.scrollIntoViewIfNeeded();
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(page.getByRole('group', { name: LONG })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.locator('.campaign-rules__group', { has: head });
}

async function openSetupStep(page: Page): Promise<Locator> {
  await page.goto('/layout.html?as=gm&library=1&kindreds=1');
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Lantern Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('group', { name: LONG })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page.locator('.rule-group', { has: page.getByRole('group', { name: LONG }) });
}

/** Every line sits under its row's source line and inside the row; the rule that gives nothing has none. */
async function checkLines(group: Locator) {
  const lines = await group.locator('.rule-row__gives').evaluateAll((els) =>
    els.map((el) => {
      const row = el.closest('.rule-row')!.getBoundingClientRect();
      const own = el.getBoundingClientRect();
      return { text: el.textContent, under: el.previousElementSibling?.className === 'rule-row__source', inside: own.left >= row.left - 0.5 && own.right <= row.right + 0.5, fits: el.scrollWidth <= el.clientWidth + 1 };
    }),
  );
  expect(lines.length, 'a line on each rule that gives').toBeGreaterThanOrEqual(4);
  for (const line of lines) {
    expect(line.under, `${line.text}: under the source line`).toBe(true);
    expect(line.inside, `${line.text}: inside the row`).toBe(true);
    expect(line.fits, `${line.text}: wraps, never cut`).toBe(true);
  }
  await expect(group.getByRole('group', { name: 'Torch smoke' }).locator('.rule-row__gives')).toHaveCount(0);
}

/** "and N more ›": 44 px tall, says it opens a pop-up; tapped with the page scrolled, the pop-up fits the screen. */
async function checkMore(page: Page, size: { width: number; height: number }, title: string) {
  const more = page.getByRole('group', { name: LONG }).getByRole('button', { name: /^and \d+ more ›$/ });
  await more.scrollIntoViewIfNeeded();
  await expect(more).toHaveAttribute('aria-haspopup', 'dialog');
  const box = (await more.boundingBox())!;
  expect(box.height, '44 px tall').toBeGreaterThanOrEqual(44);
  expect(box.x + box.width).toBeLessThanOrEqual(size.width);
  expect(await page.evaluate(() => window.scrollY), 'the page is scrolled').toBeGreaterThan(0);
  await more.click();
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Fenfolk' })).toBeVisible();
  const card = (await dialog.boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(-0.5);
  expect(card.y).toBeGreaterThanOrEqual(-0.5);
  expect(card.x + card.width).toBeLessThanOrEqual(size.width + 0.5);
  expect(card.y + card.height).toBeLessThanOrEqual(size.height + 0.5);
  if (size.width < 700) {
    // A sheet from the foot (73-P2): the whole width, down to the bottom edge.
    expect(Math.abs(card.y + card.height - size.height), 'a sheet from the foot').toBeLessThanOrEqual(1);
    expect(card.width, 'the whole width').toBeGreaterThanOrEqual(size.width - 1);
  } else {
    // A centred card, fitted to its words (pw-1 to pw-4).
    expect(Math.abs(card.x + card.width / 2 - size.width / 2), 'centred').toBeLessThanOrEqual(1);
    expect(card.width).toBeGreaterThanOrEqual(440 - 0.5);
    expect(card.width).toBeLessThanOrEqual(720 + 0.5);
  }
  return dialog;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the kindred abilities line (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('the Rules tab: each line under its source line, "and N more ›" opening the whole list (73-A1, 73-A2)', async ({ page }) => {
        const group = await openRulesTab(page);
        await checkLines(group);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await group.scrollIntoViewIfNeeded();
        await group.screenshot({ path: `test-results/layout-screens/kindred-line-rules-tab-${size.width}-${scheme}.png` });
        const dialog = await checkMore(page, size, `${LONG} also gives`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/kindred-line-pop-up-${size.width}-${scheme}.png` });
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(dialog).toHaveCount(0);
      });

      // Purpose (ticket #782, frame 73-A3): turning off a rule that asks first, the "Change <rule>?" pop-up says who loses
      // which abilities, before its buttons; with the long rule's paragraph (two kindreds, nine abilities, never cut)
      // it still fits the screen, and nothing else in it changes.
      test('the "Change <rule>?" pop-up: who loses abilities, the pop-up fitting with a long paragraph (73-A3)', async ({ page }) => {
        await openRulesTab(page);
        const fits = async (dialog: Locator) => {
          const card = (await dialog.boundingBox())!;
          expect(card.x).toBeGreaterThanOrEqual(-0.5);
          expect(card.y).toBeGreaterThanOrEqual(-0.5);
          expect(card.x + card.width).toBeLessThanOrEqual(size.width + 0.5);
          expect(card.y + card.height).toBeLessThanOrEqual(size.height + 0.5);
          const button = (await dialog.getByRole('button', { name: /^Change to / }).boundingBox())!;
          expect(button.y + button.height, 'the buttons in view').toBeLessThanOrEqual(size.height + 0.5);
        };
        // The frame's own case: Open lineages, on, turned off.
        await page.getByRole('switch', { name: 'Open lineages' }).click();
        let dialog = page.getByRole('dialog', { name: 'Change Open lineages?' });
        await expect(dialog.getByText('Fenfolk characters lose Bog sight and Reed step.', { exact: true })).toBeVisible();
        await fits(dialog);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/kindred-change-pop-up-${size.width}-${scheme}.png` });
        await dialog.getByRole('button', { name: 'Not now' }).click();
        await expect(dialog).toHaveCount(0);
        // The long paragraph: the drowned compact turned off, with the page scrolled.
        const sw = page.getByRole('switch', { name: LONG });
        await sw.scrollIntoViewIfNeeded();
        await sw.click();
        dialog = page.getByRole('dialog', { name: `Change ${LONG}?` });
        const paragraph = dialog.getByText(/characters lose Bog sight, Reed step and Lantern eye\. Fenfolk characters lose Mire walk/);
        await expect(paragraph).toBeVisible();
        expect(await paragraph.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'wraps, never cut').toBe(true);
        await fits(dialog);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/kindred-change-pop-up-long-${size.width}-${scheme}.png` });
      });

      test('set-up step 3: the same line and pop-up', async ({ page }) => {
        const group = await openSetupStep(page);
        await checkLines(group);
        expect(await layoutProblems(page)).toEqual([]);
        await group.scrollIntoViewIfNeeded();
        await group.screenshot({ path: `test-results/layout-screens/kindred-line-setup-${size.width}-${scheme}.png` });
        // On set-up the rule is at the book's default, off: the title takes the line's opening (B1).
        await checkMore(page, size, `${LONG}: turning it on also gives`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/kindred-line-setup-pop-up-${size.width}-${scheme}.png` });
      });
    });
  }
}

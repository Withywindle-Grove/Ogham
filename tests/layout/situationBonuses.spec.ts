// Attack and damage bonuses (#2598; frames situation-attack, -weapon, -sling and -page, approved 2026-12-30), on the
// P1-like character (`&p1=situations`, `situationsmessy`; src/testing/layoutSituations.ts). Purposes:
//   The rows and tiles, the Attack pop-up, a melee and a missile weapon's page fit a tablet and a 375 px phone, in light
//   and dark: no sideways scroll, no text too small, no words cut, no serious accessibility problem.
//   Messy data (a situation of 120 letters, 999 to hit, three named weapons) wraps, and each roll stays at the right.
//   A score's and a save's pop-up do the same (#2600), and a chance read a step higher shows who gives it.
//   The full sheet's Attack tile counts the kindred's missile bonus as the Player tab's does, and its pop-up names the giver.
//   An attack of the body (#2601) is the last row, its name the only thing to press; its page is a weapon's, and a long
//   name, a range and many dice fit both.
//   Gear the class does not allow, used by the option for it (#2643): the Armour class pop-up and the weapon's page each
//   have one row that names the reason.
//   Pictures of each go to test-results/layout-screens.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openNewP1 } from './atTimesLines.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const PARTS = [
  { name: 'attack', dialog: 'Attack', open: '.vitals .stat-tile:has-text("Attack")', rows: 3 },
  { name: 'weapon', dialog: 'Eel knife', open: '.hand-row__open:has-text("Eel knife")', rows: 3 },
  { name: 'sling', dialog: 'Eel dart', open: '.hand-row__open:has-text("Eel dart")', rows: 2 },
  // Scores and saves (#2600; frame situation-score, approved 2026-12-30).
  { name: 'score', dialog: 'Charm', open: '.stat-tile:has-text("Charm")', rows: 2 },
  { name: 'save', dialog: 'Fever', open: '.save-tiles .stat-tile:has-text("Fever")', rows: 2 },
] as const;
const BODY = [
  { head: 'situations', name: 'Stone fists' },
  { head: 'situationsmessy', name: 'Breath of the deep and drowned causeway stones' },
] as const;

async function check(page: Page, picture: string, scope: string) {
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, picture);
  await page.screenshot({ path: `test-results/layout-screens/${picture}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, scope)).toEqual([]);
}

/** Every row's rolls end at the row's right edge, and its words, as drawn letter by letter, stop before them. */
async function rowsFit(page: Page) {
  const rows = await page.locator('.at-times__row').evaluateAll((all) =>
    all.map((row) => {
      const then = row.querySelector('.at-times__then')!;
      const drawn = (part: Element) => {
        const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
        const rects: DOMRect[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          rects.push(...[...range.getClientRects()].filter((r) => r.width > 1));
        }
        return rects;
      };
      const wordsEnd = Math.max(...drawn(row.querySelector('.at-times__words')!).map((r) => r.right));
      const rollsStart = Math.min(...drawn(then).map((r) => r.left));
      return Math.abs(then.getBoundingClientRect().right - row.getBoundingClientRect().right) <= 1 && wordsEnd <= rollsStart && row.scrollWidth <= row.clientWidth + 1;
    }),
  );
  expect(rows.length).toBeGreaterThan(0);
  expect(rows).not.toContain(false);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test(`the page's rows and Attack tile (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'situations', size.width, size.height, scheme);
      await page.locator('.hand-row').first().scrollIntoViewIfNeeded();
      await expect(page.locator('.hand-row .die-glyph')).toHaveCount(6);
      const fists = page.locator('.hand-row').last();
      await expect(fists).toContainText('Stone fists');
      await expect(fists.getByRole('button')).toHaveCount(1);
      await check(page, `situation-page-${size.name}-${scheme}`, '.player-page');
    });

    for (const { head, name } of BODY) {
      test(`an attack of the body, its row and page, ${head} (${size.name}, ${scheme})`, async ({ page }) => {
        await openNewP1(page, head, size.width, size.height, scheme);
        const row = page.locator(`.hand-row__open:has-text("${name}")`);
        await row.scrollIntoViewIfNeeded();
        await check(page, `situation-body-row-${head}-${size.name}-${scheme}`, '.player-page');
        await row.click();
        await expect(page.getByRole('dialog', { name })).toBeVisible();
        await rowsFit(page);
        await check(page, `situation-body-${head}-${size.name}-${scheme}`, '[role="dialog"]');
      });
    }

    test(`the full sheet's Attack tile and pop-up (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'situations', size.width, size.height, scheme);
      await openFullSheetFromMenu(page);
      const tile = page.locator('.sheet__vitals .stat-tile:has-text("Attack"):visible').first();
      await expect(tile).toContainText('Missile +');
      await tile.scrollIntoViewIfNeeded();
      await check(page, `situation-fullsheet-${size.name}-${scheme}`, '.sheet__vitals');
      await tile.click();
      await expect(page.getByRole('dialog', { name: 'Attack' })).toContainText('Missile: +1 from Nimbleness, +1 from Bog folk');
      await check(page, `situation-fullsheet-attack-${size.name}-${scheme}`, '[role="dialog"]');
    });

    test(`a chance read a step higher (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'situations', size.width, size.height, scheme);
      await page.locator('.stat-tile:has-text("Grit")').first().click();
      await expect(page.getByRole('dialog', { name: 'Grit' })).toContainText('one step higher from Bog folk');
      await check(page, `situation-step-${size.name}-${scheme}`, '[role="dialog"]');
    });

    test(`gear the class does not allow names its penalty (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'oddgear', size.width, size.height, scheme);
      for (const [name, dialog, open, row] of [
        ['ac', 'Armour class', '.vitals .stat-tile:has-text("Armour class")', 'Not your class’s armour'],
        ['weapon', 'Eel knife', '.hand-row__open:has-text("Eel knife")', 'Not your class’s weapon'],
      ] as const) {
        await page.locator(open).first().click();
        const shown = page.getByRole('dialog', { name: dialog });
        await expect(shown.getByText(row)).toHaveCount(1);
        await check(page, `oddgear-${name}-${size.name}-${scheme}`, '[role="dialog"]');
        await shown.getByRole('button', { name: 'Close' }).click();
        await expect(shown).toHaveCount(0);
      }
    });

    for (const part of PARTS) {
      for (const head of ['situations', 'situationsmessy'] as const) {
        test(`${part.name}, ${head} (${size.name}, ${scheme})`, async ({ page }) => {
          await openNewP1(page, head, size.width, size.height, scheme);
          await page.locator(part.open).first().click();
          await expect(page.getByRole('dialog', { name: part.dialog })).toBeVisible();
          if (head === 'situations') await expect(page.locator('.at-times__row')).toHaveCount(part.rows);
          await rowsFit(page);
          await check(page, `situation-${part.name}-${head === 'situations' ? '' : 'messy-'}${size.name}-${scheme}`, '[role="dialog"]');
        });
      }
    }
  }
}

// The GM gives what a person carries (FX3-11, ticket #869; rulings fx3-12, fx3-14; frames 77-I1, 77-I2 and the give
// icon of 77-E1 of docs/design/mockups/december/77-fixes-loop-3-sitting-a.html, approved 2026-12-09), on the layout
// page's wreck with Mother Sedge on it (`layout.html?as=gm&placePage=wreck&carries=1`; src/testing/layoutHarness.tsx), in
// a real browser at 1,180 × 820 and 375 × 812, light and dark. What it checks, in plain words:
//   77-I1. The Lantern of the Drowned, a piece that names a thing, carries Give… where its arrow stood; Mother Sedge's
//          piece keeps its arrow.
//   77-I2. Her sheet: each thing she holds ends with the open-palm give icon, "Edit the piece's words" keeps its arrow,
//          and Send all stands at the foot, the sheet's one accent; Send all opens the Send step (To a character, To the
//          party stash); once all is sent her piece still has its arrow and no Give….
//   77-E1. The Strongbox's sheet: each thing's row ends with the give icon, the edit row with its arrow.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem in the
// sheet. Pictures: test-results/layout-screens/fx3-11-<frame>-<width>-<scheme>.png, for sitting C beside the frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SEDGE = /^A tall woman in a salt-stiff coat/;
const LANTERN = 'Lantern of the Drowned: give its things';

async function open(page: Page, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto('/layout.html?as=gm&placePage=wreck&session=running&carries=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.person-carries')).toBeVisible();
  await expect(page.getByRole('button', { name: LANTERN })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** A sheet rising from the foot on a phone: wait until it has (only animations that end; never more than a second). */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

async function shot(page: Page, frame: string, width: number, scheme: string) {
  await settled(page);
  await page.screenshot({ path: `test-results/layout-screens/fx3-11-${frame}-${width}-${scheme}.png` });
}

/** The class of a row's end mark: the give icon's or the arrow's. */
const endOf = (page: Page, dialog: RegExp | string, words: string) =>
  page.getByRole('dialog', { name: dialog }).getByRole('button', { name: new RegExp(`^${words}`) }).locator('.list-row__chevron').getAttribute('class');

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`giving what a person carries (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      // Purpose: 77-I1, the Lantern's piece carries Give…, her piece keeps its arrow.
      test('77-I1: a piece that names a thing carries Give…', async ({ page }) => {
        await open(page, scheme);
        const give = page.getByRole('button', { name: LANTERN });
        await expect(give).toHaveText('Give…');
        await expect(page.getByRole('button', { name: /give its things/ })).toHaveCount(2);
        await expect(page.getByRole('button', { name: /^Mother Sedge.*give/ })).toHaveCount(0);
        await give.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '77-I1', size.width, scheme);
        await give.click();
        await expect(page.getByRole('dialog', { name: /Lantern of the Drowned$/ }).getByText('To the party stash')).toBeVisible();
      });

      // Purpose: 77-I2, her sheet with the give icon on each thing, the edit row's arrow and Send all, the one accent;
      // Send all opens the Send step; sent to Wren, her piece keeps its arrow.
      test('77-I2: her sheet with Send all and the give icon', async ({ page }) => {
        await open(page, scheme);
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByRole('button', { name: 'Send all' })).toBeVisible();
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        for (const words of ['Warden’s lantern', 'Iron key']) expect(await endOf(page, /Mother Sedge$/, words)).toContain('list-row__chevron--icon');
        expect(await endOf(page, /Mother Sedge$/, "Edit the piece's words")).toBe('list-row__chevron');
        await settled(page);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await shot(page, '77-I2', size.width, scheme);
        await sheet.getByRole('button', { name: 'Send all' }).click();
        const step = page.getByRole('dialog', { name: /Send$/ });
        await expect(step.getByText('Warden’s lantern, Iron key.')).toBeVisible();
        await expect(step.getByRole('button', { name: 'To the party stash' })).toBeVisible();
        await settled(page);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '77-I2-send', size.width, scheme);
        await step.getByRole('button', { name: 'To a character' }).click();
        await page.getByRole('dialog', { name: 'Send to' }).getByText('Wren of the Lantern Wardens').click();
        await expect(page.locator('.toast').filter({ hasText: 'Sent to Wren of the Lantern Wardens: Warden’s lantern, Iron key.' })).toBeVisible();
        await expect(page.locator('.person-carries')).toHaveText('Carries nothing now.');
        await expect(page.getByRole('button', { name: SEDGE })).toBeVisible();
        await expect(page.getByRole('button', { name: /give its things/ })).toHaveCount(2);
      });

      // Purpose: 77-E1's give icon, the Strongbox's rows ending with the open palm, the edit row with its arrow.
      test('77-E1: the give icon on the hoard’s rows', async ({ page }) => {
        await open(page, scheme);
        await page.getByRole('button', { name: 'Strongbox: give its things' }).click();
        for (const words of ['240 herons', 'Moon opals ×2', 'Hooded lantern']) expect(await endOf(page, /Strongbox$/, words)).toContain('list-row__chevron--icon');
        expect(await endOf(page, /Strongbox$/, "Edit the piece's words")).toBe('list-row__chevron');
        await settled(page);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await shot(page, '77-E1', size.width, scheme);
      });
    });
  }
}

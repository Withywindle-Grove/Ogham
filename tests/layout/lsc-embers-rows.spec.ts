// Embers on the full sheet's rows and on an item's charges (LSC-7 #1351; lsc-6 round 3; page 91, frames 91-F1 to
// 91-F5 and 91-FP, approved 2026-12-17). Layout.html worlds on the shared P1-like character: `p1=units` (a Glow wand 3 of
// 5, a Rum bottle 2 of 3 portions, a Rum flask with a hidden count), `p1=unitsmessy` (a long name at 999 of 999 doses,
// a Salve tin 1 of 1, a Lamp oil can 2 of 4) and `p1=1` (Brannoch's Steady flame, one use a day). At 1180 and 375 px,
// light and dark. Purposes, each a plain sentence:
//   1. An At hand row shows its count as plain embers alone, no unit word; a hidden count keeps "Portions: ?".
//   2. The item's pop-up shows the label "Portions" with the embers beside it, on one line.
//   3. The messy data: one ember "×999" under a long name; one ember for a full count of 1; two embers and two rings.
//   4. The full sheet's Abilities rows show a trait's uses as plain embers after the name, the figure without "1 use a
//      day" (the full sheet's own page opens from the menu on a phone only).
//   5. Nothing spills sideways, and the layout and accessibility checks find nothing.
//   6. The Pack tab's rows draw an item's count as embers too, the words heard (no frame; departure 2).
// Each run saves the pictures beside 91-F3, 91-F4, 91-F5 and 91-FP
// (`layout-screens/91-F3-embers-rows-<size>-<scheme>.png`, `91-F4-embers-popup-…`, `91-F5-embers-messy-…`,
// `91-FP1-full-sheet-embers-375-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

const LONG = 'Black-water physic of the drowned abbey’s infirmary';

async function dark(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
}

async function openPlayer(page: Page, head: string) {
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  const atHand = page.getByRole('region', { name: 'At hand' });
  await expect(atHand).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return atHand;
}

/** The marks inside `scope`, in order: "ember" a charge left, "ring" a charge used; "×N" where one stands for many. */
const marks = (scope: Locator) =>
  scope.evaluate((el) =>
    [...el.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent, .embers--plain .embers__count')]
      .filter((m) => !m.classList.contains('embers__count'))
      .map((m) => {
        const kind = m.classList.contains('embers__ember') ? 'ember' : 'ring';
        const count = m.parentElement?.classList.contains('embers__count') ? m.parentElement.textContent : '';
        return `${kind}${count}`;
      }),
  );

/** What a sighted reader sees in `scope`: its words without the visually hidden ones. */
const seen = (scope: Locator) =>
  scope.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    for (const hidden of copy.querySelectorAll('.visually-hidden')) hidden.remove();
    return copy.textContent ?? '';
  });

const noSidewaysScroll = async (page: Page, width: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1, 5. an At hand row's count is embers alone; a hidden count stays words (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        const atHand = await openPlayer(page, 'units');
        const wand = atHand.getByRole('button', { name: /^Glow wand.*3 of 5 charges/ });
        expect(await marks(wand)).toEqual(['ember', 'ember', 'ember', 'ring', 'ring']);
        const rum = atHand.getByRole('button', { name: /^Rum bottle.*2 of 3 portions/ });
        expect(await marks(rum)).toEqual(['ember', 'ember', 'ring']);
        expect(await seen(rum)).not.toMatch(/portion|of 3/);
        const flask = atHand.getByRole('button', { name: /^Rum flask/ });
        expect(await marks(flask)).toEqual([]);
        await expect(flask.getByText('Portions: ?', { exact: true })).toBeVisible();
        // The embers sit under the name, at the line's start (91-F3).
        const [name, embers] = [(await rum.locator('.pack__name').boundingBox())!, (await rum.locator('.embers').boundingBox())!];
        expect(embers.y).toBeGreaterThanOrEqual(name.y + name.height - 0.5);
        expect(Math.abs(embers.x - name.x)).toBeLessThanOrEqual(24);
        await noSidewaysScroll(page, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await atHand.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-F3-embers-rows-${size.name}-${scheme}.png` });
      });

      test(`2, 5. the pop-up shows "Portions" and its embers on one line (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        const atHand = await openPlayer(page, 'units');
        await atHand.getByRole('button', { name: /^Rum bottle/ }).click();
        const popup = page.getByRole('dialog', { name: 'Rum bottle' });
        const fact = popup.locator('.at-hand-sheet p').first();
        await expect(fact.getByText('Portions', { exact: true })).toBeVisible();
        expect(await marks(fact)).toEqual(['ember', 'ember', 'ring']);
        expect((await seen(fact)).trim()).toBe('Portions');
        const [label, embers] = [(await fact.getByText('Portions', { exact: true }).boundingBox())!, (await fact.locator('.embers').boundingBox())!];
        expect(embers.x).toBeGreaterThan(label.x + label.width);
        expect(Math.abs(embers.y + embers.height / 2 - (label.y + label.height / 2))).toBeLessThanOrEqual(4);
        await noSidewaysScroll(page, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/91-F4-embers-popup-${size.name}-${scheme}.png` });
      });

      test(`3, 5. the messy data: ×999 under a long name, one ember, two and two (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        const atHand = await openPlayer(page, 'unitsmessy');
        const physic = atHand.getByRole('button', { name: new RegExp(`^${LONG}.*999 of 999 doses`) });
        expect(await marks(physic)).toEqual(['ember×999']);
        expect(await marks(atHand.getByRole('button', { name: /^Salve tin.*1 dose left/ }))).toEqual(['ember']);
        expect(await marks(atHand.getByRole('button', { name: /^Lamp oil can.*2 of 4 ounces/ }))).toEqual(['ember', 'ember', 'ring', 'ring']);
        for (const name of ['Use an ounce of Lamp oil can', 'Use a dose of Salve tin', `Use a dose of ${LONG}`]) {
          const box = (await atHand.getByRole('button', { name }).boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(43.5);
          expect(box.height).toBeGreaterThanOrEqual(43.5);
        }
        await noSidewaysScroll(page, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await atHand.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-F5-embers-messy-${size.name}-${scheme}.png` });
      });

      // No frame draws the Pack tab's rows (departure 2 of docs/09-new/lsc-1351-embers-rows.md): pictured for sitting C.
      test(`6, 5. the Pack tab's rows draw the counts as embers too (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await openPlayer(page, 'units');
        await openTab(page, 'Pack');
        const rum = page.getByRole('button', { name: /^Rum bottle.*2 of 3 portions/ }).first();
        await expect(rum).toBeVisible();
        expect(await marks(rum)).toEqual(['ember', 'ember', 'ring']);
        expect(await seen(rum)).not.toMatch(/portion|of 3/);
        await noSidewaysScroll(page, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await rum.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-F3-pack-embers-${size.name}-${scheme}.png` });
      });

      test(`4, 5. the full sheet's Abilities row shows a trait's uses as embers after its name (${size.name}, ${scheme})`, async ({ page }) => {
        test.skip(size.name !== '375', 'the full sheet’s own page opens from the menu on a phone');
        await dark(page, scheme);
        await openPlayer(page, '1');
        await openFullSheetFromMenu(page);
        const abilities = page.getByRole('region', { name: 'Abilities' });
        const flame = abilities.getByRole('button', { name: /^Steady flame, 1 use a day/ });
        await expect(flame).toBeVisible();
        expect(await marks(flame)).toEqual(['ember']);
        expect(await seen(flame)).not.toContain('use a day');
        // 8 px after the name (91-F1), on its line.
        const [name, embers] = [(await flame.locator('.sheet-uses-name').boundingBox())!, (await flame.locator('.embers').boundingBox())!];
        expect(embers.y + embers.height).toBeLessThanOrEqual(name.y + name.height + 0.5);
        await noSidewaysScroll(page, size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await flame.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-FP1-full-sheet-embers-${size.name}-${scheme}.png` });
      });
    });
  }
}

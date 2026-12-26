// An item's charges, and the embers on the full sheet's rows (LSC-7 #1351; lsc-6 round 3; page 91, frames 91-F1 to
// 91-F5 and 91-FP, approved 2026-12-17), on the new Player tab (page 99, 99-P2, P21 and Q11; `?new=player`), where an
// item's row says its count in words and its pop-up draws the embers. Layout.html worlds on the shared P1-like character:
// `p1=units` (a Glow wand 3 of 5, a Rum bottle 2 of 3 portions, a Rum flask with a hidden count), `p1=unitsmessy` (a long
// name at 999 of 999 doses, a Salve tin 1 of 1, a Lamp oil can 2 of 4) and `p1=1` (Brannoch's Steady flame, one use a
// day). At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. A pinned item's row says its count in words under its name (99-P2 draws "3 charges left"), with no embers beside
//      them; a hidden count reads "Portions: ?".
//   2. The item's pop-up shows its embers with the count's words after them, on one line; a hidden count has no embers.
//   3. The messy data: one ember "×999" under a long name; one ember for a full count of 1; two embers and two rings.
//   4. The full sheet's Abilities rows show a trait's uses as plain embers after the name, the figure without "1 use a
//      day".
//   5. Nothing spills sideways, and the layout and accessibility checks find nothing.
//   6. The Pack tab's rows draw an item's count as embers, the words heard (no frame; departure 2).
// Each run saves the pictures beside 91-F3, 91-F4, 91-F5 and 91-FP
// (`layout-screens/91-F3-embers-rows-<size>-<scheme>.png`, `91-F4-embers-popup-…`, `91-F5-embers-messy-…`,
// `91-FP1-full-sheet-embers-<size>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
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

/** Opens the Player tab and gives its pinned rows. */
async function openPlayer(page: Page, head: string) {
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  const pinned = page.getByRole('region', { name: 'Pinned' });
  await expect(pinned).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return pinned;
}

const rowOf = (pinned: Locator, name: string) => pinned.locator('.hand-row').filter({ hasText: name });

/** Opens the item's pop-up from its row and gives the line that says what is left. */
async function openLeft(page: Page, pinned: Locator, name: string) {
  await rowOf(pinned, name).locator('.hand-row__open').click();
  const popup = page.getByRole('dialog', { name });
  await expect(popup).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  return popup.locator('.thing-popup__left');
}

async function closePopup(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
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

/** Purpose 5. */
async function clean(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1, 5. a pinned item's count is words under its name, a hidden count too (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        const pinned = await openPlayer(page, 'units');
        for (const [name, words] of [['Glow wand', '3 of 5 charges'], ['Rum bottle', '2 of 3 portions'], ['Rum flask', 'Portions: ?']] as const) {
          const row = rowOf(pinned, name);
          const line = row.locator('.hand-row__line');
          await expect(line).toHaveText(words);
          await expect(line).toBeVisible();
          expect(await marks(row)).toEqual([]);
          // The words stand under the name, at its left edge (99-P2).
          const [title, under] = [(await row.locator('.hand-row__name').boundingBox())!, (await line.boundingBox())!];
          expect(under.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
          expect(Math.abs(under.x - title.x)).toBeLessThanOrEqual(1);
        }
        await clean(page, size.width);
        await pinned.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-F3-embers-rows-${size.name}-${scheme}.png` });
      });

      test(`2, 5. the pop-up shows the embers and "2 of 3 portions" on one line, a hidden count none (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        const pinned = await openPlayer(page, 'units');
        const left = await openLeft(page, pinned, 'Rum bottle');
        expect(await marks(left)).toEqual(['ember', 'ember', 'ring']);
        expect((await seen(left)).trim()).toBe('2 of 3 portions');
        const embers = (await left.locator('.embers').boundingBox())!;
        const words = await left.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.lastChild!);
          const { left: x, top, height } = range.getBoundingClientRect();
          return { x, middle: top + height / 2 };
        });
        expect(words.x).toBeGreaterThanOrEqual(embers.x + embers.width - 0.5);
        expect(Math.abs(embers.y + embers.height / 2 - words.middle)).toBeLessThanOrEqual(4);
        await clean(page, size.width);
        await page.screenshot({ path: `test-results/layout-screens/91-F4-embers-popup-${size.name}-${scheme}.png` });
        await closePopup(page);
        const hidden = await openLeft(page, pinned, 'Rum flask');
        await expect(hidden).toHaveText('Portions: ?');
        expect(await marks(hidden)).toEqual([]);
      });

      test(`3, 5. the messy data: ×999 under a long name, one ember, two and two (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        const pinned = await openPlayer(page, 'unitsmessy');
        await expect(rowOf(pinned, LONG).locator('.hand-row__line')).toHaveText('999 of 999 doses');
        for (const name of ['Use an ounce of Lamp oil can', 'Use a dose of Salve tin', `Use a dose of ${LONG}`]) {
          const box = (await pinned.getByRole('button', { name }).boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(43.5);
          expect(box.height).toBeGreaterThanOrEqual(43.5);
        }
        await clean(page, size.width);
        await pinned.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-F5-embers-messy-${size.name}-${scheme}.png` });
        expect(await marks(await openLeft(page, pinned, 'Salve tin'))).toEqual(['ember']);
        await closePopup(page);
        expect(await marks(await openLeft(page, pinned, 'Lamp oil can'))).toEqual(['ember', 'ember', 'ring', 'ring']);
        await closePopup(page);
        const many = await openLeft(page, pinned, LONG);
        expect(await marks(many)).toEqual(['ember×999']);
        // The marks' figure and the words' own do not run together (PR 2201's review).
        expect(await seen(many)).toBe('×999, 999 of 999 doses');
        await clean(page, size.width);
        await page.screenshot({ path: `test-results/layout-screens/91-F5-embers-messy-popup-${size.name}-${scheme}.png` });
      });

      // No frame draws the Pack tab's rows (departure 2 of docs/09-new/lsc-1351-embers-rows.md): pictured for sitting C.
      test(`6, 5. the Pack tab's rows draw the counts as embers (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await openPlayer(page, 'units');
        await openTab(page, 'Pack');
        const rum = page.getByRole('button', { name: /^Rum bottle.*2 of 3 portions/ }).and(page.locator(':visible')).first();
        await expect(rum).toBeVisible();
        expect(await marks(rum)).toEqual(['ember', 'ember', 'ring']);
        expect(await seen(rum)).not.toMatch(/portion|of 3/);
        await clean(page, size.width);
        await rum.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-F3-pack-embers-${size.name}-${scheme}.png` });
      });

      test(`4, 5. the full sheet's Abilities row shows a trait's uses as embers after its name (${size.name}, ${scheme})`, async ({ page }) => {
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
        await clean(page, size.width);
        await flame.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-FP1-full-sheet-embers-${size.name}-${scheme}.png` });
      });
    });
  }
}

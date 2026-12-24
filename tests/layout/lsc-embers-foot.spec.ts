// The full sheet's foot rows with embers, beside frames 91-F1 and 91-F2 (LSC-7 #1351; lsc-6 round 3; page 91, round 3,
// approved 2026-12-17; review of PR 1349, finding 6), on the shared P1-like character's `p1=embersfoot` head: the
// kindred's Second wind at 3 uses a day with 1 spent, Small (a drawback), the class's Oath of light (a drawback with 1
// use a day) and Beacon call (gained at level 4, not yet). Purposes, each a plain sentence:
//   1. The full sheet's own page (a tablet held upright, 820, and a phone, 375) shows Second wind with two embers and
//      one cold ring after its name, with no "2 of 3 left" or "use a day" on screen; Small reads "drawback".
//   2. There, Oath of light shows one ember after its name and keeps "drawback" at the right; Beacon call keeps
//      "at level 4" alone, with no embers.
//   3. Each row's heard name keeps the count's words.
//   4. On a tablet held sideways (1180) the full sheet is the Player tab's right column: the Traits and Abilities
//      pop-ups hold the rows with uses too, as 91-F1 and 91-F2 draw them (Francis, 18 Dec 2026): Second wind with two
//      embers and a cold ring; Oath of light with one ember and "drawback"; Small, "drawback"; Beacon call, "at level 4"
//      alone. Each foot row's line names them all. Second wind and Oath of light keep their own rows in "Abilities and
//      traits" above, with Use.
//   5. Nothing spills sideways, and the layout and accessibility checks find nothing.
//   6. On the Player tab at every width (one column at 820 and 375 too), the foot rows and their pop-ups hold the rows
//      with uses as at 1180, and Second wind and Oath of light each keep one row with Use above (delta review 2 of PR
//      1349, Important 2).
// Pictures go to test-results/layout-screens: `91-F1-traits-popup-<1180|820|375>-<scheme>.png`,
// `91-F2-abilities-popup-<1180|820|375>-<scheme>.png` (the Player tab), `91-F12-uses-list-1180-<scheme>.png` (the list
// above), and the rows on the full sheet's own page, `91-F1-traits-rows-<820|375>-<scheme>.png` and
// `91-F2-abilities-rows-<820|375>-<scheme>.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function dark(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
}

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=embersfoot');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'At hand' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The plain marks inside `scope`, in order: "ember" a use left, "ring" a use spent. */
const marks = (scope: Locator) =>
  scope.evaluate((el) => [...el.querySelectorAll('.embers--plain .embers__ember, .embers--plain .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring')));

/** What a sighted reader sees in `scope`: its words without the visually hidden ones, each text piece apart. */
const seen = (scope: Locator) =>
  scope.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement;
    for (const hidden of copy.querySelectorAll('.visually-hidden')) hidden.remove();
    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    const words: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.trim()) words.push(node.textContent.trim());
    return words.join(' ');
  });

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** A foot row's section on the Player tab, at 1180 and in one column at 820 and 375: its row opens the section in a pop-up (tfr-5). */
async function popup(page: Page, name: 'Traits' | 'Abilities'): Promise<Locator> {
  const row = page.getByRole('region', { name }).getByRole('button', { name: new RegExp(`^${name}`) });
  await row.scrollIntoViewIfNeeded();
  await row.click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet).toBeVisible();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return sheet;
}

/** Purposes 1, 3, 4 and 6: the Traits rows, in the Player tab's pop-up (1180, 820 and 375) or on the full sheet's own page (820 and 375). */
async function traitsHold(scope: Locator) {
  const wind = scope.getByRole('button', { name: 'Second wind, 3 uses a day, 2 of 3 left' });
  await expect(wind).toBeVisible();
  expect(await marks(wind)).toEqual(['ember', 'ember', 'ring']);
  expect(await seen(wind)).toBe('Second wind');
  const small = scope.getByRole('button', { name: 'Small, a drawback' });
  expect(await marks(small)).toEqual([]);
  expect(await seen(small)).toBe('Small drawback');
}

/** Purposes 2, 3, 4 and 6: the Abilities rows, in the Player tab's pop-up (1180, 820 and 375) or on the full sheet's own page (820 and 375). */
async function abilitiesHold(scope: Locator) {
  const oath = scope.getByRole('button', { name: 'Oath of light, 1 use a day, a drawback' });
  await expect(oath).toBeVisible();
  expect(await marks(oath)).toEqual(['ember']);
  expect(await seen(oath)).toBe('Oath of light drawback');
  const beacon = scope.getByRole('button', { name: 'Beacon call, from level 4' });
  expect(await marks(beacon)).toEqual([]);
  expect(await seen(beacon)).toBe('Beacon call at level 4');
}

/**
 * Purposes 4 and 6: on the Player tab, each foot row's line names the rows with uses too (91-F1's "Second wind, Small,
 * …"), and the Traits and Abilities pop-ups hold them with their embers; pictured at `width`.
 */
async function popupsHold(page: Page, width: number, scheme: 'light' | 'dark') {
  await expect(page.getByRole('region', { name: 'Traits' }).getByRole('button', { name: /^Traits/ })).toContainText('Second wind');
  await expect(page.getByRole('region', { name: 'Abilities' }).getByRole('button', { name: /^Abilities/ })).toContainText('Oath of light');

  // 91-F1: Second wind with two embers and a cold ring, then Small, "drawback".
  const traits = await popup(page, 'Traits');
  await traitsHold(traits);
  expect(await noSidewaysScroll(page)).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: shot(`91-F1-traits-popup-${width}-${scheme}`) });
  await traits.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(traits).toHaveCount(0);

  // 91-F2: Oath of light with one ember and "drawback"; Beacon call, "at level 4" alone.
  const abilities = await popup(page, 'Abilities');
  await abilitiesHold(abilities);
  expect(await noSidewaysScroll(page)).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: shot(`91-F2-abilities-popup-${width}-${scheme}`) });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the foot's rows with embers (${scheme})`, () => {
    test(`91-F1, 91-F2 at 1180: the pop-ups hold the rows with uses, with their embers, as drawn (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 820 });
      await dark(page, scheme);
      await openPlayer(page);
      // Purpose 4: the list above keeps the rows with uses, with Use.
      const above = page.getByRole('region', { name: 'Abilities and traits' });
      expect(await marks(above.getByRole('button', { name: /^Second wind, 2 of 3 left/ }))).toEqual(['ember', 'ember', 'ring']);
      expect(await marks(above.getByRole('button', { name: /^Oath of light, 1 of 1 left/ }))).toEqual(['ember']);
      await above.screenshot({ path: shot(`91-F12-uses-list-1180-${scheme}`) });
      await popupsHold(page, 1180, scheme);
    });

    for (const { width, height } of [{ width: 820, height: 1180 }, { width: 375, height: 812 }]) {
      test(`91-F1, 91-F2 on the Player tab at ${width}: the pop-ups hold the rows with uses (${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await dark(page, scheme);
        await openPlayer(page);
        // Purpose 6: one column, the same foot rows and pop-ups as at 1180; the rows with uses keep their Use above.
        await expect(page.getByRole('button', { name: 'Use Second wind' })).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'Use Oath of light' })).toHaveCount(1);
        await popupsHold(page, width, scheme);
      });
    }

    for (const { width, height } of [{ width: 820, height: 1180 }, { width: 375, height: 812 }]) {
      test(`91-F1, 91-F2: the rows on the full sheet's own page at ${width} (${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await dark(page, scheme);
        await openPlayer(page);
        await openFullSheetFromMenu(page);
        const traits = page.getByRole('region', { name: 'Traits' });
        await traits.scrollIntoViewIfNeeded();
        await traitsHold(traits);
        await traits.screenshot({ path: shot(`91-F1-traits-rows-${width}-${scheme}`) });
        const abilities = page.getByRole('region', { name: 'Abilities' });
        await abilities.scrollIntoViewIfNeeded();
        await abilitiesHold(abilities);
        // The embers sit on the name's line, after it (91-F1, 91-F2).
        const oath = abilities.getByRole('button', { name: 'Oath of light, 1 use a day, a drawback' });
        const [name, embers] = await oath.locator('.sheet-uses-name').evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.firstChild!);
          const words = range.getBoundingClientRect();
          const marks = el.querySelector('.embers')!.getBoundingClientRect();
          return [{ right: words.right, top: words.top, bottom: words.bottom }, { left: marks.left, top: marks.top, bottom: marks.bottom }];
        });
        expect(embers.left).toBeGreaterThanOrEqual(name.right - 0.5);
        // On the name's line: the embers' middle within a quarter of the line's height of the words' middle.
        expect(Math.abs((embers.top + embers.bottom) / 2 - (name.top + name.bottom) / 2)).toBeLessThanOrEqual((name.bottom - name.top) / 4);
        await abilities.screenshot({ path: shot(`91-F2-abilities-rows-${width}-${scheme}`) });
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }
  });
}

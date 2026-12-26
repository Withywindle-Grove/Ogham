// The rows of traits and abilities with embers, beside frames 91-F1 and 91-F2 (LSC-7 #1351; lsc-6 round 3; page 91, round
// 3, approved 2026-12-17; review of PR 1349, finding 6), and the same things on the new Player tab (page 99, 99-P2 and
// P10; `?new=player`), on the shared P1-like character's `p1=embersfoot` head: the kindred's Second wind at 3 uses a day
// with 1 spent, Small (a drawback), the class's Oath of light (a drawback with 1 use a day) and Beacon call (gained at
// level 4, not yet). Purposes, each a plain sentence:
//   1. The full sheet's own page (a tablet held upright, 820, and a phone, 375) shows Second wind with two embers and
//      one cold ring after its name, with no "2 of 3 left" or "use a day" on screen; Small reads "drawback".
//   2. There, Oath of light shows one ember after its name and keeps "drawback" at the right; Beacon call keeps
//      "at level 4" alone, with no embers.
//   3. Each row's heard name keeps the count's words.
//   4. On the Player tab the Abilities book holds the four (1180, 820 and 375): Second wind's Uses line has two embers and
//      a cold ring, with the count heard and not seen; Oath of light's has one ember, and its kind is "A drawback"; Small is a drawback with no embers;
//      Beacon call is gained at level 4, with no embers. (The foot rows and their pop-ups went with PLT13; the book has
//      their things, ptb-4.)
//   5. Pinned there, Second wind and Oath of light each stand in one row at the left with the same embers, their count
//      heard and not seen, and one Use.
//   6. Nothing spills sideways, and the layout and accessibility checks find nothing.
// Pictures go to test-results/layout-screens: `91-F1-abilities-book-wind-<1180|820|375>-<scheme>.png`,
// `91-F2-abilities-book-oath-<1180|820|375>-<scheme>.png`, `91-F12-pinned-uses-<1180|820|375>-<scheme>.png` (the Player
// tab), and the rows on the full sheet's own page, `91-F1-traits-rows-<820|375>-<scheme>.png` and
// `91-F2-abilities-rows-<820|375>-<scheme>.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function dark(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
}

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=embersfoot');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Pinned' })).toBeVisible();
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

async function clean(page: Page) {
  expect(await noSidewaysScroll(page)).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Purposes 1 and 3: the Traits rows on the full sheet's own page. */
async function traitsHold(scope: Locator) {
  const wind = scope.getByRole('button', { name: 'Second wind, 3 uses a day, 2 of 3 left' });
  await expect(wind).toBeVisible();
  expect(await marks(wind)).toEqual(['ember', 'ember', 'ring']);
  expect(await seen(wind)).toBe('Second wind');
  const small = scope.getByRole('button', { name: 'Small, a drawback' });
  expect(await marks(small)).toEqual([]);
  expect(await seen(small)).toBe('Small drawback');
}

/** Purposes 2 and 3: the Abilities rows on the full sheet's own page. */
async function abilitiesHold(scope: Locator) {
  const oath = scope.getByRole('button', { name: 'Oath of light, 1 use a day, a drawback' });
  await expect(oath).toBeVisible();
  expect(await marks(oath)).toEqual(['ember']);
  expect(await seen(oath)).toBe('Oath of light drawback');
  const beacon = scope.getByRole('button', { name: 'Beacon call, from level 4' });
  expect(await marks(beacon)).toEqual([]);
  expect(await seen(beacon)).toBe('Beacon call at level 4');
}

/** The page of `name` in the open Abilities book; a phone goes back to the names first. */
async function read(book: Locator, name: string) {
  const back = book.getByRole('button', { name: 'Back to Abilities' });
  if ((await back.count()) > 0) await back.click();
  await book.getByRole('button', { name, exact: true }).click();
  const words = book.getByRole('article');
  await expect(words.getByRole('heading', { name, exact: true })).toBeVisible();
  return words;
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the rows with embers (${scheme})`, () => {
    for (const { width, height } of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }, { width: 375, height: 812 }]) {
      test(`91-F1, 91-F2 on the Player tab at ${width}: the Abilities book, then the pinned rows, with their embers (${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await dark(page, scheme);
        await openPlayer(page);
        await page.getByRole('button', { name: 'Character', exact: true }).click();
        await page.getByRole('button', { name: 'Abilities', exact: true }).click();
        const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
        await expect(book).toBeVisible();
        await waitForSettled(page, 'the Abilities book');
        // Purpose 5's stars first: on a phone they stand beside the names alone.
        await book.getByRole('button', { name: 'Pin Second wind to top' }).click();
        await expect(book.getByRole('button', { name: /^Unpin Second wind/ })).toBeVisible();
        await book.getByRole('button', { name: 'Pin Oath of light to top' }).click();
        await expect(book.getByRole('button', { name: /^Unpin Oath of light/ })).toBeVisible();

        // Purpose 4.
        const wind = await read(book, 'Second wind');
        expect(await marks(wind)).toEqual(['ember', 'ember', 'ring']);
        // The count is the dots' spoken name; each tap there is a use or a use given back (ptb-29, #2210).
        await expect(wind.locator('.book-line').filter({ hasText: 'Uses per day' }).getByRole('group', { name: 'Second wind: 2 of 3 left', exact: true })).toBeVisible();
        expect(await seen(wind)).not.toMatch(/of 3|use a day/);
        await clean(page);
        await page.screenshot({ path: shot(`91-F1-abilities-book-wind-${width}-${scheme}`) });
        const oath = await read(book, 'Oath of light');
        expect(await marks(oath)).toEqual(['ember']);
        await expect(oath.locator('.book-line').filter({ hasText: 'Kind' })).toHaveText('Kind A drawback');
        await clean(page);
        await page.screenshot({ path: shot(`91-F2-abilities-book-oath-${width}-${scheme}`) });
        const small = await read(book, 'Small');
        expect(await marks(small)).toEqual([]);
        await expect(small.locator('.book-line').filter({ hasText: 'Kind' })).toHaveText('Kind A drawback');
        const beacon = await read(book, 'Beacon call');
        expect(await marks(beacon)).toEqual([]);
        await expect(beacon.getByText('At level 4')).toBeVisible();
        await book.getByRole('button', { name: 'Close', exact: true }).click();
        await expect(book).toHaveCount(0);

        // Purpose 5.
        const pinned = page.getByRole('region', { name: 'Pinned' });
        for (const [name, left, drawn] of [['Second wind', '2 of 3 left', ['ember', 'ember', 'ring']], ['Oath of light', '1 of 1 left', ['ember']]] as const) {
          const row = pinned.locator('.hand-row').filter({ hasText: name });
          await expect(row).toHaveCount(1);
          expect(await marks(row)).toEqual(drawn);
          await expect(row.locator('.visually-hidden')).toContainText(left);
          expect(await seen(row)).toBe(`${name} Back each day Use`);
          await expect(page.getByRole('button', { name: `Use ${name}`, exact: true })).toHaveCount(1);
        }
        await pinned.scrollIntoViewIfNeeded();
        await clean(page);
        await pinned.screenshot({ path: shot(`91-F12-pinned-uses-${width}-${scheme}`) });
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
        await clean(page);
      });
    }
  });
}

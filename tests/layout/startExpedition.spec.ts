// Start expedition's sheet (scene-build SB2, #1695; page 97 of december, frames 97-G53 to G55 and 97-H15 to H17,
// approved 2026-12-22; "Who goes" is #1696's), in a real browser on the layout page's invented quay with the isle
// adventure (`?places=isle`: The Shingle Beach has the pack's mark, The Drowned Harbour has none). What it checks:
//   1. 97-G55, H17: with a place the pack does not mark, Where with the place's name bold over its Area, then the way
//      of exploring as one control of four equal joined buttons, two by two on a phone (#2296, approved 2026-12-27), the
//      chosen one bold with the wash and a 2 px edge, then Start, the sheet's one accent; the ✕ stands on the word
//      Where's line. With a way on from the place the chosen one is Point to point.
//   2. 97-G53, H15: with a marked place there is no Way of exploring row.
//   3. The messy case: a long place name wraps inside its box, the chevron still in it.
//   4. With no place, Start says why above itself, inside the screen.
//   5. When the places can't be read (`&startReads=failed`), a warning says so with Try again; Start says "Can't start
//      yet" above itself, the words it also has before the rules are read (#1227).
//   6. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openDepart } from './depart.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => (await l.boundingBox())!;

/** The four choices are one control: equal buttons 44 px tall or more that touch, in one row or two by two, no word cut. Gives the first's box. */
async function joinedFour(row: Locator, twoByTwo: boolean) {
  const buttons = row.getByRole('button');
  await expect(buttons).toHaveCount(4);
  const boxes = await Promise.all((await buttons.all()).map(box));
  const first = boxes[0]!;
  const across = twoByTwo ? 2 : 4;
  for (const [i, one] of boxes.entries()) {
    expect(one.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(one.width - first.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(one.x - (first.x + (i % across) * first.width))).toBeLessThanOrEqual(3);
    expect(Math.abs(one.y - (first.y + Math.floor(i / across) * first.height))).toBeLessThanOrEqual(3);
  }
  expect(await buttons.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
  return first;
}

/** Opens the sheet on the quay (with more of the layout page's `flags`) and, given a place's row, picks it (its Area unfolded first if it is folded). */
async function open(page: Page, area?: string, place?: string, flags = '') {
  await page.goto(`/layout.html?as=gm&town=town&places=isle${flags}`);
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await expect(page.locator('.skeleton')).toHaveCount(0);
  const sheet = await openDepart(page);
  if (area && place) {
    await sheet.getByRole('button', { name: 'Where: Pick a Location' }).click();
    const picker = page.getByRole('dialog', { name: /Where\?$/ });
    await picker.getByRole('textbox', { name: 'Search places by name or map number' }).waitFor();
    const folded = picker.getByRole('button', { name: `Show ${area}`, exact: true });
    if ((await folded.count()) > 0) await folded.click();
    await picker.getByRole('button', { name: place, exact: true }).click();
    await expect(sheet.getByRole('button', { name: `Where: ${place}, ${area}`, exact: true })).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Start expedition (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (97-G55, H17; #2296): a place with no mark and no way on, the way of exploring asked as one joined row of
      // four, on Wilderness; on a phone two by two. No words stand before the row.
      test('a place the pack does not mark', async ({ page }) => {
        const sheet = await open(page, 'The Drowned Harbour', '2. The Wreck');
        const how = sheet.getByRole('group', { name: 'Way of exploring' });
        await expect(how.getByRole('button')).toHaveText(['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']);
        await expect(sheet.getByText('Way of exploring')).toHaveCount(0);
        const chosen = how.getByRole('button', { name: 'Wilderness' });
        await expect(chosen).toHaveAttribute('aria-pressed', 'true');
        await expect(how.locator('[aria-pressed="true"]')).toHaveCount(1);
        expect(await chosen.evaluate((el) => Number(getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
        // One control of equal buttons, each touching the next: one row, or two rows of two on a phone; every word whole.
        const a = await joinedFour(how, size.name === 'phone');
        // The place's name bold over its Area; the ✕ on Where's own line, above the box.
        const [name, area, where] = await Promise.all([box(sheet.locator('.start-expedition__name')), box(sheet.locator('.start-expedition__area')), box(sheet.getByRole('button', { name: /^Where: / }))]);
        expect(area.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        const close = await box(sheet.getByRole('button', { name: 'Close' }));
        expect(close.y + close.height).toBeLessThanOrEqual(where.y + 1);
        expect(close.x + close.width).toBeLessThanOrEqual(where.x + where.width + 12);
        // Start alone is the accent, under the row.
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        expect((await box(sheet.getByRole('button', { name: 'Start' }))).y).toBeGreaterThan(a.y + a.height);
        await shoot(page, `${size.name === 'phone' ? '97-H17-start' : `97-G55-start-${size.name}`}-${scheme}`);
        // A tap moves the choice, and nothing else.
        await how.getByRole('button', { name: 'Waterborne' }).click();
        await expect(how.getByRole('button', { name: 'Waterborne' })).toHaveAttribute('aria-pressed', 'true');
        await expect(chosen).toHaveAttribute('aria-pressed', 'false');
      });

      // Purpose 1b (#2296; Francis, 2026-12-27): the same place with a way on starts on Point to point, its bold words whole.
      test('a place with a way on starts on Point to point', async ({ page }) => {
        const sheet = await open(page, 'The Drowned Harbour', '2. The Wreck', '&startWays=1');
        const how = sheet.getByRole('group', { name: 'Way of exploring' });
        await expect(how.locator('[aria-pressed="true"]')).toHaveText(['Point to point']);
        await joinedFour(how, size.name === 'phone');
        await shoot(page, `start-point-to-point-${size.name}-${scheme}`);
      });

      // Purpose 2 (97-G53, H15): the pack's mark covers the place, so the sheet does not ask.
      test('a place the pack marks', async ({ page }) => {
        // A place with no mark first: its row shows, so the rules are read and a marked place's row would show too.
        const sheet = await open(page, 'The Drowned Harbour', '2. The Wreck');
        await expect(sheet.getByRole('group', { name: 'Way of exploring' })).toBeVisible();
        await sheet.getByRole('button', { name: /^Where: / }).click();
        const picker = page.getByRole('dialog', { name: /Where\?$/ });
        await picker.getByRole('button', { name: 'Show The Shingle Beach', exact: true }).click();
        await picker.getByRole('button', { name: '1. The Sea Stack', exact: true }).click();
        await expect(sheet.locator('.start-expedition__area')).toHaveText('The Shingle Beach');
        await expect(sheet.getByRole('group', { name: 'Way of exploring' })).toHaveCount(0);
        await expect(sheet.getByText('Way of exploring')).toHaveCount(0);
        await shoot(page, `${size.name === 'phone' ? '97-H15-start-marked' : `97-G53-start-marked-${size.name}`}-${scheme}`);
      });

      // Purpose 3: a long name wraps inside its box, and the chevron stays in it; the box is a raised tile (std-16, #2325).
      test('a long place name', async ({ page }) => {
        const sheet = await open(page, 'The Drowned Harbour', '10. The Customs Shed of the Old Lantern Wardens, Long Since Flooded');
        const where = sheet.getByRole('button', { name: /^Where: / });
        expect(await where.evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopWidth, s.boxShadow === 'none']; })).toEqual(['0px', false]);
        const [outer, name, chevron] = await Promise.all([box(where), box(sheet.locator('.start-expedition__name')), box(where.locator('svg').last())]);
        expect(name.x + name.width).toBeLessThanOrEqual(chevron.x + 1);
        expect(chevron.x + chevron.width).toBeLessThanOrEqual(outer.x + outer.width);
        await shoot(page, `start-long-name-${size.name}-${scheme}`);
      });

      // Purpose 4: Start with no place picked says why above itself, in the screen; the sheet stays.
      test('Start with nothing picked', async ({ page }) => {
        const sheet = await open(page);
        await sheet.getByRole('button', { name: 'Start' }).click();
        const why = page.getByRole('status').filter({ hasText: 'Pick a Location first' });
        await expect(why).toContainText('An expedition starts at a Location.');
        const said = await box(why);
        expect(said.x).toBeGreaterThanOrEqual(0);
        expect(said.x + said.width).toBeLessThanOrEqual(size.width);
        expect(said.y).toBeGreaterThanOrEqual(0);
        await expect(sheet).toBeVisible();
        await shoot(page, `start-need-${size.name}-${scheme}`);
      });

      // Purpose 5: a failed read is said in the sheet with a way to try again, and Start says it can't start yet.
      test('the places can’t be read', async ({ page }) => {
        const sheet = await open(page, undefined, undefined, '&startReads=failed');
        await expect(sheet.getByText(/The places couldn't be read\. Check your connection\./)).toBeVisible();
        expect((await box(sheet.getByRole('button', { name: 'Try again' }))).height).toBeGreaterThanOrEqual(44);
        await shoot(page, `start-unread-${size.name}-${scheme}`);
        await sheet.getByRole('button', { name: 'Where: Pick a Location' }).click();
        await page.getByRole('dialog', { name: /Where\?$/ }).getByRole('button', { name: '2. The Wreck', exact: true }).click();
        await sheet.getByRole('button', { name: 'Start' }).click();
        const why = page.getByRole('status').filter({ hasText: "Can't start yet" });
        await expect(why).toContainText("The places couldn't be read. Try again above.");
        await shoot(page, `start-not-yet-${size.name}-${scheme}`);
      });
    });
  }
}
